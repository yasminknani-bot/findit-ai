import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="space-y-3">
      <h1>הדף לא נמצא</h1>
      <p>ייתכן שהדיווח נסגר, או שאין לך הרשאה לצפות בו.</p>
      <Link href="/" className="btn-primary">חזרה לדף הבית</Link>
    </div>
  );
}
