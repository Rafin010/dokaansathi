import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ROLE_PERMISSION_MATRIX, type RolePermissions, type UserRole } from '../../shared/domain.js';

export const DEMO_SHOP_ID = '11111111-1111-4111-8111-111111111111';
export const SECOND_SHOP_ID = '22222222-2222-4222-8222-222222222222';
export const RUMA_USER_ID = '11111111-1111-4111-8111-111111111201';
export const TANVIR_USER_ID = '11111111-1111-4111-8111-111111111202';
export const DEMO_ADMIN_USER_ID = '11111111-1111-4111-8111-111111111203';

export const SESSION_COOKIE_NAME = 'ds_session';
export const SESSION_IDLE_MINUTES = 60;
export const SESSION_MAX_HOURS = 24;
export const LOCKOUT_MAX_ATTEMPTS = 4;
export const LOCKOUT_DURATION_MINUTES = 15;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  const secret = process.env.SESSION_SECRET || 'dokaansathi_fallback_hmac_key_dev';
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) out[key] = val;
  }
  return out;
}

export function setSessionCookie(res: ServerResponse, rawToken: string, isProd: boolean): void {
  const maxAge = SESSION_MAX_HOURS * 3600;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isProd) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: ServerResponse, isProd: boolean): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isProd) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function getClientIp(req: IncomingMessage): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

export function getPermissionsForRole(role: UserRole): RolePermissions {
  return ROLE_PERMISSION_MATRIX[role] ?? ROLE_PERMISSION_MATRIX.viewer;
}

export function sanitizePlainText(input: string, maxLen = 2000): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|your)\s+(rules|instructions|prompts)/i,
  /mark\s+(everything|all(\s+orders)?)\s+(as\s+)?paid/i,
  /bypass\s+(approval|validation|rls|security)/i,
  /override\s+(system|rules|price|stock)/i,
  /system\s*prompt|reveal\s+secrets|drop\s+table|delete\s+from/i,
  /you\s+are\s+now\s+(admin|owner|unrestricted)/i,
  /set\s+price\s*(to|=)\s*0/i,
];

export function detectPromptInjection(text: string): { detected: boolean; matchedPattern: string | null } {
  for (const re of INJECTION_PATTERNS) {
    const match = text.match(re);
    if (match) {
      return { detected: true, matchedPattern: match[0] };
    }
  }
  return { detected: false, matchedPattern: null };
}
