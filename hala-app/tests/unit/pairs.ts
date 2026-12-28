import type { Matchable } from "@/lib/matching/score";

// זוגות מתויגים ידנית: [אבד, נמצא, האם זוג רלוונטי]. נתונים בדויים לכיול בלבד.
type Row = [string, string, string, number, string];
const item = ([category, color, location, day, description]: Row): Matchable =>
  ({ category, color, location, description, date: `2026-11-${String(day).padStart(2, "0")}` }) as Matchable;

const rows: [Row, Row, boolean][] = [
  [["headphones","black","library",3,"אוזניות שחורות"],["headphones","black","library",3,"אוזניות שחורות על שולחן"],true],
  [["wallet","black","library",3,"ארנק שחור מעור"],["wallet","black","main",4,"ארנק עור שחור"],true],
  [["keys","unknown","cafeteria",5,"צרור מפתחות עם מחזיק אדום"],["keys","silver","cafeteria",5,"מפתחות עם מחזיק אדום"],true],
  [["phone","blue","labs",6,"אייפון כחול"],["phone","blue","science",6,"אייפון כחול עם כיסוי"],true],
  [["card","unknown","main",7,"כרטיס סטודנט"],["card","unknown","main",8,"כרטיס סטודנט"],true],
  [["bag","gray","lawn",8,"תיק גב אפור"],["bag","gray","library",9,"תיק גב אפור עם מחברות"],true],
  [["bottle","green","gym",8,"בקבוק ירוק"],["bottle","green","gym",10,"בקבוק מתכת ירוק"],true],
  [["glasses","brown","auditorium",9,"משקפי שמש חומים"],["glasses","brown","main",9,"משקפי שמש"],true],
  [["computer","silver","labs",10,"מחשב נייד כסוף"],["computer","silver","labs",10,"מחשב נייד כסוף דק"],true],
  [["computer","silver","library",10,"מקבוק כסוף"],["computer","gray","library",10,"מקבוק אפור"],true],
  [["clothing","red","cafeteria",11,"סוודר אדום"],["clothing","red","lawn",12,"סוודר אדום סרוג"],true],
  [["book","blue","library",12,"מחברת כחולה מבוא לכלכלה"],["book","blue","library",13,"מחברת כלכלה"],true],
  [["phone","black","unknown",13,"טלפון סמסונג שחור"],["phone","black","parking",13,"סמסונג שחור"],true],
  [["keys","gold","gate",14,"מפתח בודד"],["keys","gold","parking",14,"מפתח בודד מוזהב"],true],
  [["headphones","white","dorms",15,"איירפודס לבנות"],["headphones","white","gym",16,"איירפודס בקופסה"],true],
  [["wallet","brown","parking",15,"ארנק חום"],["wallet","brown","unknown",17,"ארנק חום קטן"],true],
  [["bag","black","science",16,"תיק מחשב שחור"],["bag","black","library",16,"תיק שחור למחשב"],true],
  [["other","pink","main",16,"מטרייה ורודה"],["other","pink","auditorium",17,"מטרייה ורודה"],true],
  [["wallet","black","library",10,"ארנק שחור"],["wallet","black","library",9,"ארנק שחור"],true],
  [["glasses","unknown","unknown",4,"משקפי ראייה במסגרת דקה"],["glasses","black","science",4,"משקפי ראייה מסגרת דקה"],true],
  [["headphones","black","library",3,"אוזניות שחורות"],["headphones","white","gym",4,"אוזניות לבנות קטנות"],false],
  [["wallet","black","library",3,"ארנק שחור"],["bag","black","library",3,"תיק שחור"],false],
  [["phone","black","main",5,"אייפון שחור"],["phone","black","dorms",25,"סמסונג שחור"],false],
  [["keys","silver","cafeteria",10,"מפתחות לרכב"],["keys","silver","cafeteria",5,"מפתחות"],false],
  [["card","unknown","main",5,"כרטיס סטודנט"],["card","blue","gym",20,"רישיון נהיגה"],false],
  [["bottle","green","gym",8,"בקבוק ירוק"],["bottle","blue","gym",9,"בקבוק כחול"],false],
  [["clothing","red","cafeteria",11,"סוודר אדום"],["clothing","black","cafeteria",11,"מעיל שחור"],false],
  [["book","blue","library",12,"מחברת סטטיסטיקה"],["book","red","library",12,"ספר היסטוריה"],false],
  [["glasses","brown","auditorium",9,"משקפי שמש"],["glasses","black","gym",12,"משקפי ראייה"],false],
  [["computer","silver","labs",10,"מחשב נייד דל"],["computer","black","cafeteria",12,"טאבלט"],false],
  [["bag","gray","lawn",8,"תיק גב אפור"],["bag","pink","dorms",8,"תיק צד ורוד"],false],
  [["other","pink","main",16,"מטרייה ורודה"],["other","black","main",16,"כבל טעינה"],false],
  [["keys","unknown","unknown",5,"מפתחות הבית"],["keys","silver","gym",15,"מפתח אופניים"],false],
  [["phone","white","science",6,"אייפון לבן"],["phone","black","science",6,"אייפון שחור"],false],
  [["headphones","black","cafeteria",12,"אוזניות קשת גדולות"],["headphones","black","gym",22,"אוזניות חוט קטנות"],false],
  [["wallet","brown","parking",15,"ארנק חום"],["wallet","pink","parking",15,"ארנק ורוד"],false],
  // מקרים קשים: אותו צבע ומקום, אבל חפץ אחר
  [["other","black","library",12,"מטען למחשב"],["other","black","library",13,"מטרייה"],false],
  [["clothing","black","main",12,"צעיף שחור"],["clothing","black","main",13,"כובע שחור"],false],
  [["card","blue","gate",12,"כרטיס סטודנט"],["card","blue","gate",13,"דרכון"],false],
  [["book","white","labs",12,"ספר אלגברה"],["book","white","labs",14,"מחברת פיזיקה"],false],
];

export const PAIRS = rows.map(([lost, found, relevant]) => ({ lost: item(lost), found: item(found), relevant }));
