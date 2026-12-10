import '../env.js';
import pg, { type PoolConfig } from 'pg';

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;
const databaseUrl = connectionString ? new URL(connectionString) : null;
const localDatabase = databaseUrl?.hostname === 'localhost' || databaseUrl?.hostname === '127.0.0.1';
const sslMode = databaseUrl?.searchParams.get('sslmode')?.toLowerCase();
const poolConfig: PoolConfig = { connectionString };

if (localDatabase || sslMode === 'disable') {
  poolConfig.ssl = false;
} else if (!sslMode) {
  poolConfig.ssl = { rejectUnauthorized: false };
}

export const pool = new Pool(poolConfig);
