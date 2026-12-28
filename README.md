<div dir="rtl" lang="he">

# FindIt AI

שירות לדיווח על אבידות ומציאות בקמפוס. המערכת מציעה התאמות אפשריות בין חפצים שאבדו לחפצים שנמצאו, ומלווה את אימות הבעלות וההחזרה.

- **האתר:** [frontend-production-19b3214f.up.railway.app](https://frontend-production-19b3214f.up.railway.app)
- **כניסה לניסיון:** במסך הכניסה יש חשבונות דמו, ואין צורך להירשם.
- **הגדרת המוצר:** [docs/product-definition.md](docs/product-definition.md)

## הצוות

| שם | חשבון GitHub | כל ה-commits |
|---|---|---|
| יסמין קנאני | [yasminknani-bot](https://github.com/yasminknani-bot) | [לצפייה](https://github.com/yasminknani-bot/findit-ai/commits/main?author=yasminknani-bot) |
| זינה מחאמיד | [zinamhameed](https://github.com/zinamhameed) | [לצפייה](https://github.com/yasminknani-bot/findit-ai/commits/main?author=zinamhameed) |
| חלא אבו ראיה | [halaaboraya](https://github.com/halaaboraya), [findit24ai](https://github.com/findit24ai) | [halaaboraya](https://github.com/yasminknani-bot/findit-ai/commits/main?author=halaaboraya), [findit24ai](https://github.com/yasminknani-bot/findit-ai/commits/main?author=findit24ai) |

## מי עשתה מה

### עבודה משותפת של שלושתנו

**גרסת ה-MVP:** דיווח על חפץ שאבד או נמצא, חיפוש וסינון, התאמות עם אחוז, סוכן AI מדומה, "הדיווחים שלי" ואימות בעלות בסיסי ([PR 1](https://github.com/yasminknani-bot/findit-ai/pull/1), [PR 2](https://github.com/yasminknani-bot/findit-ai/pull/2)).

הקוד נכתב בעזרת Claude Code, ולכן ה-commits של החלק הזה רשומים ב-GitHub על שם "Claude". ה-Pull Requests נפתחו מהחשבון של יסמין.

### יסמין קנאני

| מה | היכן רואים |
|---|---|
| הצהרת נגישות והתאמות נגישות | [PR 5](https://github.com/yasminknani-bot/findit-ai/pull/5) |
| חיבור ל-Neon: התחברות משתמשים, מסד נתונים ושרת, ו-35 דיווחים סינתטיים | [PR 7](https://github.com/yasminknani-bot/findit-ai/pull/7) |
| העלאת הפרויקט המשותף ל-Railway וחלוקה ל-frontend ול-backend | [PR 8](https://github.com/yasminknani-bot/findit-ai/pull/8), [PR 9](https://github.com/yasminknani-bot/findit-ai/pull/9) |
| סרטוני הדרכה | [PR 13](https://github.com/yasminknani-bot/findit-ai/pull/13), [PR 14](https://github.com/yasminknani-bot/findit-ai/pull/14) |

### זינה מחאמיד

| מה | היכן רואים |
|---|---|
| כמה טוענים לאותו חפץ, פרטים נוספים אחרי דחייה ותיאום ההחזרה | [PR 4](https://github.com/yasminknani-bot/findit-ai/pull/4) |
| קישור "דלג לתוכן הראשי" וקישור להצהרת הנגישות בכל המסכים | [PR 6](https://github.com/yasminknani-bot/findit-ai/pull/6) |
| 15 דיווחים סינתטיים ובדיקות דפדפן אוטומטיות | [PR 15](https://github.com/yasminknani-bot/findit-ai/pull/15) |
| בדיקות לשרתים וכותרות אבטחה | [PR 17](https://github.com/yasminknani-bot/findit-ai/pull/17) |
| סרטון הדרכה של 30 שניות: כניסה, דיווח בעזרת הסוכן, התאמה ואימות בעלות | [הסרטון](findit-tutorial-zina-30s.mp4) |
| העלאה ל-Railway בעותק נפרד: שרתי frontend ו-backend, בסביבות production ו-dev | [האתר](https://frontend-production-1fb7d1f3.up.railway.app), [הקוד](https://github.com/zinamhameed/findit-ai-zina/commit/e9a32cd), [PR 2](https://github.com/zinamhameed/findit-ai-zina/pull/2), [PR 3](https://github.com/zinamhameed/findit-ai-zina/pull/3) |
| מסד נתונים והתחברות ב-Neon לעותק הנפרד | [PR 1](https://github.com/zinamhameed/findit-ai-zina/pull/1) |
| פירוט מלא של העבודה | [docs/contributions/zina.md](docs/contributions/zina.md) |

### חלא אבו ראיה

| מה | היכן רואים |
|---|---|
| מסמך הצוות | [PR 12](https://github.com/yasminknani-bot/findit-ai/pull/12) |
| גרסה נפרדת של FindIt AI ב-Next.js: דיווחים, חיפוש, התאמות והתראות, תביעת בעלות, הודעות לתיאום, עוזר מבוסס כללים ומסך ניהול | [hala-app](hala-app), [commit 8e22dbd](https://github.com/yasminknani-bot/findit-ai/commit/8e22dbd) |
| הצהרת נגישות ותיקון "דילוג לתוכן" בגרסה הנפרדת | [commit 8b2a3a5](https://github.com/yasminknani-bot/findit-ai/commit/8b2a3a5) |
| מעבר ל-Neon PostgreSQL ואבטחת התחברות בגרסה הנפרדת: גיבוב סיסמאות, הגבלת ניסיונות ותוקף sessions | [commit 9585a8d](https://github.com/yasminknani-bot/findit-ai/commit/9585a8d) |
| בדיקות יחידה, אינטגרציה ודפדפן לגרסה הנפרדת | [hala-app/tests](hala-app/tests) |

הגרסה הנפרדת נמצאת בתיקייה `hala-app` ואינה חלק מהאתר המשותף. הקוד נכתב בעזרת Claude Code.

## הרצה ובדיקות

```
npx serve frontend -l 3000
node --test tests/*.test.js
```

ההוראות המלאות נמצאות ב-[CLAUDE.md](CLAUDE.md), והוראות השרת ב-[backend/README.md](backend/README.md).

</div>
