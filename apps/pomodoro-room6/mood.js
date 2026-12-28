/* 主頁左上角的自己：會眨眼、笑、眨單眼、嚇一跳、揮手、點頭。
   一次把每一格拍成一大張圖，之後只在小畫布上換格子，不佔 3D 資源，手機也不會熱 */
import * as THREE from "./vendor/three.module.min.js";
import { film, filmDesk, deskWork, actor } from "./portrait.js?v=20261228r26";
import { mat } from "./home3d.js?v=20261228r26";
import { armPose } from "./scene3d.js?v=20261228r26";

/* 五官的點，貼著頭的表面（公尺，原點是頭的中心）：arc 笑瞇的眼睛、open 張嘴笑、o 嚇一跳的嘴、smile 微笑 */
const F = {arcL:[[-0.1714,0.0083,0.2571],[-0.1622,0.0215,0.261],[-0.1529,0.0318,0.2643],[-0.1436,0.0392,0.2673],[-0.1344,0.0436,0.27],[-0.1251,0.0451,0.2725],[-0.1158,0.0436,0.275],[-0.1066,0.0392,0.2774],[-0.0973,0.0318,0.2796],[-0.0881,0.0215,0.2815],[-0.0789,0.0083,0.2831]],arcR:[[0.0789,0.0083,0.2831],[0.0881,0.0215,0.2815],[0.0973,0.0318,0.2796],[0.1066,0.0392,0.2774],[0.1158,0.0436,0.275],[0.1251,0.0451,0.2725],[0.1344,0.0436,0.27],[0.1436,0.0392,0.2673],[0.1529,0.0318,0.2643],[0.1622,0.0215,0.261],[0.1714,0.0083,0.2571]],open:[[0.0089,-0.092,0.2863],[-0.0539,-0.0596,0.2881],[-0.0442,-0.0622,0.2886],[-0.0346,-0.0644,0.2889],[-0.0249,-0.0662,0.2891],[-0.0152,-0.0675,0.2892],[-0.0056,-0.0684,0.2892],[0.004,-0.0688,0.2892],[0.0137,-0.0688,0.2891],[0.0233,-0.0684,0.289],[0.033,-0.0675,0.2888],[0.0427,-0.0662,0.2885],[0.0523,-0.0644,0.288],[0.062,-0.0622,0.2873],[0.0717,-0.0596,0.2864],[0.0699,-0.0842,0.2844],[0.0645,-0.1014,0.2819],[0.0559,-0.1152,0.2793],[0.0445,-0.1257,0.2768],[0.0311,-0.1328,0.2749],[0.0164,-0.1364,0.2738],[0.0013,-0.1364,0.2739],[-0.0134,-0.1328,0.2753],[-0.0268,-0.1257,0.2776],[-0.0381,-0.1152,0.2804],[-0.0467,-0.1014,0.2834],[-0.0521,-0.0842,0.286]],tongue:[[0.0089,-0.1188,0.282],[0.0411,-0.1188,0.2811],[0.0387,-0.1126,0.283],[0.0317,-0.1074,0.2846],[0.0212,-0.1038,0.2857],[0.0089,-0.1026,0.2861],[-0.0034,-0.1038,0.2859],[-0.0139,-0.1074,0.285],[-0.0208,-0.1126,0.2836],[-0.0233,-0.1188,0.2818],[-0.0208,-0.125,0.2799],[-0.0139,-0.1303,0.2781],[-0.0034,-0.1338,0.2769],[0.0089,-0.135,0.2764],[0.0212,-0.1338,0.2767],[0.0317,-0.1303,0.2777],[0.0387,-0.125,0.2793]],o:[[0.0089,-0.0874,0.2871],[0.0309,-0.0874,0.2867],[0.0296,-0.0777,0.288],[0.0257,-0.0691,0.2889],[0.0199,-0.0628,0.2894],[0.0127,-0.0594,0.2897],[0.005,-0.0594,0.2897],[-0.0021,-0.0628,0.2896],[-0.008,-0.0691,0.2892],[-0.0118,-0.0777,0.2883],[-0.0131,-0.0874,0.2871],[-0.0118,-0.0971,0.2854],[-0.008,-0.1057,0.2836],[-0.0021,-0.112,0.282],[0.005,-0.1154,0.2811],[0.0127,-0.1154,0.281],[0.0199,-0.112,0.2819],[0.0257,-0.1057,0.2833],[0.0296,-0.0971,0.285]],smile:[[-0.0309,-0.075,0.2876],[-0.0229,-0.0811,0.2872],[-0.015,-0.0858,0.2866],[-0.007,-0.0892,0.2862],[0.0009,-0.0912,0.2859],[0.0089,-0.0919,0.2857],[0.0168,-0.0912,0.2858],[0.0248,-0.0892,0.286],[0.0327,-0.0858,0.2862],[0.0407,-0.0811,0.2865],[0.0487,-0.075,0.2868]]};
const V = (p) => new THREE.Vector3(...p);
function line(p, r, c) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(V)), 20, r, 6), c); }
function fan(p, c) { const g = new THREE.BufferGeometry(), n = p.length - 1, ix = []; for (let i = 0; i < n; i++) ix.push(0, 1 + (i + 1) % n, 1 + i); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p.flat()), 3)); g.setIndex(ix); g.computeVertexNormals(); return new THREE.Mesh(g, c); }
/* 從共用的網格挑出一部分三角形，頂點不用複製 */
function part(m, keep) {
  const s = m.geometry, a = s.index.array, o = []; for (let i = 0; i < a.length; i += 3) if (keep(i, a)) o.push(a[i], a[i + 1], a[i + 2]);
  const g = new THREE.BufferGeometry(); Object.keys(s.attributes).forEach((k) => g.setAttribute(k, s.attributes[k])); g.setIndex(o); g.boundingSphere = s.boundingSphere; const n = new THREE.Mesh(g, m.material); n.castShadow = m.castShadow; n.receiveShadow = m.receiveShadow; n.scale.copy(m.scale); n.position.copy(m.position); n.userData.own = 1; m.parent.add(n); return n;
}
const flat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide }), lip = flat("#7a2a22"), tongue = flat("#ee8478");
function faces(c) {
  const ink = mat("#1a1412");
  const head = c.head.children.find((o) => o.isMesh), [m0, m1] = head.geometry.userData.mouth, plain = part(head, (i) => i < m0 || i >= m1), eye = c.eyes[0], both = eye.children.find((o) => o.isMesh), px = both.geometry.attributes.position, one = part(both, (i, a) => px.getX(a[i]) < 0);
  const add = (...a) => { const g = new THREE.Group(); a.forEach((o) => { o.userData.own = 1; g.add(o); }); c.head.add(g); return g; }, arcL = add(line(F.arcL, 0.0085, ink)), arcR = add(line(F.arcR, 0.0085, ink)), open = add(fan(F.open, lip), fan(F.tongue, tongue)), oh = add(fan(F.o, lip)), smile = add(line(F.smile, 0.0075, mat("#4e2417")));
  // eyes：dot 平常（圓圓實心）、arc 笑瞇、wink 眨單眼，或 big、brown、smile、shine（換一對眼睛）；mouth：平常、open、o、smile；k 是眼睛張多開
  return (eyes, mouth, k) => {
    const line = eyes === "arc" || eyes === "wink"; c.face(line || eyes === "dot" ? "" : eyes); if (line) both.visible = false; one.visible = eyes === "wink"; arcL.visible = eyes === "arc"; arcR.visible = line; eye.scale.set(k > 1 ? 1.12 : 1, 1.25 * k, 1);
    head.visible = !mouth; plain.visible = !!mouth; open.visible = mouth === "open"; oh.visible = mouth === "o"; smile.visible = mouth === "smile";
  };
}
const ARM = 0.29, DOWN = new THREE.Vector3(0, -1, 0), S = Math.sin, ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
/* 手放到哪裡（身體的座標），k 是從垂下到定位走了幾成 */
function hand(c, i, x, y, z, k) {
  const a = c.arms[i], v = new THREE.Vector3(x - (i ? 0.2 : -0.2), y - 0.36, z), d = v.length(), rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, i ? 0.2 : -0.2));
  a.quaternion.copy(rest).slerp(new THREE.Quaternion().setFromUnitVectors(DOWN, v.normalize()), k); a.bend.w = 1 + (Math.max(0.75, Math.min(1.75, d / ARM)) - 1) * k;
}
/* 每個動作：幾格，還有第 i 格的樣子（p 是 0 到 1） */
const UP = (p) => ease(p * 4) * ease((1 - p) * 4);   // 開頭和結尾慢慢進出
const CLIPS = {
  idle: [16, () => {}],
  blink: [16, (c, f, p, i) => { if (i > 5 && i < 9) f("dot", "", Math.abs(i - 7) < 0.6 ? 0.12 : 0.5); }],
  wave: [22, (c, f, p, i) => { const k = UP(p); f(k > 0.4 ? "arc" : "dot", k > 0.4 ? "open" : "", 1); hand(c, 1, 0.40 + S(p * Math.PI * 8) * 0.08 * k, 0.60, 0.50, k); c.head.rotation.z = 0.13 * k; c.torso.rotation.z = 0.05 * k; }],
  look: [22, (c, f, p) => { c.head.rotation.y = S(p * Math.PI * 2) * 0.55 * (0.6 + 0.4 * UP(p)); c.head.rotation.z = S(p * Math.PI * 2) * 0.05; f("dot", "", Math.abs(p - 0.5) < 0.04 ? 0.15 : 1); }],
  wink: [16, (c, f, p) => { const k = UP(p); c.head.rotation.z = 0.2 * k; c.head.rotation.y = -0.12 * k; f(k > 0.6 ? "wink" : "dot", k > 0.3 ? "open" : "", 1); }],
  laugh: [18, (c, f, p) => { const k = UP(p), b = Math.abs(S(p * Math.PI * 5)); f(k > 0.4 ? "arc" : "dot", k > 0.3 ? "open" : "", 1); c.root.position.y = b * 0.035 * k; c.head.rotation.x = -0.10 * k + b * 0.07 * k; c.head.rotation.z = S(p * Math.PI * 5) * 0.05 * k; }],
  wow: [16, (c, f, p) => { const k = UP(p); f(k > 0.35 ? "big" : "dot", k > 0.35 ? "o" : "", 1 + 0.1 * k); c.root.position.y = Math.max(0, S(p * Math.PI * 2.4)) * (p < 0.42 ? 0.05 : 0); c.head.rotation.x = -0.08 * k; }],
  cheer: [22, (c, f, p) => { const k = UP(p), b = Math.abs(S(p * Math.PI * 4)); f(k > 0.4 ? "arc" : "dot", k > 0.4 ? "open" : "", 1); [0, 1].forEach((i) => hand(c, i, (i ? 1 : -1) * 0.46, 0.56 + b * 0.05, 0.50, k)); c.root.position.y = b * 0.05 * k; c.head.rotation.x = 0.12 * k; }]
};
Object.assign(CLIPS, {
  beam: [16, (c, f, p) => { const k = UP(p); f(k > 0.35 ? "smile" : "dot", k > 0.35 ? "open" : "", 1); c.head.rotation.z = 0.16 * S(p * Math.PI * 2) * k; c.root.position.y = Math.abs(S(p * Math.PI * 2)) * 0.02 * k; }],
  stare: [16, (c, f, p) => { const k = UP(p); f(k > 0.35 ? "brown" : "dot", "", 1); c.torso.rotation.x = 0.10 * k; c.head.rotation.x = 0.05 * k; c.head.rotation.y = 0.10 * S(p * Math.PI * 2) * k; }],
  daze: [16, (c, f, p) => { const k = UP(p); f(k > 0.35 ? "shine" : "dot", "", 1); c.head.rotation.z = -0.17 * k; c.head.rotation.x = -0.07 * k; }]
});
const NAMES = Object.keys(CLIPS), COLS = 12, FPS = 15, ACTS = ["wave", "look", "wink", "laugh", "wow", "cheer", "beam", "stare", "daze"], from = {}; let TOTAL = 0; NAMES.forEach((n) => { from[n] = TOTAL; TOTAL += CLIPS[n][0]; });

