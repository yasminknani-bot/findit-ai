/* FindIt AI — simulated AI agent (rule-based, runs in the browser, no API).
   parse(text, now) -> { fields, found: [...], questions: [...] }.
   Same shape a real language-model endpoint would return later. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FindIt = root.FindIt || {};
  root.FindIt.agent = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var DAY = 24 * 60 * 60 * 1000;

  /* order matters: more specific phrases first */
  var CATEGORY_WORDS = [
    ['student-card', ['כרטיס סטודנט', 'כרטיס הסטודנט', 'תעודת סטודנט']],
    ['wallets', ['ארנק', 'תעודת זהות', 'רישיון', 'כרטיס אשראי', 'רב קו', 'רב-קו']],
    ['keys', ['מפתח', 'צרור']],
    ['electronics', ['אוזני', 'טלפון', 'פלאפון', 'סלולרי', 'מחשב', 'לפטופ', 'טאבלט', 'אייפד', 'מטען', 'שעון', 'מצלמה', 'דיסק און קי', 'דיסק-און-קי']],
    ['bottles', ['בקבוק', 'תרמוס', 'כוס']],
    ['bags', ['תיק', 'תרמיל', 'קלמר', 'מזוודה']],
    ['clothing', ['סווטשירט', 'מעיל', "ג'קט", 'גקט', 'חולצה', 'צעיף', 'כובע', 'קפוצ', 'סוודר', 'משקפ']]
  ];
  var COLOR_WORDS = [
    ['black', ['שחור']], ['gray', ['אפור', 'כסוף', 'כסופ', 'כסף']], ['white', ['לבן', 'לבנ']],
    ['blue', ['כחול', 'נייבי', 'תכלת']], ['red', ['אדום', 'אדומ', 'ורוד']]
  ];
  var BUILDING_WORDS = [
    ['library', ['ספרייה', 'ספריה', 'ספריית']], ['humanities', ['מדעי הרוח']],
    ['cafeteria', ['קפיטריה', 'קפטריה', 'מזנון']], ['dorms', ['מעונות']],
    ['gate', ['שער', 'תחנת אוטובוס', 'תחנה']], ['pilot', ['מדעי החברה', 'בניין המחלקה', 'המחלקה']]
  ];
  var DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

  function first(text, table) {
    var best = null;
    table.forEach(function (row) {
      row[1].forEach(function (w) {
        var i = text.indexOf(w);
        if (i >= 0 && (!best || i < best.index)) best = { id: row[0], word: w, index: i };
      });
    });
    return best;
  }
  /* the whole word that contains a match, e.g. "אוזני" -> "אוזניות" */
  function wordAt(text, index) {
    var start = index, end = index;
    while (start > 0 && !/\s/.test(text[start - 1])) start--;
    while (end < text.length && !/[\s.,!?]/.test(text[end])) end++;
    return text.slice(start, end);
  }
  function isoDay(t) { return new Date(t).toISOString().slice(0, 10); }

  function parseDate(text, now) {
    if (/היום|הבוקר|הערב|לפני (חצי )?שעה|לפני \d+ שעות|עכשיו/.test(text)) return isoDay(now);
    if (/שלשום/.test(text)) return isoDay(now - 2 * DAY);
    if (/אתמול/.test(text)) return isoDay(now - DAY);
    var m = text.match(/לפני (\d+|יומיים|שבוע) ?(ימים)?/);
    if (m) {
      var n = m[1] === 'יומיים' ? 2 : m[1] === 'שבוע' ? 7 : parseInt(m[1], 10);
      return isoDay(now - n * DAY);
    }
    for (var d = 0; d < 7; d++) {
      if (new RegExp('(ב)?יום ' + DAYS[d] + '(?!\\S)').test(text)) {
        var today = new Date(now).getDay();
        var back = (today - d + 7) % 7 || 7; /* most recent past day with that name */
        return isoDay(now - back * DAY);
      }
    }
    return null;
  }

  function parse(input, nowMs) {
    var now = nowMs || Date.now();
    var text = ' ' + String(input || '').replace(/\s+/g, ' ').trim() + ' ';
    var fields = {};

    if (/איבדתי|איבדנו|אבד |אבדה|שכחתי|נעלם|נעלמה|חסר לי/.test(text)) fields.type = 'lost';
    else if (/מצאתי|מצאנו|נמצא |מצאה/.test(text)) fields.type = 'found';

    var cat = first(text, CATEGORY_WORDS);
    if (cat) fields.category = cat.id;
    var col = first(text, COLOR_WORDS);
    if (col) fields.color = col.id;
    if (cat) {
      var noun = cat.word.indexOf(' ') > 0 ? cat.word : wordAt(text, cat.index);
      fields.title = noun + (col ? ' ' + wordAt(text, col.index) : '');
    }
    var b = first(text, BUILDING_WORDS);
    if (b) fields.buildingId = b.id;
    var floor = text.match(/(קומה|קומת) ?[^\s,.]+/);
    var room = text.match(/(חדר|כיתה|אולם) ?[^\s,.]+/);
    if (floor || room) fields.locationDetail = [floor && floor[0], room && room[0]].filter(Boolean).join(', ');
    var date = parseDate(text, now);
    if (date) fields.date = date;

    var questions = [];
    if (!fields.type) questions.push('איבדתם את החפץ או מצאתם אותו?');
    if (!fields.category) questions.push('איזה סוג חפץ זה? (למשל: אוזניות, ארנק, מפתחות)');
    if (!fields.color) questions.push('באיזה צבע החפץ?');
    if (!fields.buildingId) questions.push('באיזה בניין זה קרה בערך?');
    if (!fields.date) questions.push('באיזה יום זה קרה?');
    return { fields: fields, found: Object.keys(fields), questions: questions };
  }

  return { parse: parse };
});
