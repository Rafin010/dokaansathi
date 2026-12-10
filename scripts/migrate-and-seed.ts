import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { seedDemoShop } from '../api/lib/seedData.js';

function loadEnvLocal(): void {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main(): Promise<void> {
  loadEnvLocal();
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL is not set.');
  }

  const pool = new Pool({
    connectionString: dbUrl,
    ssl: dbUrl.includes('localhost') ? false : { rejectUnauthorized: false },
  });

  const client = await pool.connect();
  try {
    const sqlPath = path.resolve(process.cwd(), 'sql/001_schema_and_rls.sql');
    const schemaSql = fs.readFileSync(sqlPath, 'utf8');
    console.log('Applying schema and RLS policies...');
    await client.query(schemaSql);

    console.log('Seeding Ruma\'s Collection + hidden RLS test tenant...');
    await client.query('BEGIN');
    await seedDemoShop(client);
    await client.query('COMMIT');

    const counts = await client.query(`
      SELECT
        (SELECT count(*)::int FROM shops) AS shops,
        (SELECT count(*)::int FROM users) AS users,
        (SELECT count(*)::int FROM products) AS products,
        (SELECT count(*)::int FROM variants) AS variants,
        (SELECT count(*)::int FROM customers) AS customers,
        (SELECT count(*)::int FROM conversations) AS conversations,
        (SELECT count(*)::int FROM messages) AS messages,
        (SELECT count(*)::int FROM orders) AS orders,
        (SELECT count(*)::int FROM payments) AS payments,
        (SELECT count(*)::int FROM shipments) AS shipments,
        (SELECT count(*)::int FROM kb_articles) AS kb_articles,
        (SELECT count(*)::int FROM memory_entries) AS memory_entries,
        (SELECT count(*)::int FROM audit_events) AS audit_events
    `);
    console.log('Seed summary:', counts.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Migration/seed failed:', err);
  process.exit(1);
});
