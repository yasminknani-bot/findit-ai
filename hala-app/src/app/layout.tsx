import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource/heebo/400.css";
import "@fontsource/heebo/600.css";
import "@fontsource/heebo/700.css";
import "./globals.css";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { unreadCount } from "@/lib/services/notifications";
import { logoutAction } from "./actions";
import { BottomNav } from "@/components/BottomNav";

export const metadata: Metadata = {
  title: "FindIt AI – אבידות ומציאות בקמפוס",
  description: "ריכוז דיווחים, התאמות והחזרה בטוחה של חפצים בקמפוס",
};
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const unread = user ? await unreadCount(getDb(), user) : 0;
  return (
    <html lang="he" dir="rtl">
      <body className={user ? "pb-24" : ""}>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:p-3">דילוג לתוכן</a>
        <header className="bg-ink text-white">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className="text-xl font-bold" dir="ltr">FindIt AI</Link>
            {user && (
              <div className="flex items-center gap-3 text-sm">
                {user.role === "admin" && <Link href="/admin" className="underline">ניהול</Link>}
                <span>{user.display_name}</span>
                <form action={logoutAction}>
                  <button className="min-h-11 cursor-pointer underline">יציאה</button>
                </form>
              </div>
            )}
          </div>
        </header>
        {process.env.FINDIT_PROFILE === "demo" && (
          <p className="bg-warn-soft px-4 py-1 text-center text-sm">הדגמה: כל המשתמשים והנתונים בדויים</p>
        )}
        <main id="main" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-6 focus:outline-none">{children}</main>
        {user && <BottomNav unread={unread} />}
      </body>
    </html>
  );
}
