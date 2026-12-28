/* 角色和寵物的大頭照：用同一套 3D 公仔拍成圖片，給商店、個人卡、好友頭像、首頁的小讀者用。
   scene.js 的 KaidaScene.shots 記下畫面上需要哪些照片，這裡一張一張拍好再貼回去；一陣子沒人用就把 3D 畫布收掉省記憶體 */
import * as THREE from "./vendor/three.module.min.js";
import V7 from "./vinyl.js?v=20261228r26";
import { makeChar, armPose } from "./scene3d.js?v=20261228r26";
import { makePet } from "./pets.js?v=20261228r26";
import { mat, box, cyl, sph, puff, blob } from "./home3d.js?v=20261228r26";

const SHOTS = window.KaidaScene.shots, KEEP = 220, IDLE = 25000;
let R = null, scene, cam, light, prev = null, busy = false, idleT = 0, lives = 0;
const STUDIO = { key: [-0.5, 0.75, 0.75], r: 1.6 };

function open() {
  if (R) return;
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  R.setPixelRatio(1); R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(14, 1, 1, 40); light = V7.newEnv();
  V7.stage(light, R, scene, STUDIO);
  { const r = R; r.domElement.addEventListener("webglcontextrestored", () => { if (r === R) V7.stage(light, R, scene, STUDIO); }); }   // 切換 App 回來，燈光重做一次
}
function close() {
  if (busy || lives || !R) return;
  drop(prev); prev = null; R.dispose(); R.forceContextLoss(); R = scene = null;
}
function drop(g) { if (!g) return; scene.remove(g); g.traverse((o) => { if (o.isMesh && o.userData.own) o.geometry.dispose(); }); }
/* 公仔的網格跟讀書房裡的人共用，這裡只借頂點資料、外殼用自己的。直接清掉共用的網格，讀書房裡同樣打扮的人會只剩眼睛 */
function borrow(o) {
  const g = o.geometry, n = new THREE.BufferGeometry(); Object.keys(g.attributes).forEach((k) => n.setAttribute(k, g.attributes[k]));
  n.setIndex(g.index); n.boundingSphere = g.boundingSphere; n.userData = g.userData; o.geometry = n; o.userData.own = 1;
}
/* 鏡頭：對準高度 y，畫面高度剛好 h 公尺 */
function aim(y, h, pitch, w2h) {
  cam.clearViewOffset();
  const d = h / 2 / Math.tan(cam.fov * Math.PI / 360); cam.aspect = w2h || 1; cam.position.set(0, y + Math.sin(pitch) * d, Math.cos(pitch) * d); cam.lookAt(0, y, 0); cam.updateProjectionMatrix();
}
// 書桌的鏡頭：上面多留 14 單位給帽子和兔耳朵（圖是 112×96，桌面的大小不變）
function aimDesk() { aim(0.86, 1.62, 0.13, 112 / 82); cam.setViewOffset(112, 82, 0, -14, 112, 96); }
/* 拍照用的寵物 */
function critter(kind, ps, pm) { const p = makePet(kind, ps, pm, { E: light }); p.traverse((o) => { if (o.isMesh) borrow(o); }); p.add(blob(0.2, 0.2)); return p; }
function person(look, yaw, noShadow) {
  const c = makeChar(Object.assign({}, look, { pet: "" }), light); c.root.rotation.y = yaw; c.root.traverse((o) => { if (o.isMesh) borrow(o); });
  c.arms[0].rotation.z = -0.2; c.arms[1].rotation.z = 0.2; if (!noShadow) c.root.add(blob(0.36, 0.3)); return c;
}
const POSE = {
  char(g, s) {
    const c = person(s.look, s.yaw || -0.22); g.add(c.root);
    if (s.look.pet) { const p = critter(s.look.pet, s.look.ps, s.look.pm); p.position.set(0.52, 0, 0.12); p.rotation.y = -0.35; g.add(p); }
    aim(0.84, 2.0, 0.07); return [360, 360];
  },
  pet(g, s) { const p = critter(s.kind, s.ps, s.pm); p.rotation.y = -0.4; g.add(p); aim(0.24, 0.6, 0.12); return [240, 240]; },
  desk(g, s) { deskScene(g, s); aimDesk(); return [672, 576]; }
};
/* 首頁：一個人坐在書桌前看書、寫字、打電腦或畫畫，桌上左右各放一樣東西 */
const TOP = 0.62;
const DECO = {
  lamp(g) { cyl(0.075, 0.085, 0.025, "#6b4a34", 0, 0.012, 0, g); cyl(0.012, 0.012, 0.22, "#6b4a34", 0, 0.13, 0, g); cyl(0.055, 0.115, 0.14, mat("#f4cf7a", { emissive: "#c98a2a", emissiveIntensity: 0.55 }), 0, 0.29, 0, g).castShadow = false; },
  plant(g) { cyl(0.08, 0.06, 0.11, "#c8775a", 0, 0.055, 0, g); [[0, 0.2, 0, 0.085], [0.065, 0.16, 0.03, 0.062], [-0.065, 0.165, 0.01, 0.062], [0.01, 0.27, -0.01, 0.058]].forEach(([x, y, z, r]) => sph(r, "#5e9440", x, y, z, g)); },
  books(g) { [["#5d7fa8", 0], ["#d9a03a", 0.12], ["#c2453b", -0.08]].forEach(([c, a], i) => { const b = box(0.25, 0.05, 0.17, c, 0, 0.027 + i * 0.054, 0, g); b.rotation.y = a; }); },
  clock(g) { sph(0.105, "#d9422f", 0, 0.105, 0, g).scale.y = 0.94; const f = cyl(0.068, 0.068, 0.02, "#fff7ea", 0, 0.105, 0.09, g); f.rotation.x = Math.PI / 2; box(0.01, 0.046, 0.008, "#2b1e18", 0, 0.122, 0.104, g); box(0.036, 0.01, 0.008, "#2b1e18", 0.015, 0.105, 0.104, g); [0, 1.3, 2.6, 3.9, 5.1].forEach((a) => { const l = sph(0.03, "#5a8c3a", Math.cos(a) * 0.035, 0.205, Math.sin(a) * 0.035, g); l.scale.set(1, 0.35, 1); }); },
  mug(g) { cyl(0.055, 0.048, 0.11, "#f3eadb", 0, 0.055, 0, g); cyl(0.046, 0.046, 0.006, "#6b3f22", 0, 0.108, 0, g); const h = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.01, 10, 20), mat("#f3eadb")); h.position.set(0.062, 0.055, 0); g.add(h); },
  pencils(g) { cyl(0.05, 0.045, 0.11, "#7298c0", 0, 0.055, 0, g); [[-0.02, "#e0b04f", 0.16], [0.012, "#d9422f", -0.1], [0.028, "#5a8c3a", -0.26]].forEach(([x, c, a]) => { cyl(0.009, 0.009, 0.19, c, x, 0.13, 0, g).rotation.z = a; }); },
  tomato(g) { sph(0.085, "#d9422f", 0, 0.072, 0, g).scale.y = 0.84; [0, 1.26, 2.5, 3.8, 5].forEach((a) => { const l = sph(0.026, "#4f7d32", Math.cos(a) * 0.032, 0.143, Math.sin(a) * 0.032, g); l.scale.set(1.2, 0.3, 1.2); }); cyl(0.007, 0.009, 0.035, "#4f7d32", 0, 0.16, 0, g); },
  cactus(g) { cyl(0.062, 0.048, 0.085, "#c8775a", 0, 0.042, 0, g); const b = sph(0.05, "#5e9440", 0, 0.15, 0, g); b.scale.y = 1.55; [-1, 1].forEach((k) => { sph(0.024, "#5e9440", k * 0.058, 0.155 + k * 0.012, 0, g).scale.y = 1.5; }); sph(0.02, "#ee8aa8", 0, 0.232, 0, g); }
};
// 在做的事，回傳會動的東西：pen 筆、page 翻的那一頁、gtr 吉他
const ACT = {
  read(g, s) {
    [-1, 1].forEach((k) => { box(0.2, 0.014, 0.25, s.book, k * 0.098, 0.02, 0, g).rotation.z = k * 0.1; const p = box(0.18, 0.022, 0.23, "#fffaf0", k * 0.092, 0.038, 0, g); p.rotation.z = k * 0.12; });
    const page = new THREE.Group(); page.position.set(0, 0.045, 0); page.visible = false; box(0.17, 0.004, 0.22, "#fff4dc", 0.088, 0, 0, page); g.add(page); return { page };
  },
  write(g) { box(0.3, 0.012, 0.24, "#fffaf0", 0, 0.008, 0.01, g); for (let i = 0; i < 4; i++) box(0.2, 0.003, 0.006, "#b9c8da", -0.02, 0.016, -0.05 + i * 0.035, g); return { pen: pen(g, "#e0b04f") }; },
  draw(g) { box(0.34, 0.014, 0.26, "#fffaf0", 0, 0.008, 0.01, g); [["#e8694c", -0.08, 0.02], ["#6f9ac2", 0.0, 0.05], ["#efc25a", 0.05, -0.02]].forEach(([c, x, z]) => { cyl(0.032, 0.032, 0.004, c, x, 0.018, z, g); }); return { pen: pen(g, "#5a8c3a") }; },
  laptop(g) { box(0.4, 0.02, 0.25, "#a9aeb6", 0, 0.012, 0, g); const l = box(0.4, 0.25, 0.016, "#c6cad1", 0, 0.14, 0.14, g); l.rotation.x = 0.14; const t = sph(0.03, "#d9422f", 0, 0.145, 0.152, g); t.scale.z = 0.25; sph(0.012, "#4f7d32", 0, 0.173, 0.156, g).scale.z = 0.4; return {}; },
  // 吉他抱在胸前，桌上攤著樂譜
  guitar(g) {
    box(0.34, 0.006, 0.2, "#fffaf0", 0, 0.004, 0.06, g); for (let i = 0; i < 4; i++) box(0.28, 0.002, 0.004, "#8a8a8a", 0, 0.009, 0.0 + i * 0.035, g);
    const gtr = new THREE.Group(); gtr.position.set(0.1, 0.17, -0.22); gtr.rotation.z = 0.5; g.add(gtr); [[-0.08, 0.17], [0.07, 0.13]].forEach(([x, r]) => { cyl(r, r, 0.07, "#d9903e", x, 0, 0, gtr).rotation.x = Math.PI / 2; }); cyl(0.045, 0.045, 0.072, "#3b2a20", 0, 0, 0, gtr).rotation.x = Math.PI / 2;
    box(0.5, 0.05, 0.03, "#7a4a2a", 0.36, 0, 0, gtr); box(0.1, 0.07, 0.035, "#5a3a26", 0.64, 0, 0, gtr); box(0.05, 0.1, 0.02, "#5a3a26", -0.13, 0, 0.04, gtr); return { gtr };
  }
};
function pen(g, c) { const p = cyl(0.01, 0.01, 0.2, c, 0.13, 0.09, 0.02, g); p.rotation.set(0.35, 0, -0.55); return p; }
function deskScene(g, s) {
  const at = (f, x, z) => { const o = new THREE.Group(); o.position.set(x, TOP, z); const r = f(o, s); g.add(o); return r; };
  const c = person(s.look, 0, true); c.root.position.set(0, 0.12, -0.34); g.add(c.root);
  box(1.5, 0.06, 0.62, "#a5713f", 0, TOP - 0.03, 0.04, g); box(1.36, TOP - 0.06, 0.05, "#8a5a38", 0, (TOP - 0.06) / 2, 0.24, g); [-1, 1].forEach((k) => box(0.07, TOP - 0.06, 0.5, "#8a5a38", k * 0.66, (TOP - 0.06) / 2, 0.02, g));
  const o = Object.assign({ c, act: s.act }, at(ACT[s.act], 0, 0.08)); at(DECO[s.l], -0.55, 0.06); at(DECO[s.r], 0.55, 0.08);
  const sh = blob(1.4, 0.55); g.add(sh);
  if (s.pet) { const p = critter(s.pet, 2); p.position.set(s.side * 0.90, 0.075, 0.06); p.rotation.y = -s.side * 0.35; g.add(p); o.pet = p; }
  deskWork(o, 0); return o;
}
/* 小讀者在做事的樣子，p 是這一圈走到哪裡（0 到 1，頭尾接得起來） */
function deskWork(o, p) {
  const { c, act } = o, t = p * Math.PI * 2, S = Math.sin, two = (x, z, up) => [0, 1].forEach((i) => armPose.desk(c, i, i ? x : -x, z, up ? up(i) : 0, TOP - 0.12));
  c.torso.rotation.set(0.06, 0, 0); c.torso.position.y = S(t) * 0.004; c.head.rotation.set(0.16 + S(t) * 0.025, 0, 0);
  if (act === "read") { two(0.18, 0.33); o.page.visible = false; }
  else if (act === "laptop") two(0.10, 0.33, (i) => 0.025 + Math.max(0, S(t * 3 + i * 2.6)) * 0.022);
  else if (act === "guitar") { armPose.strum(c, S(t * 2)); o.gtr.rotation.z = 0.5 + S(t * 2) * 0.02; c.head.rotation.z = S(t) * 0.06; }
  else { const w = act === "draw" ? 0.034 : 0.022, x = S(t) * w, y = Math.max(0, S(t * 3)) * 0.008; two(0.12, 0.33); armPose.desk(c, 1, 0.12 + x, 0.33 + S(t * 3) * 0.008, y, TOP - 0.12); o.pen.position.set(0.13 + x, 0.09 + y, 0.02 + S(t * 3) * 0.008); }
}

