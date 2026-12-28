/* 各主題房間牆上的招牌、海報、螢幕：文字要清楚、日期要會變，所以不烘進房間，進房時才畫。
   每一項：[畫法, 寬, 高, x, y, z, 方向, 自己會亮]；方向 "back" 後牆、"left" 左牆，或直接給轉的角度 */
const tx = (lines, o) => ({ w: o.w || 256, h: o.h || 128, draw(g, w, h) {
  g.fillStyle = o.bg || "#2f3a34"; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "middle";
  lines.forEach(([t, s, c, b, y], i) => { g.fillStyle = c || o.fg || "#f3efe6"; g.font = (b ? "bold " : "") + s + "px " + FONT; if (o.glow) { g.shadowColor = c || o.fg; g.shadowBlur = 14; } g.fillText(t, w / 2, y || (h / (lines.length + 1)) * (i + 1)); });
} });
const pic = (w, h, draw) => ({ w, h, draw });
const FONT = '"PingFang TC","Noto Sans TC",system-ui,sans-serif';
const dots = (g, w, h, n, col, a) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * (0.4 + ((i * 37) % 10) / 10); g.fillRect((i * 97.3) % w, (i * 53.7) % h, 2, 2); } g.globalAlpha = 1; };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const oval = (g, x, y, a, b, r, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };

const stars = pic(256, 256, (g, w, h) => {
  g.fillStyle = "#0a1030"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) { g.fillStyle = "#fff"; g.globalAlpha = 0.3 + (i % 7) / 10; g.fillRect((i * 97) % w, (i * 61) % h, 1.5, 1.5); }
  g.globalAlpha = 1; const r = g.createRadialGradient(170, 200, 10, 170, 200, 90); r.addColorStop(0, "#5ab0ff"); r.addColorStop(0.7, "#2a5aa0"); r.addColorStop(1, "rgba(40,80,160,0)"); disc(g, 170, 200, 90, r); oval(g, 150, 180, 26, 14, 0.4, "#6aa86a");
});
const wave = (w, h, y, a, step, kx, col) => (g) => { g.fillStyle = "#06121e"; g.fillRect(0, 0, w, h); g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < w; x += step) g.lineTo(x, y + Math.sin(x / kx) * a * (kx < 10 ? Math.sin(x / 40) : 1)); g.stroke(); };

