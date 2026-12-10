import type { IncomingMessage, ServerResponse } from 'node:http';
import { withAuthGatewayTransaction } from './db.js';
import {
  DEMO_SHOP_ID,
  SESSION_IDLE_MINUTES,
  getPermissionsForRole,
  hashToken,
  parseCookies,
} from './security.js';
import type { Language, RolePermissions, UserRole } from '../../shared/domain.js';

export interface AuthContext {
  authenticated: boolean;
  userId: string | null;
  shopId: string;
  displayName: string;
  email: string | null;
  role: UserRole;
  language: Language;
  isDemo: boolean;
  permissions: RolePermissions;
  auditSource: 'DEMO' | 'LIVE';
  sessionId: string | null;
}

export async function readJsonBody<T = Record<string, unknown>>(
  req: IncomingMessage & { body?: unknown },
  maxBytes = 65536
): Promise<T> {
  if (req.body && typeof req.body === 'object') {
    return req.body as T;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error('Request payload too large');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export async function resolveAuthContext(req: IncomingMessage): Promise<AuthContext> {
  const cookies = parseCookies(req);
  const rawToken = cookies.ds_session;

  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    const sessionRow = await withAuthGatewayTransaction(async (client) => {
      const q = await client.query(
        `SELECT s.id AS session_id, s.shop_id, s.user_id, s.role, s.is_demo,
                u.display_name, u.email, u.language
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1
           AND s.revoked_at IS NULL
           AND s.expires_at > now()
           AND s.last_active_at > now() - ($2 || ' minutes')::interval`,
        [tokenHash, String(SESSION_IDLE_MINUTES)]
      );
      if (q.rows.length === 0) return null;
      await client.query('UPDATE sessions SET last_active_at = now() WHERE id = $1', [
        q.rows[0].session_id,
      ]);
      return q.rows[0];
    });

    if (sessionRow) {
      const role = sessionRow.role as UserRole;
      return {
        authenticated: true,
        userId: sessionRow.user_id,
        shopId: sessionRow.shop_id,
        displayName: sessionRow.display_name,
        email: sessionRow.email,
        role,
        language: (sessionRow.language as Language) || 'bn',
        isDemo: Boolean(sessionRow.is_demo),
        permissions: getPermissionsForRole(role),
        auditSource: sessionRow.is_demo ? 'DEMO' : 'LIVE',
        sessionId: sessionRow.session_id,
      };
    }
  }

  // Anonymous public access is strictly read-only and pinned to the seeded demo shop
  return {
    authenticated: false,
    userId: null,
    shopId: DEMO_SHOP_ID,
    displayName: 'Public Demo Observer',
    email: null,
    role: 'viewer',
    language: 'bn',
    isDemo: true,
    permissions: getPermissionsForRole('viewer'),
    auditSource: 'DEMO',
    sessionId: null,
  };
}

export function getQueryParam(req: IncomingMessage, key: string): string {
  const url = new URL(req.url || '/', 'http://localhost');
  return url.searchParams.get(key) || '';
}
