// 把 apps/nightmarket 複製到 www/，App 打開就是夜市地圖。
// App 版不用 Google 地圖金鑰（網頁金鑰限定網站網址，App 裡也不顯示 Google 店家照片和評論），改用 OpenStreetMap。
import { cpSync, rmSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(dirname(fileURLToPath(import.meta.url)));
const src = join(dirname(here), "nightmarket"), www = join(here, "www");
rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
cpSync(src, www, { recursive: true, filter: (p) => !p.startsWith(join(src, "tools")) && !p.endsWith("README.md") });
const cfg = join(www, "config.js");
writeFileSync(cfg, readFileSync(cfg, "utf8").replace(/googleMapsKey:\s*"[^"]*"/, 'googleMapsKey: ""') + "\nwindow.NM_APP = true;\n");
console.log("www/ 準備好了");
