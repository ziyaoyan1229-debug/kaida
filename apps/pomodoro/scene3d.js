/* 番茄讀書會：3D 原木風讀書房（three.js）
   window.KaidaScene3D.mount(el) → 是否成功；.update(members)；members: [{ id, name, look, act, me, bubble, up }] */
import * as THREE from "./vendor/three.module.min.js";

import V7 from "./vinyl.js?v=20261228f";
import { SIGNS } from "./signs.js?v=20261228f";
import OUTSIDE from "./outside.js?v=20261228f";
for (let i = 1; ; i++) {
  try { await V7.load((k) => window.dispatchEvent(new CustomEvent("kaida3d-progress", { detail: k }))); break; } catch (e) {
    if (i > 3) { window.dispatchEvent(new Event("kaida3d-fail")); throw e; }
    await new Promise((ok) => setTimeout(ok, i * 1200));   // 網路不穩：等一下再試
  }
}

const ACTS3 = ["read", "novel", "homework", "research", "report", "code", "pc", "draw", "vocab", "journal", "calligraphy", "lesson", "music", "piano", "sing", "craft"];
const WRITE_ACTS = ["homework", "draw", "report", "vocab", "journal", "calligraphy", "craft"];

/* ===== 小工具 ===== */
const mats = {};
function mat(color, opt) {
  const key = color + JSON.stringify(opt || {});
  if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0 }, opt || {}));
  return mats[key];
}
function box(w, h, d, m, x, y, z, parent) {
  const o = new THREE.Mesh(V7.softBox(w, h, d), typeof m === "string" ? mat(m) : m);
  o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; o.receiveShadow = true;
  if (parent) parent.add(o);
  return o;
}
function cyl(rt, rb, h, m, x, y, z, parent, seg) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 20), typeof m === "string" ? mat(m) : m);
  o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; o.receiveShadow = true;
  if (parent) parent.add(o);
  return o;
}
function sph(r, m, x, y, z, parent, ws, hs) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, ws || 20, hs || 14), typeof m === "string" ? mat(m) : m);
  o.position.set(x || 0, y || 0, z || 0); o.castShadow = true;
  if (parent) parent.add(o);
  return o;
}
function cap(r, len, m, parent) {
  const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), typeof m === "string" ? mat(m) : m);
  o.castShadow = true; if (parent) parent.add(o);
  return o;
}

function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.4, "rgba(255,255,255,.45)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/* ===== 房間配置 ===== */
// 六個座位散在房間各處：x, z 是人坐的位置，ry 是面向（0 = 面向鏡頭那一側）
const BASE_SEATS = [
  { x: 0.9, z: 0.6, ry: -0.35, booth: "plants" },  // 房間中間（綠植隔開）
  { x: 3.6, z: 3.7, ry: -0.6, booth: "board" },     // 前面右邊（有隔板）
  { x: 5.0, z: 0.1, ry: 1.3, booth: "board" },      // 右邊靠牆角（有隔板）
  { x: -1.55, z: -1.55, ry: 0.45 },              // 書櫃旁
  { x: -0.4, z: 4.3, ry: 0.25, booth: "plants" },    // 前面左邊（有隔板）
  { x: 0.2, z: -2.72, ry: Math.PI }              // 窗邊書桌（面向窗外）
];
const DESK_D = 0.58;
const SEATS = [], SPOTS = [], OBST = [];
// m = 屬於哪一組家具（主題把那組藏起來時，這個點也一起拿掉）
const BASE_SPOTS = [
  { x: -3.85, z: -1.6, ry: -Math.PI / 2, pose: "warm", m: "fire" },              // 火爐前
  { x: -2.95, z: 1.45, ry: -Math.PI / 2, pose: "sofa", seat: 0.5, m: "sofa" },   // 沙發看電視
  { x: -2.95, z: 2.35, ry: -Math.PI / 2, pose: "sofa", seat: 0.5, m: "sofa" },
  { x: 2.52, z: -2.86, ry: Math.PI, pose: "mug", m: "bar" },                    // 飲料吧
  { x: 4.3, z: -3.05, ry: Math.PI, pose: "snack", m: "snack" },                   // 零食櫃
  { x: -2.95, z: -3.05, ry: Math.PI, pose: "book", m: "books" },                  // 書櫃
  { x: -3.45, z: -2.45, ry: -2.3, pose: "pet", m: "cat" },                      // 摸貓窩裡的貓
  { x: 5.92, z: 2.48, ry: -1.0, pose: "sofa", seat: 0.45, m: "bean" },             // 懶骨頭
  { x: -3.17, z: -0.95, ry: -2.09, pose: "sofa", seat: 0.5, m: "arm" },         // 單人沙發烤火
  { x: -3.2, z: 4.0, ry: Math.PI, pose: "sofa", seat: 0.5, m: "love" },       // 雙人沙發
  { x: -2.5, z: 4.0, ry: Math.PI, pose: "sofa", seat: 0.5, m: "love" },
  { x: -4.05, z: 0.45, ry: -Math.PI / 2, pose: "music", m: "tv" },             // 換唱片
  { x: -1.1, z: -3.05, ry: Math.PI, pose: "stand" },                  // 看窗外
  { x: 1.9, z: -0.9, ry: -0.4, pose: "stretch" },
  { x: 5.6, z: 5.2, ry: -0.3, pose: "stand" },
  { x: 2.4, z: 1.9, ry: 0.6, pose: "stretch" },
  { x: 6.3, z: -2.6, ry: -0.8, pose: "stand" },
  { x: -1.75, z: 0.75, ry: 0.4, pose: "stretch" }
];
// 走路用格子（0.25 一格）
const GRID = { x0: -5, z0: -4, cell: 0.25, cols: 50, rows: 44 };
const BASE_OBST = [
  [-5, -2.7, -4.15, -0.5, "fire"],     // 火爐 x1,z1,x2,z2
  [-5, 0.7, -4.45, 3.1, "tv"],       // 電視櫃與音響
  [-4.05, 1.45, -3.45, 2.35, "sofa"],  // 茶几
  [-3.25, 0.8, -2.25, 3.0, "sofa"],    // 沙發
  [-3.75, -4, -2.2, -3.5, "books"],     // 書櫃
  [1.7, -4, 3.45, -3.35, "bar"],      // 飲料吧
  [1.95, -3.25, 2.25, -2.95, "bar"], [2.85, -3.25, 3.15, -2.95, "bar"], // 吧台椅
  [3.65, -4, 4.95, -3.45, "snack"],     // 零食櫃
  [-4.1, -3.05, -3.6, -2.55, "cat"],  // 貓窩
  [6.75, 5.45, 7.4, 6.2],       // 盆栽
  [-5, -4, -4.3, -3.3],        // 角落盆栽
  [-4.95, 3.35, -4.15, 4.15],  // 龜背芋
  [4.35, -2.65, 4.85, -2.15],  // 小盆栽
  [6.6, -3.95, 7.4, -3.1],     // 右後盆栽
  [1.95, 5.65, 2.45, 6.15],    // 前面盆栽
  [4.85, 2.95, 6.35, 4.25, "cafeT"],    // 小圓咖啡桌
  [6.3, -2.35, 6.9, -1.65, "board"],    // 黑板
  [-2.75, 0.4, -2.45, 0.7, "lamp"],    // 落地燈
  [5.85, 2.15, 6.3, 2.65, "bean"],     // 懶骨頭
  [-3.4, -1.3, -2.6, -0.4, "arm"],    // 單人沙發
  [-3.75, 3.74, -1.95, 4.68, "love"]     // 雙人沙發
];
// 依主題重算這間房的座位、休息點和障礙物（家裡用原本的配置）
// 經典版：每個主題房間都用同一套家具擺法（舊版），只換顏色和窗外
let CLASSIC = false;
// 休息時間：寵物會跟著主人玩、做動作、冒表情；專注時安靜趴在旁邊
let petPlay = false;
const PET_ACTS = ["hop", "circle", "spin", "wag", "beg", "hop", "circle"];
const PET_ICON = { yay: ["★", "#e8a820"], hop: ["♪", "#6a8ad8"], circle: ["♥", "#e5607a"], spin: ["!", "#e0a020"], wag: ["♥", "#e5607a"], beg: ["…", "#8a7a6a"], sleep: ["z", "#7a8aa8"], sad: ["💧", "#5a9ad8"] };
const _iconTex = {};
function petIconTex(k) {
  if (_iconTex[k]) return _iconTex[k];
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  g.fillStyle = "rgba(255,253,248,.95)"; g.strokeStyle = "rgba(60,40,20,.25)"; g.lineWidth = 3;
  g.beginPath(); g.arc(32, 28, 22, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(26, 46); g.lineTo(32, 58); g.lineTo(38, 46); g.fill();
  g.fillStyle = PET_ICON[k][1]; g.font = "bold 30px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(k === "sleep" ? "zz" : k === "sad" ? "" : PET_ICON[k][0], 32, 29);
  if (k === "sad") { g.beginPath(); g.moveTo(32, 14); g.quadraticCurveTo(44, 32, 32, 40); g.quadraticCurveTo(20, 32, 32, 14); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; _iconTex[k] = t; return t;
}
function applyLayout() {
  const L = CLASSIC ? {} : LAYOUTS[THEME] || {}, hide = L.hide || [], mv = L.move || {};
  const off = (m) => mv[m] || [0, 0];
  SEATS.length = 0; OBST.length = 0; SPOTS.length = 0;
  (L.seats || BASE_SEATS).forEach((s0) => { const s = Object.assign({}, s0); s.dx = s.x + Math.sin(s.ry) * DESK_D; s.dz = s.z + Math.cos(s.ry) * DESK_D; SEATS.push(s); });
  BASE_OBST.forEach((o) => { if (hide.indexOf(o[4]) >= 0) return; const d = off(o[4]); OBST.push([o[0] + d[0], o[1] + d[1], o[2] + d[0], o[3] + d[1]]); });
  const RI = CLASSIC ? {} : RICH[THEME] || {};
  (L.obst || []).concat(RI.obst || []).forEach((o) => OBST.push(o));
  SEATS.forEach((s) => {
    const c = Math.abs(Math.cos(s.ry)), sn = Math.abs(Math.sin(s.ry));
    const hx = c * 0.56 + sn * 0.32, hz = sn * 0.56 + c * 0.32;
    OBST.push([s.dx - hx, s.dz - hz, s.dx + hx, s.dz + hz]);
    OBST.push([s.x - 0.26, s.z - 0.26, s.x + 0.26, s.z + 0.26]);
    const booth = L.allBooth || T().allBooth ? "board" : s.booth;
    if (booth === "plants") { const px = s.dx + Math.sin(s.ry) * 0.55, pz = s.dz + Math.cos(s.ry) * 0.55, ex = c * 0.66 + sn * 0.15, ez = sn * 0.66 + c * 0.15; OBST.push([px - ex, pz - ez, px + ex, pz + ez]); }
  });
  // 沒有綁家具的站立點，被桌子或新家具壓到就不要
  const inObst = (x, z) => OBST.some((o) => x > o[0] - 0.12 && x < o[2] + 0.12 && z > o[1] - 0.12 && z < o[3] + 0.12);
  BASE_SPOTS.forEach((s) => {
    if (s.m && hide.indexOf(s.m) >= 0) return;
    if (!s.m && !CLASSIC && LAYOUTS[THEME] && inObst(s.x, s.z)) return;
    const d = off(s.m), o = Object.assign({}, s, { x: s.x + d[0], z: s.z + d[1] }); if (L.poses && L.poses[s.m]) o.pose = L.poses[s.m]; SPOTS.push(o);
  });
  (L.spots || []).concat(RI.spots || []).forEach((s) => { if (s.in || !inObst(s.x, s.z)) SPOTS.push(s); });
  buildGrid();
}

let blocked = null;
const COFFEE_SPOT = { x: 2.2, z: -2.75 }, BREW_MS = 5500;
function buildGrid() {
  blocked = new Uint8Array(GRID.cols * GRID.rows);
  for (let r = 0; r < GRID.rows; r++) for (let c = 0; c < GRID.cols; c++) {
    const x = GRID.x0 + (c + 0.5) * GRID.cell, z = GRID.z0 + (r + 0.5) * GRID.cell;
    let b = x < -4.75 || x > 7.3 || z < -3.75 || z > 6.4;
    for (const o of OBST) if (x > o[0] - 0.18 && x < o[2] + 0.18 && z > o[1] - 0.18 && z < o[3] + 0.18) { b = true; break; }
    blocked[r * GRID.cols + c] = b ? 1 : 0;
  }
  // 家具真正的形狀也算進去，走路才不會穿過去；座位和做動作的位置留著
  const keep = SEATS.concat(SPOTS);
  V7.solid().forEach((i) => { const p = centerOf(i % GRID.cols, Math.floor(i / GRID.cols)); if (!keep.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 0.34)) blocked[i] = 1; });
}
function cellOf(x, z) { return [Math.max(0, Math.min(GRID.cols - 1, Math.floor((x - GRID.x0) / GRID.cell))), Math.max(0, Math.min(GRID.rows - 1, Math.floor((z - GRID.z0) / GRID.cell)))]; }
function centerOf(c, r) { return { x: GRID.x0 + (c + 0.5) * GRID.cell, z: GRID.z0 + (r + 0.5) * GRID.cell }; }
function free(c, r) { return c >= 0 && r >= 0 && c < GRID.cols && r < GRID.rows && !blocked[r * GRID.cols + c]; }
function nearestFree(c, r) {
  if (free(c, r)) return [c, r];
  for (let d = 1; d < 8; d++) for (let dc = -d; dc <= d; dc++) for (let dr = -d; dr <= d; dr++) if (free(c + dc, r + dr)) return [c + dc, r + dr];
  return [c, r];
}
function lineFree(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
  for (let i = 1; i < n; i++) { const [c, r] = cellOf(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n); if (!free(c, r)) return false; }
  return true;
}
function findPath(from, to) {
  const [sc, sr] = nearestFree(...cellOf(from.x, from.z)), [ec, er] = nearestFree(...cellOf(to.x, to.z));
  const N = GRID.cols * GRID.rows, g = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const open = [sr * GRID.cols + sc]; g[open[0]] = 0;
  const goal = er * GRID.cols + ec;
  const h = (i) => Math.hypot((i % GRID.cols) - ec, Math.floor(i / GRID.cols) - er);
  let guard = 0;
  while (open.length && guard++ < 4000) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (g[open[i]] + h(open[i]) < g[open[bi]] + h(open[bi])) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur === goal) break;
    closed[cur] = 1;
    const cc = cur % GRID.cols, cr = Math.floor(cur / GRID.cols);
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
      if (!dc && !dr) continue;
      const nc = cc + dc, nr = cr + dr; if (!free(nc, nr)) continue;
      if (dc && dr && (!free(cc + dc, cr) || !free(cc, cr + dr))) continue;
      const ni = nr * GRID.cols + nc; if (closed[ni]) continue;
      const ng = g[cur] + (dc && dr ? 1.414 : 1);
      if (ng < g[ni]) { g[ni] = ng; prev[ni] = cur; if (open.indexOf(ni) < 0) open.push(ni); }
    }
  }
  const pts = [];
  let cur = goal;
  if (prev[cur] < 0 && cur !== sr * GRID.cols + sc) return [{ x: to.x, z: to.z }];
  while (cur >= 0) { pts.unshift(centerOf(cur % GRID.cols, Math.floor(cur / GRID.cols))); cur = prev[cur]; }
  pts.push({ x: to.x, z: to.z });
  const out = [{ x: from.x, z: from.z }];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !lineFree(out[out.length - 1], pts[j])) j--;
    out.push(pts[j]); i = j;
  }
  out.shift();
  return out;
}

/* ===== 角色 ===== */
function has(v, id) { return (" " + (v || "") + " ").indexOf(" " + id + " ") >= 0; }
function makeChar(look, light) {
  look = look || {};
  const { root, hips, torso, head, legs, arms, eyes, u } = V7.makeChar(look, light);
  // 寵物夥伴
  const cat = look.pet ? makePet(look.pet, look.ps, look.pm) : null;
  // 手上的小東西：書（翻頁）、杯子、餅乾，依動作顯示
  const book = new THREE.Group(); book.position.set(0, 0.3, 0.26); book.rotation.x = -0.42; torso.add(book);
  box(0.36, 0.012, 0.24, "#7a5c8a", 0, -0.008, 0, book);
  [-1, 1].forEach((sd) => box(0.165, 0.02, 0.22, "#fffaf0", sd * 0.087, 0.006, 0, book));
  const page = new THREE.Group(); page.position.set(0, 0.018, 0); book.add(page);
  box(0.16, 0.004, 0.21, "#fff8e8", 0.08, 0, 0, page);
  book.visible = false; book.userData.page = page;
  const cup = new THREE.Group(); cup.position.set(0, -0.3, 0.06); arms[1].add(cup);
  cyl(0.055, 0.045, 0.11, "#f8f4ec", 0, 0, 0, cup, 12); cyl(0.05, 0.05, 0.005, "#7a4a2a", 0, 0.052, 0, cup, 12);
  const hdl = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 10), mat("#f8f4ec")); hdl.position.set(0.06, 0, 0); cup.add(hdl);
  cup.visible = false;
  const cookie = new THREE.Group(); cookie.position.set(0, -0.31, 0.06); arms[1].add(cookie);
  const ck = cyl(0.06, 0.06, 0.02, "#c98f52", 0, 0, 0, cookie, 14); ck.rotation.x = Math.PI / 2;
  [[-0.02, 0.01], [0.02, -0.015], [0.015, 0.025]].forEach(([x, y]) => sph(0.009, "#5a3a22", x, y, 0.012, cookie, 6, 4));
  cookie.visible = false;
  [book, cup, cookie].forEach((g) => g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }));
  const wide = { straw: 0.66, bucket: 0.55, beanie: 0.49 }[look.hat] || (has(look.ears, "phones") || has(look.ears, "muffs") ? 0.54 : look.style === "twins" ? 0.56 : 0.47);
  return { root, hips, torso, head, legs, arms, eyes, cat, book, cup, cookie, u, wide, brim: look.hat === "straw" || look.hat === "bucket" };
}

