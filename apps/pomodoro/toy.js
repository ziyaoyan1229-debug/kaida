/* 番茄讀書會：軟膠玩具風的材質和小零件（原本放在 home3d.js，2026-12-29「我的家」拿掉後搬來這裡）。portrait.js、mood.js 用 */
import * as THREE from "./vendor/three.module.min.js";
import { mat as mat0, box as box0, cyl as cyl0, sph as sph0 } from "./scene3d.js?v=20261229zm"; // 版本號要跟 index.html 的 script 一樣，才會是同一份模組
import V7 from "./vinyl.js?v=20261229zm";

/* ===== 軟膠玩具風的材質 =====
   家具可以搬，不能先烘光：靠近地板的地方用算的壓暗一點，底下再墊一片柔和的影子；木頭色的零件加上順著長邊的木紋 */
const WOODS = { "#b98a5a": 1, "#8a6040": 1, "#c79a68": 1, "#8a5a38": 1, "#7a5a3a": 1, "#a5713f": 1, "#8a5a3a": 1, "#c98f6a": 1, "#7a5a3e": 1, "#6a4a32": 1, "#d8b08a": 1 };
const _hsl = {}, warm = (c) => { const k = new THREE.Color(c); k.getHSL(_hsl); return k.setHSL(_hsl.h, Math.min(1, _hsl.s * (WOODS[c] ? 1.3 : 1.12)), _hsl.l * (WOODS[c] ? 0.86 : 0.97)); };
const vins = {};
function vin(m, axis) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp, vOp, vWn;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvOp = position; vWp = (modelMatrix * vec4(position, 1.)).xyz; vWn = normalize(mat3(modelMatrix) * normal);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vWp, vOp, vWn;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }`)
      .replace("#include <color_fragment>", axis ? `#include <color_fragment>
{ vec3 q = ${axis === "x" ? "vOp" : axis === "y" ? "vOp.yxz" : "vOp.zyx"} + floor(vWp.xzz * .0); float c = q.y + q.z; vec2 g = vec2(q.x * 5. + c * 3., c * 46. + n2(vec2(q.x * 4., c * 9.)) * 5.); float w = .6 * n2(g) + .4 * n2(g * vec2(1.7, 3.1)); diffuseColor.rgb *= mix(vec3(.74, .66, .6), vec3(1.1, 1.08, 1.05), smoothstep(.15, .85, w)); }` : "#include <color_fragment>")
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
{ float up = abs(vWn.y), a = mix(mix(.42, 1., smoothstep(-.02, .30, vWp.y)), 1., up * step(0., vWn.y)); a *= vWn.y < -.5 ? .55 : 1.; vec3 k = pow(vec3(a), vec3(.8, 1.02, 1.15)); reflectedLight.indirectDiffuse *= k; reflectedLight.indirectSpecular *= .55 * a; reflectedLight.directDiffuse *= mix(vec3(1.), k, .5);
reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .72, .56) * .13 * pow(1. - saturate(dot(normal, geometryViewDir)), 2.2); }`);
  };
  m.customProgramCacheKey = () => "vin" + (axis || ""); return m;
}
function mat(color, opt, axis) {
  if (color.isMaterial) return color; if (opt && opt.transparent) return mat0(color, opt);
  const key = color + JSON.stringify(opt || {}) + (axis || ""); return vins[key] || (vins[key] = vin(new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.52 }, opt || {}, { color: warm(color) })), axis));
}
const box = (w, h, d, m, ...a) => box0(w, h, d, typeof m === "string" ? mat(m, null, WOODS[m] && (w >= h && w >= d ? "x" : h >= d ? "y" : "z")) : m, ...a);
const cyl = (r0, r1, h, m, x, y, z, g, n) => cyl0(r0, r1, h, typeof m === "string" ? mat(m, null, WOODS[m] && "y") : m, x, y, z, g, Math.max(n || 20, r0 > 0.05 ? 28 : 12));
const sph = (r, m, x, y, z, g, a, b) => sph0(r, typeof m === "string" ? mat(m) : m, x, y, z, g, Math.max(a || 20, 20), Math.max(b || 14, 14));
// 坐墊、抱枕、棉被：圓角很大、霧面的
function puff(w, h, d, c, x, y, z, g, R) { const o = new THREE.Mesh(V7.softBox(w, h, d, R || 0.05), mat(c, { roughness: 0.82 })); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }
/* 家具底下的柔和影子 */
let blobT = null;
function blob(w, d, round) {
  if (!blobT) { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), im = g.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const u = Math.max(0, Math.abs(x - 63.5) - 34) / 29, v = Math.max(0, Math.abs(y - 63.5) - 34) / 29, k = Math.max(0, 1 - Math.hypot(u, v)); im.data.set([38, 16, 8, 255 * k * k * (3 - 2 * k)], (y * 128 + x) * 4); } g.putImageData(im, 0, 0); blobT = new THREE.CanvasTexture(c); }
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.75, d * 1.75), new THREE.MeshBasicMaterial({ map: blobT, transparent: true, opacity: 0.5, depthWrite: false })); o.rotation.x = -Math.PI / 2; o.position.y = 0.006; o.renderOrder = 1; o.raycast = () => {}; return o;
}
export { mat, box, cyl, sph, puff, blob };
