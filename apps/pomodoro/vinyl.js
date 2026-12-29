/* 軟膠玩具風：把烘好光的房間和公仔零件接到 3D 讀書房上。每間房間一個檔 vinyl/<主題>.bin，公仔零件在 vinyl/chars.bin
   房間的光分三份：燈光（一直亮）、爐火（會閃）、日光（跟著真的時間），每一格依時間加在一起。 */
import * as THREE from "./vendor/three.module.min.js";
import GLOW from "./glow.js?v=20261229zm";

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]), C = (c) => new THREE.Color(c), S = Math.sin;
const ATLAS = ["floor", "walls", "props", "furn", "soft"];
/* J：現在這間房間的目錄，R：它的檔案內容；JC、RC：公仔零件；JP、RP：寵物 */
let J = null, R = null, JC = null, RC = null, JP = null, RP = null, room = "";
const tex = {};
let geos = {};

/* ---------- 載入 ---------- */
let blobs = {};
/* 檔案格式：目錄長度（4 位元組）、目錄（JSON）、後面是網格和貼圖 */
/* 房間檔自己的版本：重新打包 vinyl/ 裡的檔案才改。只改程式時不用動，使用者就不必重新下載每間房間 */
const PACKS = "20261229f", PETS = "20261228a";
async function grab(name, progress) {
  const r = await fetch("vinyl/" + name + ".bin?v=" + (name === "pets" ? PETS : PACKS)); if (!r.ok && r.status) throw new Error(name + " " + r.status);
  const total = +r.headers.get("content-length") || SIZE[name] || 8e6; let buf;
  if (r.body && r.body.getReader && progress) {
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(1, got / total)); }
    const u = new Uint8Array(got); got = 0; parts.forEach((p) => { u.set(p, got); got += p.length; }); buf = u.buffer;
  } else buf = await r.arrayBuffer();
  const n = new DataView(buf).getUint32(0, true); return { J: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), R: { buf, o: 4 + n } };
}
const SIZE = { chars: 1.6e6 };
async function load(progress) { const [f, p] = await Promise.all([grab("chars", progress), grab("pets")]); JC = f.J; RC = f.R; JP = p.J; RP = p.R; }
/* 換房間：先把新的整間下載、解開，準備好才丟掉舊的，畫面不會空白。同時要了兩間時只留最後一間 */
let want = "";
async function enter(theme, classic, progress, hold) {   // hold：換上新房間之前再等一下的東西（外景）
  const file = classic ? "home" : theme, name = classic && theme !== "home" ? theme + "+" : theme; want = name; if (room === name) return true;   // 經典佈置：家具位置跟我家書房一樣，只換成主題的顏色
  const f = await grab(file, progress); if (want !== name) return false;
  const b = {}; Object.entries(f.J.img).forEach(([a, m]) => Object.entries(m).forEach(([k, [o, n]]) => { b[a + k] = new Blob([new Uint8Array(f.R.buf, f.R.o + o, n)], { type: "image/jpeg" }); }));
  const t = {}; await Promise.all(Object.keys(b).map(async (k) => { t[k] = await decode(b[k]); })); if (want !== name) { Object.values(t).forEach((x) => x.dispose()); return false; }
  if (hold) { await hold; if (want !== name) { Object.values(t).forEach((x) => x.dispose()); return false; } }
  drop(); J = f.J; R = f.R; room = name; blobs = b; Object.assign(tex, t); return true;
}
function drop() {
  Object.values(geos).forEach((g) => g.dispose()); geos = {}; Object.values(matCache).forEach((m) => m.dispose()); Object.keys(matCache).forEach((k) => delete matCache[k]);
  Object.values(comp).forEach((t) => t.dispose()); Object.keys(comp).forEach((k) => delete comp[k]); Object.keys(tex).forEach((k) => { tex[k].dispose(); delete tex[k]; }); compQ.length = 0; PR = null; envKey = "";
}
async function decode(blob, warm) {
  const i = new Image(), u = URL.createObjectURL(blob);
  await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error("圖片讀不出來")); i.src = u; }); if (warm && i.decode) await i.decode().catch(() => {}); URL.revokeObjectURL(u);
  const t = new THREE.Texture(i); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
async function readTex(k, warm) { if (!tex[k]) { const b = blobs, t = await decode(b[k], warm); if (b === blobs && !tex[k]) tex[k] = t; else t.dispose(); } }
const atlas = () => ATLAS.filter((a) => J.img[a]);

/* ---------- 解開網格 ---------- */
const view = (T, a, f) => { const r = f || R; return new T(r.buf, r.o + a[0], a[1]); };
function positions(m, f) { const q = view(Uint16Array, m.p, f), p = new Float32Array(q.length); for (let i = 0; i < q.length; i++) p[i] = m.lo[i % 3] + q[i] / 65535 * m.sz[i % 3]; return p; }
/* 每個頂點補滿 4 個位元組：蘋果的顯示卡（Metal）只收對齊的資料，沒對齊要另外轉換 */
function pad4(a, k) { const n = a.length / k, o = new a.constructor(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) o[i * 4 + j] = a[i * k + j]; return o; }
function roomGeo(name) {
  if (geos[name]) return geos[name];
  const m = J.m[name], g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k, n !== "position"));
  A("position", positions(m), 3); A("normal", pad4(view(Int8Array, m.n), 3), 4);
  if (m.u) A("uv", view(Uint16Array, m.u), 2);
  if (m.L) A("bakeL", view(Uint8Array, m.L), 4); if (m.C) A("bakeC", view(Uint8Array, m.C), 4); if (m.h) A("hh", pad4(view(Uint8Array, m.h), 1), 4);
  g.setIndex(new THREE.BufferAttribute(view(m.nv > 65535 ? Uint32Array : Uint16Array, m.i), 1));
  return (geos[name] = g);
}

/* ---------- 光：三份光的強弱 ---------- */
const U = { kS: { value: 1 }, flick: { value: 1 }, kD: { value: new THREE.Color(0, 0, 0) }, fireP: { value: new THREE.Vector3(0, -50, 0) }, tf: { value: new THREE.Color(1, 0.5, 0.2) } };
const TF = "tf", KF = 1.9, ENVK = 2.1;   // 爐火的顏色、環境光強度
/* 房間的氣氛：照不到燈的地方乘 lo，燈照得到的地方乘 hi，晚上整體偏暖，再加上燈下的光。白天到晚上 nite 從 0 到 1，pool 是燈下的光多強 */
const MOODU = { nite: { value: 0 }, lo: { value: 1 }, hi: { value: 1 }, pool: { value: 0.3 }, fireK: { value: 1 } }, LO = 0.36, HI = 0.98;
const MOOD = `uniform float nite; uniform float lo; uniform float hi; uniform float pool; uniform float fireK;
vec3 mood(vec3 a){ return a * mix(lo, hi, smoothstep(.55, 1.6, dot(a, vec3(.3, .59, .11)))) * mix(vec3(1.), vec3(1.08, .96, .80), nite); }
`;
const moodAt = (l) => { const x = Math.max(0, Math.min(1, (l - 0.55) / 1.05)); return MOODU.lo.value + (MOODU.hi.value - MOODU.lo.value) * x * x * (3 - 2 * x); };
/* 影子：先看四個角和中間，一樣亮就直接用（大部分的畫面都是），只有影子邊緣才細算 */
const SOFT = `
float shT(sampler2D m, vec2 uv, float z){ return step(z, unpackRGBAToDepth(textureLod(m, uv, 0.))); }
float shSoft(sampler2D m, vec2 N, vec3 c){
  if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
  vec2 q = 2. / N; float s = shT(m, c.xy, c.z) + shT(m, c.xy + q, c.z) + shT(m, c.xy - q, c.z) + shT(m, c.xy + vec2(q.x, -q.y), c.z) + shT(m, c.xy + vec2(-q.x, q.y), c.z);
  if (s < .5) return 0.; if (s > 4.5) return 1.;
  vec2 p = c.xy * N - .5, i = floor(p), f = p - i; s = 0.;
  for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) { vec2 w = vec2(x == 0 ? 1. - f.x : x == 4 ? f.x : 1., y == 0 ? 1. - f.y : y == 4 ? f.y : 1.); s += w.x * w.y * shT(m, (i + vec2(x, y) - 1.5) / N, c.z); }
  return s / 16.;
}
`;
{ const k = "shadowmap_pars_fragment", c = THREE.ShaderChunk[k], i = c.indexOf("float getShadow("); if (i > 0) THREE.ShaderChunk[k] = c.slice(0, i) + SOFT + "float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) { shadowCoord.xyz /= shadowCoord.w; shadowCoord.z += shadowBias; return mix(1.0, shSoft(shadowMap, shadowMapSize, shadowCoord.xyz), shadowIntensity); }\n" + c.slice(i).replace("float getShadow(", "float getShadowOld("); }

