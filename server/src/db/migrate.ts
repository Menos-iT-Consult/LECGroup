import fs from 'node:fs/promises';
import path from 'node:path';
import '../env.js';
import { pool } from './pool.js';

async function migrate(): Promise<void> {
  const schemaPath = process.cwd().endsWith('server')
    ? path.resolve('src/db/schema.sql')
    : path.resolve('server/src/db/schema.sql');
  try {
    const sql = await fs.readFile(schemaPath, 'utf8');
    await pool.query(sql);
    console.log('Database migration complete');
  } finally {
    await pool.end();
  }
}

migrate().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
