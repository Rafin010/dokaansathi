import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { withShopTransaction } from './lib/db.js';
import { getQueryParam, readJsonBody, resolveAuthContext, sendJson } from './lib/http.js';
import { sanitizePlainText } from './lib/security.js';
import {
  DELIVERY_ZONE_CHARGES_BDT,
  computeOrderTotalBdt,
  isValidBdMobile,
  isValidOrderTransition,
  isValidPaymentTransition,
  type CourierCode,
  type DeliveryZone,
  type OrderStatus,
  type PaymentStatus,
} from '../shared/domain.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ApproveOrderSchema = z.object({
  idempotency_key: z.string().min(4).max(120),
  customer_id: z.string().uuid().optional(),
  buyer: z.object({
    name: z.string().min(1).max(100),
    phone: z.string().min(11).max(15),
    address: z.string().min(5).max(300),
    zone: z.enum(['inside_dhaka', 'dhaka_suburb', 'outside_dhaka']),
  }),
  items: z
    .array(
      z.object({
        variant_id: z.string().uuid(),
        qty: z.number().int().positive(),
      })
    )
    .min(1),
  payment_method: z.enum(['cod', 'bkash_sandbox']).default('cod'),
  conversation_id: z.string().uuid().optional().nullable(),
  source_message_id: z.string().uuid().optional().nullable(),
  agent_run_id: z.string().uuid().optional().nullable(),
});

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const action = getQueryParam(req, 'action');
  const ctx = await resolveAuthContext(req);

  try {
    const body = await readJsonBody<Record<string, unknown>>(req);

    // 1. Atomic Order Approval + Idempotency + Stock Decrement + Sandbox Confirmation
    if (req.method === 'POST' && action === 'approve') {
      if (!ctx.permissions.canApproveOrders) {
        await withShopTransaction(ctx.shopId, async (client) => {
          await client.query(
            `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
             VALUES ($1, $2, $3, 'PERMISSION_DENIED_ORDER_APPROVE', 'order', 'new', '{"reason":"missing orders:approve"}'::jsonb, $4)`,
            [ctx.shopId, ctx.displayName, ctx.role, ctx.auditSource]
          );
        });
        return sendJson(res, 403, { error: 'Permission denied: orders:approve required.' });
      }

      const parsed = ApproveOrderSchema.safeParse(body);
      if (!parsed.success) {
        return sendJson(res, 400, { error: 'Invalid order approval payload.', issues: parsed.error.issues });
      }
      const input = parsed.data;

      if (!isValidBdMobile(input.buyer.phone)) {
        return sendJson(res, 400, { error: 'Mobile format invalid (expected 01XXXXXXXXX).' });
      }

      const txResult = await withShopTransaction(ctx.shopId, async (client) => {
        // Idempotency check FIRST — double approval returns existing order with NO duplicate stock decrement!
        const existingRes = await client.query(
          `SELECT * FROM orders WHERE shop_id = $1 AND idempotency_key = $2`,
          [ctx.shopId, input.idempotency_key]
        );
        if (existingRes.rows.length > 0) {
          return { status: 200, payload: { order: existingRes.rows[0], idempotent_replay: true } };
        }

        const shopRes = await client.query('SELECT delivery_zones FROM shops WHERE id = $1', [ctx.shopId]);
        const zones: Record<DeliveryZone, number> =
          shopRes.rows[0]?.delivery_zones || DELIVERY_ZONE_CHARGES_BDT;
        const deliveryCharge = Number(zones[input.buyer.zone] ?? 70);

        // Upsert customer by (shop_id, phone)
        const cleanName = sanitizePlainText(input.buyer.name, 100);
        const cleanAddr = sanitizePlainText(input.buyer.address, 300);
        const cleanPhone = input.buyer.phone.trim();

        const custRes = await client.query(
          `INSERT INTO customers (shop_id, name, phone, address, zone)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (shop_id, phone) DO UPDATE SET
             name = EXCLUDED.name,
             address = EXCLUDED.address,
             zone = EXCLUDED.zone
           RETURNING *`,
          [ctx.shopId, cleanName, cleanPhone, cleanAddr, input.buyer.zone]
        );
        const customerId = custRes.rows[0].id as string;

        // Lock variants FOR UPDATE and compute authoritative snapshot pricing
        const pricedItems: Array<{ variant_id: string; qty: number; unit_price_bdt: number; name_en: string }> = [];
        for (const item of input.items) {
          const vRes = await client.query(
            `SELECT v.id, v.stock, p.price_bdt, p.name_en
             FROM variants v JOIN products p ON p.id = v.product_id
             WHERE v.id = $1 FOR UPDATE OF v`,
            [item.variant_id]
          );
          if (vRes.rows.length === 0) {
            return { status: 404, payload: { error: `Variant ${item.variant_id} not found.` } };
          }
          const v = vRes.rows[0];
          if (Number(v.stock) < item.qty) {
            await client.query(
              `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
               VALUES ($1, $2, $3, 'ORDER_APPROVAL_FAILED_OUT_OF_STOCK', 'variant', $4, $5::jsonb, $6)`,
              [
                ctx.shopId,
                ctx.displayName,
                ctx.role,
                v.id,
                JSON.stringify({ requested: item.qty, available: Number(v.stock) }),
                ctx.auditSource,
              ]
            );
            return {
              status: 409,
              payload: {
                error: `Stock out / insufficient stock for ${v.name_en}: requested ${item.qty}, available ${v.stock}.`,
                errorBn: `${v.name_en} পণ্যের পর্যাপ্ত স্টক নেই (চাহিদা ${item.qty}, আছে ${v.stock})।`,
              },
            };
          }
          pricedItems.push({
            variant_id: v.id,
            qty: item.qty,
            unit_price_bdt: Number(v.price_bdt),
            name_en: v.name_en,
          });
        }

        // Decrement stock atomically
        for (const item of pricedItems) {
          await client.query('UPDATE variants SET stock = stock - $1 WHERE id = $2', [
            item.qty,
            item.variant_id,
          ]);
        }

        const totals = computeOrderTotalBdt(pricedItems, deliveryCharge);
        const orderCode = `DS-${Math.floor(1100 + Math.random() * 8800)}`;

        const orderRes = await client.query(
          `INSERT INTO orders (shop_id, customer_id, order_code, status, subtotal_bdt, delivery_charge_bdt, total_bdt, source_message_id, approved_by, idempotency_key)
           VALUES ($1, $2, $3, 'CONFIRMED', $4, $5, $6, $7, $8, $9)
           RETURNING *`,
          [
            ctx.shopId,
            customerId,
            orderCode,
            totals.subtotal_bdt,
            totals.delivery_charge_bdt,
            totals.total_bdt,
            input.source_message_id || null,
            ctx.userId,
            input.idempotency_key,
          ]
        );
        const order = orderRes.rows[0];

        for (const item of pricedItems) {
          await client.query(
            `INSERT INTO order_items (shop_id, order_id, variant_id, qty, unit_price_bdt)
             VALUES ($1, $2, $3, $4, $5)`,
            [ctx.shopId, order.id, item.variant_id, item.qty, item.unit_price_bdt]
          );
        }

        await client.query(
          `INSERT INTO payments (shop_id, order_id, method, amount_bdt, status, reference, simulated)
           VALUES ($1, $2, $3, 0, 'UNPAID', $4, true)`,
          [ctx.shopId, order.id, input.payment_method, `${input.payment_method.toUpperCase()}-${orderCode}`]
        );

        const defaultCourier: CourierCode =
          input.buyer.zone === 'inside_dhaka'
            ? 'sandbox_pathao'
            : input.buyer.zone === 'dhaka_suburb'
              ? 'sandbox_redx'
              : 'sandbox_steadfast';

        await client.query(
          `INSERT INTO shipments (shop_id, order_id, courier, tracking_code, status, charge_bdt, simulated)
           VALUES ($1, $2, $3, $4, 'PENDING', $5, true)`,
          [ctx.shopId, order.id, defaultCourier, `SBX-${orderCode.replace('DS-', '')}-BD`, totals.delivery_charge_bdt]
        );

        if (input.agent_run_id) {
          await client.query(
            `UPDATE agent_runs SET approved_by = $1, status = 'approved' WHERE id = $2`,
            [ctx.userId, input.agent_run_id]
          );
        }

        if (input.conversation_id) {
          await client.query(
            `UPDATE conversations SET status = 'resolved', unread_count = 0 WHERE id = $1`,
            [input.conversation_id]
          );
          await client.query(
            `INSERT INTO messages (shop_id, conversation_id, sender, body, simulated)
             VALUES ($1, $2, 'seller', $3, true)`,
            [
              ctx.shopId,
              input.conversation_id,
              `[SANDBOX] ধন্যবাদ ${cleanName}! আপনার অর্ডার ${orderCode} (মোট ৳${totals.total_bdt}) কনফার্ম হয়েছে।`,
            ]
          );
        }

        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'ORDER_APPROVED', 'order', $4, $5::jsonb, $6)`,
          [
            ctx.shopId,
            ctx.displayName,
            ctx.role,
            order.id,
            JSON.stringify({
              order_code: orderCode,
              status: 'CONFIRMED',
              total_bdt: totals.total_bdt,
              idempotency_key: input.idempotency_key,
            }),
            ctx.auditSource,
          ]
        );

        return { status: 201, payload: { order, idempotent_replay: false } };
      });

      return sendJson(res, txResult.status, txResult.payload);
    }

    // 2. Reject proposal
    if (req.method === 'POST' && action === 'reject') {
      if (!ctx.permissions.canApproveOrders) {
        return sendJson(res, 403, { error: 'Permission denied.' });
      }
      const runId = String(body.agent_run_id || '');
      const reason = sanitizePlainText(String(body.reason || 'Rejected by seller'), 200);
      await withShopTransaction(ctx.shopId, async (client) => {
        if (runId) {
          await client.query(`UPDATE agent_runs SET status = 'rejected' WHERE id = $1`, [runId]);
        }
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'PROPOSAL_REJECTED', 'agent_run', $4, $5::jsonb, $6)`,
          [ctx.shopId, ctx.displayName, ctx.role, runId || 'manual', JSON.stringify({ reason }), ctx.auditSource]
        );
      });
      return sendJson(res, 200, { ok: true });
    }

    // 3. Approve Sandbox Courier Booking
    if (req.method === 'POST' && action === 'book_courier') {
      if (!ctx.permissions.canManageDelivery) {
        return sendJson(res, 403, { error: 'Permission denied: delivery:manage required.' });
      }
      const orderId = String(body.order_id || '');
      const courier = (['sandbox_pathao', 'sandbox_redx', 'sandbox_steadfast'].includes(String(body.courier))
        ? String(body.courier)
        : 'sandbox_pathao') as CourierCode;

      const booked = await withShopTransaction(ctx.shopId, async (client) => {
        const oRes = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
        if (oRes.rows.length === 0) return { status: 404, payload: { error: 'Order not found.' } };
        const ord = oRes.rows[0];
        if (!['CONFIRMED', 'PACKED'].includes(ord.status)) {
          return { status: 400, payload: { error: `Courier booking requires CONFIRMED or PACKED order (current: ${ord.status}).` } };
        }
        const tracking = `SBX-${courier.replace('sandbox_', '').toUpperCase()}-${ord.order_code.replace('DS-', '')}`;
        const sRes = await client.query(
          `UPDATE shipments SET courier = $1, tracking_code = $2, status = 'BOOKED', simulated = true
           WHERE order_id = $3 RETURNING *`,
          [courier, tracking, orderId]
        );
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'SANDBOX_COURIER_BOOKED', 'shipment', $4, $5::jsonb, $6)`,
          [ctx.shopId, ctx.displayName, ctx.role, sRes.rows[0]?.id || orderId, JSON.stringify({ courier, tracking }), ctx.auditSource]
        );
        return { status: 200, payload: { shipment: sRes.rows[0] } };
      });

      return sendJson(res, booked.status, booked.payload);
    }

    // 4. Strict State Machine Transition (rejects invalid transitions + audit logs!)
    if (req.method === 'POST' && action === 'transition') {
      if (!ctx.permissions.canManageDelivery && !ctx.permissions.canApproveOrders) {
        return sendJson(res, 403, { error: 'Permission denied.' });
      }
      const orderId = String(body.order_id || '');
      const nextStatus = String(body.next_status || '') as OrderStatus;

      const result = await withShopTransaction(ctx.shopId, async (client) => {
        const oRes = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
        if (oRes.rows.length === 0) return { status: 404, payload: { error: 'Order not found.' } };
        const ord = oRes.rows[0];
        const current = ord.status as OrderStatus;

        if (!isValidOrderTransition(current, nextStatus)) {
          await client.query(
            `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, before, after, source)
             VALUES ($1, $2, $3, 'INVALID_TRANSITION_REJECTED', 'order', $4, $5::jsonb, $6::jsonb, $7)`,
            [
              ctx.shopId,
              ctx.displayName,
              ctx.role,
              orderId,
              JSON.stringify({ status: current }),
              JSON.stringify({ attempted: nextStatus }),
              ctx.auditSource,
            ]
          );
          return {
            status: 400,
            payload: {
              error: `Invalid order transition rejected: ${current} → ${nextStatus} is not permitted.`,
              errorBn: `অবৈধ অবস্থা পরিবর্তন বাতিল করা হয়েছে: ${current} → ${nextStatus} অনুমোদিত নয়।`,
            },
          };
        }

        const updatedRes = await client.query(
          `UPDATE orders SET status = $1 WHERE id = $2 RETURNING *`,
          [nextStatus, orderId]
        );

        if (['PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'].includes(nextStatus)) {
          await client.query(`UPDATE shipments SET status = $1 WHERE order_id = $2`, [
            nextStatus,
            orderId,
          ]);
        }

        // Restore stock if cancelling a previously stock-decremented order (CONFIRMED/PACKED)
        if (nextStatus === 'CANCELLED' && ['CONFIRMED', 'PACKED'].includes(current)) {
          const items = (await client.query('SELECT variant_id, qty FROM order_items WHERE order_id = $1', [orderId])).rows;
          for (const it of items) {
            await client.query('UPDATE variants SET stock = stock + $1 WHERE id = $2', [it.qty, it.variant_id]);
          }
        }

        // Record SANDBOX confirmation message in conversation on SHIPPED or DELIVERED
        if (['PACKED', 'SHIPPED', 'DELIVERED'].includes(nextStatus)) {
          const convRes = await client.query(
            `SELECT id FROM conversations WHERE customer_id = $1 ORDER BY updated_at DESC LIMIT 1`,
            [ord.customer_id]
          );
          if (convRes.rows.length > 0) {
            await client.query(
              `INSERT INTO messages (shop_id, conversation_id, sender, body, simulated)
               VALUES ($1, $2, 'system', $3, true)`,
              [
                ctx.shopId,
                convRes.rows[0].id,
                `[SANDBOX] অর্ডার ${ord.order_code} এখন ${nextStatus} পর্যায়ে আপডেট হয়েছে।`,
              ]
            );
          }
        }

        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, before, after, source)
           VALUES ($1, $2, $3, 'ORDER_TRANSITIONED', 'order', $4, $5::jsonb, $6::jsonb, $7)`,
          [
            ctx.shopId,
            ctx.displayName,
            ctx.role,
            orderId,
            JSON.stringify({ status: current }),
            JSON.stringify({ status: nextStatus }),
            ctx.auditSource,
          ]
        );

        return { status: 200, payload: { order: updatedRes.rows[0] } };
      });

      return sendJson(res, result.status, result.payload);
    }

    // 5. Payment state update & reconciliation approval
    if (req.method === 'POST' && action === 'payment_update') {
      if (!ctx.permissions.canManagePayments) {
        return sendJson(res, 403, { error: 'Permission denied.' });
      }
      const orderId = String(body.order_id || '');
      if (!UUID_RE.test(orderId)) return sendJson(res, 400, { error: 'Valid order_id is required.' });
      const nextStatus = String(body.next_status || '') as PaymentStatus;
      const amountBdt = Math.trunc(Number(body.amount_bdt ?? 0));
      const reference = sanitizePlainText(String(body.reference || ''), 80);

      const resPay = await withShopTransaction(ctx.shopId, async (client) => {
        const pRes = await client.query(
          `SELECT p.*, o.total_bdt, o.order_code FROM payments p
           JOIN orders o ON o.id = p.order_id WHERE p.order_id = $1 FOR UPDATE OF p`,
          [orderId]
        );
        if (pRes.rows.length === 0) return { status: 404, payload: { error: 'Payment record not found.' } };
        const pay = pRes.rows[0];
        const curStatus = pay.status as PaymentStatus;

        if (curStatus !== nextStatus && !isValidPaymentTransition(curStatus, nextStatus)) {
          await client.query(
            `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, before, after, source)
             VALUES ($1, $2, $3, 'INVALID_PAYMENT_TRANSITION_REJECTED', 'payment', $4, $5::jsonb, $6::jsonb, $7)`,
            [ctx.shopId, ctx.displayName, ctx.role, pay.id, JSON.stringify({ status: curStatus }), JSON.stringify({ attempted: nextStatus }), ctx.auditSource]
          );
          return { status: 400, payload: { error: `Invalid payment transition: ${curStatus} → ${nextStatus}` } };
        }

        if (amountBdt < 0 || amountBdt > Number(pay.total_bdt)) {
          return { status: 400, payload: { error: 'Payment amount cannot be negative or exceed order total.' } };
        }

        const updated = await client.query(
          `UPDATE payments SET status = $1, amount_bdt = $2, reference = COALESCE(NULLIF($3, ''), reference), method = COALESCE($4, method)
           WHERE id = $5 RETURNING *`,
          [nextStatus, amountBdt, reference, body.method || null, pay.id]
        );

        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, before, after, source)
           VALUES ($1, $2, $3, 'PAYMENT_UPDATED', 'payment', $4, $5::jsonb, $6::jsonb, $7)`,
          [
            ctx.shopId,
            ctx.displayName,
            ctx.role,
            pay.id,
            JSON.stringify({ status: curStatus, amount_bdt: pay.amount_bdt }),
            JSON.stringify({ status: nextStatus, amount_bdt: amountBdt }),
            ctx.auditSource,
          ]
        );
        return { status: 200, payload: { payment: updated.rows[0] } };
      });

      return sendJson(res, resPay.status, resPay.payload);
    }

    // 6. Payment deletion (STRICTLY owner only; staff Tanvir gets 403!)
    if ((req.method === 'DELETE' || req.method === 'POST') && action === 'delete_payment') {
      if (!ctx.permissions.canDeletePayments) {
        await withShopTransaction(ctx.shopId, async (client) => {
          await client.query(
            `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
             VALUES ($1, $2, $3, 'PERMISSION_DENIED_PAYMENT_DELETE', 'payment', $4, '{"reason":"staff/viewer cannot delete payment"}'::jsonb, $5)`,
            [ctx.shopId, ctx.displayName, ctx.role, String(body.payment_id || 'unknown'), ctx.auditSource]
          );
        });
        return sendJson(res, 403, { error: 'Only shop Owner can delete payment records.' });
      }
      const paymentId = String(body.payment_id || getQueryParam(req, 'payment_id') || '');
      await withShopTransaction(ctx.shopId, async (client) => {
        await client.query('DELETE FROM payments WHERE id = $1', [paymentId]);
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, source)
           VALUES ($1, $2, $3, 'PAYMENT_DELETED', 'payment', $4, $5)`,
          [ctx.shopId, ctx.displayName, ctx.role, paymentId, ctx.auditSource]
        );
      });
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 400, { error: 'Unknown orders action' });
  } catch (err) {
    console.error('Orders API error:', err);
    return sendJson(res, 500, { error: 'Orders service error' });
  }
}