const L = [-4.945, 1.98, 2.0, "left"], S = [2.55, 1.85, -3.895, "back"];   // 左牆電視上方、吧台上方的菜單板
export const SIGNS = {
  cafe: () => [
    [tx([["COFFEE", 50, "#ff9ec0", 1], ["☕ & STUDY", 26, "#ffe08a"]], { bg: "#1a1210", glow: 1, h: 160 }), 1.05, 0.66, -1.58, 1.62, -3.955, "back", 1],
    [tx([["MENU", 30, 0, 1], ["美式咖啡 ……… 60", 18], ["拿鐵 ………… 80", 18], ["焦糖瑪奇朵 … 95", 18], ["抹茶歐蕾 …… 85", 18], ["今日蛋糕 …… 70", 18, "#ffe08a"]], { w: 300, h: 160 }), 1.8, 0.78, ...L],
    [tx([["OPEN", 40, "#7cffb2", 1], ["每天 7:00 – 23:00", 16]], { bg: "#1a1210", glow: 1 }), 0.6, 0.3, 4.3, 2.3, -3.96, "back", 1]
  ],
  library: () => [[tx([["請保持安靜", 30, 0, 1], ["SILENCE PLEASE", 16]], { bg: "#2a180e", fg: "#e8d3a0", h: 110 }), 0.9, 0.39, ...S]],
  study: () => [
    [tx([["請保持安靜", 30, 0, 1], ["QUIET ZONE", 16]], { bg: "#3f6fa0", h: 110 }), 0.9, 0.39, ...S],
    [tx([["距離考試", 26, "#2a2620", 1], [12 + (new Date().getDate() % 18) + " 天", 54, "#c2453b", 1], ["一起加油！", 20, "#3f6fa0"]], { bg: "#fff8dc", w: 200, h: 220 }), 0.56, 0.62, 6.389, 1.0, -0.583, -0.6],
    [tx([["開放時間", 24, 0, 1], ["08:00 – 22:00", 20], ["每 50 分鐘休息 10 分", 16, "#3f6fa0"]], { bg: "#f4f6f7", fg: "#2a2620", h: 140 }), 0.9, 0.5, 6.2, 1.9, -3.895, "back"]
  ],
  space: () => [
    [stars, 0.72, 0.72, -4.955, 1.98, 1.45, "left", 1, 1], [stars, 0.72, 0.72, -4.955, 1.98, 2.55, "left", 1, 1],
    [pic(256, 160, (g) => { wave(256, 160, 100, 22, 4, 12, "#4ad8ff")(g); g.font = "bold 18px monospace"; g.fillStyle = "#7cffb2"; g.fillText("O2 98%", 12, 28); g.fillText("FOCUS MODE ON", 12, 52); g.fillStyle = "#ffd84a"; g.fillText("ORBIT 421 km", 12, 150); }), 1.05, 0.7, -1.58, 1.62, -3.945, "back", 1],
    [tx([["🚀 KAIDA-1", 34, "#4ad8ff", 1]], { bg: "#0b1020", glow: 1, h: 90 }), 1.05, 0.37, ...S, 1],
    [pic(256, 96, (g) => { wave(256, 96, 50, 18, 3, 7, "#7cffb2")(g); g.fillStyle = "#4ad8ff"; g.font = "bold 16px monospace"; g.fillText("NAV · OK", 8, 20); }), 1.4, 0.5, -2.85, 1.55, -3.795, "back", 1]
  ],
  school: () => {
    const d = new Date();
    return [
      [tx([[(d.getMonth() + 1) + " 月 " + d.getDate() + " 日", 24, 0, 0, 34], ["今天的目標：專心讀書！", 36, "#fff8dc", 1, 110], ["值日生：小熊、Mia", 22, "#ffd0d6", 0, 180], ["加油 ✿", 24, "#ffe08a", 0, 226]], { bg: "#2f5a46", w: 512, h: 256 }), 1.9, 0.8, ...L],
      [tx([["三年二班", 36, 0, 1]], { bg: "#f8f4ec", fg: "#2a2620", h: 90 }), 1.0, 0.35, ...S],
      ...[[-0.55, "#ffd0d6", "🌈"], [0, "#cfe8ff", "🐱"], [0.55, "#fff8dc", "🌻"]].map(([z, bg, e]) => [tx([[e, 64]], { bg, w: 128 }), 0.42, 0.42, -4.945, 1.75, -1.4 + z, "left"])
    ];
  },
  konbini: () => [
    [tx([["KAIDA MART", 40, "#ffffff", 1], ["24H · 讀書補給站", 20, "#ffe08a"]], { bg: "#2f9a6a" }), 0.9, 0.45, 2.55, 1.85, -3.905, "back", 1],
    [tx([["本日特價", 34, "#e8473a", 1], ["關東煮 ……… 2 串 50", 18], ["飯糰 ………… 第二件 6 折", 18], ["熱拿鐵 ……… 45", 18], ["考生加油 ✿", 20, "#f08a3c"]], { bg: "#fff8dc", fg: "#2a2620", w: 300, h: 160 }), 1.8, 0.78, ...L],
    [tx([["ICE 🍦", 34, "#3a78c8", 1]], { bg: "#ffffff", w: 200, h: 60 }), 0.9, 0.27, 6.3, 0.45, 4.166, "back"]
  ],
  washitsu: () => [
    // 床之間的掛軸：綾布邊、和紙、淡淡的山和「靜心」
    [pic(236, 484, (g, w, h) => {
      g.fillStyle = "#5f7a66"; g.fillRect(0, 0, w, h); g.strokeStyle = "#7d9680"; g.lineWidth = 1; for (let y = 6; y < h; y += 15) for (let x = (y / 15 | 0) % 2 ? 4 : 12; x < w; x += 16) { g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 5, y); g.lineTo(x, y + 5); g.lineTo(x - 5, y); g.closePath(); g.stroke(); }
      g.fillStyle = "#c9a862"; g.fillRect(16, 66, w - 32, h - 132); g.fillStyle = "#f6eeda"; g.fillRect(24, 74, w - 48, h - 148); g.save(); g.beginPath(); g.rect(24, 74, w - 48, h - 148); g.clip();
      disc(g, 164, 122, 22, "#d8644a"); [["#c9d2c8", 330, 60, 0.6], ["#a9b8ae", 362, 46, 2.1], ["#8a9d93", 392, 30, 4]].forEach(([c, y0, a, f]) => { g.fillStyle = c; g.beginPath(); g.moveTo(24, h); for (let x = 24; x <= w - 24; x += 4) g.lineTo(x, y0 - a * Math.pow(Math.sin(x / 62 + f), 2)); g.lineTo(w - 24, h); g.fill(); });
      g.restore(); g.fillStyle = "#23201d"; g.font = 'bold 104px "Kaiti TC","BiauKai","Songti TC","Noto Serif TC",serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("靜", 104, 184); g.fillText("心", 104, 292);
      g.fillStyle = "#c2392c"; g.fillRect(172, 338, 24, 24); g.fillStyle = "#f6eeda"; g.font = "bold 15px serif"; g.fillText("番茄", 184, 351, 20);
      g.fillStyle = "#4a6351"; [70, w - 80].forEach((x) => g.fillRect(x, 0, 10, 66));
    }), 0.86, 1.76, -4.928, 1.565, 4.88, "left"],
    [tx([["一期一會", 40, "#2a1c14", 1]], { bg: "#ead9b0", h: 110 }), 0.70, 0.30, 2.48, 1.86, -3.902, "back"]
  ],
  cabin: () => [
    [tx([["森林小屋", 40, "#f4e2b8", 1], ["歡迎光臨 · 慢慢讀", 18, "#e8c890"]], { bg: "#5a3a20", h: 120 }), 0.9, 0.42, ...S],
    [pic(300, 160, (g, w, h) => {
      g.fillStyle = "#efe0bc"; g.fillRect(0, 0, w, h); dots(g, w, h, 500, "#8a6a3a", 0.15); [[60, 60, 30], [120, 110, 26], [230, 50, 34], [200, 120, 22]].forEach(([x, y, r]) => disc(g, x, y, r, "#7aa070")); oval(g, 160, 70, 26, 14, 0.3, "#6aa0c8");
      g.strokeStyle = "#c2302a"; g.setLineDash([6, 5]); g.lineWidth = 3; g.beginPath(); g.moveTo(20, 140); g.quadraticCurveTo(90, 60, 150, 100); g.quadraticCurveTo(220, 140, 270, 30); g.stroke(); g.setLineDash([]);
      g.fillStyle = "#3a2414"; g.font = "bold 18px " + FONT; g.fillText("步道地圖", 12, 24); g.font = "14px " + FONT; g.fillText("▲ 山頂", 248, 22); g.fillText("🏠 你在這裡", 16, 155);
    }), 1.8, 0.95, ...L],
    [pic(128, 160, (g, w, h) => { g.fillStyle = "#f4ecd8"; g.fillRect(0, 0, w, h); [["#c25a2a", 40, 50, 0.4], ["#e0a030", 88, 70, -0.5], ["#6a8a3a", 60, 115, 0.1]].forEach(([c, x, y, r]) => { g.save(); g.translate(x, y); g.rotate(r); oval(g, 0, 0, 14, 28, 0, c); g.strokeStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.moveTo(0, -26); g.lineTo(0, 34); g.stroke(); g.restore(); }); }), 0.6, 0.75, -1.58, 1.72, -3.925, "back"]
  ],
  beach: () => [
    [tx([["ALOHA", 46, "#e8574a", 1], ["🌺 study by the sea 🌊", 16, "#2a7aa8"]], { bg: "#fff6e0", h: 120 }), 0.9, 0.42, ...S],
    [pic(200, 140, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, "#ffb07a"); r.addColorStop(0.55, "#ffd8a0"); r.addColorStop(0.56, "#3a8ab0"); r.addColorStop(1, "#1a5a80"); g.fillStyle = r; g.fillRect(0, 0, w, h); g.fillStyle = "#fff0c0"; g.beginPath(); g.arc(100, 78, 22, Math.PI, 0); g.fill(); g.fillStyle = "rgba(255,240,192,.6)"; for (let i = 0; i < 6; i++) g.fillRect(84 + (i % 2) * 8, 84 + i * 8, 32 - i * 4, 2); }), 0.8, 0.56, -4.945, 1.98, 2.5, "left"]
  ],
  rooftop: () => [
    [tx([["ROOFTOP", 44, "#ff6ab0", 1], ["夜讀俱樂部", 26, "#6ae8ff"]], { bg: "#14161c", glow: 1, h: 140 }), 1.05, 0.58, -1.58, 1.62, -3.955, "back", 1],
    [tx([["★ OPEN AIR ★", 30, "#ffe06a", 1]], { bg: "#14161c", glow: 1, h: 90 }), 0.9, 0.32, 2.55, 1.85, -3.905, "back", 1],
    [pic(320, 160, (g, w, h) => {
      g.fillStyle = "#5a5e66"; g.fillRect(0, 0, w, h); g.globalAlpha = 0.85; [["#ff6ab0", 70, 70, 60], ["#6ae8ff", 180, 90, 70], ["#ffe06a", 270, 60, 46]].forEach(([c, x, y, r]) => oval(g, x, y, r, r * 0.55, 0.3, c)); g.globalAlpha = 1;
      g.font = "bold 64px " + FONT; g.textAlign = "center"; g.lineWidth = 8; g.strokeStyle = "#14161c"; g.strokeText("KAIDA", w / 2, 102); g.fillStyle = "#ffffff"; g.fillText("KAIDA", w / 2, 102); g.fillStyle = "#ffe06a"; g.font = "bold 20px " + FONT; g.fillText("study hard · dream big", w / 2, 140);
    }), 1.9, 0.95, -4.955, 1.98, 2.0, "left"]
  ],
  lodge: () => [
    [tx([["熱可可 ☕", 34, "#f4e2b8", 1], ["雪屋限定 · 暖暖讀書", 18, "#ffd0c0"]], { bg: "#6a2a20", h: 120 }), 0.9, 0.42, ...S],
    [pic(300, 160, (g, w, h) => {
      g.fillStyle = "#2f4a6a"; g.fillRect(0, 0, w, h); g.strokeStyle = "#ffffff"; g.lineWidth = 3;
      [[60, 70, 34], [160, 60, 24], [240, 100, 30], [110, 125, 16]].forEach(([x, y, r]) => { for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); g.lineTo(x + Math.cos(a + 0.5) * r * 0.85, y + Math.sin(a + 0.5) * r * 0.85); g.stroke(); } });
      g.fillStyle = "#ffffff"; g.font = "bold 26px " + FONT; g.textAlign = "center"; g.fillText("SNOW LODGE", w / 2, 150);
    }), 1.8, 0.95, ...L]
  ]
};
