/** הסרת ניקוד וסימני פיסוק, ורווחים אחידים. נשמרים / ו-. בין ספרות לצורך תאריכים. */
export function normalizeHebrew(text: string) {
  return text
    .toLowerCase()
    .replace(/[֑-ׇ]/g, "")
    .replace(/["'`׳״]/g, "")
    .replace(/(?<!\d)[./]|[./](?!\d)/g, " ")
    .replace(/[^\p{L}\p{N}./]+/gu, " ")
    .trim();
}

export function localToday(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleString("he-IL", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}
