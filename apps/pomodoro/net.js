/* 番茄讀書會：四碼房號的即時房間（透過公開 MQTT 伺服器，只傳暱稱、角色和狀態） */
(function () {
  var BROKER = "wss://broker.hivemq.com:8884/mqtt";
  try {
    var q = new URLSearchParams(location.search).get("broker");
    if (q && /^wss?:\/\//.test(q)) BROKER = q; // 測試用
  } catch (e) {}
  var PREFIX = "kaida-pomo/v1/";
  var MAX = 6;
  var STALE = 100 * 1000;   // 超過 100 秒沒心跳視為離開
  var EXPIRE = 24 * 3600 * 1000; // 房間 24 小時沒人就過期

  function Room() {
    this.client = null; this.code = null; this.meId = null; this.meta = null;
    this.members = {}; this.onChange = function () {}; this.onStatus = function () {}; this.hb = null; this.me = null;
  }

  function parse(buf) {
    try { var s = typeof buf === "string" ? buf : new TextDecoder().decode(buf); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  // 角色外觀：只留認得的欄位、限制長度
  function cleanLook(look) {
    look = look && typeof look === "object" ? look : {};
    var L = {};
    ["g", "top", "legs", "feet", "style", "hat", "face", "neck", "ears", "back", "pet"].forEach(function (k) { if (typeof look[k] === "string") L[k] = look[k].slice(0, 40); });
    L.skin = Math.max(0, Math.min(7, +look.skin || 0)); L.hair = Math.max(0, Math.min(12, +look.hair || 0));
    return L;
  }
  function cleanMember(id, m) {
    if (!m || typeof m !== "object") return null;
    var L = cleanLook(m.look);
    return {
      id: id, name: String(m.name || "?").slice(0, 16), look: L, act: String(m.act || "read").slice(0, 16),
      joined: +m.joined || 0, ts: +m.ts || 0, up: !!m.up, away: !!m.away, fl: /^[A-Z]{2}$/.test(m.fl || "") ? m.fl : "", av: typeof m.av === "string" ? m.av.slice(0, 4) : "", say: typeof m.say === "string" ? m.say.slice(0, 20) : "", emo: /^[a-z]{2,8}$/.test(m.emo || "") ? m.emo : "", sayAt: +m.sayAt || 0, dk: m.dk == null ? null : Math.max(0, Math.min(864e5, +m.dk || 0)), dkAt: +m.dkAt || 0, seat: m.seat >= 0 && m.seat < 12 ? Math.floor(m.seat) : -1,
      ct: typeof m.ct === "string" ? m.ct.slice(0, 80) : "", ctAt: +m.ctAt || 0, ctTo: /^[a-z0-9]{4,16}$/i.test(m.ctTo || "") ? m.ctTo : "", wh: !!m.wh, dnd: !!m.dnd, vis: /^[a-z0-9]{2,16}$/i.test(m.vis || "") ? m.vis : "", visAt: +m.visAt || 0, hr: Math.max(0, Math.min(1e7, Math.floor(+m.hr || 0))), pz: !!m.pz, pm: m.pm === "sad" || m.pm === "happy" ? m.pm : ""
    };
  }

  Room.prototype.fresh = function () {
    var now = Date.now(), out = [], self = this;
    Object.keys(this.members).forEach(function (id) {
      var m = self.members[id];
      if (id === self.meId || now - m.ts < STALE) out.push(m);
    });
    out.sort(function (a, b) { return a.joined - b.joined || (a.id < b.id ? -1 : 1); });
    return out;
  };

  /* opts: { code, create, me:{id,name,look,act}, cfg:{focus,brk} } → Promise<{ok, reason, meta}> */
  Room.prototype.join = function (opts) {
    var self = this;
    if (!window.mqtt) return Promise.resolve({ ok: false, reason: "offline" });
    this.code = opts.code; this.meId = opts.me.id; this.members = {}; this.meta = null; this.okAt = 0;
    var base = PREFIX + opts.code;
    var mine = base + "/m/" + opts.me.id;
    this.me = { name: opts.me.name, look: opts.me.look, act: opts.me.act, av: opts.me.av, fl: opts.me.fl, hr: opts.me.hr, up: opts.me.up, joined: +opts.me.joined || Date.now(), ts: Date.now() };
    // 重新進同一間（重新整理、App 回前景）時沿用原本的進房時間和選好的位子，大家算出來的座位才會一樣
    if (opts.me.seat >= 0) this.me.seat = opts.me.seat;
    return new Promise(function (resolve) {
      var done = false;
      function finish(r) { if (!done) { done = true; resolve(r); } }
      var c;
      try {
        c = window.mqtt.connect(BROKER, {
          clientId: "kp_" + opts.me.id + "_" + Math.random().toString(36).slice(2, 7),
          clean: true, keepalive: 30, reconnectPeriod: 4000, connectTimeout: 9000,
          will: { topic: mine, payload: "", retain: true, qos: 1 }
        });
      } catch (e) { finish({ ok: false, reason: "offline" }); return; }
      self.client = c;
      var timer = setTimeout(function () { if (!done) { self.leave(); finish({ ok: false, reason: "offline" }); } }, 12000);
      c.on("message", function (topic, payload) {
        if (topic === base + "/meta") { self.meta = parse(payload); }
        else if (topic.indexOf(base + "/m/") === 0) {
          var id = topic.slice((base + "/m/").length);
          var m = parse(payload);
          if (!m) delete self.members[id];
          else { var cm = cleanMember(id, m); if (cm) self.members[id] = cm; }
        }
        if (done) { self.onChange(); self.checkFull(); }
      });
      c.on("connect", function () {
        self.onStatus("online");
        if (done) { self.publishMe(); return; } // 重新連線
        c.subscribe(base + "/#", { qos: 1 }, function (err) {
          if (err) { clearTimeout(timer); self.leave(); finish({ ok: false, reason: "offline" }); return; }
          // 等保留訊息進來
          setTimeout(function () {
            clearTimeout(timer);
            var now = Date.now();
            var others = self.fresh().filter(function (m) { return m.id !== self.meId; });
            var meta = self.meta;
            var alive = meta && (others.length || now - (meta.created || 0) < EXPIRE);
            if (opts.create) {
              if (alive) { self.leave(); finish({ ok: false, reason: "taken" }); return; }
              meta = { focus: opts.cfg.focus, brk: opts.cfg.brk, origin: now, created: now, test: !!opts.cfg.test, theme: String(opts.cfg.theme || "home").slice(0, 12), host: String(opts.cfg.host || "").slice(0, 16) };
              if (opts.cfg.pub) { meta.pub = 1; meta.mode = String(opts.cfg.pub).slice(0, 8); }
              c.publish(base + "/meta", JSON.stringify(meta), { retain: true, qos: 1 });
              self.meta = meta;
            } else {
              if (!alive || !meta || !meta.focus) { self.leave(); finish({ ok: false, reason: "notfound" }); return; }
              if (others.length >= MAX) { self.leave(); finish({ ok: false, reason: "full" }); return; }
              // 「直接開始」只進真的有人在的房間：大廳說有人、其實人已經關掉 App 走了，就把那筆大廳紀錄清掉
              if (opts.needPeople && !others.length) {
                if (meta.pub && meta.mode) c.publish(PREFIX + "lobby/" + meta.mode + "/" + opts.code, "", { retain: true, qos: 1 });
                self.leave(); finish({ ok: false, reason: "empty" }); return;
              }
              // 有人在就延長房間壽命
              meta.created = now;
              c.publish(base + "/meta", JSON.stringify(meta), { retain: true, qos: 1 });
            }
            self.meta = meta;
            self.lobby = meta.pub && meta.mode ? PREFIX + "lobby/" + meta.mode + "/" + opts.code : null;
            self.publishMe();
            self.hb = setInterval(function () { self.publishMe(); }, 30000);
            self.okAt = Date.now();
            finish({ ok: true, meta: meta });
            self.onChange(); self.checkFull();
          }, 1600);
        });
      });
      c.on("offline", function () { self.onStatus("offline"); });
      c.on("reconnect", function () { self.onStatus("connecting"); });
      c.on("error", function () { if (!done) { clearTimeout(timer); self.leave(); finish({ ok: false, reason: "offline" }); } });
    });
  };

  // 好幾個人同時搶最後一個位子：進房後 15 秒內發現超過 6 人，照 (進房時間, id) 排在第 7 個以後的人讓出來
  Room.prototype.checkFull = function () {
    if (!this.client || !this.okAt || Date.now() - this.okAt > 15000 || !this.onOverflow) return;
    var list = this.fresh(), self = this;
    if (list.length <= MAX) return;
    var i = list.map(function (m) { return m.id; }).indexOf(this.meId);
    if (i >= MAX) { this.okAt = 0; setTimeout(function () { self.onOverflow(); }, 0); }
  };

  Room.prototype.publishMe = function (patch) {
    if (!this.client || !this.me) return;
    if (patch) Object.keys(patch).forEach(function (k) { this.me[k] = patch[k]; }, this);
    this.me.ts = Date.now();
    var mine = PREFIX + this.code + "/m/" + this.meId;
    this.members[this.meId] = cleanMember(this.meId, this.me);
    this.client.publish(mine, JSON.stringify(this.me), { retain: true, qos: 1 });
    // 公開房間：順便更新大廳裡的人數，讓「直接開始」的人配得到
    if (this.lobby) this.client.publish(this.lobby, JSON.stringify(this.lobbyMsg()), { retain: true, qos: 1 });
  };

  // 大廳資訊：人數、主題、房裡的人（讓「直接開始」先配到有好友的房間）
  Room.prototype.lobbyMsg = function (without) {
    var ids = this.fresh().map(function (m) { return m.id; }).filter(function (id) { return id !== without; });
    return { n: ids.length, ts: Date.now(), th: this.meta && this.meta.theme, ids: ids.slice(0, MAX) };
  };

  Room.prototype.leave = function () {
    if (this.hb) { clearInterval(this.hb); this.hb = null; }
    var c = this.client; this.client = null;
    if (c) {
      try {
        var self = this, alone = !this.fresh().some(function (m) { return m.id !== self.meId; });
        if (c.connected && this.lobby) c.publish(this.lobby, alone ? "" : JSON.stringify(this.lobbyMsg(this.meId)), { retain: true, qos: 1 });
        if (c.connected && this.code && this.meId) c.publish(PREFIX + this.code + "/m/" + this.meId, "", { retain: true, qos: 1 }, function () { c.end(true); });
        else c.end(true);
      } catch (e) {}
    }
    this.me = null; this.lobby = null;
  };

  /* 直接開始：看大廳裡所有還有空位、有人在的公開房間（不分時間設定） → Promise<[code]>
     list.counts / themes / ids / modes：每間房的人數、主題、房裡的人、時間設定 */
  function findPublic() {
    if (!window.mqtt) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var found = {}, themes = {}, ids = {}, modes = {}, c, done = false;
      function finish(r) { if (done) return; done = true; try { c && c.end(true); } catch (e) {} resolve(r); }
      try { c = window.mqtt.connect(BROKER, { clientId: "kl_" + Math.random().toString(36).slice(2, 10), clean: true, connectTimeout: 9000, reconnectPeriod: 0 }); }
      catch (e) { finish(null); return; }
      var timer = setTimeout(function () { finish(null); }, 12000);
      var base = PREFIX + "lobby/";
      c.on("message", function (topic, payload) {
        var m = parse(payload), parts = topic.slice(base.length).split("/"), mode = parts[0], code = parts[1];
        if (!/^\d{4}$/.test(code || "") || !/^[a-z0-9-]{1,8}$/.test(mode || "")) return;
        if (m && m.n > 0 && m.n < MAX && Date.now() - (+m.ts || 0) < 90 * 1000) { found[code] = m.n; themes[code] = m.th || ""; ids[code] = Array.isArray(m.ids) ? m.ids.map(String) : []; modes[code] = mode; }
        else if (modes[code] === mode || !modes[code]) { delete found[code]; delete modes[code]; }
      });
      c.on("connect", function () {
        c.subscribe(base + "+/+", { qos: 1 }, function (err) {
          if (err) { clearTimeout(timer); finish(null); return; }
          setTimeout(function () {
            clearTimeout(timer);
            var list = Object.keys(found).sort(function (a, b) { return found[b] - found[a] || Math.random() - 0.5; });
            list.counts = found; list.themes = themes; list.ids = ids; list.modes = modes;
            finish(list);
          }, 1500);
        });
      });
      c.on("error", function () { clearTimeout(timer); finish(null); });
    });
  }

  /* 直接開始的排隊（像配對遊戲的配對單）：同一秒按下去的人不要各開各的房。
     mq/<id> 保留訊息 {ts, c}：c 是這個人開好的房號；斷線時伺服器自動清掉（遺囑）。
     大家等 2 秒看到同一份名單，照 (ts, id) 排，每 6 人一組，每組最早的那位開房，其他人等他的房號再進去。
     先看大廳（有人的公開房優先）；沒有才用排隊的規則。 → Promise<Q|null>
     Q.rooms：跟 findPublic 一樣的大廳清單；Q.plan()：{host:true} | {code} | {wait:hostId}；
     Q.waitCode(hostId, ms)：等那位開房；Q.setCode(code)；Q.done()：清掉自己的配對單、斷線 */
  function matchQueue(meId, wait) {
    if (!window.mqtt) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var found = {}, themes = {}, ids = {}, modes = {}, tk = {}, c, done = false, ended = false, watchers = [];
      var mineT = PREFIX + "mq/" + meId, myTs = Date.now();
      function end() { if (ended) return; ended = true; try { if (c.connected) c.publish(mineT, "", { retain: true, qos: 1 }, function () { c.end(true); }); else c.end(true); } catch (e) {} }
      function finish(r) { if (done) return; done = true; if (!r) end(); resolve(r); }
      try {
        c = window.mqtt.connect(BROKER, { clientId: "kq_" + meId + "_" + Math.random().toString(36).slice(2, 7), clean: true, keepalive: 20, connectTimeout: 9000, reconnectPeriod: 0,
          will: { topic: mineT, payload: "", retain: true, qos: 1 } });
      } catch (e) { finish(null); return; }
      var timer = setTimeout(function () { finish(null); }, 12000);
      var lb = PREFIX + "lobby/", mq = PREFIX + "mq/";
      c.on("message", function (topic, payload) {
        var m = parse(payload), parts;
        if (topic.indexOf(mq) === 0) {
          var id = topic.slice(mq.length);
          if (!/^[a-z0-9]{4,16}$/i.test(id)) return;
          if (m && +m.ts > 0 && Math.abs(Date.now() - m.ts) < 60000) tk[id] = { id: id, ts: +m.ts, c: /^\d{4}$/.test(m.c || "") ? m.c : "" };
          else delete tk[id];
          watchers.slice().forEach(function (f) { f(); });
          return;
        }
        parts = topic.slice(lb.length).split("/"); var mode = parts[0], code = parts[1];
        if (!/^\d{4}$/.test(code || "") || !/^[a-z0-9-]{1,8}$/.test(mode || "")) return;
        if (m && m.n > 0 && m.n < MAX && Date.now() - (+m.ts || 0) < 90 * 1000) { found[code] = m.n; themes[code] = m.th || ""; ids[code] = Array.isArray(m.ids) ? m.ids.map(String) : []; modes[code] = mode; }
        else if (modes[code] === mode || !modes[code]) { delete found[code]; delete modes[code]; }
      });
      c.on("connect", function () {
        c.subscribe([lb + "+/+", mq + "+"], { qos: 1 }, function (err) {
          if (err) { clearTimeout(timer); finish(null); return; }
          c.publish(mineT, JSON.stringify({ ts: myTs }), { retain: true, qos: 1 });
          tk[meId] = { id: meId, ts: myTs, c: "" };
          setTimeout(function () {
            clearTimeout(timer);
            var list = Object.keys(found).sort(function (a, b) { return found[b] - found[a] || Math.random() - 0.5; });
            list.counts = found; list.themes = themes; list.ids = ids; list.modes = modes;
            finish({
              rooms: list,
              plan: function () {
                // 別人已經開好、還沒滿的房：直接跟進去（名單裡帶同一個房號的人數當作房裡人數）
                var byCode = {}, all = Object.keys(tk).map(function (k) { return tk[k]; });
                all.forEach(function (t) { if (t.c && t.id !== meId) byCode[t.c] = (byCode[t.c] || 0) + 1; });
                var open = Object.keys(byCode).filter(function (k) { return byCode[k] < MAX; }).sort(function (a, b) { return byCode[b] - byCode[a]; });
                if (open.length) return { code: open[0] };
                // 還沒分到房的人照 (ts, id) 排，每 6 人一組，每組第一位開房
                var q = all.filter(function (t) { return !t.c; }).sort(function (a, b) { return a.ts - b.ts || (a.id < b.id ? -1 : 1); });
                var i = q.map(function (t) { return t.id; }).indexOf(meId); if (i < 0) return { host: true };
                var head = q[i - i % MAX];
                return head.id === meId ? { host: true } : { wait: head.id };
              },
              waitCode: function (hostId, ms) {
                return new Promise(function (res) {
                  var t0 = setTimeout(function () { off(); res(null); }, ms || 8000);
                  function chk() { var t = tk[hostId]; if (!t) { off(); res(null); } else if (t.c) { off(); res(t.c); } }
                  function off() { clearTimeout(t0); var k = watchers.indexOf(chk); if (k >= 0) watchers.splice(k, 1); }
                  watchers.push(chk); chk();
                });
              },
              setCode: function (code) { tk[meId].c = code; if (!ended && c.connected) c.publish(mineT, JSON.stringify({ ts: myTs, c: code }), { retain: true, qos: 1 }); },
              done: end
            });
          }, wait || 2000);
        });
      });
      c.on("error", function () { clearTimeout(timer); finish(null); });
    });
  }

  /* 好友才看得到「我在哪間房」：每台手機有一組 ECDH 金鑰，公鑰放在狀態裡；
     房間資訊用「我和那位好友」算出的共同金鑰（AES-GCM）各加密一份，放在狀態的 r 裡。
     r 的鍵是共同金鑰的雜湊前 8 碼，外人看不出是給誰的，也解不開。私鑰只存在這台手機。 */
  var CS = window.crypto && window.crypto.subtle, FK = "kaida-fk";
  function b64(u) { u = new Uint8Array(u); var s = ""; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }
  function ub64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  var EC = { name: "ECDH", namedCurve: "P-256" };
  function myKeys() {
    if (!CS) return Promise.resolve(null);
    if (myKeys.p) return myKeys.p;
    var saved = null; try { saved = JSON.parse(localStorage.getItem(FK) || "null"); } catch (e) {}
    myKeys.p = (saved && saved.pub && saved.priv
      ? CS.importKey("jwk", saved.priv, EC, false, ["deriveBits"]).then(function (k) { return { pub: saved.pub, priv: k }; })
      : CS.generateKey(EC, true, ["deriveBits"]).then(function (kp) {
          return Promise.all([CS.exportKey("raw", kp.publicKey), CS.exportKey("jwk", kp.privateKey)]).then(function (x) {
            var o = { pub: b64(x[0]), priv: x[1] }; try { localStorage.setItem(FK, JSON.stringify(o)); } catch (e) {}
            return { pub: o.pub, priv: kp.privateKey };
          });
        })).catch(function () { return null; });
    return myKeys.p;
  }
  var shared = {};
  function pairKey(pk) {   // 跟某個公鑰的共同金鑰：{ tag, key }
    if (!CS || typeof pk !== "string" || pk.length > 200) return Promise.resolve(null);
    if (shared[pk]) return shared[pk];
    shared[pk] = myKeys().then(function (me) {
      if (!me || pk === me.pub) return null;
      return CS.importKey("raw", ub64(pk), EC, false, []).then(function (their) {
        return CS.deriveBits({ name: "ECDH", public: their }, me.priv, 256);
      }).then(function (bits) {
        return Promise.all([CS.digest("SHA-256", bits), CS.importKey("raw", bits, "AES-GCM", false, ["encrypt", "decrypt"])]).then(function (x) { return { tag: b64(x[0]).slice(0, 8), key: x[1] }; });
      });
    }).catch(function () { return null; });
    return shared[pk];
  }
  function seal(pk, obj) {
    return pairKey(pk).then(function (k) {
      if (!k) return null;
      var iv = window.crypto.getRandomValues(new Uint8Array(12));
      return CS.encrypt({ name: "AES-GCM", iv: iv }, k.key, new TextEncoder().encode(JSON.stringify(obj))).then(function (ct) {
        var all = new Uint8Array(12 + ct.byteLength); all.set(iv); all.set(new Uint8Array(ct), 12); return [k.tag, b64(all)];
      });
    }).catch(function () { return null; });
  }
  function open(pk, box) {
    return pairKey(pk).then(function (k) {
      if (!k || !box || typeof box[k.tag] !== "string") return null;
      var all = ub64(box[k.tag]);
      return CS.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, k.key, all.slice(12)).then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
    }).catch(function () { return null; });
  }
  // 好友傳來的房間資訊：只留認得的欄位
  function cleanRoom(o) {
    if (!o || typeof o !== "object") return null;
    var kd = ["room", "sim", "solo"].indexOf(o.kd) >= 0 ? o.kd : "";
    if (!kd) return null;
    return { kd: kd, c: kd === "room" && /^(\d{4}|\d{6})$/.test(o.c || "") ? o.c : "", th: /^[a-z]{2,16}$/.test(o.th || "") ? o.th : "", h: String(o.h || "").slice(0, 16), f: !!o.f, e: +o.e || 0, l: Math.max(0, Math.min(6 * 3600000, +o.l || 0)) };
  }

  /* 好友上線狀態與聊天：每個人有自己的狀態頻道和收件匣
     u/<id>/st  保留訊息 {focus, ts}；斷線時伺服器自動改成 {off:1}
     u/<id>/in  收件匣：{type:"chat"|"friend", from, n, av, text, t} */
  function Social() {
    this.client = null; this.meId = null; this.status = {}; this.friends = [];
    this.onMessage = function () {}; this.onStatus = function () {}; this.onRequest = function () {}; this.onRoom = function () {}; this.onSendFail = function () {}; this.state = { focus: false };
    this.room = null; this.pks = {}; this.seq = 0;
  }
  Social.prototype.start = function (meId, friendIds) {
    if (!window.mqtt || this.client) { if (this.client) this.setFriends(friendIds); return; }
    var self = this; this.meId = meId; this.friends = [];
    var st = PREFIX + "u/" + meId + "/st";
    try {
      this.client = window.mqtt.connect(BROKER, {
        clientId: "ks_" + meId + "_" + Math.random().toString(36).slice(2, 7),
        clean: true, keepalive: 30, reconnectPeriod: 5000, connectTimeout: 9000,
        will: { topic: st, payload: JSON.stringify({ off: 1 }), retain: true, qos: 1 }
      });
    } catch (e) { this.client = null; return; }
    this.client.on("connect", function () {
      self.client.subscribe(PREFIX + "u/" + meId + "/in", { qos: 1 });
      self.client.subscribe(PREFIX + "u/" + meId + "/rq/+", { qos: 1 });
      var ids = self.friends; self.friends = []; self.setFriends(ids.length ? ids : friendIds);
      self.publishState();
      self.fetch();   // 不在線時別人寄來的
    });
    // 登入好了、回到 App：收一次信
    document.addEventListener("kaida-login", function () { self.fetch(); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) self.fetch(); });
    this.client.on("message", function (topic, payload) {
      var m = parse(payload);
      var parts = topic.slice(PREFIX.length).split("/"); // u, id, kind
      if (parts[2] === "st") {
        var id = parts[1];
        if (self.friends.indexOf(id) < 0) return;
        var on = m && !m.off && Date.now() - (+m.ts || 0) < 15 * 60 * 1000;
        self.status[id] = on ? { online: true, focus: !!m.focus, ts: +m.ts || 0, room: (self.status[id] || {}).room || null } : { online: false };
        self.onStatus(id, m && typeof m.k === "string" ? { k: m.k.slice(0, 12), m: Math.max(0, Math.min(10080, +m.m || 0)), p: Math.max(0, +m.p || 0), s: Math.max(0, +m.s || 0), ts: +m.ts || 0, fl: /^[A-Z]{2}$/.test(m.fl || "") ? m.fl : "", hr: Math.max(0, Math.min(5e6, +m.hr || 0)), tm: /^[a-z0-9]{5}$/.test(m.tm || "") ? m.tm : "" } : null);
        if (on && typeof m.pk === "string") {
          // 第一次看到這位好友的公鑰：馬上重發一次自己的狀態，他才拿得到房間資訊
          if (self.pks[id] !== m.pk) { self.pks[id] = m.pk; if (self.room) self.publishSoon(); }
          open(m.pk, m.r).then(function (rm) {
            var st = self.status[id]; if (!st || !st.online) return;
            st.room = cleanRoom(rm); self.onRoom(id, st.room);
          });
        } else if (on && self.status[id].room) { self.status[id].room = null; self.onRoom(id, null); }
      } else if (parts[2] === "rq" && m && /^[a-z0-9]{4,16}$/i.test(parts[3] || "") && parts[3] !== meId && (m.k === "req" || m.k === "acc" || m.k === "no")) {
        // 好友邀請／同意／回絕：保留訊息放在 u/<收件人>/rq/<寄件人>，對方不在線上也收得到
        self.onRequest({ from: parts[3], k: m.k, n: String(m.n || "?").slice(0, 16), av: String(m.av || "🍅").slice(0, 4), lk: m.lk && typeof m.lk === "object" ? cleanLook(m.lk) : null, t: +m.t || Date.now() });
      } else if (parts[2] === "in" && m && m.ring) { self.fetch();
      } else if (parts[2] === "in" && m && typeof m.from === "string" && m.from !== meId) {
        var o = { type: m.type === "friend" || m.type === "cheer" || m.type === "invite" ? m.type : "chat", from: m.from.slice(0, 16), n: String(m.n || "?").slice(0, 16), av: String(m.av || "🍅").slice(0, 4), text: String(m.text || "").slice(0, 200), t: +m.t || Date.now() };
        if (m.lk && typeof m.lk === "object") o.lk = cleanLook(m.lk);
        // 房間邀請：只帶房號和房間主題
        if (o.type === "chat" && /^[a-z0-9]{5}$/.test(m.tm || "")) { o.tm = m.tm; o.tn = String(m.tn || "").slice(0, 20); }
        if (o.type === "invite") { o.code = /^(\d{4}|\d{6})$/.test(m.code || "") ? m.code : ""; o.th = /^[a-z]{2,16}$/.test(m.th || "") ? m.th : ""; if (!o.code) return; }
        self.onMessage(o);
      }
    });
    this.hb = setInterval(function () { self.publishState(); }, 60000);
  };
  Social.prototype.setFriends = function (ids) {
    ids = (ids || []).filter(function (x) { return /^[a-z0-9]{4,16}$/i.test(x); });
    if (!this.client || !this.client.connected) { this.friends = ids; return; }
    var self = this;
    ids.forEach(function (id) { if (self.friends.indexOf(id) < 0) self.client.subscribe(PREFIX + "u/" + id + "/st", { qos: 1 }); });
    this.friends.forEach(function (id) { if (ids.indexOf(id) < 0) { self.client.unsubscribe(PREFIX + "u/" + id + "/st"); delete self.status[id]; delete self.pks[id]; } });
    var gone = this.friends.some(function (id) { return ids.indexOf(id) < 0; });
    this.friends = ids.slice();
    if (gone && this.room) this.publishSoon();   // 移除或封鎖的人：重發一次，他就拿不到新的房間資訊
  };
  Social.prototype.setState = function (patch) {
    var changed = false;
    Object.keys(patch).forEach(function (k) { if (this.state[k] !== patch[k]) { this.state[k] = patch[k]; changed = true; } }, this);
    if (changed) this.publishState();
  };
  // 我在哪間房（null：不在房間，或不想讓好友看到）；變了才重發
  Social.prototype.setRoom = function (room) {
    var a = JSON.stringify(room || null), b = JSON.stringify(this.room || null);
    if (a === b) return;
    this.room = room || null; this.publishState();
  };
  Social.prototype.publishSoon = function () {
    var self = this; clearTimeout(this.soon); this.soon = setTimeout(function () { self.publishState(); }, 1500);
  };
  Social.prototype.publishState = function () {
    if (!this.client || !this.client.connected) return;
    var self = this, st = this.state, n = ++this.seq, room = this.room;
    var msg = { focus: !!st.focus, k: st.k, m: st.m, p: st.p, s: st.s, fl: st.fl || "", hr: st.hr || 0, tm: st.tm || "", ts: Date.now() };
    var send = function () { if (n === self.seq && self.client && self.client.connected) self.client.publish(PREFIX + "u/" + self.meId + "/st", JSON.stringify(msg), { retain: true, qos: 1 }); };
    myKeys().then(function (me) {
      if (!me) return send();
      msg.pk = me.pub;
      var ids = room ? self.friends.filter(function (id) { return self.pks[id]; }) : [];
      if (!ids.length) return send();
      Promise.all(ids.map(function (id) { return seal(self.pks[id], room); })).then(function (boxes) {
        var r = {}; boxes.forEach(function (x) { if (x) r[x[0]] = x[1]; });
        msg.r = r; send();
      });
    });
  };
  /* 聊天、打氣、邀請、好友邀請改放 Firebase（2027-01）：
     inbox/<收件人>/<訊息>  只有收件人讀得到，讀完就刪；對方不在線也收得到
     rq/<收件人>/<寄件人>   好友邀請／同意／回絕
     ids/<社群 ID> = 登入帳號 uid（第一次用時登記，規則靠它認人）
     公開的 MQTT 只送「你有新訊息」的門鈴 u/<id>/in {ring:1}，不帶內容 */
  function cloud() { var A = window.KaidaAccount; return A && A.cloud && A.uid && A.uid() ? A : null; }
  Social.prototype.claim = function () {
    var A = cloud(), me = this.meId, self = this; if (!A || this.claimed === me) return Promise.resolve(!!A);
    return A.cloud(function (c) {
      var r = c.fb.ref(c.db, "ids/" + me);
      return c.fb.get(r).then(function (s) {
        var v = s.val(); if (v === c.uid) return true;
        if (v) { console.warn("[net] ID 已被別的帳號登記", me); return false; }
        return c.fb.set(r, c.uid).then(function () { return true; });
      });
    }).then(function (ok) { if (ok) self.claimed = me; return ok; }).catch(function (e) { console.warn("[net] claim", e); return false; });
  };
  Social.prototype.ring = function (to) { if (this.client && this.client.connected) this.client.publish(PREFIX + "u/" + to + "/in", JSON.stringify({ ring: 1 }), { qos: 1 }); };
  // 收信：讀 inbox 和 rq，交給畫面處理後刪掉
  Social.prototype.fetch = function () {
    var A = cloud(), me = this.meId, self = this; if (!A || !me) return;
    if (this.fetching) { this.again = true; return; }
    this.fetching = true; this.again = false;
    this.claim().then(function (ok) {
      if (!ok) return;
      return A.cloud(function (c) {
        var ib = c.fb.ref(c.db, "inbox/" + me), rq = c.fb.ref(c.db, "rq/" + me);
        return Promise.all([c.fb.get(ib), c.fb.get(rq)]).then(function (r) {
          var box = r[0].val() || {}, reqs = r[1].val() || {}, del = {};
          Object.keys(box).sort(function (a, b) { return (+box[a].t || 0) - (+box[b].t || 0); }).forEach(function (k) {
            del[k] = null; var m = box[k];
            if (self.seenIn(k)) return;      // 上次處理過、只是沒刪成功
            // 房間邀請過了 30 分鐘就沒意義了
            if (m && m.type === "invite" && Date.now() - (+m.t || 0) > 30 * 60000) return;
            try { self.inMsg(m); } catch (e) { console.warn("[net] inbox", e); }
          });
          Object.keys(reqs).forEach(function (from) { try { self.inReq(from, reqs[from]); } catch (e) {} });
          return Object.keys(del).length ? c.fb.update(ib, del) : null;
        });
      });
    }).catch(function (e) { console.warn("[net] fetch", e); }).then(function () {
      self.fetching = false; if (self.again) self.fetch();
    });
  };
  Social.prototype.seenIn = function (k) {
    var L; try { L = JSON.parse(localStorage.getItem("kaida-inseen") || "[]"); } catch (e) { L = []; }
    if (L.indexOf(k) >= 0) return true;
    L.push(k); if (L.length > 200) L = L.slice(-200);
    try { localStorage.setItem("kaida-inseen", JSON.stringify(L)); } catch (e) {}
    return false;
  };
  Social.prototype.inMsg = function (m) {
    if (!m || typeof m.from !== "string" || m.from === this.meId) return;
    var o = { type: m.type === "friend" || m.type === "cheer" || m.type === "invite" ? m.type : "chat", from: m.from.slice(0, 16), n: String(m.n || "?").slice(0, 16), av: String(m.av || "🍅").slice(0, 4), text: String(m.text || "").slice(0, 200), t: +m.t || Date.now() };
    if (m.lk && typeof m.lk === "object") o.lk = cleanLook(m.lk);
    if (o.type === "chat" && /^[a-z0-9]{5}$/.test(m.tm || "")) { o.tm = m.tm; o.tn = String(m.tn || "").slice(0, 20); }
    if (o.type === "invite") { o.code = /^(\d{4}|\d{6})$/.test(m.code || "") ? m.code : ""; o.th = /^[a-z]{2,16}$/.test(m.th || "") ? m.th : ""; if (!o.code) return; }
    this.onMessage(o);
  };
  Social.prototype.inReq = function (from, m) {
    if (!m || !/^[a-z0-9]{4,16}$/i.test(from || "") || from === this.meId || !(m.k === "req" || m.k === "acc" || m.k === "no")) return;
    this.onRequest({ from: from, k: m.k, n: String(m.n || "?").slice(0, 16), av: String(m.av || "🍅").slice(0, 4), lk: m.lk && typeof m.lk === "object" ? cleanLook(m.lk) : null, t: +m.t || Date.now() });
  };
  // 寄信：寫進對方的 inbox，成功後按門鈴。沒登入（或雲端失敗）時退回舊的 MQTT 直送
  Social.prototype.send = function (to, msg) {
    var A = cloud(), self = this;
    if (!A) {
      if (!this.client || !this.client.connected) return false;
      this.client.publish(PREFIX + "u/" + to + "/in", JSON.stringify(msg), { qos: 1 });
      return true;
    }
    var o = {}; Object.keys(msg).forEach(function (k) { if (msg[k] != null) o[k] = msg[k]; });
    o.from = this.meId; o.text = String(o.text || "").slice(0, 200);
    this.claim().then(function (ok) {
      if (!ok) throw new Error("claim");
      return A.cloud(function (c) { return c.fb.set(c.fb.push(c.fb.ref(c.db, "inbox/" + to)), o); });
    }).then(function () { self.ring(to); }).catch(function (e) {
      console.warn("[net] send", e);
      // 雲端寫不進去（例如安全規則還沒更新）：退回舊的 MQTT 直送，對方在線就收得到
      if (self.client && self.client.connected) self.client.publish(PREFIX + "u/" + to + "/in", JSON.stringify(msg), { qos: 1 });
      else self.onSendFail(to, msg);
    });
    return true;
  };
  Social.prototype.request = function (to, msg) {
    var A = cloud(), self = this, me = this.meId;
    if (!A) {
      if (!this.client || !this.client.connected) return false;
      this.client.publish(PREFIX + "u/" + to + "/rq/" + me, msg == null ? "" : JSON.stringify(msg), { retain: true, qos: 1 });
      return true;
    }
    this.claim().then(function (ok) {
      if (!ok) throw new Error("claim");
      return A.cloud(function (c) { var r = c.fb.ref(c.db, "rq/" + to + "/" + me); return msg == null ? c.fb.remove(r) : c.fb.set(r, msg); });
    }).then(function () {
      if (msg != null) self.ring(to);
      // 舊版的保留訊息清掉，免得它又跑出來
      if (self.client && self.client.connected) self.client.publish(PREFIX + "u/" + to + "/rq/" + me, "", { retain: true, qos: 1 });
    }).catch(function (e) {
      console.warn("[net] request", e);
      if (self.client && self.client.connected) self.client.publish(PREFIX + "u/" + to + "/rq/" + me, msg == null ? "" : JSON.stringify(msg), { retain: true, qos: 1 });
    });
    return true;
  };
  // 處理完就把那則邀請清掉
  Social.prototype.clearRequest = function (from) {
    var A = cloud(), me = this.meId;
    if (A) A.cloud(function (c) { return c.fb.remove(c.fb.ref(c.db, "rq/" + me + "/" + from)); }).catch(function () {});
    if (this.client && this.client.connected) this.client.publish(PREFIX + "u/" + me + "/rq/" + from, "", { retain: true, qos: 1 });
  };
  Social.prototype.online = function () { return !!(this.client && this.client.connected); };

  /* 團隊：每個人把自己這週的讀書分鐘放在 lb/<團隊>/<自己>（保留訊息），
     團隊名稱、隊徽、目標、隊長的話放在 team/<團隊>/info。看排行的人訂閱全部，自己算分數。
     需要審核的團隊：申請放在 team/<團隊>/req/<自己>，隊長的回覆放在 team/<團隊>/ok/<申請人>。
     自己的團隊另外訂閱動態 team/<團隊>/feed/<0..29>（輪流覆蓋的 30 格）和回應 team/<團隊>/re/<自己>。 */
  var TEAM_EM = ["tomato", "cat", "books", "coffee", "fire", "sprout", "moon", "owl", "panda", "poodle", "shiba", "bunny", "penguin", "fox", "otter", "hamster", "dino", "bear", "rocket", "onigiri", "matcha"];
  var FEED_K = ["msg", "cheer", "round", "join", "goal", "rally", "create", "cap"];
  var FEED_N = 30;
  function uidOk(x) { return typeof x === "string" && /^[a-z0-9]{4,16}$/i.test(x); }
  function cleanFeed(m) {
    if (!m || typeof m !== "object" || FEED_K.indexOf(m.k) < 0 || !(+m.s > 0)) return null;
    return { s: Math.floor(+m.s), k: m.k, f: uidOk(m.f) ? m.f : "", n: String(m.n || "").slice(0, 16), t: String(m.t || "").slice(0, 80), to: uidOk(m.to) ? m.to : "", tn: String(m.tn || "").slice(0, 16),
      v: Math.max(0, Math.min(1e5, Math.floor(+m.v || 0))), c: Math.max(0, Math.min(99, Math.floor(+m.c || 0))), w: String(m.w || "").slice(0, 10), lk: m.lk && typeof m.lk === "object" ? cleanLook(m.lk) : null, ts: +m.ts || 0 };
  }
  /* 2027-01 起團隊和社團的資料放 Firebase：<ns>/t/<團隊>/{info, lb/<成員>, req/<申請人>, ok/<申請人>, feed/<0..29>, re/<成員>}
     列表和全球排行只讀摘要 <ns>/ix/<團隊>（最近有動靜的 300 隊），不再每個人下載全部團隊。
     自己的團隊、自己的社團、申請中的團隊才讀整份；即時變化另外用 MQTT live/<團隊>/… 推給同隊的人（不保留）。
     舊版放在 MQTT 保留訊息的團隊：第一次打開時搬過來（隊名、自己的成績）。 */
  var IX_MAX = 300;
  function Teams(ns, len) {
    this.P = PREFIX + (ns || ""); this.ns = (ns || "team/").replace(/\/$/, ""); this.idRe = new RegExp("^[a-z0-9]{" + (len || 5) + "}$");
    this.client = null; this.teams = {}; this.onUpdate = function () {}; this.onReply = function () {}; this.onFeed = function () {};
    this.pending = []; this.mine = null; this.fol = {}; this.ixAt = 0; this.ixSent = {}; this.legacyDone = {};
  }
  Teams.prototype.team = function (tid) { return this.teams[tid] || (this.teams[tid] = { id: tid, name: "", members: {}, reqs: {}, feed: {}, re: {} }); };
  function acct() { var A = window.KaidaAccount; return A && A.cloud && A.uid && A.uid() ? A : null; }
  // 把一筆資料套進本機的團隊（kind：info、lb、req、ok、feed、re）
  Teams.prototype.apply = function (tid, kind, key, m, quiet) {
    if (!this.idRe.test(tid || "")) return;
    var tm = this.team(tid), self = this;
    if (kind === "info") {
      if (m && typeof m.name === "string") {
        tm.name = m.name.slice(0, 20); tm.mode = m.mode === "review" ? "review" : "open"; tm.owner = String(m.owner || "").slice(0, 40); tm.gone = false;
        tm.e = TEAM_EM.indexOf(m.e) >= 0 ? m.e : ""; tm.c = m.c >= 0 && m.c < 8 ? Math.floor(m.c) : -1;
        tm.g = Math.max(0, Math.min(1000, Math.floor(+m.g || 0))); tm.note = typeof m.note === "string" ? m.note.slice(0, 60) : "";
        tm.out = Array.isArray(m.out) ? m.out.filter(uidOk).slice(0, 30) : []; tm.born = +m.born || +m.ts || 0; tm.lg = m.lg ? 1 : 0;
      } else if (!m) { tm.name = ""; tm.gone = true; }
    }
    else if (kind === "req" && key) { if (!m) delete tm.reqs[key]; else tm.reqs[key] = { n: String(m.n || "?").slice(0, 16), fl: /^[A-Z]{2}$/.test(m.fl || "") ? m.fl : "", ts: +m.ts || 0, wk: Math.max(0, Math.min(10080, +m.wk || 0)), lk: m.lk && typeof m.lk === "object" ? cleanLook(m.lk) : null }; }
    else if (kind === "ok" && key) { if (m) self.onReply(tid, key, !!m.yes); }
    else if (kind === "feed" && /^\d{1,2}$/.test(key || "")) {
      var it = cleanFeed(m); if (it) { var had = tm.feed[key]; tm.feed[key] = it; if (!quiet && (!had || had.s !== it.s || had.v !== it.v)) self.onFeed(tid, it); } else delete tm.feed[key];
    }
    else if (kind === "re" && uidOk(key)) {
      if (m && Array.isArray(m.s)) tm.re[key] = m.s.map(function (x) { return Math.floor(+x) || 0; }).filter(Boolean).slice(-FEED_N); else delete tm.re[key];
    }
    else if (kind === "lb" && key) {
      if (!m) delete tm.members[key];
      else tm.members[key] = { n: String(m.n || "?").slice(0, 16), fl: /^[A-Z]{2}$/.test(m.fl || "") ? m.fl : "", w: String(m.w || "").slice(0, 10), m: Math.max(0, Math.min(7 * 24 * 60, +m.m || 0)), tot: Math.max(0, Math.min(5e6, +m.tot || 0)), f: !!m.f, ts: +m.ts || 0,
        e: +m.e || 0, l: Math.max(0, Math.min(864e5, +m.l || 0)), r: m.r >= 1 && m.r <= 3 ? Math.floor(m.r) : 0, th: /^[a-z]{2,16}$/.test(m.th || "") ? m.th : "", lk: m.lk && typeof m.lk === "object" ? cleanLook(m.lk) : null, at: +m.at || 0 };
    }
  };
  // 整份團隊（從 Firebase 讀到的 {info, lb, req, ok, feed, re}）
  Teams.prototype.applyAll = function (tid, v, quiet) {
    var tm = this.team(tid), self = this; v = v || {};
    var mine = this.me && tm.members[this.me], keep = mine && Date.now() - (mine.ts || 0) < 60000 && !(v.lb && v.lb[this.me]) ? mine : null;
    tm.members = {}; tm.reqs = {}; tm.re = {}; if (quiet) tm.feed = {};
    if (keep) tm.members[this.me] = keep;   // 自己剛寫的還沒進雲端：先留著
    // 從舊版搬過來的團隊：還沒打開新版的隊友，先用舊的成績
    if (tm.old) Object.keys(tm.old).forEach(function (id) { if (!(v.lb && v.lb[id]) && id !== self.me) self.apply(tid, "lb", id, tm.old[id], true); });
    this.apply(tid, "info", "", v.info || null, quiet);
    ["lb", "req", "feed", "re"].forEach(function (k) { var o = v[k] || {}; Object.keys(o).forEach(function (x) { self.apply(tid, k, x, o[x], quiet); }); });
    var ok = v.ok || {}; Object.keys(ok).forEach(function (x) { self.apply(tid, "ok", x, ok[x]); });
    tm.full = true; delete tm.sum;
  };
  Teams.prototype.start = function () {
    var self = this;
    if (!this.client && window.mqtt) {
      try {
        this.client = window.mqtt.connect(BROKER, { clientId: "kt_" + Math.random().toString(36).slice(2, 10), clean: true, keepalive: 30, reconnectPeriod: 6000, connectTimeout: 9000 });
      } catch (e) { this.client = null; }
      if (this.client) {
        this.client.on("connect", function () {
          var L = Object.keys(self.fol); if (L.length) self.client.subscribe(L.map(function (t) { return self.P + "live/" + t + "/#"; }), { qos: 1 });
          var q = self.pending; self.pending = []; q.forEach(function (f) { f(); });
          self.refresh();
        });
        // 同隊的人剛改了什麼：直接套用（內容跟存在 Firebase 的一樣）
        this.client.on("message", function (topic, payload) {
          var parts = topic.slice(self.P.length).split("/"); if (parts[0] !== "live" || !self.fol[parts[1]]) return;
          self.apply(parts[1], parts[2], parts[3] || "", parse(payload)); self.onUpdate(parts[1]);
        });
        document.addEventListener("visibilitychange", function () { if (!document.hidden) self.refresh(); });
        document.addEventListener("kaida-login", function () { self.refresh(true); });
      }
    }
    this.refresh();
  };
  // 重新讀：摘要列表（最多 5 分鐘一次）和要跟的團隊整份
  Teams.prototype.refresh = function (force) {
    var A = acct(), self = this; if (!A) return;
    if (force || Date.now() - this.ixAt > 5 * 60000) { this.ixAt = Date.now(); this.loadIx(); }
    Object.keys(this.fol).forEach(function (t) { var tm = self.teams[t]; if (force || !tm || !tm.peekAt || Date.now() - tm.peekAt > 30000) self.peek(t); });
  };
  Teams.prototype.loadIx = function () {
    var A = acct(), self = this; if (!A) return;
    A.cloud(function (c) { var f = c.fb; return f.get(f.query(f.ref(c.db, self.ns + "/ix"), f.orderByChild("ts"), f.limitToLast(IX_MAX))); }).then(function (snap) {
      var v = snap.val() || {};
      Object.keys(v).forEach(function (tid) {
        var x = v[tid]; if (!x || typeof x !== "object" || !self.idRe.test(tid)) return;
        var tm = self.team(tid); if (tm.full) return;
        self.apply(tid, "info", "", x, true);
        tm.sum = { n: Math.max(0, Math.min(500, +x.n || 0)), w: String(x.w || ""), wk: Math.max(0, +x.wk || 0), tot: Math.max(0, +x.tot || 0), on: Math.max(0, +x.on || 0), ts: +x.ts || 0 };
        self.onUpdate(tid);
      });
    }).catch(function (e) { console.warn("[net] teams ix", e); });
  };
  // 讀整份（自己的團隊、社團、正在看的那隊）
  Teams.prototype.peek = function (tid) {
    var A = acct(), self = this; if (!A || !this.idRe.test(tid || "")) return Promise.resolve(null);
    if (this.peeking && this.peeking[tid]) return this.peeking[tid];
    this.peeking = this.peeking || {}; this.team(tid).peekAt = Date.now();
    var p = this.peeking[tid] = A.cloud(function (c) { return c.fb.get(c.fb.ref(c.db, self.ns + "/t/" + tid)); }).then(function (snap) {
      var v = snap.val(), tm = self.team(tid);
      // 雲端還沒有，但這台剛建好（或剛寫進去還沒到）：以這台為準
      if ((!v || !v.info) && tm.name && !tm.gone && (tm.full || tm.mk)) { tm.full = true; delete tm.sum; self.ixSoon(tid); self.onUpdate(tid); return tm; }
      if (!v || !v.info) return self.legacy(tid, v);
      if (v.info.lg && !self.legacyDone[tid] && !tm.old) {
        self.legacyDone[tid] = true;
        oneShot(function (c, finish) {
          var got = {};
          c.on("message", function (topic, payload) { var parts = topic.slice(self.P.length).split("/"), m = parse(payload); if (m && parts[0] === "lb") got[parts[2]] = m; });
          c.subscribe(self.P + "lb/" + tid + "/+", { qos: 1 }, function () { setTimeout(function () { finish(got); }, 2500); });
        }, 8000).then(function (got) { tm.old = got || {}; self.peek(tid); });
      }
      self.applyAll(tid, v, !tm.full); self.ixSoon(tid); self.onUpdate(tid); return self.teams[tid];
    }).catch(function (e) { console.warn("[net] teams peek", e); return null; }).then(function (r) { delete self.peeking[tid]; return r; });
    return p;
  };
  // 舊版（MQTT 保留訊息）的團隊：讀一次，隊名和自己的成績搬進 Firebase
  Teams.prototype.legacy = function (tid, v) {
    var self = this;
    if (this.legacyDone[tid]) { if (v) { this.applyAll(tid, v, true); } else { var tm0 = this.team(tid); if (!tm0.name) tm0.gone = true; } this.onUpdate(tid); return Promise.resolve(this.teams[tid]); }
    this.legacyDone[tid] = true;
    return oneShot(function (c, finish) {
      var got = {};
      c.on("message", function (topic, payload) {
        var parts = topic.slice(self.P.length).split("/"), m = parse(payload); if (!m) return;
        if (parts[0] === "lb") (got.lb = got.lb || {})[parts[2]] = m;
        else if (parts[2] === "info") got.info = m;
        else if (parts[2] === "feed") (got.feed = got.feed || {})[parts[3]] = m;
      });
      c.subscribe([self.P + "team/" + tid + "/info", self.P + "lb/" + tid + "/+", self.P + "team/" + tid + "/feed/+"], { qos: 1 }, function () { setTimeout(function () { finish(got); }, 2500); });
    }, 8000).then(function (got) {
      got = got || {};
      if (v) Object.keys(v).forEach(function (k) { if (k !== "info") got[k] = Object.assign(got[k] || {}, v[k]); });
      if (!got.info) { var tm = self.team(tid); if (v) self.applyAll(tid, v, true); else if (!tm.name) tm.gone = true; else tm.full = true; self.onUpdate(tid); return tm; }
      self.team(tid).old = got.lb || {};
      self.applyAll(tid, got, true);
      self.save(tid, "info", "", Object.assign({}, got.info, { lg: 1 }), true);       // 第一個打開新版的人把隊名搬過來（lg：還有人的成績在舊的地方）
      self.ixSoon(tid); self.onUpdate(tid); return self.teams[tid];
    });
  };
  // 跟著這隊（收即時變化、打開時讀整份）
  Teams.prototype.follow = function (tid, on) {
    if (!this.idRe.test(tid || "")) return;
    var c = this.client, P = this.P, was = !!this.fol[tid];
    if (on === false) { if (!was) return; delete this.fol[tid]; if (c && c.connected) c.unsubscribe(P + "live/" + tid + "/#"); return; }
    if (was) return; this.fol[tid] = 1;
    if (c && c.connected) c.subscribe(P + "live/" + tid + "/#", { qos: 1 });
    this.peek(tid);
  };
  // 寫一筆：存進 Firebase，再推給同隊正在看的人
  Teams.prototype.save = function (tid, kind, key, obj, noLive) {
    var A = acct(), self = this, path = this.ns + "/t/" + tid + "/" + kind + (key ? "/" + key : "");
    if (A) A.cloud(function (c) { var r = c.fb.ref(c.db, path); return obj == null ? c.fb.remove(r) : c.fb.set(r, obj); }).catch(function (e) { console.warn("[net] teams save", path, e); });
    if (!noLive) this.run(function () { self.client.publish(self.P + "live/" + tid + "/" + kind + (key ? "/" + key : ""), obj == null ? "" : JSON.stringify(obj), { qos: 1 }); });
  };
  // 舊的 pub(topic)：把 MQTT 的路徑換成 Firebase 的
  Teams.prototype.pub = function (topic, obj) {
    var p = topic.split("/");
    if (p[0] === "lb") return this.save(p[1], "lb", p[2], obj);
    if (p[0] === "team") return this.save(p[1], p[2], p[3] || "", obj);
  };
  Teams.prototype.run = function (f) { if (this.client && this.client.connected) f(); else if (window.mqtt) { this.pending.push(f); this.start(); } };
  // 摘要：成員數、本週分鐘、累積、正在專注的人數（給列表和全球排行用），同一隊 10 秒內只寫一次、沒變就不寫
  Teams.prototype.ixSoon = function (tid) {
    var self = this; this.ixT = this.ixT || {};
    clearTimeout(this.ixT[tid]); this.ixT[tid] = setTimeout(function () { self.ixWrite(tid); }, 10000);
  };
  Teams.prototype.ixWrite = function (tid) {
    var tm = this.teams[tid], A = acct(), self = this; if (!tm || !tm.full || !A) return;
    if (!tm.name || tm.gone) return;
    var ids = Object.keys(tm.members).filter(function (id) { return (tm.out || []).indexOf(id) < 0; });
    if (!ids.length) return A.cloud(function (c) { return c.fb.remove(c.fb.ref(c.db, self.ns + "/ix/" + tid)); }).catch(function () {});
    if (!this.me || !tm.members[this.me]) return;   // 只有隊上的人才寫摘要（規則也這樣擋）
    var w = "", now = Date.now();
    ids.forEach(function (id) { var x = tm.members[id].w || ""; if (x > w) w = x; });
    var o = { by: this.me, name: tm.name, mode: tm.mode || "open", e: tm.e || "", c: tm.c >= 0 ? tm.c : 0, g: tm.g || 0, note: tm.note || "", owner: tm.owner || "", born: tm.born || 0, n: ids.length, w: w,
      wk: ids.reduce(function (s, id) { var m = tm.members[id]; return s + (m.w === w ? m.m || 0 : 0); }, 0),
      tot: ids.reduce(function (s, id) { return s + (tm.members[id].tot || 0); }, 0),
      on: ids.filter(function (id) { var m = tm.members[id]; return m.f && now - (m.ts || 0) < 5 * 60000 && (!m.e || m.e > now); }).length };
    var key = JSON.stringify(o), last = this.ixSent[tid];
    if (last && last.k === key && now - last.t < 10 * 60000) return;
    this.ixSent[tid] = { k: key, t: now }; o.ts = now;
    A.cloud(function (c) { return c.fb.set(c.fb.ref(c.db, self.ns + "/ix/" + tid), o); }).catch(function (e) { console.warn("[net] teams ix write", e); });
  };
  // 團隊資料（隊名、加入方式、隊長、隊徽 e、顏色 c、每週目標 g 小時、隊長的話 note、請出的人 out）
  Teams.prototype.setInfo = function (tid, info) {
    var o = { name: String(info.name || "").slice(0, 20), mode: info.mode === "review" ? "review" : "open", owner: info.owner || "", e: TEAM_EM.indexOf(info.e) >= 0 ? info.e : "", c: info.c >= 0 && info.c < 8 ? info.c : 0,
      g: Math.max(1, Math.min(1000, Math.floor(+info.g || 20))), note: String(info.note || "").slice(0, 60), out: (info.out || []).filter(uidOk).slice(-30), born: info.born || Date.now(), ts: Date.now() };
    var tm = this.team(tid); tm.name = o.name; tm.mode = o.mode; tm.owner = o.owner; tm.e = o.e; tm.c = o.c; tm.g = o.g; tm.note = o.note; tm.out = o.out; tm.born = o.born; tm.gone = false;
    if (tm.lg) o.lg = 1; tm.mk = true; this.follow(tid); this.pub("team/" + tid + "/info", o); this.ixSoon(tid);
  };
  Teams.prototype.create = function (tid, name, mode, owner, extra) { this.setInfo(tid, Object.assign({ name: name, mode: mode, owner: owner }, extra || {})); };
  // 解散：清掉團隊資料和動態
  Teams.prototype.dissolve = function (tid) {
    var tm = this.team(tid), A = acct(), self = this; tm.name = ""; tm.gone = true; tm.feed = {};
    if (A) A.cloud(function (c) { var u = {}; u["t/" + tid] = null; u["ix/" + tid] = null; return c.fb.update(c.fb.ref(c.db, self.ns), u); }).catch(function (e) { console.warn("[net] dissolve", e); });
    this.run(function () { self.client.publish(self.P + "live/" + tid + "/info", "", { qos: 1 }); });
    this.follow(tid, false);
  };
  // 申請加入（entry 為空就是取消申請）
  Teams.prototype.request = function (tid, uid, entry) { if (entry) this.follow(tid); this.pub("team/" + tid + "/req/" + uid, entry ? Object.assign({ ts: Date.now() }, entry) : null); };
  // 隊長回覆：同意或拒絕，同時清掉申請；reply 為 null 就是清掉回覆
  Teams.prototype.reply = function (tid, uid, yes) {
    if (this.teams[tid] && yes != null) delete this.teams[tid].reqs[uid];
    this.pub("team/" + tid + "/ok/" + uid, yes == null ? null : { yes: !!yes, ts: Date.now() });
    if (yes != null) this.pub("team/" + tid + "/req/" + uid, null);
  };
  Teams.prototype.publish = function (tid, uid, entry) {
    this.me = uid; this.follow(tid); entry.ts = Date.now(); var tm = this.team(tid), m = tm.members[uid] = tm.members[uid] || {};
    Object.keys(entry).forEach(function (k) { m[k] = entry[k]; });
    this.pub("lb/" + tid + "/" + uid, entry); this.ixSoon(tid);
  };
  Teams.prototype.quit = function (tid, uid) {
    if (this.teams[tid]) delete this.teams[tid].members[uid];
    this.pub("lb/" + tid + "/" + uid, null); this.ixSoon(tid);
  };
  // 只有自己的團隊才收動態
  Teams.prototype.watch = function (tid) {
    if (this.mine === tid) return;
    var old = this.mine; this.mine = tid || null;
    if (old) this.follow(old, false);
    if (tid) this.follow(tid);
  };
  Teams.prototype.lastFeed = function (tid) {
    var tm = this.teams[tid], best = null; if (!tm) return null;
    Object.keys(tm.feed).forEach(function (k) { var x = tm.feed[k]; if (!best || x.s > best.s) best = x; });
    return best;
  };
  // 發一則動態（放在下一格；same 給了就是改寫那一則，例如連續讀完好幾輪合成一則）
  Teams.prototype.post = function (tid, item, same) {
    var tm = this.team(tid), last = this.lastFeed(tid);
    item = cleanFeed(Object.assign({ s: same ? same.s : (last ? last.s : 0) + 1, ts: Date.now() }, item)); if (!item) return null;
    var slot = String(item.s % FEED_N); tm.feed[slot] = item;
    this.pub("team/" + tid + "/feed/" + slot, item); return item;
  };
  Teams.prototype.react = function (tid, uid, list) {
    var tm = this.team(tid); list = list.slice(-FEED_N); tm.re[uid] = list;
    this.pub("team/" + tid + "/re/" + uid, list.length ? { s: list } : null);
  };

  /* 我的家：家具擺設放在 home/<自己>（保留訊息），朋友打開連結就讀得到 */
  function oneShot(f, ms) {
    if (!window.mqtt) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var c, done = false;
      function finish(r) { if (done) return; done = true; clearTimeout(timer); setTimeout(function () { try { c && c.end(true); } catch (e) {} }, 300); resolve(r); }
      var timer = setTimeout(function () { finish(null); }, ms || 9000);
      try { c = window.mqtt.connect(BROKER, { clientId: "kh_" + Math.random().toString(36).slice(2, 10), clean: true, connectTimeout: 8000, reconnectPeriod: 0 }); }
      catch (e) { finish(null); return; }
      c.on("connect", function () { f(c, finish); });
      c.on("error", function () { finish(null); });
    });
  }
  function homePut(uid, obj) {
    return oneShot(function (c, finish) { c.publish(PREFIX + "home/" + uid, JSON.stringify(obj), { retain: true, qos: 1 }, function () { finish(true); }); });
  }
  function homeGet(uid) {
    return oneShot(function (c, finish) {
      var t = PREFIX + "home/" + uid;
      c.on("message", function (topic, payload) { if (topic === t) finish(parse(payload)); });
      c.subscribe(t, { qos: 1 }, function () { setTimeout(function () { finish(null); }, 3500); });
    }, 9000);
  }

  window.KaidaNet = { homePut: homePut, homeGet: homeGet, Teams: Teams, TEAM_EM: TEAM_EM, Room: Room, Social: Social, findPublic: findPublic, matchQueue: matchQueue, MAX: MAX, BROKER: function () { return BROKER; } };
})();
