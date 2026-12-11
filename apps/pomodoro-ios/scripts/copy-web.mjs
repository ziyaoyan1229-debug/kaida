// 把 apps/pomodoro 和 apps/shared 照原本的相對位置複製到 www/，App 打開就是番茄讀書會
import { cpSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(dirname(fileURLToPath(import.meta.url)));
const apps = dirname(here), www = join(here, "www");
rmSync(www, { recursive: true, force: true });
mkdirSync(join(www, "apps"), { recursive: true });
for (const d of ["pomodoro", "shared"]) cpSync(join(apps, d), join(www, "apps", d), { recursive: true });
writeFileSync(join(www, "index.html"), '<!DOCTYPE html><meta charset="utf-8"><script>location.replace("apps/pomodoro/index.html")</script>\n');
console.log("www/ 準備好了");
