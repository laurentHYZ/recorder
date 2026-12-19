import { Pool } from 'pg';

const g = globalThis as unknown as { __recorderPool?: Pool };

export const pool =
  g.__recorderPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.PG_POOL_MAX ?? 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

if (!g.__recorderPool) g.__recorderPool = pool;