const comp = {}, compQ = [], compK = { s: -1, n: 0, lo: 1, d: new THREE.Color() };
let quad = null;
function compose(renderer, a) {
  const T = ["c", "s", "l"].map((k) => tex[a + k]); if (T.some((x) => !x)) return; const n = T[0].image.width;
  if (!quad) {
    quad = { cam: new THREE.Camera(), sc: new THREE.Scene(), u: { c: { value: null }, s: { value: null }, l: { value: null }, kS: { value: 1 }, kD: { value: new THREE.Color() }, tf: U.tf, tint: { value: new THREE.Vector3(1.07, 1.06, 1) }, paint: { value: new THREE.Vector4() }, g: { value: null }, px: { value: 1 / 1024 }, ...MOODU } };
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: quad.u,
      vertexShader: "varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `varying vec2 u; uniform sampler2D c, s, l, g; uniform float kS, px; uniform vec3 kD, tf, tint; uniform vec4 paint; ${MOOD}
vec3 soft(vec3 x){ return mix(x, .80 + .20 * (1. - exp(-(x - .80) / .20)), step(.80, x)); }
vec3 under(){ vec4 a = texture2D(g, u) * 2. + texture2D(g, u + vec2(px, 0.)) + texture2D(g, u - vec2(px, 0.)) + texture2D(g, u + vec2(0., px)) + texture2D(g, u - vec2(0., px)); a.rgb /= max(a.a, .01); return a.rgb * a.rgb * 4. * pool; }
void main(){ vec3 k = texture2D(c, u).rgb, a = texture2D(s, u).rgb * ${J.LS.toFixed(1)}; vec2 b = texture2D(l, u).rg * vec2(${J.LF.toFixed(1)}, ${J.LD.toFixed(1)}); const vec3 W = vec3(.3, .59, .11);
  k = mix(k, min(vec3(.86), dot(k, W) * paint.rgb), paint.a);
  vec3 f = k * ${KF.toFixed(2)} * fireK * b.x * ${TF}, x = k * (mood(a * kS) * tint + kD * b.y + under()) + f; float q = dot(x, W);
  gl_FragColor = vec4(soft(max(vec3(0.), mix(vec3(q), x, .96))), clamp(dot(f, W) / max(q, 1e-4), 0., 1.)); }` })); m.frustumCulled = false; quad.sc.add(m);
  }
  const t = comp[a] || (comp[a] = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace, anisotropy: a === "floor" ? 4 : 2 }));
  quad.u.c.value = T[0]; quad.u.s.value = T[1]; quad.u.l.value = T[2]; quad.u.tint.value.set(...(look().tint || [1.07, 1.06, 1]));
  const pt = room.endsWith("+") && (PAINT[room.slice(0, -1)] || {})[a]; if (pt) { const c = C(pt[0]).multiplyScalar(1 / PAINT_L[a]); quad.u.paint.value.set(c.r, c.g, c.b, pt[1]); } else quad.u.paint.value.set(0, 0, 0, 0); quad.u.kS.value = compK.s; quad.u.kD.value.copy(compK.d); quad.u.g.value = GLOW.paint(renderer, roomGeo(a), n / 2); quad.u.px.value = 2 / n;
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(t); renderer.render(quad.sc, quad.cam); renderer.setRenderTarget(old);
  T.forEach((x) => x.dispose()); ["c", "s", "l"].forEach((k) => delete tex[a + k]); return t;   // 原始貼圖用完就丟，只留壓縮檔，省下一大半記憶體
}
let busy = false, again = false;
async function reload() {
  if (busy) { again = true; return; } busy = true;
  do { again = false; for (const a of atlas()) { await Promise.all(["c", "s", "l"].map((k) => readTex(a + k, true))); compQ.push(a); while (compQ.length) await new Promise((ok) => setTimeout(ok, 60)); } } while (again);
  busy = false;
}
/* 光線變了才重新合成；平常一次只做一張，畫面不會卡 */
function relight(renderer) {
  const s = U.kS.value, d = U.kD.value, first = !comp.walls, far = Math.abs(MOODU.nite.value - compK.n) * 0.4 + Math.abs(MOODU.lo.value - compK.lo) + Math.abs(s - compK.s) + Math.max(Math.abs(d.r - compK.d.r), Math.abs(d.g - compK.d.g), Math.abs(d.b - compK.d.b)) > 0.035;
  if (!first && !far) return; compK.s = s; compK.n = MOODU.nite.value; compK.lo = MOODU.lo.value; compK.d.copy(d);
  if (first) atlas().forEach((a) => compose(renderer, a)); else reload();
}
const SH = { shM: { value: null }, shX: { value: new THREE.Matrix4() }, shN: { value: new THREE.Vector2(1024, 1024) } };
const matCache = {};
function roomMat(a, shadow) {
  if (matCache[a]) return matCache[a];
  const m = new THREE.MeshBasicMaterial({ map: comp[a].texture });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { flick: U.flick }, shadow ? SH : {});
    if (shadow) s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 shX; varying vec3 vSh;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSh = (shX * vec4(position + normal * .025, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float flick;" + (shadow ? "\n#include <packing>\nuniform sampler2D shM; uniform vec2 shN; varying vec3 vSh;" + SOFT : ""))
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= 1. + (flick - 1.) * sampledDiffuseColor.a;" + (shadow ? "\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.0103, .003, .0012), .252 * (1. - shSoft(shM, shN, vSh - vec3(0., 0., .0008))));" : ""));
  };
  m.customProgramCacheKey = () => "room" + (shadow ? 1 : 0); return (matCache[a] = m);
}
/* 小擺飾：光存在頂點；霧面的全部在頂點算完，亮面的每點只多讀一次反射 */
const newEnv = () => ({ cube: { value: null }, shE: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, keyD: { value: new THREE.Vector3(0, 1, 0) }, keyC: { value: new THREE.Color() }, rimD: { value: new THREE.Vector3(0.7, 0.45, -0.6).normalize() }, rimC: { value: new THREE.Color("#a9a4ff").multiplyScalar(0.5) }, envF: { value: 1 } });
const ENV = newEnv();   // 讀書房的環境光；「我的家」和頭像各有自己的一份
const SHE = `vec3 shIrr(vec3 n, vec3 c[9]){ return c[0] * .886227 + (c[1] * n.y + c[2] * n.z + c[3] * n.x) * 1.023328 + (c[4] * n.x * n.y + c[5] * n.y * n.z + c[7] * n.x * n.z) * .858086 + c[6] * (.743125 * n.z * n.z - .247708) + c[8] * .429043 * (n.x * n.x - n.y * n.y); }\n`;
function litSmall(gloss) {
  const m = new THREE.MeshBasicMaterial(gloss ? {} : { side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { kS: U.kS, flick: U.flick, kD: U.kD, tf: U.tf }, MOODU, ENV);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 bakeL; attribute vec4 bakeC; attribute vec4 lampL; " + MOOD + "uniform float kS; uniform float flick; uniform vec3 kD; uniform vec3 tf; uniform vec3 shE[9]; varying vec3 vCol;" + (gloss ? " varying vec3 vNo; varying vec3 vPo;\n" : "\n") + SHE)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvCol = bakeC.rgb * bakeC.rgb * (mood(bakeL.rgb * bakeL.rgb * 4. * kS) + lampL.rgb * lampL.rgb * 4. * pool + flick * fireK * ${KF.toFixed(2)} * bakeL.a * bakeL.a * 2. * ${TF} + kD * bakeC.a * bakeC.a * 4.);\n` + (gloss ? "vNo = normal; vPo = position;" : "{ vec3 e = normalize(position - cameraPosition), n = dot(e, normal) > 0. ? -normal : normal; vCol += max(vec3(0.), shIrr(reflect(e, n), shE)) * .318 * .6 * (.045 + .12 * pow(1. - max(0., -dot(e, n)), 5.)) * min(1., .5 + dot(bakeL.rgb, vec3(2.))); }"));
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vCol;" + (gloss ? " varying vec3 vNo; varying vec3 vPo; uniform samplerCube cube; uniform vec3 keyD; uniform vec3 keyC;" : ""))
      .replace("#include <color_fragment>", "diffuseColor.rgb = vCol;" + (gloss ? ` { vec3 n = normalize(vNo), e = normalize(vPo - cameraPosition); float f = pow(1. - max(0., -dot(e, n)), 5.); diffuseColor.rgb += textureLod(cube, reflect(e, n), 2.6).rgb * ${ENVK.toFixed(1)} * (.05 + .45 * f) + keyC * .10 * pow(max(0., dot(n, normalize(keyD - e))), 90.); }` : ""));
  };
  m.customProgramCacheKey = () => "small" + (gloss ? 1 : 0); return m;
}

/* 顏色存在頂點、不受光影響 */
function tinted(o) {
  const m = new THREE.MeshBasicMaterial(o); m.customProgramCacheKey = () => "tinted" + (o.transparent ? 1 : 0);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 bakeC; varying vec4 vCol; varying vec3 vN2, vV2;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvCol = bakeC; vN2 = normalize(normalMatrix * normal); vV2 = normalize(-(modelViewMatrix * vec4(position, 1.)).xyz);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vCol; varying vec3 vN2, vV2;").replace("#include <color_fragment>", o.transparent ? "{ float f = pow(1. - abs(dot(normalize(vN2), normalize(vV2))), 2.5); diffuseColor = vec4(mix(vCol.rgb * vCol.rgb, vec3(1.), .35 + .5 * f), vCol.a * .55 + .45 * f); }" : "diffuseColor.rgb = vCol.rgb * vCol.rgb;");
  }; return m;
}

/* ---------- 房間 ---------- */
/* 每間的氣氛：房間外面的底色、牆背面、主光的顏色、整體色調、爐火和燈串的顏色；base 是平常多亮（牆面是白色的房間要低一點，不然會過曝、看不到光暈），sun 是陽光多強，pool 是燈下的光多強，night 是晚上暗多少，neon 是霓虹燈 */
/* dim 是 [白天, 晚上] 房間多暗，1 是烘焙的原始亮度。數字是逐間量出來的，跟換風格前的房間差不多亮 */
const LOOK = {
  home: { bg: ["#5a2f1c", "#1d0d07"], dim: [1, 0.62], back: "#2a140b", key: "#ffe9d2" },
  cafe: { bg: ["#4a2a1c", "#170b07"], dim: [0.29, 0.1], back: "#2a160e", key: "#ffe6cc", neon: [["#ff8fb8", -1.58, 1.7, -3.65]] },
  library: { bg: ["#34412c", "#10160e"], dim: [0.21, 0.1], back: "#24130b", key: "#ffe6cc" },
  study: { bg: ["#a9b7c4", "#6f8091"], dim: [0.90, 0.625], back: "#6b7a88", key: "#fff0e0", tint: [1.02, 0.95, 0.86], base: 0.76, sun: 0.5, pool: 1.8 },
  space: { bg: ["#22315f", "#070b1a"], dim: [0.56, 0.34], back: "#141c36", key: "#eef0ff", tint: [1, 1, 1.02], tf: [0.22, 0.75, 1], glow: "#4ad8ff", bulbs: ["#bfefff", "#8fe0ff", "#d6e4ff", "#a8d8ff"], bulbGlow: "#5ac8ff", night: 0.25, neon: [["#4ad8ff", 1.5, 2.8, -3.2]] },
  school: { bg: ["#b7c98c", "#7f9a62"], dim: [0.5, 0.3], back: "#8a6238", key: "#fff0da", base: 0.84, sun: 0.75, pool: 1.3 },
  konbini: { bg: ["#44536a", "#1c2433"], dim: [0.79, 0.74], back: "#4a5666", key: "#fff1e2", tint: [1.05, 1.0, 0.92], base: 0.66, sun: 0.36, pool: 1.8 },
  washitsu: { bg: ["#6a6a44", "#25261a"], dim: [0.5, 0.2], back: "#3a281c", key: "#ffeed6", tint: [0.98, 0.92, 0.9], base: 0.8, sun: 0.7, pool: 1.2 },
  cabin: { bg: ["#4c5a30", "#171d0e"], dim: [0.37, 0.1], back: "#3a2212", key: "#ffe9d2" },
  beach: { bg: ["#8fd0dc", "#4a9db4"], dim: [0.56, 0.3], back: "#6fa4b0", key: "#fff3e0", tint: [1.05, 1.02, 0.96], base: 0.82, sun: 0.75, pool: 1.4 },
  rooftop: { bg: ["#46425e", "#15141f"], dim: [0.34, 0.1], back: "#23242f", key: "#ffeadb", tint: [1.04, 1.02, 1.04], neon: [["#ff6ab0", -1.58, 1.7, -3.65]] },
  lodge: { bg: ["#8b9bb4", "#3c4a62"], dim: [0.38, 0.1], back: "#4a2c18", key: "#ffebd6" }
};
const look = () => LOOK[room.replace("+", "")] || LOOK.home;
/* 經典佈置的顏色：[目標色, 換掉幾成]，依照貼圖原本的明暗上色 */
const PAINT = {
  cafe: { walls: ["#8a4a34", 0.7], floor: ["#5e3d2a", 0.8], soft: ["#c9955c", 0.35] },
  library: { walls: ["#6a3a26", 0.6], floor: ["#3f6e4e", 0.85], soft: ["#a83a34", 0.4] },
  study: { walls: ["#c4c2ba", 0.92], floor: ["#a3a29c", 0.92], furn: ["#b98d62", 0.4], soft: ["#7f97ad", 0.55] },
  space: { walls: ["#8d9ab4", 0.94], floor: ["#6b7690", 0.94], furn: ["#a4b0c4", 0.7], soft: ["#4d74b4", 0.7] },
  school: { walls: ["#d9bd8e", 0.85], floor: ["#b98a58", 0.7], furn: ["#a9845a", 0.3], soft: ["#d98c4a", 0.4] },
  konbini: { walls: ["#c0c8ca", 0.92], floor: ["#a6adaf", 0.92], furn: ["#b9c0c4", 0.5], soft: ["#43a878", 0.6] },
  washitsu: { walls: ["#b09c78", 0.85], floor: ["#85845a", 0.85], furn: ["#7a5a3e", 0.4], soft: ["#7a8a5a", 0.5] },
  cabin: { walls: ["#8a5a30", 0.5], floor: ["#7a5232", 0.5], soft: ["#b0482f", 0.35] },
  beach: { walls: ["#c3cbc4", 0.9], floor: ["#b59d78", 0.9], furn: ["#d9c8a4", 0.6], soft: ["#4da0bc", 0.6] },
  rooftop: { walls: ["#565b66", 0.9], floor: ["#7a6f68", 0.85], furn: ["#a98256", 0.3], soft: ["#c9587a", 0.4] },
  lodge: { walls: ["#8a5230", 0.4], floor: ["#94603c", 0.5], soft: ["#b0302a", 0.4] }
}, PAINT_L = { walls: 0.129, floor: 0.18, props: 0.111, furn: 0.173, soft: 0.366 };   // 每張貼圖平均多亮

