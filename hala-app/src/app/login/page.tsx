import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { currentUser } from "@/lib/auth/session";
import { loginAction } from "../actions";

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  return (
    <div className="mx-auto max-w-md space-y-5">
      <h1>איבדת משהו בקמפוס? מצאת משהו?</h1>
      <p>כל הדיווחים במקום אחד, עם התאמות אוטומטיות והחזרה ללא חשיפת פרטי קשר.</p>
      <ActionForm action={loginAction} className="panel space-y-4">
        <h2>התחברות</h2>
        <label className="block"><span className="mb-1 block font-semibold">דוא״ל</span>
          <input name="email" type="email" required autoComplete="email" dir="ltr" className="field" /></label>
        <label className="block"><span className="mb-1 block font-semibold">סיסמה</span>
          <input name="password" type="password" required autoComplete="current-password" dir="ltr" className="field" /></label>
        <button className="btn-primary w-full">התחברות</button>
      </ActionForm>
      <p>אין לך חשבון? <Link href="/register" className="inline-block py-2.5 font-semibold underline">הרשמה</Link></p>
      <p><Link href="/accessibility" className="inline-block py-2.5 underline">הצהרת נגישות</Link></p>
    </div>
  );
}
