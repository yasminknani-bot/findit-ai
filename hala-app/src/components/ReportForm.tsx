import { saveReportAction } from "@/app/actions";
import { CATEGORIES, COLORS, LOCATIONS, type ReportType } from "@/lib/constants";
import { ActionForm } from "./ActionForm";

export function Select({ name, label, options, value, empty, required = true }: {
  name: string; label: string; options: Record<string, string>; value?: string; empty: string; required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block font-semibold">{label}</span>
      <select name={name} defaultValue={value ?? ""} required={required} className="field">
        <option value="">{empty}</option>
        {Object.entries(options).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
    </label>
  );
}

type Values = Partial<Record<"category" | "color" | "location" | "date" | "description", string>>;

export function ReportForm({ type, today, values = {}, id, claimFor }: {
  type: ReportType; today: string; values?: Values; id?: string; claimFor?: string;
}) {
  const found = type === "found";
  const hidden: Record<string, string> = { type };
  if (id) hidden.id = id;
  if (claimFor) hidden.claimFor = claimFor;
  return (
    <ActionForm action={saveReportAction} hidden={hidden} className="panel space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Select name="category" label="סוג החפץ" options={CATEGORIES} value={values.category} empty="בחירה" />
        <Select name="color" label="צבע" options={COLORS} value={values.color} empty="בחירה" />
        <Select name="location" label={found ? "איפה נמצא" : "איפה אבד (בערך)"} options={LOCATIONS} value={values.location} empty="בחירה" />
        <label className="block">
          <span className="mb-1 block font-semibold">{found ? "תאריך המציאה" : "תאריך האובדן"}</span>
          <input type="date" name="date" required max={today} defaultValue={values.date ?? today} className="field" />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block font-semibold">תיאור</span>
        <textarea name="description" required minLength={3} maxLength={500} rows={3} defaultValue={values.description} className="field" aria-describedby="desc-help" />
        <span id="desc-help" className="text-sm text-muted">
          התיאור גלוי לכל המשתמשים. לא לכתוב סימנים מזהים, שמות, מספרים או פרטי קשר: הם משמשים לאימות הבעלות.
        </span>
      </label>
      <label className="block">
        <span className="mb-1 block font-semibold">תמונה (לא חובה)</span>
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className="field" />
        <span className="text-sm text-muted">
          {found ? "התמונה תוצג רק לך ולמי שתביעתו תאושר, ולאחראי אם תועבר אליו מחלוקת." : "התמונה תוצג רק לך, למוצא שאליו תוגש תביעה, ולאחראי אם תועבר אליו מחלוקת."} עד 5MB.
        </span>
      </label>
      <button className="btn-primary w-full">{id ? "שמירת שינויים" : "פרסום הדיווח"}</button>
    </ActionForm>
  );
}