let flameU = null, flame = null, flameTex = null, bulbsI = null, hands = [], wallHands = [], pend = null, scene = null, bulbCol = [], envKey = "", keyLight = null, dirs = [], shadeU = null;
const cv = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
/* 爐火：三層火舌（外橘、中黃、白芯）用雜訊一直往上飄，邊緣柔柔的像軟膠；底下一床會呼吸的炭火 */
const FIRE_NOISE = `float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(fh(i), fh(i + vec2(1., 0.)), f.x), mix(fh(i + vec2(0., 1.)), fh(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ return .55 * fn(p) + .3 * fn(p * 2.03 + 1.7) + .15 * fn(p * 4.01 + 4.1); }`;
function flameTexture() {
  return cv(480, 540, (g) => {
    g.scale(2, 2); g.translate(-225, -170);
    const path = (p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 6) g.bezierCurveTo(...p.slice(i, i + 6)); g.closePath(); };
    const layer = (p, top, bot, y0, y1, glow, blur) => { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, top); f.addColorStop(1, bot); g.fillStyle = f; g.shadowColor = glow; g.shadowBlur = blur; path(p); g.fill(); };
    layer([345, 428, 298, 428, 262, 400, 266, 356, 268, 330, 291, 318, 287, 286, 304, 298, 308, 312, 311, 330, 332, 304, 316, 266, 348, 226, 350, 264, 386, 284, 383, 324, 393, 314, 399, 302, 399, 282, 414, 308, 429, 328, 426, 362, 424, 402, 392, 428, 345, 428], "#ee7c26", "#ff9a30", 226, 428, "rgba(255,120,30,.9)", 26);
    layer([345, 427, 310, 427, 288, 404, 293, 374, 296, 354, 312, 350, 310, 326, 324, 338, 324, 346, 327, 354, 338, 336, 332, 306, 349, 280, 351, 308, 371, 322, 368, 352, 376, 344, 379, 336, 379, 324, 390, 344, 402, 356, 399, 378, 396, 404, 380, 427, 345, 427], "#ffab37", "#ffc44c", 280, 427, "rgba(255,180,60,.9)", 14);
    layer([346, 426, 318, 426, 303, 406, 308, 386, 311, 374, 322, 370, 321, 354, 331, 362, 332, 368, 334, 374, 342, 360, 338, 340, 348, 320, 350, 340, 364, 352, 361, 374, 367, 368, 369, 362, 369, 354, 378, 368, 387, 376, 384, 392, 381, 410, 370, 426, 346, 426], "#ffdf6e", "#fff3b4", 320, 420, "rgba(255,240,160,1)", 16);
  });
}
/* 每間房的爐火樣式（2026-12-29 Jonathan 選的）：我家書房現在這版、圖書館圓潤卡通、雪山小屋小火苗、森林小屋舊版、頂樓柔光寫實 */
const FIRE_BY = { home: "now", library: "round", lodge: "low", cabin: "old", rooftop: "soft" };
const FIRE_TONGUE = `float tongue(float x, float h, float top, float r, float sw, float n, float k, float e){ float y = h / top; if (y > 1.) return 9.;
  float w = y < .24 ? r * sqrt(max(0., 1. - pow((.24 - y) / .26, 2.))) : r * pow((1. - y) / .76, e);
  return abs(x - sw) / max(w, .001) + (n - .5) * k * y; }`;
const FIRE_HEAD = `varying vec2 u; uniform float t; ${FIRE_NOISE}\n${FIRE_TONGUE}\n`;
const FIRE_FS = {
  round: (SWZ) => FIRE_HEAD + `void main(){ float x = (u.x - .5) * 2., h = (u.y - .05) / .93;
    float sw = .07 * h * h * sin(t * 2.1 + h * 3.), n = fbm(vec2(x * 1.3, h * 1.8 - t * 1.6));
    float p = 1. + .07 * sin(t * 5.) + .04 * sin(t * 11.3);
    float dO = min(tongue(x, h, .74 * p, .5, sw, n, .55, .55), min(tongue(x + .36, h, .5 + .06 * sin(t * 3.3), .32, sw * .6 - .04 * h, n, .5, .55), tongue(x - .36, h, .54 + .06 * sin(t * 3.9 + 2.), .32, sw * .6 + .04 * h, n, .5, .55)));
    float dM = tongue(x, h, .54 * p, .36, sw * .8, n, .45, .6), dC = tongue(x, h, .34 + .03 * sin(t * 6.), .22, sw * .6, n, .35, .65);
    float mO = 1. - smoothstep(.93, 1.0, dO), mM = 1. - smoothstep(.9, .98, dM), mC = 1. - smoothstep(.86, .96, dC), rim = smoothstep(.76, .86, dO);
    vec3 col = mix(vec3(1., .56, .16), vec3(.93, .36, .1), rim); col = mix(col, vec3(1., .8, .3), mM); col = mix(col, vec3(1., .97, .78), mC);
    float halo = .25 * exp(-2.4 * max(0., dO - 1.)) * (1. - smoothstep(.2, 1., h));
    vec4 c = vec4(pow(mix(vec3(1., .6, .25), col, mO), vec3(2.2)), max(mO, halo));c.a *= smoothstep(0., .05, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y))); gl_FragColor = ${SWZ};\n#include <colorspace_fragment>\n}`,
  soft: (SWZ) => FIRE_HEAD + `float lobe(float x, float h, float top, float r){ float y = h / top; return y > 1. || y < -.1 ? 9. : abs(x) / max(r * pow(max(0., 1. - y), .65) * smoothstep(-.08, .16, y), .001); }
  void main(){ float x = (u.x - .5) * 2., h = (u.y - .04) / .94;
    vec2 q = vec2(x * 2.2, h * 3. - t * 2.6); float n = fbm(q + vec2(fbm(q * 1.4 + t * .3), 0.) * .9);
    float sw = .07 * h * sin(t * 2.5 + h * 4.);
    float d0 = lobe(x - sw, h, .86 + .05 * sin(t * 6.), .52), d1 = lobe(x - .3 - sw * .6, h, .58 + .06 * sin(t * 3.4), .32), d2 = lobe(x + .31 - sw * .6, h, .62 + .06 * sin(t * 4.1 + 2.), .32), d = min(d0, min(d1, d2));
    float I = (max(0., 1. - d0) + .75 * max(0., 1. - d1) + .75 * max(0., 1. - d2)) * 1.15 - h * .35 - (n - .45) * 1.3 * (.3 + h);
    vec3 col = I < .4 ? mix(vec3(.75, .16, .04), vec3(1., .45, .1), I / .4) : I < .85 ? mix(vec3(1., .45, .1), vec3(1., .78, .28), (I - .4) / .45) : mix(vec3(1., .78, .28), vec3(1., .97, .86), clamp((I - .85) / .5, 0., 1.));
    float a = smoothstep(.02, .3, I), halo = .25 * exp(-2. * max(0., d - 1.)) * (1. - smoothstep(.1, .9, h));
    vec4 c = vec4(pow(col, vec3(2.2)), max(a, halo));c.a *= smoothstep(0., .05, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y))); gl_FragColor = ${SWZ};\n#include <colorspace_fragment>\n}`,
  low: (SWZ) => FIRE_HEAD + `void main(){ float x = (u.x - .5) * 2., h = (u.y - .05) / .93, dO = 9., dC = 9.;
    float n = fbm(vec2(x * 2., h * 3. - t * 2.2));
    float CX[5]; CX[0] = -.5; CX[1] = -.25; CX[2] = .02; CX[3] = .27; CX[4] = .5;
    for (int i = 0; i < 5; i++){ float f = float(i), cx = CX[i], r = .23 + .04 * sin(f * 2.7), tp = .3 + .12 * (1. - abs(f - 2.) / 2.) + .07 * sin(t * (3. + f * .7) + f * 2.1) + .03 * sin(t * 9. + f);
      float sw = .06 * h * sin(t * 4. + f * 1.7); dO = min(dO, tongue(x - cx, h, tp, r, sw, n, 1., .65)); dC = min(dC, tongue(x - cx, h, tp * .55, r * .5, sw, n, .6, .65)); }
    float mO = 1. - smoothstep(.85, 1., dO), mC = 1. - smoothstep(.75, .95, dC);
    vec3 col = mix(mix(vec3(1., .55, .15), vec3(.92, .3, .08), smoothstep(.1, .4, h)), vec3(1., .9, .55), mC);
    float halo = .3 * exp(-2.5 * max(0., dO - 1.)) * (1. - smoothstep(.0, .5, h));
    vec4 c = vec4(pow(mix(vec3(1., .55, .2), col, mO), vec3(2.2)), max(mO, halo));c.a *= smoothstep(0., .05, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y))); gl_FragColor = ${SWZ};\n#include <colorspace_fragment>\n}`,
};
const FIRE_BED = { now: 1, round: 1, soft: 1.1, low: 1.9 };
const basis = (m, s) => { const x = V(m[0]).normalize(), y = V(m[1]).normalize(), z = V(m[2]).normalize(); return new THREE.Matrix4().makeBasis(x, y, z).scale(new THREE.Vector3(s, s, s)).setPosition(V(m[3])); };
const handGeo = (l, w) => { const g = new THREE.CapsuleGeometry(w, l, 3, 8); g.translate(0, l / 2, 0); g.scale(1, 1, 0.5); return g; };

