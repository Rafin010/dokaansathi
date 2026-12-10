import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAppPool } from './lib/db.js';
import { sendJson } from './lib/http.js';

export default async function handler(_req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const r = await getAppPool().query('SELECT now() AS db_time');
    return sendJson(res, 200, {
      status: 'ok',
      service: 'dokaansathi-api',
      db_connected: true,
      db_time: r.rows[0]?.db_time,
      ai_mode: process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY ? 'llm_connected' : 'rule_based_fallback',
      sandbox_adapters: {
        meta_facebook: 'SANDBOX',
        whatsapp: 'SANDBOX',
        bkash: 'SANDBOX',
        couriers: 'SANDBOX',
      },
    });
  } catch (err) {
    console.error('Health check failed:', err);
    return sendJson(res, 500, { status: 'error', db_connected: false });
  }
}
