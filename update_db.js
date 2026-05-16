import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '.env') });

import sql from './config/neon.js';

async function run() {
  try {
    console.log("Checking DB schema...");
    const res = await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'podcasts'`;
    console.log(res);

    console.log("Adding category column if not exists...");
    await sql`ALTER TABLE podcasts ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'General'`;
    console.log("Done adding category.");

    const res2 = await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'podcasts'`;
    console.log("Updated columns:", res2);
    
    process.exit(0);
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
}
run();
