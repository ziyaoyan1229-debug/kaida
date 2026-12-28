/* 寵物：圓潤的軟膠公仔，十一種。網格在 vinyl/pets.bin（petgen.py 捏的），材質跟人物公仔同一套。
   一隻寵物 P 分成 body（身體、尾巴、翅膀）和 head（從脖子轉），表情是疊在臉上的零件，換表情只是換哪幾個看得到。
   petAct(P, 秒, 每格秒數, 動作) 每格呼叫一次，表情、耳朵、尾巴、呼吸、眨眼都在裡面 */
import * as THREE from "./vendor/three.module.min.js";
import V7 from "./vinyl.js?v=20261228r25";

const PET_SCALE = [0.6, 0.8, 1], NECK = [0, 0.168, -0.004], HEAD = [0, 0.262, 0.012];
const FACE = {
  idle: ["eyeL", "eyeR", "smile"], smile: ["upL", "upR", "smile"], happy: ["upL", "upR", "open"], love: ["hrtL", "hrtR", "open"], wink: ["eyeL", "upR", "open"],
  sleep: ["dnL", "dnR", "smile"], yawn: ["dnL", "dnR", "open"], sad: ["eyeL", "eyeR", "browL", "browR", "frown", "tear"], wow: ["eyeL", "eyeR", "oh"], beg: ["eyeL", "eyeR", "open"]
};
const BODY = /^(body|tail|wing)/, CAST = /^(body|head|earL|earR|tail|wingL|wingR)$/;
/* o.E：這個場景的燈光（我的家、頭像），讀書房不用給；o.M：跟主人共用的材質，主人坐在暗的地方寵物也會跟著暗 */
function makePet(kind, ps, pm, o) {
  o = o || {}; const D = V7.pet(kind) || V7.pet(kind = "cat"), M = o.M || V7.skin(o.E), g = new THREE.Group(), U = g.userData;
  const body = new THREE.Group(), head = new THREE.Group(), hc = new THREE.Group(); g.add(body, head); head.position.set(...NECK); hc.position.set(HEAD[0] - NECK[0], HEAD[1] - NECK[1], HEAD[2] - NECK[2]); head.add(hc);
  Object.assign(U, { kind, pm, body, head, hc, M, D, on: {}, ears: [], wings: [], c: {}, seed: 0 });
  Object.keys(D).forEach((q) => {
    if (!CAST.test(q) && q !== "bodyX" && q !== "tuft" && q !== "headB") return;
    const m = put(U, q); if (/^ear/.test(q)) U.ears.push([m, q === "earL" ? 1 : -1]); if (/^wing/.test(q)) U.wings.push([m, q === "wingL" ? 1 : -1]); if (q === "tail") U.tail = m; if (q === "tuft") U.tuft = m;
  });
  if (!U.tail) U.tail = new THREE.Group();
  U.eyes = [put(U, "eyeL"), put(U, "eyeR")];
  // 三個階段主要靠體型分；幼年、少年的頭大一點、身體小一點
  ps = ps == null || ps > 2 ? 2 : ps; const hs = [1.12, 1.05, 1][ps], bs = [0.86, 0.94, 1][ps]; U.hs = hs; U.bs = bs; U.hy = NECK[1] * bs; head.scale.setScalar(hs);
  g.scale.setScalar(PET_SCALE[ps] * (kind === "hamster" ? 0.88 : kind === "chick" ? 0.9 : 1));
  // 頭上的表情泡泡（休息時玩耍、專注時睡覺）
  const ic = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); ic.scale.set(0.24, 0.24, 1); ic.position.set(0, 0.66, 0); ic.visible = false; g.add(ic); U.icon = ic;
  if (pm === "happy") { const h = new THREE.Sprite(petSpriteMat("heart")); h.scale.set(0.12, 0.12, 1); h.position.set(0.17, 0.46, 0.1); g.add(h); U.heart = h; }
  petAct(g, 0.7, 0, pm === "sad" ? "sad" : pm === "happy" ? "glad" : "idle");
  return g;
}
function put(U, q) {
  const d = U.D[q], m = new THREE.Mesh(d.geo, U.M); m.position.set(...d.at); m.castShadow = CAST.test(q); m.receiveShadow = true; m.userData.pet = 1; (BODY.test(q) ? U.body : U.hc).add(m); U.on[q] = m; return m;
}
function petFace(P, name) {
  const U = P.userData; if (U.face === name) return; U.face = name; const want = FACE[name] || FACE.idle;
  want.forEach((q) => { if (!U.on[q] && U.D[q]) put(U, q); });
  new Set(Object.values(FACE).flat()).forEach((q) => { if (U.on[q]) U.on[q].visible = want.includes(q); });
}