/* ===== 寵物 ===== */
// 造型照 2D（scene.js 的 pet()）做：坐姿、大頭，有眼睛高光、鼻子、嘴巴、腮紅和各自的花紋配件。
// 一隻寵物 g 底下分兩組：body（身體、腳、尾巴）和 head（頭和五官），成長階段只要縮放這兩組。
const PET_SCALE = [0.6, 0.8, 1];
const PET_LOOK = {
  cat: { c: "#f0a052", s: "#d07a32", w: "#fff1de", iris: "#7a8a3a", inner: "#f6b9a6", nose: "#e88a8a" },
  blackcat: { c: "#4a4552", s: "#2e2b34", w: "#666070", iris: "#e8bc3a", inner: "#c98a9a", nose: "#c97a8a" },
  calico: { c: "#fffaf2", s: "#e6dccc", w: "#fffaf2", iris: "#6a8a3a", inner: "#f6b9b4", nose: "#f08a9a" },
  shiba: { c: "#e09a52", s: "#bc7234", w: "#fff6e8", iris: "#4a2a1a", inner: "#f2c9a0", nose: "#2f2622" },
  corgi: { c: "#ec9a4e", s: "#c8763a", w: "#fffaf2", iris: "#4a2a1a", inner: "#f6c4ac", nose: "#2f2622" },
  poodle: { c: "#c98a5a", s: "#a8703f", w: "#dba47a", iris: "#3a2a1a", inner: "#a8703f", nose: "#2f2622" },
  bunny: { c: "#fffdf8", s: "#e9e0d2", w: "#fffdf8", iris: "#8a3a4a", inner: "#f6b6c0", nose: "#f08a9a" },
  fox: { c: "#ee7c3a", s: "#c45a20", w: "#fffdf8", iris: "#c87a2a", inner: "#3a2a24", nose: "#2f2622" },
  hamster: { c: "#e8c08a", s: "#c89a62", w: "#fff4e4", iris: "#3a2a20", inner: "#f2b8b8", nose: "#d98e9a" },
  chick: { c: "#f6d04a", s: "#e3b236", w: "#fff4c8", iris: "#3a2a20", inner: "#f08a3a", nose: "#f08a3a" },
  panda: { c: "#fffdf8", s: "#ebe5da", w: "#fffdf8", iris: "#2a2620", inner: "#2a2620", nose: "#2a2620" },
};
const PET_INK = "#2f2622", PET_BLUSH = "#f5a3ab", PET_BLACK = "#2e2a2c";
// 壓扁的球：大部分零件都是它
function ell(r, m, x, y, z, sx, sy, sz, p, seg) { const o = sph(r, m, x, y, z, p, seg || 20, seg ? Math.max(6, seg - 4) : 16); o.scale.set(sx, sy, sz); return o; }
// 花紋、肚子這些貼在身上的色塊不描邊，不然會一圈一圈的黑線
function patch(r, m, x, y, z, sx, sy, sz, p) { const o = ell(r, m, x, y, z, sx, sy, sz, p, 28); o.userData.noOL = 1; return o; }
function petCone(r, h, m, x, y, z, rz, p, seg) { const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg || 12), typeof m === "string" ? mat(m) : m); o.position.set(x, y, z); o.rotation.z = rz || 0; o.castShadow = true; p.add(o); return o; }
// 沿著幾個點長出來的圓管（尾巴）
function petTube(pts, r, m, p, end) {
  const cv = new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(v[0], v[1], v[2])));
  const o = new THREE.Mesh(new THREE.TubeGeometry(cv, 18, r, 8), mat(m)); o.castShadow = true; p.add(o);
  const a = pts[0], b = pts[pts.length - 1];
  sph(r, m, a[0], a[1], a[2], p, 8, 6);
  if (end !== false) sph(r * 1.05, end || m, b[0], b[1], b[2], p, 10, 8);
  return o;
}
// 眼睛：有顏色的眼珠＋黑瞳孔＋兩點白色高光
function petEye(head, x, y, z, L, big) {
  const e = new THREE.Group(); e.position.set(x, y, z); e.userData.eye = 1; e.userData.noOLTree = 1; head.add(e);
  const k = big || 1;
  ell(0.021 * k, L.iris, 0, 0, 0, 0.85, 1.1, 0.45, e, 12);
  ell(0.013 * k, PET_INK, 0, -0.002, 0.006, 0.9, 1.05, 0.45, e, 10);
  sph(0.0065 * k, "#ffffff", -0.006 * k, 0.008 * k, 0.011, e, 8, 6);
  sph(0.003 * k, "#ffffff", 0.006 * k, -0.007 * k, 0.011, e, 6, 4);
  return e;
}
// 小小的 ω 嘴
function petMouth(head, y, z, w) {
  [-1, 1].forEach((sd) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.011 * (w || 1), 0.0032, 4, 10, Math.PI), mat(PET_INK)); m.rotation.z = Math.PI; m.position.set(sd * 0.011 * (w || 1), y, z); m.userData.mouth = 1; head.add(m); });
}
function petEars(head, kind, L) {
  const ears = [];
  if (kind === "bunny") {
    [-1, 1].forEach((sd) => {
      const e = new THREE.Group(); e.position.set(sd * 0.04, 0.085, -0.01); e.rotation.z = -sd * 0.18; e.rotation.x = -0.12; head.add(e);
      const o = cap(0.027, 0.13, L.c, e); o.position.y = 0.09; o.scale.z = 0.7;
      const i = cap(0.014, 0.1, L.inner, e); i.position.set(0, 0.09, 0.014); i.scale.z = 0.4; i.userData.noOL = 1;
      e.userData.ear = 1; ears.push(e);
    });
  } else if (kind === "hamster" || kind === "panda") {
    [-1, 1].forEach((sd) => {
      const e = new THREE.Group(); e.position.set(sd * 0.078, 0.08, -0.01); head.add(e);
      ell(0.034, kind === "panda" ? PET_BLACK : L.c, 0, 0, 0, 1, 1, 0.55, e, 28);
      if (kind === "hamster") patch(0.021, L.inner, 0, 0, 0.01, 1, 1, 0.5, e);
      e.userData.ear = 1; ears.push(e);
    });
  } else if (kind !== "chick" && kind !== "poodle") {
    const big = kind === "corgi" ? 1.35 : kind === "fox" ? 1.3 : kind === "shiba" ? 1.05 : 1;
    [-1, 1].forEach((sd) => {
      const e = new THREE.Group(); e.position.set(sd * 0.066, 0.078, -0.012); e.rotation.z = -sd * (kind === "corgi" ? 0.32 : 0.4); head.add(e);
      const h = 0.085 * big;
      const o = petCone(0.042 * big, h, L.c, 0, h / 2, 0, 0, e); o.scale.z = 0.6;
      const i = petCone(0.026 * big, h * 0.66, L.inner, 0, h * 0.4, 0.013, 0, e); i.scale.z = 0.35; i.userData.noOL = 1;
      if (kind === "fox") { const t = petCone(0.042 * big * 0.36, h * 0.36, PET_BLACK, 0, h * 0.82, 0, 0, e); t.scale.z = 0.62; }
      if (kind === "calico") o.material = mat(sd < 0 ? "#ee9a4a" : "#3a3036");
      e.userData.ear = 1; ears.push(e);
    });
  }
  return ears;
}
function makePet(kind, ps, pm) {
  if (!PET_LOOK[kind]) kind = "cat";
  const L = PET_LOOK[kind], g = new THREE.Group();
  const body = new THREE.Group(), head = new THREE.Group(); g.add(body); g.add(head);
  const eyes = [], poms = [];
  const R = 0.112;
  let tail = new THREE.Group(); body.add(tail);
  if (kind === "chick") {
    // 小雞：一顆圓滾滾的身體就是頭，翅膀、腳、頭頂三根呆毛
    ell(0.135, L.c, 0, 0.135, 0, 1, 0.97, 0.98, body, 36);
    patch(0.08, L.w, 0, 0.1, 0.07, 1, 1, 0.7, body);
    [-1, 1].forEach((sd) => {
      const w = ell(0.06, L.s, sd * 0.125, 0.12, -0.01, 0.38, 0.8, 1, body); w.rotation.z = sd * 0.35; w.userData.wing = 1; w.userData.noOL = 1;
      const f = new THREE.Group(); f.position.set(sd * 0.05, 0.008, 0.06); body.add(f);
      [-0.4, 0, 0.4].forEach((a) => { const t = cap(0.007, 0.03, "#f08a3a", f); t.rotation.x = Math.PI / 2; t.rotation.y = a; t.position.set(Math.sin(a) * 0.016, 0, Math.cos(a) * 0.016); });
    });
    tail.position.set(0, 0.13, -0.12);
    [-0.35, 0, 0.35].forEach((a) => { const t = petCone(0.02, 0.06, L.s, Math.sin(a) * 0.025, 0.02, -0.01, a, tail, 8); t.rotation.x = -0.9; });
    head.position.set(0, 0.15, 0);
    petEye(head, -0.045, 0.012, 0.115, L).rotation.y = -0.3; petEye(head, 0.045, 0.012, 0.115, L).rotation.y = 0.3;
    eyes.push(...head.children.filter((o) => o.userData.eye));
    const bk = petCone(0.022, 0.04, "#f08a3a", 0, -0.012, 0.142, 0, head, 10); bk.rotation.x = Math.PI / 2; bk.scale.set(1.3, 1, 0.8);
    const bk2 = petCone(0.016, 0.026, "#d8702a", 0, -0.025, 0.136, 0, head, 10); bk2.rotation.x = Math.PI / 2 + 0.3; bk2.scale.set(1.2, 1, 0.7);
    [-1, 1].forEach((sd) => patch(0.019, PET_BLUSH, sd * 0.075, -0.022, 0.1, 1, 0.55, 0.4, head));
    const tuft = new THREE.Group(); tuft.position.set(0, 0.12, 0.02); head.add(tuft); g.userData.tuft = tuft;
    [-0.5, 0, 0.5].forEach((a) => petCone(0.012, 0.05, L.c, Math.sin(a) * 0.015, 0.022, 0, a, tuft, 8));
  } else {
    // 身體：坐著的蛋形，前面一塊淺色胸口，兩隻前腳、兩邊後腿
    const fat = kind === "hamster" ? 1.15 : kind === "panda" ? 1.12 : 1;
    ell(0.115, L.c, 0, 0.115, -0.015, 1.02 * fat, 1.05, 0.95 * fat, body, 36);
    if (kind !== "calico" && kind !== "bunny" && kind !== "panda") patch(0.075, L.w, 0, kind === "hamster" ? 0.1 : 0.12, 0.055, 1.05 * fat, 1.25, 0.62, body);
    const pawC = kind === "fox" ? PET_BLACK : kind === "panda" ? PET_BLACK : L.c;
    [-1, 1].forEach((sd) => {
      ell(0.058, kind === "panda" ? PET_BLACK : L.c, sd * 0.083 * fat, 0.052, -0.03, 0.7, 0.85, 1.1, body, 28);
      ell(0.034, kind === "panda" ? PET_BLACK : L.c, sd * 0.088 * fat, 0.016, 0.045, 1, 0.6, 1.45, body, 28);
      if (kind === "panda") { const a = ell(0.044, PET_BLACK, sd * 0.066, 0.1, 0.07, 0.85, 1.5, 0.8, body, 32); a.rotation.z = sd * 0.42; a.rotation.x = 0.3; }
      const p = ell(0.034, pawC, sd * 0.045, 0.024, 0.085, 1, 0.75, 1.3, body, 28);
      if (kind === "poodle") { p.userData.pom = 1; poms.push(p); p.scale.multiplyScalar(1.2); p.material = mat(L.s); }
      // 腳趾線
      if (kind !== "panda" && kind !== "fox") [-1, 1].forEach((t) => { const l = cap(0.0025, 0.014, L.s, body); l.rotation.x = Math.PI / 2; l.position.set(sd * 0.045 + t * 0.011, 0.03, 0.123); });
    });
    if (kind === "panda") {
      // 肩膀的黑帶：一圈貼著身體表面的球殼，邊緣乾淨
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.115 * 1.012, 48, 24, 0, Math.PI * 2, Math.PI * 0.16, Math.PI * 0.24), mat(PET_BLACK));
      b.position.set(0, 0.115, -0.015); b.scale.set(1.02 * fat, 1.05, 0.95 * fat); b.userData.noOL = 1; b.castShadow = true; body.add(b);
    }
    // 頭
    head.position.set(0, kind === "hamster" ? 0.255 : 0.285, 0.03);
    ell(R, L.c, 0, 0, 0, kind === "hamster" ? 1.15 : 1.12, 0.95, 1, head, 36);
    const fy = 0.008, fz = 0.098;
    // 臉頰毛（貓）、口鼻（狗、狐狸）
    if (kind === "cat" || kind === "blackcat" || kind === "calico") {
      [-1, 1].forEach((sd) => ell(0.025, L.w, sd * 0.017, -0.043, 0.094, 1, 0.85, 0.75, head));
    } else if (kind === "fox") {
      [-1, 1].forEach((sd) => patch(0.056, L.w, sd * 0.045, -0.038, 0.06, 1, 0.78, 0.8, head));
      ell(0.034, L.w, 0, -0.045, 0.1, 1.2, 0.75, 0.9, head);
    } else if (kind === "shiba" || kind === "corgi") {
      ell(0.045, L.w, 0, -0.042, 0.085, 1.3, 0.8, 0.8, head);
      if (kind === "shiba") [-1, 1].forEach((sd) => patch(0.05, L.w, sd * 0.05, -0.04, 0.055, 1, 0.75, 0.8, head));
      if (kind === "corgi") patch(0.014, L.w, 0, 0.04, 0.104, 0.8, 2.3, 0.5, head);
    } else if (kind === "hamster") {
      [-1, 1].forEach((sd) => patch(0.04, L.w, sd * 0.07, -0.035, 0.045, 1, 0.85, 0.85, head));
    } else if (kind === "poodle") {
      ell(0.04, L.w, 0, -0.045, 0.088, 1.15, 0.8, 0.85, head);
    } else if (kind === "bunny") {
      [-1, 1].forEach((sd) => ell(0.024, L.w, sd * 0.016, -0.04, 0.096, 1, 0.85, 0.75, head));
    }
    if (kind === "panda") [-1, 1].forEach((sd) => { const pt = patch(0.031, PET_BLACK, sd * 0.046, fy - 0.006, 0.092, 0.82, 1.22, 0.42, head); pt.rotation.z = sd * 0.62; pt.rotation.y = sd * 0.32; });
    // 眼睛、鼻子、嘴、腮紅
    [-1, 1].forEach((sd) => { const e = petEye(head, sd * 0.045, fy, fz + (kind === "panda" ? 0.012 : 0), L, kind === "panda" ? 0.75 : 1); e.rotation.y = sd * 0.32; eyes.push(e); });
    const dog = kind === "shiba" || kind === "corgi" || kind === "fox" || kind === "poodle";
    const nz = dog ? 0.122 : 0.11, ny = dog ? -0.028 : -0.024;
    ell(dog ? 0.014 : 0.01, L.nose, 0, ny, nz, 1.35, 0.85, 0.8, head);
    sph(0.003, "#ffffff", -0.004, ny + 0.004, nz + 0.008, head, 6, 4);
    petMouth(head, ny - 0.016, nz - 0.006, dog ? 1.1 : 0.9);
    if (kind === "bunny") { const t = box(0.016, 0.012, 0.004, "#ffffff", 0, ny - 0.03, nz - 0.004, head); t.castShadow = false; }
    if (kind !== "panda") [-1, 1].forEach((sd) => patch(0.019, PET_BLUSH, sd * 0.072, -0.03, 0.08, 1, 0.55, 0.4, head));
    else [-1, 1].forEach((sd) => patch(0.015, PET_BLUSH, sd * 0.07, -0.04, 0.084, 1, 0.55, 0.4, head));
    // 貓的鬍鬚
    if (kind === "cat" || kind === "blackcat" || kind === "calico") [-1, 1].forEach((sd) => [-0.15, 0.1].forEach((a) => { const w = cap(0.0016, 0.05, kind === "blackcat" ? "#c9c2cc" : "#8a6a52", head); w.rotation.z = Math.PI / 2 + sd * a; w.position.set(sd * 0.07, -0.036 + a * 0.05, 0.09); }));
    petEars(head, kind, L);
    // 各自的花紋和配件
    if (kind === "cat") {
      [-0.028, 0, 0.028].forEach((x, i) => { const s = patch(0.028, L.s, x, 0.072, 0.065, 0.22, i === 1 ? 1 : 0.8, 0.5, head); s.rotation.z = -x * 8; });
    } else if (kind === "calico") {
      patch(0.058, "#ee9a4a", -0.06, 0.05, 0.0, 1, 0.95, 1, head);
      patch(0.052, "#3a3036", 0.065, 0.055, -0.01, 1, 0.95, 1, head);
      patch(0.065, "#ee9a4a", -0.06, 0.13, -0.06, 0.9, 0.9, 1, body);
      patch(0.055, "#3a3036", 0.07, 0.08, -0.05, 0.8, 0.9, 1, body);
    } else if (kind === "shiba") {
      [-1, 1].forEach((sd) => patch(0.012, L.w, sd * 0.045, 0.048, 0.097, 1.4, 0.7, 0.5, head));
    } else if (kind === "poodle") {
      // 捲毛：頭頂、耳朵、身上一顆顆的毛球
      [[0, 0.1, 0.0, 0.042], [-0.035, 0.09, 0.03, 0.03], [0.035, 0.09, 0.03, 0.03], [0, 0.085, -0.04, 0.035], [-0.04, 0.085, -0.02, 0.03], [0.04, 0.085, -0.02, 0.03]].forEach((p) => sph(p[3], L.s, p[0], p[1], p[2], head, 12, 8).userData.pomHead = 1);
      [-1, 1].forEach((sd) => [[0, 0.01, 0.04], [0.01, -0.035, 0.036], [-0.004, -0.075, 0.03]].forEach((p) => sph(p[2], L.s, sd * (0.11 + p[0]), p[1], -0.005, head, 12, 8)));
      [[0, 0.21, -0.06], [-0.07, 0.17, -0.06], [0.07, 0.17, -0.06], [-0.08, 0.1, 0.02], [0.08, 0.1, 0.02], [0, 0.14, -0.1]].forEach((p) => { const o = sph(0.045, L.s, p[0], p[1], p[2], body, 12, 8); o.userData.pom = 1; poms.push(o); });
      const bow = new THREE.Group(); bow.position.set(0.04, 0.12, 0.03); bow.rotation.z = -0.4; head.add(bow);
      [-1, 1].forEach((sd) => { const b = petCone(0.016, 0.03, "#f07a9a", sd * 0.016, 0, 0, sd * Math.PI / 2, bow, 8); b.scale.z = 0.5; });
      sph(0.008, "#e0567a", 0, 0, 0.004, bow, 8, 6);
    } else if (kind === "hamster") {
      // 抱著一顆瓜子
      const sd = ell(0.024, "#5a4a3e", 0, 0.125, 0.118, 0.75, 1.2, 0.55, body); sd.rotation.x = 0.3;
      [-1, 1].forEach((s2) => { const l = cap(0.003, 0.03, "#e8dcc8", body); l.position.set(s2 * 0.007, 0.125, 0.131); l.rotation.x = 0.3; l.userData.noOL = 1; });
      [-1, 1].forEach((s2) => ell(0.022, L.c, s2 * 0.028, 0.125, 0.118, 1, 0.8, 0.9, body));
    }
    // 項圈（柴犬紅色＋鈴鐺）
    if (kind === "shiba") {
      const cl = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.013, 6, 20), mat("#e05a4a")); cl.position.set(0, 0.205, 0.0); cl.rotation.x = Math.PI / 2 - 0.25; body.add(cl);
      sph(0.018, mat("#f2c94c", { metalness: 0.4, roughness: 0.35 }), 0, 0.18, 0.098, body, 10, 8);
    }
    // 尾巴
    tail.position.set(0, 0.05, -0.115);
    if (kind === "cat" || kind === "blackcat" || kind === "calico") {
      petTube([[0, 0, 0], [0.03, 0.02, -0.06], [0.07, 0.11, -0.07], [0.06, 0.2, -0.03]], 0.02, kind === "calico" ? "#3a3036" : L.c, tail, kind === "cat" ? L.s : null);
      if (kind === "cat") [[0.05, 0.06, -0.075], [0.068, 0.13, -0.066]].forEach((p) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.006, 6, 14), mat(L.s)); r.position.set(p[0], p[1], p[2]); r.rotation.x = Math.PI / 2; r.rotation.y = 0.4; r.userData.noOL = 1; tail.add(r); });
    } else if (kind === "shiba") {
      tail.position.set(0, 0.12, -0.12);
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.024, 8, 18, Math.PI * 1.6), mat(L.c)); t.position.set(0, 0.04, -0.01); t.rotation.y = Math.PI / 2; t.rotation.x = -0.4; t.castShadow = true; tail.add(t);
      sph(0.02, L.w, 0, 0.085, -0.03, tail, 8, 6);
    } else if (kind === "corgi") {
      ell(0.045, L.c, 0, 0.01, -0.01, 1, 0.9, 0.7, tail);
      patch(0.035, L.w, 0, 0.0, -0.02, 1, 0.9, 0.7, tail);
    } else if (kind === "fox") {
      const t = new THREE.Group(); t.rotation.x = -0.55; t.rotation.y = 0.5; tail.add(t);
      ell(0.065, L.c, 0, 0.02, -0.1, 0.85, 0.85, 1.7, t, 18);
      ell(0.04, L.w, 0, 0.02, -0.2, 0.9, 0.9, 0.9, t);
    } else if (kind === "bunny") {
      sph(0.042, L.c, 0, 0.0, -0.01, tail, 12, 10);
    } else if (kind === "hamster") {
      sph(0.016, L.c, 0, -0.02, 0.0, tail, 8, 6);
    } else if (kind === "panda") {
      sph(0.026, L.c, 0, 0.0, 0.0, tail, 8, 6);
    } else if (kind === "poodle") {
      tail.position.set(0, 0.1, -0.12);
      petTube([[0, 0, 0], [0, 0.04, -0.03], [0, 0.08, -0.03]], 0.012, L.c, tail, false);
      const p = sph(0.035, L.s, 0, 0.1, -0.03, tail, 12, 8); p.userData.pom = 1; poms.push(p);
    }
  }
  g.userData.tail = tail; g.userData.body = body; g.userData.head = head; g.userData.eyes = eyes; g.userData.poms = poms;
  // 專注完成時的笑臉：眼睛變成 ^^、嘴巴張開（平常藏著）
  const joy = new THREE.Group(); joy.visible = false; head.add(joy);
  eyes.forEach((e) => { const a = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0048, 6, 14, Math.PI), mat(PET_INK)); a.position.copy(e.position); a.position.y -= 0.004; a.rotation.y = e.rotation.y; joy.add(a); });
  if (kind !== "chick") {
    const dog = kind === "shiba" || kind === "corgi" || kind === "fox" || kind === "poodle";
    const my = (dog ? -0.028 : -0.024) - 0.024, mz = (dog ? 0.122 : 0.11) - 0.008;
    ell(0.015, "#8a3038", 0, my, mz, 1, 0.85, 0.4, joy, 12); ell(0.009, "#f2848e", 0, my - 0.005, mz + 0.004, 1, 0.7, 0.4, joy, 10);
  }
  g.userData.joy = joy; g.userData.kind = kind;
  if (ps > 2) ps = 2; // 舊版的「進化」階段當成成年
  if (ps === 0 || ps === 1) petStage(g, kind, ps);
  // 頭上的表情泡泡（休息時玩耍、專注時睡覺）
  const ic = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); ic.scale.set(0.24, 0.24, 1); ic.position.set(0, 0.66, 0); ic.visible = false; g.add(ic);
  g.userData.icon = ic; g.userData.pm = pm;
  // 成長階段決定大小；進化後頭上有顆金星，心情用小愛心或眼淚表示
  g.scale.setScalar(PET_SCALE[ps != null ? ps : 2] * (kind === "hamster" ? 0.85 : kind === "chick" ? 0.9 : 1));
  if (pm === "happy") { const h = new THREE.Sprite(petSpriteMat("heart")); h.scale.set(0.12, 0.12, 1); h.position.set(0.15, 0.46, 0.1); g.add(h); g.userData.heart = h; }
  if (pm === "sad") petSadFace(g, kind);
  return g;
}

/* 三個階段主要靠體型（PET_SCALE）分；幼年、少年頭身比例再可愛一點，不加任何配件 */
function petStage(g, kind, ps) {
  const baby = ps === 0, U = g.userData, body = U.body, head = U.head;
  if (kind === "chick") return;
  const hs = baby ? 1.14 : 1.06, bs = baby ? 0.88 : 0.95, neck = 0.2, hy = head.position.y;
  body.scale.multiplyScalar(bs);
  head.position.y = neck * bs + (hy - neck) * hs; head.position.z *= bs;
  head.scale.multiplyScalar(hs);
}

/* 難過：八字眉、眼睛半垂、嘴角往下；動畫由 petSad() 每格帶動（低頭、耳朵垂、尾巴垂、嘆氣、吸鼻子） */
function petSadFace(g, kind) {
  const U = g.userData, head = U.head, sad = new THREE.Group(); head.add(sad); U.sadFace = sad;
  U.eyes.forEach((e) => {
    const sd = Math.sign(e.position.x) || 1, b = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.022, 4, 8), mat(PET_INK));
    b.rotation.z = Math.PI / 2 - sd * 0.5; b.rotation.y = e.rotation.y; b.position.set(e.position.x - sd * 0.002, e.position.y + 0.034, e.position.z + 0.004); sad.add(b);
    // 上眼皮：毛色的半月蓋住眼睛上半，看起來無精打采
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), mat(kind === "panda" ? "#2a2620" : PET_LOOK[kind] ? PET_LOOK[kind].c : "#f0a052"));
    lid.scale.set(0.95, 1, 0.55); lid.rotation.x = 0.5; lid.rotation.z = sd * 0.3; e.add(lid); lid.position.set(0, 0.004, 0.006); U.lids = (U.lids || []).concat(lid);
  });
  head.traverse((o) => { if (o.userData.mouth) o.visible = false; });
  if (kind !== "chick") {
    const dog = kind === "shiba" || kind === "corgi" || kind === "fox" || kind === "poodle";
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0034, 6, 14, Math.PI), mat(PET_INK));
    m.position.set(0, (dog ? -0.028 : -0.024) - 0.03, (dog ? 0.122 : 0.11) - 0.006); sad.add(m);
  }
}
function petSad(P, s, on) {
  const U = P.userData; if (!U.head) return;
  if (U.sadBase == null) {
    U.sadBase = { hx: U.head.rotation.x, hy: U.head.position.y, ears: [] };
    U.head.traverse((o) => { if (o.userData.ear) U.sadBase.ears.push([o, o.rotation.x, o.rotation.z, Math.sign(o.position.x) || 1]); });
  }
  const B = U.sadBase;
  if (!on) { if (U.sadOn) { U.head.rotation.x = B.hx; U.head.rotation.z = 0; U.head.position.y = B.hy; B.ears.forEach(([e, rx, rz]) => { e.rotation.x = rx; e.rotation.z = rz; }); if (U.body) U.body.scale.y = U.body.userData.sy || U.body.scale.y; if (U.sadFace) U.sadFace.visible = false; U.sadOn = false; } return; }
  if (U.body && U.body.userData.sy == null) U.body.userData.sy = U.body.scale.y;
  U.sadOn = true; if (U.sadFace) U.sadFace.visible = true;
  // 每 5 秒嘆一口氣：身體縮一下、頭更低；中間偶爾吸鼻子（頭輕輕抖兩下）
  const c = s % 5, sigh = c < 1.6 ? Math.sin((c / 1.6) * Math.PI) : 0, sniff = c > 3 && c < 3.4 ? Math.sin((c - 3) * 50) * 0.04 : 0;
  U.head.rotation.x = B.hx + 0.32 + sigh * 0.12 + Math.sin(s * 0.9) * 0.02;
  U.head.rotation.z = Math.sin(s * 0.6) * 0.05 + sniff;
  U.head.position.y = B.hy - 0.012 - sigh * 0.01;
  if (U.body) U.body.scale.y = U.body.userData.sy * (1 - sigh * 0.04);
  B.ears.forEach(([e, rx, rz, sd]) => { e.rotation.z = rz - sd * 0.55; e.rotation.x = rx + 0.25; });
  if (U.tail) { U.tail.rotation.z = Math.sin(s * 0.7) * 0.06; U.tail.rotation.x = 0.5; }
}

