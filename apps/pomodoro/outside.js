/* 房間外面的景色：房間像一個放在戶外的模型，外面是草地、街道、海或星星，縮小時看得到。
   每種景一個檔 outside/<景>.bin，進房間時一起下載。光影是先算好的，跟房間裡同一種做法，分成三份：
   天光、太陽、晚上的燈，依真的時間加在一起。 */
import * as THREE from "./vendor/three.module.min.js";
import GLOW from "./glow.js?v=20270101a";

const OUT = { home: "garden", school: "garden", cafe: "street", library: "street", study: "street", konbini: "street", rooftop: "city", washitsu: "zen", cabin: "forest", lodge: "snow", beach: "beach", space: "space" };
const kindOf = (theme) => OUT[theme] || "garden";
const PACK = "20261228b";                          // 重新打包 outside/ 裡的檔案才改
const CX = 1.4, CZ = 1.5, HALF = 24, WA = 0.42;    // 房間中心；地面貼圖蓋住前後左右幾公尺；中間放大的程度（跟打包時用的一樣）
const SKY_MAX = 1.6, LAMP_MAX = 3;                 // 光存成 0 到 255 之前除的數
/* 還沒下載好的時候先鋪這個顏色 */
const PLAIN = { garden: "#86ad57", street: "#aaa9a6", city: "#5f6472", zen: "#e0d8bf", forest: "#7da253", snow: "#eef3f8", beach: "#f0dcae", space: "#04060e" };
const PI = Math.PI;
function rnd(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; }

/* ---------- 下載 ---------- */
let D = null, next = null, wantKind = "";   // D 是現在畫面上的景（目錄、檔案內容、解好的貼圖），next 是下載好、等著換上的
async function picture(buf, o, n, srgb) {
  const i = new Image(), u = URL.createObjectURL(new Blob([new Uint8Array(buf, o, n)], { type: "image/jpeg" }));
  try { await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error("外景圖片讀不出來")); i.src = u; }); if (i.decode) await i.decode().catch(() => {}); } finally { URL.revokeObjectURL(u); }
  const t = new THREE.Texture(i); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const toss = (d) => { if (d) [d.col, d.lit].forEach((t) => t && t.dispose()); };
/* 先下載好給 build 用。失敗時回傳 false，不擋住房間：先鋪單色地面，之後再試 */
async function load(theme) {
  const kind = kindOf(theme); wantKind = kind; if ((D && D.kind === kind) || (next && next.kind === kind)) return true;
  try {
    const r = await fetch("outside/" + kind + ".bin?v=" + PACK); if (!r.ok && r.status) throw new Error("outside " + r.status);
    const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
    const [col, lit] = await Promise.all([J.col && picture(buf, o + J.col[0], J.col[1], true), J.lit && picture(buf, o + J.lit[0], J.lit[1], false)]);
    const got = { kind, J, buf, o, col, lit }; if (wantKind !== kind) { toss(got); return false; }
    toss(next); next = got; return true;
  } catch (e) { console.warn(e); return false; }
}

