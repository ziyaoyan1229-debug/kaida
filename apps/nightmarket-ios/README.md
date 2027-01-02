# 台灣夜市地圖 iPhone App（TestFlight）

把 `apps/nightmarket` 包成 iPhone App（Capacitor 8）。網頁內容一樣，差別只有：

- App 版不用 Google 地圖金鑰，地圖用 OpenStreetMap（Leaflet），也不顯示 Google 的店家照片和評論。
- Bundle ID：`com.kaida.nightmarket`，只支援 iPhone（iOS 15 以上），Team `BV44B8CZ3Z`。

## 第一次設定（只要做一次）

App Store Connect → 我的 App → ＋ 新增 App → iOS、名稱自訂（例如「台灣夜市地圖」）、Bundle ID 選 `com.kaida.nightmarket`、SKU 填 `nightmarket`。

## 建置與上傳

```sh
cd apps/nightmarket-ios
npm install
npm run sync
cd ios/App && xcodebuild -project App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath ../../build/App.xcarchive archive CODE_SIGNING_ALLOWED=NO
cd ../.. && xcodebuild -exportArchive -archivePath build/App.xcarchive \
  -exportOptionsPlist ExportOptions.plist -exportPath build/export -allowProvisioningUpdates
```

`ExportOptions.plist`（不進 git）跟 `apps/pomodoro-ios` 用的一樣：method app-store-connect、destination upload。