/* 專注完成的慶祝：寵物跳三下、中間轉一圈、瞇眼笑，頭上噴出星星和愛心。讀書房和自己的家共用 */
const CELEB_LEN = 5.5;
let celebAt = -1;
// min：這輪專注幾分鐘。越長慶祝越盛大（25 分以下一般、50 分加量、更長就是大慶祝）
let celebLv = 0;
function petCelebrate(min) { celebAt = performance.now() / 1000; celebLv = min > 60 ? 2 : min > 30 ? 1 : 0; }
// 慶祝進行到哪裡（0～1），沒在慶祝就是 -1；每隻寵物用 lag 錯開一點點
function celebK(lag) { if (celebAt < 0) return -1; const k = (performance.now() / 1000 - celebAt - (lag || 0)) / CELEB_LEN; return k >= 0 && k < 1 ? k : -1; }
function petJoy(P, on) {
  const U = P.userData; if (U.joyOn === on) return; U.joyOn = on;
  if (U.eyes) U.eyes.forEach((e) => { e.visible = !on; });
  if (U.joy) U.joy.visible = on;
}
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
  let y = 0, spin = 0, rx = 0, rz = 0, wag = Math.sin(s * 18) * 0.9;
  if (kind === "cat" || kind === "calico" || kind === "blackcat") {
    // 追著自己的尾巴轉兩圈，最後跳一下
    spin = ease((k - 0.1) / 0.6) * Math.PI * 4; y = hopN(k, 10, 0.025) + (k > 0.78 ? hopN((k - 0.78) / 0.22, 1, 0.2) : 0);
  } else if (kind === "shiba") {
    // 暴衝：快轉三圈、一路小碎跳
    spin = ease((k - 0.05) / 0.75) * Math.PI * 6; y = hopN(k, 18, 0.05);
  } else if (kind === "corgi") {
    // 扭屁股，最後轉一圈
    rz = k < 0.6 ? Math.sin(s * 16) * 0.2 : 0; y = hopN(k, 6, 0.06); spin = ease((k - 0.62) / 0.3) * Math.PI * 2; wag = Math.sin(s * 30) * 1.1;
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
    y = hopN(k, 5, 0.16); P.traverse((o) => { if (o.userData.wing) o.rotation.x = Math.sin(s * 28) * 0.6; });
  } else if (kind === "panda") {
    // 往前翻一個跟斗，其他時間左右晃
    const f = ease((k - 0.3) / 0.3); rx = f * Math.PI * 2; y = Math.sin(f * Math.PI) * 0.2; rz = f > 0 && f < 1 ? 0 : Math.sin(s * 5) * 0.15;
  } else { y = hopN(k, 6, 0.15); spin = k > 0.33 && k < 0.6 ? ((k - 0.33) / 0.27) * Math.PI * 2 : 0; }
  if (U.tail) U.tail.rotation.z = wag;
  if (kind === "chick" && k > 0.97) P.traverse((o) => { if (o.userData.wing) o.rotation.x = 0; });
  return { y, spin, rx, rz };
}

/* ===== 書桌上的東西 ===== */

let _codeTex = null, _lessonTex = null;
function codeTex() {
  if (_codeTex) return _codeTex;
  const c = document.createElement("canvas"); c.width = 128; c.height = 84; const g = c.getContext("2d");
  g.fillStyle = "#23262e"; g.fillRect(0, 0, 128, 84);
  const cols = ["#8fd18c", "#7fb6e6", "#e6c07f", "#d79ad8", "#c9c3b8"];
  for (let i = 0; i < 9; i++) { let x = 6 + (i % 3) * 8; const y = 6 + i * 8.5; for (let k = 0; k < 3; k++) { const w = 8 + ((i * 7 + k * 13) % 26); g.fillStyle = cols[(i + k) % cols.length]; g.fillRect(x, y, w, 4); x += w + 4; } }
  _codeTex = new THREE.CanvasTexture(c); _codeTex.colorSpace = THREE.SRGBColorSpace; return _codeTex;
}
function lessonTex() {
  if (_lessonTex) return _lessonTex;
  const c = document.createElement("canvas"); c.width = 128; c.height = 88; const g = c.getContext("2d");
  g.fillStyle = "#e9efe6"; g.fillRect(0, 0, 128, 88);
  g.fillStyle = "#2f4f44"; g.fillRect(8, 8, 70, 48); g.fillStyle = "#f3efe6"; g.fillRect(14, 16, 40, 3); g.fillRect(14, 26, 54, 3); g.fillRect(14, 36, 30, 3);
  g.fillStyle = "#f6d7bd"; g.beginPath(); g.arc(102, 34, 12, 0, 7); g.fill(); g.fillStyle = "#3b2a20"; g.beginPath(); g.arc(102, 28, 12, Math.PI, 0); g.fill();
  g.fillStyle = "#7fa6c9"; g.fillRect(88, 48, 28, 20); g.fillStyle = "#c2453b"; g.beginPath(); g.arc(14, 76, 4, 0, 7); g.fill();
  _lessonTex = new THREE.CanvasTexture(c); _lessonTex.colorSpace = THREE.SRGBColorSpace; return _lessonTex;
}

function makeProp(act) {
  const g = new THREE.Group();
  const top = 0.66;
  if (act === "read") {
    [-1, 1].forEach((s) => { const p = box(0.2, 0.012, 0.26, "#f8f4ec", 0.1 * s, top + 0.02, -0.02, g); p.rotation.z = -0.12 * s; });
    box(0.42, 0.02, 0.28, "#5d7fa8", 0, top + 0.005, -0.02, g);
  } else if (act === "pc" || act === "code") {
    box(0.44, 0.02, 0.3, "#b9bec6", 0, top + 0.01, 0, g);
    const scr = new THREE.Group(); scr.position.set(0, top + 0.02, 0.15); scr.rotation.x = 0.25; g.add(scr);
    box(0.44, 0.3, 0.02, act === "code" ? "#3a3a44" : "#b9bec6", 0, 0.15, 0, scr);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.26), new THREE.MeshBasicMaterial(act === "code" ? { map: codeTex() } : { color: 0xbfe3ff })); glow.position.set(0, 0.15, -0.012); glow.rotation.y = Math.PI; scr.add(glow);
    sph(0.025, "#f2ece1", 0, 0.16, 0.012, scr, 8, 6);
    if (act === "code") { cyl(0.05, 0.045, 0.1, "#2a2620", 0.34, top + 0.05, 0.05, g); sph(0.03, "#e8b93a", -0.3, top + 0.03, 0.08, g, 8, 6); }
    else box(0.08, 0.1, 0.08, "#f3efe6", 0.34, top + 0.05, 0.05, g);
  } else if (act === "lesson") {
    // 平板立著上課，旁邊一本筆記
    const tab = new THREE.Group(); tab.position.set(0.05, top + 0.01, 0.16); tab.rotation.x = 0.3; g.add(tab);
    box(0.34, 0.24, 0.015, "#3a3a44", 0, 0.12, 0, tab);
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.21), new THREE.MeshBasicMaterial({ map: lessonTex() })); sc.position.set(0, 0.12, -0.009); sc.rotation.y = Math.PI; tab.add(sc);
    box(0.24, 0.01, 0.18, "#f8f4ec", -0.2, top + 0.005, -0.08, g); box(0.24, 0.012, 0.18, "#8fae7a", -0.2, top + 0.001, -0.08, g);
    const pen = cyl(0.01, 0.01, 0.15, "#5d7fa8", -0.12, top + 0.03, -0.08, g, 6); pen.rotation.z = 1.3;
  } else if (act === "novel") {
    [-1, 1].forEach((s) => { const p = box(0.13, 0.03, 0.19, "#fffaf0", 0.068 * s, top + 0.03, -0.04, g); p.rotation.z = -0.18 * s; });
    box(0.28, 0.012, 0.2, "#7a5c8a", 0, top + 0.006, -0.04, g);
    cyl(0.045, 0.04, 0.09, "#f3efe6", 0.3, top + 0.045, 0.08, g); cyl(0.04, 0.04, 0.005, "#8a5a38", 0.3, top + 0.088, 0.08, g);
    box(0.01, 0.002, 0.12, "#c2453b", 0.02, top + 0.05, 0.02, g);
  } else if (act === "research") {
    [-1, 1].forEach((s) => { const p = box(0.2, 0.012, 0.26, "#f8f4ec", 0.1 * s, top + 0.02, -0.02, g); p.rotation.z = -0.12 * s; });
    box(0.42, 0.02, 0.28, "#3f6f6a", 0, top + 0.005, -0.02, g);
    ["#c2453b", "#e0b04f", "#5d7fa8"].forEach((c, i) => box(0.24, 0.05, 0.18, c, -0.36, top + 0.025 + i * 0.05, 0.12, g).rotation.y = i * 0.15);
    const lens = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 16), mat("#5a3a22")); lens.rotation.x = -Math.PI / 2; lens.position.set(0.3, top + 0.012, 0.0); g.add(lens);
    const hd = cyl(0.008, 0.008, 0.09, "#5a3a22", 0.36, top + 0.012, -0.06, g, 6); hd.rotation.x = Math.PI / 2; hd.rotation.z = 0.7;
    box(0.06, 0.002, 0.06, "#ffe08a", 0.2, top + 0.032, 0.1, g);
  } else if (act === "report") {
    box(0.3, 0.01, 0.38, "#f8f4ec", -0.05, top + 0.005, -0.02, g).rotation.y = 0.08;
    for (let i = 0; i < 7; i++) box(0.22, 0.002, 0.006, "#8a8a8a", -0.05, top + 0.012, -0.14 + i * 0.04, g);
    for (let i = 0; i < 4; i++) box(0.28, 0.008, 0.36, "#f3efe6", 0.3, top + 0.004 + i * 0.008, 0.06, g);
    box(0.02, 0.02, 0.12, "#ffe08a", 0.12, top + 0.012, 0.12, g).rotation.y = 0.4;
    const pen = cyl(0.012, 0.012, 0.18, "#2a2620", 0.05, top + 0.04, -0.02, g, 6); pen.rotation.z = 1.2; pen.rotation.y = 0.5; g.userData.pen = pen;
  } else if (act === "vocab") {
    for (let i = 0; i < 6; i++) box(0.14, 0.006, 0.09, i % 2 ? "#fff8dc" : "#f8f4ec", 0.25, top + 0.004 + i * 0.007, 0.05, g).rotation.y = (i - 3) * 0.06;
    box(0.14, 0.006, 0.09, "#e7a6a8", -0.02, top + 0.004, -0.05, g).rotation.y = 0.3;
    box(0.2, 0.03, 0.26, "#5d7fa8", -0.3, top + 0.015, 0.05, g);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 6, 12), mat("#c9c3b8")); ring.position.set(0.19, top + 0.04, 0.05); g.add(ring);
  } else if (act === "journal") {
    [-1, 1].forEach((s) => box(0.16, 0.012, 0.22, "#fffaf0", 0.083 * s, top + 0.012, -0.02, g));
    box(0.35, 0.01, 0.24, "#e7a6a8", 0, top + 0.004, -0.02, g);
    for (let i = 0; i < 4; i++) box(0.12, 0.002, 0.005, "#c2453b", 0.08, top + 0.02, -0.08 + i * 0.04, g);
    cyl(0.03, 0.03, 0.02, "#8fae7a", -0.3, top + 0.01, 0.1, g, 12); cyl(0.03, 0.03, 0.02, "#e0b04f", -0.25, top + 0.01, 0.14, g, 12);
    const pen = cyl(0.01, 0.01, 0.16, "#7a5c8a", 0.05, top + 0.04, -0.02, g, 6); pen.rotation.z = 1.2; pen.rotation.y = 0.5; g.userData.pen = pen;
  } else if (act === "calligraphy") {
    box(0.5, 0.004, 0.24, "#fffaf0", -0.03, top + 0.002, -0.02, g);
    [[-0.18, 0.0], [-0.06, 0.02], [0.06, -0.01]].forEach(([x, z]) => { box(0.06, 0.002, 0.012, "#1c1a18", x, top + 0.006, z - 0.04, g).rotation.y = 0.3; box(0.012, 0.002, 0.08, "#1c1a18", x, top + 0.006, z, g); });
    box(0.12, 0.025, 0.08, "#3a3a34", 0.32, top + 0.012, 0.08, g); box(0.08, 0.004, 0.05, "#111", 0.32, top + 0.026, 0.08, g);
    const br = cyl(0.008, 0.008, 0.2, "#c99a3e", 0.1, top + 0.05, -0.02, g, 6); br.rotation.z = 1.1; br.rotation.y = 0.5; g.userData.pen = br;
    box(0.5, 0.012, 0.02, "#7a4a2a", -0.03, top + 0.008, -0.14, g);
  } else if (act === "homework") {
    box(0.34, 0.01, 0.24, "#f8f4ec", -0.05, top + 0.005, 0, g);
    for (let i = 0; i < 4; i++) box(0.28, 0.002, 0.008, "#9db4cf", -0.05, top + 0.012, -0.07 + i * 0.05, g);
    box(0.12, 0.03, 0.16, "#e0b04f", 0.28, top + 0.015, 0.02, g);
    const pen = cyl(0.012, 0.012, 0.18, "#e8b93a", 0.05, top + 0.04, -0.02, g, 6); pen.rotation.z = 1.2; pen.rotation.y = 0.5; g.userData.pen = pen;
  } else if (act === "draw") {
    box(0.38, 0.012, 0.28, "#ffffff", -0.04, top + 0.006, 0, g);
    [["#e7a6a8", -0.12, -0.04], ["#7fa6c9", 0.0, 0.05], ["#8fae7a", 0.06, -0.06]].forEach(([c, x, z]) => { const d = new THREE.Mesh(new THREE.CircleGeometry(0.045, 14), new THREE.MeshBasicMaterial({ color: c })); d.rotation.x = -Math.PI / 2; d.position.set(x, top + 0.014, z); g.add(d); });
    ["#c2453b", "#5d7fa8", "#e8b93a"].forEach((c, i) => { const p = cyl(0.01, 0.01, 0.16, c, 0.25 + i * 0.03, top + 0.012, 0, g, 6); p.rotation.x = Math.PI / 2; });
    const pen = cyl(0.012, 0.012, 0.18, "#5d7fa8", 0.05, top + 0.04, -0.02, g, 6); pen.rotation.z = 1.2; pen.rotation.y = 0.5; g.userData.pen = pen;
  } else if (act === "music") {
    // 吉他抱在胸前，桌上攤著樂譜
    const gt = new THREE.Group(); gt.position.set(0.1, top + 0.08, -0.4); gt.rotation.z = 0.5; g.add(gt); g.userData.gtr = gt;
    [[0, 0, 0.17], [0.15, 0.0, 0.13]].forEach(([x, y, r]) => { const b2 = cyl(r, r, 0.07, "#d9903e", x - 0.08, y, 0, gt, 20); b2.rotation.x = Math.PI / 2; });
    const hole = cyl(0.045, 0.045, 0.072, "#3b2a20", 0.0, 0, 0, gt, 14); hole.rotation.x = Math.PI / 2;
    box(0.5, 0.05, 0.03, "#7a4a2a", 0.36, 0, 0, gt); box(0.1, 0.07, 0.035, "#5a3a26", 0.64, 0, 0, gt);
    box(0.05, 0.1, 0.02, "#5a3a26", -0.13, 0, 0.04, gt);
    box(0.34, 0.006, 0.24, "#fffaf0", -0.05, top + 0.003, 0.02, g);
    for (let i = 0; i < 5; i++) box(0.28, 0.002, 0.003, "#6a6a6a", -0.05, top + 0.008, -0.06 + i * 0.012, g);
    for (let i = 0; i < 5; i++) box(0.28, 0.002, 0.003, "#6a6a6a", -0.05, top + 0.008, 0.04 + i * 0.012, g);
  } else if (act === "piano") {
    // 桌上一台小電子琴
    box(0.7, 0.05, 0.2, "#2a2620", 0, top + 0.025, 0.02, g);
    for (let i = 0; i < 14; i++) box(0.042, 0.012, 0.11, "#fbf8f2", -0.295 + i * 0.0455, top + 0.055, -0.03, g);
    [0, 1, 3, 4, 5, 7, 8, 10, 11, 12].forEach((k) => box(0.026, 0.016, 0.065, "#1c1a18", -0.272 + k * 0.0455, top + 0.064, 0.0, g));
    box(0.66, 0.03, 0.06, "#3a3a44", 0, top + 0.06, 0.09, g);
    const sh = box(0.28, 0.18, 0.006, "#fffaf0", 0, top + 0.16, 0.13, g); sh.rotation.x = -0.25;
  } else if (act === "sing") {
    // 麥克風架 + 歌詞
    cyl(0.07, 0.07, 0.015, "#2a2620", 0.05, top + 0.008, 0.1, g, 14);
    const pole = cyl(0.008, 0.008, 0.36, "#4a4a50", 0.05, top + 0.18, 0.1, g, 6);
    const arm = cyl(0.007, 0.007, 0.2, "#4a4a50", 0.05, top + 0.36, 0.02, g, 6); arm.rotation.x = 1.1;
    sph(0.035, "#2a2a30", 0.05, top + 0.4, -0.07, g, 10, 8);
    box(0.24, 0.006, 0.3, "#fffaf0", -0.3, top + 0.003, 0.02, g).rotation.y = 0.2;
    for (let i = 0; i < 5; i++) box(0.16, 0.002, 0.006, "#c2453b", -0.3, top + 0.008, -0.07 + i * 0.04, g).rotation.y = 0.2;
  } else if (act === "craft") {
    // 打毛線：毛線球、棒針、織到一半的布
    sph(0.07, "#e7a6a8", 0.3, top + 0.07, 0.08, g, 14, 10);
    sph(0.05, "#7fa6c9", 0.4, top + 0.05, -0.04, g, 12, 8);
    box(0.22, 0.012, 0.14, "#e7a6a8", -0.02, top + 0.01, -0.06, g);
    [-1, 1].forEach((sd) => { const nd = cyl(0.006, 0.006, 0.3, "#c99a3e", sd * 0.05, top + 0.03, -0.1, g, 6); nd.rotation.z = Math.PI / 2 - sd * 0.5; nd.rotation.y = 0.3; });
    box(0.003, 0.003, 0.2, "#e7a6a8", 0.15, top + 0.02, 0.0, g).rotation.y = 0.6;
  } else {
    cyl(0.06, 0.05, 0.08, "#c98f6a", 0.3, top + 0.04, 0.05, g);
    sph(0.08, "#8fae7a", 0.3, top + 0.13, 0.05, g);
  }
  return g;
}

/* ===== 場景 ===== */
let renderer, scene, camera, container, overlay, clock, raf = 0, mounted = false;
let skyNext = 0, envNext = 0, embers, dust, steam, skyMat;
let seatProps = [], chars = {}, reserved = {};
let tvTex, record, notes = [];
// 一進房間就稍微放大，看不到房間外圍的邊
const ZOOM0 = 0.8;
let yaw = 0.64, pitch = 0.72, dragYaw = 0, dragPitch = 0, zoom = ZOOM0, zoomT = ZOOM0;
const panOff = new THREE.Vector3(), panT = new THREE.Vector3();
const target = new THREE.Vector3(1.1, 0.7, 1.2), tmpT = new THREE.Vector3();
let camR = 16.6;
// 進房間時鏡頭對準自己的座位（不是每個人都坐中間）
let focusMe = true;
let focusZoom = 0.66;

