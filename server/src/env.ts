import { config } from 'dotenv';
import path from 'node:path';

const envPath = process.cwd().endsWith('server')
  ? path.resolve(process.cwd(), '../.env')
  : path.resolve(process.cwd(), '.env');

config({ path: envPath });