/* 每一格先回到站好的樣子，b 是呼吸 */
function rest(c, set, b) {
  c.root.position.y = 0; c.torso.rotation.set(0, 0, 0); c.head.rotation.set(0.01 * b, 0, 0); c.torso.position.y = 0.006 * b; [0, 1].forEach((k) => hand(c, k, 0, 0, 0, 0)); c.arms.forEach((a, k) => { a.rotateZ((k ? 1 : -1) * 0.03 * b); });
  set("dot", "", 1);
}
/* 拍一整套。size 是一格的寬（像素） */
async function sheet(look, size) {
  const cv = document.createElement("canvas"); cv.width = COLS * size; cv.height = Math.ceil(TOTAL / COLS) * size; const x = cv.getContext("2d"); let set = null;
  const list = NAMES.flatMap((n) => Array.from({ length: CLIPS[n][0] }, (_, i) => [n, i]));
  await film(look, TOTAL, size, 1.115, 1.06, (c, j) => {
    set = set || faces(c); const [n, i] = list[j], [len, fn] = CLIPS[n], p = i / (len - 1), b = S(i / len * Math.PI * 2);
    rest(c, set, b); fn(c, set, p, i);
  }, (src, j) => x.drawImage(src, (j % COLS) * size, Math.floor(j / COLS) * size));
  cv.cell = size; return cv;
}
const kept = new Map();
/* 在 canvas 上一直演。同一個造型只拍一次，cell 是一格拍多大（預設跟畫布一樣）；看不到的時候停。only：只演這個動作 */
function play(cv, look, only, cell) {
  const key = JSON.stringify(look), size = cv.width; let S0 = null, clip = "idle", t0 = 0, n = 0, last = -1, bag = [], alive = true;
  const p = kept.get(key) || sheet(look, cell || size); if (!kept.has(key)) { kept.clear(); kept.set(key, p); }
  const next = () => { if (only) return only; if (n++ % 3 < 2) return n % 2 ? "idle" : "blink"; if (!bag.length) bag = ACTS.slice().sort(() => Math.random() - 0.5); return bag.pop(); };
  const x = cv.getContext("2d"), still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tick = (now) => {
    if (!alive || (last >= 0 && !cv.isConnected)) return; requestAnimationFrame(tick); if (!S0 || document.hidden || !cv.offsetParent) return; if (!t0) t0 = now;
    let i = Math.floor((now - t0) / 1000 * FPS); if (i >= CLIPS[clip][0]) { clip = next(); t0 = now; i = 0; } const j = from[clip] + (still ? 0 : i); if (j === last) return; last = j;
    x.clearRect(0, 0, size, size); const q = S0.cell; x.drawImage(S0, (j % COLS) * q, Math.floor(j / COLS) * q, q, q, 0, 0, size, size); cv.classList.add("on");
  };
  p.then((s) => { S0 = s; clip = next(); }).catch((e) => console.warn(e)); requestAnimationFrame(tick);
  return { stop: () => { alive = false; }, act: (a) => { clip = a; t0 = 0; }, ready: p };
}
/* 主頁中間的小讀者：坐在書桌前做事，偶爾做個表情或動作。一樣先拍成一大張，之後只換格子。
   每個 [幾格, 第 i 格的樣子]，o 是整張桌子，p 是 0 到 1；底下先擺好做事的樣子再加上去 */
