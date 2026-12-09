// 讀 ios/App/App/GoogleService-Info.plist 的 REVERSED_CLIENT_ID，加進 Info.plist 的 URL Types（Google 登入完要靠它跳回 App）
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const app = join(dirname(dirname(fileURLToPath(import.meta.url))), "ios", "App", "App");
const gs = join(app, "GoogleService-Info.plist"), info = join(app, "Info.plist");
if (!existsSync(gs)) { console.log("⚠️  還沒放 GoogleService-Info.plist（從 Firebase 主控台下載，放到 ios/App/App/），Google 登入會失敗"); process.exit(0); }
const m = readFileSync(gs, "utf8").match(/<key>REVERSED_CLIENT_ID<\/key>\s*<string>([^<]+)<\/string>/);
if (!m) { console.log("⚠️  GoogleService-Info.plist 裡找不到 REVERSED_CLIENT_ID"); process.exit(1); }
let s = readFileSync(info, "utf8");
if (s.includes(m[1])) { console.log("Info.plist 已經有 Google 登入的 URL scheme"); process.exit(0); }
const entry = `\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>${m[1]}</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>\n`;
s = s.replace(/<\/dict>\s*<\/plist>\s*$/, entry + "</dict>\n</plist>\n");
writeFileSync(info, s);
console.log("已把 " + m[1] + " 加進 Info.plist");
