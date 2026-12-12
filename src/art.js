// 羊群突围（小羊跑跑）· 2x 超采样手绘卡通 2D 美术引擎
import { MEADOW, gridMetrics } from './core.js';
import { FONT } from './fonts.js';

export const AS = 2;
const cache = new Map();
const MAX_CACHE = 520;
let artEpoch = 1;
let measureCtx = null;
function getMeasureCtx() {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  return measureCtx;
}
export function getEpoch() { return artEpoch; }
export function clearArt() { cache.clear(); artEpoch++; }

export function hexRgb(h) { const n = parseInt(String(h || '#888888').replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function rgbHex(r, g, b) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
export function shade(h, k) { const [r, g, b] = hexRgb(h); return k >= 0 ? rgbHex(r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k) : rgbHex(r * (1 + k), g * (1 + k), b * (1 + k)); }
export function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

export function mk(w, h, fn, ox = w / 2, oy = h / 2) {
  const c = document.createElement('canvas'); c.width = Math.ceil(w * AS); c.height = Math.ceil(h * AS);
  const g = c.getContext('2d'); g.scale(AS, AS); fn(g, w, h);
  return { canvas: c, w, h, ox, oy };
}
function memo(key, fn) {
  let a = cache.get(key);
  if (!a) {
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
    a = fn(); a.key = key; cache.set(key, a);
  }
  return a;
}

// 辅助：画柔和的羊毛卷纹（极清淡温柔的手绘短卷毛弧线）
function drawWoolSwirl(g, x, y, r, col = 'rgba(168,162,150,0.40)', lw = 1.4, turns = 1.55) {
  g.save(); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const a = -0.3 + t * Math.PI * turns;
    const rad = r * (0.22 + 0.78 * t);
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.stroke();
  g.restore();
}

// 辅助：画连续顺滑的有机蓬松羊毛云轮廓（单条平滑闭合贝塞尔，彻底告别生硬拼接圆环！）
function traceFluffyCloud(g, rx, ry, lobes = 10, amp = 4.2, phase = 0, seed = 1) {
  g.beginPath();
  for (let i = 0; i < lobes; i++) {
    const a0 = phase + (i / lobes) * Math.PI * 2;
    const a1 = phase + ((i + 1) / lobes) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const v0 = 1 + 0.045 * Math.sin(a0 * 3 + seed);
    const v1 = 1 + 0.045 * Math.sin(a1 * 3 + seed);
    const bump = amp * (0.82 + 0.36 * Math.abs(Math.sin(i * 1.9 + seed)));
    const x0 = Math.cos(a0) * rx * v0, y0 = Math.sin(a0) * ry * v0;
    const x1 = Math.cos(a1) * rx * v1, y1 = Math.sin(a1) * ry * v1;
    const xm = Math.cos(am) * (rx * ((v0 + v1) * 0.5) + bump);
    const ym = Math.sin(am) * (ry * ((v0 + v1) * 0.5) + bump);
    if (i === 0) g.moveTo(x0, y0);
    g.quadraticCurveTo(xm, ym, x1, y1);
  }
  g.closePath();
}

// 辅助：画有机草簇锯齿边路径（草地与土路交界的自然手绘柔边）
function traceScallopedRoundedRect(g, rx, ry, cr, bumpAmp = 5, bumpStep = 26) {
  const pts = [];
  const ix = rx - cr, iy = ry - cr;
  const addArc = (cx, cy, a0, a1, n) => {
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * (i / n);
      pts.push([cx + Math.cos(a) * cr, cy + Math.sin(a) * cr, Math.cos(a), Math.sin(a)]);
    }
  };
  const addLine = (x0, y0, x1, y1, nx, ny) => {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(4, Math.round(d / bumpStep));
    for (let i = 0; i < n; i++) {
      const k = i / n;
      pts.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, nx, ny]);
    }
  };
  addLine(-ix, -ry, ix, -ry, 0, -1);
  addArc(ix, -iy, -Math.PI / 2, 0, 10);
  addLine(rx, -iy, rx, iy, 1, 0);
  addArc(ix, iy, 0, Math.PI / 2, 10);
  addLine(ix, ry, -ix, ry, 0, 1);
  addArc(-ix, iy, Math.PI / 2, Math.PI, 10);
  addLine(-rx, iy, -rx, -iy, -1, 0);
  addArc(-ix, -iy, Math.PI, Math.PI * 1.5, 10);

  g.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const wave = ((i * 7) % 3 === 0 ? 1.15 : (i % 2 === 0 ? 0.7 : -0.45)) * bumpAmp;
    const mx = (a[0] + b[0]) * 0.5 + ((a[2] + b[2]) * 0.5) * wave;
    const my = (a[1] + b[1]) * 0.5 + ((a[3] + b[3]) * 0.5) * wave;
    if (i === 0) g.moveTo(a[0], a[1]);
    g.quadraticCurveTo(mx, my, b[0], b[1]);
  }
  g.closePath();
}

