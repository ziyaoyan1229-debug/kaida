/* 房間外面的景色：房間像一個放在戶外的模型，外面鋪一大片地面，再依主題擺樹、房子、海或星星，縮小時看得到。
   所有東西併成一個網格、一次畫完；光線跟著真的時間變，晚上路燈、窗戶和營火會亮。 */
import * as THREE from "./vendor/three.module.min.js";
import GLOW from "./glow.js?v=20261228sh";

const OUT = { home: "garden", school: "garden", cafe: "street", library: "street", study: "street", konbini: "street", rooftop: "city", washitsu: "zen", cabin: "forest", lodge: "snow", beach: "beach", space: "space" };
const CX = 1.4, CZ = 1.5, Y0 = -0.21, SPAN = 48;   // 房間中心、地面高度、地面貼圖涵蓋幾公尺
const KIND = { solid: 0, ground: 1, tower: 2, water: 3, light: 4, flame: 5 };
const PI = Math.PI;
function rnd(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; }
/* 房間四周隨機的位置，避開房間本身；tall 是高的東西，不放在鏡頭正前方擋住房間 */
function around(n, seed, r0, r1, tall) {
  const R = rnd(seed), out = []; let guard = 0;
  while (out.length < n && guard++ < n * 30) {
    const a = R() * PI * 2, r = r0 + R() * (r1 - r0), x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
    if (x > -6.2 && x < 9 && z > -5.2 && z < 8.2) continue;
    if (tall) { const f = (x - CX) * 0.6 + (z - CZ) * 0.8, s = Math.abs((x - CX) * 0.8 - (z - CZ) * 0.6); if (f > 6 && f < 16 && s < 5.5) continue; }
    out.push([x, z, R()]);
  }
  return out;
}

/* ---------- 形狀：都是圓角的，跟房間裡的東西同一種手感 ---------- */
const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
/* 圓角的錐狀樹葉層：底邊往內收，尖端是圓的 */
const skirt = (r, h, n) => { const p = []; for (let i = 0; i <= 2; i++) { const a = -PI / 2 + i / 2 * PI * 0.62; p.push([r - 0.09 * r + Math.cos(a) * 0.09 * r, 0.1 * r + Math.sin(a) * 0.1 * r]); } for (let i = 1; i <= 3; i++) { const k = i / 4; p.push([r * 0.94 * (1 - k) * (1 + 0.16 * Math.sin(k * PI)) + 0.05 * r * k, 0.1 * r + h * k]); } p.push([0.07 * r, h * 0.94], [0.001, h]); return lathe([[0.001, 0.02], ...p], n || 12); };
const drum = (r0, r1, h, n, b) => { b = Math.min(b == null ? 0.25 * Math.min(r0, r1) : b, h / 2); return lathe([[0.001, 0], [r1 - b, 0], [r1 - b * 0.3, b * 0.3], [r1, b], [r0, h - b], [r0 - b * 0.3, h - b * 0.3], [r0 - b, h], [0.001, h]], n || 12); };
const ball = (a, b) => new THREE.SphereGeometry(1, a || 14, b || 10);
const S = {};
const shape = (k, f) => S[k] || (S[k] = f());

/* 把零件一個一個加進同一個大網格 */
function maker(softBox) {
  const P = [], N = [], K = [], M = [], W = [], I = [], halos = [], m4 = new THREE.Matrix4(), m3 = new THREE.Matrix3(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), c = new THREE.Color(), stack = [new THREE.Matrix4()];
  /* o：r 旋轉、s 縮放、kind 種類、sway 隨風擺動幾公分、glow 晚上多亮、halo 晚上那圈光暈的半徑、top 上面的顏色（漸層） */
  function add(g, color, x, y, z, o) {
    o = o || {}; const s = o.s == null ? [1, 1, 1] : typeof o.s === "number" ? [o.s, o.s, o.s] : o.s, r = o.r || [0, 0, 0];
    m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(r[0], r[1], r[2])), new THREE.Vector3(...s)).premultiply(stack[stack.length - 1]); m3.getNormalMatrix(m4); if (o.halo) halos.push([new THREE.Vector3().setFromMatrixPosition(m4), o.kind === KIND.flame ? "#ff8a35" : "#ffc06a", o.halo, 0, 0.55, o.kind === KIND.flame ? 1 : 0]);
    const a = g.attributes.position, n = g.attributes.normal, b = P.length / 3; c.set(color); const c0 = [c.r, c.g, c.b], c1 = o.top ? (c.set(o.top), [c.r, c.g, c.b]) : c0; g.computeBoundingBox(); const lo = g.boundingBox.min.y, hi = g.boundingBox.max.y;
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i); const k = o.top ? (v.y - lo) / (hi - lo || 1) : 0, w = o.sway ? (o.sway === true ? 1 : o.sway) : 0; if (o.uv) W.push(...o.uv(v, n, i)); else W.push(0, 0);
      v.applyMatrix4(m4); P.push(v.x, v.y, v.z); K.push(...[0, 1, 2].map((j) => Math.sqrt(c0[j] + (c1[j] - c0[j]) * k) * 255)); K.push(255);
      v.fromBufferAttribute(n, i).applyMatrix3(m3).normalize(); N.push(v.x * 127, v.y * 127, v.z * 127, 0); M.push(o.kind || 0, w * 60, (o.glow || 0) * 100, (o.seed || 0) * 255);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + b); else for (let i = 0; i < a.count; i++) I.push(b + i);
  }
  const api = {
    halos, add, at(x, y, z, ry, s, f) { m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, ry || 0, 0)), new THREE.Vector3(s, s, s)).premultiply(stack[stack.length - 1]); stack.push(m4.clone()); f(); stack.pop(); },
    box: (w, h, d, color, x, y, z, o) => add(softBox(w, h, d, (o && o.R) || 0.04), color, x, y, z, o),
    ball: (r, color, x, y, z, o) => add(shape("ball" + ((o && o.n) || 14), () => ball((o && o.n) || 14, Math.round(((o && o.n) || 14) * 0.72))), color, x, y, z, Object.assign({}, o, { s: (Array.isArray(r) ? r : [r, r, r]) })),
    drum: (r0, r1, h, color, x, y, z, o) => add(shape(["drum", r0, r1, h, (o && o.n) || 12].join(), () => drum(r0, r1, h, (o && o.n) || 12)), color, x, y, z, o),
    mesh(mat) {
      const g = new THREE.BufferGeometry(), A = (n, a, k, nn) => g.setAttribute(n, new THREE.BufferAttribute(a, k, nn));
      A("position", new Float32Array(P), 3); A("normal", new Int8Array(N), 4, true); A("col", new Uint8Array(K), 4, true); A("opt", new Uint8Array(M), 4); A("wuv", new Float32Array(W), 2); g.setIndex(new THREE.BufferAttribute(P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1));
      const o = new THREE.Mesh(g, mat); o.raycast = () => {}; return o;
    }
  };
  return api;
}