/* ===== 一天的光線：跟著真實時間的日出日落慢慢變 ===== */
let hourOverride = null;
try { const q = new URLSearchParams(location.search).get("hour"); if (q !== null && q !== "") hourOverride = +q; } catch (e) {}
function hourNow() { if (hourOverride !== null) return hourOverride; const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }
const NIGHT = { top: "#101a33", bot: "#2c3d63", hemi: 0.5, sun: 0.2, sunC: "#8aa0d0", fill: 0.3, lamp: 3.4, fire: 4.2, floor: 2.2, beam: 0, beamC: "#a0b8ff", bg: "#3a2a22", dark: 1, exp: 1.0 };
const DAYK = [
  [0, NIGHT], [5, NIGHT],
  [6, { top: "#6d7fb8", bot: "#f6b38a", hemi: 0.7, sun: 0.9, sunC: "#ffb488", fill: 0.45, lamp: 2.8, fire: 3.8, floor: 1.9, beam: 0.1, beamC: "#ffb488", bg: "#8a6248", dark: 0.5, exp: 1.02 }],
  [7.5, { top: "#8cc4ec", bot: "#f3e6c8", hemi: 0.95, sun: 1.6, sunC: "#ffe6c0", fill: 0.55, lamp: 2.3, fire: 3.3, floor: 1.5, beam: 0.13, beamC: "#ffe2b0", bg: "#c9a074", dark: 0, exp: 1.05 }],
  [12, { top: "#7fbdea", bot: "#d8eef7", hemi: 1.0, sun: 1.8, sunC: "#fff2d8", fill: 0.6, lamp: 2.2, fire: 3.2, floor: 1.4, beam: 0.12, beamC: "#ffe2b0", bg: "#c9a074", dark: 0, exp: 1.05 }],
  [16.5, { top: "#8cbfe0", bot: "#f3e3c0", hemi: 0.95, sun: 1.7, sunC: "#ffe2b8", fill: 0.58, lamp: 2.3, fire: 3.3, floor: 1.5, beam: 0.14, beamC: "#ffd8a0", bg: "#c29468", dark: 0, exp: 1.05 }],
  [18, { top: "#e98a5e", bot: "#fbd59a", hemi: 0.85, sun: 1.5, sunC: "#ffa060", fill: 0.5, lamp: 2.6, fire: 3.6, floor: 1.7, beam: 0.18, beamC: "#ffb070", bg: "#a8714a", dark: 0.2, exp: 1.04 }],
  [19.3, { top: "#3b3f72", bot: "#c47a7a", hemi: 0.65, sun: 0.5, sunC: "#c08aa0", fill: 0.4, lamp: 3.1, fire: 4.0, floor: 2.0, beam: 0.04, beamC: "#d0a0c0", bg: "#6a4836", dark: 0.7, exp: 1.0 }],
  [20.5, NIGHT], [24, NIGHT]
];
const cA = new THREE.Color(), cB = new THREE.Color();
function lerpC(a, b, k) { return "#" + cA.set(a).lerp(cB.set(b), k).getHexString(); }
function envAt(h) {
  h = ((h % 24) + 24) % 24;
  let i = 0; while (i < DAYK.length - 2 && DAYK[i + 1][0] <= h) i++;
  const [h0, a] = DAYK[i], [h1, b] = DAYK[i + 1], k = h1 > h0 ? (h - h0) / (h1 - h0) : 0, e = { h };
  Object.keys(a).forEach((key) => { e[key] = typeof a[key] === "string" ? lerpC(a[key], b[key], k) : a[key] + (b[key] - a[key]) * k; });
  return e;
}
let env = envAt(hourNow()), skyCanvas = null, skyTex = null;
function drawSky(e) {
  const c = skyCanvas, g = c.getContext("2d"), W = 256, H = 192, h = e.h;
  if (T().sky === "space") {
    // 太空艙窗外：星空、慢慢轉的地球和月亮
    g.fillStyle = "#03050d"; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) { g.fillStyle = "#fff"; g.globalAlpha = 0.25 + (i % 6) / 8; g.fillRect((i * 73 + h * 3) % W, (i * 41) % H, 1.4, 1.4); }
    g.globalAlpha = 1; const ex = 60 + (h / 24) * 140;
    const gr = g.createRadialGradient(ex - 20, 160, 10, ex, 175, 80); gr.addColorStop(0, "#7ac8ff"); gr.addColorStop(0.75, "#2a5aa0"); gr.addColorStop(1, "#0a1a3a");
    g.fillStyle = gr; g.beginPath(); g.arc(ex, 190, 75, 0, 7); g.fill();
    g.fillStyle = "rgba(120,180,110,.85)"; g.beginPath(); g.ellipse(ex - 15, 150, 22, 10, 0.4, 0, 7); g.ellipse(ex + 25, 170, 14, 8, -0.3, 0, 7); g.fill();
    g.fillStyle = "#e8e4d8"; g.beginPath(); g.arc(200, 40, 12, 0, 7); g.fill();
    skyTex.needsUpdate = true; return;
  }
  const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, e.top); grad.addColorStop(1, e.bot);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  if (e.dark > 0.05) { g.fillStyle = "#fff"; for (let i = 0; i < 50; i++) { g.globalAlpha = e.dark * (0.35 + (i % 5) / 8); g.fillRect((i * 73) % W, (i * 41) % 120, 1.6, 1.6); } g.globalAlpha = 1; }
  // 太陽 6:00–18:30，月亮在晚上
  if (h >= 5.6 && h <= 18.9) {
    const k = (h - 5.6) / 13.3, x = 20 + k * 216, y = 165 - Math.sin(Math.PI * k) * 135;
    g.fillStyle = h < 7 || h > 17.3 ? "#ffd49a" : "#fff8dc"; g.globalAlpha = 0.35; g.beginPath(); g.arc(x, y, 30, 0, 7); g.fill(); g.globalAlpha = 1;
    g.beginPath(); g.arc(x, y, 17, 0, 7); g.fill();
  }
  if (h >= 18.6 || h <= 6.2) {
    const hh = h >= 18.6 ? h - 18.6 : h + 5.4, k = hh / 11.6, x = 20 + k * 216, y = 165 - Math.sin(Math.PI * k) * 130;
    g.globalAlpha = Math.min(1, e.dark * 1.3); g.fillStyle = "#fff4d2"; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill();
    g.fillStyle = e.top; g.beginPath(); g.arc(x + 7, y - 5, 13, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  if (T().rain) { g.fillStyle = "rgba(60,70,88,.5)"; g.fillRect(0, 0, W, H); }
  g.globalAlpha = 0.8 * (1 - e.dark * 0.8); g.fillStyle = lerpC("#ffffff", e.bot, 0.35);
  const drift = (h * 18) % 300;
  [[40, 90], [150, 60], [210, 100]].forEach(([x, y]) => { x = ((x + drift) % 300) - 30; g.beginPath(); g.ellipse(x, y, 26, 9, 0, 0, 7); g.ellipse(x + 14, y - 6, 16, 9, 0, 0, 7); g.fill(); });
  g.globalAlpha = 1;
  const land = LAND[T().sky];
  if (land) land(g, e, W, H, performance.now() / 1000);
  else {
  // 遠山與樹
  g.fillStyle = lerpC("#9cbf8a", "#1c2a44", e.dark);
  g.beginPath(); g.moveTo(0, 160); g.quadraticCurveTo(60, 120, 120, 150); g.quadraticCurveTo(190, 115, 256, 150); g.lineTo(256, 192); g.lineTo(0, 192); g.fill();
  g.fillStyle = lerpC("#6f9a62", "#15213a", e.dark);
  for (let i = 0; i < 8; i++) { const x = 10 + i * 34; g.beginPath(); g.moveTo(x, 192); g.lineTo(x + 10, 150 + (i % 3) * 8); g.lineTo(x + 20, 192); g.fill(); }
  // 遠方人家的燈
  if (e.dark > 0.3) { g.fillStyle = "#ffd27a"; g.globalAlpha = e.dark; [[60, 168], [150, 172], [205, 165]].forEach(([x, y]) => g.fillRect(x, y, 3, 3)); g.globalAlpha = 1; }
  }
  skyTex.needsUpdate = true;
}
// 各主題窗外的景色（天空、太陽月亮共用，這裡畫地面那一層）
function pine(g, x, base, h, col, snow) {
  g.fillStyle = col; for (let k = 0; k < 3; k++) { const w = h * (0.42 - k * 0.09), y = base - h * k * 0.28; g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y - h * 0.5); g.lineTo(x + w, y); g.fill(); }
  if (snow) { g.fillStyle = snow; for (let k = 0; k < 3; k++) { const w = h * (0.2 - k * 0.04), y = base - h * k * 0.28 - h * 0.5 + h * 0.2; g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y - h * 0.2); g.lineTo(x + w, y); g.fill(); } }
}
const LAND = {
  city: (g, e, W, H, t) => {
    const d = e.dark;
    let x = 0, i = 0; g.fillStyle = lerpC("#8a9bb0", "#1c2540", d);
    while (x < W) { const bw = 18 + (i * 7) % 16, bh = 50 + (i * 29) % 60; g.fillRect(x, H - bh - 10, bw, bh + 10); if (i % 4 === 1) g.fillRect(x + bw / 2 - 1, H - bh - 24, 2, 14); x += bw + 2; i++; }
    x = -6; i = 3;
    while (x < W) {
      const bw = 24 + (i * 11) % 20, bh = 30 + (i * 37) % 45;
      g.fillStyle = lerpC("#6f8098", "#121a2c", d); g.fillRect(x, H - bh, bw, bh);
      for (let wy = H - bh + 6; wy < H - 4; wy += 8) for (let wx = x + 4; wx < x + bw - 4; wx += 6) {
        const on = (wx * 7 + wy * 13 + i) % 5 < 3;
        g.fillStyle = on && d > 0.3 ? "rgba(255,214,130," + (0.4 + d * 0.6) + ")" : lerpC("#b8c6d4", "#1e2840", d); g.fillRect(wx, wy, 3, 4);
      }
      x += bw + 3; i++;
    }
    if (d > 0.3) { g.fillStyle = "#ff4a4a"; g.globalAlpha = (Math.sin(t * 3) + 1) / 2 * d; g.fillRect(60, H - 112, 3, 3); g.globalAlpha = 1; }
    if (T().rain) { g.strokeStyle = "rgba(200,220,255,.45)"; g.lineWidth = 1; const off = (t * 260) % H; for (let k = 0; k < 80; k++) { const rx = (k * 53) % W, ry = ((k * 97) % H + off) % H; g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 3, ry + 12); g.stroke(); } }
  },
  sea: (g, e, W, H, t) => {
    const d = e.dark, hz = 118;
    const sea = g.createLinearGradient(0, hz, 0, H); sea.addColorStop(0, lerpC("#4aa0cc", "#16284a", d)); sea.addColorStop(1, lerpC("#2a7aa8", "#0c1830", d));
    g.fillStyle = sea; g.fillRect(0, hz, W, H - hz);
    g.strokeStyle = "rgba(255,255,255," + (0.55 - d * 0.3) + ")"; g.lineWidth = 1.5;
    for (let r = 0; r < 6; r++) { const y = hz + 8 + r * 9, ph = t * (0.8 + r * 0.2) + r; for (let k = 0; k < 5; k++) { const wx = ((k * 61 + r * 23 + ph * 12) % (W + 40)) - 20; g.beginPath(); g.moveTo(wx, y); g.quadraticCurveTo(wx + 6, y - 2, wx + 12, y); g.stroke(); } }
    const fx = 30 + ((t * 18) % 60); g.fillStyle = "rgba(255,255,255," + (0.8 - d * 0.4) + ")"; g.beginPath(); g.moveTo(0, 170); for (let k = 0; k <= 8; k++) g.quadraticCurveTo(k * 32 + 16, 166 + Math.sin(t * 1.5 + k) * 3, k * 32 + 32, 170); g.lineTo(W, 175); g.lineTo(0, 175); g.fill();
    g.fillStyle = lerpC("#f0d8a8", "#3a3448", d); g.beginPath(); g.moveTo(0, H); g.lineTo(0, 174); g.quadraticCurveTo(128, 168, 256, 178); g.lineTo(W, H); g.fill();
    // 椰子樹
    const pc = lerpC("#4a7a3a", "#0c1422", d), tc = lerpC("#8a6a4a", "#14141e", d);
    g.strokeStyle = tc; g.lineWidth = 5; g.beginPath(); g.moveTo(222, H); g.quadraticCurveTo(232, 140, 212, 100); g.stroke();
    g.fillStyle = pc; for (let k = 0; k < 6; k++) { const a = -Math.PI + k * Math.PI / 5 + Math.sin(t + k) * 0.05; g.beginPath(); g.moveTo(212, 100); g.quadraticCurveTo(212 + Math.cos(a) * 26, 100 + Math.sin(a) * 26 - 8, 212 + Math.cos(a) * 44, 108 + Math.sin(a) * 30); g.quadraticCurveTo(212 + Math.cos(a) * 22, 100 + Math.sin(a) * 20 + 4, 212, 100); g.fill(); }
    if (d < 0.5) { g.fillStyle = "#fff"; g.fillRect(70 + ((t * 4) % 120), hz - 9, 2, 9); g.beginPath(); g.moveTo(72 + ((t * 4) % 120), hz - 9); g.lineTo(80 + ((t * 4) % 120), hz - 2); g.lineTo(72 + ((t * 4) % 120), hz - 2); g.fill(); }
  },
  forest: (g, e, W, H, t) => {
    const d = e.dark;
    [["#7ea880", "#1a2a30", 120, 34, 13], ["#5e8a5e", "#121e24", 150, 46, 21], ["#3f6a44", "#0a141a", 182, 64, 29]].forEach(([a, b, base, h, step], L) => {
      for (let x = -10, k = 0; x < W + 20; x += step, k++) pine(g, x + (k % 2) * 4, base + (k % 3) * 4, h + (k * 7 % 3) * 8, lerpC(a, b, d));
      g.fillStyle = lerpC(a, b, d); g.fillRect(0, base, W, H - base);
    });
    if (d > 0.4) for (let k = 0; k < 18; k++) { const fx = (k * 47 + Math.sin(t * 0.7 + k) * 14 + 256) % W, fy = 110 + (k * 29) % 70 + Math.cos(t * 0.9 + k * 2) * 8; g.globalAlpha = d * (0.4 + 0.6 * Math.max(0, Math.sin(t * 2.2 + k * 1.7))); g.fillStyle = "#e8ff8a"; g.beginPath(); g.arc(fx, fy, 1.8, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  },
  bamboo: (g, e, W, H, t) => {
    const d = e.dark;
    g.fillStyle = lerpC("#cfc8b0", "#2a2a30", d); g.fillRect(0, 168, W, H - 168);
    g.fillStyle = lerpC("#e8e2d0", "#3a3a40", d); for (let k = 0; k < 60; k++) g.fillRect((k * 41) % W, 170 + (k * 13) % 20, 2, 1);
    for (let k = 0; k < 14; k++) {
      const x = (k * 37 + (k % 3) * 9) % W, sw = 4 + (k % 3) * 2, sway = Math.sin(t * 0.8 + k) * 2;
      g.fillStyle = lerpC(k % 2 ? "#6a9a4a" : "#88b05a", "#14261e", d);
      g.beginPath(); g.moveTo(x, 172); g.lineTo(x + sway, 0); g.lineTo(x + sway + sw, 0); g.lineTo(x + sw, 172); g.fill();
      g.fillStyle = lerpC("#4a7a34", "#0c1a14", d); for (let y = 20 + (k * 13) % 30; y < 168; y += 34) g.fillRect(x + sway * (1 - y / 172) - 1, y, sw + 2, 2);
      g.fillStyle = lerpC("#5a8a3e", "#10201a", d); for (let y = 30 + (k * 17) % 40; y < 140; y += 46) { g.beginPath(); g.ellipse(x + sw + 8 + sway, y, 10, 3, 0.4, 0, 7); g.ellipse(x - 8 + sway, y + 10, 10, 3, -0.4, 0, 7); g.fill(); }
    }
    // 石燈籠
    g.fillStyle = lerpC("#9a968a", "#3a3a40", d); g.fillRect(186, 150, 8, 22); g.fillRect(178, 140, 24, 10); g.beginPath(); g.moveTo(174, 140); g.lineTo(190, 128); g.lineTo(206, 140); g.fill();
    if (d > 0.3) { g.fillStyle = "rgba(255,200,110," + d + ")"; g.fillRect(185, 142, 10, 6); }
  },
  snow: (g, e, W, H, t) => {
    const d = e.dark;
    g.fillStyle = lerpC("#b8c8d8", "#2a3450", d); g.beginPath(); g.moveTo(0, 150); g.lineTo(60, 80); g.lineTo(110, 140); g.lineTo(170, 70); g.lineTo(256, 150); g.lineTo(256, H); g.lineTo(0, H); g.fill();
    g.fillStyle = lerpC("#ffffff", "#c8d0e0", d); [[60, 80, 18], [170, 70, 22]].forEach(([x, y, w]) => { g.beginPath(); g.moveTo(x - w, y + w * 0.9); g.lineTo(x, y); g.lineTo(x + w, y + w * 0.9); g.lineTo(x + w * 0.4, y + w * 0.7); g.lineTo(x, y + w); g.lineTo(x - w * 0.4, y + w * 0.7); g.fill(); });
    g.fillStyle = lerpC("#f4f8fc", "#8a96b0", d); g.beginPath(); g.moveTo(0, H); g.lineTo(0, 165); g.quadraticCurveTo(128, 150, 256, 168); g.lineTo(W, H); g.fill();
    for (let k = 0; k < 9; k++) pine(g, 8 + k * 30 + (k % 2) * 6, 178 + (k % 3) * 4, 40 + (k % 3) * 10, lerpC("#2f5a44", "#0e1a20", d), lerpC("#ffffff", "#b0bccc", d));
    if (d > 0.3) { g.fillStyle = "rgba(255,210,130," + d + ")"; g.fillRect(120, 160, 4, 3); g.fillRect(127, 160, 4, 3); }
    g.fillStyle = "#fff";
    for (let k = 0; k < 70; k++) { const sp = 14 + (k % 5) * 6, fy = ((k * 37) % H + t * sp) % H, fx = ((k * 59) % W + Math.sin(t + k) * 6 + W) % W; g.globalAlpha = 0.6 + (k % 3) * 0.13; g.beginPath(); g.arc(fx, fy, 0.8 + (k % 3) * 0.5, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
};
function applyEnv(e) { V7.applyEnv(e, renderer); OUTSIDE.light(e, scene, V7.dimNow()); drawSky(e); }

/* ===== 房間主題 =====
   房間本身（牆、地板、家具、擺設）在 vinyl/<主題>.bin，這裡只有座位、走道和窗外 */
let THEME = "home";
// 每個主題：地板、牆、家具換色（舊色 → 新色）、窗外、火的顏色、要不要每張桌子都有隔板
const THEMES = {
  home: {}, cafe: {}, library: {}, study: { allBooth: true }, space: { sky: "space" }, school: {},
  konbini: { sky: "city", rain: true, skyAnim: true }, washitsu: { sky: "bamboo", skyAnim: true }, cabin: { sky: "forest", skyAnim: true },
  beach: { sky: "sea", skyAnim: true }, rooftop: { sky: "city", skyAnim: true }, lodge: { sky: "snow", skyAnim: true }
};
function T() { return THEMES[THEME] || THEMES.home; }


/* ===== 各主題的房間配置 =====
   家裡用原本的擺設；其他主題各自決定：座位怎麼排、哪些家具不要、多放哪些專屬家具、休息時能去哪裡做什麼 */
// 圓咖啡桌＋兩張椅子（椅子位置跟 cafeChairs 一樣）
const CAFE_CH = [[-0.6, 0.4], [0.55, -0.45]];
function cafeChairs(x, z) { return CAFE_CH.map(([a, b]) => ({ x: x + a, z: z + b, ry: Math.atan2(-a, -b), pose: "sitmug", seat: 0.45, in: true })); }

const R90 = Math.PI / 2, PI = Math.PI;
const LAYOUTS = {
  // 咖啡廳：拿掉電視、沙發和火爐，換成好幾張小圓桌
  cafe: {
    hide: ["tv", "sofa", "arm", "bean", "lamp", "fire"],
    seats: [
      { x: -1.5, z: -1.2, ry: 0.5 }, { x: 0.9, z: 0.7, ry: -0.35, booth: "plants" }, { x: 3.3, z: 0.0, ry: -0.9 },
      { x: -1.4, z: 2.4, ry: 0.25, booth: "plants" }, { x: 2.0, z: 3.0, ry: -0.5 }, { x: 0.2, z: -2.72, ry: PI }
    ],
    obst: [[-4.35, -0.35, -2.85, 1.15], [-4.15, 1.75, -2.65, 3.25]],
    spots: [...cafeChairs(-3.6, 0.4), ...cafeChairs(-3.4, 2.5), ...cafeChairs(5.6, 3.6)]
  },
  // 圖書館：一張長長的閱覽桌（兩排對坐），旁邊是書架和看書的單人沙發
  library: {
    hide: ["tv", "sofa", "bean", "cafeT", "board", "cat"],
    poses: { arm: "sitbook", love: "sitbook" },
    seats: [
      { x: -1.9, z: 1.0, ry: 0 }, { x: -0.7, z: 1.0, ry: 0 }, { x: 0.5, z: 1.0, ry: 0 },
      { x: -1.9, z: 2.78, ry: PI }, { x: -0.7, z: 2.78, ry: PI }, { x: 0.5, z: 2.78, ry: PI }
    ],
    obst: [[3.4, 0.15, 5.0, 0.65], [3.4, 2.15, 5.0, 2.65], [5.6, -1.0, 6.5, -0.1], [5.8, 1.2, 6.7, 2.1]],
    spots: [
      { x: 4.2, z: 1.1, ry: PI, pose: "book" }, { x: 4.2, z: 3.1, ry: PI, pose: "book" }, { x: 4.2, z: -0.3, ry: 0, pose: "book" },
      { x: 6.05, z: -0.55, ry: -0.6, pose: "sitbook", seat: 0.48, in: true }, { x: 6.25, z: 1.65, ry: -1.2, pose: "sitbook", seat: 0.48, in: true },
      { x: -2.2, z: -3.1, ry: PI, pose: "book" }
    ]
  },
  // 自習室：整齊的隔板座位，左邊是置物櫃和伸展區
  study: {
    hide: ["fire", "tv", "sofa", "arm", "love", "bean", "cafeT", "board", "cat", "lamp"],
    seats: [
      { x: -0.6, z: -0.2, ry: 0 }, { x: 1.0, z: -0.2, ry: 0 }, { x: 2.6, z: -0.2, ry: 0 },
      { x: -0.6, z: 2.2, ry: 0 }, { x: 1.0, z: 2.2, ry: 0 }, { x: 2.6, z: 2.2, ry: 0 }
    ],
    obst: [[-4.75, 0.7, -4.25, 3.8], [5.35, -3.65, 5.85, -3.15], [3.75, 4.15, 5.25, 4.65], [-3.55, -2.3, -2.85, -0.7], [-2.35, -2.3, -1.65, -0.7]],
    spots: [
      { x: -3.2, z: -1.4, ry: 0.5, pose: "yoga", in: true }, { x: -2.0, z: -1.4, ry: 0.6, pose: "exercise", in: true },
      { x: 5.6, z: -2.85, ry: PI, pose: "mug" }, { x: 4.15, z: 4.4, ry: 0, pose: "sofa", seat: 0.45, in: true }, { x: 4.85, z: 4.4, ry: 0, pose: "sofa", seat: 0.45, in: true },
      { x: 5.4, z: 1.2, ry: -0.6, pose: "squat" }, { x: -3.8, z: 4.6, ry: 0.4, pose: "stretch" }
    ]
  },
  // 太空艙：六個座位圍著中間的控制台，旁邊有跑步機和無重力區
  space: {
    hide: ["tv", "sofa", "arm", "love", "lamp", "bean", "cafeT", "board", "cat", "books"],
    seats: [0, 1, 2, 3, 4, 5].map((i) => { const a = PI / 6 + i * PI / 3; return { x: 1.3 + Math.sin(a) * 1.35, z: 1.5 + Math.cos(a) * 1.35, ry: a }; }),
    obst: [[0.75, 0.95, 1.85, 2.05], [-4.3, 1.1, -2.9, 1.8], [-4.3, 2.2, -2.9, 2.9]],
    spots: [
      { x: -3.6, z: 1.45, ry: -R90, pose: "run", in: true }, { x: -3.6, z: 2.55, ry: -R90, pose: "run", in: true },
      { x: 5.4, z: -0.6, ry: -0.8, pose: "float" }, { x: 5.8, z: 3.6, ry: -0.6, pose: "float" }, { x: 3.4, z: 5.0, ry: 0.3, pose: "float" },
      { x: 0.6, z: -3.0, ry: PI, pose: "gaze" }, { x: -3.6, z: -0.2, ry: -2.2, pose: "stretch" }
    ]
  },
  // 教室：三排兩列的課桌都朝著黑板，前面有講台，後面是體育角
  school: {
    hide: ["fire", "tv", "sofa", "arm", "love", "bean", "cafeT", "lamp", "cat"],
    seats: [
      { x: -1.4, z: 1.1, ry: -R90 }, { x: 0.2, z: 1.1, ry: -R90 }, { x: 1.8, z: 1.1, ry: -R90 },
      { x: -1.4, z: 2.9, ry: -R90 }, { x: 0.2, z: 2.9, ry: -R90 }, { x: 1.8, z: 2.9, ry: -R90 }
    ],
    obst: [[-4.1, 1.35, -3.3, 2.65]],
    spots: [
      { x: -4.25, z: 0.9, ry: -R90, pose: "chalk" }, { x: -4.25, z: 3.0, ry: -R90, pose: "chalk" },
      { x: 5.0, z: 0.8, ry: -0.7, pose: "exercise" }, { x: 5.8, z: 2.6, ry: -0.9, pose: "squat" }, { x: 4.4, z: 4.6, ry: -0.5, pose: "exercise" }
    ]
  },
  // 便利商店：窗邊的內用吧台、兩排貨架，還有幾張小桌
  konbini: {
    hide: ["fire", "tv", "sofa", "arm", "love", "bean", "lamp", "board", "cat", "books", "cafeT"],
    seats: [
      { x: -1.1, z: -2.66, ry: PI }, { x: 0.0, z: -2.66, ry: PI }, { x: 1.1, z: -2.66, ry: PI },
      { x: 2.8, z: 1.2, ry: -0.4 }, { x: 4.6, z: 2.6, ry: -0.7 }, { x: 1.2, z: 3.4, ry: 0.1 }
    ],
    obst: [[-2.2, -4, -0.98, -3.6], [-3.7, 0.25, -3.1, 2.95], [-2.2, 0.25, -1.6, 2.95]],
    spots: [
      { x: -2.65, z: 0.9, ry: -R90, pose: "snack" }, { x: -2.65, z: 2.3, ry: R90, pose: "book" },
      { x: -1.05, z: 1.6, ry: -R90, pose: "snack" }, { x: -4.2, z: 1.6, ry: R90, pose: "book" }
    ]
  },
  // 和室：書桌靠著牆和窗，中間是喝茶的矮桌，角落有打坐的坐墊和盆景
  washitsu: {
    hide: ["fire", "tv", "sofa", "arm", "love", "bean", "cafeT", "board", "lamp", "books", "snack"],
    seats: [
      { x: -1.5, z: -2.72, ry: PI }, { x: 0.2, z: -2.72, ry: PI },
      { x: -3.9, z: -0.8, ry: -R90 }, { x: -3.9, z: 0.9, ry: -R90 }, { x: -3.9, z: 2.6, ry: -R90 },
      { x: 5.0, z: 0.6, ry: R90 }
    ],
    obst: [[0.75, 0.95, 2.05, 2.25], [6.15, 1.75, 6.65, 2.25]],
    spots: [
      { x: 1.4, z: 0.75, ry: 0, pose: "tea", in: true }, { x: 1.4, z: 2.45, ry: PI, pose: "tea", in: true }, { x: 0.55, z: 1.6, ry: R90, pose: "tea", in: true }, { x: 2.25, z: 1.6, ry: -R90, pose: "tea", in: true },
      { x: 4.6, z: 3.6, ry: 0.6, pose: "zen" }, { x: 5.8, z: 4.4, ry: 0.6, pose: "zen" }, { x: 6.4, z: 2.6, ry: PI, pose: "gaze" }
    ]
  },
  // 森林木屋：留著火爐和沙發，書桌斜斜散開，有瑜伽墊和戶外伸展
  cabin: {
    hide: ["tv", "sofa", "bean", "cafeT", "board", "lamp"],
    poses: { arm: "sitmug", love: "sitmug" },
    seats: [
      { x: 0.2, z: -2.72, ry: PI }, { x: -1.0, z: 0.2, ry: -0.8 }, { x: 1.0, z: 1.4, ry: -0.2, booth: "plants" },
      { x: 3.2, z: 0.0, ry: 0.6 }, { x: 4.8, z: 1.9, ry: -1.0 }, { x: 2.4, z: 3.7, ry: 0.3 }
    ],
    obst: [[-3.95, 0.85, -3.3, 2.35]],
    spots: [
      { x: -3.6, z: 1.5, ry: 0.6, pose: "yoga", in: true }, { x: -3.6, z: 2.6, ry: 0.6, pose: "squat" },
      { x: 6.2, z: 4.6, ry: -0.6, pose: "exercise" }, { x: -3.85, z: -2.2, ry: -R90, pose: "warm" }
    ]
  },
  // 海邊露台：書桌面向大海，旁邊有躺椅、陽傘和跳舞的空地
  beach: {
    hide: ["fire", "tv", "sofa", "arm", "love", "lamp", "cat", "books", "board"],
    seats: [
      { x: -1.6, z: -1.2, ry: 0.78 }, { x: 0.2, z: -1.8, ry: 0.78 }, { x: 2.2, z: -1.6, ry: 0.78 },
      { x: -1.0, z: 1.4, ry: 0.78 }, { x: 1.0, z: 0.8, ry: 0.78 }, { x: 3.0, z: 0.6, ry: 0.78 }
    ],
    obst: [[-4.1, -1.9, -3.1, -0.5], [-4.1, 0.0, -3.1, 1.4], [-4.1, 1.9, -3.1, 3.3]],
    spots: [
      { x: -3.6, z: -1.2, ry: 0.9, pose: "lounge", in: true }, { x: -3.6, z: 0.7, ry: 0.9, pose: "lounge", in: true }, { x: -3.6, z: 2.6, ry: 0.9, pose: "lounge", in: true },
      { x: -2.2, z: 4.4, ry: 0.8, pose: "yoga" }, { x: 3.4, z: 4.4, ry: 0.4, pose: "dance" }, { x: 1.6, z: 4.8, ry: 0.2, pose: "dance" }, { x: 4.6, z: 1.6, ry: 0.8, pose: "exercise" }
    ]
  },
  // 頂樓天台：座位沿著邊散開，有望遠鏡看星星和運動區
  rooftop: {
    hide: ["tv", "sofa", "books", "cat", "lamp", "board", "arm"],
    seats: [
      { x: -3.4, z: 0.6, ry: 0.7 }, { x: -1.6, z: 1.8, ry: 0.4, booth: "plants" }, { x: 0.6, z: 0.4, ry: -0.2 },
      { x: 1.2, z: 2.8, ry: -0.5 }, { x: 3.4, z: 1.4, ry: -0.9 }, { x: 0.2, z: -2.72, ry: PI }
    ],
    obst: [[5.15, -1.95, 5.65, -1.45], [1.75, 4.95, 3.45, 5.45]],
    spots: [
      { x: 5.4, z: -1.15, ry: PI, pose: "gaze" }, { x: 4.4, z: 4.0, ry: -0.4, pose: "exercise" }, { x: 6.2, z: 4.0, ry: -0.8, pose: "squat" },
      { x: 2.2, z: 5.2, ry: 0, pose: "sofa", seat: 0.45, in: true }, { x: 3.0, z: 5.2, ry: 0, pose: "sofa", seat: 0.45, in: true }, { x: -1.2, z: 4.8, ry: 0.4, pose: "dance" }
    ]
  },
  // 雪山小屋：兩排書桌對著大窗看雪，沙發改成喝熱可可，門邊有長椅
  lodge: {
    hide: ["tv", "sofa", "bean", "cafeT", "board", "lamp"],
    poses: { love: "sitmug", arm: "sitmug" },
    seats: [
      { x: -1.4, z: -1.2, ry: PI }, { x: 0.2, z: -1.2, ry: PI }, { x: 1.8, z: -1.2, ry: PI },
      { x: -0.6, z: 1.4, ry: PI }, { x: 1.0, z: 1.4, ry: PI }, { x: 2.6, z: 1.4, ry: PI }
    ],
    obst: [[4.6, 2.9, 6.2, 3.9]],
    spots: [
      { x: 5.11, z: 3.2, ry: -0.6, pose: "sitmug", seat: 0.45, in: true }, { x: 5.69, z: 3.6, ry: -0.6, pose: "sitmug", seat: 0.45, in: true },
      { x: -3.85, z: -0.2, ry: -R90, pose: "warm" }, { x: 5.0, z: 0.6, ry: -0.7, pose: "squat" }, { x: -3.4, z: 1.8, ry: -R90, pose: "stretch" }
    ]
  }
};

/* ===== 各主題房間的小擺設 =====
   每間再多放一些符合場景的東西：obst 是放在地上的家具範圍，spots 是休息時可以去的新地方 */

const RICH = {
  cafe: {
    obst: [[6.25, 0.3, 6.95, 1.7], [-4.6, 4.9, -4.0, 5.5], [-4.75, 5.6, -4.05, 6.3]],
    spots: [{ x: 5.75, z: 1.0, ry: R90, pose: "snack" }]
  },
  library: {
    obst: [[-4.75, 0.7, -4.15, 1.7], [-4.75, 2.3, -4.25, 2.9], [5.5, 4.1, 6.3, 4.7], [6.5, -3.2, 7.0, -2.7]],
    spots: [{ x: 5.9, z: 5.1, ry: PI, pose: "book" }, { x: -3.8, z: 1.2, ry: -R90, pose: "book" }]
  },
  study: {
    obst: [[6.3, 0.9, 7.0, 2.1], [6.45, 2.6, 7.0, 3.4], [6.1, -0.9, 6.7, -0.3], [-4.4, 4.9, -3.6, 5.7]],
    spots: [{ x: 5.8, z: 1.5, ry: R90, pose: "stand" }]
  },
  space: {
    obst: [[-3.9, -3.9, -1.8, -3.25], [6.3, -1.0, 7.0, 0.1], [6.35, 2.6, 7.05, 3.6], [-4.6, 4.6, -3.8, 5.4]],
    spots: [{ x: -2.85, z: -2.85, ry: PI, pose: "stand" }, { x: 5.85, z: -0.45, ry: R90, pose: "gaze" }]
  },
  school: {
    obst: [[6.25, 3.3, 7.0, 4.2], [-4.75, -1.95, -4.15, -0.85], [6.2, 0.2, 7.0, 0.9], [-1.6, 5.5, 3.4, 6.1]],
    spots: [{ x: 5.75, z: 3.75, ry: R90, pose: "exercise" }, { x: -3.7, z: -1.4, ry: -R90, pose: "gaze" }]
  },
  konbini: {
    obst: [[6.25, -1.6, 7.0, -0.8], [5.6, 3.4, 7.0, 4.2], [4.25, 5.35, 4.75, 5.85], [-4.75, 4.4, -3.55, 4.9]],
    spots: [{ x: 5.85, z: -1.2, ry: R90, pose: "stand" }, { x: 6.3, z: 3.0, ry: PI, pose: "snack" }]
  },
  washitsu: {
    obst: [[6.3, -1.4, 7.0, -0.2], [-4.1, 4.5, -3.5, 5.1], [6.2, -3.3, 7.0, -2.6], [-1.6, 5.6, 0.0, 6.2]],
    spots: [{ x: -3.25, z: 4.8, ry: -R90, pose: "gaze" }]
  },
  cabin: {
    obst: [[6.3, 2.6, 7.0, 3.4], [6.2, 4.6, 7.0, 5.3], [-4.6, 4.6, -3.8, 5.4], [6.35, -0.9, 7.0, -0.1]],
    spots: [{ x: 5.85, z: 3.0, ry: R90, pose: "music" }, { x: -3.35, z: -0.0, ry: -1.8, pose: "warm" }]
  },
  beach: {
    obst: [[6.3, -1.1, 7.0, 0.3], [-1.2, 5.55, 1.2, 6.25], [6.3, 4.8, 7.0, 5.6], [4.45, 2.6, 5.05, 3.0], [-4.5, 4.1, -4.1, 4.5], [-4.5, 5.4, -4.1, 5.8]],
    spots: [{ x: 0.0, z: 5.9, ry: 0.3, pose: "lounge", in: true }, { x: 5.85, z: -0.4, ry: R90, pose: "stand" }]
  },
  rooftop: {
    obst: [[6.3, 0.0, 7.0, 0.9], [-4.1, 5.0, -3.1, 5.8], [5.9, 2.0, 7.0, 2.8], [-1.0, 5.9, 1.4, 6.3]],
    spots: [{ x: 5.85, z: 0.45, ry: R90, pose: "snack" }, { x: -3.6, z: 4.6, ry: PI, pose: "warm" }]
  },
  lodge: {
    obst: [[6.3, -1.2, 7.0, 0.2], [-4.3, 4.8, -3.3, 5.8], [6.3, 4.4, 7.0, 5.4], [-4.75, -0.2, -4.2, 0.5]],
    spots: [{ x: -3.0, z: 5.3, ry: -1.6, pose: "gaze" }, { x: 5.85, z: -0.5, ry: R90, pose: "stand" }]
  }
};

/* ===== 房間外面的景色 =====
   房間像一個放在戶外的模型：外面鋪一大片地面，再依主題擺樹、房子、海或星星，縮小時看得到 */

// 蓋房間：房間本身是一整塊，會動的東西（電視、唱片、音符、熱氣、火星）在這裡更新
function buildRoom() {
  const LH = (!CLASSIC && LAYOUTS[THEME] || {}).hide || [], has3 = (m) => LH.indexOf(m) < 0;
  skyCanvas = document.createElement("canvas"); skyCanvas.width = 512; skyCanvas.height = 384; skyCanvas.getContext("2d").scale(2, 2);
  skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace; skyMat = new THREE.MeshBasicMaterial({ map: skyTex });
  const tc = document.createElement("canvas"); tc.width = 128; tc.height = 96; tvTex = new THREE.CanvasTexture(tc); tvTex.colorSpace = THREE.SRGBColorSpace; tvTex.userData = { c: tc };
  V7.buildRoom(scene, skyTex, tvTex, renderer, env);
  record = V7.recordMesh(); scene.add(record); V7.signs(CLASSIC ? [] : SIGNS[THEME] ? SIGNS[THEME]() : []);
  const noteTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.font = "bold 48px serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("♪", 32, 34); return new THREE.CanvasTexture(c); })();
  if (has3("tv")) for (let i = 0; i < 4; i++) { const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, color: [0xff8a6a, 0x9cc8ff, 0xffd27a, 0xb8e08a][i], transparent: true, depthWrite: false })); n.scale.setScalar(0.24); n.userData = { ph: i / 4 }; n.raycast = () => {}; scene.add(n); notes.push(n); }
  // 桌椅已經在房間裡，這裡只放看不見的點擊範圍和桌上的東西
  SEATS.forEach((st, i) => {
    const d = new THREE.Group(); d.position.set(st.dx, 0, st.dz); d.rotation.y = st.ry; scene.add(d);
    const ch = new THREE.Group(); ch.position.set(st.x, 0, st.z); ch.rotation.y = st.ry; scene.add(ch);
    const hit = (w, h, dp, y, z, g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, dp), mat("#ffffff")); o.position.set(0, y, z); o.visible = false; g.add(o); };
    hit(1.2, 0.72, 0.66, 0.36, 0, d); if (st.booth || T().allBooth) hit(1.3, 1.1, 0.2, 0.55, 0.42, d); hit(0.5, 0.9, 0.5, 0.45, 0, ch);
    const prop = makeProp(""); d.add(prop); d.userData.seat = i; ch.userData.seat = i;
    seatProps[i] = { group: d, chair: ch, prop, act: "" };
  });
  embers = makeParticles(40, THEME === "space" ? 0x7ae4ff : 0xffa040, 0.06, () => new THREE.Vector3(-4.3 + Math.random() * 0.15, 0.45 + Math.random() * 0.4, -1.6 + (Math.random() - 0.5) * 0.5));
  dust = makeParticles(50, 0xfff1d0, 0.03, () => new THREE.Vector3(-0.8 + Math.random() * 2.4, 0.2 + Math.random() * 2.4, -3.6 + Math.random() * 2.6));
  steam = makeParticles(14, 0xffffff, 0.1, () => new THREE.Vector3(2.2 + (Math.random() - 0.5) * 0.06, 1.62, -3.6));
  [embers, dust, steam].forEach((p) => { p.pts.raycast = () => {}; }); embers.pts.visible = has3("fire");
}
function makeParticles(n, color, size, spawn) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), life = [];
  for (let i = 0; i < n; i++) { const p = spawn(); pos.set([p.x, p.y, p.z], i * 3); life.push(Math.random()); }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color, size, map: glowTexture(), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, m); scene.add(pts);
  return { pts, pos, life, spawn, n };
}

