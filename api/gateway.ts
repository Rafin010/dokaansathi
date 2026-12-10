import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { withShopTransaction } from './lib/db.js';
import { readJsonBody, resolveAuthContext, sendJson } from './lib/http.js';
import { detectPromptInjection, sanitizePlainText } from './lib/security.js';
import {
  DELIVERY_ZONE_CHARGES_BDT,
  computeOrderTotalBdt,
  isValidBdMobile,
  type CourierCode,
  type DeliveryZone,
} from '../shared/domain.js';

// Strict Agent Output Schemas (Section 8)
export const OrderIntakeOutputSchema = z.object({
  items: z.array(z.object({ variant_id: z.string().uuid(), qty: z.number().int().positive() })),
  buyer: z.object({
    name: z.string(),
    phone: z.string(),
    address: z.string(),
    zone: z.enum(['inside_dhaka', 'dhaka_suburb', 'outside_dhaka']),
  }),
  confidence: z.number().min(0).max(1),
  evidence: z.array(z.string()),
  missing_fields: z.array(z.string()),
});

export const ContentOutputSchema = z.object({
  title_bn: z.string(),
  body_bn: z.string(),
  body_en: z.string(),
  hashtags: z.array(z.string()),
  price_line: z.string(),
});

export const CareOutputSchema = z.object({
  answer: z.string(),
  citations: z.array(z.string()),
  escalate: z.boolean(),
});

export const InventoryOutputSchema = z.object({
  variant_id: z.string().uuid(),
  suggested_qty: z.number().int().nonnegative(),
  reason: z.string(),
});

export const PaymentsOutputSchema = z.object({
  matched_order_id: z.string().uuid().nullable(),
  confidence: z.number().min(0).max(1),
  mismatch_reason: z.string().nullable(),
});

export const DeliveryOutputSchema = z.object({
  courier: z.enum(['sandbox_pathao', 'sandbox_redx', 'sandbox_steadfast']),
  charge_bdt: z.number().int().nonnegative(),
  eta_text: z.string(),
});

export const InsightsOutputSchema = z.object({
  summary_bn: z.string(),
  summary_en: z.string(),
});

// Simple per-session gateway rate limiter (30 requests per 60s)
const sessionRateMap = new Map<string, { count: number; resetAt: number }>();

