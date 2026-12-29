/* 開達 Kaida 封測作品共用小工具：語言、頂列、提示、本機儲存 */
(function () {
  var MARK = '<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="22" style="fill:var(--surface)"/>' +
    '<defs><clipPath id="kcs"><rect x="0" y="14" width="100" height="72"/></clipPath></defs><g clip-path="url(#kcs)">' +
    '<path d="M13.5 96 V68 H36 V48 H58 V30 H68" fill="none" style="stroke:var(--ink)" stroke-width="11" stroke-linejoin="miter"/>' +
    '<circle cx="77" cy="23" r="9" style="fill:var(--signal)"/></g></svg>';

  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  /* 語言：zh 繁體中文、sc 簡體中文、ja 日本語、ko 한국어、en English。
     zh/en 的字串寫在各 App 裡；其他語言放在 App 的 lang/<代碼>.js，用到才載入（K.langSrc 給路徑） */
  var LANGS = ["zh", "sc", "ja", "ko", "en"];
  var HTML_LANG = { zh: "zh-Hant-TW", sc: "zh-Hans-CN", ja: "ja", ko: "ko", en: "en" };
  var LOCALE = { zh: "zh-TW", sc: "zh-CN", ja: "ja-JP", ko: "ko-KR", en: "en" };
  var FALLBACK = { zh: ["zh"], sc: ["sc", "zh"], ja: ["ja", "en", "zh"], ko: ["ko", "en", "zh"], en: ["en", "zh"] };
  var stored = safeGet("kaida-lang");
  var lang = LANGS.indexOf(stored) >= 0 ? stored : "zh";
  document.documentElement.lang = HTML_LANG[lang];

  var dict = { zh: {}, sc: {}, ja: {}, ko: {}, en: {} };
  var names = { sc: {}, ja: {}, ko: {}, en: {} };
  var loaded = { zh: true, en: true };
  var listeners = [];

  var K = {
    MARK: MARK,
    LANGS: LANGS,
    LANG_NAMES: { zh: "繁體中文", sc: "简体中文", ja: "日本語", ko: "한국어", en: "English" },
    lang: function () { return lang; },
    /* 有沒有存過語言（第一次打開 App 要先問） */
    langChosen: function () { return LANGS.indexOf(safeGet("kaida-lang")) >= 0; },
    /* 給 Intl / toLocaleString 用的地區代碼 */
    locale: function () { return LOCALE[lang]; },
    /* 依手機語言猜一個預設 */
    guessLang: function () {
      var n = String((navigator.languages && navigator.languages[0]) || navigator.language || "").toLowerCase();
      if (/^zh-(cn|sg|hans)/.test(n) || n === "zh") return n === "zh" ? "zh" : "sc";
      if (/^zh/.test(n)) return "zh";
      if (/^ja/.test(n)) return "ja";
      if (/^ko/.test(n)) return "ko";
      if (/^en/.test(n)) return "en";
      return "zh";
    },
    addStrings: function (d) {
      Object.keys(d).forEach(function (l) {
        if (!dict[l]) return;
        Object.keys(d[l]).forEach(function (k) { dict[l][k] = d[l][k]; });
        if (l !== "zh" && l !== "en") loaded[l] = true;
      });
    },
    /* 物品、家具、名言這類資料本身只有 zh/en；其他語言用「繁中原文 → 譯名」對照 */
    addNames: function (d) {
      Object.keys(d).forEach(function (l) { if (names[l]) Object.keys(d[l]).forEach(function (k) { names[l][k] = d[l][k]; }); });
    },
    /* 拿資料物件的名稱：o.zh / o.en，其他語言查對照，查不到用英文（簡中查不到用繁中） */
    nm: function (zh, en) {
      if (lang === "zh") return zh;
      if (lang === "en") return en != null ? en : (names.en[zh] != null ? names.en[zh] : zh);
      var v = names[lang] && names[lang][zh];
      if (v != null) return v;
      return lang === "sc" ? zh : (en != null ? en : zh);
    },
    t: function (key, vars) {
      var s = null, fb = FALLBACK[lang];
      for (var i = 0; i < fb.length && s == null; i++) s = dict[fb[i]][key];
      if (s == null) return key;
      if (vars) s = s.replace(/\{(\w+)\}/g, function (_, v) { return vars[v] != null ? vars[v] : ""; });
      return s;
    },
    onLang: function (fn) { listeners.push(fn); },
    setLang: function (l) {
      if (LANGS.indexOf(l) < 0) l = "zh";
      var go = function () {
        lang = l; safeSet("kaida-lang", l);
        document.documentElement.lang = HTML_LANG[l];
        K.applyStatic();
        listeners.forEach(function (fn) { try { fn(); } catch (e) { setTimeout(function () { throw e; }); } });
      };
      if (loaded[l] || !K.langSrc) return go();
      var sc = document.createElement("script");
      sc.src = K.langSrc(l);
      sc.onload = sc.onerror = function () { loaded[l] = true; go(); };
      document.head.appendChild(sc);
    },
    /* data-i18n="key" 換文字；data-i18n-ph 換 placeholder；data-i18n-aria 換 aria-label */
    applyStatic: function (root) {
      root = root || document;
      root.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = K.t(el.getAttribute("data-i18n")); });
      root.querySelectorAll("[data-i18n-ph]").forEach(function (el) { el.placeholder = K.t(el.getAttribute("data-i18n-ph")); });
      root.querySelectorAll("[data-i18n-aria]").forEach(function (el) { el.setAttribute("aria-label", K.t(el.getAttribute("data-i18n-aria"))); });
      var tt = document.querySelector("title[data-i18n-title]");
      if (tt) document.title = K.t(tt.getAttribute("data-i18n-title"));
      var lb = document.getElementById("k-lang"); if (lb && lb.tagName === "BUTTON") lb.textContent = lang === "en" ? "中文" : "EN";
    },
    mountTopbar: function (el) {
      el.innerHTML =
        '<a class="brand" href="../../"><span>' + MARK + '</span><span><b>開達 Kaida</b> · <span data-i18n="k.beta">封測作品</span></span></a>' +
        '<div class="toggles"><button class="chip-btn" id="k-lang" type="button"></button></div>';
      el.querySelector("#k-lang").addEventListener("click", function () { K.setLang(lang === "en" ? "zh" : "en"); });
    },
    toast: function (msg) {
      var el = document.getElementById("k-toast");
      if (!el) { el = document.createElement("div"); el.id = "k-toast"; el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
      el.textContent = msg; el.classList.add("show");
      clearTimeout(K._tt); K._tt = setTimeout(function () { el.classList.remove("show"); }, 2600);
    },
    load: function (key, fallback) {
      var raw = safeGet(key);
      if (!raw) return fallback;
      try { return JSON.parse(raw); } catch (e) { return fallback; }
    },
    save: function (key, val) { return safeSet(key, JSON.stringify(val)); },
    esc: function (s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },
    /* 本機日期字串 YYYY-MM-DD */
    dayKey: function (d) {
      d = d || new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    },
    /* 簡短提示音，需要使用者先點過一次頁面才會響 */
    chime: function (kind) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        K._ac = K._ac || new AC();
        var ac = K._ac; if (ac.state === "suspended") ac.resume();
        var notes = kind === "end" ? [784, 659, 523] : [523, 659, 784];
        notes.forEach(function (f, i) {
          var o = ac.createOscillator(), g = ac.createGain();
          o.type = "sine"; o.frequency.value = f;
          var t0 = ac.currentTime + i * 0.18;
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
          o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.55);
        });
      } catch (e) { /* 沒聲音也沒關係 */ }
      if (navigator.vibrate) navigator.vibrate([180, 80, 180]);
    },
    unlockAudio: function () {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC && !K._ac) K._ac = new AC();
        if (K._ac && K._ac.state === "suspended") K._ac.resume();
      } catch (e) {}
    },
    notify: function (title, body) {
      try {
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification(title, { body: body, tag: title });
          return true;
        }
      } catch (e) {}
      return false;
    }
  };

  K.addStrings({
    zh: { "k.beta": "封測作品" },
    en: { "k.beta": "Beta app" }
  });

  window.Kaida = K;
})();