/* ---------- 材質 ---------- */
const LIGHT = `
uniform float dark; uniform float lampK; uniform vec3 sunC; uniform vec3 skyC; uniform vec3 warm; uniform vec3 bg; uniform float fogK; uniform float fogA; uniform float dim; uniform float t;
/* 房間裡透出來的光：靠近牆邊最亮 */
vec3 spill(vec3 p) { vec2 b = max(abs(p.xz - vec2(${CX}, ${CZ})) - vec2(6.3, 5.4), 0.); return warm * .34 * dark * exp(-dot(b, b) * .16) * smoothstep(3., 0., p.y); }
vec3 haze(vec3 o, vec3 p) { return mix(o, bg, fogK * smoothstep(fogA, 40., length(p.xz - vec2(${CX}, ${CZ})))); }
`;
const NOISE = `
float h21(vec2 p) { p = fract(p * vec2(.1031, .1130) + .317); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
vec3 water(vec2 p, float d) {
  float w = n2(p * 1.3 + vec2(t * .25, t * .1)) + n2(p * 1.9 - vec2(t * .16, -t * .22)); vec3 c = mix(vec3(.26, .70, .68), vec3(.05, .34, .54), smoothstep(0., 9., d)); c *= .84 + .22 * w;
  return c + vec3(.26) * smoothstep(1.36, 1.62, w);
}
`;
const VERT = `
attribute vec4 col; attribute vec4 lit; attribute vec4 opt; attribute vec2 wuv; uniform float t; varying vec3 vN; varying vec3 vP; varying vec3 vC; varying vec4 vL; varying vec4 vO; varying vec2 vW;
void main() {
  vec3 p = position; float w = opt.y / 60.; p.x += sin(t * 1.1 + p.x * .5 + p.z * .3) * .035 * w; p.z += cos(t * .9 + p.x * .4) * .025 * w;
  if (opt.x > 4.5 && opt.x < 5.5) { float h = max(0., p.y + .1); p.x += sin(t * 9. + p.y * 7.) * .09 * h; p.z += cos(t * 7. + p.y * 5.) * .06 * h; p.y += sin(t * 11.) * .10 * h; }
  vN = normal; vP = p; vC = pow(col.rgb, vec3(2.2)); vL = vec4(lit.rgb * lit.rgb * ${SKY_MAX.toFixed(1)}, lit.a * lit.a * ${SKY_MAX.toFixed(1)}); vO = vec4(opt.x, opt.z / 100., opt.w / 255., col.a * col.a * ${LAMP_MAX.toFixed(1)}); vW = wuv / 100.; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FRAG = `