/* ---------- 樹、路燈、大樓 ---------- */
const LEAF = ["#86b85a", "#6da04c", "#a3c966"];
function roundTree(m, x, z, s, leaf, seed) {
  m.at(x, Y0, z, seed * 6, s, () => {
    m.drum(0.11, 0.17, 1.25, "#8a5c3a", 0, 0, 0);
    [[0, 1.62, 0, 0.74], [0.42, 1.36, 0.2, 0.5], [-0.38, 1.42, -0.12, 0.54], [0.05, 1.3, -0.42, 0.46], [-0.08, 1.38, 0.42, 0.47], [0.2, 2.02, -0.08, 0.42]].forEach(([a, b, c, r]) => m.ball([r, r * 0.92, r], leaf, a, b, c, { sway: 1, n: 12 }));
  });
}
function pineTree(m, x, z, s, leaf, snow, seed) {
  m.at(x, Y0, z, seed * 6, s, () => {
    m.drum(0.1, 0.15, 0.6, "#6b4630", 0, 0, 0, { n: 8 });
    [[0.92, 1.05, 0.36], [0.72, 0.95, 0.96], [0.5, 0.86, 1.52]].forEach(([r, h, y], i) => {
      m.add(shape("skirt" + i, () => skirt(r, h, 11)), leaf, 0, y, 0, { sway: 0.5 });
      if (snow) m.add(shape("snow" + i, () => skirt(r * 0.7, h * 0.62, 11)), "#f4f8fc", 0, y + h * 0.42, 0, { sway: 0.5 });
    });
  });
}
function tower(m, x, z, w, d, h, color, seed, y) {
  const g = new THREE.BoxGeometry(w, h, d), uv = (v, n, i) => [Math.abs(n.getX(i)) > 0.5 ? v.z + d / 2 : v.x + w / 2, Math.abs(n.getY(i)) > 0.5 ? -9 : v.y + h / 2];
  m.add(g, color, x, y + h / 2, z, { kind: KIND.tower, seed, uv });
  m.box(w + 0.16, 0.28, d + 0.16, color, x, y + h + 0.1, z, { R: 0.1 }); if (seed > 0.4) m.box(w * 0.3, 0.7, d * 0.3, "#c9c4bb", x - w * 0.15, y + h + 0.5, z + d * 0.1, { R: 0.08 });
}
const TREAD = "#f4efe4";

