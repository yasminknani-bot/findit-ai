// מפעיל את האפליקציה עם נתוני ההדגמה (schema demo ב-Neon). דורש npm run build ו-npm run demo:reset לפני כן.
import { spawn } from "node:child_process";
import fs from "node:fs";

if (!fs.existsSync(".next/BUILD_ID")) {
  console.error("חסר build. יש להריץ קודם: npm run build");
  process.exit(1);
}
spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3000"], {
  stdio: "inherit",
  env: { ...process.env, FINDIT_PROFILE: "demo" },
}).on("exit", (code) => process.exit(code ?? 0));
