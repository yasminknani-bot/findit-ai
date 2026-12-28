import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIES } from "@/lib/auth/cookie";

/** דפים שפתוחים גם בלי התחברות. */
const PUBLIC = new Set(["/login", "/register", "/accessibility"]);

/**
 * שכבת הגנה ראשונה: מבקר בלי עוגיית session מועבר להתחברות עוד לפני שהדף נטען.
 * זו בדיקה אופטימית בלבד (העוגייה לא נבדקת מול המסד). הבדיקה המחייבת היא requireUser / requireAdmin
 * בכל דף ובכל פעולת שרת, ולכן בקשות POST של פעולות שרת עוברות הלאה ונבדקות שם.
 */
export function proxy(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD") return NextResponse.next();
  if (PUBLIC.has(request.nextUrl.pathname)) return NextResponse.next();
  if (SESSION_COOKIES.some((name) => request.cookies.has(name))) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // לא חלים על קבצים סטטיים ועל /api (נתיב התמונות מחזיר 401 בעצמו)
  matcher: ["/((?!_next/static|_next/image|api/|favicon.ico).*)"],
};
