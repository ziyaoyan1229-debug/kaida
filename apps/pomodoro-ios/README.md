# Pomodorm iPhone App（TestFlight）

這個資料夾把 `apps/pomodoro` 包成 iPhone App（Capacitor 8）。網頁內容一樣，只有 Google 登入改走 iOS 原生登入（`@capacitor-firebase/authentication`），因為 Google 不准在 App 內嵌網頁裡登入。

- Bundle ID：`com.kaida.pomodorm`
- App 名稱：Pomodorm
- 支援 iPhone 和 iPad（iOS 15 以上）
- 登入：用 Apple 登入（原生，需要 Firebase 開 Apple 登入、App ID 開 Sign in with Apple；App.entitlements 已加）和 Google 登入。沒有訪客模式
- App 版先不放「家」（上方分頁、拜訪好友的家、家書房主題都藏起來），之後 2.0 再開。網頁加 `?nohome=1` 可以預覽 App 版的樣子

## 第一次設定（只要做一次）

1. **Firebase 加 iOS App**：Firebase 主控台 → 專案 kaida-pomodoro → 專案設定 → 新增應用程式 → iOS，Bundle ID 填 `com.kaida.pomodorm`。下載 `GoogleService-Info.plist`，放到 `apps/pomodoro-ios/ios/App/App/`（這個檔不進 git）。
2. **Apple Developer**：developer.apple.com → Identifiers → 新增 App ID，Bundle ID 填 `com.kaida.pomodorm`。
3. **App Store Connect**：我的 App → ＋ 新增 App → iOS、名稱 Pomodorm、Bundle ID 選 `com.kaida.pomodorm`、SKU 隨便填（例如 pomodorm）。

## 在 Mac 上建置

需要 Xcode 16.3 以上、Node 22 以上。

```sh
cd apps/pomodoro-ios
npm install --legacy-peer-deps
npm run sync      # 複製網頁到 www/、更新 iOS 專案、把 Google 登入的 URL scheme 加進 Info.plist
npm run open      # 打開 Xcode
```

Xcode 裡：
1. 左邊點 App → TARGETS App → Signing & Capabilities → Team 選你的開發者帳號（勾 Automatically manage signing）。
2. 上方裝置選 iPhone 接上線就能直接裝到手機試。
3. 要上 TestFlight：裝置選「Any iOS Device (arm64)」→ Product → Archive → Distribute App → App Store Connect → Upload。
4. 約 10–30 分鐘後在 App Store Connect → TestFlight 會看到這個版本，把自己加進「內部測試」，iPhone 裝 TestFlight App 就能下載。

每次網頁改版後要重新 `npm run sync`，並把 Xcode 裡的 Build 號 +1 再 Archive。
