/* FindIt AI — synthetic campus reports for the Neon database (static data).
   Loaded on the server together with seed.js by resetDemo (backend/api/core.js), not in the browser.
   - 35 made-up reports from the last 30 days, covering every category, color and building.
   - Owners are 8 synthetic accounts: no real names, and emails under the reserved .invalid domain,
     so they can't receive mail and can't sign in (they have no Neon Auth user).
   - No names, phone numbers or emails in any text. Secret marks are generic.
   - Pairs are built to give possible matches among themselves (about 12), and colors, dates and
     buildings are chosen so they don't match the demo story in seed.js (tests/synthetic.test.js). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FindIt = root.FindIt || {};
  root.FindIt.synthetic = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var DAY = 24 * 60 * 60 * 1000;
  var COUNT = 8;

  function build(now) {
    function ago(days, hours) { return new Date(now - days * DAY - (hours || 0) * 3600000).toISOString(); }
    function day(days) { return ago(days).slice(0, 10); }
    function pad(n) { return n < 10 ? '0' + n : String(n); }

    var users = [];
    for (var i = 1; i <= COUNT; i++) {
      users.push({ id: 'syn-u' + pad(i), email: 'synthetic-' + pad(i) + '@findit.invalid',
        displayName: 'חשבון בדיקה ' + pad(i), role: 'student', demo: false, createdAt: ago(45) });
    }

    /* [id, owner#, type, category, color, brand, title, description, building, detail, daysAgo, status?] */
    var rows = [
      /* bags, blue, dorms: one day apart in the same room */
      ['r01', 1, 'lost', 'bags', 'blue', '', 'תיק גב כחול', 'תיק גב כחול בינוני ובו מחברות ומחשבון.', 'dorms', 'חדר הכביסה, בניין 3', 20],
      ['r02', 2, 'found', 'bags', 'blue', '', 'תיק גב כחול', 'תיק גב כחול שנשאר ליד המכונות. הועבר לעמדת הביטחון.', 'dorms', 'חדר הכביסה, בניין 3', 19],
      /* student card, white, bus stop: same day, same spot */
      ['r03', 3, 'lost', 'student-card', 'white', '', 'כרטיס סטודנט בשרוול לבן', 'כרטיס סטודנט בשרוול פלסטיק לבן.', 'gate', 'תחנת האוטובוס הראשונה', 15],
      ['r04', 4, 'found', 'student-card', 'white', '', 'כרטיס סטודנט', 'כרטיס סטודנט בשרוול לבן, היה מונח על הספסל.', 'gate', 'תחנת האוטובוס הראשונה', 15],
      /* scarf, red, cafeteria: two days apart */
      ['r05', 5, 'lost', 'clothing', 'red', '', 'צעיף אדום סרוג', 'צעיף צמר אדום וארוך.', 'cafeteria', 'ליד הקופות', 25],
      ['r06', 6, 'found', 'clothing', 'red', '', 'צעיף אדום', 'צעיף סרוג אדום שנשאר על כיסא.', 'cafeteria', 'שולחנות המרפסת', 23],
      /* calculator, gray, same brand */
      ['r07', 7, 'lost', 'electronics', 'gray', 'Casio', 'מחשבון מדעי קסיו', 'מחשבון מדעי אפור בכיסוי קשיח.', 'dorms', 'חדר הלימוד', 12],
      ['r08', 8, 'found', 'electronics', 'gray', 'Casio', 'מחשבון קסיו', 'מחשבון מדעי בכיסוי, היה על שולחן.', 'dorms', 'חדר הלימוד', 11],
      /* keys, red, main gate */
      ['r09', 2, 'lost', 'keys', 'red', '', 'מפתחות עם מחזיק אדום', 'שני מפתחות על מחזיק גומי אדום.', 'gate', 'שער הכניסה הראשי', 9],
      ['r10', 1, 'found', 'keys', 'red', '', 'צרור מפתחות קטן', 'שני מפתחות על מחזיק אדום.', 'gate', 'שער הכניסה הראשי', 8],
      /* bottle, blue: lost "somewhere else on campus", found in humanities */
      ['r11', 4, 'lost', 'bottles', 'blue', '', 'בקבוק מים כחול', 'בקבוק פלסטיק כחול עם מדבקות.', 'other', 'מגרש הספורט', 6],
      ['r12', 3, 'found', 'bottles', 'blue', '', 'בקבוק כחול', 'בקבוק כחול שנשאר באולם הרצאות.', 'humanities', 'אולם 2', 5],
      /* fabric wallet, multicolor, pilot building */
      ['r13', 6, 'lost', 'wallets', 'other', '', 'ארנק בד צבעוני', 'ארנק בד קטן עם הדפס פסים.', 'pilot', 'מסדרון קומה 1', 18],
      ['r14', 5, 'found', 'wallets', 'other', '', 'ארנק בד', 'ארנק בד צבעוני ובו כרטיס נסיעה.', 'pilot', 'מסדרון קומה 1', 17],
      /* umbrella, black, humanities */
      ['r15', 8, 'lost', 'other', 'black', '', 'מטרייה שחורה מתקפלת', 'מטרייה שחורה קטנה בנרתיק.', 'humanities', 'כניסה צפונית', 4],
      ['r16', 7, 'found', 'other', 'black', '', 'מטרייה שחורה', 'מטרייה מתקפלת שנשארה במתקן המטריות.', 'humanities', 'כניסה צפונית', 3],
      /* speaker, red: one found, two lost reports (two possible matches on one item) */
      ['r17', 2, 'found', 'electronics', 'red', 'JBL', 'רמקול בלוטות אדום', 'רמקול נייד אדום וקטן.', 'library', 'קומה 3, חדר קבוצתי', 7],
      ['r18', 5, 'lost', 'electronics', 'red', 'JBL', 'רמקול JBL אדום', 'רמקול בלוטות אדום עם רצועה.', 'library', 'קומה 3, חדר קבוצתי', 8],
      ['r19', 3, 'lost', 'electronics', 'red', '', 'רמקול קטן אדום', 'רמקול אדום, כנראה נשכח בהרצאה.', 'humanities', 'אולם 101', 7],
      /* checked shoulder bag, cafeteria */
      ['r20', 7, 'lost', 'bags', 'other', '', 'תיק צד משובץ', 'תיק צד משובץ בחום וירוק.', 'cafeteria', 'ליד המיקרוגלים', 2],
      ['r21', 4, 'found', 'bags', 'other', '', 'תיק צד', 'תיק צד משובץ שנמצא ליד המיקרוגלים.', 'cafeteria', 'ליד המיקרוגלים', 1],
      /* student card, blue, library loan desk */
      ['r22', 7, 'lost', 'student-card', 'blue', '', 'כרטיס סטודנט בנרתיק כחול', 'כרטיס סטודנט בנרתיק כחול עם רצועה.', 'library', 'דלפק ההשאלה', 29],
      ['r23', 3, 'found', 'student-card', 'blue', '', 'כרטיס סטודנט', 'כרטיס סטודנט בנרתיק כחול שנשאר על הדלפק.', 'library', 'דלפק ההשאלה', 28],
      /* no match (yet) */
      ['r24', 1, 'lost', 'bags', 'black', '', 'תיק מחשב שחור', 'תיק מחשב שחור עם כיס קדמי.', 'library', 'קומה 1', 10],
      ['r25', 6, 'found', 'bags', 'gray', '', 'תיק ספורט אפור', 'תיק ספורט אפור ובו בגדי ספורט.', 'other', 'חדר הכושר', 2],
      ['r26', 8, 'found', 'clothing', 'white', '', 'כובע מצחייה לבן', 'כובע מצחייה לבן עם לוגו של קבוצת ספורט.', 'gate', 'תחנת האוטובוס השנייה', 13],
      ['r27', 2, 'lost', 'clothing', 'black', '', 'מעיל חורף שחור', "מעיל שחור ארוך עם קפוצ'ון.", 'library', 'המלתחה בכניסה', 22],
      ['r28', 6, 'lost', 'keys', 'black', '', 'מפתח רכב עם שלט', 'מפתח רכב שחור עם שלט אזעקה.', 'dorms', 'החניה', 1],
      ['r29', 5, 'found', 'keys', 'other', '', 'מפתח בודד בצבע זהב', 'מפתח בודד בצבע זהב, בלי מחזיק.', 'library', 'קומה 2, ליד המעלית', 0],
      ['r30', 8, 'lost', 'other', 'other', '', 'קלמר בד צבעוני', 'קלמר בד ובו עטים ומחקים.', 'pilot', 'כיתה 105', 16],
      ['r31', 1, 'found', 'other', 'blue', '', 'משקפי שמש בנרתיק כחול', 'משקפי שמש בנרתיק קשיח כחול.', 'cafeteria', 'ליד מעמד העיתונים', 26],
      ['r32', 4, 'lost', 'wallets', 'red', '', 'ארנק אדום קטן', 'ארנק עור אדום עם רוכסן.', 'humanities', 'קפיטריית הסגל', 5],
      ['r33', 7, 'found', 'bottles', 'white', '', 'כוס תרמית לבנה', 'כוס קפה תרמית לבנה עם מכסה.', 'pilot', 'מטבחון קומה 2', 9],
      /* finished: closed by the owner, and returned */
      ['r34', 3, 'lost', 'bottles', 'red', '', 'בקבוק ספורט אדום', 'בקבוק ספורט אדום עם פיית שתייה.', 'dorms', 'חדר הכושר', 27, 'closed'],
      ['r35', 5, 'lost', 'other', 'gray', '', 'שעון יד כסוף', 'שעון יד כסוף עם רצועת מתכת.', 'gate', 'תחנת האוטובוס הראשונה', 14, 'returned']
    ];

    var reports = rows.map(function (x, i) {
      var r = { id: 'syn-' + x[0], ownerId: 'syn-u' + pad(x[1]), type: x[2], status: x[11] || x[2],
        category: x[3], color: x[4], brand: x[5], title: x[6], description: x[7],
        buildingId: x[8], locationDetail: x[9], date: day(x[10]), photo: null,
        createdAt: ago(x[10], 2 + (i % 5)), updatedAt: ago(x[10], 2 + (i % 5)) };
      if (r.status === 'returned') r.returnedAt = r.updatedAt = ago(x[10] - 4);
      if (r.status === 'closed') r.updatedAt = ago(x[10] - 6);
      return r;
    });

    /* generic identifying marks, kept only for the report owner */
    var secrets = [
      { reportId: 'syn-r01', secretMarks: 'מחזיק מפתחות קטן בצורת כוכב על הרוכסן' },
      { reportId: 'syn-r05', secretMarks: 'קשר כפול באחד הקצוות' },
      { reportId: 'syn-r07', secretMarks: 'שריטה ליד מקש השווה' },
      { reportId: 'syn-r13', secretMarks: 'כיס פנימי עם רוכסן שבור' },
      { reportId: 'syn-r18', secretMarks: 'מדבקה עגולה בתחתית' },
      { reportId: 'syn-r22', secretMarks: 'פינה חתוכה בנרתיק' }
    ];

    return { users: users, reports: reports, secrets: secrets };
  }

  return { build: build };
});
