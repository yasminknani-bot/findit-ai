import type { Actor } from "@/lib/auth";
import { newId, now, type Db } from "@/lib/db";
import { NotFound } from "@/lib/errors";

export type Notification = {
  id: string; text: string; href: string; read: number; created_at: string;
};

export async function notify(db: Db, userId: string, text: string, href: string) {
  await db.prepare("INSERT INTO notifications (id,user_id,text,href,created_at) VALUES (?,?,?,?,?)")
    .run(newId(), userId, text, href, now());
}

export async function listNotifications(db: Db, actor: Actor) {
  return db
    .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100")
    .all<Notification>(actor.id);
}

export async function unreadCount(db: Db, actor: Actor) {
  const row = await db.prepare("SELECT count(*)::int n FROM notifications WHERE user_id=? AND read=0").get<{ n: number }>(actor.id);
  return row?.n ?? 0;
}

/** מסמן כנקרא ומחזיר את היעד. */
export async function openNotification(db: Db, actor: Actor, id: string): Promise<string> {
  const row = await db
    .prepare("UPDATE notifications SET read=1 WHERE id=? AND user_id=? RETURNING href")
    .get<{ href: string }>(id, actor.id);
  if (!row) throw new NotFound();
  return row.href;
}

export async function markAllRead(db: Db, actor: Actor) {
  await db.prepare("UPDATE notifications SET read=1 WHERE user_id=?").run(actor.id);
}
