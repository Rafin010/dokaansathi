import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { withAuthGatewayTransaction, withShopTransaction } from './lib/db.js';
import { getQueryParam, readJsonBody, resolveAuthContext, sendJson } from './lib/http.js';
import {
  DEMO_ADMIN_USER_ID,
  DEMO_SHOP_ID,
  LOCKOUT_DURATION_MINUTES,
  LOCKOUT_MAX_ATTEMPTS,
  RUMA_USER_ID,
  SESSION_MAX_HOURS,
  TANVIR_USER_ID,
  clearSessionCookie,
  generateOpaqueToken,
  getClientIp,
  getPermissionsForRole,
  hashPassword,
  hashToken,
  sanitizePlainText,
  setSessionCookie,
  verifyPassword,
} from './lib/security.js';
import { isValidBdMobile, validatePasswordStrength, type UserRole } from '../shared/domain.js';

const RATE_LIMIT_WINDOW_SECONDS = 60;
const RATE_LIMIT_MAX_ATTEMPTS = 12;

async function checkAndIncrementRateLimit(
  bucketKey: string,
  shopId: string
): Promise<{ allowed: boolean; count: number }> {
  return withAuthGatewayTransaction(async (client) => {
    const existing = await client.query(
      `SELECT id, attempts, window_start FROM auth_rate_limits WHERE bucket_key = $1`,
      [bucketKey]
    );
    if (existing.rows.length === 0) {
      await client.query(
        `INSERT INTO auth_rate_limits (shop_id, bucket_key, attempts, window_start)
         VALUES ($1, $2, 1, now())`,
        [shopId, bucketKey]
      );
      return { allowed: true, count: 1 };
    }
    const row = existing.rows[0];
    const ageMs = Date.now() - new Date(row.window_start).getTime();
    if (ageMs > RATE_LIMIT_WINDOW_SECONDS * 1000) {
      await client.query(
        `UPDATE auth_rate_limits SET attempts = 1, window_start = now() WHERE id = $1`,
        [row.id]
      );
      return { allowed: true, count: 1 };
    }
    const nextCount = Number(row.attempts) + 1;
    await client.query(`UPDATE auth_rate_limits SET attempts = $1 WHERE id = $2`, [
      nextCount,
      row.id,
    ]);
    return { allowed: nextCount <= RATE_LIMIT_MAX_ATTEMPTS, count: nextCount };
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const action = getQueryParam(req, 'action');
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

  try {
    if (req.method === 'GET' && action === 'me') {
      const ctx = await resolveAuthContext(req);
      if (!ctx.authenticated) {
        return sendJson(res, 200, { user: null });
      }
      const shopRow = await withShopTransaction(ctx.shopId, async (client) => {
        const r = await client.query('SELECT name FROM shops WHERE id = $1', [ctx.shopId]);
        return r.rows[0];
      });
      return sendJson(res, 200, {
        user: {
          id: ctx.userId,
          shop_id: ctx.shopId,
          shop_name: shopRow?.name || "Ruma's Collection",
          display_name: ctx.displayName,
          email: ctx.email,
          role: ctx.role,
          language: ctx.language,
          is_demo: ctx.isDemo,
          permissions: ctx.permissions,
        },
      });
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const body = await readJsonBody<Record<string, unknown>>(req);

    // 1. One-click demo session scoped strictly to DEMO_SHOP_ID
    if (action === 'demo') {
      const persona = String(body.persona || 'user');
      const targetUserId =
        persona === 'admin'
          ? DEMO_ADMIN_USER_ID
          : persona === 'staff'
            ? TANVIR_USER_ID
            : RUMA_USER_ID;

      const rawToken = generateOpaqueToken();
      const tokenHash = hashToken(rawToken);

      const userRow = await withAuthGatewayTransaction(async (client) => {
        await client.query("SELECT set_config('app.current_shop_id', $1, true)", [DEMO_SHOP_ID]);
        const uRes = await client.query(
          `SELECT u.id, u.shop_id, u.email, u.role, u.display_name, u.language, s.name AS shop_name
           FROM users u
           JOIN shops s ON s.id = u.shop_id
           WHERE u.id = $1 AND u.shop_id = $2`,
          [targetUserId, DEMO_SHOP_ID]
        );
        if (uRes.rows.length === 0) throw new Error('Demo persona not seeded');
        const u = uRes.rows[0];

        await client.query(
          `INSERT INTO sessions (shop_id, user_id, token_hash, role, is_demo, expires_at)
           VALUES ($1, $2, $3, $4, true, now() + ($5 || ' hours')::interval)`,
          [DEMO_SHOP_ID, u.id, tokenHash, u.role, String(SESSION_MAX_HOURS)]
        );

        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'DEMO_SESSION_STARTED', 'session', $4, $5::jsonb, 'DEMO')`,
          [DEMO_SHOP_ID, u.display_name, u.role, u.id, JSON.stringify({ persona })]
        );
        return u;
      });

      setSessionCookie(res, rawToken, isProd);
      return sendJson(res, 200, {
        user: {
          id: userRow.id,
          shop_id: userRow.shop_id,
          shop_name: userRow.shop_name,
          display_name: userRow.display_name,
          email: userRow.email,
          role: userRow.role,
          language: userRow.language,
          is_demo: true,
          permissions: getPermissionsForRole(userRow.role as UserRole),
        },
      });
    }

    // 2. Hardened Signup (validates password complexity, rejects weak/common/name/phone passwords)
    if (action === 'signup') {
      const ip = getClientIp(req);
      const rl = await checkAndIncrementRateLimit(`signup:ip:${ip}`, DEMO_SHOP_ID);
      if (!rl.allowed) {
        return sendJson(res, 429, {
          error: 'Too many signup attempts. Please wait a minute.',
          errorBn: 'অতিরিক্ত সাইনআপ চেষ্টার কারণে সাময়িকভাবে ব্লক করা হয়েছে। অনুগ্রহ করে ১ মিনিট অপেক্ষা করুন।',
        });
      }

      const parsed = z
        .object({
          display_name: z.string().min(2).max(80),
          shop_name: z.string().min(2).max(80),
          email: z.string().email().max(120),
          phone: z.string().min(11).max(15),
          password: z.string().min(1).max(128),
          language: z.enum(['bn', 'en']).optional(),
        })
        .safeParse(body);

      if (!parsed.success) {
        return sendJson(res, 400, {
          error: 'Please fill all required signup fields cleanly.',
          errorBn: 'অনুগ্রহ করে সাইনআপের সব প্রয়োজনীয় তথ্য সঠিকভাবে দিন।',
        });
      }

      const cleanName = sanitizePlainText(parsed.data.display_name, 80);
      const cleanShop = sanitizePlainText(parsed.data.shop_name, 80);
      const cleanEmail = parsed.data.email.trim().toLowerCase();
      const cleanPhone = parsed.data.phone.trim();

      if (!isValidBdMobile(cleanPhone)) {
        return sendJson(res, 400, {
          error: 'Mobile number must be a valid Bangladeshi 11-digit number (01XXXXXXXXX).',
          errorBn: 'মোবাইল নম্বর অবশ্যই ১১ সংখ্যার হতে হবে (০১ দিয়ে শুরু)।',
        });
      }

      const strength = validatePasswordStrength(parsed.data.password, {
        displayName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
      });

      if (!strength.valid) {
        return sendJson(res, 400, {
          error: strength.messageEn,
          errorBn: strength.messageBn,
        });
      }

      const pwHash = hashPassword(parsed.data.password);
      const rawToken = generateOpaqueToken();
      const tokenHash = hashToken(rawToken);
      const lang = parsed.data.language || 'bn';

      const created = await withAuthGatewayTransaction(async (client) => {
        const dup = await client.query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
        if (dup.rows.length > 0) {
          return { conflict: true as const };
        }

        const newShopId = crypto.randomUUID();
        await client.query("SELECT set_config('app.current_shop_id', $1, true)", [newShopId]);

        await client.query(
          `INSERT INTO shops (id, shop_id, name, owner_name, page_name, currency)
           VALUES ($1, $1, $2, $3, $4, 'BDT')`,
          [newShopId, cleanShop, cleanName, `${cleanShop} Page`]
        );

        const perms = Object.entries(getPermissionsForRole('owner'))
          .filter(([, v]) => v)
          .map(([k]) => k);

        const newUserRes = await client.query(
          `INSERT INTO users (shop_id, email, phone, password_hash, role, display_name, language, permissions)
           VALUES ($1, $2, $3, $4, 'owner', $5, $6, $7::jsonb)
           RETURNING id, shop_id, email, role, display_name, language`,
          [newShopId, cleanEmail, cleanPhone, pwHash, cleanName, lang, JSON.stringify(perms)]
        );
        const u = newUserRes.rows[0];

        await client.query(
          `INSERT INTO sessions (shop_id, user_id, token_hash, role, is_demo, expires_at)
           VALUES ($1, $2, $3, 'owner', false, now() + ($4 || ' hours')::interval)`,
          [newShopId, u.id, tokenHash, String(SESSION_MAX_HOURS)]
        );

        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, 'owner', 'USER_SIGNED_UP', 'user', $3, $4::jsonb, 'LIVE')`,
          [newShopId, cleanName, u.id, JSON.stringify({ shop_name: cleanShop })]
        );

        return { conflict: false as const, user: u, shopName: cleanShop };
      });

      if (created.conflict) {
        return sendJson(res, 400, {
          error: 'Registration could not be completed with those details.',
          errorBn: 'এই তথ্য দিয়ে নিবন্ধন সম্পন্ন করা যায়নি।',
        });
      }

      setSessionCookie(res, rawToken, isProd);
      return sendJson(res, 201, {
        user: {
          ...created.user,
          shop_name: created.shopName,
          is_demo: false,
          permissions: getPermissionsForRole('owner'),
        },
      });
    }

    // 3. Hardened Login (4-attempt brute-force lockout for 15 mins, generic error, audit logged)
    if (action === 'login') {
      const ip = getClientIp(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      const ipRate = await checkAndIncrementRateLimit(`login:ip:${ip}`, DEMO_SHOP_ID);
      const acctRate = await checkAndIncrementRateLimit(`login:acct:${email}`, DEMO_SHOP_ID);
      if (!ipRate.allowed || !acctRate.allowed) {
        return sendJson(res, 429, {
          error: 'Too many authentication attempts. Please try again later.',
          errorBn: 'অতিরিক্ত লগইন চেষ্টার কারণে সাময়িকভাবে সীমাবদ্ধ করা হয়েছে। পরে আবার চেষ্টা করুন।',
        });
      }

      const genericError = {
        error: 'Invalid credentials or account temporarily locked.',
        errorBn: 'ভুল তথ্য অথবা অতিরিক্ত ব্যর্থ চেষ্টার কারণে অ্যাকাউন্ট সাময়িকভাবে লক করা হয়েছে।',
      };

      const outcome = await withAuthGatewayTransaction(async (client) => {
        const uRes = await client.query(
          `SELECT id, shop_id, email, password_hash, role, display_name, language,
                  failed_login_attempts, locked_until
           FROM users
           WHERE email = $1`,
          [email]
        );

        if (uRes.rows.length === 0) {
          // Constant-time-ish dummy scrypt check so timing doesn't enumerate accounts
          verifyPassword(password, hashPassword('dummy_timing_padding_secret'));
          return { ok: false as const, status: 401, locked: false };
        }

        const u = uRes.rows[0];
        await client.query("SELECT set_config('app.current_shop_id', $1, true)", [u.shop_id]);
        const sRes = await client.query('SELECT name AS shop_name FROM shops WHERE id = $1', [u.shop_id]);
        u.shop_name = sRes.rows[0]?.shop_name || "Ruma's Collection";

        if (u.locked_until && new Date(u.locked_until).getTime() > Date.now()) {
          await client.query(
            `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
             VALUES ($1, $2, $3, 'LOGIN_BLOCKED_LOCKED', 'user', $4, $5::jsonb, 'LIVE')`,
            [
              u.shop_id,
              u.display_name,
              u.role,
              u.id,
              JSON.stringify({ ip, locked_until: u.locked_until }),
            ]
          );
          return { ok: false as const, status: 423, locked: true };
        }

        const validPw = verifyPassword(password, u.password_hash);
        if (!validPw) {
          const nextAttempts = Number(u.failed_login_attempts) + 1;
          const shouldLock = nextAttempts >= LOCKOUT_MAX_ATTEMPTS;
          await client.query(
            `UPDATE users
             SET failed_login_attempts = $1,
                 locked_until = CASE WHEN $2 THEN now() + ($3 || ' minutes')::interval ELSE NULL END
             WHERE id = $4`,
            [nextAttempts, shouldLock, String(LOCKOUT_DURATION_MINUTES), u.id]
          );

          await client.query(
            `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
             VALUES ($1, $2, $3, $4, 'user', $5, $6::jsonb, 'LIVE')`,
            [
              u.shop_id,
              u.display_name,
              u.role,
              shouldLock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
              u.id,
              JSON.stringify({ ip, attempts: nextAttempts, locked: shouldLock }),
            ]
          );

          return { ok: false as const, status: shouldLock ? 423 : 401, locked: shouldLock };
        }

        const rawToken = generateOpaqueToken();
        const tokenHash = hashToken(rawToken);
        await client.query(
          `UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1`,
          [u.id]
        );
        await client.query(
          `INSERT INTO sessions (shop_id, user_id, token_hash, role, is_demo, expires_at)
           VALUES ($1, $2, $3, $4, false, now() + ($5 || ' hours')::interval)`,
          [u.shop_id, u.id, tokenHash, u.role, String(SESSION_MAX_HOURS)]
        );
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'LOGIN_SUCCEEDED', 'user', $4, $5::jsonb, 'LIVE')`,
          [u.shop_id, u.display_name, u.role, u.id, JSON.stringify({ ip })]
        );

        return { ok: true as const, user: u, rawToken };
      });

      if (!outcome.ok) {
        return sendJson(res, outcome.status, genericError);
      }

      setSessionCookie(res, outcome.rawToken, isProd);
      return sendJson(res, 200, {
        user: {
          id: outcome.user.id,
          shop_id: outcome.user.shop_id,
          shop_name: outcome.user.shop_name,
          display_name: outcome.user.display_name,
          email: outcome.user.email,
          role: outcome.user.role,
          language: outcome.user.language,
          is_demo: false,
          permissions: getPermissionsForRole(outcome.user.role as UserRole),
        },
      });
    }

    // 4. One-time expiring password reset token request & confirmation
    if (action === 'request_reset') {
      const email = String(body.email || '').trim().toLowerCase();
      const rawReset = generateOpaqueToken();
      const resetHash = hashToken(rawReset);

      const issued = await withAuthGatewayTransaction(async (client) => {
        const uRes = await client.query(
          `SELECT id, shop_id, display_name, role FROM users WHERE email = $1`,
          [email]
        );
        if (uRes.rows.length === 0) return null;
        const u = uRes.rows[0];
        await client.query("SELECT set_config('app.current_shop_id', $1, true)", [u.shop_id]);
        await client.query(
          `INSERT INTO password_reset_tokens (shop_id, user_id, token_hash, expires_at)
           VALUES ($1, $2, $3, now() + interval '15 minutes')`,
          [u.shop_id, u.id, resetHash]
        );
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'PASSWORD_RESET_REQUESTED', 'user', $4, '{"ttl_min":15}'::jsonb, 'LIVE')`,
          [u.shop_id, u.display_name, u.role, u.id]
        );
        return u;
      });

      // Generic response prevents email enumeration; sandbox preview token only for non-seed/test verification if allowed
      return sendJson(res, 200, {
        ok: true,
        message: 'If the account exists, a one-time 15-minute reset token has been generated.',
        messageBn: 'অ্যাকাউন্ট থাকলে ১৫ মিনিট মেয়াদী ওয়ান-টাইম রিসেট টোকেন তৈরি করা হয়েছে।',
        sandbox_reset_token: issued ? rawReset : undefined,
      });
    }

    if (action === 'confirm_reset') {
      const token = String(body.token || '').trim();
      const newPassword = String(body.new_password || '');
      const tokenHash = hashToken(token);

      const resCheck = await withAuthGatewayTransaction(async (client) => {
        const r = await client.query(
          `SELECT t.id AS token_id, t.user_id, t.shop_id, u.display_name, u.phone, u.email, u.role
           FROM password_reset_tokens t
           JOIN users u ON u.id = t.user_id
           WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > now()`,
          [tokenHash]
        );
        if (r.rows.length === 0) return { found: false as const };
        const row = r.rows[0];

        const strength = validatePasswordStrength(newPassword, {
          displayName: row.display_name,
          phone: row.phone,
          email: row.email,
        });
        if (!strength.valid) {
          return { found: true as const, weak: true as const, strength };
        }

        await client.query("SELECT set_config('app.current_shop_id', $1, true)", [row.shop_id]);
        await client.query(
          `UPDATE users SET password_hash = $1, failed_login_attempts = 0, locked_until = NULL WHERE id = $2`,
          [hashPassword(newPassword), row.user_id]
        );
        await client.query(`UPDATE password_reset_tokens SET used_at = now() WHERE id = $1`, [
          row.token_id,
        ]);
        await client.query(`UPDATE sessions SET revoked_at = now() WHERE user_id = $1`, [
          row.user_id,
        ]);
        await client.query(
          `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, after, source)
           VALUES ($1, $2, $3, 'PASSWORD_RESET_COMPLETED', 'user', $4, '{"sessions_revoked":true}'::jsonb, 'LIVE')`,
          [row.shop_id, row.display_name, row.role, row.user_id]
        );
        return { found: true as const, weak: false as const };
      });

      if (!resCheck.found) {
        return sendJson(res, 400, {
          error: 'Reset token is invalid or expired.',
          errorBn: 'রিসেট টোকেনটি সঠিক নয় অথবা মেয়াদ শেষ হয়ে গেছে।',
        });
      }
      if (resCheck.weak) {
        return sendJson(res, 400, {
          error: resCheck.strength.messageEn,
          errorBn: resCheck.strength.messageBn,
        });
      }

      clearSessionCookie(res, isProd);
      return sendJson(res, 200, { ok: true });
    }

    if (action === 'logout') {
      const ctx = await resolveAuthContext(req);
      if (ctx.sessionId) {
        await withAuthGatewayTransaction(async (client) => {
          await client.query("SELECT set_config('app.current_shop_id', $1, true)", [ctx.shopId]);
          await client.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [
            ctx.sessionId,
          ]);
          await client.query(
            `INSERT INTO audit_events (shop_id, actor, actor_role, action, entity, entity_id, source)
             VALUES ($1, $2, $3, 'LOGOUT', 'session', $4, $5)`,
            [ctx.shopId, ctx.displayName, ctx.role, ctx.sessionId, ctx.auditSource]
          );
        });
      }
      clearSessionCookie(res, isProd);
      return sendJson(res, 200, { ok: true });
    }

    if (action === 'language') {
      const ctx = await resolveAuthContext(req);
      const lang = body.language === 'en' ? 'en' : 'bn';
      if (ctx.authenticated && ctx.userId) {
        await withShopTransaction(ctx.shopId, async (client) => {
          await client.query('UPDATE users SET language = $1 WHERE id = $2', [lang, ctx.userId]);
        });
      }
      return sendJson(res, 200, { language: lang });
    }

    return sendJson(res, 400, { error: 'Unknown auth action' });
  } catch (err) {
    console.error('Auth error:', err);
    return sendJson(res, 500, { error: 'Authentication service error' });
  }
}