// ---- 手绘月夜牧场背景 ----
export function drawMeadowBackground(g, W, H, S, lv, track) {
  const U = W / 720;
  g.save(); g.scale(U, U);

  // 1. 深邃夜空 + 柔和蓝紫晨雾光晕
  const skyG = g.createLinearGradient(0, 0, 0, 410);
  skyG.addColorStop(0, S.skyTop || '#161b47');
  skyG.addColorStop(0.48, S.skyMid || '#2b3878');
  skyG.addColorStop(0.85, '#46589c');
  skyG.addColorStop(1, '#586eb0');
  g.fillStyle = skyG; g.fillRect(0, 0, 720, 430);

  // 柔和月光云带
  g.fillStyle = 'rgba(165,188,255,0.14)';
  g.beginPath(); g.ellipse(245, 224, 128, 16, -0.04, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(520, 174, 104, 13, 0.03, 0, Math.PI * 2); g.fill();

  // 2. 左上硕大满月（带柔和大气光晕 + 淡蓝灰月海阴影）
  const mx = 148, my = 112, mr = 94;
  const halo = g.createRadialGradient(mx, my, mr * 0.65, mx, my, mr * 2.35);
  halo.addColorStop(0, 'rgba(230,242,255,0.38)');
  halo.addColorStop(0.42, 'rgba(155,185,255,0.16)');
  halo.addColorStop(1, 'rgba(130,160,240,0)');
  g.fillStyle = halo; g.beginPath(); g.arc(mx, my, mr * 2.35, 0, Math.PI * 2); g.fill();

  const moonG = g.createRadialGradient(mx - 22, my - 22, 12, mx, my, mr);
  moonG.addColorStop(0, '#f4f8ff'); moonG.addColorStop(0.7, '#dce5f5'); moonG.addColorStop(1, '#bcc9e2');
  g.fillStyle = moonG; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(155,172,206,0.34)';
  g.beginPath(); g.arc(mx - 26, my - 26, 20, 0, Math.PI * 2); g.arc(mx + 34, my - 12, 13, 0, Math.PI * 2);
  g.arc(mx + 18, my + 24, 17, 0, Math.PI * 2); g.arc(mx - 40, my + 20, 11, 0, Math.PI * 2); g.fill();

  // 远景多层松树山脊剪影
  g.fillStyle = '#242e64';
  g.beginPath(); g.moveTo(0, 340);
  for (let x = 0; x <= 720; x += 26) {
    const h = 22 + ((x * 53) % 36);
    g.lineTo(x + 13, 305 - h); g.lineTo(x + 26, 314);
  }
  g.lineTo(720, 420); g.lineTo(0, 420); g.closePath(); g.fill();

  g.fillStyle = '#18204c';
  g.beginPath(); g.moveTo(0, 358);
  for (let x = -10; x <= 730; x += 34) {
    const h = 18 + ((x * 29) % 32);
    g.lineTo(x + 17, 326 - h); g.lineTo(x + 34, 336);
  }
  g.lineTo(720, 420); g.lineTo(0, 420); g.closePath(); g.fill();

  // 左上陡峭山崖 + 仰天嚎狼剪影
  const cliffG = g.createLinearGradient(0, 150, 0, 355);
  cliffG.addColorStop(0, '#101638'); cliffG.addColorStop(1, '#1d2759');
  g.fillStyle = cliffG;
  g.beginPath();
  g.moveTo(-10, 360); g.lineTo(44, 242); g.lineTo(94, 210); g.lineTo(132, 162);
  g.lineTo(166, 154); g.lineTo(186, 186); g.lineTo(222, 260); g.lineTo(256, 360);
  g.closePath(); g.fill();
  // 嚎狼剪影
  g.save(); g.translate(142, 156);
  g.fillStyle = '#12183a';
  g.beginPath();
  g.moveTo(-26, 12); g.quadraticCurveTo(-22, -6, -12, -16); g.lineTo(2, -24);
  g.lineTo(10, -44); g.lineTo(16, -54); g.lineTo(19, -42); g.lineTo(24, -38);
  g.lineTo(15, -24); g.lineTo(14, -4); g.lineTo(19, 10); g.lineTo(13, 10);
  g.lineTo(8, -4); g.lineTo(-4, -2); g.lineTo(-10, 10); g.lineTo(-16, 10);
  g.lineTo(-15, 0); g.quadraticCurveTo(-24, 8, -32, 14); g.closePath(); g.fill();
  g.restore();

  // 3. 牧场外围浓郁青草坡（从顶栏下柔和过渡到深森绿底部）
  const grd = g.createLinearGradient(0, 290, 0, 1600);
  grd.addColorStop(0, '#4f7d29');
  grd.addColorStop(0.16, '#5c8c30');
  grd.addColorStop(0.68, '#3f6c22');
  grd.addColorStop(0.84, '#24471d');
  grd.addColorStop(1, '#142b1c');
  g.fillStyle = grd;
  g.beginPath(); g.moveTo(0, 336); g.quadraticCurveTo(330, 274, 720, 344); g.lineTo(720, 1600); g.lineTo(0, 1600); g.closePath(); g.fill();

  // 顶部外草坪的柔和顶光渐变
  const topGrassGlow = g.createRadialGradient(340, 360, 40, 340, 380, 340);
  topGrassGlow.addColorStop(0, 'rgba(165,214,72,0.34)'); topGrassGlow.addColorStop(1, 'rgba(92,140,48,0)');
  g.fillStyle = topGrassGlow; g.fillRect(0, 270, 720, 240);

  // 4. 手绘弧形厚木栅栏（宽距厚木桩 + 立体顶面 + 草地根部投影）
  const fenceY = x => 348 - Math.sin(Math.min(1, x / 540) * Math.PI * 0.88) * 68;
  // 栅栏投影
  g.strokeStyle = 'rgba(22,42,10,0.36)'; g.lineWidth = 22; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-10, fenceY(0) + 74);
  for (let x = 20; x <= 535; x += 35) g.lineTo(x, fenceY(x) + 74);
  g.stroke();
  // 两道厚木横栏
  for (const off of [20, 52]) {
    g.strokeStyle = '#2b1609'; g.lineWidth = 21; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-10, fenceY(0) + off);
    for (let x = 20; x <= 530; x += 35) g.lineTo(x, fenceY(x) + off);
    g.stroke();
    g.strokeStyle = '#7c4c27'; g.lineWidth = 14.5; g.stroke();
    g.strokeStyle = '#a86f40'; g.lineWidth = 5.5;
    g.beginPath(); g.moveTo(-10, fenceY(0) + off - 3);
    for (let x = 20; x <= 530; x += 35) g.lineTo(x, fenceY(x) + off - 3);
    g.stroke();
  }
  // 宽距厚木桩（6 根立体方桩）
  for (let x = 28; x <= 515; x += 92) {
    const py = fenceY(x);
    g.save(); g.translate(x, py); g.rotate((x - 270) * 0.0005);
    // 根部投影
    g.fillStyle = 'rgba(20,40,10,0.38)'; g.beginPath(); g.ellipse(4, 84, 18, 7, 0, 0, Math.PI * 2); g.fill();
    // 桩身
    rr(g, -15, -10, 30, 94, 5); g.fillStyle = '#6b3e1d'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#291407'; g.stroke();
    // 亮面左侧
    rr(g, -12, -5, 13, 84, 3); g.fillStyle = '#996034'; g.fill();
    // 顶盖斜面高光
    rr(g, -15, -11, 30, 14, 4); g.fillStyle = '#bc8250'; g.fill(); g.stroke();
    g.restore();
  }

  // 5. 有机柔边椭圆沙土跑道（无生硬框线，与草地柔和衔接！）
  const m = gridMetrics(lv, S.boardTilt);
  g.save(); g.translate(m.cx, m.cy); g.rotate(m.tilt);
  // 外草缘柔影
  traceScallopedRoundedRect(g, track.rx + 42, track.ry + 42, track.cr + 38, 6, 30);
  g.fillStyle = 'rgba(48,78,22,0.45)'; g.fill();
  // 暖沙土路主体
  traceScallopedRoundedRect(g, track.rx + 36, track.ry + 36, track.cr + 32, 5.5, 28);
  const dirtG = g.createLinearGradient(0, -track.ry - 36, 0, track.ry + 36);
  dirtG.addColorStop(0, S.trackCol1 || '#ccb47c');
  dirtG.addColorStop(0.55, S.trackCol2 || '#c2a76d');
  dirtG.addColorStop(1, '#b1945a');
  g.fillStyle = dirtG; g.fill();
  // 土路内层亮沙带 + 细腻沙粒
  g.save(); g.clip();
  traceScallopedRoundedRect(g, track.rx + 26, track.ry + 26, track.cr + 24, 4, 32);
  g.fillStyle = 'rgba(235,216,166,0.22)'; g.fill();
  g.fillStyle = 'rgba(138,104,52,0.16)';
  for (let i = 0; i < 110; i++) {
    const px = -340 + ((i * 197) % 680), py = -440 + ((i * 283) % 880);
    g.beginPath(); g.ellipse(px, py, 5 + (i % 7), 2.6 + (i % 3), (i % 5) * 0.4, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  g.restore();

  // 6. 右上角羊头木门拱门（粗木双柱 + 双皮带悬挂手绘羊头木牌）
  g.save(); g.translate(612, 294);
  // 门柱地面投影
  g.fillStyle = 'rgba(20,40,10,0.42)';
  g.beginPath(); g.ellipse(-66, 94, 24, 9, 0, 0, Math.PI * 2); g.ellipse(74, 114, 24, 9, 0, 0, Math.PI * 2); g.fill();
  // 左/右粗木门柱
  for (const [px, py0, ph] of [[-68, -104, 198], [72, -74, 188]]) {
    rr(g, px - 18, py0, 36, ph, 6); g.fillStyle = '#734420'; g.fill(); g.lineWidth = 4.5; g.strokeStyle = '#291407'; g.stroke();
    rr(g, px - 13, py0 + 6, 14, ph - 12, 3); g.fillStyle = '#a3683b'; g.fill();
    rr(g, px - 18, py0, 36, 14, 4); g.fillStyle = '#c48854'; g.fill(); g.stroke();
  }
  // 顶部弧木横梁
  g.strokeStyle = '#291407'; g.lineWidth = 28; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-88, -86); g.quadraticCurveTo(4, -120, 94, -56); g.stroke();
  g.strokeStyle = '#965f34'; g.lineWidth = 19; g.stroke();
  g.strokeStyle = '#ba8050'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(-84, -91); g.quadraticCurveTo(4, -124, 90, -61); g.stroke();
  // 双皮带吊环
  g.strokeStyle = '#291407'; g.lineWidth = 12;
  g.beginPath(); g.moveTo(-28, -94); g.lineTo(-28, -56); g.moveTo(34, -84); g.lineTo(34, -46); g.stroke();
  g.strokeStyle = '#5c361a'; g.lineWidth = 6; g.stroke();
  // 悬挂木牌
  g.save(); g.translate(4, -28); g.rotate(0.11);
  rr(g, -54, -36, 108, 74, 14); g.fillStyle = '#9c6c3c'; g.fill(); g.lineWidth = 4.5; g.strokeStyle = '#291407'; g.stroke();
  rr(g, -47, -29, 94, 60, 10); g.fillStyle = '#ba8854'; g.fill();
  // 牌上手绘萌羊头（放大饱满填充木牌 + 平滑有机羊毛云 + 垂耳 + 紧密白大眼 + 粉腮红）
  g.save(); g.translate(0, 1); g.scale(1.22, 1.22);
  traceFluffyCloud(g, 27, 22, 10, 4.6, 0.2, 2);
  g.fillStyle = '#faf8f2'; g.fill(); g.lineWidth = 3.2; g.strokeStyle = '#26211e'; g.stroke();
  g.save(); traceFluffyCloud(g, 26.5, 21.5, 10, 4.4, 0.2, 2); g.clip();
  g.fillStyle = '#d8d4c8'; g.beginPath(); g.ellipse(0, 18, 30, 14, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  // 垂耳
  g.fillStyle = '#363332'; g.strokeStyle = '#221e1c'; g.lineWidth = 2.4;
  g.beginPath(); g.ellipse(-20, 1, 7.5, 4.2, -0.5, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(20, 1, 7.5, 4.2, 0.5, 0, Math.PI * 2); g.fill(); g.stroke();
  // 黑脸
  g.beginPath(); g.ellipse(0, 5, 17, 14.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  // 蓬松额顶刘海
  g.fillStyle = '#fcfbf5'; g.strokeStyle = '#26211e'; g.lineWidth = 2.2;
  g.beginPath(); g.arc(-7, -8, 6.8, 0, Math.PI * 2); g.arc(0, -10, 7.4, 0, Math.PI * 2); g.arc(7, -8, 6.8, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(-7, -8, 6.8, 0.3, Math.PI * 1.15); g.stroke();
  g.beginPath(); g.arc(0, -10, 7.4, 0.2, Math.PI * 0.85); g.stroke();
  g.beginPath(); g.arc(7, -8, 6.8, -0.1, Math.PI * 0.8); g.stroke();
  // 腮红与紧密白大眼
  g.fillStyle = '#ec6a7a'; g.beginPath(); g.ellipse(-9.5, 9.5, 4.2, 2.5, 0, 0, Math.PI * 2); g.ellipse(9.5, 9.5, 4.2, 2.5, 0, 0, Math.PI * 2); g.fill();
  for (const [ex, px] of [[-5.2, -4.5], [5.2, 4.5]]) {
    g.fillStyle = '#fff'; g.strokeStyle = '#1a1715'; g.lineWidth = 1.6;
    g.beginPath(); g.ellipse(ex, 2.5, 5.2, 5.6, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#141210'; g.beginPath(); g.arc(px, 3, 2.3, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  g.restore();
  g.restore();

  // 7. 倾斜有机边缘棋盘格绿草地（低对比暖亮青绿，边缘柔和融入土路）
  g.save(); g.translate(m.cx, m.cy); g.rotate(m.tilt);
  const mw = m.gw + 34, mh = m.gh + 34;
  // 草地与土路交界深影
  traceScallopedRoundedRect(g, mw * 0.5 + 4, mh * 0.5 + 4, 44, 4.5, 24);
  g.fillStyle = 'rgba(72,96,26,0.52)'; g.fill();
  // 有机草地底
  traceScallopedRoundedRect(g, mw * 0.5, mh * 0.5, 42, 4.5, 24);
  g.fillStyle = S.grass1 || '#8ec240'; g.fill();
  g.save(); g.clip();
  const g1 = S.grass1 || '#91c543', g2 = S.grass2 || '#84b939';
  for (let r = 0; r < m.rows; r++) {
    for (let c = 0; c < m.cols; c++) {
      g.fillStyle = (r + c) % 2 === 0 ? g1 : g2;
      g.fillRect(-m.gw / 2 + c * m.cell, -m.gh / 2 + r * m.cell, m.cell + 0.6, m.cell + 0.6);
    }
  }
  // 柔和草地边缘暗角 + 中央暖光
  const vig = g.createRadialGradient(0, -40, 80, 0, 0, mh * 0.65);
  vig.addColorStop(0, 'rgba(255,255,200,0.09)');
  vig.addColorStop(0.78, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(42,74,14,0.22)');
  g.fillStyle = vig; g.fillRect(-mw / 2 - 10, -mh / 2 - 10, mw + 20, mh + 20);
  g.restore();
  g.restore();

  // 8. 底部深夜森绿灌木丛与道具栏柔暗衬底
  const botG = g.createLinearGradient(0, 1275, 0, 1600);
  botG.addColorStop(0, 'rgba(16,38,24,0)');
  botG.addColorStop(0.42, 'rgba(18,40,26,0.84)');
  botG.addColorStop(1, '#102418');
  g.fillStyle = botG; g.fillRect(0, 1275, 720, 325);
  // 两侧手绘嫩叶小灌木
  for (const [bx, by, sc, flip] of [[66, 1340, 1.15, 1], [148, 1372, 0.8, 1], [634, 1344, 1.1, -1], [558, 1378, 0.78, -1]]) {
    g.save(); g.translate(bx, by); g.scale(flip * sc, sc);
    g.fillStyle = '#1d3c1c';
    for (const [lx, ly, a] of [[-18, 2, -0.5], [0, -8, -0.1], [20, 2, 0.45]]) {
      g.beginPath(); g.ellipse(lx, ly, 18, 9, a, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#2d5928';
    for (const [lx, ly, a] of [[-16, -1, -0.5], [2, -10, -0.1], [18, -1, 0.45]]) {
      g.beginPath(); g.ellipse(lx, ly, 13, 6.5, a, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  g.restore();
}

// ---- 手绘 3/4 绒毛胖绵羊（圆润蓬松棉团 + 3/4 并排双大眼萌脸 + 额顶刘海 + 垂耳 + 4小短蹄） ----
export function sheepAsset(kind, dir, cell, S, fuse = 0) {
  const isH = dir === 'L' || dir === 'R';
  const k = ['shp8', kind, dir, Math.round(cell), fuse, S.sheepScale || 1].join('|');
  return memo(k, () => {
    const sc = S.sheepScale || 1;
    const len = cell * 1.94 * sc, wid = cell * 1.32 * sc;
    const bw = isH ? len : wid, bh = isH ? wid : len;
    const pad = 18;
    const W = Math.ceil(bw + pad * 2), H = Math.ceil(bh + pad * 2);
    return mk(W, H, g => {
      g.translate(W / 2, H / 2);
      const isBlack = kind === 'blackSheep';
      const woolTop = isBlack ? '#626670' : '#fdfcf7';
      const woolMid = isBlack ? '#4b4f59' : '#f3f1e9';
      const woolBot = isBlack ? '#32353d' : '#cecabf';
      const swirlCol = isBlack ? 'rgba(255,255,255,0.14)' : 'rgba(166,160,148,0.38)';
      const faceTop = isBlack ? '#282a30' : '#403d3c';
      const faceBot = isBlack ? '#17181c' : '#262322';
      const outline = '#36302a';

      // 柔和贴地投影
      g.fillStyle = 'rgba(42,72,14,0.34)';
      g.beginPath(); g.ellipse(2, bh * 0.25 + 6, bw * 0.44, bh * 0.34, 0, 0, Math.PI * 2); g.fill();

      // 统一蓬松圆润羊毛身（单轮廓 + 3层卡通 cel-shading + 柔和腹底弯月影 + 清淡手绘卷毛纹）
      const drawPlushBody = (rx, ry, lobes, seed, swirlPts) => {
        traceFluffyCloud(g, rx, ry, lobes, 3.8, 0.25, seed);
        g.fillStyle = woolMid; g.fill();
        // 内部体积感 cel-shading
        g.save();
        traceFluffyCloud(g, rx - 0.3, ry - 0.3, lobes, 3.6, 0.25, seed);
        g.clip();
        const bg = g.createRadialGradient(-rx * 0.25, -ry * 0.38, 3, 0, ry * 0.1, Math.max(rx, ry) * 1.25);
        bg.addColorStop(0, woolTop); bg.addColorStop(0.62, woolMid); bg.addColorStop(1, woolBot);
        g.fillStyle = bg; g.fillRect(-rx - 14, -ry - 14, (rx + 14) * 2, (ry + 14) * 2);
        // 腹底柔和弯月投影（营造饱满立体棉花糖体积感）
        g.fillStyle = isBlack ? 'rgba(18,20,25,0.34)' : 'rgba(168,164,152,0.30)';
        g.beginPath(); g.ellipse(rx * 0.04, ry * 0.88, rx * 1.02, ry * 0.48, 0, 0, Math.PI * 2); g.fill();
        // 清淡细腻羊毛卷纹（绝不杂乱抢眼）
        for (const [sx, sy, sr, lw] of swirlPts) drawWoolSwirl(g, sx, sy, sr, swirlCol, lw, 1.45);
        g.restore();
        // 统一细腻深棕外描边
        traceFluffyCloud(g, rx, ry, lobes, 3.8, 0.25, seed);
        g.lineWidth = 2.55; g.strokeStyle = outline; g.lineJoin = 'round'; g.stroke();
      };

      // 小短黑蹄绘制
      const drawHoof = (x, y, w, h, rot = 0) => {
        g.save(); g.translate(x, y); g.rotate(rot);
        rr(g, -w / 2, -h / 2, w, h, w * 0.45);
        g.fillStyle = '#33302e'; g.fill(); g.lineWidth = 2.1; g.strokeStyle = outline; g.stroke();
        g.restore();
      };

      if (isH) {
        const flipX = dir === 'L' ? -1 : 1;
        g.save(); g.scale(flipX, 1);
        const rx = len * 0.39, ry = wid * 0.39;

        // 4 只可爱小短黑蹄（贴腹底微外八，萌态十足）
        drawHoof(-rx * 0.56, ry * 0.78, 7.5, 10.5, 0.16);
        drawHoof(-rx * 0.26, ry * 0.86, 7.5, 10.5, 0.06);
        drawHoof(rx * 0.14,  ry * 0.85, 7.5, 10.5, -0.06);
        drawHoof(rx * 0.42,  ry * 0.78, 7.5, 10.5, -0.16);

        // 屁股可爱小白毛球尾巴（略靠中后上方）
        g.fillStyle = woolTop; g.strokeStyle = outline; g.lineWidth = 2.4;
        g.beginPath(); g.arc(-rx * 0.94, -ry * 0.08, ry * 0.23, 0, Math.PI * 2); g.fill(); g.stroke();

        // 圆润蓬松棉花糖身体
        g.save(); g.translate(-rx * 0.14, -2);
        drawPlushBody(rx * 0.85, ry * 0.88, 10, 1.3, [
          [-rx * 0.34, -ry * 0.22, ry * 0.30, 1.4],
          [rx * 0.08, -ry * 0.30, ry * 0.24, 1.3],
          [-rx * 0.12, ry * 0.24, ry * 0.25, 1.3],
        ]);
        g.restore();

        // 若是炸弹羊：背上鲜红 3 联 TNT 炸药束 + 飘动燃烧引信 + 白底蓝圈蓝字徽章
        if (kind === 'bomb') drawBombPack(g, -rx * 0.20, -4, ry * 0.84, fuse, flipX);

        // ---- 3/4 前下侧超萌黑脸（水平并排 3/4 双大白眼） ----
        const hx = rx * 0.58, hy = ry * 0.14;
        const fr = ry * 0.48;
        // 远侧小垂耳（探出头顶右后侧）
        g.fillStyle = faceTop; g.strokeStyle = outline; g.lineWidth = 2.3;
        g.beginPath(); g.ellipse(hx + fr * 0.42, hy - fr * 0.78, 7.5, 4.5, -0.65, 0, Math.PI * 2); g.fill(); g.stroke();
        // 近侧垂耳（自然下垂在脸左侧下方，贴近身体！）
        g.beginPath(); g.ellipse(hx - fr * 0.92, hy - fr * 0.26, 8.5, 4.8, 0.72, 0, Math.PI * 2); g.fill(); g.stroke();

        // 圆润 3/4 梨形炭黑小脸（带微渐变立体感）
        const fg = g.createRadialGradient(hx - 2, hy - 5, 2, hx, hy + 2, fr * 1.2);
        fg.addColorStop(0, faceTop); fg.addColorStop(1, faceBot);
        g.fillStyle = fg; g.strokeStyle = outline; g.lineWidth = 2.5;
        g.beginPath(); g.ellipse(hx, hy + 1, fr * 1.06, fr * 0.96, 0.14, 0, Math.PI * 2); g.fill(); g.stroke();

        // 粉嫩小腮红（藏在双眼外下角！）
        g.fillStyle = 'rgba(240,108,124,0.82)';
        g.beginPath(); g.ellipse(hx - fr * 0.48, hy + fr * 0.42, 3.8, 2.3, 0.1, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(hx + fr * 0.62, hy + fr * 0.30, 3.2, 2.0, -0.1, 0, Math.PI * 2); g.fill();

        // 紧密并排的 3/4 双大白眼（水平并排 OO！近眼略大、远眼略收，萌感拉满！）
        const eyes = [
          [hx - fr * 0.18, hy - fr * 0.04, fr * 0.36, fr * 0.40, 1.5, 0.9],
          [hx + fr * 0.46, hy - fr * 0.10, fr * 0.31, fr * 0.37, 1.4, 0.8],
        ];
        for (const [ex, ey, erx, ery, px, py] of eyes) {
          g.fillStyle = '#ffffff'; g.strokeStyle = '#1b1816'; g.lineWidth = 1.65;
          g.beginPath(); g.ellipse(ex, ey, erx, ery, 0.06, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = '#141210';
          g.beginPath(); g.arc(ex + px, ey + py, erx * 0.46, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#ffffff';
          g.beginPath(); g.arc(ex + px - 1.1, ey + py - 1.2, 1.1, 0, Math.PI * 2); g.fill();
        }

        // 额顶蓬松 3 瓣白毛刘海（柔柔压在眼睛上方，形成经典波浪发际线！）
        const bangs = [
          [hx - fr * 0.56, hy - fr * 0.68, fr * 0.42],
          [hx - fr * 0.02, hy - fr * 0.82, fr * 0.46],
          [hx + fr * 0.50, hy - fr * 0.70, fr * 0.38],
        ];
        g.fillStyle = outline;
        for (const [bx, by, br] of bangs) { g.beginPath(); g.arc(bx, by, br + 2.0, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = woolTop;
        for (const [bx, by, br] of bangs) { g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill(); }
        g.beginPath(); g.ellipse(hx - fr * 0.05, hy - fr * 0.76, fr * 0.65, fr * 0.30, -0.06, 0, Math.PI * 2); g.fill();
        g.restore();
      } else {
        const isDown = dir === 'D';
        const rx = wid * 0.39, ry = len * 0.39;
        if (isDown) {
          // 朝下(D)：顶部小毛球尾巴 + 圆胖梨身 + 底部正面超萌黑脸
          g.fillStyle = woolTop; g.strokeStyle = outline; g.lineWidth = 2.4;
          g.beginPath(); g.arc(0, -ry * 0.90, rx * 0.25, 0, Math.PI * 2); g.fill(); g.stroke();

          // 下方两只小黑蹄
          drawHoof(-rx * 0.44, ry * 0.80, 7.5, 11, 0.12);
          drawHoof(rx * 0.44,  ry * 0.80, 7.5, 11, -0.12);

          // 圆胖梨形羊毛身
          g.save(); g.translate(0, -ry * 0.12);
          drawPlushBody(rx * 0.93, ry * 0.84, 10, 2.7, [
            [-rx * 0.20, -ry * 0.18, rx * 0.32, 1.4],
            [rx * 0.22,  ry * 0.10, rx * 0.26, 1.3],
          ]);
          g.restore();
          if (kind === 'bomb') drawBombPack(g, 0, -ry * 0.18, rx * 0.84, fuse, 1);

          // 底部正面炭黑萌脸
          const hy = ry * 0.54, fr = rx * 0.50;
          g.fillStyle = faceTop; g.strokeStyle = outline; g.lineWidth = 2.3;
          g.beginPath(); g.ellipse(-fr * 1.18, hy - fr * 0.22, 8.5, 4.6, -0.45, 0, Math.PI * 2); g.fill(); g.stroke();
          g.beginPath(); g.ellipse(fr * 1.18,  hy - fr * 0.22, 8.5, 4.6,  0.45, 0, Math.PI * 2); g.fill(); g.stroke();

          const fg = g.createRadialGradient(0, hy - 4, 2, 0, hy + 2, fr * 1.2);
          fg.addColorStop(0, faceTop); fg.addColorStop(1, faceBot);
          g.fillStyle = fg; g.lineWidth = 2.5;
          g.beginPath(); g.ellipse(0, hy + 2, fr * 1.08, fr * 0.94, 0, 0, Math.PI * 2); g.fill(); g.stroke();

          // 粉腮红
          g.fillStyle = 'rgba(240,108,124,0.84)';
          g.beginPath(); g.ellipse(-fr * 0.58, hy + fr * 0.40, 3.8, 2.3, 0, 0, Math.PI * 2);
          g.ellipse(fr * 0.58, hy + fr * 0.40, 3.8, 2.3, 0, 0, Math.PI * 2); g.fill();

          // 紧密并排大白眼（向下看）
          for (const ex of [-fr * 0.35, fr * 0.35]) {
            g.fillStyle = '#ffffff'; g.strokeStyle = '#1b1816'; g.lineWidth = 1.65;
            g.beginPath(); g.ellipse(ex, hy, fr * 0.36, fr * 0.40, 0, 0, Math.PI * 2); g.fill(); g.stroke();
            g.fillStyle = '#141210'; g.beginPath(); g.arc(ex, hy + 2.2, fr * 0.17, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex - 1.1, hy + 0.8, 1.1, 0, Math.PI * 2); g.fill();
          }

          // 蓬松额顶 3 瓣白刘海
          const bangs = [[-fr * 0.52, hy - fr * 0.72, fr * 0.42], [0, hy - fr * 0.82, fr * 0.46], [fr * 0.52, hy - fr * 0.72, fr * 0.42]];
          g.fillStyle = outline;
          for (const [bx, by, br] of bangs) { g.beginPath(); g.arc(bx, by, br + 2.0, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = woolTop;
          for (const [bx, by, br] of bangs) { g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill(); }
          g.beginPath(); g.ellipse(0, hy - fr * 0.76, fr * 0.68, fr * 0.28, 0, 0, Math.PI * 2); g.fill();
        } else {
          // 朝上(U)：顶部炭黑后脑勺 + 两侧自然垂耳 + 圆胖背影羊毛身 + 屁股萌尾球 + 后蹄
          const hy = -ry * 0.68, fr = rx * 0.46;
          g.fillStyle = faceTop; g.strokeStyle = outline; g.lineWidth = 2.3;
          g.beginPath(); g.ellipse(-fr * 1.24, hy + fr * 0.28, 8.5, 4.6, -0.52, 0, Math.PI * 2); g.fill(); g.stroke();
          g.beginPath(); g.ellipse(fr * 1.24,  hy + fr * 0.28, 8.5, 4.6,  0.52, 0, Math.PI * 2); g.fill(); g.stroke();
          const fg = g.createRadialGradient(0, hy - 3, 2, 0, hy + 2, fr * 1.1);
          fg.addColorStop(0, faceTop); fg.addColorStop(1, faceBot);
          g.fillStyle = fg; g.lineWidth = 2.5;
          g.beginPath(); g.ellipse(0, hy, fr * 1.02, fr * 0.82, 0, 0, Math.PI * 2); g.fill(); g.stroke();

          // 底部两只小黑蹄
          drawHoof(-rx * 0.42, ry * 0.78, 7.5, 10.5, -0.10);
          drawHoof(rx * 0.42,  ry * 0.78, 7.5, 10.5,  0.10);

          // 圆胖背影身体（带标志性上背精致小卷毛！）
          g.save(); g.translate(0, ry * 0.08);
          drawPlushBody(rx * 0.93, ry * 0.84, 10, 4.1, [
            [-rx * 0.10, -ry * 0.34, rx * 0.34, 1.5],
            [rx * 0.20,  ry * 0.14, rx * 0.25, 1.3],
          ]);
          g.restore();

          if (kind === 'bomb') drawBombPack(g, 0, ry * 0.12, rx * 0.84, fuse, 1);

          // 屁股圆滚滚小毛球尾巴
          g.fillStyle = woolTop; g.strokeStyle = outline; g.lineWidth = 2.4;
          g.beginPath(); g.arc(0, ry * 0.88, rx * 0.26, 0, Math.PI * 2); g.fill(); g.stroke();
        }
      }
    });
  });
}

function drawBombPack(g, cx, cy, sz, fuse, flipX) {
  g.save(); g.translate(cx, cy);
  // 炸弹羊背负模块：饱满鲜红 3 联炸药捆 + 黑绑带 + 飘动火花引信 + 白底蓝圈蓝字数字
  const stickW = sz * 1.66, stickH = sz * 0.50;
  for (const dy of [-stickH * 0.72, 0, stickH * 0.72]) {
    rr(g, -stickW * 0.5, dy - stickH * 0.5, stickW, stickH, stickH * 0.48);
    const rg = g.createLinearGradient(0, dy - stickH * 0.5, 0, dy + stickH * 0.5);
    rg.addColorStop(0, '#ff594d'); rg.addColorStop(0.52, '#e01f1c'); rg.addColorStop(1, '#9c1010');
    g.fillStyle = rg; g.fill(); g.lineWidth = 2.3; g.strokeStyle = '#3b0909'; g.stroke();
  }
  // 两条紧箍黑绑带
  g.fillStyle = '#2d2624';
  rr(g, -stickW * 0.28, -stickH * 1.24, 6, stickH * 2.48, 2); g.fill();
  rr(g,  stickW * 0.22, -stickH * 1.24, 6, stickH * 2.48, 2); g.fill();
  // 尾端双股飘动燃烧引信 + 橙黄火花
  for (const [oy, tipY] of [[-6, -15], [5, 13]]) {
    g.strokeStyle = '#5c2808'; g.lineWidth = 4.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-stickW * 0.48, oy); g.quadraticCurveTo(-stickW * 0.78, oy + tipY * 0.35, -stickW * 0.90, tipY); g.stroke();
    g.strokeStyle = '#ff9d2e'; g.lineWidth = 2.3; g.stroke();
    g.fillStyle = '#fff57a'; g.beginPath(); g.arc(-stickW * 0.90, tipY, 4.8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ff4b1a'; g.beginPath(); g.arc(-stickW * 0.90, tipY, 2.4, 0, Math.PI * 2); g.fill();
  }
  if (fuse > 0) {
    g.save(); g.scale(flipX, 1);
    const col = fuse <= 1 ? '#e52b25' : '#1b7be8';
    g.beginPath(); g.arc(0, 0, 14.5, 0, Math.PI * 2);
    g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 3.4; g.strokeStyle = col; g.stroke();
    g.font = `900 18px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = col; g.fillText(String(fuse), 0, 1);
    g.restore();
  }
  g.restore();
}

// ---- 超萌 1×1 直立 3/4 奶油小黄鸡（站立双小橘爪 + 头顶小呆毛 + 展翅 + 紧密大眼 + 小菱形橘嘴） ----
export function chickAsset(dir, cell, S) {
  const k = ['chk6', dir, Math.round(cell), S.sheepScale || 1].join('|');
  return memo(k, () => {
    const r = cell * 0.36 * (S.sheepScale || 1);
    const W = Math.ceil(r * 2.5 + 24), H = Math.ceil(r * 2.5 + 24);
    return mk(W, H, g => {
      g.translate(W / 2, H / 2 + 1);
      const out = '#472f10';
      // 柔和地面影
      g.fillStyle = 'rgba(42,72,14,0.34)';
      g.beginPath(); g.ellipse(0, r * 0.92, r * 0.92, r * 0.44, 0, 0, Math.PI * 2); g.fill();

      // 两只可爱橘色小脚丫（始终直立在底部！）
      g.strokeStyle = '#de6e12'; g.lineWidth = 2.6; g.lineCap = 'round';
      for (const fx of [-r * 0.34, r * 0.34]) {
        g.beginPath();
        g.moveTo(fx, r * 0.68); g.lineTo(fx, r * 1.04);
        g.moveTo(fx, r * 0.98); g.lineTo(fx - 3.6, r * 1.08);
        g.moveTo(fx, r * 0.98); g.lineTo(fx + 3.6, r * 1.08);
        g.stroke();
      }

      // 两侧扑棱翘起的奶油黄小翅膀
      g.fillStyle = '#f5cc45'; g.strokeStyle = out; g.lineWidth = 2.3; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-r * 0.78, -r * 0.05); g.quadraticCurveTo(-r * 1.44, -r * 0.38, -r * 1.24, r * 0.28); g.quadraticCurveTo(-r * 0.96, r * 0.46, -r * 0.74, r * 0.34); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(r * 0.78, -r * 0.05); g.quadraticCurveTo(r * 1.44, -r * 0.38, r * 1.24, r * 0.28); g.quadraticCurveTo(r * 0.96, r * 0.46, r * 0.74, r * 0.34); g.closePath(); g.fill(); g.stroke();

      // 头顶两簇萌萌呆毛 + 圆胖奶油黄蛋形身体
      const bg = g.createRadialGradient(-r * 0.22, -r * 0.30, 2, 0, r * 0.1, r * 1.2);
      bg.addColorStop(0, '#fff9bd'); bg.addColorStop(0.58, '#ffe364'); bg.addColorStop(1, '#dfa728');
      g.fillStyle = bg; g.strokeStyle = out; g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(-r * 0.22, -r * 0.88);
      g.quadraticCurveTo(-r * 0.34, -r * 1.32, -r * 0.02, -r * 1.06);
      g.quadraticCurveTo(r * 0.16, -r * 1.34, r * 0.24, -r * 0.88);
      g.bezierCurveTo(r * 0.92, -r * 0.76, r * 1.04, r * 0.78, 0, r * 0.86);
      g.bezierCurveTo(-r * 1.04, r * 0.78, -r * 0.92, -r * 0.76, -r * 0.22, -r * 0.88);
      g.closePath(); g.fill(); g.stroke();

      // 腹底柔和暖金阴影
      g.fillStyle = 'rgba(205,134,20,0.28)';
      g.beginPath(); g.ellipse(0, r * 0.56, r * 0.68, r * 0.24, 0, 0, Math.PI * 2); g.fill();

      if (dir === 'U') {
        // 朝上：超萌后背小尾羽 + 略微探头向上看的眼角提示方向
        g.fillStyle = '#f2c138'; g.strokeStyle = out; g.lineWidth = 2;
        g.beginPath(); g.moveTo(-r * 0.28, r * 0.62); g.lineTo(0, r * 0.28); g.lineTo(r * 0.28, r * 0.62); g.closePath(); g.fill(); g.stroke();
        // 头顶小橘嘴朝上微微探出
        g.fillStyle = '#ff7d1c'; g.strokeStyle = out; g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(-r * 0.24, -r * 0.86); g.lineTo(0, -r * 1.30); g.lineTo(r * 0.24, -r * 0.86); g.closePath(); g.fill(); g.stroke();
      } else {
        const dx = dir === 'L' ? -r * 0.24 : dir === 'R' ? r * 0.24 : 0;
        const dy = dir === 'D' ? r * 0.08 : 0;
        const pxOff = dir === 'L' ? -1.8 : dir === 'R' ? 1.8 : 0;
        const pyOff = dir === 'D' ? 1.6 : 0.4;
        // 粉橘萌腮红
        g.fillStyle = 'rgba(245,120,96,0.68)';
        g.beginPath(); g.ellipse(dx - r * 0.46, dy + r * 0.18, 3.2, 2.0, 0, 0, Math.PI * 2);
        g.ellipse(dx + r * 0.46, dy + r * 0.18, 3.2, 2.0, 0, 0, Math.PI * 2); g.fill();
        // 紧密可爱的双大白眼
        for (const ex of [-r * 0.26, r * 0.26]) {
          g.fillStyle = '#ffffff'; g.strokeStyle = out; g.lineWidth = 1.5;
          g.beginPath(); g.ellipse(dx + ex, dy - r * 0.10, r * 0.24, r * 0.27, 0, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = '#1f1408'; g.beginPath(); g.arc(dx + ex + pxOff, dy - r * 0.10 + pyOff, r * 0.11, 0, Math.PI * 2); g.fill();
        }
        // 中央迷你菱形小橘嘴（绝不再画巨型侧尖嘴！）
        g.fillStyle = '#ff7d1c'; g.strokeStyle = out; g.lineWidth = 1.7;
        g.beginPath();
        g.moveTo(dx + (dir === 'L' ? -r * 0.34 : dir === 'R' ? r * 0.34 : 0), dy + r * 0.10);
        g.lineTo(dx - r * 0.18, dy + r * 0.12);
        g.lineTo(dx, dy + r * 0.34);
        g.lineTo(dx + r * 0.18, dy + r * 0.12);
        g.closePath(); g.fill(); g.stroke();
      }
    });
  });
}

// ---- 卡通狼群（狂野红领巾大灰狼 Boss + 胖保安制服黑甲狼 + 矿灯红领巾棕毛侦察狼） ----
export function wolfAsset(variant, facingLeft = true, flash = false) {
  const k = ['wolf7', variant, facingLeft ? 'L' : 'R', flash ? 'F' : ''].join('|');
  return memo(k, () => {
    const isBoss = variant === 'boss';
    const W = isBoss ? 136 : 108, H = isBoss ? 136 : 108;
    return mk(W, H, g => {
      g.translate(W / 2, H / 2 + 8);
      g.scale(1.26, 1.26);
      if (!facingLeft) g.scale(-1, 1);
      const out = '#1f1b18';

      if (isBoss) {
        // ---- BOSS 大灰狼（前倾狂奔 + 锯齿腮毛 + 巨大重叠亮黄疯眼 + 长嘴吐舌锯齿牙 + 飘扬红领巾） ----
        const r = 25;
        // 投影
        g.fillStyle = 'rgba(42,32,12,0.34)'; g.beginPath(); g.ellipse(2, r * 1.12, r * 1.18, r * 0.42, 0, 0, Math.PI * 2); g.fill();
        // 锯齿蓬松灰狼尾
        g.fillStyle = '#79808c'; g.strokeStyle = out; g.lineWidth = 2.8; g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(r * 0.56, r * 0.42); g.lineTo(r * 1.16, r * 0.10); g.lineTo(r * 1.02, r * 0.34);
        g.lineTo(r * 1.24, r * 0.44); g.lineTo(r * 0.94, r * 0.64); g.lineTo(r * 0.58, r * 0.62);
        g.closePath(); g.fill(); g.stroke();
        // 狂奔四肢（深灰爪腿）
        g.fillStyle = '#4e545e';
        g.save(); g.translate(-r * 0.48, r * 0.78); g.rotate(0.45); rr(g, -6, -8, 12, 18, 5); g.fill(); g.stroke(); g.restore();
        g.save(); g.translate(r * 0.40,  r * 0.76); g.rotate(-0.48); rr(g, -6, -8, 12, 18, 5); g.fill(); g.stroke(); g.restore();
        // 粗壮灰毛身体 + 浅灰肚皮
        const bg = g.createLinearGradient(0, -r * 0.1, 0, r * 0.95);
        bg.addColorStop(0, '#7c828f'); bg.addColorStop(1, '#555b66');
        g.fillStyle = bg; g.beginPath(); g.ellipse(r * 0.04, r * 0.38, r * 0.78, r * 0.64, -0.15, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#c8ced6'; g.beginPath(); g.ellipse(-r * 0.14, r * 0.48, r * 0.36, r * 0.34, 0, 0, Math.PI * 2); g.fill();
        // 飘扬鲜红领巾（双叉飘带！）
        g.fillStyle = '#e03338'; g.strokeStyle = out; g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(-r * 0.56, r * 0.04); g.quadraticCurveTo(0, r * 0.40, r * 0.66, r * 0.02);
        g.lineTo(r * 1.18, r * 0.14); g.lineTo(r * 0.92, r * 0.30); g.lineTo(r * 1.10, r * 0.44);
        g.lineTo(r * 0.54, r * 0.34); g.quadraticCurveTo(-r * 0.08, r * 0.62, -r * 0.60, r * 0.28);
        g.closePath(); g.fill(); g.stroke();
        // 两只尖竖大狼耳（含深色耳蜗）
        for (const [x0, y0, tx, ty, x2, y2] of [[-r * 0.44, -r * 0.64, -r * 0.66, -r * 1.42, -r * 0.04, -r * 0.84], [r * 0.08, -r * 0.72, r * 0.36, -r * 1.46, r * 0.58, -r * 0.62]]) {
          g.fillStyle = '#7e8592'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(tx, ty); g.lineTo(x2, y2); g.closePath(); g.fill(); g.stroke();
          g.fillStyle = '#474c56'; g.beginPath(); g.moveTo((x0 + tx) * 0.5, (y0 + ty) * 0.52); g.lineTo(tx * 0.92, ty * 0.88); g.lineTo((x2 + tx) * 0.52, (y2 + ty) * 0.52); g.closePath(); g.fill();
        }
        // 锯齿颊毛狼头
        const hg = g.createLinearGradient(0, -r * 0.95, 0, r * 0.20);
        hg.addColorStop(0, '#969da8'); hg.addColorStop(1, '#6c727e');
        g.fillStyle = hg;
        g.beginPath();
        g.moveTo(-r * 0.64, -r * 0.48);
        g.quadraticCurveTo(-r * 0.38, -r * 0.96, r * 0.36, -r * 0.84);
        g.lineTo(r * 0.74, -r * 0.60); g.lineTo(r * 0.56, -r * 0.40);
        g.lineTo(r * 0.94, -r * 0.30); g.lineTo(r * 0.66, -r * 0.08);
        g.lineTo(r * 0.88, r * 0.08);  g.quadraticCurveTo(r * 0.20, r * 0.28, -r * 0.52, r * 0.14);
        g.closePath(); g.fill(); g.stroke();
        // 长凸浅灰吻部 + 锯齿露齿大嘴 + 标志性垂挂粉红舌头！
        g.fillStyle = '#eaedf2'; g.beginPath(); g.ellipse(-r * 0.54, -r * 0.14, r * 0.56, r * 0.34, -0.06, 0, Math.PI * 2); g.fill(); g.stroke();
        // 嘴腔与锯齿白尖牙
        g.fillStyle = '#4a1820';
        g.beginPath(); g.moveTo(-r * 0.92, -r * 0.02); g.quadraticCurveTo(-r * 0.54, r * 0.14, -r * 0.14, -r * 0.02);
        g.quadraticCurveTo(-r * 0.46, r * 0.32, -r * 0.86, r * 0.14); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#ffffff';
        for (const tx of [-r * 0.78, -r * 0.58, -r * 0.38]) {
          g.beginPath(); g.moveTo(tx, 0); g.lineTo(tx + 4, 8); g.lineTo(tx + 8, 0); g.closePath(); g.fill();
        }
        // 滑稽垂出的粉红舌头
        g.fillStyle = '#f26680'; g.strokeStyle = out; g.lineWidth = 2;
        g.beginPath(); g.ellipse(-r * 0.24, r * 0.20, 6.5, 9.5, -0.35, 0, Math.PI * 2); g.fill(); g.stroke();
        // 亮黑大鼻头
        g.fillStyle = '#181615'; g.beginPath(); g.ellipse(-r * 1.02, -r * 0.22, r * 0.18, r * 0.14, -0.1, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.arc(-r * 1.06, -r * 0.26, 2.2, 0, Math.PI * 2); g.fill();
        // 超级显眼的重叠大亮黄圆眼（O_O 狂野喜剧神态！）
        for (const [ex, ey, erx, ery] of [[-r * 0.46, -r * 0.46, r * 0.28, r * 0.33], [-r * 0.02, -r * 0.48, r * 0.31, r * 0.36]]) {
          g.fillStyle = '#ffef4d'; g.strokeStyle = out; g.lineWidth = 2.5;
          g.beginPath(); g.ellipse(ex, ey, erx, ery, 0, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = '#141210'; g.beginPath(); g.arc(ex - 1.5, ey + 0.5, erx * 0.30, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex - 3.0, ey - 2.0, 1.8, 0, Math.PI * 2); g.fill();
        }
        // 压眼粗黑怒眉
        g.strokeStyle = out; g.lineWidth = 3.2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-r * 0.72, -r * 0.78); g.lineTo(-r * 0.24, -r * 0.68); g.lineTo(r * 0.26, -r * 0.84); g.stroke();
      } else if (variant === 'armored') {
        // ---- 黑甲保安制服狼（圆滚滚深灰保安服 + 白领口 + 黑腰带金扣 + 大檐警帽金徽 + 亮黄瞪眼） ----
        const r = 20;
        g.fillStyle = 'rgba(42,32,12,0.34)'; g.beginPath(); g.ellipse(0, r * 1.12, r * 1.06, r * 0.42, 0, 0, Math.PI * 2); g.fill();
        // 短尾巴与小短脚
        g.fillStyle = '#5a616e'; g.strokeStyle = out; g.lineWidth = 2.5;
        g.beginPath(); g.ellipse(r * 0.84, r * 0.58, r * 0.34, r * 0.18, -0.35, 0, Math.PI * 2); g.fill(); g.stroke();
        for (const lx of [-r * 0.36, r * 0.34]) { rr(g, lx - 4.5, r * 0.74, 9, 10, 4); g.fill(); g.stroke(); }
        // 圆滚滚深炭灰保安制服身
        const ug = g.createLinearGradient(0, -r * 0.05, 0, r * 0.98);
        ug.addColorStop(0, '#4a515e'); ug.addColorStop(1, '#2b303a');
        g.fillStyle = ug; g.beginPath(); g.ellipse(0, r * 0.42, r * 0.92, r * 0.72, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        // 两侧呆萌小手袖
        g.fillStyle = '#3d4350';
        g.beginPath(); g.ellipse(-r * 0.86, r * 0.42, r * 0.24, r * 0.36, 0.32, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(r * 0.86,  r * 0.42, r * 0.24, r * 0.36, -0.32, 0, Math.PI * 2); g.fill(); g.stroke();
        // 白衬衣 V 领 + 小红领带/扣
        g.fillStyle = '#eef2f7'; g.beginPath(); g.moveTo(-r * 0.28, r * 0.04); g.lineTo(r * 0.12, r * 0.04); g.lineTo(-r * 0.08, r * 0.32); g.closePath(); g.fill();
        // 黑色宽腰带 + 闪亮方形金扣
        g.strokeStyle = '#181c22'; g.lineWidth = 5;
        g.beginPath(); g.moveTo(-r * 0.84, r * 0.58); g.quadraticCurveTo(0, r * 0.74, r * 0.84, r * 0.58); g.stroke();
        rr(g, -r * 0.28, r * 0.50, r * 0.38, r * 0.28, 3); g.fillStyle = '#ffd84d'; g.fill(); g.lineWidth = 2; g.strokeStyle = out; g.stroke();
        // 狼头 + 蓬松浅灰腮毛 + 尖耳
        g.fillStyle = '#7c8391'; g.strokeStyle = out; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(-r * 0.56, -r * 0.58); g.lineTo(-r * 0.74, -r * 1.24); g.lineTo(-r * 0.18, -r * 0.82); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(r * 0.24, -r * 0.68); g.lineTo(r * 0.56, -r * 1.24); g.lineTo(r * 0.68, -r * 0.52); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#858c99'; g.beginPath(); g.ellipse(r * 0.04, -r * 0.28, r * 0.78, r * 0.64, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        // 白灰圆吻部 + 小黑鼻 + 抿嘴笑
        g.fillStyle = '#eef0f4'; g.beginPath(); g.ellipse(-r * 0.36, -r * 0.04, r * 0.56, r * 0.34, -0.04, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#181615'; g.beginPath(); g.arc(-r * 0.84, -r * 0.14, r * 0.15, 0, Math.PI * 2); g.fill();
        g.strokeStyle = out; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-r * 0.64, r * 0.08); g.quadraticCurveTo(-r * 0.36, r * 0.18, -r * 0.12, r * 0.06); g.stroke();
        // 巨大紧密亮黄眼
        for (const [ex, er] of [[-r * 0.44, r * 0.28], [r * 0.04, r * 0.30]]) {
          g.fillStyle = '#ffef4d'; g.strokeStyle = out; g.lineWidth = 2.2;
          g.beginPath(); g.arc(ex, -r * 0.40, er, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = '#141210'; g.beginPath(); g.arc(ex - 1.5, -r * 0.40, er * 0.32, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - 3.0, -r * 0.48, 1.5, 0, Math.PI * 2); g.fill();
        }
        // 深蓝大檐警帽 + 金色徽章
        g.fillStyle = '#2d333f'; g.strokeStyle = out; g.lineWidth = 2.4;
        g.beginPath(); g.ellipse(-r * 0.16, -r * 0.78, r * 0.58, r * 0.18, -0.14, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(r * 0.04, -r * 0.94, r * 0.56, r * 0.28, -0.06, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#ffe052'; g.beginPath(); g.arc(-r * 0.12, -r * 0.92, r * 0.15, 0, Math.PI * 2); g.fill();
      } else {
        // ---- 棕毛矿灯侦察狼（暖金棕毛 + 白绒大腮帮 + 鲜红三角领巾 + 亮黄矿灯帽 + 咧嘴笑） ----
        const r = 20;
        g.fillStyle = 'rgba(42,32,12,0.34)'; g.beginPath(); g.ellipse(0, r * 1.12, r * 1.04, r * 0.42, 0, 0, Math.PI * 2); g.fill();
        // 卷翘白尖金棕狼尾
        g.fillStyle = '#d99138'; g.strokeStyle = out; g.lineWidth = 2.4;
        g.beginPath(); g.ellipse(r * 0.88, r * 0.48, r * 0.38, r * 0.22, -0.5, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#fff3d4'; g.beginPath(); g.arc(r * 1.08, r * 0.34, r * 0.14, 0, Math.PI * 2); g.fill();
        // 小短棕脚
        g.fillStyle = '#8a5218';
        for (const lx of [-r * 0.34, r * 0.34]) { rr(g, lx - 4.5, r * 0.74, 9, 10, 4); g.fill(); g.stroke(); }
        // 圆胖金棕身 + 奶油白肚皮
        const bg = g.createLinearGradient(0, -r * 0.05, 0, r * 0.95);
        bg.addColorStop(0, '#e39c40'); bg.addColorStop(1, '#b86d1e');
        g.fillStyle = bg; g.beginPath(); g.ellipse(0, r * 0.44, r * 0.88, r * 0.68, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#fff2d0'; g.beginPath(); g.ellipse(-r * 0.08, r * 0.56, r * 0.56, r * 0.42, 0, 0, Math.PI * 2); g.fill();
        // 胸前鲜红三角领巾
        g.fillStyle = '#dc3e38'; g.strokeStyle = out; g.lineWidth = 2.3;
        g.beginPath(); g.moveTo(-r * 0.62, r * 0.08); g.lineTo(r * 0.56, r * 0.08); g.lineTo(-r * 0.04, r * 0.58); g.closePath(); g.fill(); g.stroke();
        // 尖竖棕狼耳
        g.fillStyle = '#d99138';
        g.beginPath(); g.moveTo(-r * 0.56, -r * 0.58); g.lineTo(-r * 0.74, -r * 1.24); g.lineTo(-r * 0.16, -r * 0.80); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(r * 0.22, -r * 0.66); g.lineTo(r * 0.58, -r * 1.24); g.lineTo(r * 0.70, -r * 0.52); g.closePath(); g.fill(); g.stroke();
        // 金棕圆头 + 蓬松奶油白腮帮毛（柴犬般超萌！）
        g.fillStyle = '#e0983d'; g.beginPath(); g.ellipse(0, -r * 0.28, r * 0.80, r * 0.64, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#fff5db'; g.beginPath(); g.ellipse(-r * 0.10, -r * 0.04, r * 0.74, r * 0.36, 0, 0, Math.PI * 2); g.fill();
        // 开心露舌笑嘴 + 小黑鼻
        g.fillStyle = '#f06278'; g.strokeStyle = out; g.lineWidth = 1.8;
        g.beginPath(); g.ellipse(-r * 0.26, r * 0.12, 5.5, 4.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#1a1614'; g.beginPath(); g.arc(-r * 0.58, -r * 0.12, r * 0.15, 0, Math.PI * 2); g.fill();
        // 巨大紧密亮黄圆眼
        for (const [ex, er] of [[-r * 0.42, r * 0.28], [r * 0.10, r * 0.29]]) {
          g.fillStyle = '#ffef4d'; g.strokeStyle = out; g.lineWidth = 2.2;
          g.beginPath(); g.arc(ex, -r * 0.40, er, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = '#141210'; g.beginPath(); g.arc(ex - 1.5, -r * 0.40, er * 0.32, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - 2.8, -r * 0.48, 1.5, 0, Math.PI * 2); g.fill();
        }
        // 深橄榄棕矿工帽 + 发光亮黄圆矿灯
        g.fillStyle = '#473c2e'; g.strokeStyle = out; g.lineWidth = 2.4;
        g.beginPath(); g.ellipse(0, -r * 0.88, r * 0.58, r * 0.30, -0.05, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#fff266'; g.strokeStyle = '#6b480a'; g.lineWidth = 1.8;
        g.beginPath(); g.arc(-r * 0.10, -r * 0.90, r * 0.21, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(-r * 0.14, -r * 0.94, r * 0.08, 0, Math.PI * 2); g.fill();
      }
      if (flash) {
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = 'rgba(255,255,235,0.68)';
        g.fillRect(-W / 2, -H / 2, W, H);
      }
    });
  });
}

// ---- 左侧土路 TNT 红炸药按钮 ----
export function trackTntAsset(count) {
  return memo('tnt2|' + count, () => mk(96, 96, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = 'rgba(0,0,0,0.34)'; g.beginPath(); g.arc(cx, cy + 5, 38, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fffcf0'; g.strokeStyle = '#2d2216'; g.lineWidth = 4;
    g.beginPath(); g.arc(cx, cy, 37, 0, Math.PI * 2); g.fill(); g.stroke();
    g.save(); g.translate(cx, cy + 3); g.rotate(0.45);
    for (const dx of [-10, 0, 10]) {
      rr(g, dx - 6, -20, 12, 42, 4); g.fillStyle = '#e52c26'; g.fill(); g.lineWidth = 2.4; g.strokeStyle = '#4f0c0a'; g.stroke();
    }
    g.fillStyle = '#242020'; g.fillRect(-17, -7, 34, 6); g.fillRect(-17, 6, 34, 6);
    g.strokeStyle = '#ffdf4d'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -20); g.quadraticCurveTo(6, -31, 15, -28); g.stroke();
    g.fillStyle = '#fff378'; g.beginPath(); g.arc(15, -28, 6.5, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = '#ffffff'; g.strokeStyle = '#1859a8'; g.lineWidth = 2.6;
    g.beginPath(); g.arc(cx - 4, cy - 12, 13.5, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#238cf5'; g.beginPath(); g.arc(cx - 4, cy - 12, 10.5, 0, Math.PI * 2); g.fill();
    g.font = `800 16px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff'; g.fillText(String(count), cx - 4, cy - 11);
  }));
}

// ---- 战斗特效素材 ----
// 1. 浓密绵软白色棉云尘团（不再是零星小圆点！）
export function dustAsset() {
  return memo('dust3', () => mk(56, 56, (g, w, h) => {
    const gr = g.createRadialGradient(28, 26, 4, 28, 28, 25);
    gr.addColorStop(0, 'rgba(255,253,246,0.96)');
    gr.addColorStop(0.65, 'rgba(244,240,228,0.82)');
    gr.addColorStop(1, 'rgba(235,228,210,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(28, 28, 16, 0, Math.PI * 2);
    g.arc(18, 30, 12, 0, Math.PI * 2);
    g.arc(38, 30, 12, 0, Math.PI * 2);
    g.arc(24, 20, 11, 0, Math.PI * 2);
    g.arc(34, 21, 10, 0, Math.PI * 2);
    g.fill();
  }));
}
// 2. 漫画锐利黄白冲撞火花斩击
export function hitStarAsset() {
  return memo('hitstar3', () => mk(92, 92, (g, w, h) => {
    g.translate(w / 2, h / 2);
    // 外层亮黄尖刺光芒
    const spikes = [[0,-42],[9,-14],[34,-26],[16,-6],[42,4],[14,12],[26,34],[6,16],[-6,38],[-12,12],[-36,20],[-14,2],[-34,-18],[-10,-12]];
    g.beginPath();
    spikes.forEach(([x, y], i) => i === 0 ? g.moveTo(x, y) : g.lineTo(x, y));
    g.closePath();
    const gr = g.createRadialGradient(0, 0, 4, 0, 0, 42);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#fff05c'); gr.addColorStop(1, '#ff9c14');
    g.fillStyle = gr; g.fill();
    // 中心纯白闪核
    g.fillStyle = '#ffffff';
    g.beginPath();
    spikes.forEach(([x, y], i) => i === 0 ? g.moveTo(x * 0.52, y * 0.52) : g.lineTo(x * 0.52, y * 0.52));
    g.closePath(); g.fill();
  }));
}
// 3. 冲锋弯月白金冲击波弧
export function shockArcAsset() {
  return memo('shockarc', () => mk(76, 76, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.strokeStyle = 'rgba(255,252,225,0.92)'; g.lineWidth = 6.5; g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, 28, -1.05, 1.05); g.stroke();
    g.strokeStyle = 'rgba(255,220,90,0.65)'; g.lineWidth = 3;
    g.beginPath(); g.arc(-3, 0, 32, -0.85, 0.85); g.stroke();
  }));
}
export function explosionAsset() {
  return memo('boom2', () => mk(160, 160, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.beginPath();
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9, r = i % 2 === 0 ? 74 : 38;
      if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    const gr = g.createRadialGradient(0, 0, 10, 0, 0, 74);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#ffdf4d'); gr.addColorStop(0.75, '#ff6d1c'); gr.addColorStop(1, '#c91c12');
    g.fillStyle = gr; g.fill(); g.lineWidth = 4; g.strokeStyle = '#5c0e08'; g.stroke();
  }));
}
export function dizzyAsset() {
  return memo('dizzy2', () => mk(56, 26, (g, w, h) => {
    g.fillStyle = '#ffe84d'; g.strokeStyle = '#633804'; g.lineWidth = 1.8;
    for (const [sx, sy, sc] of [[11, 14, 0.9], [28, 9, 1.1], [45, 14, 0.9]]) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5, r = (i % 2 ? 3 : 7.5) * sc;
        if (i === 0) g.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); else g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      }
      g.closePath(); g.fill(); g.stroke();
    }
  }));
}
export function sparkle4Asset() {
  return memo('spk4', () => mk(46, 46, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.fillStyle = '#fffef2';
    g.beginPath();
    g.moveTo(0, -20); g.quadraticCurveTo(2, -2, 20, 0); g.quadraticCurveTo(2, 2, 0, 20);
    g.quadraticCurveTo(-2, 2, -20, 0); g.quadraticCurveTo(-2, -2, 0, -20); g.closePath();
    g.fill();
  }));
}

// ---- 文本与顶部 HUD ----
export function textAsset(str, o = {}) {
  const size = o.size || 38, fill = o.fill || '#fff', stroke = o.stroke === undefined ? '#161412' : o.stroke, sw = o.sw ?? size * 0.16, shadow = o.shadow ?? true;
  const key = ['txt2', str, size, fill, stroke, sw, shadow, o.grad || ''].join('|');
  return memo(key, () => {
    const m = getMeasureCtx(); m.font = `800 ${size}px ${FONT}`;
    const tw = Math.ceil(m.measureText(str).width + sw * 2 + 14), th = Math.ceil(size * 1.48 + sw * 2 + 10);
    return mk(tw, th, (g, w, h) => {
      g.font = `800 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const cy = h / 2 + size * 0.04;
      if (shadow) {
        g.fillStyle = 'rgba(0,0,0,.36)';
        if (stroke && sw) { g.strokeStyle = 'rgba(0,0,0,.36)'; g.lineWidth = sw * 2; g.strokeText(str, w / 2, cy + size * 0.08); }
        g.fillText(str, w / 2, cy + size * 0.08);
      }
      if (stroke && sw) { g.strokeStyle = stroke; g.lineWidth = sw * 2; g.strokeText(str, w / 2, cy); }
      if (o.grad) {
        const gr = g.createLinearGradient(0, cy - size * 0.5, 0, cy + size * 0.5);
        gr.addColorStop(0, o.grad[0]); gr.addColorStop(1, o.grad[1]); g.fillStyle = gr;
      } else g.fillStyle = fill;
      g.fillText(str, w / 2, cy);
    });
  });
}

export function gearBtnAsset() {
  return memo('gear3', () => mk(78, 78, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#4e5d73'; g.strokeStyle = '#121826'; g.lineWidth = 4;
    g.beginPath(); g.arc(cx, cy, 33, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#9aa8bd'; g.beginPath(); g.arc(cx, cy, 28, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1c2433'; g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f5f8ff';
    for (let i = 0; i < 8; i++) {
      g.save(); g.translate(cx, cy); g.rotate(i * Math.PI / 4);
      rr(g, -4.5, -20, 9, 9, 2); g.fill();
      g.restore();
    }
    g.beginPath(); g.arc(cx, cy, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1c2433'; g.beginPath(); g.arc(cx, cy, 6.5, 0, Math.PI * 2); g.fill();
  }));
}

export function wechatCapsuleAsset() {
  return memo('wxcap_s2', () => mk(168, 56, (g, w, h) => {
    rr(g, 2, 2, w - 4, h - 4, 26); g.fillStyle = 'rgba(220,232,255,0.42)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.34)'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = 'rgba(20,28,50,0.22)'; g.beginPath(); g.moveTo(w / 2, 14); g.lineTo(w / 2, h - 14); g.stroke();
    g.fillStyle = '#182038';
    g.beginPath(); g.arc(40, h / 2, 3.8, 0, Math.PI * 2); g.arc(54, h / 2, 5.5, 0, Math.PI * 2); g.arc(68, h / 2, 3.8, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#182038'; g.lineWidth = 3; g.beginPath(); g.arc(124, h / 2, 12, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#182038'; g.beginPath(); g.arc(124, h / 2, 4.8, 0, Math.PI * 2); g.fill();
  }));
}

// ---- 底部 4 枚暖金圆角羊羊道具卡（整只萌羊破框探出顶部 + 4小短蹄 + 腮红/眩晕螺旋眼/黑白双羊/问号羊 + 粗黑边白字叠压底边） ----
export const BOOSTER = { w: 146, h: 162 };
export function boosterBtnAsset(kind, label, active = false) {
  return memo(`sbst6|${kind}|${label}|${active}`, () => mk(BOOSTER.w + 22, BOOSTER.h + 18, (g, w, h) => {
    const x0 = 11, y0 = 54, bw = BOOSTER.w, bh = 98;
    // 底部暖橙投影
    rr(g, x0, y0 + 7, bw, bh, 22); g.fillStyle = active ? '#1e6e18' : '#c97212'; g.fill();
    // 柔金渐变压纹卡面
    const gr = g.createLinearGradient(0, y0, 0, y0 + bh);
    if (active) { gr.addColorStop(0, '#a6ff82'); gr.addColorStop(1, '#36b830'); }
    else { gr.addColorStop(0, '#fff4a3'); gr.addColorStop(0.55, '#ffd44c'); gr.addColorStop(1, '#f5a11d'); }
    rr(g, x0, y0, bw, bh, 22); g.fillStyle = gr; g.fill();
    // 顶部柔和亮面高光
    g.fillStyle = 'rgba(255,255,255,0.46)'; rr(g, x0 + 10, y0 + 5, bw - 20, 18, 9); g.fill();

    // 破框大气探出顶部的超萌手绘全身小羊插画
    const cx = w / 2, cy = 74;
    const drawIconSheep = (sx, sy, sc, opt = {}) => {
      g.save(); g.translate(sx, sy); g.scale(sc, sc);
      if (opt.rot) g.rotate(opt.rot);
      const isDk = !!opt.dark;
      const woolTop = isDk ? '#6a6f7a' : '#fdfcf7';
      const woolMid = isDk ? '#525660' : '#f2f0e8';
      const woolBot = isDk ? '#393d45' : '#cfcbc0';
      const out = '#26211e';
      // 4只可爱小短黑蹄
      g.fillStyle = '#33302e'; g.strokeStyle = out; g.lineWidth = 2.6;
      for (const [lx, ly, lr] of [[-18, 22, 0.2], [-6, 25, 0.08], [10, 24, -0.08], [21, 20, -0.2]]) {
        g.save(); g.translate(lx, ly); g.rotate(lr);
        rr(g, -4.5, -6, 9, 13, 4); g.fill(); g.stroke();
        g.restore();
      }
      // 蓬松圆润羊毛身（单条连续平滑云边 + cel-shading！）
      traceFluffyCloud(g, 30, 24, 10, 4.8, 0.2, isDk ? 3.2 : 1.7);
      g.fillStyle = woolMid; g.fill();
      g.save(); traceFluffyCloud(g, 29.5, 23.5, 10, 4.6, 0.2, isDk ? 3.2 : 1.7); g.clip();
      const bg = g.createRadialGradient(-8, -10, 3, 0, 4, 38);
      bg.addColorStop(0, woolTop); bg.addColorStop(0.66, woolMid); bg.addColorStop(1, woolBot);
      g.fillStyle = bg; g.fillRect(-40, -34, 80, 68);
      drawWoolSwirl(g, 8, -14, 7.5, isDk ? 'rgba(255,255,255,0.22)' : 'rgba(165,160,148,0.68)', 1.7);
      g.restore();
      traceFluffyCloud(g, 30, 24, 10, 4.8, 0.2, isDk ? 3.2 : 1.7);
      g.lineWidth = 3.2; g.strokeStyle = out; g.stroke();

      // 3/4 萌黑脸（偏左下方微歪）
      const fx = opt.faceX ?? -4, fy = 6;
      g.fillStyle = '#363332'; g.strokeStyle = out; g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(fx - 19, fy - 2, 8, 4.4, -0.45, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(fx + 19, fy - 2, 8, 4.4,  0.45, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(fx, fy + 2, 17, 15, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // 粉腮红
      g.fillStyle = '#ef6578';
      g.beginPath(); g.ellipse(fx - 10, fy + 8, 4.6, 2.7, 0, 0, Math.PI * 2);
      g.ellipse(fx + 10, fy + 8, 4.6, 2.7, 0, 0, Math.PI * 2); g.fill();
      // 紧密大眼（正常 / 晕眩蚊香眼）
      for (const [ex, px] of [[fx - 5.5, fx - 4.6], [fx + 5.5, fx + 4.6]]) {
        g.fillStyle = '#ffffff'; g.strokeStyle = out; g.lineWidth = 1.8;
        g.beginPath(); g.ellipse(ex, fy, 5.8, 6.4, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        if (opt.dizzy) {
          drawWoolSwirl(g, ex, fy, 3.8, '#1a1715', 1.6);
        } else {
          g.fillStyle = '#141210'; g.beginPath(); g.arc(px, fy + 0.5, 2.5, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(px - 1, fy - 1, 1.0, 0, Math.PI * 2); g.fill();
        }
      }
      // 额顶三瓣小白刘海
      const bangs = [[fx - 9, fy - 12, 6.8], [fx, fy - 14, 7.6], [fx + 9, fy - 12, 6.8]];
      g.fillStyle = out; for (const [bx, by, br] of bangs) { g.beginPath(); g.arc(bx, by, br + 2, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = woolTop; for (const [bx, by, br] of bangs) { g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill(); }
      g.beginPath(); g.ellipse(fx, fy - 13, 12, 5, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    };

    if (kind === 'remove') {
      drawIconSheep(cx - 4, cy - 2, 1.44, { faceX: -5 });
      // 右下跳跃动感短线
      g.strokeStyle = '#ffffff'; g.lineWidth = 3.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx + 46, cy + 12); g.lineTo(cx + 55, cy + 5); g.moveTo(cx + 50, cy + 22); g.lineTo(cx + 58, cy + 17); g.stroke();
    } else if (kind === 'shuffle') {
      // 白色回旋动态箭头 + 左上小翻滚羊 + 右下大晕眼羊
      g.strokeStyle = '#ffffff'; g.lineWidth = 4.6; g.lineCap = 'round';
      g.beginPath(); g.arc(cx - 2, cy - 2, 50, -2.3, -0.75); g.stroke();
      g.beginPath(); g.arc(cx - 2, cy - 2, 50, 0.85, 2.35); g.stroke();
      drawIconSheep(cx - 38, cy - 14, 0.74, { rot: -0.35, faceX: 0 });
      drawIconSheep(cx + 18, cy + 4, 1.18, { dizzy: true, faceX: -4 });
    } else if (kind === 'flip') {
      drawIconSheep(cx - 34, cy - 4, 0.94, { dark: true, faceX: -5 });
      drawIconSheep(cx + 18, cy + 4, 1.24, { faceX: -4 });
    } else {
      drawIconSheep(cx, cy + 2, 1.32, { faceX: -2 });
      g.font = `900 28px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      for (const [qx, qy, rot] of [[cx - 50, cy - 26, -0.32], [cx - 34, cy - 48, -0.16], [cx + 44, cy - 30, 0.28], [cx + 54, cy - 2, 0.42]]) {
        g.save(); g.translate(qx, qy); g.rotate(rot);
        g.lineWidth = 6.5; g.strokeStyle = '#ffffff'; g.strokeText('?', 0, 0);
        g.fillStyle = '#261e16'; g.fillText('?', 0, 0);
        g.restore();
      }
    }

    // 粗黑边白字稳稳叠压在卡底边
    g.font = `800 38px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 8.5; g.strokeStyle = '#2d1c0c'; g.strokeText(label, cx, y0 + bh - 4);
    g.fillStyle = '#ffffff'; g.fillText(label, cx, y0 + bh - 4);
  }));
}

export function tipAsset(str) {
  return memo('tip_s2|' + str, () => {
    const m = getMeasureCtx(); m.font = `800 23px ${FONT}`;
    const tw = Math.min(650, Math.ceil(m.measureText(str).width) + 52), th = 48;
    return mk(tw, th + 6, (g, w, h) => {
      rr(g, 0, 3, w, th, 24); g.fillStyle = 'rgba(0,0,0,.28)'; g.fill();
      rr(g, 0, 0, w, th, 24); g.fillStyle = '#28366e'; g.fill();
      rr(g, 3, 3, w - 6, th - 6, 21); g.fillStyle = '#fffbe8'; g.fill();
      g.font = `800 23px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#263466';
      g.fillText(str, w / 2, th / 2 + 1, w - 28);
    });
  });
}

// ---- 「胜利」聚光灯欢呼绵羊结算页 ----
export const MODAL = { w: 660, h: 1260 };
export function winModalAsset(S, coins = 25, progressPct = 67) {
  const key = ['winS7', S.winTitle, S.winNextBtn, coins, progressPct].join('|');
  return memo(key, () => mk(MODAL.w, MODAL.h, (g, w, h) => {
    const cx = w / 2;
    // 1. 顶部金色舞台聚光灯束
    const beam = g.createLinearGradient(0, 0, 0, h * 0.88);
    beam.addColorStop(0, 'rgba(255,226,120,0.46)');
    beam.addColorStop(0.55, 'rgba(255,214,88,0.32)');
    beam.addColorStop(1, 'rgba(255,214,88,0)');
    g.fillStyle = beam;
    g.beginPath(); g.moveTo(cx - 140, 0); g.lineTo(cx + 140, 0); g.lineTo(cx + 286, h * 0.86); g.lineTo(cx - 286, h * 0.86); g.closePath(); g.fill();

    // 2. 红丝带横幅 + 立体厚金字「胜利」
    g.fillStyle = '#9e1932'; g.strokeStyle = '#3d0914'; g.lineWidth = 4.5;
    g.beginPath(); g.moveTo(46, 212); g.lineTo(148, 212); g.lineTo(148, 294); g.lineTo(46, 294); g.lineTo(78, 253); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(w - 46, 212); g.lineTo(w - 148, 212); g.lineTo(w - 148, 294); g.lineTo(w - 46, 294); g.lineTo(w - 78, 253); g.closePath(); g.fill(); g.stroke();
    const rg = g.createLinearGradient(0, 186, 0, 286); rg.addColorStop(0, '#f54f68'); rg.addColorStop(1, '#c72643');
    rr(g, 114, 188, w - 228, 94, 18); g.fillStyle = rg; g.fill(); g.stroke();
    g.font = `800 112px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 15; g.strokeStyle = '#4a1b06'; g.strokeText(S.winTitle || '胜利', cx, 196);
    const tg = g.createLinearGradient(0, 130, 0, 248); tg.addColorStop(0, '#fffc9e'); tg.addColorStop(0.55, '#ffc92e'); tg.addColorStop(1, '#e87a0c');
    g.fillStyle = tg; g.fillText(S.winTitle || '胜利', cx, 196);

    // 3. 中央举手欢呼大黑脸绵羊（大梨形黑脸 + 高云发顶@旋涡卷毛 + 肩部外展举臂 + A字站立双腿 + 欣喜仰望大眼）
    g.save(); g.translate(cx, 570);
    const ink = '#14171a';
    const spot = g.createRadialGradient(0, 15, 20, 0, 15, 220);
    spot.addColorStop(0, 'rgba(255,232,115,0.54)'); spot.addColorStop(1, 'rgba(255,232,115,0)');
    g.fillStyle = spot; g.beginPath(); g.arc(0, 15, 220, 0, Math.PI * 2); g.fill();
    // 脚底聚光灯柔影
    g.fillStyle = 'rgba(26,18,6,0.38)'; g.beginPath(); g.ellipse(0, 196, 118, 22, 0, 0, Math.PI * 2); g.fill();

    // A字稳健站立深炭灰双腿（带微弱内高光和圆蹄）
    for (const s of [-1, 1]) {
      g.save(); g.scale(s, 1);
      g.fillStyle = '#333940'; g.strokeStyle = ink; g.lineWidth = 6.5; g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(28, 96); g.lineTo(66, 92); g.lineTo(82, 182);
      g.quadraticCurveTo(64, 202, 42, 186); g.closePath();
      g.fill(); g.stroke();
      // 腿部高光与黑蹄线
      g.fillStyle = 'rgba(130,145,160,0.22)';
      g.beginPath(); g.moveTo(40, 102); g.lineTo(54, 100); g.lineTo(64, 174); g.lineTo(52, 176); g.closePath(); g.fill();
      g.strokeStyle = ink; g.lineWidth = 4;
      g.beginPath(); g.moveTo(44, 176); g.quadraticCurveTo(62, 184, 79, 174); g.stroke();
      g.restore();
    }

    // 从羊毛肩部向外敞开欢呼的双臂
    for (const s of [-1, 1]) {
      g.save(); g.scale(s, 1);
      g.fillStyle = '#333940'; g.strokeStyle = ink; g.lineWidth = 6.5; g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(76, 48);
      g.bezierCurveTo(136, 36, 178, -2, 174, -36);
      g.bezierCurveTo(170, -52, 146, -50, 138, -32);
      g.bezierCurveTo(132, -8, 104, 14, 68, 16);
      g.closePath(); g.fill(); g.stroke();
      // 手臂柔和边光
      g.strokeStyle = 'rgba(140,155,172,0.32)'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(88, 30); g.quadraticCurveTo(140, 12, 158, -28); g.stroke();
      g.restore();
    }

    // 蓬松暖白梨形羊毛躯干（单条有机大云朵轮廓 + 柔和蓝灰底部阴影 + 精细内卷毛弧）
    g.save(); g.translate(0, 56);
    traceFluffyCloud(g, 92, 84, 12, 14, 0.15, 2.3);
    g.fillStyle = '#f8fafc'; g.fill();
    g.save(); traceFluffyCloud(g, 91, 83, 12, 13.5, 0.15, 2.3); g.clip();
    const bodyG = g.createRadialGradient(-24, -36, 12, 0, 12, 126);
    bodyG.addColorStop(0, '#ffffff'); bodyG.addColorStop(0.68, '#f1f5f9'); bodyG.addColorStop(1, '#cfd9e3');
    g.fillStyle = bodyG; g.fillRect(-130, -120, 260, 240);
    // 细腻手绘卷毛线条
    g.strokeStyle = 'rgba(176,188,200,0.68)'; g.lineWidth = 3.2; g.lineCap = 'round';
    for (const [cx0, cy0, r0, a0, a1] of [[-46, 8, 22, 0.3, 2.4], [42, 12, 24, 0.5, 2.6], [-18, 44, 20, 0.1, 2.2], [22, 52, 18, 0.4, 2.4], [0, -10, 24, 0.4, 2.1]]) {
      g.beginPath(); g.arc(cx0, cy0, r0, a0, a1); g.stroke();
    }
    g.restore();
    traceFluffyCloud(g, 92, 84, 12, 14, 0.15, 2.3);
    g.lineWidth = 6.5; g.strokeStyle = ink; g.stroke();
    g.restore();

    // 两侧细长自然下垂的弯弯炭黑大耳朵（从头顶两侧顺滑垂下，带灰蓝内耳廓！）
    for (const s of [-1, 1]) {
      g.save(); g.scale(s, 1);
      g.fillStyle = '#333940'; g.strokeStyle = ink; g.lineWidth = 6.5; g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(64, -104);
      g.bezierCurveTo(118, -106, 144, -68, 132, -46);
      g.bezierCurveTo(122, -32, 92, -46, 68, -70);
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#4e5660';
      g.beginPath(); g.moveTo(76, -92); g.bezierCurveTo(106, -92, 122, -68, 114, -56); g.bezierCurveTo(104, -50, 86, -64, 74, -76); g.closePath(); g.fill();
      g.restore();
    }

    // 超大极具辨识度的梨形炭黑萌脸（上微收、下颊饱满圆润，占整体近一半！）
    const headG = g.createRadialGradient(-20, -108, 12, 0, -68, 118);
    headG.addColorStop(0, '#444b54'); headG.addColorStop(0.55, '#30353c'); headG.addColorStop(1, '#1e2227');
    g.fillStyle = headG; g.strokeStyle = ink; g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(0, -148);
    g.bezierCurveTo(72, -148, 92, -96, 86, -54);
    g.bezierCurveTo(80, -10, 44, 8, 0, 8);
    g.bezierCurveTo(-44, 8, -80, -10, -86, -54);
    g.bezierCurveTo(-92, -96, -72, -148, 0, -148);
    g.closePath(); g.fill(); g.stroke();

    // 巨大饱满的欢喜仰望亮白大椭圆眼（左眼左上看、右眼右上看）
    for (const [ex, ey, erx, ery, tilt, px, py] of [
      [-33, -92, 32, 35, -0.14, -41, -106],
      [ 33, -92, 32, 35,  0.14,  43, -104],
    ]) {
      g.fillStyle = '#ffffff'; g.strokeStyle = ink; g.lineWidth = 5.5;
      g.beginPath(); g.ellipse(ex, ey, erx, ery, tilt, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#121417';
      g.beginPath(); g.arc(px, py, 12, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(px - 3.5, py - 4, 3.8, 0, Math.PI * 2); g.fill();
    }

    // 超显眼大粉红腮红（紧贴双眼外下缘！）+ 可爱 Y 字小笑嘴
    g.fillStyle = '#f2576b';
    g.beginPath(); g.ellipse(-58, -48, 24, 14, 0.14, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse( 58, -48, 24, 14, -0.14, 0, Math.PI * 2); g.fill();
    g.strokeStyle = ink; g.lineWidth = 5.2; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-14, -34); g.quadraticCurveTo(0, -22, 14, -34);
    g.moveTo(0, -27); g.lineTo(0, -8);
    g.stroke();

    // 高耸蓬松白毛云团发顶（柔柔压在双眼正上方，形成超可爱刘海弧 + 粗黑 @ 漩涡卷毛！）
    g.save(); g.translate(0, -138);
    const traceHair = () => {
      g.beginPath();
      g.moveTo(-82, 14);
      g.bezierCurveTo(-110, -8, -94, -48, -60, -48);
      g.bezierCurveTo(-52, -78, -12, -92, 14, -72);
      g.bezierCurveTo(42, -88, 76, -66, 72, -36);
      g.bezierCurveTo(106, -26, 104, 10, 78, 18);
      g.bezierCurveTo(58, 34, 34, 24, 24, 12);
      g.bezierCurveTo(10, 26, -14, 26, -26, 12);
      g.bezierCurveTo(-42, 28, -66, 28, -82, 14);
      g.closePath();
    };
    traceHair(); g.fillStyle = '#ffffff'; g.fill();
    g.save(); traceHair(); g.clip();
    const hg2 = g.createLinearGradient(0, -86, 0, 28);
    hg2.addColorStop(0, '#ffffff'); hg2.addColorStop(0.72, '#f3f7fa'); hg2.addColorStop(1, '#d5e0eb');
    g.fillStyle = hg2; g.fillRect(-115, -96, 230, 136);
    // 淡蓝庆典小纸屑亮点
    g.fillStyle = '#8ad3ff'; g.beginPath(); g.moveTo(20, -28); g.lineTo(36, -22); g.lineTo(30, -6); g.lineTo(14, -12); g.closePath(); g.fill();
    g.restore();
    traceHair(); g.lineWidth = 6.5; g.strokeStyle = ink; g.stroke();
    // 额顶标志性粗黑 @ 漩涡大卷毛！
    drawWoolSwirl(g, -4, -48, 22, ink, 4.8, 2.55);
    g.restore();
    g.restore();

    // 聚光灯内的白色四角星耀闪光
    const spk = sparkle4Asset();
    g.drawImage(spk.canvas, 76, 330, 56, 56);
    g.drawImage(spk.canvas, w - 122, 420, 36, 36);

    // 4. 进度条
    g.font = `800 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6.5; g.strokeStyle = '#1c1814';
    const subTxt = `再过 1 关解锁 新动物（+${coins} 金币）`;
    g.strokeText(subTxt, cx, 894); g.fillStyle = '#fff5cc'; g.fillText(subTxt, cx, 894);
    rr(g, 92, 930, w - 184, 42, 21); g.fillStyle = '#24201c'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#ffffff'; g.stroke();
    const fillW = Math.max(40, (w - 196) * (progressPct / 100));
    const pg = g.createLinearGradient(0, 936, 0, 966); pg.addColorStop(0, '#ffe366'); pg.addColorStop(1, '#eb8614');
    rr(g, 98, 936, fillW, 30, 15); g.fillStyle = pg; g.fill();
    g.font = `800 24px ${FONT}`; g.lineWidth = 4.5; g.strokeStyle = '#3b1e06'; g.strokeText(`${progressPct}%`, cx, 952); g.fillStyle = '#fff'; g.fillText(`${progressPct}%`, cx, 952);

    // 5. 底部三按钮
    const drawBtn = (x, y, bw, bh, c1, c2, bd, txt, icon) => {
      rr(g, x, y + 8, bw, bh, 22); g.fillStyle = bd; g.fill();
      const bg2 = g.createLinearGradient(0, y, 0, y + bh); bg2.addColorStop(0, c1); bg2.addColorStop(1, c2);
      rr(g, x, y, bw, bh, 22); g.fillStyle = bg2; g.fill(); g.lineWidth = 4; g.strokeStyle = bd; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.34)'; rr(g, x + 12, y + 6, bw - 24, 16, 8); g.fill();
      if (icon === 'home') {
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + bw / 2, y + 18); g.lineTo(x + bw / 2 + 24, y + 40); g.lineTo(x + bw / 2 + 16, y + 40); g.lineTo(x + bw / 2 + 16, y + 60); g.lineTo(x + bw / 2 - 16, y + 60); g.lineTo(x + bw / 2 - 16, y + 40); g.lineTo(x + bw / 2 - 24, y + 40); g.closePath(); g.fill();
      } else if (icon === 'share') {
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + bw / 2 + 22, y + 36); g.lineTo(x + bw / 2 + 2, y + 20); g.lineTo(x + bw / 2 + 2, y + 30); g.quadraticCurveTo(x + bw / 2 - 20, y + 32, x + bw / 2 - 22, y + 56); g.quadraticCurveTo(x + bw / 2 - 10, y + 44, x + bw / 2 + 2, y + 44); g.lineTo(x + bw / 2 + 2, y + 54); g.closePath(); g.fill();
      }
      g.font = `800 ${icon ? 24 : 44}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = icon ? 5.5 : 8; g.strokeStyle = bd;
      const ty = icon ? y + bh - 12 : y + bh / 2 + 2;
      g.strokeText(txt, x + bw / 2, ty); g.fillStyle = '#fff'; g.fillText(txt, x + bw / 2, ty);
    };
    drawBtn(46,  1026, 114, 96, '#58c4ff', '#1c7de0', '#124687', '回到主页', 'home');
    drawBtn(184, 1020, 292, 104, '#6cf261', '#22b832', '#12691c', S.winNextBtn || '下一关', null);
    drawBtn(500, 1026, 114, 96, '#58c4ff', '#1c7de0', '#124687', '分享', 'share');
  }));
}

export function failModalAsset(S) {
  return memo(`failS2|${S.failTitle}|${S.failBtn}`, () => mk(540, 440, (g, w, h) => {
    const cx = w / 2;
    rr(g, 16, 16, w - 32, h - 32, 24); g.fillStyle = '#33427a'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#141c3d'; g.stroke();
    rr(g, 34, 34, w - 68, h - 68, 18); g.fillStyle = '#f8f6eb'; g.fill();
    rr(g, 90, 48, w - 180, 74, 16); g.fillStyle = '#e03c36'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#5c0e0b'; g.stroke();
    g.font = `800 42px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 6; g.strokeStyle = '#4d0a08'; g.strokeText(S.failTitle || '狼群包围了！', cx, 86); g.fillStyle = '#fff'; g.fillText(S.failTitle || '狼群包围了！', cx, 86);
    g.font = `700 28px ${FONT}`; g.fillStyle = '#354524'; g.fillText('加快放羊撞退狼群，再试一次吧！', cx, 200);
    rr(g, 130, 290, w - 260, 80, 20); g.fillStyle = '#1b6e22'; g.fill();
    const bg2 = g.createLinearGradient(0, 284, 0, 364); bg2.addColorStop(0, '#72f060'); bg2.addColorStop(1, '#28b336');
    rr(g, 130, 284, w - 260, 80, 20); g.fillStyle = bg2; g.fill(); g.lineWidth = 3.5; g.strokeStyle = '#14521a'; g.stroke();
    g.font = `800 36px ${FONT}`; g.lineWidth = 6; g.strokeStyle = '#14521a'; g.strokeText(S.failBtn || '重新挑战', cx, 325); g.fillStyle = '#fff'; g.fillText(S.failBtn || '重新挑战', cx, 325);
  }));
}

export function endBtnAsset(bw, bh, color, label) {
  return memo(['endbtn', bw, bh, color, label].join('|'), () => mk(bw, bh, (g, w, h) => {
    rr(g, 0, 8, w, h - 8, 28); g.fillStyle = shade(color, -0.35); g.fill();
    rr(g, 0, 0, w, h - 8, 28); g.fillStyle = color; g.fill();
    g.font = `800 ${Math.round(h * 0.42)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.lineJoin = 'round';
    g.strokeStyle = '#134a1a'; g.strokeText(label, w / 2, h * 0.46); g.fillStyle = '#fff'; g.fillText(label, w / 2, h * 0.46);
  }));
}

export function confettiAsset(col) { return memo('conf|' + col, () => mk(16, 10, (g, w, h) => { rr(g, 0, 0, w, h, 1.5); g.fillStyle = col; g.fill(); })); }
export function ribbonAsset(col) {
  return memo('rib|' + col, () => mk(14, 72, (g, w, h) => {
    g.strokeStyle = col; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w / 2, 4); g.bezierCurveTo(w, h * 0.35, 0, h * 0.65, w / 2, h - 4); g.stroke();
  }));
}
export function sparkAsset(col) {
  return memo('spk|' + col, () => mk(24, 24, (g, w, h) => {
    g.translate(12, 12); g.fillStyle = col; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 3 : 11; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill();
  }));
}
