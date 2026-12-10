import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import authHandler from '../api/auth.js';
import shopHandler from '../api/shop.js';
import gatewayHandler from '../api/gateway.js';
import ordersHandler from '../api/orders.js';
import adminHandler from '../api/admin.js';
import healthHandler from '../api/health.js';

function loadEnvLocal(): void {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i === -1) continue;
    const k = t.slice(0, i).trim();
    const v = t.slice(i + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const port = Number(process.env.API_PORT || 3001);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
  if (url.pathname === '/api/auth') return authHandler(req, res);
  if (url.pathname === '/api/shop') return shopHandler(req, res);
  if (url.pathname === '/api/gateway') return gatewayHandler(req, res);
  if (url.pathname === '/api/orders') return ordersHandler(req, res);
  if (url.pathname === '/api/admin') return adminHandler(req, res);
  if (url.pathname === '/api/health') return healthHandler(req, res);

  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(port, '127.0.0.1', () => {
  console.log(`DokaanSathi API dev server listening at http://127.0.0.1:${port}`);
});
