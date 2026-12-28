import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { SCHEMA } from "./schema";

type Row = Record<string, unknown>;
type Param = string | number | boolean | null | undefined;

/**
 * חיבור ל-Postgres (Neon). כל פרופיל (app / demo / e2e) הוא schema נפרד באותו מסד,
 * כדי שאיפוס הדגמה לא ייגע בנתונים אחרים.
 */
export class Db {
  private readonly pool: pg.Pool;
  private readonly tx = new AsyncLocalStorage<pg.PoolClient>();
  private readonly ready: Promise<void>;

  constructor(url: string, readonly schema: string) {
    if (!/^[a-z0-9_]+$/.test(schema)) throw new Error("שם פרופיל לא תקין");
    this.pool = new pg.Pool({
      connectionString: directUrl(url),
      options: `-c search_path=${schema}`,
      max: 5,
    });
    this.pool.on("error", (e) => console.error("Postgres pool error", e));
    this.ready = this.init();
    this.ready.catch(() => {}); // השגיאה תופיע בשאילתה הראשונה
  }

  private async init() {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext('findit-schema'))");
      await client.query(`CREATE SCHEMA IF NOT EXISTS ${this.schema}`);
      await client.query(SCHEMA);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  async query<T = Row>(sql: string, params: Param[] = []): Promise<pg.QueryResult<T & pg.QueryResultRow>> {
    await this.ready;
    const text = toPg(sql);
    const values = params.map((p) => (p === undefined ? null : p));
    const client = this.tx.getStore();
    return client ? client.query(text, values) : this.pool.query(text, values);
  }

  /** אותו ממשק כמו ב-SQLite, אבל אסינכרוני: await db.prepare(sql).get(...). */
  prepare(sql: string) {
    return {
      get: async <T = Row>(...params: Param[]) => (await this.query<T>(sql, params)).rows[0] as T | undefined,
      all: async <T = Row>(...params: Param[]) => (await this.query<T>(sql, params)).rows as T[],
      run: async (...params: Param[]) => ({ changes: (await this.query(sql, params)).rowCount ?? 0 }),
    };
  }

  async exec(sql: string) {
    await this.query(sql);
  }

  get inTransaction() {
    return !!this.tx.getStore();
  }

  /** טרנזקציה שנועלת את כל הכתיבות בפרופיל, כמו BEGIN IMMEDIATE ב-SQLite. */
  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    await this.ready;
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`findit-write:${this.schema}`]);
      const result = await this.tx.run(client, fn);
      await client.query("COMMIT");
      return result;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  /** מוחק את כל נתוני הפרופיל (לאיפוס הדגמה ובדיקות). */
  async drop() {
    await this.ready.catch(() => {});
    await this.pool.query(`DROP SCHEMA IF EXISTS ${this.schema} CASCADE`);
  }

  close() {
    return this.pool.end();
  }
}

/** ממיר ? ל-$1, $2... (מחוץ למחרוזות). */
function toPg(sql: string) {
  let n = 0;
  let quoted = false;
  let out = "";
  for (const ch of sql) {
    if (ch === "'") quoted = !quoted;
    out += ch === "?" && !quoted ? `$${++n}` : ch;
  }
  return out;
}

/**
 * Neon: ה-pooler לא מעביר search_path, לכן מתחברים ישירות לחישוב.
 * sslmode=require הוא ממילא verify-full ב-pg; כותבים זאת במפורש כדי למנוע אזהרה.
 */
function directUrl(url: string) {
  return url.replace(/-pooler(?=\.)/, "").replace(/([?&])sslmode=require(?=&|$)/, "$1sslmode=verify-full");
}

export function databaseUrl() {
  if (!process.env.DATABASE_URL) {
    try {
      process.loadEnvFile(path.join(/*turbopackIgnore: true*/ process.cwd(), ".env"));
    } catch {
      // אין קובץ .env
    }
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("חסר DATABASE_URL. יש להוסיף אותו לקובץ .env (ראו README)");
  return url;
}

export function openDb(profile: string, url = databaseUrl()): Db {
  return new Db(url, profile);
}

/** פרופיל נפרד לכל שימוש (app / demo / e2e). תמונות נשמרות עדיין בתיקיית data. */
export function dataPaths(profile = process.env.FINDIT_PROFILE ?? "app") {
  if (!/^[a-z0-9]+$/.test(profile)) throw new Error("שם פרופיל לא תקין");
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
  return { profile, photos: path.join(dir, `${profile}-photos`) };
}

const holder = globalThis as unknown as { finditDb?: Db };
export function getDb(): Db {
  return (holder.finditDb ??= openDb(dataPaths().profile));
}

export const newId = () => randomUUID();
export const now = () => new Date().toISOString();

/** טרנזקציית כתיבה, כדי שבדיקה ועדכון יתבצעו כיחידה אחת. */
export function write<T>(db: Db, fn: () => Promise<T>): Promise<T> {
  return db.inTransaction ? fn() : db.transaction(fn);
}