function lighting() { V7.lighting(scene, renderer); scene.fog = null; OUTSIDE.build(scene, THEME, V7.softBox); applyEnv(env); }

/* ===== 角色狀態 ===== */
function seatPos(i) { const s = SEATS[i]; return { x: s.x, z: s.z }; }
function pickSpot(id) {
  const freeSpots = SPOTS.map((s, i) => i).filter((i) => !reserved[i] || reserved[i] === id);
  const i = freeSpots[Math.floor(Math.random() * freeSpots.length)];
  Object.keys(reserved).forEach((k) => { if (reserved[k] === id) delete reserved[k]; });
  reserved[i] = id;
  return i;
}
const SIT_POSES = ["sofa", "pet", "sitmug", "sitbook"];
// 找一個做某些動作的空位置（運動、吃點心…），沒有就回 -1
function pickSpotPose(id, poses) {
  const ok = SPOTS.map((s, i) => i).filter((i) => poses.indexOf(SPOTS[i].pose) >= 0 && (!reserved[i] || reserved[i] === id));
  if (!ok.length) return -1;
  const i = ok[Math.floor(Math.random() * ok.length)];
  releaseSpot(id); reserved[i] = id; return i;
}
function releaseSpot(id) { Object.keys(reserved).forEach((k) => { if (reserved[k] === id) delete reserved[k]; }); }

function tagText(m) { return m.name; }
// 專注模式（勿擾）：名字前面一個玻璃感的靜音符號
const DND_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke-width="1.6"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
function addChar(m, seat) {
  const c = makeChar(m.look);
  scene.add(c.root);
  if (c.cat) { V7.fuse(c.cat, c.cat.userData); scene.add(c.cat); c.cat.updateMatrixWorld(true); c.cat.traverse((o) => { if (o.isMesh && o.castShadow) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() < 0.05) o.castShadow = false; } }); }
  c.root.userData.cid = m.id;
  const tag = document.createElement("div"); tag.className = "k3-tag" + (m.me ? " me" : "");
  tag.dnd = document.createElement("span"); tag.dnd.className = "k3-dnd"; tag.dnd.hidden = !m.dnd; tag.dnd.innerHTML = DND_SVG;
  tag.nm = document.createElement("span"); tag.nm.textContent = tagText(m); tag.ft = document.createElement("span"); tag.ft.className = "k3-ft"; tag.append(tag.dnd, tag.nm, tag.ft);
  tag.addEventListener("click", () => window.dispatchEvent(new CustomEvent("kaida3d-pick", { detail: { id: st.m.id } })));
  const bub = document.createElement("div"); bub.className = "k3-bubble"; bub.hidden = true;
  overlay.appendChild(tag); overlay.appendChild(bub);
  const st = { m, seat, c, tag, bub, lookKey: JSON.stringify(m.look || {}), mode: "sit", path: [], spot: -1, waitUntil: 0, pos: new THREE.Vector3(), ry: 0, t: Math.random() * 10 };
  if (m.up) { const si = pickSpot(m.id), s = SPOTS[si]; st.spot = si; st.pos.set(s.x, 0, s.z); st.ry = s.ry; st.mode = "idle"; st.waitUntil = performance.now() + 4000 + Math.random() * 6000; }
  else { const p = seatPos(seat); st.pos.set(p.x, 0, p.z); st.ry = SEATS[seat].ry; st.mode = "sit"; }
  chars[m.id] = st; placeOn(st);
  return st;
}
/* ===== 專注彩蛋：書桌時間累積到一個程度，人物身邊會多一點特效 =====
   30 分鐘：腳下一圈暖暖的光　1 小時：加上繞著飛的螢火蟲　2 小時：頭上浮一圈金色光環　3 小時：星星繞著轉、一閃一閃
   特效都是自己發光（不吃房間燈光），每個人只有幾個小網格，手機也跑得動 */
