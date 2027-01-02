/* 番茄讀書會：Google 帳號登入 + 雲端備份（Firebase Auth + Realtime Database）
   存檔整份放在 users/{uid}：{ d: 存檔 JSON 字串, ts: 存檔時間, dev: 哪台裝置 }
   本機記錄在 localStorage "kaida-acct"：{ uid, email, name, photo }（登入中的帳號，登出就清掉）
   和 "kaida-own"：{ uid: 這台存檔是哪個帳號的, at: 上次同步的雲端時間, dirty: 有沒有還沒上傳的改動 }（登出也留著）
   規則（2026-12-29）：一律以登入帳號的雲端存檔為準，不再問要用本機還是雲端；別的帳號的本機進度絕不上傳 */
const STORE = "kaida-pomodoro-v1", OWN = "kaida-own", OWNER0 = "kaida-owner", ACCT = "kaida-acct", DEV = "kaida-dev", GUEST = "kaida-guest";
const CONFIG = {
  apiKey: "AIzaSyAw6IfcnDFUzvV_I7qQpFckQW_I8zn3JUU",
  authDomain: "kaida-pomodoro.firebaseapp.com",
  databaseURL: "https://kaida-pomodoro-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "kaida-pomodoro",
  storageBucket: "kaida-pomodoro.firebasestorage.app",
  messagingSenderId: "1016286554055",
  appId: "1:1016286554055:web:43da8ccbc711e35ae05be2"
};
const NOHOME = document.documentElement.classList.contains("no-home");
const K = window.Kaida, t = (k, v) => K.t(k, v);
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
K.addStrings({
  zh: { "ac.sec": "帳號", "ac.h": "用 Google 帳號登入", "ac.p": NOHOME ? "自動備份到雲端，換手機也能找回角色和番茄種子" : "自動備份到雲端，換手機也能找回角色、番茄種子和家", "ac.in": "Google 登入", "ac.out": "登出",
    "ac.synced": "已同步", "ac.saving": "同步中…", "ac.pending": "等一下就同步", "ac.errS": "雲端備份暫時失敗，進度先存在這台裝置", "ac.loaded": "已載入雲端的存檔",
    "ac.offline": "沒有網路，連上後會自動同步", "ac.err": "登入失敗", "ac.outQ": "要登出嗎？登出後要再登入才能繼續使用。", "lg.p": "挑一間讀書房，跟大家一起專注", "lg.note": NOHOME ? "登入後角色和番茄種子會自動備份，換手機也找得回來。" : "登入後角色、番茄種子和家會自動備份，換手機也找得回來。", "lg.wait": "登入中…", "lg.iab": "LINE、IG、FB 這類 App 裡的瀏覽器不能用 Google 登入。請按右上角「⋯」選「用瀏覽器開啟」（Safari 或 Chrome）。網址已經幫你複製好了。", "lg.iab0": "請用 Safari 或 Chrome 打開才能用 Google 登入（右上角「⋯」→「用瀏覽器開啟」）。", "lg.blocked": "登入視窗被瀏覽器擋住了，請再按一次 Google 登入。", "lg.apple": "用 Apple 登入",
  },
  en: { "ac.sec": "Account", "ac.h": "Sign in with Google", "ac.p": NOHOME ? "Back up to the cloud and get your character and seeds back on any phone" : "Back up to the cloud and get your character, seeds and home back on any phone", "ac.in": "Sign in with Google", "ac.out": "Sign out",
    "ac.synced": "Synced", "ac.saving": "Syncing…", "ac.pending": "Will sync shortly", "ac.errS": "Cloud backup failed for now. Progress is saved on this device.", "ac.loaded": "Loaded your cloud save",
    "ac.offline": "You're offline. It'll sync when you're back online.", "ac.err": "Sign-in failed", "ac.outQ": "Sign out? You'll need to sign in again to keep using the app.", "lg.p": "Pick a study room and focus together", "lg.note": NOHOME ? "Signing in backs up your character and seeds, so you can get them back on any phone." : "Signing in backs up your character, seeds and home, so you can get them back on any phone.", "lg.wait": "Signing in…", "lg.iab": "Google sign-in doesn't work inside apps like LINE, Instagram or Facebook. Tap \"⋯\" and choose \"Open in browser\" (Safari or Chrome). The link is copied for you.", "lg.iab0": "Open this page in Safari or Chrome to sign in with Google (tap \"⋯\" → \"Open in browser\").", "lg.blocked": "The sign-in window was blocked. Tap Sign in with Google again.", "lg.apple": "Sign in with Apple",
  }
});
K.applyStatic(document.getElementById("login")); { const h = document.querySelector("#settings [data-i18n='ac.sec']"); if (h) h.textContent = t("ac.sec"); }
let acct = null;
try { acct = JSON.parse(ls.get(ACCT) || "null"); } catch (e) {}
let dev = ls.get(DEV);
if (!dev) { dev = Math.random().toString(36).slice(2, 10); ls.set(DEV, dev); }
// 這台存檔的主人；舊版只記了帳號（kaida-owner）或放在 kaida-acct 裡
let own = null;
try { own = JSON.parse(ls.get(OWN) || "null"); } catch (e) {}
if (!own) {
  const o0 = ls.get(OWNER0);
  if (o0) own = { uid: o0, at: acct && acct.uid === o0 ? acct.at || 0 : 0, dirty: !!(acct && acct.uid === o0 && acct.dirty) };
  else if (acct && acct.uid) own = { uid: acct.uid, at: acct.at, dirty: !!acct.dirty };
  if (own) ls.set(OWN, JSON.stringify(own));
}
ls.del(OWNER0);
function saveOwn() { if (own) ls.set(OWN, JSON.stringify(own)); }
function setOwn(at, dirty) { own = { uid: user.uid, at: at, dirty: dirty }; saveOwn(); }
function saveAcct() { if (acct) ls.set(ACCT, JSON.stringify(acct)); else ls.del(ACCT); }

