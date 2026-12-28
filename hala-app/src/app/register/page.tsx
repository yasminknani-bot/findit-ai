import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { currentUser } from "@/lib/auth/session";
import { registerAction } from "../actions";

export default async function RegisterPage() {
  if (await currentUser()) redirect("/");
  return (
    <div className="mx-auto max-w-md space-y-5">
      <h1>הרשמה</h1>
      <ActionForm action={registerAction} className="panel space-y-4">
        <label className="block"><span className="mb-1 block font-semibold">שם תצוגה</span>
          <input name="display_name" required minLength={2} maxLength={40} autoComplete="nickname" className="field" /></label>
        <label className="block"><span className="mb-1 block font-semibold">דוא״ל (לא יוצג לאחרים)</span>
          <input name="email" type="email" required autoComplete="email" dir="ltr" className="field" /></label>
        <label className="block"><span className="mb-1 block font-semibold">סיסמה (לפחות 8 תווים, אותיות וספרות)</span>
          <input name="password" type="password" required minLength={8} autoComplete="new-password" dir="ltr" className="field" /></label>
        <label className="flex items-start gap-2">
          <input name="consent" type="checkbox" required className="mt-1 size-5" />
          <span>ידוע לי שתיאורי הדיווחים גלויים למשתמשים, ושפרטי אימות נשלחים למוצא החפץ, ולאחראי אם יש מחלוקת.</span>
        </label>
        <button className="btn-primary w-full">יצירת חשבון</button>
      </ActionForm>
      <p>כבר נרשמת? <Link href="/login" className="font-semibold underline">התחברות</Link></p>
    </div>
  );
}
