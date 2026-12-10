import type { IncomingMessage, ServerResponse } from 'node:http';
import { withShopTransaction } from './lib/db.js';
import { getQueryParam, readJsonBody, resolveAuthContext, sendJson } from './lib/http.js';
import { DEMO_SHOP_ID, sanitizePlainText } from './lib/security.js';
import { seedDemoShop } from './lib/seedData.js';
import { getAdminPool } from './lib/db.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const action = getQueryParam(req, 'action');
  const ctx = await resolveAuthContext(req);

  try {
    // 1. JSON Data Export (available in /admin for demo governance inspection)
    if (req.method === 'GET' && action === 'export') {
      const exported = await withShopTransaction(ctx.shopId, async (client) => {
        const shop = await client.query('SELECT id, name, owner_name, page_name, currency, delivery_zones FROM shops WHERE id = $1', [ctx.shopId]);
        const products = await client.query('SELECT * FROM products ORDER BY created_at');
        const variants = await client.query('SELECT * FROM variants ORDER BY created_at');
        const customers = await client.query('SELECT * FROM customers ORDER BY created_at');
        const orders = await client.query('SELECT * FROM orders ORDER BY created_at');
        const payments = await client.query('SELECT * FROM payments ORDER BY created_at');
        const shipments = await client.query('SELECT * FROM shipments ORDER BY created_at');
        const memory = await client.query('SELECT * FROM memory_entries ORDER BY created_at');
        const kb = await client.query('SELECT * FROM kb_articles ORDER BY created_at');
        const audit = await client.query('SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 200');

        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, source)
           VALUES ($1, $2, $3, 'SHOP_DATA_EXPORTED', 'shop', $1, $4)`,
          [ctx.shopId, ctx.displayName, ctx.role, ctx.auditSource]
        );

        return {
          exported_at: new Date().toISOString(),
          shop: shop.rows[0] || null,
          products: products.rows,
          variants: variants.rows,
          customers: customers.rows,
          orders: orders.rows,
          payments: payments.rows,
          shipments: shipments.rows,
          memory_entries: memory.rows,
          kb_articles: kb.rows,
          audit_events: audit.rows,
        };
      });

      return sendJson(res, 200, exported);
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const body = await readJsonBody<Record<string, unknown>>(req);

    // 2. Content Draft approval / simulated publishing
    if (action === 'publish_content') {
      if (!ctx.permissions.canRunContentStudio) {
        return sendJson(res, 403, { error: 'Only Owner can publish content drafts.' });
      }
      const draftId = String(body.draft_id || '');
      const bodyBn = sanitizePlainText(String(body.body_bn || ''), 2000);
      const bodyEn = sanitizePlainText(String(body.body_en || ''), 2000);

      const updated = await withShopTransaction(ctx.shopId, async (client) => {
        const resUp = await client.query(
          `UPDATE content_drafts
           SET body_bn = COALESCE(NULLIF($1, ''), body_bn),
               body_en = COALESCE(NULLIF($2, ''), body_en),
               status = 'published_simulated'
           WHERE id = $3 RETURNING *`,
          [bodyBn, bodyEn, draftId]
        );
        if (resUp.rows.length === 0) return null;
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'CONTENT_PUBLISHED_SIMULATED', 'content_draft', $4, '{"status":"published_simulated"}'::jsonb, $5)`,
          [ctx.shopId, ctx.displayName, ctx.role, draftId, ctx.auditSource]
        );
        return resUp.rows[0];
      });
      if (!updated) return sendJson(res, 404, { error: 'Content draft not found.' });
      return sendJson(res, 200, { draft: updated });
    }

    // 3. Restock approval (creates purchase note + logs audit)
    if (action === 'approve_restock') {
      if (!ctx.permissions.canEditProducts) {
        return sendJson(res, 403, { error: 'Only Owner can approve restock purchase notes.' });
      }
      const variantId = String(body.variant_id || '');
      const qty = Math.max(1, Math.trunc(Number(body.qty || 5)));
      const agentRunId = body.agent_run_id ? String(body.agent_run_id) : null;

      const updated = await withShopTransaction(ctx.shopId, async (client) => {
        const vRes = await client.query(
          `UPDATE variants SET stock = stock + $1 WHERE id = $2 RETURNING *`,
          [qty, variantId]
        );
        if (vRes.rows.length === 0) return null;

        await client.query(
          `INSERT INTO memory_entries (shop_id, customer_id, kind, content, provenance)
           VALUES ($1, NULL, 'purchase_note', $2, $3)`,
          [
            ctx.shopId,
            `Approved restock purchase note: +${qty} units for variant ${variantId}.`,
            `Approved by ${ctx.displayName}`,
          ]
        );

        if (agentRunId) {
          await client.query(
            `UPDATE agent_runs SET approved_by = $1, status = 'approved' WHERE id = $2`,
            [ctx.userId, agentRunId]
          );
        }

        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'RESTOCK_PURCHASE_APPROVED', 'variant', $4, $5::jsonb, $6)`,
          [ctx.shopId, ctx.displayName, ctx.role, variantId, JSON.stringify({ added_qty: qty, new_stock: vRes.rows[0].stock }), ctx.auditSource]
        );
        return vRes.rows[0];
      });
      if (!updated) return sendJson(res, 404, { error: 'Variant not found.' });
      return sendJson(res, 200, { variant: updated });
    }

    // 4. Customer Memory CRUD & Consent Flag Toggle
    if (action === 'memory_save') {
      if (!ctx.permissions.canReplyInbox) {
        return sendJson(res, 403, { error: 'Permission denied.' });
      }
      const id = body.id ? String(body.id) : null;
      const customerId = body.customer_id ? String(body.customer_id) : null;
      const kind = sanitizePlainText(String(body.kind || 'seller_note'), 40);
      const content = sanitizePlainText(String(body.content || ''), 500);
      const provenance = sanitizePlainText(String(body.provenance || `Recorded by ${ctx.displayName}`), 160);
      if (!content) return sendJson(res, 400, { error: 'Memory content is required.' });

      const entry = await withShopTransaction(ctx.shopId, async (client) => {
        if (id) {
          const r = await client.query(
            `UPDATE memory_entries SET content = $1, kind = $2, provenance = $3 WHERE id = $4 RETURNING *`,
            [content, kind, provenance, id]
          );
          return r.rows[0];
        }
        const r = await client.query(
          `INSERT INTO memory_entries (shop_id, customer_id, kind, content, provenance)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [ctx.shopId, customerId, kind, content, provenance]
        );
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'MEMORY_ENTRY_SAVED', 'memory_entry', $4, $5::jsonb, $6)`,
          [ctx.shopId, ctx.displayName, ctx.role, r.rows[0].id, JSON.stringify({ kind }), ctx.auditSource]
        );
        return r.rows[0];
      });
      return sendJson(res, 200, { entry });
    }

    if (action === 'memory_delete') {
      if (!ctx.permissions.canReplyInbox) {
        return sendJson(res, 403, { error: 'Permission denied.' });
      }
      const id = String(body.id || '');
      await withShopTransaction(ctx.shopId, async (client) => {
        await client.query('DELETE FROM memory_entries WHERE id = $1', [id]);
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, source)
           VALUES ($1, $2, $3, 'MEMORY_ENTRY_DELETED', 'memory_entry', $4, $5)`,
          [ctx.shopId, ctx.displayName, ctx.role, id, ctx.auditSource]
        );
      });
      return sendJson(res, 200, { ok: true });
    }

    if (action === 'customer_consent') {
      if (!ctx.permissions.canReplyInbox) {
        return sendJson(res, 403, { error: 'Permission denied.' });
      }
      const customerId = String(body.customer_id || '');
      const consent = Boolean(body.consent_marketing);
      const updated = await withShopTransaction(ctx.shopId, async (client) => {
        const r = await client.query(
          `UPDATE customers SET consent_marketing = $1 WHERE id = $2 RETURNING *`,
          [consent, customerId]
        );
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'CUSTOMER_CONSENT_UPDATED', 'customer', $4, $5::jsonb, $6)`,
          [ctx.shopId, ctx.displayName, ctx.role, customerId, JSON.stringify({ consent_marketing: consent }), ctx.auditSource]
        );
        return r.rows[0];
      });
      return sendJson(res, 200, { customer: updated });
    }

    // 5. KB Article create/update (Owner only)
    if (action === 'kb_save') {
      if (!ctx.permissions.canEditSettings) {
        return sendJson(res, 403, { error: 'Only Shop Owner can edit Knowledge Base policies.' });
      }
      const id = body.id ? String(body.id) : null;
      const title = sanitizePlainText(String(body.title || ''), 160);
      const bodyText = sanitizePlainText(String(body.body || ''), 1500);
      const category = sanitizePlainText(String(body.category || 'faq'), 40);
      if (!title || !bodyText) return sendJson(res, 400, { error: 'Title and body required.' });

      const article = await withShopTransaction(ctx.shopId, async (client) => {
        if (id) {
          const r = await client.query(
            `UPDATE kb_articles SET title = $1, body = $2, category = $3 WHERE id = $4 RETURNING *`,
            [title, bodyText, category, id]
          );
          return r.rows[0];
        }
        const r = await client.query(
          `INSERT INTO kb_articles (shop_id, title, body, category, active) VALUES ($1, $2, $3, $4, true) RETURNING *`,
          [ctx.shopId, title, bodyText, category]
        );
        return r.rows[0];
      });
      return sendJson(res, 200, { article });
    }

    // 6. Delete & Reset Demo Shop Data (Owner only; cleanly re-seeds demo shop)
    if (action === 'reset_demo_shop') {
      if (!ctx.permissions.canExportOrDeleteShop && ctx.shopId === DEMO_SHOP_ID) {
        return sendJson(res, 403, { error: 'Only Owner can delete or reset shop data.' });
      }
      const client = await getAdminPool().connect();
      try {
        await client.query('BEGIN');
        await seedDemoShop(client);
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, source)
           VALUES ($1, $2, $3, 'DEMO_SHOP_DATA_DELETED_AND_RESEEDED', 'shop', $4, $5)`,
          [DEMO_SHOP_ID, ctx.displayName, ctx.role, DEMO_SHOP_ID, ctx.auditSource]
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 400, { error: 'Unknown admin action' });
  } catch (err) {
    console.error('Admin API error:', err);
    return sendJson(res, 500, { error: 'Admin service error' });
  }
}