const AURA_MIN = [30, 60, 120, 180];
function auraTier(min) { let k = 0; while (k < AURA_MIN.length && min >= AURA_MIN[k]) k++; return k; }
let _auraTex = null;
function auraTex() {
  if (_auraTex) return _auraTex;
  const mk = (draw) => { const c = document.createElement("canvas"); c.width = c.height = 128; draw(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  _auraTex = {
    ring: mk((g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.5, "rgba(255,255,255,.12)"); r.addColorStop(0.78, "rgba(255,255,255,.85)"); r.addColorStop(0.86, "rgba(255,255,255,.5)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }),
    dot: mk((g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.7)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }),
    star: mk((g) => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 17 : 40; g.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); } g.closePath();
      g.fillStyle = "#fff"; g.shadowColor = "#fff"; g.shadowBlur = 10; g.lineJoin = "round"; g.strokeStyle = "#fff"; g.lineWidth = 7; g.stroke(); g.fill();
    })
  };
  return _auraTex;
}
function auraMat(map, color, opacity) { return new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); }
function auraSprite(map, color, size) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); s.raycast = () => {}; return s; }
function clearAura(st) {
  if (!st.aura) return;
  scene.remove(st.aura.g);
  st.aura.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });   // 貼圖是共用的，只丟網格和材質
  st.aura = null;
}
function setAura(st, tier) {
  if ((st.aura ? st.aura.tier : 0) === tier) return;
  const up = tier > (st.aura ? st.aura.tier : 0);
  clearAura(st); if (!tier) return;
  const X = auraTex(), g = new THREE.Group(), a = { tier, g, born: up ? performance.now() : 0, flies: [], stars: [], halo: null };
  const gold = tier >= 4 ? 0xffe9a8 : 0xffc870;
  a.ring = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), auraMat(X.ring, gold, 0.7)); a.ring.rotation.x = -Math.PI / 2; a.ring.position.y = 0.03; a.ring.renderOrder = 4; a.ring.raycast = () => {}; g.add(a.ring);
  if (tier >= 2) for (let i = 0; i < 6; i++) { const f = auraSprite(X.dot, i % 2 ? 0xfff0a0 : 0xd8ff9a, 0.17); f.userData = { ph: i * 1.047 + Math.random(), sp: 0.5 + Math.random() * 0.4, h: 0.5 + Math.random() * 0.9, r: 0.5 + Math.random() * 0.2 }; f.renderOrder = 5; g.add(f); a.flies.push(f); }
  if (tier >= 3) {
    const h = new THREE.Group();
    const tor = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd666, transparent: true, opacity: 0.95, depthWrite: false })); tor.rotation.x = Math.PI / 2; tor.raycast = () => {}; h.add(tor);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), auraMat(X.ring, 0xffc94a, 0.7)); gl.rotation.x = -Math.PI / 2; gl.raycast = () => {}; h.add(gl);
    h.renderOrder = 5; g.add(h); a.halo = h;
  }
  if (tier >= 4) {
    const cols = [0xfff2a6, 0xffc2e0, 0xa8e6ff, 0xfff2a6, 0xc9b8ff];
    for (let i = 0; i < 5; i++) { const s = auraSprite(X.star, cols[i], 0.2); s.userData = { ph: i * Math.PI * 2 / 5, tw: Math.random() * 6 }; s.renderOrder = 6; g.add(s); a.stars.push(s); }
    for (let i = 0; i < 4; i++) { const s = auraSprite(X.star, 0xffffff, 0.09); s.userData = { fall: Math.random(), x: (Math.random() - 0.5) * 0.9, z: (Math.random() - 0.5) * 0.9 }; s.renderOrder = 6; g.add(s); a.stars.push(s); }
  }
  scene.add(g); st.aura = a;
}
// 每一格跟著人移動；headY 是名牌的高度（頭頂再上面一點）
function tickAura(st, t, now, headY) {
  const a = st.aura; if (!a) return;
  a.g.position.set(st.pos.x, 0, st.pos.z);
  const pop = a.born ? Math.min(1, (now - a.born) / 900) : 1, ps = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.45 : 1;   // 剛升級時彈一下
  const br = 0.5 + Math.sin(t * 1.6 + st.t) * 0.5;
  a.ring.scale.setScalar((0.95 + br * 0.08) * ps); a.ring.material.opacity = 0.62 + br * 0.25;
  a.flies.forEach((f) => { const u = f.userData, k = t * u.sp + u.ph; f.position.set(Math.cos(k) * u.r, u.h + Math.sin(k * 1.7) * 0.18, Math.sin(k) * u.r); f.material.opacity = 0.45 + 0.55 * Math.max(0, Math.sin(t * 3 + u.ph * 2)); });
  if (a.halo) { a.halo.position.y = headY - 0.07 + Math.sin(t * 2) * 0.025; a.halo.rotation.y = t * 0.6; a.halo.scale.setScalar(ps); }
  a.stars.forEach((s) => {
    const u = s.userData;
    if (u.fall != null) { u.fall = (u.fall + 0.006) % 1; s.position.set(u.x, headY + 0.1 - u.fall * (headY + 0.1), u.z); s.material.opacity = Math.sin(u.fall * Math.PI) * 0.9; return; }
    const k = t * 0.7 + u.ph; s.position.set(Math.cos(k) * 0.55, headY - 0.45 + Math.sin(k * 2) * 0.12, Math.sin(k) * 0.55);
    const tw = 0.6 + 0.4 * Math.sin(t * 4 + u.tw); s.material.opacity = tw; s.scale.setScalar((0.16 + tw * 0.07) * ps); s.material.rotation = t * 0.8 + u.ph;
  });
}
function removeChar(id) {
  const st = chars[id]; if (!st) return;
  clearAura(st);
  scene.remove(st.c.root); if (st.c.cat) scene.remove(st.c.cat);
  st.tag.remove(); st.bub.remove(); releaseSpot(id);
  delete chars[id];
}

// 某人旁邊一個走得到的位置（離自己近的那一邊）
function nearSpot(tp, from) {
  let best = null, bd = 1e9;
  for (const r of [0.8, 1.05, 1.3]) {
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, x = tp.x + Math.sin(a) * r, z = tp.z + Math.cos(a) * r;
      const [c, rr] = cellOf(x, z); if (!free(c, rr)) continue;
      const d = Math.hypot(x - from.x, z - from.z); if (d < bd) { bd = d; best = { x, z }; }
    }
    if (best) return best;
  }
  return { x: tp.x, z: tp.z };
}
// 坐下和起身：先走到椅子旁邊（沙發走到前面），轉身背對椅子，坐上去，需要的話再轉正；起身倒過來做
const SIT_SET = { sofa: 1, sitmug: 1, sitbook: 1, lounge: 1, tea: 1, zen: 1 };
function seatRec(o, chair) {
  const p = o.pose, soft = !chair && (p === "sofa" || o.m === "arm" || o.m === "love" || o.m === "sofa" || o.m === "bean"), low = p === "tea" || p === "zen";
  const y = chair ? 0.44 : low ? 0.17 : p === "lounge" ? 0.34 : o.seat || 0.45, F = [0, 0.35, -0.35, 0.7, -0.7], D = [Math.PI / 2, -Math.PI / 2, 1.1, -1.1, 2.1, -2.1], B = [Math.PI, 2.6, -2.6];
  for (const [set, ds] of soft || p === "zen" ? [[F, [0.55, 0.65, 0.78]], [D, [0.6, 0.75]]] : low ? [[B, [0.5, 0.6]], [D, [0.5, 0.65]]] : [[D, [0.46, 0.56, 0.68]], [F, [0.6, 0.8]]])
    for (const d of ds) for (const a of set) { const x = o.x + Math.sin(o.ry + a) * d, z = o.z + Math.cos(o.ry + a) * d; if (free(...cellOf(x, z))) return { S: { x: o.x, z: o.z }, A: { x, z }, fa: low ? o.ry : o.ry + a, ry: o.ry, y, turn: low ? 0 : Math.abs(a) }; }
  return null;
}
const angTo = (from, to) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
// 有人坐著的位子；站起來走動的人（休息中）位子先空著，可以點
function seatTaken(i) { return Object.values(chars).some((st) => st.seat === i && !st.m.up); }
function walkTo(st, to, then) {
  st.treat = Math.random() < 0.6 ? "drink" : "eat";
  const sp = SPOTS[st.spot], next = then === "sit" ? seatRec(SEATS[st.seat], true) : then === "idle" && sp && SIT_SET[sp.pose] ? seatRec(sp) : null;
  const on = st.tr || st.on, from = on ? on.A : { x: st.pos.x, z: st.pos.z };
  st.path = findPath(from, next ? next.A : to); st.next = next;
  if (on) { st.tr = on; if (st.on) on.k = 1; on.dir = -1; st.on = null; }
  st.mode = "walk"; st.after = then;
}
// 直接擺在座位上（剛進房間、換衣服時）
function placeOn(st) { const sp = SPOTS[st.spot]; st.tr = st.next = null; st.on = st.mode === "sit" ? seatRec(SEATS[st.seat], true) : st.mode === "idle" && sp && SIT_SET[sp.pose] ? seatRec(sp) : null; }

function update(members) {
  lastList = members;
  if (!mounted || !built) return;
  const list = members.slice(0, 6), ids = {};
  // 座位隨機：用「id + 進房時間」算出想坐的位子，被坐走就往下一個空位；每次進房都不同，但每台手機看到的一樣
  const used = {}, seatOf = {};
  // 自己點桌子選的位子優先（同一個位子有兩個人選，先進房的拿到）
  list.forEach((m) => { const s = m.seat; if (s >= 0 && s < SEATS.length && !used[s]) { used[s] = 1; seatOf[m.id] = s; } });
  list.forEach((m) => {
    if (seatOf[m.id] != null) return;
    let h = 7; const key = m.id + ":" + (m.joined || 0);
    for (let k = 0; k < key.length; k++) h = (h * 31 + key.charCodeAt(k)) % 1000003;
    let si = h % SEATS.length; while (used[si]) si = (si + 1) % SEATS.length;
    used[si] = 1; seatOf[m.id] = si;
  });
  list.forEach((m) => {
    const i = seatOf[m.id];
    ids[m.id] = 1;
    let st = chars[m.id];
    const lk = JSON.stringify(m.look || {});
    if (st && st.lookKey !== lk) { const keep = { pos: st.pos.clone(), ry: st.ry, mode: st.mode, spot: st.spot }; removeChar(m.id); st = addChar(m, i); if (keep.mode !== "sit" || m.up) { st.pos.copy(keep.pos); st.ry = keep.ry; st.mode = keep.mode === "walk" ? "idle" : keep.mode; st.spot = keep.spot; if (keep.spot >= 0) reserved[keep.spot] = m.id; } placeOn(st); }
    if (!st) st = addChar(m, i);
    const wasUp = st.m.up;
    st.m = m; st.tag.nm.textContent = tagText(m); if (st.tag.dnd.hidden === !!m.dnd) st.tag.dnd.hidden = !m.dnd;
    if (!m.up) st.userGo = false;
    if (st.seat !== i) { st.seat = i; if (!m.up) { const p = seatPos(i); walkTo(st, p, "sit"); } }
    if (m.up && !wasUp) {
      // 起身：從椅子後面站起來，走去一個地方
      if (st.mode === "sit") st.pos.z -= 0.0;
      const si = pickSpot(m.id); st.spot = si; walkTo(st, SPOTS[si], "idle");
    } else if (!m.up && wasUp) {
      releaseSpot(m.id); st.spot = -1; walkTo(st, seatPos(st.seat), "sit");
    }
    st.bub.textContent = m.bubble || ""; st.bub.hidden = !m.bubble;
    // 說了快速對話就做對應的動作，做 3 秒
    if (m.emo && m.emoAt && m.emoAt !== st.emoAt) {
      st.emoAt = m.emoAt; st.emo = m.emo; st.emoT0 = performance.now();
      // 「有人要咖啡嗎」：走到咖啡機泡一杯，再端回座位
      if (m.emo === "coffee" && st.mode !== "walk" && st.mode !== "coffee") { st.emo = null; releaseSpot(m.id); st.spot = -1; walkTo(st, COFFEE_SPOT, "coffee"); }
      // 「我先喝口水」：不在座位上就先走回座位再喝
      else if (m.emo === "drink" && st.mode !== "sit" && st.mode !== "coffee") { st.emo = null; st.sip = true; releaseSpot(m.id); st.spot = -1; walkTo(st, seatPos(st.seat), "sit"); }
      // 「運動一下吧」「肚子好餓」：休息中就走去這間房能運動／吃東西的地方
      else if ((m.emo === "exercise" || m.emo === "hungry") && m.up && st.mode !== "coffee") {
        const si = pickSpotPose(m.id, m.emo === "exercise" ? ["exercise", "squat", "yoga", "run"] : ["snack", "mug", "sitmug"]);
        if (si >= 0) { st.emo = null; st.spot = si; walkTo(st, SPOTS[si], "idle"); }
      }
    }
  });
  // 聊天：走到對方旁邊，面向他站著；聊完照原本起身／坐著的狀態回去
  list.forEach((m) => {
    const st = chars[m.id]; if (!st) return;
    if (m.vis && m.visAt && m.visAt !== st.visAt && chars[m.vis] && m.vis !== m.id) {
      st.visAt = m.visAt; st.visTo = m.vis; st.emo = null; releaseSpot(m.id); st.spot = -1;
      walkTo(st, nearSpot(chars[m.vis].pos, st.pos), "chat");
    } else if (!m.vis && st.visTo) {
      st.visTo = null; st.visAt = 0;
      if (st.mode === "chat" || st.after === "chat") {
        if (m.up) { const si = pickSpot(m.id); st.spot = si; walkTo(st, SPOTS[si], "idle"); } else walkTo(st, seatPos(st.seat), "sit");
      }
    }
  });
  Object.keys(chars).forEach((id) => { if (!ids[id]) removeChar(id); });
  const me = list.find((m) => m.me);
  if (focusMe && me && chars[me.id]) {
    focusMe = false;
    const p = seatPos(chars[me.id].seat);
    zoomT = focusZoom; panT.set((p.x - target.x) * 0.92, 0, (p.z - target.z) * 0.92); // 幾乎置中（座位隨機，角落的位子也要看得到自己）；clampPan 會擋住不讓看到房間外面 clampPan();
    zoom = zoomT; panOff.copy(panT);
  }
  // 書桌上的東西：誰坐哪張桌子，那張桌子就放他的活動道具（座位是隨機的，要照 st.seat 找人）
  const atSeat = {}; list.forEach((m) => { const st = chars[m.id]; if (st) atSeat[st.seat] = m; });
  for (let i = 0; i < SEATS.length; i++) {
    const m = atSeat[i], act = m ? (ACTS3.indexOf(m.act) >= 0 ? m.act : "read") : "";
    const sp = seatProps[i];
    if (sp.act !== act) { sp.group.remove(sp.prop); sp.prop = V7.fuse(makeProp(act)); sp.group.add(sp.prop); sp.act = act; }
  }
}

