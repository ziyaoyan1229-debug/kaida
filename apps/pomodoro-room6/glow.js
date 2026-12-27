/* 光暈和燈下的光：讓房間看起來溫馨的兩件事都在這裡。
   一、光暈：燈泡、檯燈、壁爐、路燈周圍那一圈柔柔的光，全部一次畫完；白天淡、晚上濃，爐火會跟著跳。
   二、燈下的光：每盞燈照亮附近的牆、地板和家具。只在換房間或天色變了才算一次，存進房間的貼圖，平常不花效能。 */
import * as THREE from "./vendor/three.module.min.js";

const MAX = 72;   // 一間最多幾盞燈
const rgb = (c) => new THREE.Color(c), show = (c) => rgb(c).convertLinearToSRGB();   // 光暈直接疊在畫面上，用看到的顏色

/* ---------- 光暈 ---------- */
const U = { n: { value: 0 }, t: { value: 0 }, fl: { value: 1 }, beam: { value: new THREE.Color(0, 0, 0) } };
const VERT = `attribute vec4 at; attribute vec4 tint; attribute vec2 amt; uniform float n, t, fl; varying vec2 q; varying vec3 c;
void main(){
  q = position.xy; vec4 m = modelViewMatrix * vec4(at.xyz, 1.); float far = length(m.xyz), k = 1. - min(at.w, far * .4) / far;   // 往鏡頭拉近一點，才不會被牆和地板切掉一半
  m.xyz *= k; m.xy += q * at.w * k;
  c = tint.rgb * mix(amt.x, amt.y, n) * (tint.w < .5 ? 1. : tint.w < 1.5 ? fl * fl : 1. + .14 * sin(t * 1.7 + at.x * 5. + at.z * 3.));
  gl_Position = max(c.r, c.b) < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * m;
}`;
const FRAG = `varying vec2 q; varying vec3 c;
void main(){ float r = length(q), a = max(0., 1. - r); a = a * a * (.45 + .55 * a) + .35 * exp(-r * r * 42.); gl_FragColor = vec4(c * a + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255. * step(r, 1.), 1.); }`;
const SCREEN = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor };   // 疊加後不會過曝成一片白

/* 每個光暈：[位置, 顏色, 半徑, 白天多亮, 晚上多亮, 0 不動 1 跟爐火跳 2 燈泡微微閃] */
function halos(scene, list) {
  const g = new THREE.InstancedBufferGeometry(), at = [], tint = [], amt = [];
  list.forEach(([p, c, r, day, night, kind]) => { const k = show(c); at.push(p.x, p.y, p.z, r); tint.push(k.r, k.g, k.b, kind || 0); amt.push(day, night); });
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  [["at", at, 4], ["tint", tint, 4], ["amt", amt, 2]].forEach(([n, a, k]) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), k)));
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG }, SCREEN))); o.frustumCulled = false; o.raycast = () => {}; o.renderOrder = 3; scene.add(o);
}
/* 白天從窗戶斜斜照進來的光束：幾片疊在一起，邊緣是淡的 */
let shaft = null;
function beam(scene, [x, y, w, h], run) {
  const P = [], A = [], I = [], n = 6;
  for (let i = 0; i < n; i++) { const y0 = y - h / 2 + h * (i + 0.5) / n, b = P.length / 3, k = y0 / run.y; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v]) => { P.push(x + (u - 0.5) * w * (1 + 0.1 * v) + run.x * k * v, y0 * (1 - v) + 0.02, -3.9 + run.z * k * v); A.push(u, v); }); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(A), 2)); g.setIndex(I);
  shaft = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ side: THREE.DoubleSide, uniforms: U, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec2 u; uniform vec3 beam; void main(){ float e = smoothstep(0., .3, u.x) * smoothstep(1., .7, u.x), m = 1. - .55 * smoothstep(.035, .0, abs(u.x - .5)); gl_FragColor = vec4(beam * e * m * pow(1. - u.y, 1.3), 1.); }" }, SCREEN)));
  shaft.raycast = () => {}; shaft.renderOrder = 3; scene.add(shaft);
}
/* 天色變了 */
function light(e) { U.n.value = e.dark; U.beam.value.copy(show(e.beamC)).multiplyScalar(e.beam * 1.6); if (shaft) shaft.visible = e.beam > 0.01; }
function tick(t, fl) { U.t.value = t % 3600; U.fl.value = fl; }