/* 牆上兩串燈的燈泡位置 */
function bulbs() { const P = [], run = (ax, az, bx, bz, n) => { for (let k = 0; k < n; k++) for (let j = 1; j < 8; j += 2) { const t = (k + j / 8) / n, u = j / 8; P.push(new THREE.Vector3(ax + (bx - ax) * t, 3.065 - 0.96 * u * (1 - u), az + (bz - az) * t)); } }; run(7.7, -3.84, -4.72, -3.84, 6); run(-4.84, -3.72, -4.84, 6.9, 5); return P; }
/* 這間房有哪些燈：各自照亮周圍，再加一圈光暈 */
function lamps(sc) {
  const lk = look(), warm = "#ffdcae", halo = "#ffb866", P = bulbs(), hang = J.spr || [], desk = J.dl0, L = [], H = [], move = (p, x, y, z) => p.clone().add(new THREE.Vector3(x, y, z));
  J.lamps.map(V).forEach((p, i) => {
    if (i < Math.min(3, desk)) { L.push([p, warm, 0.5, 0.35]); H.push([p, halo, 0.62, 0.34, 0.6]); }   // 吧台上的吊燈
    else if (i < desk) { L.push([move(p, 0, -0.1, 0), warm, 2.3, 0.4]); H.push([p, halo, 1.7, 0.24, 0.5], [p, "#ffe2b0", 0.55, 0.2, 0.42]); }   // 落地燈
    else { L.push([p, warm, 0.6, 0.4]); H.push([p, halo, 0.95, 0.26, 0.56]); }   // 桌上的檯燈
  });
  hang.forEach(([x, y, z, c, s]) => { const p = new THREE.Vector3(x, y, z); L.push([p, C(c).lerp(C(warm), 0.45), Math.min(0.8, 5 / hang.length) * s / 0.42, 0.5]); H.push([p, c, s * 1.75, 0.38, 0.72, 2]); });
  if (J.fire) { const p = move(V(J.fire), 0.62, 0.42, 0), c = lk.glow || "#ff8a35"; L.push([move(p, 0.45, 0.1, 0), lk.glow || "#ffb070", 2.0, 1.1]); H.push([p, c, 1.5, 0.16, 0.26, 1], [p, c, 3.4, 0.13, 0.27, 1]); }
  if (J.tv) L.push([move(V(J.tv), 0.3, 0, 0), "#9fd0ff", 0.12, 0.2]);
  (lk.neon || []).forEach(([c, x, y, z]) => { const p = new THREE.Vector3(x, y, z); L.push([p, c, 0.3, 0.15]); H.push([p, c, 1.0, 0.16, 0.34]); });
  P.forEach((p, i) => { L.push([p, lk.bulbGlow || "#ffcf90", 0.05, 0.1]); H.push([p, lk.bulbGlow || (lk.bulbs || ["#ffb85e", "#ffa84a", "#ffb080", "#ffc470"])[i % 4], 0.36, 0.5, 0.85, 2]); });
  GLOW.setLamps(L); GLOW.halos(sc, H); GLOW.beam(sc, J.win, { x: 0.55, y: 1.95, z: 2.25 });
}
let winO = null;   // 窗戶那一片：scene3d.js 換成看得到外景的材質
function buildRoom(sc, skyTex, tvTex, renderer, e) {
  winO = null; scene = sc; REN = renderer; U.tf.value.setRGB(...(look().tf || [1, 0.5, 0.2])); compK.s = -1; if (e) sunK(e); lamps(sc); relight(renderer);
  atlas().forEach((a) => {
    const sh = a !== "walls" && a !== "props", o = new THREE.Mesh(roomGeo(a), roomMat(a, sh)); scene.add(o);   // 會動的人和東西，影子在同一次就疊上去
    if (sh) o.onBeforeRender = () => { if (keyLight && keyLight.shadow.map) { SH.shM.value = keyLight.shadow.map.texture; SH.shX.value.copy(keyLight.shadow.matrix); SH.shN.value.copy(keyLight.shadow.mapSize); } };
  });
  scene.add(new THREE.Mesh(roomGeo("back"), new THREE.MeshBasicMaterial({ color: look().back })));
  ["matte", "gloss"].forEach((k) => GLOW.vertexLight(roomGeo(k))); scene.add(new THREE.Mesh(roomGeo("matte"), litSmall(false)));
  scene.add(new THREE.Mesh(roomGeo("gloss"), litSmall(true)));
  // 自己會亮的東西（霓虹、燈泡、螢幕）和玻璃
  if (J.m.glow) { const o = new THREE.Mesh(roomGeo("glow"), tinted({ side: THREE.DoubleSide })); o.raycast = () => {}; scene.add(o); }
  if (J.m.glass) { const o = new THREE.Mesh(roomGeo("glass"), tinted({ transparent: true, depthWrite: false })); o.raycast = () => {}; o.renderOrder = 2; scene.add(o); }
  shadeU = { k: { value: 1 } };
  scene.add(new THREE.Mesh(roomGeo("shade"), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: shadeU,
    vertexShader: "attribute float hh; varying float h; varying vec3 n; varying vec3 w; void main(){ h=hh; n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); w=normalize(-p.xyz); gl_Position=projectionMatrix*p; }",
    fragmentShader: "varying float h; varying vec3 n; varying vec3 w; uniform float k; void main(){ float f=abs(dot(normalize(n),normalize(w))); float c=exp(-pow((h-.42)/.42,2.)); vec3 a=mix(vec3(.93,.66,.36),vec3(1.,.93,.74),smoothstep(.0,.85,f*.75+c*.35)); if(!gl_FrontFacing) a=mix(a,vec3(1.,.9,.66),.6); gl_FragColor=vec4(pow(a,vec3(2.2))*k,1.);\n#include <colorspace_fragment>\n}" })));
  // 窗外的天空和電視畫面沿用正式版畫的內容
  { const [x, y, w, h] = J.win, o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: skyTex })); o.position.set(x, y, -3.972); scene.add(o); winO = o; }
  if (J.tv) { const o = new THREE.Mesh(new THREE.PlaneGeometry(0.455, 0.335), new THREE.MeshBasicMaterial({ map: tvTex })); o.rotation.y = Math.PI / 2; o.position.copy(V(J.tv)); scene.add(o); }
  if (J.brd) { const g = J.brd, t = cv(384, 490, (c) => { c.textAlign = "center"; c.fillStyle = "#fff6e6"; c.font = "bold 62px sans-serif"; c.fillText("CAFÉ", 192, 92); c.strokeStyle = "#f3a9ac"; c.lineWidth = 5; c.beginPath(); c.moveTo(70, 122); c.lineTo(314, 122); c.stroke(); c.font = "44px sans-serif"; ["拿鐵", "可可", "鬆餅"].forEach((s, i) => c.fillText(window.Kaida ? window.Kaida.nm(s) : s, 192, 196 + i * 70, 360)); c.fillStyle = "#ffe08a"; c.font = "bold 42px sans-serif"; c.fillText(window.Kaida ? window.Kaida.nm("今天也加油") : "今天也加油", 192, 440, 360); });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.57), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.92 })); o.applyMatrix4(basis(g, 1)); scene.add(o); }
  // 爐火
  flame = null; if (J.fire) { const fp = V(J.fire); U.fireP.value.copy(fp).add(new THREE.Vector3(0.15, 0.35, 0));
  flameU = { t: { value: 0 } }; const SWZ = look().tf ? "c.bgra" : "c", fk = FIRE_BY[room.replace("+", "")] || "now", old = fk === "old", st = { bed: FIRE_BED[fk] || 1 };
  if (old) flameU.m = { value: flameTex || (flameTex = flameTexture()) };
  const fs = old ? `varying vec2 u; uniform float t; uniform sampler2D m;
    void main(){ float y=max(0.,u.y-.06), k=y*y; vec2 q=u;
      q.x+=k*(.075*sin(t*3.0-u.y*6.)+.035*sin(t*6.1-u.y*11.+u.x*5.)); q.y=.045+(u.y-.045)*(1.+.055*sin(t*4.3+u.x*7.)+.03*sin(t*8.3+u.x*13.));
      vec4 c=texture2D(m,clamp(q,0.,1.)); c.a*=smoothstep(0.,.04,min(min(u.x,1.-u.x),min(u.y,1.-u.y)));
      for(int i=0;i<4;i++){ float f=float(i), z=fract(t*(.2+.05*f)+f*.27+.45); vec2 e=vec2(.22+.17*f+.03*sin(t*2.+f*2.),.52+.44*z)-u; float a=smoothstep(.022,.010,abs(e.x)*1.7+abs(e.y)*.85)*sin(z*3.1416); c=mix(c,vec4(1.,.36,.06,1.),a); }
      gl_FragColor=${SWZ};\n#include <colorspace_fragment>\n}` : FIRE_FS[fk] ? FIRE_FS[fk](SWZ) : `varying vec2 u; uniform float t; ${FIRE_NOISE}
    float tongue(float x, float h, float top, float r, float sw, float n, float k){ float y = h / top; if (y > 1.) return 9.;
      float w = y < .24 ? r * sqrt(max(0., 1. - pow((.24 - y) / .26, 2.))) : r * pow((1. - y) / .76, .8);
      return abs(x - sw) / max(w, .001) + (n - .5) * k * y; }
    void main(){ float x = (u.x - .5) * 2., h = (u.y - .05) / .93;
      float sw = .11 * h * h * sin(t * 2.3 + h * 3.) + .05 * h * sin(t * 5.3 + h * 8.);
      float n = fbm(vec2(x * 1.7, h * 2.4 - t * 2.1)), n2 = fbm(vec2(x * 2.6 + 3., h * 3.2 - t * 2.9));
      float pulse = 1. + .06 * sin(t * 7.) + .04 * sin(t * 13.1);
      float s2 = .06 * h * sin(t * 3.1 + 1.3 + h * 5.), s3 = .06 * h * sin(t * 2.7 + 4.1 + h * 6.);
      float dO = min(tongue(x, h, .82 * pulse, .44, sw, n, 1.1), min(tongue(x + .33, h, .56 + .07 * sin(t * 3.7), .31, s2 - .05 * h, n, 1.), tongue(x - .35, h, .6 + .07 * sin(t * 4.3 + 2.), .31, s3 + .05 * h, n, 1.)));
      float dM = min(tongue(x, h, .6 * pulse, .33, sw * .8, n2, .9), min(tongue(x + .22, h, .38, .2, s2, n2, .8), tongue(x - .24, h, .41, .2, s3, n2, .8)));
      float dC = tongue(x, h, .38 + .04 * sin(t * 6.), .21, sw * .6, n2, .8);
      float mO = 1. - smoothstep(.84, 1.02, dO), mM = 1. - smoothstep(.78, .98, dM), mC = 1. - smoothstep(.66, .92, dC);
      vec3 col = mix(vec3(1., .5, .14), vec3(.88, .24, .08), smoothstep(.35, 1., h));
      col = mix(col, mix(vec3(1., .72, .22), vec3(1., .6, .18), h), mM); col = mix(col, vec3(1., .95, .7), mC);
      col *= 1. + .12 * (n - .5);
      float halo = .3 * exp(-2.6 * max(0., dO - 1.)) * (1. - smoothstep(.2, 1., h)) * step(0., h + .05);
      float a = max(mO, halo); vec4 c = vec4(pow(mix(vec3(1., .55, .2), col, mO), vec3(2.2)), a);
      c.a *= smoothstep(0., .05, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y)));
      gl_FragColor = ${SWZ};\n#include <colorspace_fragment>\n}`;
  flame = new THREE.Mesh(old ? new THREE.PlaneGeometry(0.72, 0.81) : new THREE.PlaneGeometry(0.84, 0.95), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: flameU,
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: fs }));
  flame.position.copy(fp).add(new THREE.Vector3(0.22, old ? 0.40 : 0.47, 0)); flame.rotation.order = "YXZ"; flame.raycast = () => {}; flame.renderOrder = 4; flame.name = "flame"; scene.add(flame);
  if (!old) {
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: flameU,
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 u; uniform float t; ${FIRE_NOISE}
    void main(){ vec2 q = (u - .5) * 2.; float r = length(q * vec2(1., 1.15)), n = fbm(u * 7. + vec2(t * .25, -t * .18)), m = 1. - smoothstep(.45, 1., r);
      float g = smoothstep(.35, .85, n) * (.75 + .25 * sin(t * 1.7 + n * 9.));
      vec3 col = mix(vec3(.55, .1, .03), vec3(1., .5, .14), g) + vec3(1., .78, .35) * pow(g, 3.) * .8;
      vec4 c = vec4(pow(col, vec3(2.2)) * m * (.7 + .5 * g) * 1.4 * ${(+st.bed).toFixed(3)}, 1.); gl_FragColor = ${SWZ};\n#include <colorspace_fragment>\n}` }));
  bed.rotation.x = -Math.PI / 2; bed.position.copy(fp).add(new THREE.Vector3(0.26, 0.012, 0)); bed.raycast = () => {}; bed.renderOrder = 3; scene.add(bed);
  }
  } else U.fireP.value.set(0, -50, 0);
  // 牆上的燈串
  { const P = bulbs(), line = [], run = (ax, az, bx, bz, n) => { for (let k = 0; k < n; k++) for (let j = 0; j <= 8; j++) { const t = (k + j / 8) / n, u = j / 8, p = new THREE.Vector3(ax + (bx - ax) * t, 3.10 - 0.24 * 4 * u * (1 - u), az + (bz - az) * t); line.push(p); } };
    run(7.7, -3.84, -4.72, -3.84, 6); run(-4.84, -3.72, -4.84, 6.9, 5);
    const L = new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), new THREE.LineBasicMaterial({ color: "#3a2012" })); L.raycast = () => {}; scene.add(L);
    bulbsI = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 10, 8), new THREE.MeshBasicMaterial(), P.length); const m4 = new THREE.Matrix4(), col = look().bulbs || ["#ffe3a0", "#ffd07a", "#ffb7a0", "#ffe9c0"];
    P.forEach((p, i) => { bulbsI.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)); bulbsI.setColorAt(i, C(col[i % 4])); }); bulbsI.raycast = () => {}; scene.add(bulbsI);
  }
  // 六個番茄鐘和牆上的大鐘：指針走真的時間
  const hm = new THREE.MeshBasicMaterial({ color: "#2a1f1a" });
  hands = [handGeo(0.056, 0.0088), handGeo(0.09, 0.0068)].map((g) => { const o = new THREE.InstancedMesh(g, hm, 6); o.frustumCulled = false; o.raycast = () => {}; scene.add(o); return o; });
  wallHands = !J.wclk ? [] : [handGeo(0.13, 0.012), handGeo(0.19, 0.009)].map((g) => { const o = new THREE.Mesh(g, hm); o.matrixAutoUpdate = false; scene.add(o); return o; });
  if (J.wclk) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), hm); o.applyMatrix4(basis(J.wclk, 1)); scene.add(o); }
  setClock();
}
/* 牆上的招牌：signs.js 的清單；換語言時重畫上面的字 */
let signTex = [];
if (window.Kaida && window.Kaida.onLang) window.Kaida.onLang(() => signTex.forEach(([t, p]) => { const g = t.image.getContext("2d"); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, p.w, p.h); p.draw(g, p.w, p.h); t.needsUpdate = true; }));
function signs(list) {
  signTex = [];
  list.forEach(([p, w, h, x, y, z, side, lit, round]) => {
    const t = cv(p.w * 2, p.h * 2, (g) => { g.scale(2, 2); p.draw(g, p.w, p.h); }); signTex.push([t, p]); const m = new THREE.MeshBasicMaterial({ map: t, transparent: !round && !lit, color: lit ? "#ffffff" : "#ebe4da" });
    t.anisotropy = 4; const o = new THREE.Mesh(round ? new THREE.CircleGeometry(w / 2, 40) : new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.y = side === "left" ? Math.PI / 2 : +side || 0; o.raycast = () => {}; scene.add(o);
  });
}
/* 轉盤上的唱片：在正式版的每格更新裡轉 */
function recordMesh() { const g = new THREE.Group(); if (!J.rec) return g; g.position.copy(V(J.rec)).add(new THREE.Vector3(0, 0.008, 0)); [[0.155, 0.012, "#26211e"], [0.052, 0.015, "#d9402f"]].forEach(([r, h, c]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 36), new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 })); g.add(m); }); const n = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.013, 0.012), new THREE.MeshStandardMaterial({ color: "#f4e2c4" })); n.position.set(0.1, 0.002, 0); g.add(n); return g; }
let clockAt = 0;
function setClock() {
  const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, h = d.getHours() % 12 + m / 60, a = [h * Math.PI / 6, m * Math.PI / 30], T = new THREE.Matrix4(), R = new THREE.Matrix4();
  J.clk.forEach((c, i) => { const B = basis(c, Math.hypot(...c[0])); hands.forEach((o, k) => o.setMatrixAt(i, T.copy(B).multiply(R.makeRotationZ(-a[k])))); });
  hands.forEach((o) => { o.instanceMatrix.needsUpdate = true; }); wallHands.forEach((o, k) => o.matrix.copy(basis(J.wclk, 1)).multiply(R.makeRotationZ(-a[k])));
}

