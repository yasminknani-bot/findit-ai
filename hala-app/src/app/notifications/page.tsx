import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listNotifications } from "@/lib/services/notifications";
import { formatTime } from "@/lib/text";
import { markAllReadAction, openNotificationAction } from "../actions";

export default async function Notifications() {
  const user = await requireUser();
  const items = await listNotifications(getDb(), user);
  return (
    <div className="space-y-4">
      <h1>התראות</h1>
      {items.some((n) => !n.read) && (
        <form action={markAllReadAction}><button className="btn-plain">סימון הכול כנקרא</button></form>
      )}
      {!items.length && <p className="text-muted">אין התראות. כשתימצא התאמה היא תופיע כאן.</p>}
      <ul className="space-y-2">
        {items.map((n) => (
          <li key={n.id}>
            <form action={openNotificationAction}>
              <input type="hidden" name="id" value={n.id} />
              <button className={`panel w-full cursor-pointer text-start hover:bg-brand-soft ${n.read ? "" : "border-s-4 border-s-lost font-semibold"}`}>
                {!n.read && <span className="sr-only">לא נקראה: </span>}
                {n.text}
                <span className="mt-1 block text-sm font-normal text-muted">{formatTime(n.created_at)}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