/* ---------- 每一種景：畫地面（g，單位公尺，原點是房間中心）和擺東西 ---------- */
const soft = (g, x, z, rx, rz, a, rot) => { g.save(); g.translate(x - CX, z - CZ); if (rot) g.rotate(rot); g.scale(rx, rz); const r = g.createRadialGradient(0, 0, 0.15, 0, 0, 1); r.addColorStop(0, `rgba(30,22,40,${a})`); r.addColorStop(1, "rgba(30,22,40,0)"); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); };
const rect = (g, x, z, w, d, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x - CX - w / 2, z - CZ - d / 2, w, d, Math.min(w, d) * 0.12); g.fill(); };
/* 顏色深淺的大斑點，地面才不會像一張色紙 */
const mottle = (g, seed, cols, n, r0, r1) => { const R = rnd(seed); for (let i = 0; i < n; i++) { const x = (R() - 0.5) * SPAN, z = (R() - 0.5) * SPAN, r = r0 + R() * (r1 - r0); g.fillStyle = cols[i % cols.length]; g.globalAlpha = 0.16 + R() * 0.12; g.beginPath(); g.ellipse(x, z, r, r * (0.6 + R() * 0.4), R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; };
const treeShadow = (g, list, k) => list.forEach(([x, z, r]) => soft(g, x + 0.25, z + 0.15, k + r * 0.6, k + r * 0.6, 0.42));

const SCENES = {
  garden: {   // 草地、步道、花、圍籬、樹
    base: "#93bd62",
    build(m, g) {
      mottle(g, 3, ["#a9cd72", "#7fab52", "#b7d57e"], 90, 1.2, 4);
      const trees = around(26, 11, 9, 24, true), flowers = around(46, 5, 8, 18).filter(([x]) => Math.abs(x - 4) > 1.5);
      g.fillStyle = "#dcc69c"; g.beginPath(); g.moveTo(4 - CX - 1.1, 7 - CZ); g.bezierCurveTo(4 - CX - 1.3, 12 - CZ, 4 - CX - 0.4, 18 - CZ, 4 - CX - 1.2, 30); g.lineTo(4 - CX + 1.2, 30); g.bezierCurveTo(4 - CX + 1.8, 18 - CZ, 4 - CX + 0.9, 12 - CZ, 4 - CX + 1.1, 7 - CZ); g.fill();
      for (let i = 0; i < 9; i++) { g.fillStyle = "#efdfbe"; g.beginPath(); g.ellipse(4 - CX + (i % 2 ? 0.34 : -0.3), 7.8 - CZ + i * 1.35, 0.55, 0.42, i, 0, 7); g.fill(); }
      treeShadow(g, trees, 1.5);
      trees.forEach(([x, z, r], i) => { if (Math.abs(x - 4) < 1.8 && z > 6) x += 3; i % 3 ? roundTree(m, x, z, 0.9 + r * 0.8, LEAF[i % 3], r) : pineTree(m, x, z, 1 + r * 0.6, "#5f9150", false, r); });
      flowers.forEach(([x, z, r], i) => { soft(g, x, z, 0.4, 0.4, 0.3); m.ball([0.26, 0.17, 0.26], "#6da04c", x, Y0 + 0.08, z, { n: 10 }); [[0, 0], [0.16, 0.07], [-0.12, 0.13]].forEach(([a, b], k) => m.ball(0.085 + r * 0.03, ["#ee7f8c", "#f8cc55", "#fff8ee", "#c793e4"][(i + k) % 4], x + a, Y0 + 0.24 - k * 0.03, z + b, { n: 8, sway: 0.4 })); });
      for (let i = 0; i < 26; i++) { const x = -7 + i * 0.75; if (Math.abs(x - 4) < 1.2) continue; soft(g, x, 9.65, 0.3, 0.22, 0.25); m.box(0.16, 0.72, 0.07, TREAD, x, Y0 + 0.36, 9.6, { R: 0.035 }); }
      [[-2.1, 9.8], [8.5, 6.4]].forEach(([x, w]) => [0.24, 0.5].forEach((y) => m.box(w, 0.08, 0.05, TREAD, x, Y0 + y, 9.56, { R: 0.03 })));
    }
  },
  street: {   // 兩條馬路、斑馬線、路燈、行道樹、對街的房子
    base: "#aaa9a6",
    build(m, g, th) {
      g.strokeStyle = "rgba(90,88,96,.22)"; g.lineWidth = 0.035; for (let i = -24; i <= 24; i += 1.2) { g.beginPath(); g.moveTo(i, -24); g.lineTo(i, 24); g.moveTo(-24, i); g.lineTo(24, i); g.stroke(); } mottle(g, 8, ["#b9b5ae", "#9a9a9e"], 60, 1, 3);
      const road = "#5a5d68", kerb = "#d4cfc4"; rect(g, 1.4, 13, 90, 6.7, kerb); rect(g, 14, 1.5, 6.7, 90, kerb); rect(g, 1.4, 13, 90, 6, road); rect(g, 14, 1.5, 6, 90, road);
      for (let i = -10; i < 12; i++) { if (Math.abs(i * 3 - 14) > 3.6 && Math.abs(i * 3 - 12.2) > 2.6) rect(g, i * 3, 13, 1.3, 0.17, TREAD); if (Math.abs(i * 3 - 13) > 3.6) rect(g, 14, i * 3, 0.17, 1.3, TREAD); }
      for (let k = 0; k < 6; k++) rect(g, 13 - 5.6 + k * 0.62 - 0.6, 13, 0.4, 4.6, TREAD);
      [[9.5, 9.2], [9.5, -3], [3, 9.2], [-4, 9.2], [9.5, 4]].forEach(([x, z]) => {
        soft(g, x, z, 0.5, 0.5, 0.45); m.drum(0.13, 0.19, 0.3, "#4a4652", x, Y0, z); m.drum(0.045, 0.06, 2.9, "#4a4652", x, Y0 + 0.2, z, { n: 8 }); m.ball(0.09, "#4a4652", x, Y0 + 3.12, z, { n: 10 });
        m.box(0.62, 0.075, 0.075, "#4a4652", x - 0.27, Y0 + 3.08, z, { R: 0.035 }); m.drum(0.07, 0.24, 0.2, "#4a4652", x - 0.52, Y0 + 2.86, z, { n: 14 }); m.ball([0.15, 0.13, 0.15], "#fff0c4", x - 0.52, Y0 + 2.85, z, { kind: KIND.light, glow: 1, halo: 1.7 });
        m.lamps.push([x - 0.52, z]);
      });
      const trees = around(16, 23, 9.5, 16, true).filter(([x, z]) => Math.abs(z - 13) > 3.9 && Math.abs(x - 14) > 3.9); treeShadow(g, trees, 1.2);
      trees.forEach(([x, z, r]) => { m.box(1.1, 0.16, 1.1, "#c9b79c", x, Y0 + 0.06, z, { R: 0.05 }); roundTree(m, x, z, 0.8 + r * 0.5, LEAF[Math.floor(r * 3) % 3], r); });
      [[-2, 20, 6, 4, 6, "#e0c4a2"], [6, 20, 5, 4, 9, "#b4c4d2"], [13, 21, 5, 5, 5, "#ecd6b4"], [22, 14, 4, 6, 8, "#d9b796"], [22, 4, 5, 6, 11, "#a9bccb"], [21, -6, 5, 5, 7, "#e2c6b2"], [-12, 18, 6, 5, 12, "#c2b4cc"]].forEach(([x, z, w, d, h, c], i) => { soft(g, x, z, w * 0.72, d * 0.8, 0.5); tower(m, x, z, w, d, h, c, (i * 0.37 + (th === "konbini" ? 0.1 : 0)) % 1, Y0); });
    }
  },
  city: {   // 頂樓：房子蓋在大樓頂上，四周是更高或更矮的大樓
    base: "#5f6472", ground: -8,
    build(m, g) {
      for (let i = -24; i <= 24; i += 8) { rect(g, CX + i + 3, CZ, 2.4, 60, "#474b58"); rect(g, CX, CZ + i + 3, 60, 2.4, "#474b58"); for (let k = -20; k < 22; k += 2) { rect(g, CX + i + 3, CZ + k, 0.12, 0.8, "#d8d2c4"); rect(g, CX + k, CZ + i + 3, 0.8, 0.12, "#d8d2c4"); } }
      tower(m, CX, CZ, 13.4, 11.6, 7.5, "#a39a94", 0.2, -8); m.box(15.6, 0.3, 14, "#b3aca4", CX + 0.4, Y0 - 0.17, CZ + 0.5, { R: 0.08 });
      m.box(15.6, 0.55, 0.26, "#c8c0b6", CX + 0.4, Y0 + 0.2, 8.4, { R: 0.08 }); m.box(0.26, 0.55, 14, "#c8c0b6", 9.5, Y0 + 0.2, CZ + 0.5, { R: 0.08 });
      const R = rnd(3); for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2, r = 18 + R() * 12, x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r, h = 4 + R() * 9 + (Math.sin(a + 0.9) < -0.2 ? 6 : 0), w = 3 + R() * 2.4, d = 3 + R() * 2.4; soft(g, x, z, w * 0.8, d * 0.8, 0.5); tower(m, x, z, w, d, h, ["#8b8fa8", "#a79aa6", "#76809c", "#b8a49a"][i % 4], R(), -8); }
      m.at(8.6, Y0, -3.4, 0, 0.8, () => { m.drum(0.9, 0.9, 1.5, "#aeb6bd", 0, 1.1, 0, { n: 24 }); m.drum(0.1, 0.96, 0.4, "#98a1a9", 0, 2.55, 0, { n: 24 }); [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]].forEach(([a, b]) => m.box(0.1, 1.2, 0.1, "#5a5f68", a, 0.6, b)); });
      [[8.8, 1.6], [8.8, 3.4]].forEach(([x, z]) => { m.box(0.8, 0.6, 1.1, "#d6d2ca", x, Y0 + 0.32, z, { R: 0.08 }); m.drum(0.3, 0.3, 0.06, "#8d9298", x, Y0 + 0.62, z, { n: 18 }); });
    }
  },
  zen: {   // 枯山水：耙過的砂、石頭、竹林、石燈籠、小池塘
    base: "#e0d8bf",
    build(m, g) {
      mottle(g, 6, ["#ece5cf", "#d2c9ae"], 50, 1.5, 4); g.strokeStyle = "rgba(150,138,108,.5)"; g.lineWidth = 0.07;
      const rocks = [[10, 9, 0.9], [12, 3, 0.6], [-7, 10, 0.8], [6, 12, 0.5]];
      for (let i = 0; i < 42; i++) { g.beginPath(); g.arc(0, 0, 8.7 + i * 0.36, 0, 7); g.stroke(); }
      rocks.forEach(([x, z, s]) => { for (let k = 6; k >= 0; k--) { g.fillStyle = k % 2 ? "#cfc6a9" : "#e6dfc8"; g.beginPath(); g.ellipse(x - CX, z - CZ, s * 1.25 + k * 0.17, s * 1.05 + k * 0.17, 0.3, 0, 7); g.fill(); } soft(g, x, z, s * 1.5, s * 1.3, 0.45); g.fillStyle = "#8aa05c"; g.beginPath(); g.ellipse(x - CX, z - CZ, s * 1.2, s, 0.3, 0, 7); g.fill(); m.ball([s, s * 0.72, s * 0.86], "#8f8b86", x, Y0 + s * 0.3, z, { n: 12, top: "#aaa69e" }); m.ball([s * 0.5, s * 0.36, s * 0.45], "#827e7a", x + s * 0.95, Y0 + s * 0.14, z + s * 0.3, { n: 10 }); });
      g.fillStyle = "#b9b197"; g.beginPath(); g.ellipse(11 - CX, 12.4 - CZ, 2.75, 2.2, 0.2, 0, 7); g.fill(); m.pond = [11, 12.4, 2.5, 1.95, 0.2];
      m.add(shape("pond", () => new THREE.CircleGeometry(1, 40).rotateX(-PI / 2)), "#5fa0a4", 11, Y0 + 0.02, 12.4, { s: [2.5, 1, 1.95], r: [0, -0.2, 0], kind: KIND.water, seed: 0 });
      for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, s = 0.2 + (i % 3) * 0.06; m.ball([s * 1.2, s * 0.7, s], i % 2 ? "#99958d" : "#858079", 11 + Math.cos(a) * 2.62, Y0 + 0.05, 12.4 + Math.sin(a) * 2.1, { n: 9 }); }
      [[10.4, 12.1, "#f08a3c", 0.5], [11.7, 12.9, "#fff6ea", 2.2], [11.3, 11.6, "#e8553c", 4]].forEach(([x, z, c, a]) => { m.ball([0.26, 0.05, 0.1], c, x, Y0 + 0.04, z, { r: [0, a, 0], n: 10 }); });
      [[10.1, 13.1], [12, 11.5]].forEach(([x, z]) => m.drum(0.26, 0.26, 0.02, "#6d9a4c", x, Y0 + 0.03, z, { n: 14 }));
      soft(g, 8.4, 11, 0.8, 0.8, 0.45); m.at(8.4, Y0, 11, 0.5, 1, () => { const c = "#a39f94"; m.drum(0.3, 0.42, 0.2, c, 0, 0, 0, { n: 6 }); m.drum(0.13, 0.16, 0.75, c, 0, 0.18, 0); m.drum(0.4, 0.24, 0.16, c, 0, 0.9, 0, { n: 6 }); m.box(0.4, 0.36, 0.4, "#ffe3a4", 0, 1.22, 0, { kind: KIND.light, glow: 0.9, halo: 1.5 }); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => m.box(0.1, 0.4, 0.1, c, a * 0.19, 1.22, b * 0.19)); m.drum(0.12, 0.62, 0.3, c, 0, 1.4, 0, { n: 6 }); m.ball(0.11, c, 0, 1.76, 0, { n: 8 }); }); m.lamps.push([8.4, 11]);
      const R = rnd(9), bam = around(120, 31, 14, 24, true); bam.forEach(([x, z, r]) => soft(g, x, z, 0.7, 0.7, 0.35));
      bam.forEach(([x, z, r], i) => { const h = 3.4 + r * 3, c = i % 2 ? "#86ad54" : "#9dbd62", rz = (R() - 0.5) * 0.12, n = 4; m.at(x, Y0, z, r * 6, 1, () => { for (let k = 0; k < n; k++) { const y = h * k / n; m.add(shape("cane", () => lathe([[0.066, 0], [0.086, 0.03], [0.075, 0.9], [0.066, 1]], 7)), c, -Math.sin(rz) * y, y, 0, { r: [0, 0, rz], s: [1, h / n, 1], sway: 0.4 * k / n }); } if (i % 2 === 0) [[0, 0, 0.62], [0.4, -0.45, 0.42], [-0.36, -0.7, 0.4]].forEach(([a, b, s]) => m.ball([s, s * 0.55, s * 0.9], i % 4 ? "#76a548" : "#8db95a", a - Math.sin(rz) * h, h + b, a * 0.4, { n: 10, sway: 1.2 })); }); });
    }
  },
  forest: {   // 森林：松樹、石頭、營火
    base: "#7da253",
    build(m, g) {
      mottle(g, 12, ["#8fb35e", "#6a8f48", "#a08a5a"], 110, 0.8, 3);
      const trees = around(74, 13, 9, 25, true).filter(([x, z]) => Math.hypot(x - 11.5, z - 10) > 2.4); treeShadow(g, trees, 1.4);
      trees.forEach(([x, z, r], i) => pineTree(m, x, z, 1.1 + r * 1.3, ["#4d8052", "#5f9150", "#3f6f50"][i % 3], false, r));
      for (let i = 0; i < 8; i++) { const R = rnd(40 + i), x = 9.5 + R() * 3, z = -2 + R() * 8, s = 0.25 + R() * 0.3; soft(g, x, z, s * 1.7, s * 1.5, 0.4); m.ball([s, s * 0.65, s * 0.85], "#98938a", x, Y0 + s * 0.25, z, { n: 10, top: "#aeb08a" }); }
      around(26, 77, 8, 14).forEach(([x, z, r], i) => { if (i % 2) { m.drum(0.05, 0.07, 0.16, "#f4ead6", x, Y0, z, { n: 8 }); m.ball([0.15, 0.1, 0.15], i % 4 === 1 ? "#dd5a48" : "#e0a350", x, Y0 + 0.18, z, { n: 10 }); } else [0, 2, 4].forEach((a) => m.ball([0.2, 0.13, 0.2], "#6da04c", x + Math.cos(a) * 0.16, Y0 + 0.06, z + Math.sin(a) * 0.16, { n: 9 })); });
      g.fillStyle = "#a58a60"; g.beginPath(); g.ellipse(11.5 - CX, 10 - CZ, 1.9, 1.7, 0, 0, 7); g.fill(); soft(g, 11.5, 10, 0.9, 0.9, 0.5);
      m.at(11.5, Y0, 10, 0, 1, () => { for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2; m.ball([0.19, 0.14, 0.16], k % 2 ? "#99958d" : "#858079", Math.cos(a) * 0.58, 0.07, Math.sin(a) * 0.58, { n: 9, r: [0, -a, 0] }); } [0.5, -0.5, 1.6].forEach((r) => m.drum(0.075, 0.075, 0.8, "#7a5236", -Math.sin(r) * 0.4, 0.1, -Math.cos(r) * 0.4, { n: 9, r: [PI / 2, r, 0] }));
        [[0, 0, 0.3, 0.75, "#ff8a2a"], [0.05, 0.05, 0.2, 0.55, "#ffb53c"], [-0.02, 0.08, 0.12, 0.36, "#fff0a8"]].forEach(([x, z, r, h, c]) => m.add(shape("flame" + r, () => lathe([[0.001, 0], [r * 0.7, 0.03], [r, h * 0.22], [r * 0.74, h * 0.5], [r * 0.3, h * 0.82], [0.001, h]], 12)), c, x, 0.12, z, { kind: KIND.flame, glow: 1, halo: r === 0.3 ? 3.2 : 0 }));
        [0.3, 2.3, 4].forEach((a) => m.drum(0.2, 0.2, 1.1, "#8a5c3a", Math.cos(a) * 1.5 - Math.sin(a) * 0.55, 0.2, Math.sin(a) * 1.5 + Math.cos(a) * 0.55, { n: 12, r: [PI / 2, -a + PI, 0], top: "#8a5c3a" })); }); m.lamps.push([11.5, 10]);
    }
  },
  snow: {   // 雪地：積雪的松樹、遠山、飄雪
    base: "#eef3f8",
    build(m, g) {
      mottle(g, 15, ["#dfe8f2", "#ffffff", "#d3dfee"], 80, 1.2, 4);
      const trees = around(70, 17, 9, 25, true); treeShadow(g, trees, 1.4); trees.forEach(([x, z, r]) => pineTree(m, x, z, 1.1 + r * 1.3, r > 0.5 ? "#4b7d68" : "#3f6d5e", true, r));
      [[-20, -24, 11, 11], [6, -30, 14, 15], [28, -20, 11, 11]].forEach(([x, z, r, h], i) => { m.add(shape("mt" + i, () => skirt(r, h, 9)), "#b4c4d8", x, Y0 - 0.5, z); m.add(shape("mtc" + i, () => skirt(r * 0.56, h * 0.52, 9)), "#ffffff", x, Y0 + h * 0.42, z); });
      soft(g, 10.4, 4.6, 0.95, 0.95, 0.4); m.at(10.4, Y0, 4.6, 0.75, 1, () => { m.ball([0.62, 0.56, 0.62], "#fbfdff", 0, 0.45, 0, { n: 18 }); m.ball([0.44, 0.42, 0.44], "#fbfdff", 0, 1.16, 0, { n: 18 }); [-1, 1].forEach((k) => { m.ball(0.045, "#2b2430", k * 0.14, 1.25, 0.4, { n: 8 }); m.drum(0.025, 0.03, 0.6, "#7a5236", k * 0.5, 0.62, 0, { n: 6, r: [0, 0, -k * 1.0] }); }); m.drum(0.006, 0.055, 0.3, "#f08a3c", 0, 1.14, 0.4, { n: 8, r: [PI / 2, 0, 0] }); m.drum(0.42, 0.42, 0.14, "#d9473c", 0, 0.84, 0, { n: 18 }); m.drum(0.26, 0.28, 0.34, "#d9473c", 0, 1.5, 0, { n: 16 }); m.ball(0.1, "#fff8ee", 0, 1.9, 0, { n: 10 }); });
      around(18, 5, 8.5, 13).forEach(([x, z, r]) => m.ball([0.6 + r * 0.5, 0.16 + r * 0.12, 0.5 + r * 0.4], "#ffffff", x, Y0, z, { n: 12, r: [0, r * 6, 0] }));
    }, snow: true
  },
  beach: {   // 沙灘島：海、浪花、椰子樹、陽傘和躺椅
    base: "#f0dcae", sea: 15.5,
    build(m, g) {
      mottle(g, 21, ["#f8e8c2", "#e4cb96"], 70, 0.8, 3); g.strokeStyle = "rgba(190,160,105,.28)"; g.lineWidth = 0.08; for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(-14, 8.5 + i * 0.5); g.bezierCurveTo(-5, 8.1 + i * 0.5, 5, 9 + i * 0.5, 14, 8.5 + i * 0.5); g.stroke(); }
      [[10, 9.5], [-8, 11], [12, -3], [4.4, 13], [-9, -2]].forEach(([x, z], i) => { soft(g, x + 0.9, z, 2.3, 2, 0.32); soft(g, x, z, 0.6, 0.6, 0.4);
        m.at(x, Y0, z, i * 1.7, 1, () => { let px = 0, py = 0; for (let k = 0; k < 7; k++) { const a = 0.06 + k * 0.055; m.drum(0.15 - k * 0.009, 0.185 - k * 0.011, 0.62, k % 2 ? "#b98d5c" : "#a87c4e", px, py, 0, { n: 10, r: [0, 0, -a], sway: k * 0.05 }); px += Math.sin(a) * 0.56; py += Math.cos(a) * 0.56; }
          for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2 + 0.2; for (let j = 0; j < 4; j++) { const d = 0.35 + j * 0.46, drop = j * j * 0.13; m.ball([0.34, 0.06, 0.21 - j * 0.035], k % 2 ? "#6da84c" : "#86bd58", px + Math.cos(a) * d, py + 0.14 - drop, Math.sin(a) * d, { n: 10, r: [0, -a, -0.12 - j * 0.24], sway: 1 }); } } [0.5, 2.6, 4.5].forEach((a) => m.ball(0.15, "#8a5c3a", px + Math.cos(a) * 0.2, py - 0.1, Math.sin(a) * 0.2, { n: 10, sway: 0.5 })); }); });
      soft(g, 10.6, 3.4, 1.8, 1.7, 0.36); m.at(10, Y0, 3, 0, 1, () => { m.drum(0.035, 0.035, 2.3, TREAD, 0, 0, 0, { n: 8 }); for (let k = 0; k < 12; k++) { const g2 = shape("sail" + k, () => new THREE.ConeGeometry(1.45, 0.55, 3, 1, true, k / 12 * PI * 2, PI / 6)); m.add(g2, k % 2 ? "#fff4e4" : "#ea5a4a", 0, 2.3, 0); } m.ball(0.07, "#ea5a4a", 0, 2.6, 0, { n: 10 });
        m.box(0.8, 0.14, 1.5, "#fdf3e2", 1.0, 0.3, 0.6, { R: 0.06 }); m.box(0.8, 0.13, 0.8, "#fdf3e2", 1.0, 0.52, -0.42, { R: 0.06, r: [0.75, 0, 0] }); m.box(0.7, 0.06, 1.3, "#5fb4c8", 1.0, 0.39, 0.62, { R: 0.03 }); [[0.7, 0.1], [1.3, 0.1], [0.7, 1.2], [1.3, 1.2]].forEach(([a, b]) => m.drum(0.035, 0.035, 0.26, "#c9a57a", a, 0, b, { n: 7 })); });
      soft(g, 8.8, 6.6, 0.42, 0.42, 0.4); ["#f8cc55", "#fff8ee", "#ea5a4a", "#fff8ee", "#5fb4c8", "#fff8ee"].forEach((c, k) => m.add(shape("bb" + k, () => new THREE.SphereGeometry(0.3, 5, 12, k / 6 * PI * 2, PI / 3)), c, 8.8, Y0 + 0.29, 6.6, { r: [0.4, 0.3, 0.3] }));
      soft(g, 5.2, 9.8, 0.6, 0.6, 0.3); m.drum(0.3, 0.42, 0.34, "#eacb8c", 5.2, Y0, 9.8, { n: 14 }); m.drum(0.2, 0.28, 0.3, "#eacb8c", 5.2, Y0 + 0.33, 9.8, { n: 12 }); m.drum(0.004, 0.1, 0.24, "#ea5a4a", 5.2, Y0 + 0.62, 9.8, { n: 8 }); m.drum(0.2, 0.15, 0.3, "#5fb4c8", 6.1, Y0, 9.7, { n: 14 });
      around(16, 8, 8.5, 12.5).forEach(([x, z, r], i) => m.ball([0.12, 0.05, 0.1], ["#f7b7a8", "#fff4e4", "#e8a77a"][i % 3], x, Y0 + 0.03, z, { n: 8, r: [0, r * 6, 0] }));
    }
  },
  space: {   // 太空：艙體底座、星球、月亮、滿天星星
    base: "#04060e", ground: null,
    build(m) {
      m.box(13.4, 0.55, 11.6, "#7f8aa6", CX, -0.5, CZ, { R: 0.16 }); m.box(11.4, 0.7, 9.6, "#59637f", CX, -1.0, CZ, { R: 0.2 }); for (let k = 0; k < 9; k++) { m.box(0.5, 0.1, 0.06, "#7ae4ff", -3.9 + k * 1.32, -0.5, CZ + 5.82, { kind: KIND.light, glow: 0.8, R: 0.04 }); if (k < 8) m.box(0.06, 0.1, 0.5, "#7ae4ff", CX + 6.72, -0.5, -3.1 + k * 1.32, { kind: KIND.light, glow: 0.8, R: 0.04 }); }
      [[-2, 5.6], [5, 5.6]].forEach(([x, z]) => { m.drum(0.5, 0.34, 0.9, "#59637f", x, -2.1, z - 1.5, { n: 18 }); m.ball([0.34, 0.12, 0.34], "#7ae4ff", x, -2.12, z - 1.5, { kind: KIND.light, glow: 0.9 }); });
      m.at(-28, -10, -10, 0.4, 1, () => { m.ball(5.4, "#4f86cc", 0, 0, 0, { n: 44, top: "#8ec6ee" }); [[0.5, 0.7, 0.55, 1.7], [-0.5, 0.75, 0.5, 1.3], [0.1, 0.35, 0.95, 1.5], [0.85, 0.2, 0.3, 1.1]].forEach(([a, b, c, r]) => { const l = Math.hypot(a, b, c); m.ball([r, r * 0.8, r], "#8fc07a", a / l * 4.55, b / l * 4.55, c / l * 4.55, { n: 18 }); }); m.add(shape("ring", () => new THREE.RingGeometry(6.8, 9.2, 80).rotateX(-PI / 2)), "#e6cf9e", 0, 0, 0, { r: [0.35, 0, 0.3], kind: KIND.light, glow: 0.1 }); });
      m.at(0, -6, -26, 0, 1, () => { m.ball(2.2, "#d8d2c6", 0, 0, 0, { n: 30, top: "#f2ecdf" }); [[0.4, 0.75, 0.5, 0.6], [-0.5, 0.7, 0.45, 0.42], [0.1, 0.4, 0.9, 0.5]].forEach(([a, b, c, r]) => { const l = Math.hypot(a, b, c); m.ball(r, "#bdb6aa", a / l * 1.82, b / l * 1.82, c / l * 1.82, { n: 14 }); }); });
      m.at(-23, -10, -28, 0.8, 1, () => { m.ball(2.6, "#c98ab8", 0, 0, 0, { n: 30, top: "#f0b8a0" }); [0.7, -0.2].forEach((y) => m.ball([2.62 * Math.sqrt(1 - y * y * 0.2), 0.16, 2.62 * Math.sqrt(1 - y * y * 0.2)], "#fbe0c4", 0, y, 0, { n: 30 })); });
      const R = rnd(5); for (let i = 0; i < 22; i++) { const a = R() * PI * 2, r = 12 + R() * 9, s = 0.15 + R() * 0.4; m.ball([s, s * 0.8, s * 0.9], i % 2 ? "#8c86a0" : "#6f6a86", CX + Math.cos(a) * r, -5 - R() * 5, CZ + Math.sin(a) * r, { n: 8, r: [R() * 3, R() * 3, 0] }); }
    }, stars: true
  }
};