/* ---------- 動作 ---------- */
const S = Math.sin, step = (x, a, b) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// 每個動作給出目標：hx 點頭、hy 轉頭、hz 歪頭、hd 頭上下、q 身體拉長壓扁、bz 身體左右晃、ear 耳朵往外垂、tz 尾巴左右、tx 尾巴前後
const ACTS = {
  idle: (s) => { const c = s % 9; return { q: 0.012 * S(s * 2), hy: 0.32 * (step(c, 2, 2.4) - step(c, 3.6, 4)) - 0.28 * (step(c, 5.4, 5.8) - step(c, 7, 7.4)), hz: 0.10 * S(s * 0.7), hx: 0.03 * S(s * 1.1), tz: 0.25 * S(s * 2.2) }; },
  glad: (s) => ({ face: "smile", q: 0.02 * S(s * 5), hz: 0.12 * S(s * 2.5), hx: -0.05, tz: 0.55 * S(s * 9) }),
  hop: (s) => { const h = S(s * 7); return { face: "happy", q: h > 0 ? 0.07 * h : 0.11 * h, hx: h > 0 ? -0.10 : 0.10, ear: h > 0 ? -0.10 : 0.24, tz: 0.5 * S(s * 14), wing: 1 }; },
  circle: (s) => ({ face: "happy", q: 0.05 * S(s * 20), hx: -0.06, ear: 0.16 + 0.12 * S(s * 20), tz: 0.5 * S(s * 12), wing: 1 }),
  spin: (s) => ({ face: "happy", q: 0.04 * S(s * 10), hz: 0.14, ear: 0.3, tz: 0.4, wing: 1 }),
  wag: (s) => ({ face: "smile", q: 0.02 * S(s * 8), hz: 0.18 * S(s * 2), hx: -0.06, bz: 0.05 * S(s * 14), tz: 0.85 * S(s * 14) }),
  love: (s) => ({ face: "love", q: 0.02 * S(s * 4), hz: 0.24 * S(s * 2.4), hx: 0.04, hy: 0.14 * S(s * 2.4 + 1), bz: 0.05 * S(s * 2.4), ear: 0.10, tz: 0.5 * S(s * 5) }),
  look: (s) => { const c = s % 6; return { face: c > 4.4 ? "wow" : "idle", hy: 0.5 * (step(c, 0.3, 0.7) - step(c, 1.8, 2.2)) - 0.5 * (step(c, 2.2, 2.6) - step(c, 3.8, 4.2)), hz: 0.30 * (step(c, 4.4, 4.7) - step(c, 5.6, 5.9)), hx: -0.04, ear: -0.08, tz: 0.12 * S(s * 3) }; },
  wow: (s) => { const c = s % 2.4, k = Math.exp(-c * 3); return { face: "wow", q: 0.14 * k * Math.cos(c * 16), hx: -0.12, ear: -0.16, tx: -0.3, tz: 0.05 * S(s * 20) }; },
  wink: (s) => ({ face: s % 2.4 < 1.5 ? "wink" : "smile", hz: 0.2, hx: -0.04, hy: 0.12, q: 0.015 * S(s * 5), tz: 0.5 * S(s * 7) }),
  beg: (s) => ({ face: "beg", hx: -0.16 + 0.05 * S(s * 5), hz: 0.10 * S(s * 2.5), q: 0.03 * S(s * 5), ear: 0.18, tz: 0.7 * S(s * 12) }),
  yawn: (s) => { const c = s % 5, k = step(c, 0.4, 1.3) - step(c, 2.6, 3.2); return { face: k > 0.35 ? "yawn" : "sleep", hx: 0.16 - 0.55 * k, q: 0.05 * k, hd: 0.006 * k, ear: 0.12 + 0.3 * k, hz: 0.06 * S(s * 0.8), tz: 0.05 }; },
  sleep: (s) => { const b = S(s * 1.5); return { face: "sleep", hx: 0.15 + 0.025 * b, hz: 0.16, hd: -0.018, q: -0.09 + 0.022 * b, ear: 0.26, tz: 0.05 * S(s * 0.7), tx: 0.12 }; },
  // 每 5 秒嘆一口氣：身體縮一下、頭更低；中間偶爾吸鼻子
  sad: (s) => { const c = s % 5, h = c < 1.6 ? S((c / 1.6) * Math.PI) : 0, n = c > 3 && c < 3.4 ? S((c - 3) * 50) * 0.04 : 0; return { face: "sad", hx: 0.22 + h * 0.12, hz: 0.05 * S(s * 0.6) + n, hd: -0.010 - h * 0.008, q: -0.04 - h * 0.035, ear: 0.55, tz: 0.06 * S(s * 0.7), tx: 0.4 }; },
  follow: (s) => ({ face: "idle", q: 0.035 * S(s * 14), hz: 0.05 * S(s * 7), hx: -0.03, ear: 0.08 + 0.08 * S(s * 14), tz: 0.45 * S(s * 9) }),
  yay: (s) => ({ face: "happy", q: 0.05 * S(s * 14), hx: -0.08, hz: 0.10 * S(s * 7), ear: 0.12 + 0.12 * S(s * 14), tz: 0.9 * S(s * 18), wing: 1 })
};
const KEYS = ["hx", "hy", "hz", "hd", "q", "bz", "ear", "tx"];
function petAct(P, s, dt, act) {
  const U = P.userData, T = (ACTS[act] || ACTS.idle)(s), c = U.c, a = dt > 0 && c.q != null ? Math.min(1, dt * 14) : 1; U.act = act;
  KEYS.forEach((k) => { c[k] = (c[k] || 0) + ((T[k] || 0) - (c[k] || 0)) * a; });
  petFace(P, T.face || "idle");
  U.head.rotation.set(c.hx, c.hy, c.hz); const sy = 1 + c.q, sx = 1 - c.q * 0.55; U.body.scale.set(U.bs * sx, U.bs * sy, U.bs * sx); U.body.rotation.z = c.bz; U.head.position.set(-S(c.bz) * U.hy * 0.8, U.hy * sy + c.hd, NECK[2] * U.bs);
  // 耳朵：偶爾抖一下
  const e = (s + U.seed) % 6.3, tw = act === "sad" || e > 0.36 ? 0 : S(e * 35) * 0.16;
  U.ears.forEach(([m, sd]) => { m.rotation.z = sd * (c.ear + (sd < 0 ? tw : 0)); m.rotation.x = act === "sad" ? 0.12 : 0; });
  U.tail.rotation.z = T.tz || 0; U.tail.rotation.x = c.tx; if (U.tuft) U.tuft.rotation.z = c.hz * -0.8 + c.q * 2;
  U.wings.forEach(([m, sd]) => { m.rotation.z = T.wing ? sd * (0.5 + 0.5 * S(s * 26)) : 0; });
  // 眨眼
  const b = (s + U.seed * 1.7) % 4.1, shut = b < 0.12 || (b > 0.3 && b < 0.4 && U.seed % 2); const ek = shut ? 0.1 : T.face === "wow" ? 1.14 : 1; U.eyes.forEach((m) => { m.scale.set(ek > 1 ? ek : 1, ek, ek > 1 ? ek : 1); });
}