/* ---------- 即時的燈：只照會動的人和東西 ---------- */
function lighting(sc, renderer) {
  renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1; envKey = "";
  const mid = new THREE.Vector3(1.4, 0.6, 1.5), Y = 0.64, P = 0.72, fw = new THREE.Vector3(-S(Y) * Math.cos(P), -S(P), -Math.cos(Y) * Math.cos(P)), rt = new THREE.Vector3(Math.cos(Y), 0, -S(Y)), up = new THREE.Vector3().crossVectors(rt, fw);
  const dir = (c, i, u, r, f, k) => { const l = new THREE.DirectionalLight(c, i); l.position.copy(mid).addScaledVector(up, u * k).addScaledVector(rt, r * k).addScaledVector(fw, f * k); l.target.position.copy(mid); sc.add(l, l.target); return l; };
  keyLight = dir(look().key, 3.1, 2.6, -1.6, -3.0, 3); keyLight.castShadow = true; keyLight.shadow.mapSize.set(1024, 1024); keyLight.shadow.bias = -0.0008; keyLight.shadow.normalBias = 0.025; keyLight.shadow.radius = 4; keyLight.shadow.intensity = 0.6;
  Object.assign(keyLight.shadow.camera, { left: -7.6, right: 7.6, top: 6.4, bottom: -6.4, near: 2, far: 24 });
  const way = (u, r, f) => new THREE.Vector3().addScaledVector(up, u).addScaledVector(rt, r).addScaledVector(fw, f).normalize();
  dirs = [{ c: C("#ffe6d6"), i: 0.35, d: way(0.8, 2.5, -3.5) }, { c: C("#a9a4ff"), i: 0.5, d: way(1.6, 2.2, 1.0) }]; ENV.keyD.value.copy(keyLight.position).sub(mid).normalize(); ENV.rimD.value.copy(dirs[1].d);
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; shTick = 0;   // 影子每兩格更新一次
  sc.environmentIntensity = ENVK;
}
/* 時間變了：調整三份光的比例，環境光跟著換 */
let last = null, REN = null, shTick = 0;
let dim = 1;   // 這間房現在要多暗（LOOK 的 dim：[白天, 晚上]），照不到燈的地方暗得最多，燈和陽光照到的地方少暗一點
function sunK(e) {
  const day = Math.max(0, Math.min(1, (e.sun - 0.2) / 1.6)), sun = C(e.sunC).lerp(C("#ffffff"), 0.35), [dd, dn] = look().dim, n = e.dark * (look().night || 1);
  dim = dd + (dn - dd) * e.dark; const lit = Math.pow(dim, 0.6);
  U.kS.value = (1.1 + 0.05 * day) * (look().base || 1);
  U.kD.value.copy(sun).multiplyScalar(1.05 * day * (look().sun || 1)).add(C("#5a78c8").multiplyScalar(0.05 * (1 - day))).multiplyScalar(lit);
  MOODU.nite.value = n; MOODU.lo.value = dim * (1 + (LO - 1) * n); MOODU.hi.value = lit * (1 + (HI - 1) * n);
  MOODU.pool.value = (0.35 + 0.85 * e.dark) * (look().pool || 1) * lit; MOODU.fireK.value = (1 + 0.7 * e.dark) * lit; return day;
}
function applyEnv(e, renderer) {
  const day = sunK(e); last = e; if (renderer) relight(renderer);
  shadeU.k.value = 1; GLOW.light(e);
  if (keyLight) { keyLight.intensity = (FIG.main + 0.1 * day) * (1 - 0.05 * MOODU.nite.value) * Math.pow(dim, FIG.key); ENV.rimC.value.set("#a9a4ff").multiplyScalar(FIG.rim * Math.pow(dim, FIG.key)); ENV.envF.value = FIG.env * Math.pow(dim, FIG.key - 0.6) / (1 - 0.25 * MOODU.nite.value); keyLight.color.set(look().key).lerp(C("#fff6ea"), day * 0.7); }
  const k = day.toFixed(1) + e.sunC; if (!renderer || (envKey && envKey.split("#")[0] === day.toFixed(1))) return; envKey = k;
  const a = view(Uint16Array, J.env.s), b = view(Uint16Array, J.env.d), h = THREE.DataUtils.fromHalfFloat, d = U.kD.value, ks = U.kS.value * (1 - 0.25 * MOODU.nite.value) * Math.pow(dim, 0.6);
  ENV.keyC.value.copy(keyLight.color).multiplyScalar((3.1 + 0.25 * day) * (1 - 0.22 * MOODU.nite.value) * Math.pow(dim, 0.6));
  scene.environment = bakeEnv(ENV, renderer, J.env.w, J.env.h, dirs, (i) => [h(a[i]) * ks + h(b[i]) * d.r, h(a[i + 1]) * ks + h(b[i + 1]) * d.g, h(a[i + 2]) * ks + h(b[i + 2]) * d.b]);
}
/* 把四周的光（經緯圖）算成三種：漫射用的球諧係數、反射用的立方體貼圖、一般材質用的環境貼圖 */
function bakeEnv(E, renderer, W, H, lights, px) {
  const F = THREE.DataUtils, o = new Uint16Array(W * H * 4), sh = E.shE.value; sh.forEach((v) => v.set(0, 0, 0));
  const cx = [], cz = []; for (let x = 0; x < W; x++) { const f = ((x + 0.5) / W - 0.5) * 2 * Math.PI; cx.push(Math.cos(f)); cz.push(Math.sin(f)); }
  for (let y = 0; y < H; y++) { const th = ((y + 0.5) / H - 0.5) * Math.PI, ny = Math.sin(th), cy = Math.cos(th), dw = cy * (Math.PI / H) * (2 * Math.PI / W);
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, nx = cx[x] * cy, nz = cz[x] * cy, v = px(i, nx, ny, nz);
      lights.forEach((l) => { const kp = l.k || 12, q = l.i / ENVK * kp / (2 * Math.PI * (1 - Math.exp(-2 * kp))) * Math.exp(kp * (nx * l.d.x + ny * l.d.y + nz * l.d.z - 1)); v[0] += l.c.r * q; v[1] += l.c.g * q; v[2] += l.c.b * q; });
      v.forEach((c, j) => { o[i + j] = F.toHalfFloat(c); }); o[i + 3] = 15360;
      [0.282095, 0.488603 * ny, 0.488603 * nz, 0.488603 * nx, 1.092548 * nx * ny, 1.092548 * ny * nz, 0.315392 * (3 * nz * nz - 1), 1.092548 * nx * nz, 0.546274 * (nx * nx - ny * ny)].forEach((b, k) => { const g = b * dw * ENVK; sh[k].x += v[0] * g; sh[k].y += v[1] * g; sh[k].z += v[2] * g; }); } }
  const t = new THREE.DataTexture(o, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
  const g = new THREE.PMREMGenerator(renderer), pm = g.fromEquirectangular(t); g.dispose(); if (E.rt) { E.rt.dispose(); E.pm.dispose(); }
  const rt = new THREE.WebGLCubeRenderTarget(64); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; rt.fromEquirectangularTexture(renderer, t); t.dispose();
  Object.defineProperties(E, { rt: { value: rt, configurable: true }, pm: { value: pm, configurable: true } }); E.cube.value = rt.texture; return pm.texture;   // 這兩個只用來丟掉舊的，不能算進材質的參數
}
/* 沒有烘好光的地方（我的家、頭像）用的攝影棚光：上面暖白、四周米色、下面木頭色，一盞主燈加一塊柔光板。dark 0 白天、1 晚上 */
function stage(E, renderer, sc, o) {
  const d = o.dark || 0, mix = (a, b) => C(a).lerp(C(b), d), up = mix("#fff4e2", "#8f86a8"), mid = mix("#e9cfae", "#8a6248"), low = mix("#8a5c3c", "#3c2418"), key = mix(o.sun || "#ffeed8", "#ffc890"), kd = new THREE.Vector3(...(o.key || [-0.45, 0.8, 0.55])).normalize();
  if (!E.key) { const l = new THREE.DirectionalLight("#fff", 1); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0008; l.shadow.normalBias = 0.02; l.shadow.intensity = 0.62; const r = o.r || 3.6; Object.assign(l.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 20 }); sc.add(l, l.target); Object.defineProperty(E, "key", { value: l }); }
  E.key.position.copy(kd).multiplyScalar(9).add(E.key.target.position); E.key.color.copy(key); E.key.intensity = 2.15 - 0.55 * d; E.keyD.value.copy(kd); E.keyC.value.copy(key).multiplyScalar(E.key.intensity); E.envF.value = 1.2;
  renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1; sc.environmentIntensity = ENVK;
  const amb = 0.30 - 0.07 * d;
  sc.environment = bakeEnv(E, renderer, 64, 32, [{ c: C("#fff2e4"), i: 0.9 - 0.4 * d, k: 26, d: new THREE.Vector3(-0.75, 0.5, 0.45).normalize() }, { c: C("#b9b2ff"), i: 0.35, d: new THREE.Vector3(0.7, 0.45, -0.6).normalize() }],
    (i, x, y) => { const a = y > 0 ? mid : low, b = y > 0 ? up : mid, k = y > 0 ? y : 1 + y, s = amb * (y > 0 ? 0.72 + 0.28 * y : 0.45 + 0.27 * (1 + y)); return [(a.r + (b.r - a.r) * k) * s, (a.g + (b.g - a.g) * k) * s, (a.b + (b.b - a.b) * k) * s]; });
}
const BGS = {};
function background() { return BGS[room] || (BGS[room] = cv(256, 256, (g) => { const r = g.createRadialGradient(128, 120, 10, 128, 128, 180), b = look().bg; r.addColorStop(0, b[0]); r.addColorStop(1, b[1]); g.fillStyle = r; g.fillRect(0, 0, 256, 256); })); }