uniform vec3 sunD; ${LIGHT}
varying vec3 vN; varying vec3 vP; varying vec3 vC; varying vec4 vL; varying vec4 vO; varying vec2 vW;
#if defined(TOWER) || defined(WATER)
${NOISE}
#endif
void main() {
  vec3 n = normalize(vN), e = normalize(cameraPosition - vP), c = vC; float k = vO.x, glow = 0., shine = 1.;
  #ifdef TOWER   // 大樓：一格一格的窗戶，有窗台和窗框，晚上有些亮著
  if (k > 1.5 && k < 2.5 && vW.y > -5.) {
    vec2 g = vec2(vW.x / .95, vW.y / 1.15), i = floor(g), f = fract(g) - .5, aa = fwidth(g) + 1e-4; float r = h21(i + floor(vO.z * 255. + .5) * .37), on = step(.55, r);
    float a = smoothstep(.27 + aa.x, .27 - aa.x, abs(f.x)) * smoothstep(.30 + aa.y, .30 - aa.y, abs(f.y)), o = smoothstep(.33 + aa.x, .33 - aa.x, abs(f.x)) * smoothstep(.36 + aa.y, .36 - aa.y, abs(f.y)); float bar = max(smoothstep(.022 + aa.x, .022 - aa.x, abs(f.x)), smoothstep(.02 + aa.y, .02 - aa.y, abs(f.y - .05)));
    vec3 pane = mix(vec3(.22, .40, .55), vec3(.55, .76, .86), smoothstep(-.3, .3, f.y + f.x * .35)) * (.75 + .4 * r); pane *= 1. - .45 * smoothstep(.16, .30, f.y);   // 上緣有窗框的影子
    c = mix(c, c * 1.16 + .03, o * (1. - a)); c *= 1. - .22 * smoothstep(.05, .0, abs(f.y + .405)) * smoothstep(.36, .32, abs(f.x)); a *= 1. - bar * .85; c = mix(c, pane * (1. - .4 * dark), a); glow = a * on * dark; c = mix(c, vec3(1., .72, .36) * (.8 + .4 * r), glow);
  } else
  #endif
  if (k > 2.5) {
    #ifdef WATER
    if (k < 3.5) { c = water((vP.xz - vec2(${CX}, ${CZ})) * 1.6, .6) * mix(vec3(1.), vC * 1.6, .5); shine = 0.; } else
    #endif
    if (k > 5.5) { glow = dark * vO.y; c = mix(c * (.8 + .5 * smoothstep(-.4, 1., n.y * .5 + e.y)), vec3(1., .72, .36), glow); shine = 3.; }   // 玻璃窗
    else { glow = k > 4.5 ? 1. : max(vO.y * dark, .3); shine = 0.; }
  }
  vec3 L = skyC * vL.rgb + sunC * vL.a + warm * vO.w * lampK * dark + spill(vP) * max(.25, .5 + .5 * n.y), o = c * L;
  // 軟膠的光澤：迎光面一點柔柔的反光，邊緣微微發亮
  float f = 1. - max(0., dot(n, e)), h = max(0., dot(n, normalize(e + sunD))); o += shine * (sunC * vL.a * pow(h, 22.) * .085 + (c * .55 + .03) * skyC * vL.g * f * f * f * .55);
  o = mix(o * dim, c * (k > 4.5 && k < 5.5 ? 1.5 : 1.2), glow);
  gl_FragColor = vec4(haze(o, vP), 1.);
  #include <colorspace_fragment>
}`;
/* 地面：顏色一張、光一張。貼圖中間放大、外圍壓縮，靠近房間的地方才夠清楚 */
const GVERT = `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const GFRAG = `
uniform sampler2D map; uniform sampler2D litM; uniform vec3 plain; uniform float has; uniform float sea; ${LIGHT}
varying vec3 vP;
#ifdef WATER
${NOISE}
float edge(vec2 p) { vec2 q = abs(p) - (sea - 5.); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 5. + .5 * sin(p.x * .7) * sin(p.y * .6); }
#endif
void main() {
  vec2 q = vP.xz - vec2(${CX}, ${CZ}), m = q / ${HALF.toFixed(1)}, uv = m / (${WA} + ${(1 - WA).toFixed(2)} * abs(m)) * .5 + .5;
  vec3 c = mix(plain, texture2D(map, uv).rgb, has), l = has > .5 ? texture2D(litM, uv).rgb : vec3(.79, .6, 0.); l *= l; vec3 L = skyC * l.r * ${SKY_MAX.toFixed(1)} + sunC * l.g * ${SKY_MAX.toFixed(1)} + warm * l.b * ${LAMP_MAX.toFixed(1)} * lampK * dark + spill(vP);
  #ifdef WATER   // 海：岸邊濕沙、浪花、由淺到深
  float d = edge(q) - .28 * sin(t * .8), k = smoothstep(-.05, .1, d); c *= 1. - .26 * smoothstep(-1.5, -.1, d);
  if (k > 0.) { vec3 s = water(q, d); float fm = smoothstep(.62, .34, d + .3 * n2(q * 2.2)) + .75 * smoothstep(.13, .05, abs(d - 1.5 - .5 * sin(t * .5) + .5 * n2(q * 1.4 + 7.))); c = mix(c, mix(s, vec3(.95, .98, .97), clamp(fm, 0., 1.)), k); }
  #endif
  gl_FragColor = vec4(haze(c * L * dim, vP), 1.);
  #include <colorspace_fragment>
}`;
const lin = (h) => new THREE.Color(h);
let U = null, cur = null;

