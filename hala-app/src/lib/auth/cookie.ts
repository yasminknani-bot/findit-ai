// מודול ללא תלות במסד, כדי שגם proxy.ts יוכל להשתמש בו.

const SECURE_NAME = "__Host-findit_session";
const LOCAL_NAME = "findit_session";
export const SESSION_COOKIES = [SECURE_NAME, LOCAL_NAME] as const;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * בפרודקשן העוגייה היא Secure עם קידומת __Host- (רק HTTPS, רק הדומיין הנוכחי, path=/).
 * בפיתוח, ובהדגמה המקומית ב-http://127.0.0.1, אין Secure, אחרת הדפדפן לא ישמור אותה.
 */
export function cookieSettings(host: string | null, env = process.env.NODE_ENV) {
  const hostname = (host ?? "").toLowerCase().replace(/:\d+$/, "");
  const secure = env === "production" && !LOCAL_HOSTS.has(hostname);
  return { name: secure ? SECURE_NAME : LOCAL_NAME, secure };
}