/* 人物的光：人是主角，要比房間亮一點、明暗分明。key 主燈跟著房間變暗多少，lit 站的地方影響多少，tint 染上房間顏色多少，rim 背光側的淡紫色光 */
const FIG = { key: 0.18, main: 3.9, lit: 0.4, tint: 0.08, rim: 1.1, env: 1.1 };
/* 每一格：火光、燈串、時鐘，還有每個人站的地方有多亮 */
let PR = null;
/* 坐下時裙襬攤平在椅面上，不會穿過椅墊 */
function sit(chars) { Object.values(chars).forEach((st) => { const u = st.c.u; if (u) u.sit.value += ((st.c.legs[0].rotation.x < -0.8 ? 1 : 0) - u.sit.value) * 0.35; }); }
const lit = new THREE.Vector3(), probe = (k, c, x, z) => { const p = J.probe; PR = PR || view(Float32Array, p.v); const fx = Math.max(0, Math.min(p.nx - 1.001, (x - p.x0) / p.d)), fz = Math.max(0, Math.min(p.nz - 1.001, (z - p.z0) / p.d)), i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, q = (u, v) => PR[((k * p.nx + u) * p.nz + v) * 3 + c]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
function tick(t, camera, chars) {
  if (compQ.length) compose(REN, compQ.shift()); if (++shTick % 2 === 0) REN.shadowMap.needsUpdate = true;
  const fl = 1 + S(t * 9) * 0.07 + S(t * 23.1) * 0.05 + S(t * 4.3) * 0.05; U.flick.value = fl;
  if (flame) { flameU.t.value = t; flame.rotation.y = Math.atan2(camera.position.x - flame.position.x, camera.position.z - flame.position.z); flame.rotation.x = -0.25; }
  if (t - clockAt > 1) { clockAt = t; setClock(); }
  GLOW.tick(t, fl); const D = U.kD.value, day = [D.r, D.g, D.b], tf = U.tf.value.toArray(), under = [0, 0, 0];
  Object.values(chars).forEach((st) => {
    const u = st.c.u; if (!u) return; const x = st.pos.x, z = st.pos.z;
    const S0 = [0, 1, 2].map((c) => probe(0, c, x, z) * U.kS.value), m = moodAt(S0[0] * 0.3 + S0[1] * 0.59 + S0[2] * 0.11); GLOW.at(x, 0.8, z, 0, 0, 0, under);
    const L = [0, 1, 2].map((c) => S0[c] * m + under[c] * MOODU.pool.value + (probe(1, 1, x, z) * tf[c]) * KF * MOODU.fireK.value * fl * 0.6 + probe(2, 1, x, z) * day[c]);
    const l = L[0] * 0.35 + L[1] * 0.5 + L[2] * 0.15, g = Math.pow(Math.max(0.05, l) / 0.85, 0.55); lit.set(...L.map((v) => (1 + (Math.min(1.35, Math.max(0.5, g)) - 1) * FIG.lit) * (1 - FIG.tint + FIG.tint * v / Math.max(0.05, l)))); u.lit.value.lerp(lit, st.litOK ? 0.12 : 1); st.litOK = 1;
    if (st.mode === "sit" && st.seat % 2 === 0) u.lampP.value.copy(V(J.lamps[J.dl0 + st.seat / 2])); else u.lampP.value.set(0, -50, 0);
  });
}

/* ================= 公仔 ================= */
// 材質：粗糙度、亮膜、透光感、絨毛感。0膚 1髮 2上衣 3領子 4眼 5嘴 6腮紅 7金 8寶石 9鞋 10褲 11配件 12帽子 13配件二
const PM = [[0.55, 0, 1, 0], [0.52, 0, 0, 0], [0.74, 0, 0, 0], [0.9, 0, 0, 1], [0.27, 0.4, 0, 0], [0.45, 0, 0, 0], [0.7, 0, 0.5, 0], [0.45, 0.25, 0.6, 0], [0.25, 0.8, 0, 0], [0.4, 0.3, 0, 0], [0.8, 0, 0, 0], [0.55, 0.2, 0, 0], [0.5, 0.25, 0, 0], [0.5, 0.1, 0, 0]];
const KNIT = [0.95, 0, 0, 1], CLOTH = [0.8, 0, 0, 0];
const SKIN = ["#ffd8c0", "#f3c49c", "#d29a6c", "#ffe8da", "#e2ab84", "#a86a45", "#8a5532", "#653f28"];
const HAIR = ["#3b2620", "#7a4526", "#cb8c48", "#2a2a36", "#1c1716", "#ecc97f", "#b8372a", "#a6a6ae", "#f4f0e8", "#e58aa6", "#5a7ad0", "#8465cf", "#4a8f6c"];
const HAIRID = ["#3b2a20", "#7a4a2a", "#c58b4c", "#2c2c34", "#151515", "#e6c27a", "#b0302a", "#9a9aa0", "#f2efe8", "#e88aa8", "#5a7ad0", "#7a5ad0", "#4a8a6a"];
// 上衣：底色、領子（種類、顏色）、花樣（1橫條 2格子 3開襟 4吊帶褲 5拉鍊 6西裝）、花樣的兩個顏色
const TOP = {
  "tee-blue": ["#66a2e2", "ring", "#8ebcf6"], "tee-pink": ["#ea8a94", "ring", "#fbd3d2"], stripe: ["#f6efe2", "ring", "#f6efe2", 1, "#5b86bd"], hoodie: ["#6fae6c", "hood", "#5b9a5c"],
  sweater: ["#f0b83e", "roll", "#e0a22c"], cardigan: ["#e6cfa8", "ring", "#f8f2e6", 3, "#f8f2e6", "#b08a5a"], plaid: ["#d8574a", "doll2", "#c44a3e", 2, "#8f2f28", "#f0c9a8"], sport: ["#3f8079", "ring", "#f3efe6", 5, "#f3efe6"],
  overalls: ["#f6efe2", "ring", "#f6efe2", 4, "#5d86bd", "#f0b83e"], denim: ["#5d84b4", "doll2", "#4d739f", 5, "#ecd9ab"], turtle: ["#45405a", "roll", "#3a364c"], suit: ["#34405e", "doll2", "#2b3550", 6, "#f8f4ec", "#c9382c"], pjtop: ["#b9cbea", "doll2", "#f4f6fb", 1, "#a3b9e2"]
};
const LEG = { jeans: "#4f74a8", khaki: "#cdb488", blackp: "#35333c", shorts: "#ead6b2", skirt: "#d8574a", suitp: "#34405e", trackp: "#3f8079", pjp: "#b9cbea" };
// 鞋子：[顏色, 質感（粗糙度, 亮度, 0, 毛毛）]
const SHOES = { sneaker: ["#f6efe2"], canvas: ["#5b8ad0"], runner: ["#5fa86a"], maryjane: ["#d2453a", [0.3, 0.4, 0, 0]], loafer: ["#74432a", [0.28, 0.45, 0, 0]], oxford: ["#2c282c", [0.16, 0.65, 0, 0]], rainboot: ["#f2c232", [0.14, 0.55, 0, 0]], slipper: ["#f6bcc6", [0.95, 0, 0, 1]], goldshoe: ["#e8b93a", [0.2, 0.9, 0, 0]] };
const HATS = { crown: {}, beanie: { 12: "#d8453a", 11: "#fff3e0" }, straw: { 12: "#efca82", 13: "#cf3a2e" }, beret: { 12: "#4f4a6c" }, flower: { 12: "#f08ea2" }, cap: { 12: "#5b90d6", 13: "#3f6fb4" }, bunnyband: { 12: "#fff8f0", 11: "#f3a7b4" }, catband: { 12: "#4a4560" }, bucket: { 12: "#d8c18f", 13: "#a88d5c" } };
const has = (v, id) => (" " + (v || "") + " ").includes(" " + id + " ");
const lin = (h) => { const c = C(h); return [Math.sqrt(c.r) * 255, Math.sqrt(c.g) * 255, Math.sqrt(c.b) * 255]; };
const partP = {}, merged = new Map();
/* 零件的資料，解開一次就留著 */
function part(k) {
  if (partP[k]) return partP[k]; const m = JC.parts[k], q = { nv: m.nv, p: positions(m, RC), n: view(Int8Array, m.n, RC), id: view(Uint8Array, m.id, RC), ix: view(Uint16Array, m.i, RC), ao: JC.ao[k] ? view(Uint8Array, JC.ao[k], RC) : null };
  return (partP[k] = k === "arm" ? rings(q, 0.02) : q);
}
/* 袖子中間原本只有幾圈頂點，彎起來會有稜角：沿著手臂的方向切細一點 */
function rings(q, max) {
  const P = Array.from(q.p.subarray(0, q.nv * 3)), N = Array.from(q.n.subarray(0, q.nv * 3)), D = Array.from(q.id.subarray(0, q.nv)), O = q.ao && Array.from(q.ao.subarray(0, q.nv)), mid = new Map(), out = [], todo = []; for (let i = 0; i < q.ix.length; i += 3) todo.push([q.ix[i], q.ix[i + 1], q.ix[i + 2]]);
  const half = (a, b) => { const k = a < b ? a + "," + b : b + "," + a; let m = mid.get(k); if (m == null) { m = D.length; mid.set(k, m); const n = [0, 1, 2].map((j) => N[a * 3 + j] + N[b * 3 + j]), l = 127 / (Math.hypot(...n) || 1); for (let j = 0; j < 3; j++) { P.push((P[a * 3 + j] + P[b * 3 + j]) / 2); N.push(Math.round(n[j] * l)); } D.push(D[a]); if (O) O.push((O[a] + O[b]) >> 1); } return m; };
  while (todo.length) { const t = todo.pop(), h = [0, 1, 2].map((j) => Math.abs(P[t[j] * 3 + 1] - P[t[(j + 1) % 3] * 3 + 1])), j = h.indexOf(Math.max(...h)); if (h[j] <= max) { out.push(...t); continue; } const a = t[j], b = t[(j + 1) % 3], c = t[(j + 2) % 3], m = half(a, b); todo.push([a, m, c], [m, b, c]); }
  return { nv: D.length, p: Float32Array.from(P), n: Int8Array.from(N), id: Uint8Array.from(D), ix: Uint16Array.from(out), ao: O && Uint8Array.from(O) };
}
/* 把同一塊會一起動的零件併成一個網格；同樣的打扮重複用 */
function merge(list) {
  const key = JSON.stringify(list); if (merged.has(key)) return merged.get(key);
  let nv = 0, ni = 0; list.forEach((l) => { const m = part(l.k); nv += m.nv; ni += m.ix.length; });
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 3), K = new Uint8Array(nv * 4), M = new Uint8Array(nv * 4), O = new Uint8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, q = 0, mouth = null;
  list.forEach((l) => {
    const m = part(l.k), { p, n, id, ix } = m, ao = l.ao && JC.ao[l.ao] ? view(Uint8Array, JC.ao[l.ao], RC) : m.ao, o = l.at || [0, 0, 0], sc = l.s || 1, col = {}, pm = {}, cr = Math.cos(l.rx || 0), sr = Math.sin(l.rx || 0);
    for (let i = 0; i < m.nv; i++) {
      const k = id[i], c = col[k] || (col[k] = lin(l.c[k] || "#ffffff")), r = pm[k] || (pm[k] = ((l.pm && l.pm[k]) || PM[k]).map((x) => x * 255));
      for (let j = 0; j < 3; j++) { const y = p[i * 3 + 1], z = p[i * 3 + 2], ny = n[i * 3 + 1], nz = n[i * 3 + 2]; P[(v + i) * 3 + j] = (j === 0 ? p[i * 3] : j === 1 ? y * cr - z * sr : y * sr + z * cr) * sc + o[j]; N[(v + i) * 3 + j] = j === 0 ? n[i * 3] : j === 1 ? ny * cr - nz * sr : ny * sr + nz * cr; K[(v + i) * 4 + j] = c[j]; }
      K[(v + i) * 4 + 3] = (l.pat && k === 2 ? l.pat : 0) * 20 + (l.cloth ? 130 : 0); for (let j = 0; j < 4; j++) M[(v + i) * 4 + j] = r[j]; O[(v + i) * 4] = ao ? ao[i] : 255; if (l.arm) O[(v + i) * 4 + l.arm] = 255;
    }
    for (let i = 0; i < ix.length; i++) I[q + i] = ix[i] + v; if (l.k.startsWith("head_")) { let a = -1, b = -1; for (let i = 0; i < ix.length; i += 3) if (id[ix[i]] === 5) { if (a < 0) a = i; b = i + 3; } mouth = [q + a, q + b]; } v += m.nv; q += ix.length;   // 記下嘴巴在哪，換表情時可以拿掉
  });
  const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k, n !== "position")); A("position", P, 3); A("normal", pad4(N, 3), 4); A("cc", K, 4); A("mm", M, 4); A("ao", O, 4); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); if (list[0].arm) g.boundingSphere.radius = 0.6; g.userData.mouth = mouth; merged.set(key, g); if (merged.size > 320) merged.delete(merged.keys().next().value); return g;   // 只留最近的打扮；不能 dispose，可能還有人穿著
}
/* 會彎的手臂：頂點沿著一條弧線排，從肩膀經過手肘到手腕，手掌保持原樣。arm.xyz 是手肘往哪邊凸，arm.w 是手伸多長；沒有彎就跟直的一樣 */
const ARM = `uniform vec4 armL; uniform vec4 armR; attribute vec4 ao;
void bendArm(inout vec3 p, inout vec3 n) {
  if (ao.y + ao.z < .5) return; vec4 b = ao.y > .5 ? armL : armR;
  vec3 H = vec3(0., -.262 * b.w, 0.), Q = vec3(0., .031 - .131 * b.w, 0.) + b.xyz, W = H - .062 * normalize(H - Q), T; float t = clamp(p.y / -.2, 0., 1.);
  vec3 m = 2. * t * (1. - t) * Q + t * t * W; T = normalize((1. - t) * Q + t * (W - Q)); m -= T * (p.y + .2 * t);
  vec3 v = vec3(-T.z, 0., T.x), q = vec3(p.x, 0., p.z); float c = -T.y, k = 1. / (1. + max(c, -.9));
  p = m + q * c + cross(v, q) + v * dot(v, q) * k; n = n * c + cross(v, n) + v * dot(v, n) * k;
}
`;
function armShadow(u) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { armL: u.armL, armR: u.armR }); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + ARM).replace("#include <begin_vertex>", "#include <begin_vertex>\n{ vec3 n = vec3(0., 1., 0.); bendArm(transformed, n); }"); }; return m; }
/* 表情用的眼睛：在臉的表面上用橢圓拼出來，u 往右、v 往上、w 往外。平常是 round（圓圓實心），其他看狀況換 */
function eyeShape(kind, sd, k) {
  const key = "eye:" + kind + sd + k; if (partP[key]) return key;
  const P = [], N = [], D = [], I = [], nx = 0.27 * sd, nz = 0.963, X = (u, v, w) => [u * nz + w * nx, v, -u * nx + w * nz], R = 16, S = 30;
  // 中心、三個半徑、每一點的顏色編號、要不要把形狀推一下
  const dome = (cu, cv, cw, ru, rv, rw, id, push) => {
    const b = D.length; ru *= k; rv *= k;
    for (let i = 0; i <= R; i++) for (let j = 0; j < S; j++) { const a = i / R * 1.75, t = j / S * Math.PI * 2, p = [Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t)], [x, y] = push ? push(...p) : p, z = Math.cos(a), n = X(x / ru, y / rv, z / rw), l = 127 / Math.hypot(...n); P.push(...X(cu * k + x * ru, cv * k + y * rv, cw + z * rw)); N.push(...n.map((q) => Math.round(q * l))); D.push(typeof id === "function" ? id(x, y) : id); }
    for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = b + i * S + j, c = b + i * S + (j + 1) % S; I.push(a, a + S, c, c, a + S, c + S); }
  };
  EYES[kind](dome); partP[key] = { nv: D.length, p: Float32Array.from(P), n: Int8Array.from(N), id: Uint8Array.from(D), ix: Uint16Array.from(I), ao: null }; return key;
}
const ring = (x, y) => { const d = Math.hypot(x, y - 0.06), e = Math.hypot(x, y); return e > 0.88 || d < 0.44 ? 0 : Math.max(1, Math.min(9, Math.round((0.75 - y) * 5.6))); };   // 中間瞳孔、外圈深色，下面比較亮
const soft = (x, y) => { const e = Math.hypot(x, y), q = Math.hypot(x, y - 0.34); return e > 0.93 || q < 0.86 ? 0 : Math.min(9, Math.round((q - 0.86) * 28)); };   // 只有底部一彎柔和的反光
const cheek = (x, y) => [x, Math.max(y, -0.34 - 0.42 * x * x)];   // 臉頰往上推，眼睛下緣變平
// round 圓圓實心（平常）、big 圓亮大眼、brown 棕色眼珠、smile 笑眼；shine 是最早那一對，有一點白色亮點
const EYES = {
  big: (dome) => { dome(0, 0, 0, 0.042, 0.041, 0.013, 0); dome(-0.0125, 0.0135, 0.0095, 0.0135, 0.0125, 0.005, 10); dome(0.0145, -0.0155, 0.0088, 0.0066, 0.0058, 0.004, 10); },
  brown: (dome) => { dome(0, 0, 0, 0.042, 0.041, 0.013, ring); dome(-0.0125, 0.0140, 0.0098, 0.0100, 0.0092, 0.005, 10); },
  smile: (dome) => { dome(0, 0, 0, 0.043, 0.043, 0.013, 0, cheek); dome(-0.0130, 0.0165, 0.0095, 0.0100, 0.0090, 0.005, 10); },
  round: (dome) => dome(0, 0, 0, 0.042, 0.042, 0.013, soft)
};
const eyeInk = {}, eyePm = {}; { const a = C("#1a1412"), b = C("#a8582a"); for (let i = 0; i < 10; i++) { eyeInk[i] = "#" + a.clone().lerp(b, Math.pow(i / 9, 1.4)).getHexString(); eyePm[i] = PM[4]; } eyeInk[10] = "#ffffff"; eyePm[10] = [0.4, 0, 0, 0]; }   // 顏色編號 0 到 9 由黑到棕，10 是白色亮點
const NOFIRE = { value: new THREE.Vector3(0, -50, 0) };   // 我的家和頭像沒有讀書房的壁爐
function charMat(u, E) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { fireP: E ? NOFIRE : U.fireP, flick: U.flick, tf: U.tf }, E || ENV);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float sit; attribute vec4 cc; attribute vec4 mm; varying float vAO; varying float vPt; varying vec3 vP; varying vec3 vC; varying vec4 vM; varying vec3 vW; varying vec3 vNW;\n" + ARM)
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvec3 armP = position; bendArm(armP, objectNormal);")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = armP; vC = cc.rgb * cc.rgb; vPt = cc.a * 12.75; if (vPt > 6.25) { vPt -= 6.5; float q = max(0., .035 - position.y); transformed.y += q * .86 * sit; transformed.x *= 1. + .5 * q * sit; transformed.z += (transformed.z > 0. ? .55 : -.05) * q * sit; } vM = mm; vAO = ao.x; vP = position; vW = (modelMatrix * vec4(transformed, 1.)).xyz; vNW = normalize(mat3(modelMatrix) * objectNormal);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying float vAO; varying float vPt; varying vec3 vP; varying vec3 vC; varying vec4 vM; varying vec3 vW; varying vec3 vNW; uniform vec3 lampP; uniform vec3 fireP; uniform vec3 tf; uniform float flick; uniform vec3 lit; uniform vec3 pa; uniform vec3 pb; uniform samplerCube cube; uniform vec3 shE[9]; uniform vec3 rimD; uniform vec3 rimC; uniform float envF;
${SHE}float h1(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z)-.5; }
vec3 glow(vec3 L, vec3 c){ vec3 d=L-vW; float r=dot(d,d); return c*max(0.,(dot(normalize(vNW),d/sqrt(r))+.25)/1.25)/(r+.05); }
float bd(float x, float w){ float f=fwidth(x)*.75+1e-5; return smoothstep(w+f,w-f,abs(x)); }
float bdp(float x, float per, float w){ return bd(mod(x+per*.5,per)-per*.5,w); }`)
      .replace("#include <color_fragment>", `vec3 k3 = vC;
