import fs from 'node:fs/promises';
import path from 'node:path';
import 'dotenv/config';
import { pool } from './pool.js';

const schemaPath = process.cwd().endsWith('server')
  ? path.resolve('src/db/schema.sql')
  : path.resolve('server/src/db/schema.sql');
const sql = await fs.readFile(schemaPath, 'utf8');
await pool.query(sql);
console.log('Database migration complete');
await pool.end();
