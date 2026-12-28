export const CATEGORIES = {
  phone: "טלפון נייד",
  computer: "מחשב / טאבלט",
  headphones: "אוזניות",
  keys: "מפתחות",
  wallet: "ארנק",
  card: "כרטיס סטודנט / תעודה",
  bag: "תיק",
  clothing: "בגד",
  bottle: "בקבוק",
  glasses: "משקפיים",
  book: "ספר / מחברת",
  other: "אחר",
} as const;

export const COLORS = {
  black: "שחור",
  white: "לבן",
  gray: "אפור",
  silver: "כסוף",
  gold: "זהב",
  red: "אדום",
  pink: "ורוד",
  orange: "כתום",
  yellow: "צהוב",
  green: "ירוק",
  blue: "כחול",
  lightblue: "תכלת",
  purple: "סגול",
  brown: "חום",
  multi: "צבעוני",
  unknown: "לא ידוע",
} as const;

// רשימה לדוגמה. להחלפה במבנים האמיתיים של הקמפוס.
export const LOCATIONS = {
  library: "ספרייה",
  cafeteria: "קפיטריה",
  main: "בניין ראשי",
  science: "בניין מדעים",
  labs: "מעבדות מחשבים",
  auditorium: "אודיטוריום",
  lawn: "דשא מרכזי",
  gym: "מרכז ספורט",
  dorms: "מעונות",
  parking: "חניון",
  gate: "שער הכניסה",
  bus_stop: "תחנת אוטובוס",
  unknown: "לא ידוע",
} as const;

const NEARBY_PAIRS: [LocationId, LocationId][] = [
  ["library", "main"],
  ["library", "lawn"],
  ["cafeteria", "main"],
  ["cafeteria", "lawn"],
  ["science", "labs"],
  ["main", "auditorium"],
  ["gate", "parking"],
  ["gate", "bus_stop"],
  ["dorms", "gym"],
];

export const REPORT_STATUSES = {
  open: "פתוח",
  verifying: "בתהליך אימות",
  coordinating: "בתיאום החזרה",
  returned: "הוחזר לבעליו",
  suspended: "מושהה – בטיפול האחראי",
  cancelled: "בוטל",
} as const;

export const CLAIM_STATUSES = {
  pending: "ממתינה לבדיקה",
  disputed: "במחלוקת",
  approved: "אושרה",
  completed: "החפץ הוחזר",
  rejected: "נדחתה",
  withdrawn: "בוטלה",
} as const;

export const TYPES = { lost: "אבד", found: "נמצא" } as const;

export type CategoryId = keyof typeof CATEGORIES;
export type ColorId = keyof typeof COLORS;
export type LocationId = keyof typeof LOCATIONS;
export type ReportStatus = keyof typeof REPORT_STATUSES;
export type ClaimStatus = keyof typeof CLAIM_STATUSES;
export type ReportType = keyof typeof TYPES;

export function isNearby(a: LocationId, b: LocationId) {
  return NEARBY_PAIRS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export function ids<T extends Record<string, string>>(record: T) {
  return Object.keys(record) as [keyof T & string, ...(keyof T & string)[]];
}

/**
 * תווית בעברית לקוד מתוך טבלת תוויות. ערך שאינו בטבלה (למשל נתונים שהוכנסו מחוץ לאפליקציה)
 * מוצג כמו שהוא, ולא כ-"undefined". ערך ריק מוצג כ"לא ידוע".
 */
export function label(table: Record<string, string>, key: string | null | undefined): string {
  if (!key) return "לא ידוע";
  return Object.hasOwn(table, key) ? table[key] : key;
}