// iPhone App（Capacitor）裡 Google 不准在內嵌網頁登入，改用原生的 Google 登入拿 idToken 再交給 Firebase
const NATIVE = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.FirebaseAuthentication;
// 訪客模式已經拿掉（2026-12）：以前用訪客的人一樣要登入，登入後這台的進度會上傳（雲端沒存檔時）或讓他選要用哪一份
if (ls.get(GUEST)) ls.del(GUEST);
const APPLE = !!NATIVE; // 用 Apple 登入：先只在 iPhone App 裡提供
if (APPLE) document.documentElement.classList.add("has-apple");
// LINE、IG、FB 等 App 內建的瀏覽器：Google 會擋登入（顯示「無法登入，這個瀏覽器或應用程式可能不安全」）
const IAB = !NATIVE && /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|KAKAOTALK|Barcelona|musical_ly|BytedanceWebview|Snapchat/i.test(navigator.userAgent || "");
// LINE 支援用網址參數直接改用外部瀏覽器打開
if (IAB && /\bLine\//i.test(navigator.userAgent) && !/[?&]openExternalBrowser=1/.test(location.search)) {
  location.replace(location.href.replace(/#.*$/, "") + (location.search ? "&" : "?") + "openExternalBrowser=1" + location.hash);
}
let fb = null, auth = null, db = null, user = null, busy = false, state = "idle", pushT = 0, frozen = false;
/* 雲端連線只在要讀寫時打開，做完 1.5 秒就關掉（2027-01）：
   Firebase 免費方案同時只准 100 條連線，App 一直開著連線的話第 101 個人就存不了檔 */
let netN = 0, netT = 0;
function netOn() { clearTimeout(netT); if (fb.goOnline) fb.goOnline(db); }
function netIdle() { clearTimeout(netT); netT = setTimeout(() => { if (!netN && fb.goOffline) fb.goOffline(db); }, 1500); }
// 等連上（最多 8 秒）。get() 在還沒連上時 3 秒就會回「離線」，所以先等
let netOk = false, netW = [];
function waitNet() {
  if (netOk || !fb.onValue) return Promise.resolve();
  return new Promise((res) => { const t = setTimeout(res, 8000); netW.push(() => { clearTimeout(t); res(); }); });
}
async function withNet(fn) {
  netN++; netOn();
  try { await waitNet(); return await fn(); } finally { netN--; if (!netN) netIdle(); }
}
async function boot() {
  if (fb) return fb;
  // 測試時可以用 window.KaidaFirebase 換掉真的 SDK
  fb = window.KaidaFirebase || await import("./vendor/firebase.min.js?v=20270102n");
  const app = fb.initializeApp(CONFIG);
  // iPhone App 裡 getAuth 會去載 Google 的登入 iframe 而卡住，改用 initializeAuth、只用 IndexedDB 存登入狀態
  auth = NATIVE && fb.initializeAuth ? fb.initializeAuth(app, { persistence: fb.indexedDBLocalPersistence }) : fb.getAuth(app); db = fb.getDatabase(app);
  if (fb.goOffline) fb.goOffline(db);                             // 先不連，要讀寫時才連
  if (fb.onValue) fb.onValue(fb.ref(db, ".info/connected"), (s) => { netOk = !!s.val(); if (netOk) { const w = netW; netW = []; w.forEach((f) => f()); } });
  fb.onAuthStateChanged(auth, (u) => {
    user = u;
    if (u) {
      const first = !acct || acct.uid !== u.uid;
      acct = { uid: u.uid, email: u.email || "", name: u.displayName || "", photo: u.photoURL || "" };
      ls.del(GUEST); saveAcct();
      // 剛登入：先停在登入畫面（登入中…），等確定要用雲端還是這台的存檔再進 App，不會先閃出別的畫面又重新載入
      if (first && gated()) { waiting(true); sync(true).finally(() => { if (!frozen) gate(false); }); }
      else { gate(false); sync(first); }
      document.dispatchEvent(new Event("kaida-login"));
    } else { if (acct) { acct = null; saveAcct(); } gate(true); }
    render();
  });
  if (!NATIVE) { try { await fb.getRedirectResult(auth); } catch (e) { fail(e); } }
  return fb;
}

// 每次存檔就記下「有改動」，幾秒後上傳
const save0 = K.save;
K.save = function (key, val) {
  if (key === STORE && frozen) return true; // 正在換成雲端存檔，不讓舊資料蓋回去
  const r = save0.apply(this, arguments);
  if (key === STORE && acct && own && own.uid === acct.uid) { own.dirty = true; saveOwn(); clearTimeout(pushT); pushT = setTimeout(push, 4000); }
  return r;
};
document.addEventListener("visibilitychange", () => {
  if (!user) return;
  if (document.hidden) { if (own && own.dirty) push(); } else sync(false);
});

function local() { return ls.get(STORE); }
const node = () => fb.ref(db, "users/" + user.uid);

async function push() {
  clearTimeout(pushT);
  if (!user || busy || frozen || notMine()) return;             // 別的帳號的進度絕不上傳
  const d = local(); if (!d) return;
  busy = true; state = "saving"; render();
  try {
    const ts = Date.now();
    await withNet(() => fb.set(node(), { d, ts, dev }));
    setOwn(ts, false); state = "ok";
  } catch (e) { state = "err"; syncFail(e); }
  busy = false; render();
}

// 這台的存檔不是現在登入的帳號的（或不知道是誰的）
function notMine() { return !own || !user || own.uid !== user.uid; }
function adopt(cloud) {
  frozen = true;
  ls.set(STORE, cloud.d); setOwn(cloud.ts, false);
  try { sessionStorage.setItem("kaida-loaded", "1"); } catch (e) {}
  location.reload();
}
function startFresh() {                                          // 全新帳號：從頭建角色
  frozen = true; ls.del(STORE); setOwn(0, false); location.reload();
}

async function sync(first) {
  if (!user || busy || frozen) return;
  busy = true; state = "saving"; render();
  let cloud = null;
  try {
    cloud = await withNet(async () => {
      // 先只讀時間（幾十個位元組）：雲端跟上次同步時一樣，就不用再下載整份存檔（省流量）
      if (!notMine() && own.at) {
        const ts = (await fb.get(fb.ref(db, "users/" + user.uid + "/ts"))).val();
        if (ts && ts === own.at) return { same: true, ts };
      }
      return (await fb.get(node())).val();
    });
  } catch (e) { busy = false; state = "err"; syncFail(e); render(); return; }
  if (cloud && cloud.same) { busy = false; if (own.dirty) return push(); state = "ok"; render(); return; }
  busy = false;
  const has = !!(cloud && cloud.d);
  if (notMine()) return has ? adopt(cloud) : startFresh();       // 本機是別的帳號的：用這個帳號的雲端，沒有就從頭開始
  const mine = local();
  if (!has) return push();                                       // 自己的進度、雲端還沒有：上傳
  if (cloud.d === mine) { setOwn(cloud.ts, false); state = "ok"; render(); return; }
  // 雲端在上次同步之後沒被別台改過：這台的比較新（例如離線時讀的、登出時沒傳完），上傳
  if (cloud.ts <= (own.at || 0) || cloud.dev === dev) return push();
  return adopt(cloud);                                           // 別台改過：以雲端為準
}

// 已經登入、只是雲端備份讀寫失敗：不是「登入失敗」，設定頁會顯示「同步失敗」，提示每次開 App 最多跳一次
let syncWarned = false;
function syncFail(e) {
  console.warn("[account] sync", e);
  if (syncWarned) return;
  syncWarned = true;
  const off = /network|offline|disconnect/i.test(String(e && (e.code || e.message)));
  K.toast(t(off ? "ac.offline" : "ac.errS"));
}
function fail(e) {
  const c = e && e.code || "";
  waiting(false);
  if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return;
  console.warn("[account]", e);
  const why = c || (NATIVE && e && e.message ? String(e.message).slice(0, 120) : "");
  const msg = (c === "auth/network-request-failed" || /network|offline|fetch|import/i.test(String(e && e.message)) ? t("ac.offline") : t("ac.err") + (why ? "（" + why + "）" : ""));
  if (gated()) { const er = document.getElementById("lg-err"); if (er) er.textContent = msg; return; }
  K.toast(c === "auth/network-request-failed" || /network|offline/i.test(String(e && e.message)) ? t("ac.offline") : t("ac.err") + (c ? "（" + c + "）" : ""));
}

// 沒登入就用登入畫面蓋住整個 app
const root = document.documentElement;
function gated() { return root.classList.contains("need-login"); }
function gate(on) { const was = gated(); root.classList.toggle("need-login", on); if (on) waiting(false); else if (was && window.pomoIntro) window.pomoIntro(); }
function waiting(on, which) {
  const g = document.getElementById("lg-go"), a = document.getElementById("lg-apple"); if (!g) return;
  if (on && which) waiting.which = which;
  const w = on ? waiting.which || "google" : "";
  g.disabled = a.disabled = on;
  g.querySelector("span").textContent = t(w === "google" ? "lg.wait" : "ac.in");
  a.querySelector("span").textContent = t(w === "apple" ? "lg.wait" : "lg.apple");
  if (on) document.getElementById("lg-err").textContent = "";
}
// Apple 和 Google 各自是獨立的帳號、各有自己的存檔（2026-12-29 Jonathan 決定）：email 一樣也不合併、不連結。
// Firebase 主控台的「使用者帳戶連結」設成「為每個識別資訊提供者建立多個帳戶」。
async function nativeCred(pid) {
  if (pid === "apple.com") {
    const r = await NATIVE.signInWithApple(), c = r && r.credential;
    if (!c || !c.idToken) throw new Error("no idToken");
    return new fb.OAuthProvider("apple.com").credential({ idToken: c.idToken, rawNonce: c.nonce });
  }
  const r = await NATIVE.signInWithGoogle(), c = r && r.credential;
  if (!c || !c.idToken) throw new Error("no idToken");
  return fb.GoogleAuthProvider.credential(c.idToken, c.accessToken || null);
}
const cancelled = (e) => /cancel|1001|popup-closed/i.test(String(e && (e.code || e.message)));
async function nativeSignIn(pid) {
  let cred;
  try { cred = await nativeCred(pid); } catch (e) { if (cancelled(e)) return waiting(false); throw e; }
  await fb.signInWithCredential(auth, cred);
}
async function signIn() {
  if (IAB) { copyUrl(); document.getElementById("lg-err").textContent = t("lg.iab"); if (!gated()) K.toast(t("lg.iab")); return; }
  waiting(true, "google");
  try {
    if (!fb || !auth) await boot();
    if (NATIVE) return await nativeSignIn("google.com");
    const p = new fb.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
    // 只用彈出視窗。跳轉登入在 Safari／新版 Chrome 會因為擋第三方儲存而回來時沒登入（又回到登入畫面）
    try { await fb.signInWithPopup(auth, p); }
    catch (e) {
      if (/popup-blocked/.test(e.code || "")) { waiting(false); const m = t("lg.blocked"); if (gated()) document.getElementById("lg-err").textContent = m; else K.toast(m); return; }
      throw e;
    }
  } catch (e) { fail(e); }
}
function copyUrl() {
  const u = location.href.replace(/[?&]openExternalBrowser=1/, "");
  try { navigator.clipboard.writeText(u).catch(() => {}); } catch (e) {}
}
// iPhone App：原生「用 Apple 登入」拿 idToken 和 nonce，再交給 Firebase
async function signInApple() {
  if (!NATIVE) return;
  waiting(true, "apple");
  try {
    if (!fb || !auth) await boot();
    await nativeSignIn("apple.com");
  } catch (e) { fail(e); }
}
async function signOut() {
  if (!confirm(t("ac.outQ"))) return;
  try { if (own && own.dirty) await push(); await fb.signOut(auth); if (NATIVE) await NATIVE.signOut().catch(() => {}); } catch (e) { fail(e); }
  acct = null; user = null; saveAcct(); render(); gate(true);
  const sh = document.getElementById("settings"); if (sh) sh.hidden = true;
}

function render() {
  const el = document.getElementById("acct"); if (!el) return;
  const esc = K.esc;
  if (acct && user) {
    const st = state === "saving" ? t("ac.saving") : state === "err" ? t("ac.errS") : own && own.dirty ? t("ac.pending") : t("ac.synced");
    el.innerHTML = (acct.photo ? '<img class="ac-av" alt="" referrerpolicy="no-referrer" src="' + esc(acct.photo) + '">' : '<span class="ac-av">G</span>') +
      '<span class="ac-t"><b>' + esc(acct.name || acct.email) + '</b><small>' + esc(acct.email) + ' · ' + esc(st) + '</small></span>' +
      '<button type="button" class="btn ghost ac-out" id="ac-out">' + esc(t("ac.out")) + '</button>';
    el.querySelector("#ac-out").onclick = signOut;
  } else {
    el.innerHTML = '<span class="ac-t"><b>' + esc(t("ac.h")) + '</b><small>' + esc(t("ac.p")) + '</small></span>' +
      '<button type="button" class="ac-g" id="ac-in"' + (acct ? " disabled" : "") + '><svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>' + esc(t("ac.in")) + '</button>';
    el.querySelector("#ac-in").onclick = signIn;
  }
}

render();
document.getElementById("lg-go").onclick = signIn;
document.getElementById("lg-apple").onclick = signInApple;
document.getElementById("lg-lang").onclick = () => window.KaidaLangPick && window.KaidaLangPick();
function langBtn() { document.getElementById("lg-lang").textContent = "🌐 " + K.LANG_NAMES[K.lang()]; }
langBtn(); K.onLang(langBtn);
boot().catch(fail);
if (IAB) document.getElementById("lg-err").textContent = t("lg.iab0");
try { if (sessionStorage.getItem("kaida-loaded")) { sessionStorage.removeItem("kaida-loaded"); setTimeout(() => K.toast(t("ac.loaded")), 600); } } catch (e) {}
K.onLang(render);
// 給好友、團隊用：連上雲端做完一件事就斷線；fn 拿到 { fb, db, uid }
function cloud(fn) { if (!fb || !db || !user) return Promise.reject(new Error("no-user")); return withNet(() => fn({ fb, db, uid: user.uid })); }
window.KaidaAccount = { signIn, signOut, sync, push, cloud, uid: () => user ? user.uid : "", state: () => ({ acct, user: !!user, state }) };
document.dispatchEvent(new Event("kaida-account"));