/* 畫一格：攝影棚裡只留這一組。拍照和個人頁的公仔會輪流用，所以大小每次都要對過 */
function render(g, w, h) {
  if (prev && prev !== g) prev.visible = false; if (R.domElement.width !== w || R.domElement.height !== h) R.setSize(w, h, false);
  g.visible = true; R.render(scene, cam);
}
function shoot(spec) {
  open(); const g = new THREE.Group(), size = POSE[spec.t](g, spec); scene.add(g);
  render(g, size[0], size[1]); drop(prev); prev = g;   // 上一個留到現在才丟，材質的程式就不用重新編譯
  return new Promise((ok) => R.domElement.toBlob((b) => ok(b ? URL.createObjectURL(b) : ""), "image/png"));
}
async function run() {
  if (busy) return; busy = true; clearTimeout(idleT);
  for (let k; (k = SHOTS.next()); ) {
    let url = ""; try { url = await shoot(SHOTS.want[k]); } catch (e) { console.warn(e); }
    SHOTS.done(k, url); await new Promise((ok) => setTimeout(ok, 0));
  }
  SHOTS.trim(KEEP); busy = false; idleT = setTimeout(close, IDLE);
}
/* 連續拍很多格：同一個人，每格先擺姿勢（pose）再交給 save。y、h 是鏡頭對準的高度和畫面高度 */
export const film = (look, n, size, y, h, pose, save) => reel((g) => { const c = person(look, 0, true); g.add(c.root); return c; }, n, size, size, () => aim(y, h, 0.05), pose, save);
/* 主頁的小讀者，鏡頭跟拍照的時候一樣 */
export const filmDesk = (spec, n, w, h, pose, save) => reel((g) => deskScene(g, spec), n, w, h, aimDesk, pose, save);
async function reel(build, n, w, h, view, pose, save) {
  while (busy) await new Promise((ok) => setTimeout(ok, 60));
  busy = true; clearTimeout(idleT); let g = null;
  try {
    open(); g = new THREE.Group(); const c = build(g); scene.add(g);
    for (let j = 0; j < n; j++) { pose(c, j); view(); render(g, w, h); save(R.domElement, j); if (j % 6 === 5) { g.visible = false; await new Promise((ok) => setTimeout(ok, 0)); } }
  } finally { drop(g); busy = false; }
  run();
}
export { deskWork };
/* 一直在動的公仔（個人頁）：draw 畫到 2D 畫布，回傳有沒有畫成。用完要 free */
export function actor(look) {
  open(); lives++; clearTimeout(idleT); const g = new THREE.Group(), c = person(look, 0); g.add(c.root); g.visible = false; scene.add(g); let on = true;
  return {
    c,
    draw(cv, y, h) {
      if (!on || R.getContext().isContextLost()) return false; const w = cv.width, n = cv.height, x = cv.getContext("2d");
      aim(y, h, 0.08, w / n); render(g, w, n); g.visible = false; x.clearRect(0, 0, w, n); x.drawImage(R.domElement, 0, 0); return true;
    },
    free() { if (!on) return; on = false; lives--; drop(g); if (!busy) { clearTimeout(idleT); idleT = setTimeout(close, IDLE); } }
  };
}
SHOTS.start(run);
