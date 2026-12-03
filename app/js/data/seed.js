/* FindIt AI — demo data, loaded on first run and by "reset demo data".
   Dates are relative to `now`, so the demo never looks stale.
   Demo accounts all use the password demo1234 (shown on the login screen). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FindIt = root.FindIt || {};
  root.FindIt.seed = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var DAY = 24 * 60 * 60 * 1000;
  var DEMO_PASSWORD = 'demo1234';

  function build(now) {
    function ago(days, hours) { return new Date(now - days * DAY - (hours || 0) * 3600000).toISOString(); }
    function day(days) { return ago(days).slice(0, 10); }

    /* passwordHash = sha256(salt + ':' + password), precomputed for demo1234 */
    var users = [
      { id: 'u-lost', email: 'lost@demo.findit', displayName: 'דמו: מי שאיבד', role: 'student', demo: true,
        salt: 's1-7f3a', passwordHash: 'ebb968ad15b1348c0b1092c3c8dab62e3a3f64f73a30b323f12661199246e39b', createdAt: ago(40) },
      { id: 'u-found', email: 'found@demo.findit', displayName: 'דמו: מי שמצא', role: 'student', demo: true,
        salt: 's2-91bc', passwordHash: 'fd72192c1c1877b957674562e5827faadee944d809565119b297817ec3ba07f0', createdAt: ago(40) },
      { id: 'u-lost2', email: 'lost2@demo.findit', displayName: 'דמו: טוען נוסף', role: 'student', demo: true,
        salt: 's4-c8d1', passwordHash: '18fa25312b90fba7d825eeb95e1c7e462f356a6155556843948956cf6771db13', createdAt: ago(40) },
      { id: 'u-office', email: 'office@demo.findit', displayName: 'דמו: מוקד האבידות', role: 'campus_office', demo: true,
        salt: 's3-4d2e', passwordHash: '8626b2b08c76e2c7c147bc705dd1e1a6f42e56d7d2d282863ef1e03e47b48b26', createdAt: ago(40) }
    ];

    function report(o) {
      return Object.assign({ brand: '', description: '', locationDetail: '', photo: null,
        createdAt: ago(o.daysAgo || 0, o.hoursAgo), updatedAt: ago(o.daysAgo || 0, o.hoursAgo),
        date: day(o.dateDaysAgo != null ? o.dateDaysAgo : (o.daysAgo || 0)) }, o);
    }

    var reports = [
      /* The main story: black over-ear headphones, lost on floor 2 of the library,
         found two days later on the entrance floor -> possible match 88%. */
      report({ id: 'r-headphones-lost', ownerId: 'u-lost', type: 'lost', status: 'lost',
        category: 'electronics', color: 'black', brand: 'Sony', title: 'אוזניות סוני שחורות',
        description: 'אוזניות שחורות מעל האוזן, עם כריות אוזניים רכות.',
        buildingId: 'library', locationDetail: 'קומה 2', daysAgo: 2, dateDaysAgo: 2 }),
      report({ id: 'r-headphones-found', ownerId: 'u-found', type: 'found', status: 'found',
        category: 'electronics', color: 'black', title: 'אוזניות שחורות בקייס',
        description: 'אוזניות שחורות מעל האוזן בתוך קייס כהה. הופקדו בעמדת הביטחון בספרייה.',
        buildingId: 'library', locationDetail: 'קומת הכניסה', daysAgo: 0, hoursAgo: 3 }),
      report({ id: 'r-keys-lost', ownerId: 'u-lost', type: 'lost', status: 'lost',
        category: 'keys', color: 'blue', title: 'מפתחות עם מחזיק מפתחות כחול',
        description: 'צרור של שלושה מפתחות על מחזיק בד כחול.',
        buildingId: 'humanities', locationDetail: 'כיתות הלימוד, קומה 1', daysAgo: 3 }),
      report({ id: 'r-card-lost', ownerId: 'u-lost', type: 'lost', status: 'returned',
        category: 'student-card', color: 'blue', title: 'כרטיס סטודנט',
        description: 'כרטיס סטודנט בשרוול שקוף.',
        buildingId: 'gate', daysAgo: 12, returnedAt: ago(9) }),
      report({ id: 'r-laptop-found', ownerId: 'u-lost', type: 'found', status: 'found',
        category: 'electronics', color: 'gray', brand: 'Lenovo', title: 'מחשב נייד לנובו יוגה',
        description: 'מחשב נייד אפור כהה, סגור, בלי תיק.',
        buildingId: 'pilot', locationDetail: 'חדר 104', daysAgo: 1 }),
      report({ id: 'r-bottle-found', ownerId: 'u-found', type: 'found', status: 'found',
        category: 'bottles', color: 'gray', title: 'בקבוק שתייה שומר קור ממתכת',
        description: 'בקבוק מתכת אפור כהה מט. מופקד בעמדת הביטחון בשער הראשי.',
        buildingId: 'library', locationDetail: 'קומה 2, חדר עיון', daysAgo: 0, hoursAgo: 1 }),
      report({ id: 'r-earbuds-found', ownerId: 'u-found', type: 'found', status: 'found',
        category: 'electronics', color: 'white', title: 'אוזניות אלחוטיות עם קייס טעינה',
        description: 'אוזניות אלחוטיות קטנות בקייס טעינה לבן.',
        buildingId: 'cafeteria', locationDetail: 'שולחנות המרפסת', daysAgo: 0, hoursAgo: 5 }),
      report({ id: 'r-hoodie-lost', ownerId: 'u-found', type: 'lost', status: 'lost',
        category: 'clothing', color: 'blue', title: "סווטשירט רוכסן עם קפוצ'ון",
        description: 'סווטשירט כחול נייבי במידה M.',
        buildingId: 'humanities', locationDetail: 'אולם הרצאות 101', daysAgo: 1 }),
      report({ id: 'r-wallet-found', ownerId: 'u-found', type: 'found', status: 'found',
        category: 'wallets', color: 'black', title: 'ארנק עור שחור',
        description: 'ארנק עור שחור מתקפל. הופקד בעמדת הביטחון בספרייה.',
        buildingId: 'library', locationDetail: 'קומת הכניסה', daysAgo: 4 })
    ];

    /* Secret identifiers: only the report owner (and later the finder, in the secure flow) sees them. */
    var secrets = [
      { reportId: 'r-headphones-lost', secretMarks: 'מדבקת כוכב כסוף על הקשת' },
      { reportId: 'r-keys-lost', secretMarks: 'דיסק-און-קי צהוב על הצרור' },
      { reportId: 'r-card-lost', secretMarks: 'מספר הסטודנט מסתיים ב-17' }
    ];

    /* Matches are not seeded: store.init() runs the matching engine over these reports,
       which yields the headphones match at 88%. */

    var notifications = [
      { id: 'n-3', userId: 'u-lost', kind: 'claim_approved', refId: 'r-card-lost', createdAt: ago(9), readAt: ago(9),
        text: 'המוצא אישר שהפרטים המזהים שמסרתם עבור כרטיס הסטודנט תואמים.' },
      { id: 'n-4', userId: 'u-lost', kind: 'system', refId: null, createdAt: ago(1), readAt: null,
        text: 'דיווחים פתוחים עוברים לארכיון אחרי 30 יום. תקבלו התראה לפני כן, ותוכלו להאריך את הדיווח.' }
    ];

    return { users: users, reports: reports, secrets: secrets, matches: [], claims: [], notifications: notifications };
  }

  return { build: build, DEMO_PASSWORD: DEMO_PASSWORD };
});
