import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { Actor } from "@/lib/auth";
import { newId, write, type Db } from "@/lib/db";
import { AppError, NotFound } from "@/lib/errors";
import { findReport, ownOpenReport } from "./reports";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
type Photo = { id: string; report_id: string; filename: string; mime: string };

/** בודק את תוכן הקובץ ומקודד מחדש; כך נמחקים גם נתוני מיקום (EXIF). */
export async function preparePhoto(data: Buffer): Promise<Buffer> {
  if (data.length > MAX_PHOTO_BYTES) throw new AppError("התמונה גדולה מ-5MB");
  try {
    const image = sharp(data, { limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format ?? "")) throw new Error("format");
    return await image.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp().toBuffer();
  } catch {
    throw new AppError("יש להעלות תמונה תקינה מסוג JPEG,‏ PNG או WebP");
  }
}

/** data חייב להגיע מ-preparePhoto. */
export async function attachPhoto(db: Db, dir: string, actor: Actor, reportId: string, data: Buffer) {
  await ownOpenReport(db, actor, reportId);
  fs.mkdirSync(dir, { recursive: true });
  const id = newId();
  const filename = `${id}.webp`;
  fs.writeFileSync(path.join(dir, filename), data);
  const old = await write(db, async () => {
    await ownOpenReport(db, actor, reportId);
    const previous = await db.prepare("DELETE FROM report_photos WHERE report_id=? RETURNING *").get<Photo>(reportId);
    await db.prepare("INSERT INTO report_photos VALUES (?,?,?,?)").run(id, reportId, filename, "image/webp");
    return previous;
  });
  if (old) fs.rmSync(path.join(dir, old.filename), { force: true });
}

async function mayView(db: Db, actor: Actor, reportId: string) {
  const report = await findReport(db, reportId);
  if (report.owner_id === actor.id) return true;
  if (report.type === "found") {
    if (actor.role === "admin" && report.status === "suspended") return true;
    return !!await db
      .prepare("SELECT 1 FROM claims WHERE found_id=? AND claimant_id=? AND status IN ('approved','completed')")
      .get(reportId, actor.id);
  }
  return !!await db
    .prepare(
      `SELECT 1 FROM claims c JOIN reports f ON f.id = c.found_id
       WHERE c.lost_id = ? AND c.status NOT IN ('rejected','withdrawn')
       AND (f.owner_id = ? OR (?::text = 'admin' AND f.status = 'suspended'))`,
    )
    .get(reportId, actor.id, actor.role);
}

/** מזהה התמונה של הדיווח, רק אם המשתמש רשאי לראותה. */
export async function visiblePhotoId(db: Db, actor: Actor, reportId: string): Promise<string | null> {
  if (!(await mayView(db, actor, reportId))) return null;
  const row = await db.prepare("SELECT id FROM report_photos WHERE report_id=?").get<{ id: string }>(reportId);
  return row?.id ?? null;
}

export async function readPhoto(db: Db, dir: string, actor: Actor, photoId: string) {
  const photo = await db.prepare("SELECT * FROM report_photos WHERE id=?").get<Photo>(photoId);
  if (!photo || !(await mayView(db, actor, photo.report_id))) throw new NotFound();
  return { data: fs.readFileSync(path.join(dir, photo.filename)), mime: photo.mime };
}