/* 專注完成的慶祝：寵物跳三下、中間轉一圈、瞇眼笑，頭上噴出星星和愛心。讀書房和自己的家共用 */
const CELEB_LEN = 5.5;
let celebAt = -1;
// min：這輪專注幾分鐘。越長慶祝越盛大（25 分以下一般、50 分加量、更長就是大慶祝）
let celebLv = 0;
function petCelebrate(min) { celebAt = performance.now() / 1000; celebLv = min > 60 ? 2 : min > 30 ? 1 : 0; }
// 慶祝進行到哪裡（0～1），沒在慶祝就是 -1；每隻寵物用 lag 錯開一點點
function celebK(lag) { if (celebAt < 0) return -1; const k = (performance.now() / 1000 - celebAt - (lag || 0)) / CELEB_LEN; return k >= 0 && k < 1 ? k : -1; }
// 慶祝噴出的小圖案畫在畫布上當貼圖：永遠面向鏡頭，形狀從哪個角度看都對
const PET_SPR = {};
function petSpriteMat(kind) {
  if (PET_SPR[kind]) return PET_SPR[kind];
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.lineJoin = "round"; g.lineCap = "round"; g.lineWidth = 7;
  const fs = (f, st) => { g.fillStyle = f; g.fill(); g.strokeStyle = st; g.stroke(); };
  const shine = (x, y, rx, ry, r) => { g.beginPath(); g.ellipse(x, y, rx, ry, r || 0, 0, Math.PI * 2); g.fillStyle = "rgba(255,255,255,.7)"; g.fill(); };
  if (kind === "heart") {
    g.beginPath(); g.moveTo(64, 112);
    g.bezierCurveTo(22, 82, 6, 58, 10, 38); g.bezierCurveTo(14, 16, 46, 8, 64, 34);
    g.bezierCurveTo(82, 8, 114, 16, 118, 38); g.bezierCurveTo(122, 58, 106, 82, 64, 112); g.closePath();
    fs("#f07a8a", "#b8455a"); shine(38, 40, 10, 7, -0.6);
  } else if (kind === "fish") {
    g.beginPath(); g.moveTo(14, 64); g.bezierCurveTo(40, 28, 80, 30, 96, 64); g.bezierCurveTo(80, 98, 40, 100, 14, 64); g.closePath(); fs("#7fb6e6", "#3f6e9c");
    g.beginPath(); g.moveTo(92, 64); g.lineTo(120, 40); g.lineTo(120, 88); g.closePath(); fs("#7fb6e6", "#3f6e9c");
    g.beginPath(); g.arc(36, 58, 6, 0, 7); g.fillStyle = "#2a2620"; g.fill(); shine(56, 50, 12, 5, -0.2);
  } else if (kind === "bone") {
    g.beginPath(); [[30, 46], [30, 82], [98, 46], [98, 82]].forEach(([x, y]) => { g.moveTo(x + 16, y); g.arc(x, y, 16, 0, 7); }); g.rect(30, 50, 68, 28); fs("#fff6e6", "#b8a07a");
    g.beginPath(); [[30, 46], [30, 82], [98, 46], [98, 82]].forEach(([x, y]) => { g.moveTo(x + 13, y); g.arc(x, y, 13, 0, 7); }); g.rect(30, 52, 68, 24); g.fillStyle = "#fff6e6"; g.fill();
  } else if (kind === "carrot") {
    g.beginPath(); g.moveTo(40, 40); g.quadraticCurveTo(86, 34, 92, 46); g.lineTo(30, 118); g.closePath(); g.beginPath(); g.moveTo(42, 38); g.bezierCurveTo(70, 30, 98, 40, 88, 52); g.lineTo(26, 116); g.bezierCurveTo(22, 90, 26, 56, 42, 38); g.closePath(); fs("#f39a3a", "#b0601c");
    g.beginPath(); g.moveTo(66, 38); g.lineTo(70, 8); g.moveTo(70, 40); g.lineTo(96, 14); g.moveTo(74, 42); g.lineTo(110, 34); g.strokeStyle = "#5a9a3a"; g.lineWidth = 9; g.stroke();
  } else if (kind === "leaf" || kind === "bamboo") {
    const f = kind === "leaf" ? "#f0a040" : "#8cc46a", st = kind === "leaf" ? "#b0601c" : "#4a8a3a";
    g.beginPath(); g.moveTo(16, 104); g.bezierCurveTo(20, 40, 70, 14, 116, 14); g.bezierCurveTo(112, 64, 80, 110, 16, 104); g.closePath(); fs(f, st);
    g.beginPath(); g.moveTo(20, 102); g.quadraticCurveTo(60, 60, 108, 20); g.strokeStyle = st; g.lineWidth = 4; g.stroke();
  } else if (kind === "seed") {
    g.beginPath(); g.moveTo(64, 10); g.bezierCurveTo(100, 30, 100, 96, 64, 118); g.bezierCurveTo(28, 96, 28, 30, 64, 10); g.closePath(); fs("#4a4440", "#221e1a");
    g.beginPath(); g.moveTo(64, 20); g.lineTo(64, 108); g.moveTo(50, 30); g.quadraticCurveTo(42, 64, 50, 98); g.moveTo(78, 30); g.quadraticCurveTo(86, 64, 78, 98); g.strokeStyle = "#f2ead8"; g.lineWidth = 5; g.stroke();
  } else if (kind === "feather") {
    g.beginPath(); g.moveTo(24, 112); g.bezierCurveTo(18, 60, 60, 14, 112, 12); g.bezierCurveTo(110, 60, 70, 104, 24, 112); g.closePath(); fs("#ffe27a", "#c99a2a");
    g.beginPath(); g.moveTo(16, 120); g.quadraticCurveTo(54, 70, 108, 18); g.strokeStyle = "#c99a2a"; g.lineWidth = 4; g.stroke();
  } else if (kind === "note") {
    g.beginPath(); g.ellipse(40, 96, 20, 15, -0.4, 0, 7); fs("#8a7ad8", "#4a3a98");
    g.beginPath(); g.ellipse(96, 84, 20, 15, -0.4, 0, 7); fs("#8a7ad8", "#4a3a98");
    g.beginPath(); g.moveTo(57, 92); g.lineTo(57, 22); g.lineTo(113, 12); g.lineTo(113, 80); g.strokeStyle = "#4a3a98"; g.lineWidth = 9; g.stroke();
  } else if (kind === "moon") {
    g.beginPath(); g.arc(60, 64, 48, 0, 7); fs("#ffe08a", "#c99a2a");
    g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(88, 48, 44, 0, 7); g.fill(); g.globalCompositeOperation = "source-over";
  } else if (kind === "confetti") {
    [["#f07a8a", 20, 24], ["#7fb6e6", 70, 18], ["#8cc46a", 30, 76], ["#f6cc4c", 80, 70]].forEach(([c, x, y], i) => { g.save(); g.translate(x + 14, y + 10); g.rotate(i * 0.7); g.fillStyle = c; g.fillRect(-16, -8, 32, 16); g.restore(); });
  } else {
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 24 : 56; g.lineTo(64 + Math.cos(a) * r, 68 + Math.sin(a) * r); } g.closePath();
    fs(kind === "pstar" ? "#c9a8f0" : "#f6cc4c", kind === "pstar" ? "#7a58b0" : "#b8862a");
  }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  return (PET_SPR[kind] = new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false }));
}
// 每種寵物有自己的慶祝動作和噴出來的東西
const PET_FX = {
  cat: ["fish", "heart"], calico: ["fish", "heart"], blackcat: ["moon", "pstar"],
  shiba: ["bone", "star"], corgi: ["bone", "heart"], poodle: ["note", "heart"],
  bunny: ["carrot", "heart"], fox: ["leaf", "star"], hamster: ["seed", "heart"],
  chick: ["feather", "note"], panda: ["bamboo", "heart"],
};
const hopN = (k, n, h) => Math.abs(Math.sin(k * Math.PI * n)) * h;
const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
// 回傳 y（跳多高）、spin（多轉幾度）、rx（前後翻）、rz（左右扭）
function petYay(P, k, s) {
  const U = P.userData, kind = U.kind || "cat", lv = celebLv;
  if (!U.burst || U.burstLv !== lv) {
    if (U.burst) P.remove(U.burst);
    U.burst = new THREE.Group(); P.add(U.burst); U.burstLv = lv;
    const fx = PET_FX[kind] || ["heart", "star"], n = [8, 14, 22][lv];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Sprite(petSpriteMat(lv === 2 && i % 4 === 3 ? "confetti" : fx[i % 2]));
      m.userData.k = (fx[i % 2] === "heart" || fx[i % 2] === "star" ? 0.07 : 0.085) * (lv === 2 ? 1.1 : 1);
      m.userData.d = i < 8 ? 0 : i < 14 ? 0.18 : 0.34; // 第二、第三波晚一點噴
      m.userData.a = Math.random() * 0.6; U.burst.add(m);
    }
  }
  U.burst.visible = true;
  const n = U.burst.children.length, H = [1, 1.2, 1.45][lv];
  U.burst.children.forEach((b, i) => {
    const kk = (k - b.userData.d) / 0.66, bk = Math.min(1, Math.max(0, kk));
    b.visible = kk > 0 && kk < 1;
    const a = (i / Math.min(n, 8)) * Math.PI * 2 + b.userData.a + k * 1.5, r = (0.06 + bk * 0.32) * (b.userData.d ? 1.25 : 1);
    b.position.set(Math.cos(a) * r, 0.42 + (Math.sin(bk * Math.PI) * 0.22 + bk * 0.08) * H, Math.sin(a) * r);
    b.scale.setScalar(Math.max(0.001, (1.2 - bk) * b.userData.k));
    b.material.rotation = 0;
  });
  let y = 0, spin = 0, rx = 0, rz = 0;
  if (kind === "cat" || kind === "calico" || kind === "blackcat") {
    // 追著自己的尾巴轉兩圈，最後跳一下
    spin = ease((k - 0.1) / 0.6) * Math.PI * 4; y = hopN(k, 10, 0.025) + (k > 0.78 ? hopN((k - 0.78) / 0.22, 1, 0.2) : 0);
  } else if (kind === "shiba") {
    // 暴衝：快轉三圈、一路小碎跳
    spin = ease((k - 0.05) / 0.75) * Math.PI * 6; y = hopN(k, 18, 0.05);
  } else if (kind === "corgi") {
    // 扭屁股，最後轉一圈
    rz = k < 0.6 ? Math.sin(s * 16) * 0.2 : 0; y = hopN(k, 6, 0.06); spin = ease((k - 0.62) / 0.3) * Math.PI * 2;
  } else if (kind === "poodle") {
    // 站起來慢慢跳舞轉兩圈
    const up = Math.min(1, k / 0.12, (1 - k) / 0.12); rx = -0.5 * up; y = 0.05 * up + hopN(k, 8, 0.03); spin = ease((k - 0.12) / 0.76) * Math.PI * 4;
  } else if (kind === "bunny") {
    // 兔子的 binky：三次高跳，空中扭一下
    const ph = (k * 3) % 1, j = Math.floor(k * 3); y = Math.sin(ph * Math.PI) * 0.28; rz = Math.sin(ph * Math.PI) * (j % 2 ? -0.55 : 0.55); spin = j === 1 ? ph * Math.PI * 2 : 0;
  } else if (kind === "fox") {
    // 撲兩下：先蹲低，再跳起來往前撲
    const ph = (k * 2) % 1; y = ph < 0.25 ? 0 : Math.sin(((ph - 0.25) / 0.75) * Math.PI) * 0.3; rx = ph < 0.25 ? -0.25 * Math.sin((ph / 0.25) * Math.PI) : -0.45 + ((ph - 0.25) / 0.75) * 0.9;
  } else if (kind === "hamster") {
    // 小碎步跳十幾下，最後原地快轉
    y = hopN(k, 16, 0.07); spin = ease((k - 0.7) / 0.2) * Math.PI * 2;
  } else if (kind === "chick") {
    // 拍翅膀連跳
    y = hopN(k, 5, 0.16);
  } else if (kind === "panda") {
    // 往前翻一個跟斗，其他時間左右晃
    const f = ease((k - 0.3) / 0.3); rx = f * Math.PI * 2; y = Math.sin(f * Math.PI) * 0.2; rz = f > 0 && f < 1 ? 0 : Math.sin(s * 5) * 0.15;
  } else { y = hopN(k, 6, 0.15); spin = k > 0.33 && k < 0.6 ? ((k - 0.33) / 0.27) * Math.PI * 2 : 0; }
  return { y, spin, rx, rz };
}

export { makePet, petAct, petFace, petCelebrate, celebK, petYay };