const view = (T, a) => new T(D.buf, D.o + a[0], a[1]);
function sector(m) {
  const g = new THREE.BufferGeometry(), A = (n, a, k, nn) => g.setAttribute(n, new THREE.BufferAttribute(a, k, nn));
  const q = view(Uint16Array, m.p), p = new Float32Array(q.length); for (let i = 0; i < q.length; i++) p[i] = m.lo[i % 3] + q[i] / 65535 * m.sz[i % 3];
  A("position", p, 3); A("normal", view(Int8Array, m.nn), 4, true); A("col", view(Uint8Array, m.c), 4, true); A("lit", view(Uint8Array, m.l), 4, true); A("opt", view(Uint8Array, m.o), 4); if (m.u) A("wuv", view(Int16Array, m.u), 2);
  g.setIndex(new THREE.BufferAttribute(view(Uint16Array, m.i), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(m.lo[0] + m.sz[0] / 2, m.lo[1] + m.sz[1] / 2, m.lo[2] + m.sz[2] / 2), Math.hypot(...m.sz) / 2 + 0.3); return g;
}
/* 蓋一間房外面的景。外景的東西都多開第 1 層，窗戶往外看時只畫這一層。load 還沒好或失敗時先鋪單色地面 */
function build(scene, theme) {
  clear(); const kind = kindOf(theme); if (next && next.kind === kind) { toss(D); D = next; next = null; }   // 舊的景用到這一刻才丟
  const ok = !!D && D.kind === kind, J = ok ? D.J : { mesh: [], halos: [], sun: [-0.4, 1, 0.6] }, space = kind === "space", list = [];
  U = { t: { value: 0 }, dark: { value: 0 }, sunD: { value: new THREE.Vector3(...J.sun).normalize() }, sunC: { value: lin("#fff") }, skyC: { value: lin("#fff") }, bg: { value: lin("#fff") }, dim: { value: 1 }, warm: { value: lin(space ? "#7ae4ff" : "#ffb45e") }, fogK: { value: space ? 0 : 1 }, fogA: { value: 17 }, lampK: { value: { forest: 1.2, city: 1.2 }[kind] || 2.2 },
    map: { value: ok ? D.col : null }, litM: { value: ok ? D.lit : null }, has: { value: ok && D.col ? 1 : 0 }, plain: { value: lin(PLAIN[kind]) }, sea: { value: J.sea || 0 } };
  const put = (g, mat, sphere) => { const o = new THREE.Mesh(g, mat); o.raycast = () => {}; o.layers.enable(1); if (!sphere) o.frustumCulled = false; scene.add(o); list.push(o); return o; };
  if (J.mesh.length) {
    const def = {}; if (["city", "street"].includes(kind)) def.TOWER = 1; if (kind === "zen") def.WATER = 1;
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, defines: def }); J.mesh.forEach((m) => put(sector(m), mat, true));
  }
  if (!space) { const g = new THREE.CircleGeometry(70, 40).rotateX(-PI / 2).translate(CX, J.ground == null ? -0.21 : J.ground, CZ); put(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: GVERT, fragmentShader: GFRAG, defines: kind === "beach" ? { WATER: 1 } : {} })).renderOrder = 1; }
  if (J.halos.length) GLOW.halos(scene, J.halos.map(([x, y, z, ...o]) => [new THREE.Vector3(x, y, z), ...o]));
  cur = { scene, list, kind, ok };
  if (kind === "snow" || space) {
    const snow = !space, n = snow ? 420 : 1100, pos = new Float32Array(n * 3), R = rnd(snow ? 4 : 7);
    for (let i = 0; i < n; i++) if (snow) { let x, z; do { x = CX + (R() - 0.5) * 40; z = CZ + (R() - 0.5) * 40; } while (Math.abs(x - CX) < 6.8 && Math.abs(z - CZ) < 6); pos.set([x, R() * 12, z], i * 3); } else { const a = R() * PI * 2, b = (R() * 0.6 - 0.62) * PI * 0.5, r = 45 + R() * 10; pos.set([CX + Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, CZ + Math.sin(a) * Math.cos(b) * r], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: snow ? "#ffffff" : "#dfe8ff", size: snow ? 0.13 : 0.5, map: dot(), transparent: true, opacity: 0.95, depthWrite: false })); p.raycast = () => {}; p.frustumCulled = false; p.layers.enable(1); scene.add(p); list.push(p); cur.flakes = snow ? pos : null; cur.geo = geo;
  }
  return ok;
}
let dotT = null;
function dot() { if (dotT) return dotT; const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d"), r = g.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.55, "rgba(255,255,255,.85)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return (dotT = new THREE.CanvasTexture(c)); }
function clear() { if (!cur) return; cur.list.forEach((o) => { cur.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }); cur = U = null; }

