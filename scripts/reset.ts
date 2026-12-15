import { rmSync } from "node:fs";
import { loadEnv } from "./load-env";

loadEnv();

const file = process.env.DATABASE_URL ?? "./data/kothi-wise.db";
for (const path of [file, `${file}-wal`, `${file}-shm`, `${file}-journal`]) {
  rmSync(path, { force: true });
}
console.log(`Deleted ${file}. Run "npm run db:migrate" to recreate it.`);
