import { Pool, type PoolClient } from 'pg';

let appPool: Pool | null = null;
let adminPool: Pool | null = null;

function createPool(connectionString: string, max = 5): Pool {
  return new Pool({
    connectionString,
    max,
    ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
      ? false
      : { rejectUnauthorized: false },
  });
}

export function getAppPool(): Pool {
  if (!appPool) {
    const url = process.env.APP_DATABASE_URL || process.env.DATABASE_URL;
    if (!url) {
      throw new Error('APP_DATABASE_URL or DATABASE_URL must be configured on the server.');
    }
    appPool = createPool(url, 8);
  }
  return appPool;
}

export function getAdminPool(): Pool {
  if (!adminPool) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error('DATABASE_URL must be configured on the server.');
    }
    adminPool = createPool(url, 3);
  }
  return adminPool;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function withShopTransaction<T>(
  shopId: string,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  if (!UUID_RE.test(shopId)) {
    throw new Error('Invalid shop_id scope');
  }
  const client = await getAppPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.current_shop_id', $1, true)", [shopId]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function withAuthGatewayTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getAppPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.auth_mode', 'auth_gateway', true)");
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
