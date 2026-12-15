import '../env.js';
import bcrypt from 'bcryptjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pool } from './pool.js';

async function seed(): Promise<void> {
  const schemaPath = process.cwd().endsWith('server')
    ? path.resolve('src/db/schema.sql')
    : path.resolve('server/src/db/schema.sql');
  try {
    await pool.query(await fs.readFile(schemaPath, 'utf8'));

    const hash = await bcrypt.hash(process.env.ADMIN_DEFAULT_PASSWORD || 'Admin@2027', 12);
    await pool.query('UPDATE platform_settings SET admin_password_hash=COALESCE(admin_password_hash,$1) WHERE id=1', [hash]);
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@successafricasummit.com').trim().toLowerCase();
    await pool.query(
      `INSERT INTO admin_roles (email,role) VALUES ($1,'SUPER_ADMIN')
       ON CONFLICT (email) DO UPDATE SET active=true`,
      [adminEmail]
    );
    console.log('Database initialized');
  } finally {
    await pool.end();
  }
}

seed().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