if (vPt > .5) { float f = step(0., vP.z), x = vP.x, y = vP.y;
  if (vPt < 1.5) k3 = mix(k3, pa, bdp(y, .085, .017));
  else if (vPt < 2.5) { k3 = mix(k3, pa, .75 * bdp(y, .11, .020)); k3 = mix(k3, pa, .75 * bdp(atan(x, vP.z) * .17, .11, .018)); k3 = mix(k3, pb, .8 * bdp(y + .04, .11, .004)); }
  else if (vPt < 3.5) k3 = mix(k3, pa, f * bd(x, .032 + .10 * max(0., y - .26)));
  else if (vPt < 4.5) { float b = max(smoothstep(.075, .068, y), f * bd(x, .098) * smoothstep(.245, .238, y)); b = max(b, bd(abs(x) - .078, .018) * step(.1, y)); k3 = mix(k3, pa, b); k3 = mix(k3, pb, f * smoothstep(.017, .013, length(vec2(abs(x) - .078, y - .222)))); }
  else if (vPt < 5.5) k3 = mix(k3, pa, f * bd(x, .007));
  else { float w = .10 * smoothstep(.10, .40, y); k3 = mix(k3, pa, f * bd(x, w)); k3 = mix(k3, pb, f * bd(x, .017 + .010 * smoothstep(.36, .20, y)) * step(.15, y)); } }
diffuseColor.rgb = k3;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vM.x;")
      .replace("#include <normal_fragment_maps>", "if (vM.w > .5) { vec3 q = floor(vP * 420.); normal = normalize(normal + .32 * vec3(h1(q), h1(q + 17.), h1(q + 31.))); }")
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>")
      .replace("#include <lights_fragment_maps>", `{ vec3 wn = inverseTransformDirection(normal, viewMatrix), rv = inverseTransformDirection(normalize(mix(reflect(-geometryViewDir, normal), normal, roughnessFactor * roughnessFactor)), viewMatrix);
  { vec3 q = max(vec3(0.), shIrr(wn, shE)); iblIrradiance += mix(vec3(dot(q, vec3(.3, .59, .11))), q, .55) * envF; } radiance += textureLod(cube, rv, 6. * roughnessFactor * (1.7 - .7 * roughnessFactor) - .6).rgb * ${ENVK.toFixed(1)} * envF;
  if (vM.y > .05) { float f = .04 + .96 * pow(1. - saturate(dot(normal, geometryViewDir)), 5.); reflectedLight.indirectSpecular += vM.y * f * textureLod(cube, rv, 1.8).rgb * ${ENVK.toFixed(1)}; }
  reflectedLight.indirectDiffuse += iblIrradiance * RECIPROCAL_PI * vec3(1., .69, .53) * .14 * pow(1. - saturate(dot(normal, geometryViewDir)), 2.) * (.4 + .6 * smoothstep(.02, .16, dot(vC, vec3(.3, .6, .1))));
  { float e = 1. - saturate(dot(normal, geometryViewDir)); reflectedLight.directDiffuse += rimC * saturate(dot(wn, rimD)) * (RECIPROCAL_PI * diffuseColor.rgb + .22 * e * e); } }`)   // 背光側補一道淡紫色的光，輪廓才立體
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * mix(.45, 1., vAO) * (glow(lampP, vec3(1., .66, .36) * .10) + glow(fireP, tf * vec3(1., .84, .65) * .42 * flick)) + vM.z * vec3(.05, .011, .003) * lit;")
      .replace("#include <aomap_fragment>", `float aoK = mix(0.35, 1.0, vAO); vec3 aoC = mix(vec3(aoK), pow(vec3(aoK), vec3(0.55, 0.95, 1.15)), vM.z);
        reflectedLight.indirectDiffuse *= aoC * lit; reflectedLight.indirectSpecular *= .55 * aoK * lit; reflectedLight.directDiffuse *= mix(vec3(1.0), aoC, 0.85) * lit; reflectedLight.directSpecular *= lit;`);
  };
  return m;
}
/* 依照造型資料挑零件。回傳的骨架跟正式版一樣，所以走路、坐下、動作都沿用 */
function makeChar(look, E) {
  look = look || {}; const girl = look.g === "girl", skin = SKIN[look.skin] || SKIN[0], hc = HAIR[look.hair] || HAIR[0], base = { 0: skin, 1: hc, 4: "#1a1412", 5: "#4e2417", 6: girl ? "#f7a497" : "#f3b39c", 7: "#f7cd48", 8: "#cf2a22", 11: "#fff3e0" };
  if ((look.skin || 0) === 5 || look.skin > 5) base[6] = "#c9674a"; if (hc === "#f4f0e8") base[1] = hc;
  const c = (o) => Object.assign({}, base, o), T = TOP[look.top] || TOP["tee-blue"], dress = girl && !LEG[look.legs], g = girl ? "g" : "b", hat = HATS[look.hat] ? look.hat : "", covers = ["cap", "beanie", "straw", "beret", "bucket"].includes(hat);
  let st = look.style || ""; const alias = st || (girl ? "girl" : "boy"); let hs = alias; if (covers && ["curly", "spiky", "buns", "boy"].includes(hs)) hs = girl ? "bob" : "short";
  if (!JC.parts["hair_" + hs]) hs = girl ? "girl" : "boy";
  const u = uniforms(T[4], T[5]), M = charMat(u, E);
  const mesh = (list, parent) => { const o = new THREE.Mesh(merge(list), M); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  const root = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(); hips.position.y = 0.36; root.add(hips); hips.add(torso); head.position.y = 0.72; torso.add(head);
  // 腿、裙子
  const lc = LEG[look.legs] || "#566a92", shoe = girl ? "#d2453a" : { jeans: "#f3ead8", suitp: "#3a2a24", blackp: "#f3ead8" }[look.legs] || "#8a5636", kind = dress || look.legs === "skirt" ? "leg_bare" : look.legs === "shorts" ? "leg_short" : "leg_long", SH = SHOES[look.feet], lcol = c({ 9: SH ? SH[0] : shoe, 10: lc });
  const legs = [-0.085, 0.085].map((x) => { const p = new THREE.Group(); p.position.set(x, 0, 0); hips.add(p); mesh([{ k: kind, c: lcol, pm: SH && SH[1] ? { 9: SH[1] } : undefined }], p); return p; });
  if (look.legs === "skirt") mesh([{ k: "skirt", c: lcol, cloth: 1 }], hips); else if (!dress) mesh([{ k: "hip", c: lcol }], hips);
  // 身體、領子、脖子和背上的配件
  const pat = T[3] || 0, tl = [{ cloth: dress ? 1 : 0, k: dress ? "torso_dress" : "torso_shirt", c: c({ 2: T[0] }), pat, pm: look.top === "sweater" || look.top === "cardigan" ? { 2: KNIT } : undefined }];
  const coll = dress && ["tee-blue", "tee-pink", undefined].includes(look.top) ? "doll" : T[1]; tl.push({ k: "collar_" + (dress && coll === "doll2" ? "doll" : coll), c: c({ 3: T[2], 11: "#fff3e0" }), pm: { 3: coll === "doll" || coll === "roll" ? KNIT : CLOTH } });
  if (has(look.neck, "scarf")) tl.push({ k: "neck_scarf", c: c({ 12: "#d8453a" }), pm: { 12: KNIT } }); if (has(look.neck, "bowtie")) tl.push({ k: "neck_bowtie", c: c({ 12: "#c9382c" }) }); if (has(look.neck, "pearls")) tl.push({ k: "neck_pearls", c: c({ 11: "#fffaf2" }), pm: { 11: [0.2, 0.7, 0, 0] } }); if (has(look.neck, "tie")) tl.push({ k: "neck_tie", c: c({ 12: "#3f66a6" }) });
  if (has(look.back, "backpack")) tl.push({ k: "back_backpack", c: c({ 12: "#ecae3e", 13: "#b98228" }) }); if (has(look.back, "wings")) tl.push({ k: "back_wings", c: c({ 11: "#fffaf4" }), pm: { 11: [0.7, 0, 0, 0] } }); if (has(look.back, "cape")) tl.push({ k: "back_cape", c: c({ 12: "#c2352c" }), pm: { 12: CLOTH } });
  mesh(tl, torso);
  const dm = armShadow(u), arms = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(0.2 * s, 0.36, 0); p.rotation.z = 0.12 * s; torso.add(p); const o = mesh([{ arm: s < 0 ? 1 : 2, k: "arm", c: c({ 2: T[0] }), pat: pat === 1 || pat === 2 ? pat : 0, pm: tl[0].pm }], p); o.customDepthMaterial = dm; p.bend = s < 0 ? u.armL.value : u.armR.value; return p; });
  // 頭、髮型、帽子、臉和耳朵的配件
  const hl = [{ k: "head_" + g, c: c({}), ao: "head_" + g + ">hair_" + hs }, { k: "hair_" + hs, c: c({}), ao: "hair_" + hs + ">hair_" + hs }];
  if (alias === "girl" && !hat) hl.push({ k: "x_pin", c: c({ 12: "#f08ea2" }) }); if (alias === "pony") hl.push({ k: "x_tie1", c: c({ 12: "#f08ea2" }) }); if (alias === "twins") hl.push({ k: "x_ties", c: c({ 12: "#e0483c" }) }); if (alias === "buns" && !covers) hl.push({ k: "x_ribbons", c: c({ 12: "#e0483c" }) });
  if (hat) hl.push({ k: "hat_" + hat, c: c(HATS[hat]), rx: { cap: -0.24, straw: -0.2, bucket: -0.17, beanie: -0.08 }[hat] || 0, at: { cap: [0, 0.012, -0.02], straw: [0, 0.01, -0.03], bucket: [0, 0.01, -0.03] }[hat], pm: { beanie: { 12: KNIT, 11: KNIT }, beret: { 12: CLOTH }, straw: { 12: CLOTH }, bucket: { 12: CLOTH, 13: CLOTH } }[hat] });
  if (has(look.face, "glasses")) hl.push({ k: "face_glasses", c: c({ 12: "#4a3024" }) }); if (has(look.face, "shades")) hl.push({ k: "face_shades", c: c({}) }); if (has(look.face, "star")) hl.push({ k: "face_star", c: c({}) });
  if (has(look.ears, "phones")) hl.push({ k: "ears_phones", c: c({ 12: "#5a7690" }) }); if (has(look.ears, "muffs")) hl.push({ k: "ears_muffs", c: c({ 12: "#f4b8c2" }), pm: { 12: KNIT } });
  mesh(hl, head);
  const HS = 0.305, ec = JC.eye[g + "R"], eyes = [new THREE.Group()]; eyes[0].position.set(0, ec[1] * HS, 0); head.add(eyes[0]);
  const shine = () => mesh(["L", "R"].map((s) => ({ k: "eye_" + g + s, c: c({}), at: [JC.eye[g + s][0] * HS, 0, JC.eye[g + s][2] * HS] })).concat(["L", "R"].map((s) => ({ k: "eye_" + g + s, c: { 4: "#ffffff" }, pm: { 4: [0.4, 0, 0, 0] }, s: 0.27, at: [JC.eye[g + s][0] * HS - (girl ? 0.013 : 0.010), girl ? 0.019 : 0.015, JC.eye[g + s][2] * HS + (girl ? 0.0165 : 0.0135)] }))), eyes[0]);
  const eyePair = (n) => { const m = n === "shine" ? shine() : mesh(["L", "R"].map((s) => ({ k: eyeShape(n, s === "L" ? -1 : 1, girl ? 1.16 : 1), c: eyeInk, pm: eyePm, at: [JC.eye[g + s][0] * HS, 0, JC.eye[g + s][2] * HS] })), eyes[0]); m.castShadow = false; return m; }, em = eyePair("round");
  // 換表情：第一次用到才做，同一時間只畫一對。沒給名字就是平常的眼睛
  const pairs = { "": em }, face = (n) => { if (!pairs[n]) pairs[n] = eyePair(n); Object.keys(pairs).forEach((q) => { pairs[q].visible = q === n; }); };
  return { root, hips, torso, head, legs, arms, eyes, face, u, M };
}

