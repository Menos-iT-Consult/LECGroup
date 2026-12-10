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

    type SeedProgram = [string, string, 'SUMMIT' | 'MASTERCLASS', string, string, string, string, string, number, boolean, number];
    const programs: SeedProgram[] = [
      ['University of Ghana Success Africa Summit', 'ug-summit-2027', 'SUMMIT', 'Leadership & Purpose', 'A high-impact campus summit for emerging leaders.', 'University of Ghana', 'Accra', '16 October 2027', 1200, false, 0],
      ['KNUST Innovation & Career Summit', 'knust-summit-2027', 'SUMMIT', 'Digital & Career Skills', 'Discover future-ready careers and African innovation pathways.', 'KNUST Campus', 'Kumasi', '23 October 2027', 1000, false, 0],
      ['Ada College of Education Leadership Summit', 'ada-coe-summit-2027', 'SUMMIT', 'Leadership & Purpose', 'An inspiring leadership and service experience for educators.', 'Ada College of Education', 'Ada', '6 November 2027', 600, false, 0],
      ['Financial Intelligence Masterclass', 'financial-intelligence-masterclass', 'MASTERCLASS', 'Financial Intelligence', 'Build practical wealth, investing, and money-management skills.', 'LEC Leadership Hub', 'Accra', '18-19 December 2027', 60, true, 250]
    ];

    for (const p of programs) {
      await pool.query(`INSERT INTO programs (title,slug,type,category,description,venue,city,date_display,capacity,is_paid,price_ghs,status,highlights)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'OPEN','["Expert-led sessions","Practical tools","Certificate of participation"]')
        ON CONFLICT (slug) DO NOTHING`, p);
    }

    const speakers: [string, string, string][] = [
      ['Dr. Kwame Mensah', 'Leadership Strategist', 'Success Africa'],
      ['Ama Serwaa Boateng', 'Financial Educator', 'LEC Group'],
      ['Michael Owusu', 'Innovation and Career Advisor', 'Africa Futures Lab']
    ];
    for (const s of speakers) {
      await pool.query(`INSERT INTO speakers (name,role,organization) SELECT $1::varchar,$2::varchar,$3::varchar WHERE NOT EXISTS (SELECT 1 FROM speakers WHERE name=$1::varchar)`, s);
    }

    const hash = await bcrypt.hash(process.env.ADMIN_DEFAULT_PASSWORD || 'Admin@2027', 12);
    await pool.query('UPDATE platform_settings SET admin_password_hash=COALESCE(admin_password_hash,$1) WHERE id=1', [hash]);
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@successafricasummit.com').trim().toLowerCase();
    await pool.query(
      `INSERT INTO admin_roles (email,role) VALUES ($1,'SUPER_ADMIN')
       ON CONFLICT (email) DO UPDATE SET active=true`,
      [adminEmail]
    );
    console.log('Database seeded');
  } finally {
    await pool.end();
  }
}

seed().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