/* ---------- 燈下的光 ---------- */
/* 每盞燈：[位置, 顏色, 強度, 離多近就不再變亮]。朝著燈的面比較亮，背面留一點點 */
const LAMP = `uniform vec4 lp[${MAX}]; uniform vec4 lc[${MAX}]; uniform int ln;
vec3 lamps(vec3 p, vec3 n){ vec3 s = vec3(0.); for (int i = 0; i < ${MAX}; i++) { if (i >= ln) break; vec3 d = lp[i].xyz - p; float r = dot(d, d); s += lc[i].rgb * max(0., (dot(n, d) / sqrt(r + 1e-4) + .2) / 1.2) / (r + lp[i].w); } return s; }`;
const L = { lp: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, lc: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, ln: { value: 0 } };
let list = [], pass = null;
function setLamps(a) { list = a.slice(0, MAX).map(([p, c, k, soft]) => { const q = rgb(c); return { x: p.x, y: p.y, z: p.z, r: q.r * k, g: q.g * k, b: q.b * k, w: soft || 0.3 }; }); list.forEach((l, i) => { L.lp.value[i].set(l.x, l.y, l.z, l.w); L.lc.value[i].set(l.r, l.g, l.b, 0); }); L.ln.value = list.length; }
/* 把房間的網格攤平在貼圖上，算出每一點被燈照到多少（開根號存，暗的地方才不會有色階） */
function paint(renderer, geo, size) {
  if (!pass) { pass = { sc: new THREE.Scene(), cam: new THREE.Camera(), rt: null }; pass.o = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: L, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: "varying vec3 p, n; void main(){ p = position; n = normal; gl_Position = vec4(uv * 2. - 1., 0., 1.); }", fragmentShader: "varying vec3 p, n; " + LAMP + " void main(){ gl_FragColor = vec4(sqrt(min(vec3(1.), lamps(p, normalize(n)) * .25)), 1.); }" })); pass.o.frustumCulled = false; pass.sc.add(pass.o); }
  if (!pass.rt || pass.rt.width !== size) { if (pass.rt) pass.rt.dispose(); pass.rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false }); }
  pass.o.geometry = geo; const old = renderer.getRenderTarget(), c = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha(); renderer.setRenderTarget(pass.rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(pass.sc, pass.cam); renderer.setClearColor(c, a); renderer.setRenderTarget(old); return pass.rt.texture;
}
/* 小擺飾的光存在頂點，人物每一格問一次自己站的地方 */
function at(x, y, z, nx, ny, nz, out) {
  let r = 0, g = 0, b = 0; for (let i = 0; i < list.length; i++) { const l = list[i], dx = l.x - x, dy = l.y - y, dz = l.z - z, d = dx * dx + dy * dy + dz * dz, f = (nx || ny || nz ? Math.max(0, ((nx * dx + ny * dy + nz * dz) / Math.sqrt(d + 1e-4) + 0.2) / 1.2) : 0.5) / (d + l.w); r += l.r * f; g += l.g * f; b += l.b * f; }
  out[0] = r; out[1] = g; out[2] = b; return out;
}
function vertexLight(geo) {
  const p = geo.attributes.position.array, n = geo.attributes.normal.array, N = p.length / 3, o = new Uint8Array(N * 4), v = [0, 0, 0];
  for (let i = 0; i < N; i++) { at(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], n[i * 4] / 127, n[i * 4 + 1] / 127, n[i * 4 + 2] / 127, v); for (let j = 0; j < 3; j++) o[i * 4 + j] = Math.sqrt(Math.min(1, v[j] * 0.25)) * 255; }
  geo.setAttribute("lampL", new THREE.BufferAttribute(o, 4, true));
}

export default { halos, beam, light, tick, setLamps, paint, at, vertexLight };
