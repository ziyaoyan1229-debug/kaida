// cap sync 之後，把定位、相機、相簿的使用說明加進 Info.plist（沒有的話 App 會被拒或閃退）
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(dirname(fileURLToPath(import.meta.url)));
const plist = join(here, "ios/App/App/Info.plist");
let s = readFileSync(plist, "utf8");
const keys = {
  NSLocationWhenInUseUsageDescription: "用你的位置找出附近的夜市。",
  NSCameraUsageDescription: "拍攤位照片，附在你的心得裡。",
  NSPhotoLibraryUsageDescription: "從相簿選攤位照片，附在你的心得裡。",
  ITSAppUsesNonExemptEncryption: false
};
for (const [k, v] of Object.entries(keys)) {
  if (s.includes("<key>" + k + "</key>")) continue;
  const val = typeof v === "boolean" ? (v ? "<true/>" : "<false/>") : "<string>" + v + "</string>";
  s = s.replace(/<\/dict>\s*<\/plist>\s*$/, "\t<key>" + k + "</key>\n\t" + val + "\n</dict>\n</plist>\n");
}
writeFileSync(plist, s);
console.log("Info.plist 更新好了");
