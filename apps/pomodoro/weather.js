/* 番茄讀書會：窗外的天氣。iPhone App 用 WeatherKit 和大概的位置問「你那裡現在的天氣」，讀書房的窗外跟著下雨、下雪、起霧或多雲。
   網頁版沒有這個（除非網址加 ?weather=rain 之類的來測）。使用者沒開位置、沒網路或 Apple 天氣沒回應時，一律當作晴天，房間照常。
   對外：KaidaWeather.now() 現在的天氣 { kind, k, sun }；on(fn) 天氣變了就通知；enable(開關)；refresh()；status()。
   kind：clear 晴、cloudy 多雲、rain 下雨、storm 雷雨、snow 下雪、fog 霧；k 是 0～1 的強度；sun 是今天的日出日落（毫秒），用來對準天色 */
(function () {
  var KEY = "kaida-weather", EVERY = 30 * 60 * 1000, CLEAR = { kind: "clear", k: 0 };
  var cap = window.Capacitor, native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  var P = null;
  if (native) { try { P = (cap.Plugins && cap.Plugins.PomoWeather) || (cap.registerPlugin && cap.registerPlugin("PomoWeather")); } catch (e) { P = null; } }
  var test = null;
  try { var q = new URLSearchParams(location.search), w = q.get("weather"); if (w) test = { kind: w, k: q.get("wk") !== null ? +q.get("wk") : 0.8, test: true }; } catch (e) {}
  var cur = CLEAR, on = false, subs = [], timer = 0, busy = false;
  var cached = null; try { cached = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}

  /* WeatherKit 的天氣狀況（WeatherCondition 的名字）→ 房間要的六種 */
  var MAP = {
    drizzle: ["rain", 0.35], freezingDrizzle: ["rain", 0.4], sunShowers: ["rain", 0.4], rain: ["rain", 0.7], freezingRain: ["rain", 0.75], heavyRain: ["rain", 1], sleet: ["rain", 0.7], hail: ["rain", 0.9],
    isolatedThunderstorms: ["storm", 0.6], scatteredThunderstorms: ["storm", 0.75], thunderstorms: ["storm", 0.9], strongStorms: ["storm", 1], tropicalStorm: ["storm", 1], hurricane: ["storm", 1],
    flurries: ["snow", 0.35], sunFlurries: ["snow", 0.35], snow: ["snow", 0.7], wintryMix: ["snow", 0.6], heavySnow: ["snow", 1], blizzard: ["snow", 1], blowingSnow: ["snow", 0.8],
    foggy: ["fog", 0.9], haze: ["fog", 0.5], smoky: ["fog", 0.6], blowingDust: ["fog", 0.5],
    partlyCloudy: ["cloudy", 0.4], mostlyCloudy: ["cloudy", 0.7], cloudy: ["cloudy", 1]
  };
  function fromNative(r) {
    if (!r || !r.condition) return null;
    var m = MAP[r.condition], o = m ? { kind: m[0], k: m[1] } : { kind: "clear", k: 0 };
    // 下雨的強度用實際雨量（毫米／小時）微調：毛毛雨和大雨看起來不一樣
    if ((o.kind === "rain" || o.kind === "storm") && r.rain > 0) o.k = Math.max(o.k * 0.6, Math.min(1, 0.3 + r.rain / 8));
    if (o.kind === "clear" && r.cloud > 0.55) o = { kind: "cloudy", k: Math.min(1, r.cloud) };
    o.cond = r.condition; o.temp = r.temp; o.at = Date.now();
    if (r.sunrise && r.sunset) o.sun = [r.sunrise, r.sunset];
    if (r.legal) o.legal = r.legal; if (r.mark) o.mark = r.mark;
    return o;
  }
  function set(o) {
    var a = cur; cur = o || CLEAR;
    if (a.kind === cur.kind && Math.abs((a.k || 0) - (cur.k || 0)) < 0.05 && !!a.sun === !!cur.sun) return;
    subs.forEach(function (f) { try { f(cur); } catch (e) {} });
    try { window.dispatchEvent(new CustomEvent("kaida-weather", { detail: cur })); } catch (e) {}
  }
  function fresh(o) { return o && o.at && Date.now() - o.at < 3 * 3600 * 1000; }

  function status() {
    if (test) return Promise.resolve({ perm: "granted", weather: true, test: true });
    if (!P || !P.status) return Promise.resolve({ perm: "none", weather: false });
    return P.status().catch(function () { return { perm: "none", weather: false }; });
  }
  function refresh(force) {
    if (test) { set(test); return Promise.resolve(test); }
    if (!on || !P || busy) return Promise.resolve(cur);
    if (!force && cached && Date.now() - cached.at < EVERY) { set(cached); return Promise.resolve(cached); }
    busy = true;
    return P.current().then(function (r) {
      var o = fromNative(r); if (!o) return cur;
      cached = o; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
      set(o); return o;
    }).catch(function (e) {
      // 抓不到就用還不太舊的上一次；再不行就當晴天
      console.warn("weather", e && (e.message || e.code));
      set(fresh(cached) ? cached : CLEAR); return cur;
    }).then(function (o) { busy = false; return o; });
  }
  /* 打開：還沒問過位置就問一次。回傳 true 表示有權限 */
  function enable(yes) {
    if (test) { on = !!yes; set(yes ? test : CLEAR); return Promise.resolve(!!yes); }
    on = !!yes; clearInterval(timer); timer = 0;
    if (!on || !P) { set(CLEAR); return Promise.resolve(false); }
    if (fresh(cached)) set(cached);
    return status().then(function (s) {
      if (s.perm === "granted") return true;
      if (s.perm === "denied" || !P.request) return false;
      return P.request().then(function (r) { return r && r.perm === "granted"; }).catch(function () { return false; });
    }).then(function (ok) {
      if (!ok || !on) { set(CLEAR); return false; }
      timer = setInterval(function () { refresh(false); }, 5 * 60 * 1000);
      refresh(false); return true;
    });
  }
  // 回到 App 時看看要不要更新（放在背景很久的話天氣可能變了）
  document.addEventListener("visibilitychange", function () { if (!document.hidden && on) refresh(false); });
  if (test) { on = true; cur = test; }

  window.KaidaWeather = {
    supported: function () { return !!P || !!test; },
    now: function () { return cur; },
    on: function (f) { subs.push(f); },
    enable: enable, refresh: refresh, status: status,
    legal: function () { return (cur && cur.legal) || (cached && cached.legal) || "https://weatherkit.apple.com/legal-attribution.html"; },
    mark: function () { return (cur && cur.mark) || (cached && cached.mark) || ""; }
  };
})();