/* 寵物的零件：第一次用到才解開，之後同一種寵物共用，不能 dispose。at 是零件的轉軸位置 */
const petGeos = {};
function pet(kind) {
  if (petGeos[kind] || !JP[kind]) return petGeos[kind]; const { pal, p } = JP[kind], col = pal.map(([h]) => lin(h)), out = {};
  Object.entries(p).forEach(([q, m]) => {
    const id = view(Uint8Array, m.id, RP), K = new Uint8Array(m.nv * 4), M = new Uint8Array(m.nv * 4), g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k, n !== "position"));
    for (let i = 0; i < m.nv; i++) for (let j = 0; j < 4; j++) { if (j < 3) K[i * 4 + j] = col[id[i]][j]; M[i * 4 + j] = pal[id[i]][1][j] * 255; }
    A("position", positions(m, RP), 3); A("normal", pad4(view(Int8Array, m.n, RP), 3), 4); A("cc", K, 4); A("mm", M, 4); A("ao", pad4(view(Uint8Array, m.ao, RP), 1), 4); g.setIndex(new THREE.BufferAttribute(view(Uint16Array, m.i, RP), 1)); g.computeBoundingSphere(); out[q] = { geo: g, at: m.at };
  });
  return (petGeos[kind] = out);
}
const uniforms = (a, b) => ({ armL: { value: new THREE.Vector4(0, 0, 0, 1) }, armR: { value: new THREE.Vector4(0, 0, 0, 1) }, sit: { value: 0 }, lit: { value: new THREE.Vector3(1, 1, 1) }, lampP: { value: new THREE.Vector3(0, -50, 0) }, pa: { value: C(a || "#fff") }, pb: { value: C(b || "#fff") } });
const skin = (E) => charMat(uniforms(), E);

/* 量每秒幾格；手機太吃力時降一點解析度。換解析度一定在畫圖之前做，同一格就重畫，畫面不會空白 */
const HQ = /[?&]hq/.test(location.search), DBG = /[?&]dbg/.test(location.search), PC = { n: 0, t: 0, last: 0, low: 0, wait: 3, from: 0, was: 0, done: HQ, fps: 0, lost: 0, log: null };
function pace(renderer, now) {
  if (DBG && !window.__K7) window.__K7 = { renderer, scene, THREE, PC };
  if (!PC.t || now - PC.last > 500) { PC.t = now; PC.n = 0; } PC.last = now; PC.n++;
  if (now - PC.t < 1500) return; const fps = PC.fps = (PC.n - 1) * 1000 / (now - PC.t); PC.t = now; PC.n = 1;
  if (PC.log) PC.log.push(fps); const el = document.getElementById("k7-fps"); if (el) el.textContent = Math.round(fps) + " FPS" + (PC.lost ? "（重啟 " + PC.lost + "）" : "");
  if (PC.wait > 0) { PC.wait--; return; } if (PC.done) return;
  const pr = renderer.getPixelRatio();
  if (PC.from) { if (fps < PC.from * 1.06) { PC.done = true; renderer.setPixelRatio(PC.was); PC.from = 0; return; } PC.from = 0; }   // 降了也沒變快：不是解析度的問題，換回清楚的
  PC.low = fps < 50 ? PC.low + 1 : 0;
  if (PC.low >= 2) { PC.low = 0; if (pr <= 1.3) { PC.done = true; return; } PC.from = fps; PC.was = pr; PC.wait = 1; renderer.setPixelRatio(Math.max(1.25, pr - 0.3)); }
}
/* 手機把 3D 畫面收回去又還回來時（記憶體不夠、切換 App），把合成好的貼圖和環境光重做一次 */
function guard(renderer) {
  renderer.domElement.addEventListener("webglcontextrestored", () => { PC.lost++; ATLAS.forEach((a) => { if (comp[a]) comp[a].dispose(); }); if (!last || !scene) return; envKey = ""; reload(); applyEnv(last, renderer); renderer.shadowMap.needsUpdate = true; });
}

/* 把一群不會各自動的小零件併成一個，少叫很多次繪圖。會動、會藏起來的零件（尾巴、眼睛、耳朵…）保持原樣 */
let fuseM = null;
function fuse(root, refs) {
  const piv = new Set([root]), add = (v) => { if (v && v.isObject3D) piv.add(v); else if (Array.isArray(v)) v.forEach(add); }, sets = new Map(); Object.values(refs || {}).forEach(add);
  root.traverse((o) => { if (!o.visible || Object.keys(o.userData).some((k) => k !== "noOL")) piv.add(o); }); root.updateMatrixWorld(true);
  root.traverse((o) => { const m = o.material; if (!o.isMesh || piv.has(o) || o.children.length || !m.isMeshStandardMaterial || m.map || m.transparent || m.side !== THREE.FrontSide) return; let p = o.parent; while (!piv.has(p)) p = p.parent; if (!sets.has(p)) sets.set(p, []); sets.get(p).push(o); });
  fuseM = fuseM || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  sets.forEach((list, p) => {
    if (list.length < 2) return; const inv = p.matrixWorld.clone().invert(), P = [], N = [], K = [], I = [], M = new THREE.Matrix4(), Q = new THREE.Matrix3(), v = new THREE.Vector3(); let cast = false, recv = false;
    list.forEach((o) => {
      const g = o.geometry, a = g.attributes.position, n = g.attributes.normal, b = P.length / 3, c = o.material.color; M.multiplyMatrices(inv, o.matrixWorld); Q.getNormalMatrix(M); const flip = M.determinant() < 0;
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(M); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(Q).normalize(); N.push(v.x, v.y, v.z); K.push(c.r, c.g, c.b); }
      const cnt = g.index ? g.index.count : a.count; for (let i = 0; i < cnt; i += 3) { const t = [0, 1, 2].map((k) => b + (g.index ? g.index.getX(i + k) : i + k)); I.push(t[0], t[flip ? 2 : 1], t[flip ? 1 : 2]); }
      cast = cast || o.castShadow; recv = recv || o.receiveShadow; o.parent.remove(o);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I);
    const o = new THREE.Mesh(g, fuseM); o.castShadow = cast; o.receiveShadow = recv; o.userData.noOL = 1; p.add(o);
  });
  return root;
}

/* 圓角的盒子：桌上的書、筆電這些即時的小東西用 */
const boxes = {};
function softBox(w, h, d, R) {
  const key = [w, h, d, R || 0].map((x) => x.toFixed(4)).join(); if (boxes[key]) return boxes[key];
  const m = Math.min(w, h, d), r = R ? Math.min(m * 0.48, R) : Math.min(m * 0.32, 0.03); if (m < 0.004) return (boxes[key] = new THREE.BoxGeometry(w, h, d));
  const n = R ? 4 : m > 0.03 ? 2 : 1, g = new THREE.BoxGeometry(1, 1, 1, 2 * n + 1, 2 * n + 1, 2 * n + 1), p = g.attributes.position, no = g.attributes.normal, H = [w / 2, h / 2, d / 2], v = new THREE.Vector3(), q = new THREE.Vector3();
  const f = (t, a) => { const k = Math.round((t + 0.5) * (2 * n + 1)); return k <= n ? [-(a - r), -(n - k) / n] : [a - r, (k - n - 1) / n]; };
  for (let i = 0; i < p.count; i++) {
    const a = [p.getX(i), p.getY(i), p.getZ(i)], e = a.map((t, k) => f(t, H[k])); const nx = [no.getX(i), no.getY(i), no.getZ(i)];
    q.set(...e.map((s, k) => (Math.abs(nx[k]) > 0.5 ? nx[k] : Math.tan(s[1] * Math.PI / 4)))); q.normalize(); v.set(e[0][0], e[1][0], e[2][0]).addScaledVector(q, r); p.setXYZ(i, v.x, v.y, v.z); no.setXYZ(i, q.x, q.y, q.z);
  }
  return (boxes[key] = g);
}
const V7 = { win: () => winO, signs, sit, pace, guard, fuse, PC, load, enter, room: () => room, solid: () => (J && J.solid) || [], buildRoom, recordMesh, lighting, applyEnv, dimNow: () => dim, background, tick, makeChar, pet, skin, newEnv, stage, softBox };
export default V7;
