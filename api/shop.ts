import type { IncomingMessage, ServerResponse } from 'node:http';
import { withShopTransaction } from './lib/db.js';
import { getQueryParam, readJsonBody, resolveAuthContext, sendJson } from './lib/http.js';
import { sanitizePlainText } from './lib/security.js';
import type { Channel } from '../shared/domain.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const action = getQueryParam(req, 'action') || 'state';
  const ctx = await resolveAuthContext(req);

  try {
    if (req.method === 'GET' && action === 'state') {
      const data = await withShopTransaction(ctx.shopId, async (client) => {
        const shopRes = await client.query('SELECT id, name, owner_name, page_name, currency, delivery_zones FROM shops WHERE id = $1', [ctx.shopId]);
        const productsRes = await client.query('SELECT * FROM products ORDER BY created_at ASC');
        const variantsRes = await client.query('SELECT * FROM variants ORDER BY created_at ASC');
        const customersRes = await client.query('SELECT * FROM customers ORDER BY name ASC');
        const convsRes = await client.query('SELECT * FROM conversations ORDER BY updated_at DESC');
        const msgsRes = await client.query('SELECT * FROM messages ORDER BY created_at ASC');
        const ordersRes = await client.query('SELECT * FROM orders ORDER BY created_at DESC');
        const itemsRes = await client.query('SELECT * FROM order_items ORDER BY created_at ASC');
        const paymentsRes = await client.query('SELECT * FROM payments ORDER BY created_at DESC');
        const shipmentsRes = await client.query('SELECT * FROM shipments ORDER BY created_at DESC');
        const draftsRes = await client.query('SELECT * FROM content_drafts ORDER BY created_at DESC');
        const runsRes = await client.query('SELECT * FROM agent_runs ORDER BY created_at DESC LIMIT 30');
        const memoriesRes = await client.query('SELECT * FROM memory_entries ORDER BY created_at DESC');
        const kbRes = await client.query('SELECT * FROM kb_articles WHERE active = true ORDER BY category, title');
        const auditRes = await client.query('SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 100');

        // Deterministic Insights aggregates computed strictly in integer BDT code (never LLM)
        const orders = ordersRes.rows;
        const payments = paymentsRes.rows;
        const variants = variantsRes.rows;
        const products = productsRes.rows;
        const orderItems = itemsRes.rows;

        const nowMs = Date.now();
        const oneDayMs = 24 * 3600 * 1000;
        const sevenDaysMs = 7 * oneDayMs;

        const validOrders = orders.filter((o) => !['CANCELLED', 'RETURNED', 'DRAFT'].includes(o.status));
        const todaySalesBdt = validOrders
          .filter((o) => nowMs - new Date(o.created_at).getTime() <= oneDayMs)
          .reduce((sum, o) => sum + Number(o.total_bdt), 0);
        const weekSalesBdt = validOrders
          .filter((o) => nowMs - new Date(o.created_at).getTime() <= sevenDaysMs)
          .reduce((sum, o) => sum + Number(o.total_bdt), 0);

        const pendingDuesBdt = validOrders.reduce((sum, o) => {
          const p = payments.find((pay) => pay.order_id === o.id);
          const paid = p && p.status !== 'REFUNDED' ? Number(p.amount_bdt) : 0;
          return sum + Math.max(0, Number(o.total_bdt) - paid);
        }, 0);

        // Repeat buyers count (>= 2 non-cancelled orders)
        const orderCountByCust = new Map<string, number>();
        for (const o of orders) {
          if (o.status !== 'CANCELLED') {
            orderCountByCust.set(o.customer_id, (orderCountByCust.get(o.customer_id) || 0) + 1);
          }
        }
        const repeatBuyersCount = Array.from(orderCountByCust.values()).filter((c) => c >= 2).length;

        // Top products by deterministic units sold
        const variantToProduct = new Map<string, string>();
        for (const v of variants) variantToProduct.set(v.id, v.product_id);
        const unitsByProduct = new Map<string, number>();
        for (const it of orderItems) {
          const ord = orders.find((o) => o.id === it.order_id);
          if (!ord || ['CANCELLED', 'RETURNED', 'DRAFT'].includes(ord.status)) continue;
          const pid = variantToProduct.get(it.variant_id);
          if (pid) unitsByProduct.set(pid, (unitsByProduct.get(pid) || 0) + Number(it.qty));
        }

        const topProducts = products
          .map((p) => ({
            product_id: p.id,
            name_en: p.name_en,
            name_bn: p.name_bn,
            units_sold: unitsByProduct.get(p.id) || 0,
            price_bdt: Number(p.price_bdt),
          }))
          .sort((a, b) => b.units_sold - a.units_sold)
          .slice(0, 5);

        const stockRisks = variants
          .filter((v) => Number(v.stock) <= Number(v.low_stock_threshold))
          .map((v) => {
            const prod = products.find((p) => p.id === v.product_id);
            return {
              variant_id: v.id,
              product_name_en: prod?.name_en || '',
              product_name_bn: prod?.name_bn || '',
              size: v.size,
              color: v.color,
              stock: Number(v.stock),
              low_stock_threshold: Number(v.low_stock_threshold),
            };
          });

        return {
          shop: shopRes.rows[0] || null,
          products,
          variants,
          customers: customersRes.rows,
          conversations: convsRes.rows,
          messages: msgsRes.rows,
          orders,
          order_items: orderItems,
          payments,
          shipments: shipmentsRes.rows,
          content_drafts: draftsRes.rows,
          agent_runs: runsRes.rows,
          memory_entries: memoriesRes.rows,
          kb_articles: kbRes.rows,
          audit_events: auditRes.rows,
          insights: {
            today_sales_bdt: todaySalesBdt,
            week_sales_bdt: weekSalesBdt,
            pending_dues_bdt: pendingDuesBdt,
            repeat_buyers_count: repeatBuyersCount,
            total_orders_count: orders.length,
            top_products: topProducts,
            stock_risks: stockRisks,
          },
        };
      });

      return sendJson(res, 200, data);
    }

    if (req.method === 'POST' && action === 'simulate_message') {
      if (!ctx.permissions.canReplyInbox) {
        return sendJson(res, 403, { error: 'Viewer/anonymous sessions cannot inject inbox messages. Enter Demo Seller first.' });
      }
      const body = await readJsonBody<{
        customer_id?: string;
        channel?: Channel;
        body?: string;
        conversation_id?: string;
      }>(req);

      const cleanBody = sanitizePlainText(String(body.body || ''), 1200);
      if (!cleanBody) return sendJson(res, 400, { error: 'Message body is required.' });

      const result = await withShopTransaction(ctx.shopId, async (client) => {
        let convId = body.conversation_id;
        if (!convId) {
          const custId =
            body.customer_id ||
            (await client.query('SELECT id FROM customers LIMIT 1')).rows[0]?.id;
          const channel: Channel = body.channel || 'facebook_comment';
          const cRes = await client.query(
            `INSERT INTO conversations (shop_id, customer_id, channel, status, unread_count)
             VALUES ($1, $2, $3, 'open', 1) RETURNING id`,
            [ctx.shopId, custId, channel]
          );
          convId = cRes.rows[0].id;
        } else {
          await client.query(
            `UPDATE conversations SET status = 'open', unread_count = unread_count + 1, updated_at = now() WHERE id = $1`,
            [convId]
          );
        }

        const msgRes = await client.query(
          `INSERT INTO messages (shop_id, conversation_id, sender, body, simulated)
           VALUES ($1, $2, 'buyer', $3, true) RETURNING *`,
          [ctx.shopId, convId, cleanBody]
        );

        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'SANDBOX_BUYER_MESSAGE_RECEIVED', 'message', $4, $5::jsonb, $6)`,
          [ctx.shopId, ctx.displayName, ctx.role, msgRes.rows[0].id, JSON.stringify({ conversation_id: convId }), ctx.auditSource]
        );

        return msgRes.rows[0];
      });

      return sendJson(res, 201, { message: result });
    }

    if (req.method === 'POST' && action === 'send_sandbox_reply') {
      if (!ctx.permissions.canReplyInbox) {
        return sendJson(res, 403, { error: 'Permission denied: cannot send inbox replies.' });
      }
      const body = await readJsonBody<{ conversation_id?: string; body?: string }>(req);
      const convId = String(body.conversation_id || '');
      const cleanBody = sanitizePlainText(String(body.body || ''), 1200);
      if (!convId || !cleanBody) return sendJson(res, 400, { error: 'conversation_id and body are required.' });

      const msg = await withShopTransaction(ctx.shopId, async (client) => {
        const mRes = await client.query(
          `INSERT INTO messages (shop_id, conversation_id, sender, body, simulated)
           VALUES ($1, $2, 'seller', $3, true) RETURNING *`,
          [ctx.shopId, convId, `[SANDBOX] ${cleanBody}`]
        );
        await client.query(
          `UPDATE conversations SET unread_count = 0, updated_at = now() WHERE id = $1`,
          [convId]
        );
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'SANDBOX_SELLER_REPLY_RECORDED', 'message', $4, $5::jsonb, $6)`,
          [ctx.shopId, ctx.displayName, ctx.role, mRes.rows[0].id, JSON.stringify({ conversation_id: convId }), ctx.auditSource]
        );
        return mRes.rows[0];
      });

      return sendJson(res, 201, { message: msg });
    }

    return sendJson(res, 404, { error: 'Unknown shop action' });
  } catch (err) {
    console.error('Shop API error:', err);
    return sendJson(res, 500, { error: 'Shop service error' });
  }
}