/* ---------- 材質 ---------- */
const VERT = `
attribute vec4 col; attribute vec4 opt; attribute vec2 wuv; uniform float t; varying vec3 vN; varying vec3 vP; varying vec3 vC; varying vec2 vW; varying float vK; varying float vG; varying float vS;
void main() {
  vec3 p = position; float w = opt.y / 60.; p.x += sin(t * 1.1 + p.x * .5 + p.z * .3) * .035 * w; p.z += cos(t * .9 + p.x * .4) * .025 * w;
  if (opt.x > 4.5) { float h = max(0., p.y + .1); p.x += sin(t * 9. + p.y * 7.) * .09 * h; p.z += cos(t * 7. + p.y * 5.) * .06 * h; p.y += sin(t * 11.) * .10 * h; }
  vN = normal; vP = p; vC = col.rgb * col.rgb; vW = wuv; vK = opt.x; vG = opt.z / 100.; vS = opt.w / 255.; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FRAG = `
uniform float t; uniform float dark; uniform vec3 sunD; uniform vec3 sunC; uniform vec3 skyC; uniform vec3 lowC; uniform vec3 bg; uniform sampler2D map; uniform float sea; uniform float gy; uniform vec3 lamps[6]; uniform vec3 warm; uniform float fogK; uniform float dim;
varying vec3 vN; varying vec3 vP; varying vec3 vC; varying vec2 vW; varying float vK; varying float vG; varying float vS;
float h21(vec2 p) { p = fract(p * vec2(.1031, .1130) + .317); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
float edge(vec2 p) { vec2 q = abs(p) - (sea - 5.); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 5. + .5 * sin(p.x * .7) * sin(p.y * .6); }
vec3 water(vec2 p, float d) {
  float w = n2(p * 1.3 + vec2(t * .25, t * .1)) + n2(p * 1.9 - vec2(t * .16, -t * .22)); vec3 c = mix(vec3(.30, .72, .70), vec3(.07, .38, .56), smoothstep(0., 9., d)); c *= .86 + .2 * w;
  return c + vec3(.22) * smoothstep(1.38, 1.62, w);
}
void main() {
  vec3 n = normalize(vN), e = normalize(cameraPosition - vP), c = vC; float glow = 0., wet = 0.; vec2 q = vP.xz - vec2(${CX.toFixed(2)}, ${CZ.toFixed(2)});
  if (vK > 1.5 && vK < 2.5) {   // 大樓：一格一格的窗戶，晚上有些亮著
    if (vW.y > 0.) { vec2 g = vec2(vW.x / .95, (vW.y - .5) / 1.15), i = floor(g), f = fract(g) - .5, aa = fwidth(g) + 1e-4; float a = smoothstep(.27 + aa.x, .27 - aa.x, abs(f.x)) * smoothstep(.30 + aa.y, .30 - aa.y, abs(f.y)) * step(0., g.y); float r = h21(i + floor(vS * 255. + .5) * .37), on = step(.52, r);
      c = mix(c, mix(vec3(.30, .46, .60), vec3(.55, .72, .82), smoothstep(-.3, .3, f.y)) * (.7 + .5 * r), a * (1. - .35 * dark)); glow = a * on * dark; c = mix(c, vec3(1., .74, .36), glow); }
  } else if (vK > .5 && vK < 1.5) {   // 地面
    vec2 uv = q / ${SPAN.toFixed(1)} + .5; c = mix(vC, texture2D(map, vec2(uv.x, uv.y)).rgb, step(max(abs(uv.x - .5), abs(uv.y - .5)), .497));
    if (sea > 0.) { float d = edge(q) - .28 * sin(t * .8), k = smoothstep(-.05, .1, d); c *= 1. - .22 * smoothstep(-1.5, -.1, d); vec3 s = water(q, d); float fm = smoothstep(.62, .34, d + .3 * n2(q * 2.2)) + .75 * smoothstep(.13, .05, abs(d - 1.5 - .5 * sin(t * .5) + .5 * n2(q * 1.4 + 7.))); c = mix(c, mix(s, vec3(.95, .98, .97), clamp(fm, 0., 1.)), k); }
    else { vec2 b = max(abs(q) - vec2(6.4, 5.5), 0.); c *= 1. - .34 * exp(-dot(b, b) * 1.6); }
  } else if (vK > 2.5 && vK < 3.5) { c = water(q * 1.6, .6); }
  else if (vK > 3.5) glow = vK > 4.5 ? 1. : max(vG * dark, .25);
  float up = n.y * .5 + .5, sun = max(0., (dot(n, sunD) + .32) / 1.32); sun *= sun * .45 + .55; float low = vK < .5 ? smoothstep(-.1, .7, vP.y - gy) : 1.;
  vec3 L = mix(lowC, skyC, up * up * (3. - 2. * up)) * mix(.62, 1., low) + sunC * sun * mix(.75, 1., low), o = c * L;
  if (vK < 1.5) { for (int i = 0; i < 6; i++) { vec2 d = vP.xz - lamps[i].xy; o += c * warm * lamps[i].z * dark * max(.25, .5 + .5 * n.y) / (1. + dot(d, d) * .55) * exp(-dot(d, d) * .05) * (vP.y > 2.6 ? .3 : 1.); }
    vec2 b = max(abs(q) - vec2(6.3, 5.4), 0.); o += c * warm * .42 * dark * exp(-dot(b, b) * .16) * step(0., gy + 1.) * smoothstep(3., 0., vP.y); }   // 路燈、營火和房間裡透出來的光
  o += c * skyC * .35 * pow(1. - max(0., dot(n, e)), 3.) * step(vK, .5);
  o = mix(o * dim, c * (vK > 4.5 ? 1.5 : 1.25), glow);
  o = mix(o, bg, fogK * smoothstep(16., 38., length(q)));
  gl_FragColor = vec4(o, 1.);
  #include <colorspace_fragment>
}`;
const lin = (h) => new THREE.Color(h);
let U = null, cur = null;

/* 蓋一間房外面的景。softBox 是 vinyl.js 的圓角盒子 */
function build(scene, theme, softBox) {
  clear(); const D = SCENES[OUT[theme] || "garden"], m = maker(softBox); m.lamps = [];
  const cv = document.createElement("canvas"); cv.width = cv.height = 1024; const g = cv.getContext("2d"); g.fillStyle = D.base; g.fillRect(0, 0, 1024, 1024); g.translate(512, 512); g.scale(1024 / SPAN, 1024 / SPAN);
  D.build(m, g, theme);
  // 地面邊緣慢慢變回底色，貼圖外面才接得起來
  g.setTransform(1, 0, 0, 1, 0, 0); if (D.ground !== null) { const r = g.createRadialGradient(512, 512, 380, 512, 512, 512), c = lin(D.base).getStyle().replace("rgb", "rgba"); r.addColorStop(0, c.replace(")", ",0)")); r.addColorStop(1, c.replace(")", ",1)")); if (!["street", "city"].includes(OUT[theme])) { g.fillStyle = r; g.fillRect(0, 0, 1024, 1024); } m.add(new THREE.CircleGeometry(60, 48).rotateX(-PI / 2), D.base, CX, D.ground || Y0, CZ, { kind: KIND.ground }); }
  const map = new THREE.CanvasTexture(cv); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  U = { t: { value: 0 }, dark: { value: 0 }, sunD: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: lin("#fff") }, skyC: { value: lin("#fff") }, lowC: { value: lin("#fff") }, bg: { value: lin("#fff") }, map: { value: map }, sea: { value: D.sea || 0 }, dim: { value: 1 }, gy: { value: D.ground || Y0 }, warm: { value: lin(OUT[theme] === "space" ? "#7ae4ff" : "#ffb45e") }, fogK: { value: D.ground === null ? 0 : 1 },
    lamps: { value: Array.from({ length: 6 }, (_, i) => (m.lamps[i] ? new THREE.Vector3(m.lamps[i][0], m.lamps[i][1], 1.5) : new THREE.Vector3(0, 0, 0))) } };
  const mesh = m.mesh(new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: OUT[theme] === "beach" ? THREE.DoubleSide : THREE.FrontSide })); mesh.frustumCulled = false; scene.add(mesh); cur = { scene, list: [mesh], map, kind: OUT[theme] }; if (m.halos.length) GLOW.halos(scene, m.halos);
  if (D.snow || D.stars) {
    const n = D.snow ? 420 : 1100, pos = new Float32Array(n * 3), R = rnd(D.snow ? 4 : 7);
    for (let i = 0; i < n; i++) if (D.snow) { let x, z; do { x = CX + (R() - 0.5) * 40; z = CZ + (R() - 0.5) * 40; } while (Math.abs(x - CX) < 6.8 && Math.abs(z - CZ) < 6); pos.set([x, R() * 12, z], i * 3); } else { const a = R() * PI * 2, b = (R() * 0.6 - 0.62) * PI * 0.5, r = 45 + R() * 10; pos.set([CX + Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, CZ + Math.sin(a) * Math.cos(b) * r], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: D.snow ? "#ffffff" : "#dfe8ff", size: D.snow ? 0.13 : 0.5, map: dot(), transparent: true, opacity: 0.95, depthWrite: false })); p.raycast = () => {}; p.frustumCulled = false; scene.add(p); cur.list.push(p); cur.flakes = D.snow ? pos : null; cur.geo = geo;
  }
}
let dotT = null;
function dot() { if (dotT) return dotT; const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d"), r = g.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.55, "rgba(255,255,255,.85)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return (dotT = new THREE.CanvasTexture(c)); }
function clear() { if (!cur) return; cur.list.forEach((o) => { cur.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }); cur.map.dispose(); cur = U = null; }

/* 天色：太陽的方向、顏色，天空和地面的反光，都跟窗外同一份時間表 */
function light(e, scene, room = 1) {
  if (!cur) return; const space = cur.kind === "space", day = Math.max(0, Math.min(1, (e.sun - 0.2) / 1.6)), k = Math.max(0, Math.min(1, (e.h - 6) / 12.5));
  U.dark.value = space ? 1 : e.dark; U.sunD.value.set(0.9 - k * 1.5, 0.95, 0.75).normalize(); if (space) U.sunD.value.set(-0.5, 0.75, 0.45).normalize();
  U.sunC.value.set(space ? "#e8ecff" : e.sunC).multiplyScalar(space ? 0.85 : 0.16 + 0.62 * day);
  U.skyC.value.set(e.top).lerp(lin("#ffffff"), 0.42).multiplyScalar(space ? 0.3 : 0.30 + 0.28 * day); U.lowC.value.set(e.bot).lerp(lin("#d9a878"), 0.4).multiplyScalar(space ? 0.16 : 0.14 + 0.2 * day);
  U.dim.value = 1 - e.dark * (1 - Math.sqrt(room));   // 晚上外面跟著房間一起暗
  U.bg.value.set(space ? "#04060e" : e.bot).lerp(lin(e.top), space ? 0 : 0.35); U.bg.value.multiplyScalar(0.5 + 0.5 * U.dim.value); scene.background = U.bg.value.clone();
}
function tick(t, dt) {
  if (!cur) return; U.t.value = t % 3600; const a = cur.flakes; if (!a) return;
  for (let i = 0; i < a.length; i += 3) { a[i + 1] -= dt * (0.6 + (i % 7) * 0.08); a[i] += Math.sin(t + i) * dt * 0.1; if (a[i + 1] < -0.2) a[i + 1] = 12; } cur.geo.attributes.position.needsUpdate = true;
}
export default { build, light, tick, clear };