const R12 = 12, LOOP = 20, DESK = {
  think: [24, (o, f, p) => { const k = ease(p * 5) * ease((1 - p) * 5), c = o.c; f(k > 0.4 ? "shine" : "dot", "", 1); armPose.at(c, 1, 0.19, 0.46, 0.40, k); c.head.rotation.z = -0.13 * k; c.head.rotation.x -= 0.20 * k; }],
  beam: [18, (o, f, p) => { const k = UP(p), c = o.c; f(k > 0.35 ? "smile" : "dot", k > 0.35 ? "open" : "", 1); c.head.rotation.x -= 0.14 * k; c.head.rotation.z = S(p * Math.PI * 4) * 0.10 * k; }],
  hello: [22, (o, f, p) => { const k = UP(p), c = o.c; f(k > 0.4 ? "arc" : "dot", k > 0.4 ? "open" : "", 1); armPose.at(c, 1, 0.50 + S(p * Math.PI * 8) * 0.07 * k, 0.62, 0.20, k); c.head.rotation.x -= 0.14 * k; c.head.rotation.z = 0.10 * k; }],
  stretch: [24, (o, f, p) => { const k = UP(p), c = o.c; f(k > 0.35 ? "arc" : "dot", k > 0.35 ? "o" : "", 1); [0, 1].forEach((i) => armPose.at(c, i, (i ? 1 : -1) * 0.52, 0.70, 0.08, k)); c.head.rotation.x -= 0.22 * k; c.torso.rotation.z = S(p * Math.PI * 2) * 0.06 * k; }],
  look: [22, (o, f, p) => { const k = UP(p), c = o.c; f(k > 0.35 ? "brown" : "dot", "", 1); c.head.rotation.x -= 0.14 * k; c.head.rotation.y = S(p * Math.PI * 2) * 0.5 * k; }],
  wow: [18, (o, f, p) => { const k = UP(p), c = o.c; f(k > 0.35 ? "big" : "dot", k > 0.35 ? "o" : "", 1 + 0.08 * k); c.head.rotation.x -= 0.18 * k; c.root.position.y = 0.12 + Math.max(0, S(p * Math.PI * 2.6)) * (p < 0.4 ? 0.035 : 0); [0, 1].forEach((i) => armPose.at(c, i, (i ? 1 : -1) * 0.34, 0.42, 0.36, k * 0.9)); }],
  flip: [16, (o, f, p) => { const k = UP(p), t = ease((p - 0.2) / 0.6); f("dot", "", 1); o.page.visible = p > 0.2 && p < 0.8; o.page.rotation.z = Math.PI * t; armPose.at(o.c, 1, 0.20 - 0.32 * t, 0.36, 0.42, k * 0.8); }]
};
// spec 是抽到的人和桌子，host() 回傳現在要放在哪一格裡（主頁重畫時會換）
function desk(spec, host) {
  const W = 280, H = 240, cv = document.createElement("canvas"), x = cv.getContext("2d"), acts = ["beam", "hello", "stretch", "look", "wow"].sort(() => Math.random() - 0.5).slice(0, 3).concat("think", spec.act === "read" ? "flip" : []), at = {}, list = [];
  cv.width = W; cv.height = H; ["work", "blink"].concat(acts).forEach((n) => { at[n] = list.length; for (let i = 0; i < (n === "work" ? LOOP : n === "blink" ? 3 : DESK[n][0]); i++) list.push([n, i]); });
  const big = document.createElement("canvas"); big.width = 10 * W; big.height = Math.ceil(list.length / 10) * H; const b = big.getContext("2d"); let set = null, ok = false, clip = "work", t0 = 0, n = 0, last = -1, bag = [], alive = true;
  const ready = filmDesk(spec, list.length, W, H, (o, j) => {
    set = set || faces(o.c); const [q, i] = list[j]; o.c.root.position.y = 0.12; deskWork(o, q === "work" ? i / LOOP : q === "blink" ? (i + 8) / LOOP : i / LOOP);
    if (q === "work") set("dot", "", 1); else if (q === "blink") set("dot", "", i === 1 ? 0.12 : 0.5); else DESK[q][1](o, set, i / (DESK[q][0] - 1));
  }, (src, j) => b.drawImage(src, (j % 10) * W, Math.floor(j / 10) * H)).then(() => { ok = true; }).catch(() => {});
  const next = () => { n++; if (n % 3) return n % 3 === 1 ? "blink" : "work"; if (!bag.length) bag = acts.slice().sort(() => Math.random() - 0.5); return bag.pop(); };   // 做兩圈事，再來一個表情
  const tick = (now) => {
    if (!alive) return; requestAnimationFrame(tick); if (!ok || document.hidden) return; const h = host(); if (!h) return; if (cv.parentNode !== h) { h.append(cv); h.classList.add("live"); } if (!cv.offsetParent) return;
    if (!t0) t0 = now; const len = clip === "work" || clip === "blink" ? LOOP : DESK[clip][0]; let i = Math.floor((now - t0) / 1000 * R12); if (i >= len) { clip = next(); t0 = now; i = 0; h.classList.toggle("think", clip === "think"); }
    const j = clip === "work" ? i : clip === "blink" ? (i > 7 && i < 11 ? at.blink + i - 8 : i) : at[clip] + i; if (j === last || calm()) { if (last >= 0) return; } last = j;
    x.clearRect(0, 0, W, H); x.drawImage(big, (j % 10) * W, Math.floor(j / 10) * H, W, H, 0, 0, W, H);
  };
  requestAnimationFrame(tick); return { ready, stop: () => { alive = false; }, act: (a) => { clip = a; t0 = 0; }, big, at, acts };
}
/* 個人頁的公仔：一直在動，左右拖著轉，點一下做個動作，放著幾秒會轉回正面 */
const FRONT = -0.22, TURN = Math.PI * 2, calm = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
function live(cv, look) {
  let A = null, set = null, key = "", yaw = FRONT, spin = 0, held = null, moved = 0, touched = -9e9, clip = "idle", t0 = 0, last = 0, n = 0, bag = [], alive = true;
  const draw = () => bag.pop() || (bag = ACTS.slice().sort(() => Math.random() - 0.5)).pop(), next = () => (calm() ? "idle" : n++ % 3 < 2 ? (n % 2 ? "idle" : "blink") : draw());
  const wear = (l) => { const k = JSON.stringify(l); if (k === key) return; key = k; const o = A; A = actor(l); set = faces(A.c); if (o) o.free(); };
  const down = (e) => { if (e.button) return; held = e.clientX; moved = 0; spin = 0; touched = performance.now(); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* 舊瀏覽器 */ } };
  const move = (e) => { if (held == null) return; const d = e.clientX - held; held = e.clientX; moved += Math.abs(d); const a = d / cv.clientWidth * 3.4; yaw += a; spin = spin * 0.6 + a * 0.4 * 60; touched = performance.now(); if (moved > 8) cv.dispatchEvent(new Event("turned")); };
  const up = (e) => { if (held == null) return; held = null; touched = performance.now(); if (calm() || touched - (move.at || 0) > 90) spin = 0; if (e.type === "pointerup" && moved < 6) { clip = draw(); t0 = 0; spin = 0; } };
  const keys = (e) => { const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (d) { yaw += d * 0.4; touched = performance.now(); e.preventDefault(); } else if (e.key === "Enter" || e.key === " ") { clip = draw(); t0 = 0; e.preventDefault(); } };
  const mv = (e) => { move(e); move.at = performance.now(); }, on = [["pointerdown", down], ["pointermove", mv], ["pointerup", up], ["pointercancel", up], ["keydown", keys]]; on.forEach(([k, f]) => cv.addEventListener(k, f));
  const tick = (now) => {
    if (!alive) return; requestAnimationFrame(tick); if (document.hidden || !cv.isConnected || !cv.offsetParent) { last = 0; return; }
    const busy = held != null || Math.abs(spin) > 0.05 || now - touched < 400; if (last && !busy && now - last < 30) return;   // 沒在轉的時候一秒 30 格就夠，手機比較不熱
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0.016); last = now;
    if (held == null) { yaw += spin * dt; spin *= Math.exp(-dt * 3.2); if (now - touched > 3500) { const to = FRONT + Math.round((yaw - FRONT) / TURN) * TURN; yaw += (to - yaw) * Math.min(1, dt * 3); } }
    if (!t0) t0 = now; const len = CLIPS[clip][0], p = (now - t0) / 1000 * FPS / (len - 1); if (p >= 1) { clip = next(); t0 = now; }
    const q = Math.min(1, p), c = A.c; rest(c, set, S(now / 1000 * 2.4)); if (p < 1) CLIPS[clip][1](c, set, q, q * (len - 1)); c.root.rotation.y = yaw;
    if (A.draw(cv, 0.79, 2)) cv.classList.add("on");
  };
  wear(look); requestAnimationFrame(tick);
  return { wear, stop() { alive = false; on.forEach(([k, f]) => cv.removeEventListener(k, f)); if (A) A.free(); }, act(a) { clip = a; t0 = 0; }, yaw: () => yaw };
}
window.KaidaMood = { live, play, desk, sheet, ACTS, from, CLIPS };
export { play, live, desk, sheet, ACTS };
