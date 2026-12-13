import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { newDb, DataType } from 'pg-mem';
import { env } from './env';

export interface DbClient {
  query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

let pool: Pool | null = null;
let memPool: Pool | null = null;

function createInMemoryPool(): Pool {
  if (memPool) return memPool;
  const db = newDb({ autoCreateForeignKeyIndices: true });

  // Register NOW() / CURRENT_DATE helpers if needed; pg-mem supports standard SQL
  db.public.registerFunction({
    name: 'current_database',
    returns: DataType.text,
    implementation: () => 'digilibrary_mem',
  });

  const adapter = db.adapters.createPg();
  const MemPool = adapter.Pool;
  memPool = new MemPool() as unknown as Pool;
  return memPool;
}

export function getPool(): Pool {
  if (env.databaseUrl && !env.useInMemoryPg) {
    if (!pool) {
      pool = new Pool({
        connectionString: env.databaseUrl,
        ssl: env.databaseUrl.includes('localhost') || env.databaseUrl.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
      });
    }
    return pool;
  }
  return createInMemoryPool();
}

export function resetInMemoryPool(): void {
  memPool = null;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