/* 天色：太陽和天空的顏色跟窗外同一份時間表 */
function light(e, scene, room = 1) {
  if (!cur) return; const space = cur.kind === "space", day = Math.max(0, Math.min(1, (e.sun - 0.2) / 1.6));
  U.dark.value = space ? 1 : e.dark;
  U.sunC.value.set(space ? "#e8ecff" : e.sunC).multiplyScalar(space ? 0.95 : 0.14 + 0.72 * day);
  U.skyC.value.set(e.top).lerp(lin("#ffffff"), 0.5).multiplyScalar(space ? 0.34 : 0.38 + 0.37 * day);
  U.dim.value = 1 - e.dark * (1 - Math.sqrt(room));   // 晚上外面跟著房間一起暗
  U.bg.value.set(space ? "#04060e" : e.bot).lerp(lin(e.top), space ? 0 : 0.35); U.bg.value.multiplyScalar(0.5 + 0.5 * U.dim.value); scene.background = U.bg.value.clone();
}
function tick(t, dt) {
  if (!cur) return; U.t.value = t % 3600; dt = Math.min(dt, 0.1); const a = cur.flakes;
  if (a) { for (let i = 0; i < a.length; i += 3) { a[i + 1] -= dt * (0.6 + (i % 7) * 0.08); a[i] += Math.sin(t + i) * dt * 0.1; if (a[i + 1] < -0.2) a[i + 1] = 12; } cur.geo.attributes.position.needsUpdate = true; }
  const w = cur.wx; if (!w) return; const b = w.pos, n = w.n * 3;
  if (w.rain) { const fall = dt * 9, side = dt * 1.2; for (let i = 0; i < n; i += 3) { b[i + 1] -= fall * (0.85 + (i % 5) * 0.06); b[i] -= side; if (b[i + 1] < -0.2) { b[i + 1] += 12; b[i] += 12 * 1.2 / 9; } } }
  else for (let i = 0; i < n; i += 3) { b[i + 1] -= dt * (0.55 + (i % 7) * 0.08); b[i] += Math.sin(t * 0.8 + i) * dt * 0.15; if (b[i + 1] < -0.2) b[i + 1] = 12; }
  w.geo.attributes.position.needsUpdate = true;
}
/* 天氣：窗外和房子四周下雨或下雪、起霧。w 是 { kind, k }（weather.js）。雪山那種景本來就在下雪，不用再加雪 */
const WX_MAX = 1400;
let streakT = null;
function streak() { if (streakT) return streakT; const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d"), r = g.createLinearGradient(0, 0, 0, 32); r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.5, "rgba(255,255,255,.9)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(14.5, 0, 3, 32); return (streakT = new THREE.CanvasTexture(c)); }
function weather(w) {
  if (!cur || !U) return; const kind = (w && w.kind) || "clear", k = Math.max(0, Math.min(1, (w && w.k) || 0)), space = cur.kind === "space";
  U.fogA.value = space ? 17 : kind === "fog" ? 17 - 13 * k : kind === "rain" || kind === "storm" ? 17 - 6 * k : kind === "snow" ? 17 - 5 * k : 17;
  const rain = kind === "rain" || kind === "storm", snow = kind === "snow" && cur.kind !== "snow", want = space || !(rain || snow) ? 0 : Math.round((rain ? 500 + 900 * k : 450 + 700 * k) * (kind === "storm" ? 1.15 : 1));
  const have = cur.wx;
  if (have && (have.rain !== rain || !want)) { cur.scene.remove(have.p); have.geo.dispose(); have.p.material.dispose(); cur.list = cur.list.filter((o) => o !== have.p); cur.wx = null; }
  if (!want) return;
  if (!cur.wx) {
    const pos = new Float32Array(WX_MAX * 3), R = rnd(rain ? 11 : 13);
    // 只下在房子後面和左右兩側（後牆、側牆外面）：房間前面沒有牆，雨落在鏡頭和房間中間會像下在屋裡
    for (let i = 0; i < WX_MAX; i++) { let x, z; do { x = CX + (R() - 0.6) * 40; z = CZ + (R() - 0.6) * 40; } while (!(x < CX - 6.6 || z < CZ - 5.8)); pos.set([x, R() * 12, z], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial(rain ? { color: "#dfe9f6", size: 0.75, map: streak(), transparent: true, opacity: 0.7, depthWrite: false } : { color: "#ffffff", size: 0.24, map: dot(), transparent: true, opacity: 0.95, depthWrite: false }));
    p.raycast = () => {}; p.frustumCulled = false; p.layers.enable(1); cur.scene.add(p); cur.list.push(p); cur.wx = { p, geo, pos, rain, n: want };
  }
  cur.wx.n = Math.min(WX_MAX, want); cur.wx.geo.setDrawRange(0, cur.wx.n); if (rain) cur.wx.p.material.opacity = 0.5 + 0.35 * k;
}
export default { load, build, light, tick, clear, weather, ok: () => !!cur && cur.ok, kind: () => cur && cur.kind };
