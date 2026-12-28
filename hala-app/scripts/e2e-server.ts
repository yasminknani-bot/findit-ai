// שרת לבדיקות E2E: schema e2e נקי ב-Neon, עם משתמש אחראי אחד.
import { spawn } from "node:child_process";
import fs from "node:fs";
import { register } from "@/lib/auth";
import { dataPaths, openDb } from "@/lib/db";

async function main() {
  const paths = dataPaths("e2e");
  const old = openDb(paths.profile);
  await old.drop();
  await old.close();
  fs.rmSync(paths.photos, { recursive: true, force: true });
  const db = openDb(paths.profile);
  await register(db, { email: "admin@e2e.example", password: "E2e-admin-2026", display_name: "אחראי" }, "admin");
  await db.close();
  spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], {
    stdio: "inherit",
    env: { ...process.env, FINDIT_PROFILE: "e2e" },
  });
}

main();