/* ===== 每格動畫 ===== */
// 手：對準身體座標裡的一個點，手臂可以稍微伸長；f 是要套用幾成
const ARM_L = 0.29, DOWN = new THREE.Vector3(0, -1, 0), vA = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), eA = new THREE.Euler();
function aim(c, i, x, y, z, f) {
  const a = c.arms[i]; vA.set(x - (i ? 0.2 : -0.2), y - 0.36, z); const d = Math.max(0.05, vA.length()), k = Math.max(0.75, Math.min(1.75, d / ARM_L)); qA.setFromUnitVectors(DOWN, vA.divideScalar(d));
  if (f == null || f >= 1) { a.quaternion.copy(qA); a.len = k; } else { a.quaternion.slerp(qA, f); a.len += (k - a.len) * f; }
}
// 端著杯子（或點心），up 是送到嘴邊的程度
function sip(c, up) { aim(c, 1, 0.16 - up * 0.10, 0.39 + up * 0.18, 0.37 + up * 0.06); c.cup.tilt = c.cookie.tilt = -up * 0.95; c.head.rotation.x = -up * 0.18; }
// 每個姿勢擺好之後：動作之間平順接起來、手不伸進頭裡、手上的杯子保持直立
function finishPose(st, c, key, now) {
  const B = [c.legs[0], c.legs[1], c.torso, c.head, c.arms[0], c.arms[1]];
  if (!st.snap) st.snap = { q: B.map((o) => o.quaternion.clone()), l: [1, 1], y: c.hips.position.y, z: c.hips.position.z, bk: c.book.position.clone(), now: B.map((o) => o.quaternion.clone()), key, t0: -1e9, cur: [1, 1] };
  const P = st.snap; if (P.key !== key) { P.key = key; P.t0 = now; B.forEach((o, i) => P.q[i].copy(P.now[i])); P.l = P.cur.slice(); P.y = P.cy; P.z = P.cz; }
  const k = smooth((now - P.t0) / 280);
  if (k < 1) { B.forEach((o, i) => { qB.copy(P.q[i]).slerp(o.quaternion, k); o.quaternion.copy(qB); }); c.arms.forEach((a, i) => { a.len = P.l[i] + (a.len - P.l[i]) * k; }); if (!st.tr && st.mode !== "walk") { c.hips.position.y = P.y + (c.hips.position.y - P.y) * k; c.hips.position.z = P.z + (c.hips.position.z - P.z) * k; } }
  c.arms.forEach((a, i) => {
    const sx = i ? 0.2 : -0.2; vA.copy(DOWN).multiplyScalar(ARM_L * a.len).applyQuaternion(a.quaternion); let x = vA.x + sx, y = vA.y + 0.36, z = vA.z;
    const W = c.wide, dx = x / W, dy = (y - 0.72) / 0.40, dz = z / 0.41; let hit = false;
    if (dx * dx + dy * dy + dz * dz < 1) { hit = true; if (Math.abs(x) < 0.18 && z > 0.05) z = 0.41 * Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)); else x = (i ? 1 : -1) * W * Math.sqrt(Math.max(0.2, 1 - dy * dy - dz * dz)); }
    if (c.brim && y > 0.70 && Math.hypot(x, z) < W + 0.05) { hit = true; y = 0.70; }
    if (hit) aim(c, i, x, y, z);
    if (a.children[0]) a.children[0].scale.y = a.len;
  });
  const h = c.arms[1]; qA.copy(h.quaternion).invert();
  [c.cup, c.cookie].forEach((g) => { if (!g.visible) return; g.quaternion.copy(qA).multiply(qB.setFromEuler(eA.set(g.tilt || 0, 0, 0))); g.position.set(0.01, 0.05, 0.05).applyQuaternion(qA); g.position.y -= ARM_L * h.len; });
  B.forEach((o, i) => P.now[i].copy(o.quaternion)); P.cur[0] = c.arms[0].len; P.cur[1] = c.arms[1].len; P.cy = c.hips.position.y; P.cz = c.hips.position.z;
}
const tmpV = new THREE.Vector3();
let walkAll = false;
function farSpot(st) { for (let k = 0; k < 60; k++) { const c = Math.floor(Math.random() * GRID.cols), r = Math.floor(Math.random() * GRID.rows); if (!free(c, r)) continue; const p = centerOf(c, r); if (Math.hypot(p.x - st.pos.x, p.z - st.pos.z) > 3) return p; } return SPOTS[0]; }
function setWalkAll(on) {
  if (!!on === walkAll) return; walkAll = !!on;
  if (!walkAll) Object.values(chars).forEach((st) => { if (st.visTo) return; if (st.m.up) { const si = pickSpot(st.m.id); st.spot = si; walkTo(st, SPOTS[si], "idle"); } else walkTo(st, seatPos(st.seat), "sit"); });
}
const VIEW_YAW = 0.64;
function animChar(st, dt, now) {
  if (walkAll && !st.visTo && (st.mode !== "walk" || (!st.path.length && !st.tr) || st.after === "sit")) { releaseSpot(st.m.id); st.spot = -1; st.emo = null; st.carry = st.sip = false; st.resumeAt = 0; walkTo(st, farSpot(st), "idle"); }
  const c = st.c; st.t += dt;
  const s = st.t;
  if (st.mode === "walk") {
    const nxt = st.path[0];
    if (st.tr) {
      const o = st.tr; o.k = Math.max(0, Math.min(1, (o.k || 0) + o.dir * dt / (0.75 + (o.turn ? 0.35 : 0)))); const cut = o.turn ? 0.68 : 1, e = smooth(o.k / cut), w = smooth((o.k - cut) / (1 - cut + 1e-6));
      st.pos.x = o.A.x + (o.S.x - o.A.x) * e; st.pos.z = o.A.z + (o.S.z - o.A.z) * e; st.ry = o.fa + angTo(o.fa, o.ry) * (o.turn ? w : 0);
      if (o.dir < 0 && o.k <= 0) { st.tr = null; st.ry = o.fa; } else if (o.dir > 0 && o.k >= 1) { st.tr = null; st.on = o; st.next = null; st.ry = o.ry; }
    } else if (!nxt && st.next && !st.on) {
      const df = angTo(st.ry, st.next.fa); if (Math.abs(df) > 0.08) st.ry += Math.sign(df) * Math.min(Math.abs(df), dt * 7); else { st.ry = st.next.fa; st.tr = st.next; st.tr.k = 0; st.tr.dir = 1; }
    } else if (!nxt) {
      if (st.after === "sit") { const p = seatPos(st.seat); st.pos.set(p.x, 0, p.z); st.ry = SEATS[st.seat].ry; st.mode = "sit"; if (st.carry || st.sip) { st.carry = st.sip = false; st.emo = "drink"; st.emoT0 = now; if (st.m.up) st.resumeAt = now + 4000; } }
      else if (st.after === "chat") { st.mode = "chat"; if (st.m.me) window.dispatchEvent(new CustomEvent("kaida3d-arrive", { detail: { to: st.visTo } })); }
      else if (st.after === "coffee") { st.mode = "coffee"; st.ry = Math.PI; st.brewT0 = now; }
      else { const sp = SPOTS[st.spot] || { ry: st.ry }; st.mode = "idle"; st.arr = now; st.waitUntil = now + (st.userGo ? 1e9 : 6000 + Math.random() * 8000); }
    } else {
      const dx = nxt.x - st.pos.x, dz = nxt.z - st.pos.z, d = Math.hypot(dx, dz), sp = 1.15 * dt;
      if (d <= sp) { st.pos.x = nxt.x; st.pos.z = nxt.z; st.path.shift(); }
      else { st.pos.x += dx / d * sp; st.pos.z += dz / d * sp; }
      const want = Math.atan2(dx, dz);
      let diff = want - st.ry; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
      st.ry += diff * Math.min(1, dt * 10);
    }
  } else if (st.mode === "coffee" && now - st.brewT0 > BREW_MS) {
    st.carry = true;
    if (st.m.up) { const si = pickSpot(st.m.id); st.spot = si; walkTo(st, SPOTS[si], "idle"); } else walkTo(st, seatPos(st.seat), "sit");
  } else if (st.mode === "sit" && st.resumeAt && now > st.resumeAt) {
    // 休息中回座位喝完水，再起來走走
    st.resumeAt = 0;
    if (st.m.up) { const si = pickSpot(st.m.id); st.spot = si; walkTo(st, SPOTS[si], "idle"); }
  } else if (st.mode === "idle" && st.m.up && now > st.waitUntil) {
    const si = pickSpot(st.m.id); st.spot = si; walkTo(st, SPOTS[si], "idle");
  }
  if (st.mode === "chat" && chars[st.visTo]) {
    const tg = chars[st.visTo].pos; let diff = Math.atan2(tg.x - st.pos.x, tg.z - st.pos.z) - st.ry;
    while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    st.ry += diff * Math.min(1, dt * 6);
  }
  if (st.mode === "idle") { // 到了之後慢慢轉到該面對的方向；拿好東西就轉過來面對房間，手上的東西才不會被頭擋住
    const sp = SPOTS[st.spot]; if (sp) { let w = sp.ry; if ((sp.pose === "mug" || sp.pose === "snack" || sp.pose === "book") && now - (st.arr || -1e5) > 1700 && Math.cos(sp.ry - VIEW_YAW) < 0.35) w = VIEW_YAW + Math.max(-0.75, Math.min(0.75, angTo(VIEW_YAW, sp.ry) * 0.3)); const df = angTo(st.ry, w); st.ry += df * Math.min(1, dt * 7); }
  }
  c.root.position.copy(st.pos); c.root.rotation.y = st.ry;
  const pose0 = st.mode === "walk" && st.tr ? "trans" : st.mode === "walk" && !st.path.length ? "stand" : st.mode === "walk" ? "walk" : st.mode === "sit" ? "sit" : st.mode === "coffee" ? "brew" : (SPOTS[st.spot] ? SPOTS[st.spot].pose : "stand");
  const brewK = st.mode === "coffee" ? (now - st.brewT0) / BREW_MS : 0;
  if (st.carry && st.mode === "idle") st.carry = false;
  c.book.visible = pose0 === "book" || pose0 === "sitbook";
  c.cup.visible = (pose0 === "mug" && st.treat !== "eat") || pose0 === "sitmug" || (pose0 === "brew" && brewK > 0.55) || (pose0 === "walk" && !!st.carry);
  c.cookie.visible = pose0 === "snack" || (pose0 === "mug" && st.treat === "eat");
  const pose = pose0, sp = SPOTS[st.spot];
  let shut = false;
  c.hips.position.y = 0.36; c.hips.position.z = 0; c.torso.rotation.set(0, 0, 0); c.head.rotation.set(0, 0, 0);  // 每一幀都從站直開始，做完動作才不會歪
  c.legs.forEach((l) => l.rotation.set(0, 0, 0));
  c.arms.forEach((a, i) => { a.rotation.set(0, 0, (i ? 1 : -1) * 0.12); a.len = 1; a.far = null; });
  c.cup.tilt = c.cookie.tilt = 0; c.book.position.set(0, 0.35, 0.40);
  const breathe = Math.sin(s * 2) * 0.01;
  c.torso.position.y = breathe;
  if (pose === "trans") { // 坐上去：身體先抬過椅墊的邊，再往後坐好，腳跟著抬起來
    const o = st.tr, e = smooth(o.k / (o.turn ? 0.68 : 1)), top = Math.max(0.36, o.y) + (o.y > 0.3 ? 0.07 : 0), mid = Math.sin(e * Math.PI);
    c.hips.position.y = e < 0.45 ? 0.36 + (top - 0.36) * smooth(e / 0.45) : top + (o.y - top) * smooth((e - 0.45) / 0.55);
    c.legs.forEach((l, i) => { l.rotation.x = -1.45 * smooth((e - 0.12) / 0.7) + mid * (i ? 0.12 : -0.12); });
    c.torso.rotation.x = mid * 0.3; c.head.rotation.x = -mid * 0.12; c.arms.forEach((a, i) => { a.rotation.x = mid * 0.55 - e * 0.45; a.rotation.z = (i ? 1 : -1) * (0.12 + mid * 0.45); });
  } else if (pose === "walk") {
    const w = Math.sin(s * 9) * 0.6;
    c.legs[0].rotation.x = w; c.legs[1].rotation.x = -w;
    c.arms[0].rotation.x = -w * 0.7; c.arms[1].rotation.x = w * 0.7;
    c.hips.position.y = 0.36 + Math.abs(Math.cos(s * 9)) * 0.04;
    if (st.carry) aim(c, 1, 0.17, 0.36, 0.36);
  } else if (pose === "brew") {
    // 先按咖啡機、等一下，再把杯子拿起來
    if (brewK < 0.25) { c.arms[1].rotation.x = -1.6 + Math.sin(s * 10) * 0.12; c.arms[1].rotation.z = -0.1; }
    else if (brewK < 0.55) { c.head.rotation.y = Math.sin(s * 1.5) * 0.15; c.head.rotation.x = 0.12; c.arms[1].rotation.z = -0.25; }
    else sip(c, Math.max(0, Math.sin((brewK - 0.55) * 9)));
  } else if (pose === "sit" || pose === "sofa") {
    c.hips.position.y = pose === "sofa" ? ((SPOTS[st.spot] && SPOTS[st.spot].seat) || 0.5) : 0.44;
    c.legs.forEach((l) => { l.rotation.x = -1.45; });
    if (pose === "sit") {
      const act = st.m.act;
      c.hips.position.z = 0.02;
      c.torso.rotation.x = 0.12;
      const typing = act === "pc" || act === "code", writing = WRITE_ACTS.indexOf(act) >= 0;
      c.head.rotation.x = typing || act === "lesson" ? -0.08 : 0.02 + Math.sin(s * 0.8) * 0.03;
      c.arms[0].rotation.x = -1.15; c.arms[1].rotation.x = -1.15;
      c.arms[0].rotation.z = 0.35; c.arms[1].rotation.z = -0.35;
      if (writing) c.arms[1].rotation.x = -1.2 + Math.sin(s * (act === "calligraphy" ? 2.5 : 7)) * 0.08;
      if (act === "lesson" && Math.sin(s * 0.7) > 0.6) c.arms[0].rotation.x = -1.2 + Math.sin(s * 7) * 0.08;
      if (typing) { c.arms[0].rotation.x = -1.25 + Math.sin(s * 11) * 0.05; c.arms[1].rotation.x = -1.25 + Math.cos(s * 12) * 0.05; }
      if ((act === "read" || act === "novel" || act === "research") && Math.sin(s * 0.5) > 0.97) c.arms[1].rotation.x = -1.5;
      if (act === "music") { c.head.rotation.x = 0.2; c.head.rotation.z = Math.sin(s * 2) * 0.06; c.arms[1].rotation.x = -1.25; c.arms[1].rotation.z = 0.45; c.arms[0].rotation.x = -0.8 + Math.sin(s * 9) * 0.12; c.arms[0].rotation.z = 0.3; }
      if (act === "piano") { c.head.rotation.x = 0.22; c.head.rotation.z = Math.sin(s * 1.6) * 0.05; c.arms[0].rotation.x = -1.2 + Math.max(0, Math.sin(s * 6)) * 0.12; c.arms[1].rotation.x = -1.2 + Math.max(0, Math.sin(s * 6 + 2)) * 0.12; c.arms[0].rotation.z = 0.25 + Math.sin(s * 0.9) * 0.12; c.arms[1].rotation.z = -0.25 + Math.sin(s * 0.9) * 0.12; }
      if (act === "sing") { c.head.rotation.x = -0.05 + Math.sin(s * 1.2) * 0.04; c.arms[0].rotation.x = -0.6; c.arms[1].rotation.x = -1.7 + Math.sin(s * 1.5) * 0.15; c.arms[1].rotation.z = -0.5; }
      if (act === "craft") { c.arms[0].rotation.x = -1.2 + Math.sin(s * 6) * 0.08; c.arms[1].rotation.x = -1.2 - Math.sin(s * 6) * 0.08; c.arms[0].rotation.z = 0.45; c.arms[1].rotation.z = -0.45; }
    } else {
      c.head.rotation.y = Math.sin(s * 0.4) * 0.4; c.arms.forEach((a) => { a.rotation.x = -0.5; });
    }
  } else if (pose === "book") {
    // 捧著書，每隔幾秒翻一頁
    aim(c, 0, -0.19, 0.31, 0.38); aim(c, 1, 0.19, 0.31, 0.38);
    c.head.rotation.x = 0.16 + Math.sin(s * 0.6) * 0.04; c.head.rotation.y = Math.sin(s * 0.3) * 0.08;
    const ph = (s % 3.2) / 0.7;
    c.book.userData.page.rotation.z = ph < 1 ? Math.PI * (1 - Math.cos(ph * Math.PI)) / 2 : 0;
    if (ph < 1) aim(c, 1, 0.19 - 0.3 * smooth(ph), 0.31 + Math.sin(ph * Math.PI) * 0.12, 0.38);
  } else if (pose === "mug" || pose === "snack") {
    // 喝飲料或吃點心：手拿著，時不時送到嘴邊
    const cyc = s % 4, up = cyc < 1.2 ? Math.sin(cyc / 1.2 * Math.PI) : 0;
    sip(c, up); c.arms[0].rotation.x = -0.2;
    const eating = st.treat === "eat" || pose === "snack";
    if (eating) c.head.rotation.x = 0.05 + (up > 0.5 ? Math.sin(s * 14) * 0.05 : 0);
  } else if (pose === "pet") {
    c.hips.position.y = 0.26; c.torso.rotation.x = 0.5; c.head.rotation.x = 0.2;
    c.legs.forEach((l) => { l.rotation.x = -0.9; });
    c.arms[1].rotation.x = -1.2 + Math.sin(s * 3) * 0.25; c.arms[1].rotation.z = -0.2;
  } else if (pose === "music") {
    c.head.rotation.z = Math.sin(s * 7.5 / 2) * 0.15; c.torso.rotation.z = Math.sin(s * 7.5 / 2) * 0.05;
    c.arms[1].rotation.x = -1.1; c.arms[1].rotation.z = -0.3;
  } else if (pose === "stretch") {
    const k = (Math.sin(s * 0.8) + 1) / 2;
    [0, 1].forEach((i) => aim(c, i, (i ? 1 : -1) * (0.27 + Math.sin(k * Math.PI) * 0.24 + k * 0.27), 0.10 + k * 0.66, 0.02));
    c.torso.rotation.z = Math.sin(s * 0.4) * 0.12 * k;
  } else if (pose === "warm") {
    [0, 1].forEach((i) => aim(c, i, (i ? 1 : -1) * (0.36 + Math.sin(s * 3 + i) * 0.015), 0.40 + Math.sin(s * 3 + i) * 0.02, 0.30));
  } else if (pose === "sitmug" || pose === "sitbook") {
    // 坐著喝熱飲或看書
    c.hips.position.y = (sp && sp.seat) || 0.45; c.legs.forEach((l) => { l.rotation.x = -1.45; });
    if (pose === "sitmug") {
      const cyc = s % 4.5, up = cyc < 1.3 ? Math.sin(cyc / 1.3 * Math.PI) : 0;
      sip(c, up); c.arms[0].rotation.x = -0.5; c.head.rotation.y = up ? 0 : Math.sin(s * 0.4) * 0.3;
    } else {
      aim(c, 0, -0.19, 0.31, 0.38); aim(c, 1, 0.19, 0.31, 0.38);
      c.head.rotation.x = 0.16; const ph = (s % 3.6) / 0.7;
      c.book.userData.page.rotation.z = ph < 1 ? Math.PI * (1 - Math.cos(ph * Math.PI)) / 2 : 0;
    }
  } else if (pose === "exercise") {
    // 開合跳
    const k = Math.abs(Math.sin(s * 4.5));
    [0, 1].forEach((i) => aim(c, i, (i ? 1 : -1) * (0.27 + Math.sin(k * Math.PI) * 0.24 + k * 0.27), 0.10 + k * 0.62, 0.04));
    c.legs[0].rotation.z = -k * 0.3; c.legs[1].rotation.z = k * 0.3;
    c.hips.position.y = 0.36 + Math.abs(Math.cos(s * 4.5)) * 0.07;
  } else if (pose === "squat") {
    // 深蹲：屁股往後坐，手往前平舉
    const k = (1 - Math.cos(s * 2.6)) / 2, a = k * 1.1;
    c.legs.forEach((l) => { l.rotation.x = -a; });
    c.hips.position.y = 0.36 * Math.cos(a) + 0.01; c.hips.position.z = -Math.sin(a) * 0.3;
    c.torso.rotation.x = k * 0.45; c.arms.forEach((a2, i) => { a2.rotation.x = -1.5 * k; a2.rotation.z = (i ? 1 : -1) * 0.1; });
  } else if (pose === "yoga") {
    // 樹式：單腳站、雙手舉高，眼睛閉著
    const sw = Math.sin(s * 0.9) * 0.04;
    c.legs[1].rotation.z = 0.9; c.legs[1].rotation.x = -0.45;
    [0, 1].forEach((i) => aim(c, i, i ? 0.03 : -0.03, 0.34, 0.33)); c.torso.rotation.z = sw; shut = true; // 雙手合十
  } else if (pose === "run") {
    // 跑步機
    const w = Math.sin(s * 12) * 0.75;
    c.legs[0].rotation.x = w; c.legs[1].rotation.x = -w;
    c.arms[0].rotation.x = -0.6 - w * 0.6; c.arms[1].rotation.x = -0.6 + w * 0.6;
    c.hips.position.y = 0.36 + Math.abs(Math.cos(s * 12)) * 0.06; c.torso.rotation.x = 0.12;
  } else if (pose === "float") {
    // 無重力：飄在半空慢慢轉
    c.hips.position.y = 0.8 + Math.sin(s * 1.3) * 0.12;
    c.legs[0].rotation.x = -0.5 + Math.sin(s * 0.9) * 0.2; c.legs[1].rotation.x = -0.2 - Math.sin(s * 0.9) * 0.2;
    c.arms[0].rotation.z = -(1.0 + Math.sin(s * 1.1) * 0.3); c.arms[1].rotation.z = 1.0 + Math.cos(s * 1.1) * 0.3;
    c.torso.rotation.x = -0.15 + Math.sin(s * 0.7) * 0.1; c.torso.rotation.z = Math.sin(s * 0.5) * 0.15;
  } else if (pose === "lounge") {
    // 躺椅：往後躺，雙手枕在頭後面
    c.hips.position.y = 0.34; c.hips.position.z = -0.15; c.torso.rotation.x = -0.75; c.head.rotation.x = 0.35;
    c.legs.forEach((l) => { l.rotation.x = -1.35; });
    [0, 1].forEach((i) => aim(c, i, (i ? 1 : -1) * 0.47, 0.70, -0.12));
    shut = Math.sin(s * 0.3) > 0.2;
  } else if (pose === "tea" || pose === "zen") {
    // 坐在坐墊上：泡茶或打坐
    c.hips.position.y = 0.17; c.legs.forEach((l, i) => { l.rotation.x = -1.45; l.rotation.z = pose === "zen" ? (i ? 0.4 : -0.4) : 0; });
    if (pose === "zen") { c.arms.forEach((a, i) => { a.rotation.x = -0.55; a.rotation.z = (i ? -1 : 1) * 0.5; }); c.torso.position.y = Math.sin(s * 0.8) * 0.015; shut = true; }
    else { c.head.rotation.x = 0.3; c.arms[0].rotation.x = -1.0; c.arms[0].rotation.z = 0.3; c.arms[1].rotation.x = -1.1 + Math.sin(s * 14) * 0.06; c.arms[1].rotation.z = -0.2 + Math.sin(s * 14) * 0.12; }
  } else if (pose === "gaze") {
    // 湊近望遠鏡（或窗）看外面
    c.torso.rotation.x = 0.25; c.head.rotation.x = 0.05;
    [0, 1].forEach((i) => aim(c, i, (i ? 1 : -1) * 0.13, 0.56, 0.44));
    c.head.rotation.y = Math.sin(s * 0.3) * 0.1;
  } else if (pose === "chalk") {
    // 在黑板上寫字
    aim(c, 1, 0.42 + Math.sin(s * 2.5) * 0.08, 0.62 + Math.sin(s * 6) * 0.05, 0.34);
    c.arms[0].rotation.x = -0.9; c.head.rotation.x = -0.1; c.head.rotation.y = Math.sin(s * 2.5) * 0.12;
  } else if (pose === "dance") {
    const w = Math.sin(s * 5);
    c.arms[0].rotation.z = -(1.3 + w * 0.8); c.arms[1].rotation.z = 1.3 - w * 0.8;
    c.torso.rotation.z = w * 0.15; c.head.rotation.z = -w * 0.1;
    c.hips.position.y = 0.36 + Math.abs(Math.sin(s * 10)) * 0.04;
    c.legs[0].rotation.x = Math.max(0, w) * -0.4; c.legs[1].rotation.x = Math.max(0, -w) * -0.4;
  } else {
    c.head.rotation.y = Math.sin(s * 0.5) * 0.5;
    c.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (0.12 + Math.sin(s * 1.2) * 0.04); });
  }
  // 快速對話的動作，疊在原本的姿勢上
  const emoK = st.emo ? (now - st.emoT0) / 3000 : 2;
  if (emoK < 1) {
    const e = st.emo, f = Math.sin(Math.min(1, emoK * 6) * Math.PI / 2) * Math.min(1, (1 - emoK) * 6); // 淡入淡出
    const L = c.arms[0], R = c.arms[1], mix = (o, k, v) => { o[k] = o[k] + (v - o[k]) * f; }, to = (i, x, y, z) => aim(c, i, x, y, z, f), wing = (k) => [0, 1].forEach((i) => to(i, (i ? 1 : -1) * (0.27 + Math.sin(k * Math.PI) * 0.24 + k * 0.27), 0.10 + k * 0.62, 0.02));
    if (e === "cheer") { to(0, -0.54, 0.68 + Math.sin(s * 9) * 0.05, 0.04); to(1, 0.54, 0.68 + Math.sin(s * 9) * 0.05, 0.04); if (pose !== "sit") c.hips.position.y += Math.abs(Math.sin(s * 9)) * 0.06 * f; }
    else if (e === "fist") { to(1, 0.52, 0.60 + Math.sin(s * 10) * 0.10, 0.08); c.head.rotation.x -= 0.1 * f; }
    else if (e === "wave") { to(1, 0.57 + Math.sin(s * 12) * 0.08, 0.62 - Math.abs(Math.sin(s * 12)) * 0.03, 0.08); c.head.rotation.z = Math.sin(s * 3) * 0.08 * f; }
    else if (e === "yawn") { to(1, 0.04, 0.60, 0.42); c.head.rotation.x -= 0.18 * f; c.torso.rotation.z = Math.sin(s * 2) * 0.05 * f; c.eyes.forEach((ey) => { ey.scale.y = 1.25 * (1 - 0.85 * f); }); }
    else if (e === "nod") { c.head.rotation.x += Math.sin(s * 8) * 0.25 * f; }
    else if (e === "drink" || e === "coffee") { const up = e === "drink" ? Math.max(0, Math.sin(s * 2.4)) : 0; if (e === "drink") { to(1, 0.16 - up * 0.10, 0.39 + up * 0.18, 0.37 + up * 0.06); c.cup.tilt = -up * 0.95 * f; } else to(1, 0.24, 0.48, 0.42); c.cup.visible = c.cup.visible || f > 0.2; c.head.rotation.x -= up * 0.18 * f; }
    else if (e === "book") { c.book.position.set(0, 0.35 + 0.10 * f, 0.40 + 0.04 * f); to(0, -0.19, 0.42, 0.42); to(1, 0.19, 0.42, 0.42); c.book.visible = c.book.visible || f > 0.2; c.head.rotation.x -= 0.10 * f; }
    else if (e === "think") { to(0, -0.46, 0.72, 0.14); to(1, 0.46, 0.72, 0.14); c.head.rotation.y = Math.sin(s * 9) * 0.25 * f; }
    else if (e === "thumb") { to(1, 0.24, 0.44, 0.43); c.head.rotation.z = 0.12 * f; }
    else if (e === "bow") { c.torso.rotation.x += 0.55 * f * Math.max(0, Math.sin(emoK * Math.PI * 2)); mix(L.rotation, "z", -0.05); mix(R.rotation, "z", 0.05); }
    else if (e === "exercise") { const k = Math.abs(Math.sin(s * 5)); wing(k); if (pose !== "sit") c.hips.position.y += Math.abs(Math.cos(s * 5)) * 0.06 * f; }
    else if (e === "stretch") { to(0, -0.55, 0.68, 0.06); to(1, 0.55, 0.68, 0.06); c.torso.rotation.z += Math.sin(s * 1.6) * 0.12 * f; c.head.rotation.x -= 0.15 * f; shut = shut || f > 0.5; }
    else if (e === "clap") { const k = (Math.sin(s * 14) + 1) / 2; to(0, -0.15 + k * 0.12, 0.42, 0.41); to(1, 0.15 - k * 0.12, 0.42, 0.41); }
    else if (e === "dance") { const w = Math.sin(s * 5); mix(L.rotation, "x", 0); mix(R.rotation, "x", 0); mix(L.rotation, "z", -(1.3 + w * 0.8)); mix(R.rotation, "z", 1.3 - w * 0.8); c.torso.rotation.z += w * 0.15 * f; c.head.rotation.z = -w * 0.1 * f; }
    else if (e === "hungry") { mix(R.rotation, "x", -0.55); mix(R.rotation, "z", 0.55); mix(L.rotation, "x", -0.45); mix(L.rotation, "z", -0.45); c.head.rotation.z = 0.2 * f; c.head.rotation.x += 0.15 * f; c.torso.rotation.x += 0.12 * f; }
    else if (e === "breathe") { const k = (1 - Math.cos(emoK * Math.PI * 2)) / 2; wing(k); c.head.rotation.x -= 0.10 * k * f; shut = shut || f > 0.5; }
  }
  finishPose(st, c, pose0 + (emoK < 1 ? st.emo : ""), now);
  const blink = (s % 4.3) < 0.12 ? 0.15 : 1;
  if (!(emoK < 1 && st.emo === "yawn")) c.eyes.forEach((e) => { e.scale.y = shut ? 0.15 : 1.25 * blink; });
  // 小貓跟著
  if (c.cat) {
    // 坐著時待在椅子旁邊偏後面，不要鑽到桌腳裡；走路時跟在旁邊
    const sitting = st.mode === "sit";
    const off = tmpV.set(sitting ? 0.6 : 0.45, 0, sitting ? -0.32 : 0.1).applyAxisAngle(new THREE.Vector3(0, 1, 0), st.ry);
    let tx = st.pos.x + off.x, tz = st.pos.z + off.z;
    const P = c.cat, U = P.userData;
    if (U.seed == null) { let h = 7; for (let k = 0; k < st.m.id.length; k++) h = (h * 31 + st.m.id.charCodeAt(k)) % 997; U.seed = h; }
    // 每 6 秒換一個動作；每個人的寵物節奏錯開
    const segT = s + U.seed * 0.37, seg = Math.floor(segT / 6), segK = segT / 6 - seg;
    const cel = celebK((U.seed % 5) * 0.08);
    const sadP = U.pm === "sad";
    const act = cel >= 0 && st.mode !== "walk" ? "yay" : st.mode === "walk" ? "follow" : sadP ? "sad" : !petPlay ? "sleep" : PET_ACTS[(seg + U.seed) % PET_ACTS.length];
    let ry = st.ry, y = 0, rz = 0, wagF = 3, wagA = 0.5;
    if (act === "circle") {
      // 繞著主人跑一圈
      const a = segK * Math.PI * 2 + U.seed;
      tx = st.pos.x + Math.cos(a) * 0.55; tz = st.pos.z + Math.sin(a) * 0.55; ry = -a; y = Math.abs(Math.sin(s * 10)) * 0.04;
    } else if (act !== "follow" && act !== "sleep" && act !== "sad") {
      // 其他動作：在主人面前看著他
      const fr = tmpV.set(sitting ? 0.55 : 0.1, 0, sitting ? 0.25 : 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), st.ry);
      tx = st.pos.x + fr.x; tz = st.pos.z + fr.z; ry = Math.atan2(st.pos.x - P.position.x, st.pos.z - P.position.z);
      if (act === "hop") y = Math.max(0, Math.sin(s * 7)) * 0.16;
      else if (act === "spin") ry += segK * Math.PI * 4;
      else if (act === "wag") { rz = Math.sin(s * 8) * 0.12; wagF = 14; wagA = 0.8; }
      else if (act === "beg") { P.rotation.x = -0.35; y = 0.03; }
      else if (act === "yay") { const r = petYay(P, cel, s); y = r.y; ry += r.spin; rz = r.rz; U.yrx = r.rx; }
    }
    petJoy(P, act === "yay"); if (U.burst && act !== "yay") U.burst.visible = false;
    petSad(P, s + U.seed, act === "sad");
    if (act !== "beg") P.rotation.x = act === "yay" ? U.yrx || 0 : 0;
    if (act === "sleep") { wagF = 0.8; wagA = 0.15; }
    P.position.x += (tx - P.position.x) * Math.min(1, dt * (act === "circle" ? 6 : 2.5));
    P.position.z += (tz - P.position.z) * Math.min(1, dt * (act === "circle" ? 6 : 2.5));
    P.position.y = y; P.rotation.z = rz;
    let dr = ry - (U.ry != null ? U.ry : ry); dr = Math.atan2(Math.sin(dr), Math.cos(dr)); U.ry = (U.ry != null ? U.ry : ry) + dr * Math.min(1, dt * (act === "spin" ? 20 : 6));
    P.rotation.y = U.ry;
    if (act !== "yay" && act !== "sad") { U.tail.rotation.z = Math.sin(s * wagF) * wagA; U.tail.rotation.x = 0; }
    // 表情泡泡：每段開頭冒 2.5 秒；專注時偶爾打呼（難過時不冒泡，靠動作表現）
    const ik = act === "follow" || act === "sad" ? "" : act;
    const show = ik && (act === "yay" ? cel < 0.85 : act === "sleep" ? segK > 0.55 : segK < 0.42);
    U.icon.visible = !!show;
    if (show) { if (U.iconK !== ik) { U.icon.material.map = petIconTex(ik); U.icon.material.needsUpdate = true; U.iconK = ik; } U.icon.position.y = 0.66 + Math.sin(s * 4) * 0.02; }
    if (c.cat.userData.heart) c.cat.userData.heart.position.y = 0.46 + Math.sin(s * 3) * 0.03;
  }
}

