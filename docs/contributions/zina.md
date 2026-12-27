<div dir="rtl">

# FindIt AI

אתר לדיווח על אבידות ומציאות בקמפוס, שמציע התאמות אפשריות בין דיווחים.

- **האתר:** [production](https://frontend-production-1fb7d1f3.up.railway.app)
- **סביבת הניסוי:** [dev](https://frontend-dev-9f059ef8.up.railway.app)

במסך הכניסה יש חשבונות דמו, כך שאפשר לנסות את האתר בלי להירשם.

הקובץ הזה הוא ה-README של העותק של זינה מחאמיד (`zinamhameed`). הפרויקט המשותף של הצוות נמצא ב-[yasminknani-bot/findit-ai](https://github.com/yasminknani-bot/findit-ai).

## מה עשיתי בפרויקט

| תאריך | מה | היכן רואים |
|---|---|---|
| 3.12.2026 | **אימות בעלות והחזרה:** טיפול בכמה אנשים שטוענים לאותו חפץ, מסירת פרטים נוספים אחרי דחייה, ותיאום החזרה באישור שני הצדדים | [PR 4 בפרויקט המשותף](https://github.com/yasminknani-bot/findit-ai/pull/4) |
| 4.12.2026 | **נגישות:** קישור "דלג לתוכן הראשי" וקישור להצהרת הנגישות בכל המסכים | [PR 6 בפרויקט המשותף](https://github.com/yasminknani-bot/findit-ai/pull/6) |
| 19.12.2026 | **מסד נתונים משלי ב-Neon**, כולל התחברות משתמשים, ו-15 דיווחים סינתטיים | [PR 1](https://github.com/zinamhameed/findit-ai-zina/pull/1) |
| 26.12.2026 | **העלאה ל-Railway** בשתי סביבות, frontend ו-backend בכל אחת, ובדיקות דפדפן אוטומטיות | [PR 2](https://github.com/zinamhameed/findit-ai-zina/pull/2), [PR 3](https://github.com/zinamhameed/findit-ai-zina/pull/3) |

העבודה נעשתה בעזרת Claude Code. כל ה-commits שלי: [בפרויקט המשותף](https://github.com/yasminknani-bot/findit-ai/commits?author=zinamhameed), [בעותק הזה](https://github.com/zinamhameed/findit-ai-zina/commits?author=zinamhameed).

## סביבות

| ענף ב-GitHub | סביבה ב-Railway | ענף ב-Neon |
|---|---|---|
| `main` | production | `main` |
| `dev` | dev | `dev` |

בכל סביבה שני שירותים: `frontend` מגיש את המסכים מתיקיית `app`, ו-`backend` מריץ את השרת מתיקיית `server`. מיזוג לענף מעדכן את הסביבה שלו אוטומטית.

## תהליך העבודה

ענף חדש ← בדיקות ← Pull Request ← מיזוג ל-`dev` ← בדיקה בסביבת dev ← מיזוג ל-`main` ← production.

הכללים המלאים נמצאים ב-[CLAUDE.md](https://github.com/zinamhameed/findit-ai-zina/blob/main/CLAUDE.md), והוראות ההתקנה ב-[server/README.md](https://github.com/zinamhameed/findit-ai-zina/blob/main/server/README.md).

## בדיקות

| בדיקות | תיקייה | פקודה |
|---|---|---|
| יחידה ורגרסיה | `tests` | `npm test` |
| דפדפן, מקצה לקצה | `e2e` | `npm test` מתוך `e2e` |

</div>
