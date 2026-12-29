/* 各主題房間牆上的招牌、海報、螢幕：文字要清楚、日期要會變，所以不烘進房間，進房時才畫。
   每一項：[畫法, 寬, 高, x, y, z, 方向, 自己會亮]；方向 "back" 後牆、"left" 左牆，或直接給轉的角度 */
const tx = (lines, o) => ({ w: o.w || 256, h: o.h || 128, draw(g, w, h) {
  g.fillStyle = o.bg || "#2f3a34"; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "middle";
  lines.forEach(([t, s, c, b, y], i) => { g.fillStyle = c || o.fg || "#f3efe6"; g.font = (b ? "bold " : "") + s + "px " + FONT; if (o.glow) { g.shadowColor = c || o.fg; g.shadowBlur = 14; } g.fillText(T(t), w / 2, y || (h / (lines.length + 1)) * (i + 1), w - 16); });
} });
const pic = (w, h, draw) => ({ w, h, draw });
const FONT = '"PingFang TC","Noto Sans TC","Hiragino Sans","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
// 招牌上的字跟著介面語言換（翻譯在 lang/ 和 index.html 的對照表）；字太長就壓窄，不超出招牌
const T = (s) => (window.Kaida && window.Kaida.nm ? window.Kaida.nm(s) : s);
const fit = (g, x, al) => { const W = g.canvas.width; return Math.max(20, (al === "left" ? W - x : al === "right" ? x : Math.min(x, W - x) * 2) - 12); };
const dots = (g, w, h, n, col, a) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * (0.4 + ((i * 37) % 10) / 10); g.fillRect((i * 97.3) % w, (i * 53.7) % h, 2, 2); } g.globalAlpha = 1; };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const say = (g, t, x, y, s, c, b, al, mw) => { g.fillStyle = c; g.textAlign = al || "center"; g.textBaseline = "middle"; g.font = (b ? "bold " : "") + s + "px " + FONT; g.fillText(typeof t === "string" ? T(t) : t, x, y, mw || fit(g, x, al)); };
const stick = (g, x, y0, y1) => { g.fillStyle = "#e8d3a4"; g.fillRect(x - 3, y0, 6, y1 - y0); };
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
    // 左牆的倒數日曆（外框和紙已經在房間裡）、置物櫃上方的標語
    [pic(200, 220, (g, w) => { say(g, "距離考試", w / 2, 34, 24, "#3d4854", 1); say(g, 12 + (new Date().getDate() % 18), w / 2, 106, 92, "#cf5a45", 1); say(g, "天", w / 2 + 74, 134, 22, "#3d4854", 1); g.fillStyle = "#e6dcc6"; g.fillRect(24, 164, w - 48, 3); say(g, "一起加油！", w / 2, 192, 22, "#5f7f9e", 1); }), 0.8, 0.88, -4.9, 1.95, -1.03, "left"],
    [pic(560, 120, (g, w) => { say(g, "專心的你，最好看", w / 2, 46, 56, "#5b7690", 1); say(g, "KAIDA STUDY ROOM", w / 2, 100, 20, "#a9875a", 1); }), 2.8, 0.6, -4.945, 2.46, 2.3, "left"],
    [tx([["請保持安靜", 34, 0, 1], ["QUIET ZONE", 17, "#cfdbe2"]], { bg: "#3d4854", h: 116 }), 0.96, 0.435, -4.9, 1.95, 5.6, "left"],
    [pic(300, 144, (g, w, h) => { g.fillStyle = "#3d4854"; g.fillRect(0, 0, w, h); say(g, "自助咖啡", 24, 30, 27, "#ffe3b0", 1, "left", 140); say(g, "請自備杯子", w - 24, 31, 16, "#cfdbe2", 0, "right", 105); g.fillStyle = "#6b7884"; g.fillRect(24, 54, w - 48, 2); [["美式", "拿鐵"], ["可可", "熱茶"]].forEach((r, j) => r.forEach((t, i) => { disc(g, 38 + i * 134, 80 + j * 34, 6, ["#c98a4a", "#f0dcb8", "#8a5536", "#a9c79a"][j * 2 + i]); say(g, t, 54 + i * 134, 81 + j * 34, 21, "#f3efe6", 0, "left", 112); })); }), 0.98, 0.47, 2.55, 1.9, -3.922, "back"],
    [tx([["開放時間", 26, 0, 1], ["08:00 – 22:00", 24, "#5f7f9e", 1], ["每 50 分鐘休息 10 分", 17, "#8a7a62"]], { bg: "#fbf6e8", fg: "#3d4854", h: 140 }), 0.92, 0.5, 5.55, 2.14, -3.93, "back"]
  ],
  space: () => [
    [stars, 0.72, 0.72, -4.955, 1.98, 1.45, "left", 1, 1], [stars, 0.72, 0.72, -4.955, 1.98, 2.55, "left", 1, 1],
    [pic(256, 160, (g) => { wave(256, 160, 100, 22, 4, 12, "#4ad8ff")(g); g.font = "bold 18px monospace"; g.fillStyle = "#7cffb2"; g.fillText("O2 98%", 12, 28); g.fillText("FOCUS MODE ON", 12, 52); g.fillStyle = "#ffd84a"; g.fillText("ORBIT 421 km", 12, 150); }), 1.05, 0.7, -1.58, 1.62, -3.945, "back", 1],
    [tx([["🚀 KAIDA-1", 34, "#4ad8ff", 1]], { bg: "#0b1020", glow: 1, h: 90 }), 1.05, 0.37, ...S, 1],
    [pic(256, 96, (g) => { wave(256, 96, 50, 18, 3, 7, "#7cffb2")(g); g.fillStyle = "#4ad8ff"; g.font = "bold 16px monospace"; g.fillText("NAV · OK", 8, 20); }), 1.4, 0.5, -2.85, 1.55, -3.795, "back", 1]
  ],
  school: () => {
    const d = new Date(), CH = ["#fbf6e6", "#ffe08a", "#ffb9c2", "#a9dcc8", "#a8d0f0"];
    // 大黑板分左右兩片，用粉筆寫字和畫畫；底是透明的，直接畫在烘好的黑板上
    const chalk = (g, c, w = 4) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = "round"; };
    return [
      [pic(512, 316, (g) => {
        say(g, window.Kaida && window.Kaida.lang() !== "zh" ? d.toLocaleDateString(window.Kaida.locale(), { month: "long", day: "numeric", weekday: "long" }) : (d.getMonth() + 1) + " 月 " + d.getDate() + " 日　星期" + "日一二三四五六"[d.getDay()], 30, 40, 30, CH[0], 0, "left"); say(g, "今天的目標", 30, 108, 30, CH[1], 1, "left"); say(g, "專心讀書！", 250, 176, 66, CH[0], 1);
        chalk(g, CH[2], 5); g.beginPath(); for (let x = 90; x <= 412; x += 6) g.lineTo(x, 226 + Math.sin(x / 11) * 5); g.stroke(); say(g, "值日生：小熊、Mia", 30, 282, 27, CH[3], 0, "left");
        disc(g, 440, 266, 17, "rgba(255,185,194,.95)"); for (let k = 0; k < 6; k++) disc(g, 440 + Math.cos(k * 1.047) * 25, 266 + Math.sin(k * 1.047) * 25, 13, "rgba(251,246,230,.95)"); disc(g, 440, 266, 13, CH[1]);
      }), 1.95, 1.2, -4.918, 1.86, 3.05, "left"],
      [pic(512, 316, (g) => {
        say(g, "a² + b² = c²", 34, 44, 34, CH[4], 0, "left"); chalk(g, CH[0], 5); g.beginPath(); g.moveTo(50, 226); g.lineTo(50, 104); g.lineTo(214, 226); g.closePath(); g.stroke(); g.strokeRect(50, 206, 20, 20); say(g, "a", 30, 166, 24, CH[1]); say(g, "b", 130, 250, 24, CH[1]); say(g, "c", 150, 148, 24, CH[1]);
        // 太陽、小樹和小房子
        chalk(g, CH[1], 5); g.beginPath(); g.arc(438, 66, 26, 0, 7); g.stroke(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(438 + Math.cos(a) * 36, 66 + Math.sin(a) * 36); g.lineTo(438 + Math.cos(a) * 48, 66 + Math.sin(a) * 48); g.stroke(); }
        chalk(g, CH[2], 5); g.strokeRect(300, 172, 92, 66); g.beginPath(); g.moveTo(288, 174); g.lineTo(346, 126); g.lineTo(404, 174); g.stroke(); g.strokeRect(334, 200, 24, 38); chalk(g, CH[3], 5); g.beginPath(); g.arc(456, 172, 30, 0, 7); g.moveTo(456, 202); g.lineTo(456, 238); g.stroke(); chalk(g, CH[3], 4); g.beginPath(); g.moveTo(262, 240); g.lineTo(496, 240); g.stroke();
        say(g, "加油，你可以的！", 256, 284, 30, CH[1], 1);
      }), 1.95, 1.2, -4.918, 1.86, 0.95, "left"],
      [pic(300, 190, (g, w) => { say(g, "三年二班", w / 2, 74, 62, "#6b4526", 1); g.fillStyle = "#c08a52"; g.fillRect(40, 116, w - 80, 3); say(g, "自然科學角", w / 2, 146, 28, "#7a5a34", 0); }), 0.9, 0.57, 2.55, 1.86, -3.9, "back"]
    ];
  },
  konbini: () => {
    const poster = (bg, top, big, price, draw) => pic(200, 268, (g, w, h) => { g.fillStyle = "#fffaf0"; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.fillRect(8, 8, w - 16, h - 16); say(g, top, w / 2, 36, 20, "#fff6dc", 1); say(g, big, w / 2, 72, 36, "#ffffff", 1); draw(g); g.fillStyle = "#fff6dc"; g.fillRect(8, h - 58, w - 16, 50); say(g, price, w / 2, h - 32, 25, "#d8473a", 1); });
    return [
      // 冷藏櫃和鮮食櫃上面的燈箱字
      [pic(1500, 62, (g) => [["冷藏飲料", "#ffffff", 1], ["茶", "#bfe6c8"], ["果汁", "#ffd98a"], ["鮮乳", "#ffffff"], ["咖啡", "#f0c8a0"], ["汽水", "#ffb3a8"], ["氣泡水", "#bfe0f6"], ["能量飲", "#ffe27a"]].forEach(([t, c, b], i) => say(g, t, 94 + i * 187.5, 32, 32, c, b || 1))), 6.8, 0.28, -4.36, 2.27, 0.14, "left"],
      [pic(480, 74, (g) => { say(g, "鮮食", 34, 38, 42, "#ffffff", 1, "left", 150); say(g, "飯糰・三明治・便當", 446, 39, 27, "#e2f6e8", 1, "right", 250); }), 2.0, 0.308, -3.2, 2.19, -3.32, "back"],
      // 櫃台上方的菜單
      [pic(600, 164, (g, w, h) => { g.fillStyle = "#313d49"; g.fillRect(0, 0, w, h); say(g, "KAIDA CAFÉ", 26, 32, 28, "#ffd98a", 1, "left"); say(g, "現煮・外帶杯", w - 26, 33, 20, "#cfdbe2", 0, "right", 280); g.fillStyle = "#54616d"; g.fillRect(26, 56, w - 52, 2);
        [["美式咖啡", 45], ["拿鐵", 55], ["焦糖拿鐵", 65], ["關東煮", 20], ["熱包子", 25], ["烤番薯", 39]].forEach(([t, n], i) => { const x = 26 + (i % 3) * 190, y = 86 + (i / 3 | 0) * 44; say(g, t, x, y, 24, "#fbf6ea", 1, "left", 128); say(g, n, x + 164, y, 24, "#8fe0b0", 1, "right"); }); }), 1.84, 0.503, 2.53, 1.93, -3.9, "back", 1],
      [tx([["KAIDA MART", 44, "#ffffff", 1, 42], ["24H・讀書補給站", 21, "#ffe9a8", 1, 84]], { bg: "#2f9a6a", w: 360, h: 108 }), 1.7, 0.51, 6.2, 2.4, -3.93, "back", 1],
      // 特價堆頭的橫幅、冰櫃
      [pic(400, 82, (g, w) => { say(g, "考生加油！", 20, 42, 40, "#d8473a", 1, "left", 205); say(g, "第二件六折", w - 18, 43, 29, "#e0862e", 1, "right", 150); }), 1.24, 0.254, -1.65, 1.46, 4.772, "back"],
      [pic(260, 76, (g, w) => { say(g, "冰品", w / 2 - 58, 39, 46, "#3a78c8", 1); say(g, "ICE", w / 2 + 62, 40, 46, "#f0705c", 1); }), 0.84, 0.246, 6.31, 0.42, 4.226, "back"],
      // 左牆的海報
      ...[["#e2694c", "暖暖的", "關東煮", "2 串 35 元", (g) => { stick(g, 100, 100, 200); [["#f0c27a", 118], ["#fbf0d6", 146], ["#c98a4a", 174]].forEach(([c, y], i) => { if (i === 1) disc(g, 100, y, 17, c); else { g.fillStyle = c; g.beginPath(); g.roundRect(80, y - 13, 40, 26, 7); g.fill(); } }); }],
        ["#4a9f73", "現做", "御飯糰", "第二件 6 折", (g) => { g.fillStyle = "#fffaf0"; g.strokeStyle = "#fffaf0"; g.lineWidth = 20; g.lineJoin = "round"; g.beginPath(); g.moveTo(100, 114); g.lineTo(140, 184); g.lineTo(60, 184); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#2f3f34"; g.fillRect(80, 160, 40, 34); disc(g, 100, 138, 8, "#e2694c"); }],
        ["#5a96cc", "夏日", "霜淇淋", "49 元", (g) => { g.fillStyle = "#e0a85e"; g.beginPath(); g.moveTo(78, 156); g.lineTo(122, 156); g.lineTo(100, 204); g.fill(); [[28, 150], [21, 132], [13, 117]].forEach(([r, y]) => oval(g, 100, y, r, r * 0.55, 0, "#fff7e6")); }]
      ].map((a, i) => [poster(...a), 0.56, 0.75, -4.94, 2.12, 6.05 - i * 0.72, "left"])
    ];
  },
  washitsu: () => [
    // 床之間的掛軸：綾布邊、和紙、淡淡的山和「靜心」
    [pic(236, 484, (g, w, h) => {
      g.fillStyle = "#5f7a66"; g.fillRect(0, 0, w, h); g.strokeStyle = "#7d9680"; g.lineWidth = 1; for (let y = 6; y < h; y += 15) for (let x = (y / 15 | 0) % 2 ? 4 : 12; x < w; x += 16) { g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 5, y); g.lineTo(x, y + 5); g.lineTo(x - 5, y); g.closePath(); g.stroke(); }
      g.fillStyle = "#c9a862"; g.fillRect(16, 66, w - 32, h - 132); g.fillStyle = "#f6eeda"; g.fillRect(24, 74, w - 48, h - 148); g.save(); g.beginPath(); g.rect(24, 74, w - 48, h - 148); g.clip();
      disc(g, 164, 122, 22, "#d8644a"); [["#c9d2c8", 330, 60, 0.6], ["#a9b8ae", 362, 46, 2.1], ["#8a9d93", 392, 30, 4]].forEach(([c, y0, a, f]) => { g.fillStyle = c; g.beginPath(); g.moveTo(24, h); for (let x = 24; x <= w - 24; x += 4) g.lineTo(x, y0 - a * Math.pow(Math.sin(x / 62 + f), 2)); g.lineTo(w - 24, h); g.fill(); });
      g.restore(); g.fillStyle = "#23201d"; g.font = 'bold 104px "Kaiti TC","BiauKai","Songti TC","Noto Serif TC",serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(T("靜"), 104, 184); g.fillText(T("心"), 104, 292);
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
      g.fillStyle = "#3a2414"; g.font = "bold 18px " + FONT; g.fillText(T("步道地圖"), 12, 24); g.font = "14px " + FONT; g.fillText(T("▲ 山頂"), 248, 22); g.fillText(T("🏠 你在這裡"), 16, 155);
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