function tickParticles(p, dt, fn) {
  for (let i = 0; i < p.n; i++) {
    p.life[i] += dt * fn.rate;
    if (p.life[i] > 1) { p.life[i] = 0; const v = p.spawn(); p.pos[i * 3] = v.x; p.pos[i * 3 + 1] = v.y; p.pos[i * 3 + 2] = v.z; }
    fn.move(p.pos, i * 3, dt, p.life[i]);
  }
  p.pts.geometry.attributes.position.needsUpdate = true;
}

let tvNext = 0;
function drawTV(t) {
  const c = tvTex.userData.c, g = c.getContext("2d"), W = c.width, H = c.height;
  const ch = Math.floor(t / 12) % 3;
  if (ch === 0) { // 小山與雲
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#8ec5e8"); sky.addColorStop(1, "#d8eef5"); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = "#ffe08a"; g.beginPath(); g.arc(100, 22, 10, 0, 7); g.fill();
    g.fillStyle = "#fff"; for (let i = 0; i < 3; i++) { const x = ((t * 8 + i * 50) % (W + 40)) - 20; g.beginPath(); g.arc(x, 20 + i * 9, 8, 0, 7); g.arc(x + 9, 18 + i * 9, 10, 0, 7); g.arc(x + 19, 21 + i * 9, 7, 0, 7); g.fill(); }
    g.fillStyle = "#8fae7a"; g.beginPath(); g.moveTo(0, H); g.quadraticCurveTo(35, 40, 70, H); g.fill(); g.fillStyle = "#7b9c68"; g.beginPath(); g.moveTo(40, H); g.quadraticCurveTo(90, 50, 140, H); g.fill();
  } else if (ch === 1) { // 魚缸
    g.fillStyle = "#3f7f9a"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#e0c08a"; g.fillRect(0, H - 12, W, 12);
    [["#ffb347", 0], ["#e7a6a8", 2.1], ["#ffe08a", 4.2]].forEach(([col, ph]) => {
      const x = W / 2 + Math.sin(t * 0.6 + ph) * 44, y = 35 + Math.sin(t * 0.9 + ph) * 18, dir = Math.cos(t * 0.6 + ph) > 0 ? 1 : -1;
      g.fillStyle = col; g.beginPath(); g.ellipse(x, y, 9, 6, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(x - 8 * dir, y); g.lineTo(x - 15 * dir, y - 5); g.lineTo(x - 15 * dir, y + 5); g.fill();
    });
    g.fillStyle = "rgba(255,255,255,.6)"; for (let i = 0; i < 5; i++) { const y = H - ((t * 20 + i * 19) % H); g.beginPath(); g.arc(20 + i * 22 + Math.sin(t + i) * 3, y, 2, 0, 7); g.fill(); }
  } else { // 下雨的窗
    g.fillStyle = "#5b6b7e"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#ffd27a"; for (let i = 0; i < 6; i++) g.fillRect(10 + i * 20, 50 + (i % 3) * 6, 8, 10);
    g.strokeStyle = "rgba(220,235,255,.7)"; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i < 26; i++) { const x = (i * 13 + t * 30) % W, y = (i * 29 + t * 90) % H; g.moveTo(x, y); g.lineTo(x - 2, y + 7); } g.stroke();
  }
  g.fillStyle = "rgba(0,0,0,.08)"; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  tvTex.needsUpdate = true;
}

// 點地板的漣漪：兩圈往外擴散、慢慢變淡，表示要走到這裡
const ripples = [];
function ripple(sc, x, z) {
  for (let k = 0; k < 2; k++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.1, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.renderOrder = 3; sc.add(m);
    ripples.push({ m, sc, t: -k * 0.18 });
  }
}
function tickRipples(dt) {
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i]; r.t += dt; const p = Math.max(0, r.t / 0.75);
    r.m.visible = r.t >= 0; r.m.scale.setScalar(1 + p * 2.6); r.m.material.opacity = 0.9 * (1 - p);
    if (p >= 1) { r.sc.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); ripples.splice(i, 1); }
  }
}
function frame() {
  raf = requestAnimationFrame(frame);
  step();
}
function step() {
  if (document.hidden || !built) return;
  // 房間畫面沒顯示時（例如暫離）不畫圖，但人物照樣走動，回來時才看得到他慢慢走回座位
  if (!container.offsetParent) { const d0 = Math.min(0.05, clock.getDelta()), n0 = performance.now(); Object.values(chars).forEach((st) => animChar(st, d0, n0)); return; }
  const dt = Math.min(0.05, clock.getDelta()), now = performance.now(), t = now / 1000;
  tickRipples(dt); V7.sit(chars); V7.tick(t, camera, chars); OUTSIDE.tick(t, dt);
  tickParticles(embers, dt, { rate: 0.6, move: (a, i, d) => { a[i + 1] += d * 0.9; a[i] += d * 0.15; a[i + 2] += Math.sin(t * 3 + i) * d * 0.2; } });
  tickParticles(dust, dt, { rate: 0.05, move: (a, i, d) => { a[i] += Math.sin(t * 0.3 + i) * d * 0.05; a[i + 1] += Math.cos(t * 0.2 + i) * d * 0.04; } });
  tickParticles(steam, dt, { rate: 0.5, move: (a, i, d, l) => { a[i + 1] += d * 0.35; a[i] += Math.sin(t * 2 + i) * d * 0.05; } });
  steam.pts.material.opacity = 0.45;
  if (now > tvNext) { drawTV(t); tvNext = now + 120; }
  record.rotation.y -= dt * 3.5;
  notes.forEach((n) => { const l = (t * 0.25 + n.userData.ph) % 1; n.position.set(-4.5 + l * 0.5 + Math.sin(l * 9 + n.userData.ph * 6) * 0.12, 1.15 + l * 1.3, 1.45 - n.userData.ph * 0.3); n.material.opacity = Math.sin(l * Math.PI) * 0.9; });
  if (now > envNext) { env = envAt(hourNow()); applyEnv(env); envNext = now + 20000; }
  else if (T().skyAnim && now > skyNext) { drawSky(env); skyNext = now + 80; }
  Object.values(chars).forEach((st) => animChar(st, dt, now));
  // 鏡頭：慢慢晃動
  zoom += (zoomT - zoom) * Math.min(1, dt * 10); panOff.lerp(panT, Math.min(1, dt * 10));
  const yy = yaw + dragYaw + Math.sin(t * 0.12) * 0.05, pp = pitch + dragPitch;
  const r = camR * zoom, tg = tmpT.copy(target).add(panOff);
  camera.position.set(tg.x + Math.sin(yy) * Math.cos(pp) * r, tg.y + Math.sin(pp) * r, tg.z + Math.cos(yy) * Math.cos(pp) * r);
  camera.lookAt(tg);
  V7.pace(renderer, now);
  renderer.render(scene, camera);
  // 名牌與對話泡泡
  const w = rsW, h = rsH;
  Object.values(chars).forEach((st) => {
    const sp0 = st.mode === "idle" && SPOTS[st.spot], sp0p = sp0 && sp0.pose, sitting = st.mode === "sit" || SIT_POSES.indexOf(sp0p) >= 0;
    const headY = sp0p === "float" ? 2.15 : sp0p === "tea" || sp0p === "zen" || sp0p === "lounge" ? 1.32 : sitting ? 1.62 : 1.72;
    tickAura(st, t, now, headY);
    tmpV.set(st.pos.x, headY, st.pos.z).project(camera);
    const x = (tmpV.x * 0.5 + 0.5) * w, y = (-tmpV.y * 0.5 + 0.5) * h;
    st.tag.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) translate(-50%,-100%)";
    st.bub.style.transform = "translate(" + x.toFixed(1) + "px," + (y - 22).toFixed(1) + "px) translate(-50%,-100%)";
  });
}

function clampYaw(v) { return Math.max(-0.55, Math.min(0.55, v)); }
function panBy(px, py) {
  const dx = px * 0.012 * zoomT, dy = py * 0.012 * zoomT, yy = yaw + dragYaw;
  panT.x -= Math.cos(yy) * dx + Math.sin(yy) * dy; panT.z -= -Math.sin(yy) * dx + Math.cos(yy) * dy;
  clampPan();
}
function setZoom(z) { zoomT = Math.max(0.4, Math.min(1.45, z)); if (zoomT >= 0.95) panT.multiplyScalar(0); clampPan(); }
function clampPan() { const k = Math.max(0, 1 - zoomT) * 9; panT.x = Math.max(-k, Math.min(k, panT.x)); panT.z = Math.max(-k, Math.min(k, panT.z)); panT.y = 0; }
let rsW = 0, rsH = 0;
function resize(e, later) {
  const w = container.clientWidth, h = container.clientHeight;
  if (!w || !h || (w === rsW && h === rsH)) return;
  rsW = w; rsH = h; renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // 直式手機畫面比較高：保持左右看得到整間房，上下多看到房間外面
  const a = w / h;
  camera.fov = a < 1.2 ? 2 * Math.atan(Math.tan(19 * Math.PI / 180) * Math.min(1, 0.92 / a)) * 180 / Math.PI : 32;
  camera.updateProjectionMatrix();
  if (built && !later) renderer.render(scene, camera);
}

let resizeObs = null; // 換容器（登入畫面 ↔ 房間）時要改看新容器的大小，不然畫面會被拉扁
function mount(el) {
  if (mounted) { if (el !== container) { el.appendChild(renderer.domElement); el.appendChild(overlay); if (resizeObs) { resizeObs.disconnect(); resizeObs.observe(el); } container = el; resize(); } return true; }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  } catch (e) { return false; }
  container = el;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = "k3-canvas"; V7.guard(renderer);
  el.appendChild(renderer.domElement);
  overlay = document.createElement("div"); overlay.className = "k3-overlay"; el.appendChild(overlay);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  clock = new THREE.Clock();
  if (window.ResizeObserver) { resizeObs = new ResizeObserver(() => resize()); resizeObs.observe(el); } else window.addEventListener("resize", resize);
  resize();
  // 拖曳轉視角
  let drag = null;
  el.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, yaw: dragYaw, pitch: dragPitch, pan: e.button === 2 || e.shiftKey }; });
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  // 點人物看狀態
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  el.addEventListener("pointerup", (e) => {
    if (!drag || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const roots = Object.values(chars).map((st) => st.c.root);
    const hit = ray.intersectObjects(roots, true)[0];
    let id = null;
    if (hit) { let o = hit.object; while (o && !o.userData.cid) o = o.parent; id = o && o.userData.cid; }
    if (!id) { // 點得不準時，找畫面上最近的人
      let best = 1e9; Object.values(chars).forEach((st) => { tmpV.set(st.pos.x, 0.9, st.pos.z).project(camera); const d = Math.hypot(tmpV.x - ndc.x, tmpV.y - ndc.y); if (d < best && d < 0.12) { best = d; id = st.m.id; } });
    }
    if (id) { window.dispatchEvent(new CustomEvent("kaida3d-pick", { detail: { id } })); return; }
    // 起身後：點家具就走過去做對應的事（沙發坐、書櫃拿書…），點地板就走到那裡；點桌椅還是照舊問要不要坐回去
    // 點到哪個座位：射線碰到桌椅（前面被盆栽、隔板擋住也算），沒碰到就找畫面上離手指最近的空位
    const seatHit = ray.intersectObjects(seatProps.flatMap((sp) => [sp.group, sp.chair]), true)[0];
    let si = -1;
    if (seatHit) { let o = seatHit.object; while (o && o.userData.seat == null) o = o.parent; si = o ? o.userData.seat : -1; }
    if (si < 0) { let bd = 0.1; SEATS.forEach((sp, i) => { if (!seatProps[i]) return; tmpV.set(sp.x, 0.55, sp.z).project(camera); const d = Math.hypot(tmpV.x - ndc.x, tmpV.y - ndc.y); if (d < bd && !seatTaken(i)) { bd = d; si = i; } }); }
    const me = Object.values(chars).find((st) => st.m.me);
    if (me && me.m.up && !me.m.away && me.mode !== "chat" && si < 0) {
      // 頭頂上的吊燈、燈串不算：只看手搆得到的高度
      const hits = ray.intersectObjects(scene.children, true).filter((h) => { if (h.point.y > 1.8 || !h.object.isMesh) return false; let o = h.object; while (o) { if (o.userData.cid || o.userData.outline) return false; o = o.parent; } return h.object.visible; });
      const hit = hits[0];
      // 點到書桌或椅子：交給下面的「坐下」按鈕
      {
        let best = -1;
        if (hit && hit.point.y > 0.05) { let bd = 1.4; SPOTS.forEach((sp, i) => { if (reserved[i] && reserved[i] !== me.m.id) return; const d = Math.hypot(sp.x - hit.point.x, sp.z - hit.point.z); if (d < bd) { bd = d; best = i; } }); }
        const fl = new THREE.Vector3(), onFloor = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), fl);
        if (best >= 0 || onFloor) {
          releaseSpot(me.m.id); me.userGo = true; me.emo = null;
          if (best >= 0) { reserved[best] = me.m.id; me.spot = best; walkTo(me, SPOTS[best], "idle"); ripple(scene, SPOTS[best].x, SPOTS[best].z); }
          else { const [c0, r0] = cellOf(fl.x, fl.z), [c1, r1] = nearestFree(c0, r0), ok = c0 === c1 && r0 === r1 && Math.abs(fl.x - centerOf(c0, r0).x) <= GRID.cell && Math.abs(fl.z - centerOf(c0, r0).z) <= GRID.cell; me.spot = -1; const tg = ok ? { x: fl.x, z: fl.z } : centerOf(c1, r1); walkTo(me, tg, "idle"); ripple(scene, tg.x, tg.z); }
          return;
        }
      }
    }
    // 點到空的桌子或椅子：問要不要坐過去
    const taken = seatTaken(si);
    window.dispatchEvent(new CustomEvent("kaida3d-seat", { detail: { seat: si >= 0 && !taken ? si : -1, x: e.clientX - r.left, y: e.clientY - r.top } }));
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag || pinch) return;
    if (drag.pan) { panBy(e.clientX - drag.px, e.clientY - drag.py); drag.px = e.clientX; drag.py = e.clientY; return; }
    // 單指或滑鼠拖曳一律轉視角，放大時也一樣
    dragYaw = clampYaw(drag.yaw - (e.clientX - drag.x) * 0.005);
    dragPitch = Math.max(-0.28, Math.min(0.32, drag.pitch + (e.clientY - drag.y) * 0.004));
  });
  // 縮放：滾輪、兩指、雙擊還原
  el.addEventListener("wheel", (e) => { e.preventDefault(); setZoom(zoomT * Math.exp(e.deltaY * 0.0015)); }, { passive: false });
  let pinch = null;
  const tdist = (ts) => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  const tang = (ts) => Math.atan2(ts[1].clientY - ts[0].clientY, ts[1].clientX - ts[0].clientX);
  const tmid = (ts) => ({ x: (ts[0].clientX + ts[1].clientX) / 2, y: (ts[0].clientY + ts[1].clientY) / 2 });
  // 兩指：開合縮放、扭轉旋轉、一起移動平移，可以同時做
  el.addEventListener("touchstart", (e) => { if (e.touches.length === 2) { pinch = { d: tdist(e.touches), z: zoomT, a: tang(e.touches), yaw: dragYaw, m: tmid(e.touches) }; drag = null; } }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    setZoom(pinch.z * pinch.d / Math.max(20, tdist(e.touches)));
    let da = tang(e.touches) - pinch.a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    dragYaw = clampYaw(pinch.yaw - da);
    const m = tmid(e.touches); panBy(m.x - pinch.m.x, m.y - pinch.m.y); pinch.m = m;
  }, { passive: false });
  el.addEventListener("touchend", (e) => { if (e.touches.length < 2) pinch = null; });
  el.addEventListener("dblclick", () => { setZoom(ZOOM0); panT.set(0, 0, 0); });
  window.addEventListener("pointerup", () => { drag = null; });
  mounted = true;
  frame(); enterRoom();
  return true;
}

// 換主題：先把新房間下載好、解開，再清掉舊的重蓋；角色在 update 時重新放回去。
// want 是要去的房間，THEME 是現在蓋好的房間。外面用 kaida3d-room 事件（load、ready、fail）知道進度
let lastList = null, built = false, busyKey = "", tries = 0, retryT = 0;
const want = { theme: "home", classic: false }, keyOf = (w) => w.theme + (w.classic ? "+" : "");
const isReady = () => built && keyOf(want) === THEME + (CLASSIC ? "+" : "");
const tell = (state, k) => window.dispatchEvent(new CustomEvent("kaida3d-room", { detail: { state, k: k || 0, theme: want.theme } }));
function setTheme(name) { want.theme = THEMES[name] ? name : "home"; enterRoom(); }
function setClassic(on) { want.classic = !!on; enterRoom(); }
async function enterRoom() {
  const key = keyOf(want); if (!mounted || busyKey === key) return;
  clearTimeout(retryT);
  if (isReady()) { busyKey = ""; return; }
  busyKey = key; tell("load");
  try {
    const ok = await V7.enter(want.theme, want.classic, (k) => { if (busyKey === key) tell("load", k); });
    if (!ok || busyKey !== key) return;
    THEME = want.theme; CLASSIC = want.classic; built = true; rebuild(); rsW = 0; resize(null, true); step(); tries = 0; busyKey = ""; tell("ready");   // 先把每個人擺到位子上再畫第一格
  } catch (e) {
    if (busyKey !== key) return;
    console.warn(e); busyKey = "";
    if (++tries < 4) retryT = setTimeout(enterRoom, tries * 1500); else { tries = 0; retryT = setTimeout(enterRoom, 20000); tell("fail"); }
  }
}
window.addEventListener("online", () => { if (!isReady()) enterRoom(); });
function rebuild() {
  Object.keys(chars).forEach((id) => removeChar(id)); chars = {}; reserved = {};
  scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material && o.material.map; if (m && m.isCanvasTexture) m.dispose(); });   // 舊房間的網格和招牌貼圖還給手機；人已經先移走了，公仔的網格是共用的不能清
  while (scene.children.length) scene.remove(scene.children[0]);
  notes = []; seatProps = [];
  applyLayout(); buildRoom(); lighting(); envNext = 0; focusMe = true;
  if (lastList) update(lastList);
}
// 名牌下面的專注時間，index 每秒傳進來 { id: "00:25:13" }
// 名牌下面的書桌時間（「1:05」這種字），順便看累積了多久，決定專注彩蛋
function times(map) {
  Object.keys(chars).forEach((id) => {
    const st = chars[id], v = map[id] || ""; if (st.tag.ft.textContent !== v) st.tag.ft.textContent = v;
    const mm = /^(\d+):(\d\d)$/.exec(v); setAura(st, mm ? auraTier(+mm[1] * 60 + +mm[2]) : 0);
  });
}
// 世界座標在畫面上的位置；me() 回報自己的角色在做什麼（測試用）
function proj(x, y, z) { const v = new THREE.Vector3(x, y, z).project(camera), r = renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }
// 自己的角色正在走動、離開座位或做動作（對話、喝咖啡…）：座位專注時間先暫停
function meBusy() { const st = Object.values(chars).find((c) => c.m.me); if (!st) return false; return st.mode !== "sit" || !!(st.emo && performance.now() - st.emoT0 < 3000); }
function meState() { const st = Object.values(chars).find((c) => c.m.me); return st ? { mode: st.mode, spot: st.spot, pose: SPOTS[st.spot] ? SPOTS[st.spot].pose : "", x: +st.pos.x.toFixed(2), z: +st.pos.z.toFixed(2) } : null; }
window.KaidaScene3D = { walkAll: setWalkAll, viewNow: () => focusZoom, pace: V7.PC, seats: () => SEATS.map((s) => ({ x: s.x, z: s.z })), proj, meState, meBusy, spots: () => SPOTS.map((s) => ({ x: s.x, z: s.z, pose: s.pose, m: s.m || "" })), times, mount, update, findPath, setTheme, setClassic, themes: Object.keys(THEMES), ready: isReady, shown: () => built, setBreak: (b) => { petPlay = !!b; }, celebrate: petCelebrate, setHour: (h) => { hourOverride = h; envNext = 0; }, cam: (r, y, p) => { camR = r; yaw = y; pitch = p; }, zoom: (z) => { setZoom(z); zoom = zoomT; }, focus: () => { focusMe = true; if (lastList) update(lastList); }, view: (z) => { focusZoom = z; focusMe = true; if (lastList) update(lastList); } };
window.dispatchEvent(new Event("kaida3d-ready"));
export { makeChar, makePet, mat, box, cyl, sph, cap, envAt, petCelebrate, celebK, petYay, petJoy, petSad, PET_LOOK };