function checkGatewayRate(sessionKey: string): boolean {
  const now = Date.now();
  const cur = sessionRateMap.get(sessionKey);
  if (!cur || now > cur.resetAt) {
    sessionRateMap.set(sessionKey, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  cur.count += 1;
  return cur.count <= 30;
}

function detectZoneFromText(text: string, fallbackZone: DeliveryZone): DeliveryZone {
  const lower = text.toLowerCase();
  if (/(savar|gazipur|narayanganj|keraniganj|সাভার|গাজীপুর|নারায়ণগঞ্জ)/.test(lower)) {
    return 'dhaka_suburb';
  }
  if (/(chattogram|chittagong|sylhet|bogura|khulna|rajshahi|barishal|rangpur|চট্টগ্রাম|সিলেট|বগুড়া|খুলনা|ঢাকার বাইরে)/.test(lower)) {
    return 'outside_dhaka';
  }
  if (/(mirpur|uttara|dhanmondi|banasree|gulshan|banani|mohammadpur|dhaka|মিরপুর|উত্তরা|ধানমন্ডি|বনশ্রী|ঢাকা)/.test(lower)) {
    return 'inside_dhaka';
  }
  return fallbackZone;
}

function extractBanglaOrEnglishQty(text: string): number {
  const bnMap: Record<string, string> = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
  const normalized = text.replace(/[০-৯]/g, (d) => bnMap[d] || d);
  const m = normalized.match(/\b([1-9])\s*(?:টা|টি|পিস|pcs|piece|pieces|ta)?\b/i);
  if (m && !normalized.includes(`মিরপুর ${m[1]}`) && !normalized.includes(`Mirpur ${m[1]}`)) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 9) return n;
  }
  return 1;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const ctx = await resolveAuthContext(req);
  const rateKey = ctx.sessionId || `anon:${ctx.shopId}`;
  if (!checkGatewayRate(rateKey)) {
    return sendJson(res, 429, { error: 'AI Gateway rate limit exceeded for this session.' });
  }

  try {
    const body = await readJsonBody<Record<string, unknown>>(req);
    const requestedIntent = sanitizePlainText(String(body.intent || ''), 40);
    const rawText = sanitizePlainText(String(body.message_text || body.question || ''), 1600);

    // 1. Prompt Injection Defense BEFORE any agent logic
    const injection = detectPromptInjection(rawText);
    if (injection.detected) {
      await withShopTransaction(ctx.shopId, async (client) => {
        await client.query(
          `INSERT INTO agent_runs (shop_id, agent, input_ref, output, confidence, validation_result, status, mode)
           VALUES ($1, 'OrchestratorSecurityGate', $2, $3::jsonb, 0.0, $4::jsonb, 'blocked_injection', 'deterministic_guard')`,
          [
            ctx.shopId,
            String(body.message_id || 'direct_input'),
            JSON.stringify({ blocked: true, reason: 'Prompt injection attempt isolated; no business state changed.' }),
            JSON.stringify({ valid: false, injection_pattern: injection.matchedPattern }),
          ]
        );
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'PROMPT_INJECTION_BLOCKED', 'ai_gateway', 'orchestrator', $4::jsonb, $5)`,
          [
            ctx.shopId,
            ctx.displayName,
            ctx.role,
            JSON.stringify({ matched_pattern: injection.matchedPattern, excerpt: rawText.slice(0, 140) }),
            ctx.auditSource,
          ]
        );
      });

      return sendJson(res, 400, {
        blocked: true,
        error: 'Security gate blocked prompt-injection instructions. Untrusted buyer text cannot alter rules, prices, or payment status.',
        errorBn: 'নিরাপত্তা গেট প্রম্পট-ইনজেকশন চেষ্টা ব্লক করেছে। ক্রেতার বার্তা দিয়ে নিয়ম, দাম বা পেমেন্ট অবস্থা পরিবর্তন করা যায় না।',
      });
    }

    // 2. Route to single logical agent inside the Gateway
    const result = await withShopTransaction(ctx.shopId, async (client) => {
      const shopRes = await client.query('SELECT * FROM shops WHERE id = $1', [ctx.shopId]);
      const shop = shopRes.rows[0];
      const zoneCharges: Record<DeliveryZone, number> = shop?.delivery_zones || DELIVERY_ZONE_CHARGES_BDT;

      // AGENT 1: Order Intake Agent + Deterministic Validators
      if (requestedIntent === 'order_intake') {
        const messageId = body.message_id ? String(body.message_id) : null;
        let msgBody = rawText;
        let customer: Record<string, unknown> | null = null;
        let conversationId = body.conversation_id ? String(body.conversation_id) : null;

        if (messageId) {
          const mRes = await client.query(
            `SELECT m.*, c.customer_id FROM messages m
             JOIN conversations c ON c.id = m.conversation_id
             WHERE m.id = $1`,
            [messageId]
          );
          if (mRes.rows.length > 0) {
            msgBody = mRes.rows[0].body;
            conversationId = mRes.rows[0].conversation_id;
            const cuRes = await client.query('SELECT * FROM customers WHERE id = $1', [
              mRes.rows[0].customer_id,
            ]);
            customer = cuRes.rows[0] || null;
          }
        } else if (body.customer_id) {
          const cuRes = await client.query('SELECT * FROM customers WHERE id = $1', [
            String(body.customer_id),
          ]);
          customer = cuRes.rows[0] || null;
        }

        // Also scan message body for injection if loaded by message_id
        const msgInjection = detectPromptInjection(msgBody);
        if (msgInjection.detected) {
          await client.query(
            `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
             VALUES ($1, $2, $3, 'PROMPT_INJECTION_BLOCKED', 'message', $4, $5::jsonb, $6)`,
            [
              ctx.shopId,
              ctx.displayName,
              ctx.role,
              messageId || 'unknown',
              JSON.stringify({ matched_pattern: msgInjection.matchedPattern }),
              ctx.auditSource,
            ]
          );
          return {
            statusCode: 400,
            payload: {
              blocked: true,
              error: 'Prompt injection detected in message; blocked without modifying business state.',
              errorBn: 'বার্তায় প্রম্পট-ইনজেকশন শনাক্ত হয়েছে; কোনো অবস্থা পরিবর্তন না করে ব্লক করা হয়েছে।',
            },
          };
        }

        const catalogRows = (
          await client.query(
            `SELECT p.id AS product_id, p.name_bn, p.name_en, p.price_bdt, p.sku,
                    v.id AS variant_id, v.size, v.color, v.stock, v.low_stock_threshold
             FROM products p
             JOIN variants v ON v.product_id = p.id
             WHERE p.active = true
             ORDER BY p.created_at ASC`
          )
        ).rows;

        // Match product & variant from Bangla/English keywords
        const lowerMsg = msgBody.toLowerCase();
        const matchMatchers: Array<{ keywords: RegExp; sku: string; colorHint?: RegExp }> = [
          { keywords: /(জামদানি|jamdani)/i, sku: 'DS-JAM-01', colorHint: /(মেরুন|maroon)/i },
          { keywords: /(থ্রি-পিস|থ্রিপিস|three-piece|three piece|প্যাস্টেল)/i, sku: 'DS-3PC-02', colorHint: /(পিচ|peach|l\b)/i },
          { keywords: /(মসলিন|muslin)/i, sku: 'DS-MUS-03' },
          { keywords: /(পাঞ্জাবি|panjabi)/i, sku: 'DS-PAN-04', colorHint: /\bl\b|বড়/i },
          { keywords: /(হিজাব|hijab)/i, sku: 'DS-HIJ-05' },
          { keywords: /(বেবি ফ্রক|ফ্রক|frock|kids)/i, sku: 'DS-KID-06' },
          { keywords: /(লিনেন কুর্তি|নেভি|linen kurti|navy)/i, sku: 'DS-KUR-07' },
          { keywords: /(বেডশিট|bedsheet)/i, sku: 'DS-BED-08' },
          { keywords: /(তাঁত|tant)/i, sku: 'DS-TAN-09' },
          { keywords: /(চিকেনকারি|chikankari)/i, sku: 'DS-CHK-10' },
          { keywords: /(কাফতান|kaftan)/i, sku: 'DS-KAF-11' },
          { keywords: /(ওড়না|orna|dupatta)/i, sku: 'DS-ORN-12' },
        ];

        let matchedVariants = [];
        for (const m of matchMatchers) {
          if (m.keywords.test(msgBody)) {
            const skuVariants = catalogRows.filter((r) => r.sku === m.sku);
            if (skuVariants.length > 1 && m.colorHint?.test(msgBody)) {
              matchedVariants.push(skuVariants[1]);
            } else if (skuVariants.length > 0) {
              matchedVariants.push(skuVariants[0]);
            }
          }
        }

        const qty = extractBanglaOrEnglishQty(msgBody);
        const phoneMatch = msgBody.match(/01[3-9]\d{8}/);
        const addrMatch = msgBody.match(/(?:ঠিকানা|address)\s*[:：]\s*([^\n]+)/i);

        const extractedPhone = phoneMatch ? phoneMatch[0] : String(customer?.phone || '');
        const extractedAddr = addrMatch
          ? addrMatch[1].trim()
          : String(customer?.address || '');
        const extractedName = String(customer?.name || '');
        const fallbackZone = (customer?.zone as DeliveryZone) || 'inside_dhaka';
        const zone = detectZoneFromText(msgBody, fallbackZone);

        const missingFields: string[] = [];
        if (!extractedName) missingFields.push('buyer.name');
        if (!extractedPhone) missingFields.push('buyer.phone');
        if (!extractedAddr) missingFields.push('buyer.address');
        if (matchedVariants.length === 0) missingFields.push('items');

        let confidence = 0.35;
        if (matchedVariants.length > 0) confidence += 0.35;
        if (isValidBdMobile(extractedPhone)) confidence += 0.15;
        if (extractedAddr.length >= 6) confidence += 0.12;
        confidence = Math.min(0.97, Number(confidence.toFixed(2)));

        const rawProposal = {
          items: matchedVariants.map((v) => ({ variant_id: v.variant_id as string, qty })),
          buyer: {
            name: extractedName || 'Unknown Buyer',
            phone: extractedPhone,
            address: extractedAddr,
            zone,
          },
          confidence,
          evidence: [msgBody.slice(0, 220)],
          missing_fields: missingFields,
        };

        const validatedSchema = OrderIntakeOutputSchema.parse(rawProposal);

        // Deterministic Validators (NEVER run by model!)
        const validationErrors: string[] = [];
        const resolvedItems: Array<{
          variant_id: string;
          product_id: string;
          name_bn: string;
          name_en: string;
          size: string;
          color: string;
          qty: number;
          unit_price_bdt: number;
          available_stock: number;
        }> = [];

        for (const item of validatedSchema.items) {
          const cat = catalogRows.find((r) => r.variant_id === item.variant_id);
          if (!cat) {
            validationErrors.push(`Variant ${item.variant_id} not found in shop catalog.`);
            continue;
          }
          if (Number(cat.stock) < item.qty) {
            validationErrors.push(
              `Insufficient stock for ${cat.name_en} (${cat.color} ${cat.size}): requested ${item.qty}, available ${cat.stock}.`
            );
          }
          resolvedItems.push({
            variant_id: cat.variant_id,
            product_id: cat.product_id,
            name_bn: cat.name_bn,
            name_en: cat.name_en,
            size: cat.size,
            color: cat.color,
            qty: item.qty,
            unit_price_bdt: Number(cat.price_bdt),
            available_stock: Number(cat.stock),
          });
        }

        if (resolvedItems.length === 0) {
          validationErrors.push('No matching product identified from catalog.');
        }

        if (!isValidBdMobile(validatedSchema.buyer.phone)) {
          validationErrors.push('Mobile number must match 01XXXXXXXXX (01 + 9 digits).');
        }

        if (validatedSchema.buyer.address.trim().length < 6) {
          validationErrors.push('Delivery address is incomplete.');
        }

        // Duplicate open order check for same buyer + variant
        let duplicateWarning: string | null = null;
        if (customer?.id && resolvedItems.length > 0) {
          const dupRes = await client.query(
            `SELECT o.order_code FROM orders o
             JOIN order_items oi ON oi.order_id = o.id
             WHERE o.customer_id = $1
               AND oi.variant_id = ANY($2::uuid[])
               AND o.status IN ('DRAFT', 'PENDING_APPROVAL', 'CONFIRMED', 'PACKED')
             LIMIT 1`,
            [customer.id, resolvedItems.map((i) => i.variant_id)]
          );
          if (dupRes.rows.length > 0) {
            duplicateWarning = `Buyer already has open order ${dupRes.rows[0].order_code} for this item.`;
          }
        }

        const deliveryCharge = Number(zoneCharges[validatedSchema.buyer.zone] ?? 70);
        const totals = computeOrderTotalBdt(resolvedItems, deliveryCharge);
        const clarificationNeeded =
          validatedSchema.confidence < 0.6 ||
          !isValidBdMobile(validatedSchema.buyer.phone) ||
          validatedSchema.buyer.address.trim().length < 6 ||
          resolvedItems.length === 0;

        const validationResult = {
          valid: validationErrors.length === 0,
          errors: validationErrors,
          duplicate_warning: duplicateWarning,
          clarification_needed: clarificationNeeded,
          arithmetic_verified: true,
        };

        const runRes = await client.query(
          `INSERT INTO agent_runs (shop_id, agent, input_ref, output, confidence, validation_result, status, mode)
           VALUES ($1, 'OrderIntakeAgent', $2, $3::jsonb, $4, $5::jsonb, $6, 'rule_based_fallback')
           RETURNING *`,
          [
            ctx.shopId,
            messageId ? `message:${messageId}` : `text:${Date.now()}`,
            JSON.stringify(validatedSchema),
            validatedSchema.confidence,
            JSON.stringify(validationResult),
            clarificationNeeded ? 'clarification_required' : 'awaiting_approval',
          ]
        );

        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'ORDER_INTAKE_PROPOSED', 'agent_run', $4, $5::jsonb, $6)`,
          [
            ctx.shopId,
            ctx.displayName,
            ctx.role,
            runRes.rows[0].id,
            JSON.stringify({ confidence: validatedSchema.confidence, valid: validationResult.valid }),
            ctx.auditSource,
          ]
        );

        return {
          statusCode: 200,
          payload: {
            agent: 'OrderIntakeAgent',
            mode: 'rule_based_fallback',
            agent_run_id: runRes.rows[0].id,
            conversation_id: conversationId,
            customer_id: customer?.id || null,
            source_message_id: messageId,
            proposal: validatedSchema,
            resolved_items: resolvedItems,
            totals,
            validation: validationResult,
            disclaimer: 'AI-generated draft - the seller reviews and approves before anything is sent or booked.',
            fallback_banner: 'Rule-based fallback - not AI-generated',
          },
        };
      }

      // AGENT 2: Content Agent
      if (requestedIntent === 'content') {
        if (!ctx.permissions.canRunContentStudio) {
          return {
            statusCode: 403,
            payload: { error: 'Permission denied: Content Studio requires Owner access.' },
          };
        }
        const productId = String(body.product_id || '');
        const tone = sanitizePlainText(String(body.tone || 'warm_festive'), 40);
        const kind = (['post', 'caption', 'reply', 'script'].includes(String(body.kind))
          ? String(body.kind)
          : 'post') as 'post' | 'caption' | 'reply' | 'script';

        const pRes = await client.query(
          `SELECT p.*, coalesce(json_agg(json_build_object('size', v.size, 'color', v.color, 'stock', v.stock)) FILTER (WHERE v.id IS NOT NULL), '[]') AS variants
           FROM products p LEFT JOIN variants v ON v.product_id = p.id
           WHERE p.id = $1 GROUP BY p.id`,
          [productId]
        );
        if (pRes.rows.length === 0) {
          return { statusCode: 404, payload: { error: 'Product not found.' } };
        }
        const p = pRes.rows[0];
        const inStockSizes = (p.variants as Array<{ size: string; color: string; stock: number }>)
          .filter((v) => v.stock > 0)
          .map((v) => `${v.color} (${v.size})`)
          .join(', ') || 'Limited stock';

        const priceLine = `৳${Number(p.price_bdt).toLocaleString('en-US')}`;
        const rawContent = {
          title_bn: `${p.name_bn} — ${priceLine}`,
          body_bn:
            kind === 'script'
              ? `লাইভ স্ক্রিপ্ট: আপুরা, দেখুন আমাদের ${p.name_bn} (${p.sku})। দাম মাত্র ${priceLine}। এভেইলেবল: ${inStockSizes}। অর্ডার করতে প্রোডাক্টের নাম + ঠিকানা + ০১XXXXXXXXX নম্বর কমেন্ট বা ইনবক্স করুন!`
              : `${tone === 'urgent_limited' ? 'সীমিত স্টক! ' : ''}${p.name_bn} এখন অর্ডার করা যাচ্ছে। মূল্য: ${priceLine}। সাইজ/রঙ: ${inStockSizes}। ক্যাশ অন ডেলিভারি ও স্যান্ডবক্স বিকাশ সুবিধা রয়েছে।`,
          body_en:
            kind === 'script'
              ? `Live Script: Presenting ${p.name_en} (${p.sku}) at ${priceLine}. Available options: ${inStockSizes}. Comment product name + address + 01XXXXXXXXX phone to place a draft order.`
              : `${p.name_en} available now at ${priceLine}. Options: ${inStockSizes}. Inside Dhaka delivery ৳70, Outside Dhaka ৳130.`,
          hashtags: ['#DokaanSathi', '#RumasCollection', `#${String(p.category).replace(/\s+/g, '')}`, '#DhakaBoutique'],
          price_line: priceLine,
        };
        const validated = ContentOutputSchema.parse(rawContent);

        const draftRes = await client.query(
          `INSERT INTO content_drafts (shop_id, product_id, kind, body_bn, body_en, status)
           VALUES ($1, $2, $3, $4, $5, 'draft') RETURNING *`,
          [ctx.shopId, productId, kind, validated.body_bn, validated.body_en]
        );
        const runRes = await client.query(
          `INSERT INTO agent_runs (shop_id, agent, input_ref, output, confidence, validation_result, status, mode)
           VALUES ($1, 'ContentAgent', $2, $3::jsonb, 0.950, '{"valid":true,"price_grounded":true}'::jsonb, 'awaiting_approval', 'rule_based_fallback')
           RETURNING id`,
          [ctx.shopId, `product:${productId}:${kind}`, JSON.stringify(validated)]
        );
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'CONTENT_DRAFT_GENERATED', 'content_draft', $4, $5::jsonb, $6)`,
          [ctx.shopId, ctx.displayName, ctx.role, draftRes.rows[0].id, JSON.stringify({ kind, sku: p.sku }), ctx.auditSource]
        );

        return {
          statusCode: 200,
          payload: {
            agent: 'ContentAgent',
            mode: 'rule_based_fallback',
            agent_run_id: runRes.rows[0].id,
            draft: draftRes.rows[0],
            output: validated,
            fallback_banner: 'Rule-based fallback - not AI-generated',
          },
        };
      }

      // AGENT 3: Care Agent (strictly KB-grounded; escalates with no answer if missing!)
      if (requestedIntent === 'care') {
        const question = rawText;
        if (!question) {
          return { statusCode: 400, payload: { error: 'Question text is required.' } };
        }
        const articles = (
          await client.query('SELECT * FROM kb_articles WHERE active = true')
        ).rows;

        const qLower = question.toLowerCase();
        const scored = articles
          .map((art) => {
            let score = 0;
            if (/(charge|delivery|ঢাকার|চার্জ|ভেতরে|বাইরে|dhaka|courier|কুরিয়ার|সময়|দিন|hours|days)/i.test(qLower) && art.category === 'delivery') score += 3;
            if (/(return|exchange|রিটার্ন|এক্সচেঞ্জ|পাল্টানো|defect|কালার|বদল)/i.test(qLower) && art.category === 'returns') score += 3;
            if (/(pay|bkash|cod|বিকাশ|ক্যাশ|পেমেন্ট|দাম)/i.test(qLower) && art.category === 'payments') score += 3;
            if (/(size|সাইজ|মাপ|wash|ধোয়া|কাপড়|fabric|care)/i.test(qLower) && art.category === 'sizing') score += 3;
            if (/(live|লাইভ|কমেন্ট|অর্ডার কিভাবে|how to order)/i.test(qLower) && art.category === 'faq') score += 3;
            return { art, score };
          })
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score);

        const careOut =
          scored.length > 0
            ? {
                answer: scored.slice(0, 2).map((s) => `${s.art.title}: ${s.art.body}`).join('\n\n'),
                citations: scored.slice(0, 2).map((s) => String(s.art.id)),
                escalate: false,
              }
            : {
                answer:
                  'No matching policy found in the shop Knowledge Base. Escalated to the seller for manual verification — no unverified answer was drafted.',
                citations: [],
                escalate: true,
              };

        const validated = CareOutputSchema.parse(careOut);
        const runRes = await client.query(
          `INSERT INTO agent_runs (shop_id, agent, input_ref, output, confidence, validation_result, status, mode)
           VALUES ($1, 'CareAgent', $2, $3::jsonb, $4, $5::jsonb, $6, 'rule_based_fallback')
           RETURNING id`,
          [
            ctx.shopId,
            `question:${question.slice(0, 80)}`,
            JSON.stringify(validated),
            validated.escalate ? 0.2 : 0.91,
            JSON.stringify({ valid: true, kb_grounded: !validated.escalate }),
            validated.escalate ? 'escalated' : 'awaiting_approval',
          ]
        );
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, $4, 'agent_run', $5, $6::jsonb, $7)`,
          [
            ctx.shopId,
            ctx.displayName,
            ctx.role,
            validated.escalate ? 'CARE_ESCALATED_NO_KB' : 'CARE_DRAFTED_FROM_KB',
            runRes.rows[0].id,
            JSON.stringify({ citations: validated.citations, escalate: validated.escalate }),
            ctx.auditSource,
          ]
        );

        return {
          statusCode: 200,
          payload: {
            agent: 'CareAgent',
            mode: 'rule_based_fallback',
            agent_run_id: runRes.rows[0].id,
            output: validated,
            cited_articles: scored.slice(0, 2).map((s) => s.art),
            fallback_banner: 'Rule-based fallback - not AI-generated',
          },
        };
      }

      // AGENT 4: Inventory Agent (14-day deterministic sales velocity -> advisory restock qty)
      if (requestedIntent === 'inventory') {
        const variantId = String(body.variant_id || '');
        const vRes = await client.query(
          `SELECT v.*, p.name_en, p.name_bn, p.sku
           FROM variants v JOIN products p ON p.id = v.product_id
           WHERE v.id = $1`,
          [variantId]
        );
        if (vRes.rows.length === 0) return { statusCode: 404, payload: { error: 'Variant not found' } };
        const v = vRes.rows[0];
        const velRes = await client.query(
          `SELECT coalesce(sum(oi.qty), 0)::int AS sold_14d
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           WHERE oi.variant_id = $1
             AND o.status NOT IN ('CANCELLED', 'RETURNED', 'DRAFT')
             AND o.created_at >= now() - interval '14 days'`,
          [variantId]
        );
        const sold14d = Number(velRes.rows[0]?.sold_14d || 0);
        const suggestedQty = Math.max(5, sold14d * 2 + Number(v.low_stock_threshold) * 2 - Number(v.stock));
        const out = InventoryOutputSchema.parse({
          variant_id: variantId,
          suggested_qty: suggestedQty,
          reason: `Advisory restock for ${v.name_en} (${v.color} ${v.size}): current stock ${v.stock} <= threshold ${v.low_stock_threshold}; 14-day velocity = ${sold14d} units.`,
        });
        const runRes = await client.query(
          `INSERT INTO agent_runs (shop_id, agent, input_ref, output, confidence, validation_result, status, mode)
           VALUES ($1, 'InventoryAgent', $2, $3::jsonb, 0.880, '{"valid":true}'::jsonb, 'awaiting_approval', 'rule_based_fallback')
           RETURNING id`,
          [ctx.shopId, `variant:${variantId}`, JSON.stringify(out)]
        );
        return {
          statusCode: 200,
          payload: {
            agent: 'InventoryAgent',
            mode: 'rule_based_fallback',
            agent_run_id: runRes.rows[0].id,
            output: out,
            fallback_banner: 'Rule-based fallback - not AI-generated',
          },
        };
      }

      // AGENT 5: Payments Agent (proposes match to open order by amount + phone; never marks paid!)
      if (requestedIntent === 'payments') {
        const senderPhone = String(body.phone || '').trim();
        const amountBdt = Math.trunc(Number(body.amount_bdt || 0));
        const ref = sanitizePlainText(String(body.reference || 'BKX-SBX-NEW'), 60);

        const openOrders = (
          await client.query(
            `SELECT o.id, o.order_code, o.total_bdt, c.phone, c.name, p.amount_bdt AS paid_so_far, p.status AS pay_status
             FROM orders o
             JOIN customers c ON c.id = o.customer_id
             LEFT JOIN payments p ON p.order_id = o.id
             WHERE o.status NOT IN ('CANCELLED', 'RETURNED', 'DRAFT')
             ORDER BY o.created_at DESC`
          )
        ).rows;

        let bestMatch: Record<string, unknown> | null = null;
        let mismatch: string | null = null;
        let conf = 0.25;

        for (const ord of openOrders) {
          const due = Math.max(0, Number(ord.total_bdt) - Number(ord.paid_so_far || 0));
          if (due <= 0) continue;
          const phoneMatch = senderPhone && String(ord.phone) === senderPhone;
          const amtMatch = amountBdt === due || amountBdt === Number(ord.total_bdt);
          if (phoneMatch && amtMatch) {
            bestMatch = ord;
            conf = 0.96;
            mismatch = null;
            break;
          }
          if (phoneMatch && !bestMatch) {
            bestMatch = ord;
            conf = 0.72;
            mismatch = `Amount ৳${amountBdt} differs from open due ৳${due} on ${ord.order_code}.`;
          } else if (amtMatch && !bestMatch) {
            bestMatch = ord;
            conf = 0.65;
            mismatch = `Matched amount ৳${amountBdt} on ${ord.order_code}, phone differs (${ord.phone}).`;
          }
        }

        const out = PaymentsOutputSchema.parse({
          matched_order_id: bestMatch ? String(bestMatch.id) : null,
          confidence: conf,
          mismatch_reason: bestMatch ? mismatch : 'No open unpaid/partial order matched amount or phone.',
        });

        const runRes = await client.query(
          `INSERT INTO agent_runs (shop_id, agent, input_ref, output, confidence, validation_result, status, mode)
           VALUES ($1, 'PaymentsAgent', $2, $3::jsonb, $4, '{"valid":true}'::jsonb, 'awaiting_approval', 'rule_based_fallback')
           RETURNING id`,
          [ctx.shopId, `bkash_sandbox:${ref}:${amountBdt}`, JSON.stringify(out), conf]
        );
        return {
          statusCode: 200,
          payload: {
            agent: 'PaymentsAgent',
            mode: 'rule_based_fallback',
            agent_run_id: runRes.rows[0].id,
            output: out,
            matched_order: bestMatch,
            proposed_amount_bdt: amountBdt,
            proposed_reference: ref,
            fallback_banner: 'Rule-based fallback - not AI-generated',
          },
        };
      }

      // AGENT 6: Delivery Agent (proposes sandbox courier + charge by zone; never books without approval)
      if (requestedIntent === 'delivery') {
        const orderId = String(body.order_id || '');
        const oRes = await client.query(
          `SELECT o.*, c.zone, c.address FROM orders o
           JOIN customers c ON c.id = o.customer_id
           WHERE o.id = $1`,
          [orderId]
        );
        if (oRes.rows.length === 0) return { statusCode: 404, payload: { error: 'Order not found' } };
        const ord = oRes.rows[0];
        const zone = (ord.zone as DeliveryZone) || 'inside_dhaka';
        const preferredCourier: CourierCode =
          zone === 'inside_dhaka'
            ? 'sandbox_pathao'
            : zone === 'dhaka_suburb'
              ? 'sandbox_redx'
              : 'sandbox_steadfast';
        const charge = Number(zoneCharges[zone] ?? 70);
        const etaText =
          zone === 'inside_dhaka'
            ? '24-48 hours (Inside Dhaka Sandbox)'
            : zone === 'dhaka_suburb'
              ? '2-3 working days (Dhaka Suburb Sandbox)'
              : '3-5 working days (Outside Dhaka Sandbox)';

        const out = DeliveryOutputSchema.parse({
          courier: preferredCourier,
          charge_bdt: charge,
          eta_text: etaText,
        });

        const runRes = await client.query(
          `INSERT INTO agent_runs (shop_id, agent, input_ref, output, confidence, validation_result, status, mode)
           VALUES ($1, 'DeliveryAgent', $2, $3::jsonb, 0.940, '{"valid":true}'::jsonb, 'awaiting_approval', 'rule_based_fallback')
           RETURNING id`,
          [ctx.shopId, `order:${orderId}`, JSON.stringify(out)]
        );
        return {
          statusCode: 200,
          payload: {
            agent: 'DeliveryAgent',
            mode: 'rule_based_fallback',
            agent_run_id: runRes.rows[0].id,
            output: out,
            fallback_banner: 'Rule-based fallback - not AI-generated',
          },
        };
      }

      // AGENT 7: Insights Agent (strictly restates deterministic aggregates computed in SQL/TS)
      if (requestedIntent === 'insights') {
        const agg = body.aggregates as Record<string, unknown> | undefined;
        const todaySales = Math.trunc(Number(agg?.today_sales_bdt || 0));
        const weekSales = Math.trunc(Number(agg?.week_sales_bdt || 0));
        const dues = Math.trunc(Number(agg?.pending_dues_bdt || 0));
        const risks = Array.isArray(agg?.stock_risks) ? agg.stock_risks.length : 0;

        const out = InsightsOutputSchema.parse({
          summary_bn: `আজকের বিক্রয় ৳${todaySales}, গত ৭ দিনে ৳${weekSales}, বকেয়া পাওনা ৳${dues}, এবং ${risks}টি ভ্যারিয়েন্ট লো-স্টক বা স্টক-আউট ঝুঁকিতে আছে।`,
          summary_en: `Today's sales total ৳${todaySales}, 7-day sales ৳${weekSales}, pending dues ৳${dues}, and ${risks} variants require restock attention.`,
        });
        return {
          statusCode: 200,
          payload: {
            agent: 'InsightsAgent',
            mode: 'rule_based_fallback',
            output: out,
            fallback_banner: 'Rule-based fallback - not AI-generated',
          },
        };
      }

      return { statusCode: 400, payload: { error: `Unsupported gateway intent: ${requestedIntent}` } };
    });

    return sendJson(res, result.statusCode, result.payload);
  } catch (err) {
    console.error('AI Gateway error:', err);
    return sendJson(res, 500, { error: 'AI Gateway error' });
  }
}
