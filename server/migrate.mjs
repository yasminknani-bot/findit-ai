/* Applies server/schema.sql to the database in DATABASE_URL.
   Run from the repository folder: node --env-file=server/.env server/migrate.mjs */
import { Pool } from '@neondatabase/serverless';
import { readFileSync } from 'node:fs';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing. Create server/.env (see server/README.md).');
  process.exit(1);
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const sql = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
await pool.query(sql);
const { rows } = await pool.query(
  "select table_name from information_schema.tables where table_schema = 'public' order by 1");
console.log('tables:', rows.map((r) => r.table_name).join(', '));
await pool.end();
