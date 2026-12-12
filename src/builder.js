// 羊群突围 · 工作室级可视化关卡搭建器
// 支持草地动物摆盘 + 外圈土路小怪波次可视化搭建（点击选怪/画笔放怪/类型与血量精调/波次预设/实时可解性验证）
import {
  LEVELS, CUSTOM, CUSTOM_DRAFT_N, DIRS, WOLF_VARIANTS, defaultWolfWave,
  buildLevel, validateCustom, fixDeadlocksCustom, animalCells,
} from './core.js';
import * as ART from './art.js';
import { FONT } from './fonts.js';

const LS_KEY = 'sheepEscapeTool.customLevels.v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cloneDef = d => JSON.parse(JSON.stringify(d));
const DIR_CYCLE = ['R', 'D', 'L', 'U'];
const DIR_LBL = { R: '向右 →', L: '向左 ←', D: '向下 ↓', U: '向上 ↑' };
const KIND_LBL = { sheep: '小白羊', chick: '小黄鸡', bomb: '炸弹羊', blackSheep: '黑羊先锋' };
const WOLF_TOOL_MAP = { wolf_boss: 'boss', wolf_armored: 'armored', wolf_brown: 'brown' };

export function loadCustomLibrary() {
  try {
    const arr = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
    if (Array.isArray(arr)) CUSTOM.list = arr;
  } catch (e) {}
}
export function saveCustomLibrary() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(CUSTOM.list)); } catch (e) {}
}

function injectStyles() {
  if (document.getElementById('se-builder-css')) return;
  const st = document.createElement('style');
  st.id = 'se-builder-css';
  st.textContent = `
#se-ov{position:fixed;inset:0;z-index:50;background:rgba(12,18,40,.72);backdrop-filter:blur(5px);display:none;align-items:center;justify-content:center;padding:12px}
#se-ov.open{display:flex}
#se-box{width:min(1240px,97vw);height:min(93vh,900px);background:linear-gradient(#f8f7ed,#e9eed8);border:4px solid #485e2a;border-radius:20px;box-shadow:0 12px 48px rgba(0,0,0,.55);display:flex;flex-direction:column;overflow:hidden;color:#2b3618;font:13px/1.4 "Microsoft YaHei","PingFang SC",sans-serif}
.se-top{display:flex;align-items:center;gap:10px;padding:8px 14px;background:linear-gradient(#344482,#202a59);color:#fff;border-bottom:3px solid #131938}
.se-top h2{margin:0;font-size:17px;font-weight:800;white-space:nowrap}
.se-top input.se-name{width:170px;background:#fff;color:#2b3618;border:2px solid #131938;border-radius:10px;padding:3px 8px;font:inherit;font-weight:800}
.se-top .sp{flex:1}
.se-ribbon{display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:6px 12px;background:#e4edd0;border-bottom:2px solid #b8c98a}
.se-tool{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:10px;border:2px solid #789444;background:#fffdf7;color:#2b3618;font-weight:800;font-size:12px;cursor:pointer;text-shadow:none}
.se-tool:hover{background:#f2f8e3}
.se-tool.on{background:linear-gradient(#ffe066,#eb8c1a);color:#fff;border-color:#7a4006;text-shadow:0 1px 0 rgba(0,0,0,.35)}
.se-tool.wolf{border-color:#5a6585;background:#f4f6fc;color:#222c4a}
.se-tool.wolf.on{background:linear-gradient(#ff8668,#d93829);color:#fff;border-color:#6b150e}
.se-tool kbd{font:700 10px monospace;padding:0 4px;border-radius:4px;background:rgba(0,0,0,.1);color:inherit}
.se-sep{width:2px;height:22px;background:#b8c98a;margin:0 2px}
.se-body{flex:1;min-height:0;display:flex;overflow:hidden}
.se-left{flex:1 1 60%;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px 12px;background:#d6e2bd;position:relative}
.se-cbar{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px;width:100%;justify-content:center}
#se-canvas{height:calc(100% - 42px);max-height:730px;max-width:100%;border-radius:14px;border:4px solid #485e2a;background:#c5ae74;cursor:crosshair;touch-action:none;box-shadow:0 6px 20px rgba(0,0,0,.22)}
.se-right{width:392px;flex:none;display:flex;flex-direction:column;border-left:3px solid #b8c98a;background:#f8f7ed}
.se-tabs{display:flex;background:#e4edd0;border-bottom:2px solid #b8c98a}
.se-tab{flex:1;padding:8px 3px;border:none;border-bottom:3px solid transparent;border-radius:0;background:transparent;color:#4a5e28;font-weight:800;font-size:12px;cursor:pointer;text-shadow:none}
.se-tab.on{background:#fffdf7;color:#223010;border-bottom-color:#eb8c1a}
.se-pane{flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:8px}
.se-card{background:#fffdf7;border:2px solid #c5d69b;border-radius:12px;padding:8px 10px}
.se-card h4{margin:0 0 6px;font-size:12px;color:#354d1b;display:flex;align-items:center;justify-content:space-between;gap:6px}
.se-row{display:flex;align-items:center;gap:6px;margin:4px 0}
.se-row label{flex:0 0 92px;font-size:12px;font-weight:700;color:#354a1d}
.se-row input[type=range]{flex:1;min-width:60px}
.se-row input[type=number],.se-row select{flex:1;min-width:0;padding:3px 6px;border:2px solid #8ea362;border-radius:8px;font:inherit;font-weight:700;background:#fff;color:#2b3618}
.se-grid2{display:grid;grid-template-columns:1fr 1fr;gap:5px}
.se-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.se-grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.se-pills{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.se-btn{font:inherit;font-weight:800;font-size:12px;color:#fff;background:linear-gradient(#566fb8,#344787);border:2px solid #1c2854;border-bottom-width:4px;border-radius:10px;padding:4px 9px;cursor:pointer;white-space:nowrap;text-shadow:0 1px 0 rgba(0,0,0,.35)}
.se-btn.sm{padding:3px 7px;font-size:11px}
.se-btn.xs{padding:1px 5px;font-size:11px;border-bottom-width:2px;border-radius:6px}
.se-btn.green{background:linear-gradient(#7be053,#3ca42c);border-color:#206116}
.se-btn.blue{background:linear-gradient(#64baff,#2c7bd9);border-color:#194e94}
.se-btn.orange{background:linear-gradient(#ffd159,#eb8c1a);border-color:#914c09}
.se-btn.red{background:linear-gradient(#ff7878,#d63636);border-color:#8a1d1d}
.se-btn.ghost{background:#f2f6df;color:#354d1b;border-color:#8ea362;text-shadow:none}
.se-foot{display:flex;align-items:center;gap:8px;padding:7px 12px;background:#e4edd0;border-top:3px solid #b8c98a;font-size:12px;font-weight:700}
.se-badge{padding:2px 8px;border-radius:10px;font-weight:800;font-size:11px}
.se-badge.ok{background:#d7f5c8;color:#1d6b18;border:1px solid #6ac458}
.se-badge.err{background:#ffd9d6;color:#9c1a14;border:1px solid #e66b63}
.se-lib-item{display:flex;align-items:center;gap:5px;padding:5px 7px;border-radius:8px;background:#f5f9e6;border:1px solid #c5d69b;margin-top:4px;font-size:12px}
.se-wlist{max-height:250px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;padding-right:2px}
.se-wrow{display:flex;align-items:center;gap:4px;padding:4px 6px;border-radius:8px;background:#f5f9e6;border:2px solid #d5e2b5;cursor:pointer;font-size:11px}
.se-wrow.sel{background:#fff3cf;border-color:#eb8c1a}
.se-wrow .idx{width:24px;font-weight:800;color:#4a5e28;flex:none}
.se-wrow .tag{font-size:10px;padding:0 4px;border-radius:5px;font-weight:800;flex:none}
.se-wrow .tag.on{background:#d7f5c8;color:#1d6b18}
.se-wrow .tag.wait{background:#e4e8f5;color:#3a4a78}
.se-wrow select{padding:2px 3px;font-size:11px;border:1.5px solid #8ea362;border-radius:6px;background:#fff;font-weight:700;color:#2b3618;flex:1;min-width:68px}
.se-wrow input[type=number]{width:54px;padding:2px 4px;font-size:11px;border:1.5px solid #8ea362;border-radius:6px;background:#fff;font-weight:800;color:#2b3618;text-align:center}
`;
  document.head.appendChild(st);
}

const h = (tag, props, ...ch) => {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el[k] = v;
    else if (v != null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of ch.flat()) if (c != null && c !== false) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
};

export function createBuilder(app) {
  injectStyles();
  loadCustomLibrary();

  let ov = null, canvas = null, ctx = null;
  let ribbonEl = null, cbarEl = null, paneEl = null, tabsEl = null, footEl = null, nameInput = null;
  let def = null, selId = -1, selWolfIdx = -1, tool = 'sheep', brushDir = 'R', tab = 'prop';
  let showOrder = false, hoverCell = null, hoverPt = null, dragMove = null;
  let valRes = null, valTimer = 0, undoStack = [], drawRaf = 0;
  let bBgCanvas = null, bBgKey = '';
  let lastWolfHits = []; // [{ idx, x, y, r }]

  const genCfg = { cols: 10, rows: 14, chicks: 7, bombs: 1, blackSheep: 2, density: 0.93, bias: 'inward', seed: 101 };

  function ensureWolfFields(d) {
    if (!Array.isArray(d.wolves)) d.wolves = defaultWolfWave(d);
    if (d.wolfSpeed == null) d.wolfSpeed = 0.0085;
    if (d.wolfHeadS == null) d.wolfHeadS = 0.815;
    if (d.wolfSpacing == null) d.wolfSpacing = 0.032;
    if (d.tntCount == null) d.tntCount = app.S.tntCount ?? 1;
    return d;
  }

  function pushUndo() {
    if (!def) return;
    undoStack.push(cloneDef(def));
    if (undoStack.length > 35) undoStack.shift();
  }
  function doUndo() {
    if (!undoStack.length) return;
    def = ensureWolfFields(undoStack.pop());
    selId = -1; selWolfIdx = -1;
    changed(false);
  }

  function makeDefFromCurrent() {
    const lv = app.currentLevel();
    const d = {
      name: lv.def.custom ? lv.def.name : (lv.def.name || `自定义第${lv.def.id}关`),
      cols: lv.cols, rows: lv.rows,
      bossHp: lv.def.bossHp || app.S.bossHp || 600,
      wolfSpeed: lv.def.wolfSpeed || 0.0085,
      wolfHeadS: lv.def.wolfHeadS != null ? lv.def.wolfHeadS : 0.815,
      wolfSpacing: lv.def.wolfSpacing || 0.032,
      tntCount: lv.def.tntCount != null ? lv.def.tntCount : (app.S.tntCount ?? 1),
      wolves: defaultWolfWave(lv.def),
      pieces: lv.pieces.map(p => ({ kind: p.kind, c: p.c, r: p.r, dir: p.dir, fuse: p.fuse || 0 })),
    };
    return ensureWolfFields(d);
  }

  function wolfOffsets() {
    const out = [];
    const sp = def.wolfSpacing || 0.032;
    let off = 0;
    for (let i = 0; i < def.wolves.length; i++) {
      if (i > 0) off += (def.wolves[i].gap != null ? def.wolves[i].gap : sp);
      out.push(off);
    }
    return out;
  }

  function layoutMetrics() {
    const CW = canvas.width, CH = canvas.height;
    const topM = 156, botM = 74, sideM = 84;
    const cell = Math.min((CW - sideM * 2) / def.cols, (CH - topM - botM) / def.rows);
    const gw = def.cols * cell, gh = def.rows * cell;
    const ox = (CW - gw) / 2;
    const oy = topM + ((CH - topM - botM) - gh) / 2;
    // 外圈土路闭合椭圆采样器（与主舞台一致：顺时针 s:0->1，s≈0.96 在右上木门，s≈0.82 在顶道偏左，s≈0.63 在左道 TNT）
    const cx = ox + gw / 2, cy = oy + gh / 2;
    const rx = gw / 2 + 52, ry = gh / 2 + 54;
    const cr = 74;
    const pts = [];
    const pushArc = (ax, ay, a0, a1, n) => {
      for (let i = 0; i < n; i++) {
        const a = a0 + (a1 - a0) * (i / n);
        pts.push([ax + Math.cos(a) * cr, ay + Math.sin(a) * cr]);
      }
    };
    const pushLine = (x0, y0, x1, y1, n) => {
      for (let i = 0; i < n; i++) {
        const k = i / n;
        pts.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]);
      }
    };
    const ix = rx - cr, iy = ry - cr;
    // 起点在右上门附近（0），顺时针绕右 -> 下 -> 左 -> 上回到右上门（1）
    pushLine(cx + rx, cy - iy, cx + rx, cy + iy, 20);
    pushArc(cx + ix, cy + iy, 0, Math.PI / 2, 14);
    pushLine(cx + ix, cy + ry, cx - ix, cy + ry, 18);
    pushArc(cx - ix, cy + iy, Math.PI / 2, Math.PI, 14);
    pushLine(cx - rx, cy + iy, cx - rx, cy - iy, 20);
    pushArc(cx - ix, cy - iy, Math.PI, Math.PI * 1.5, 14);
    pushLine(cx - ix, cy - ry, cx + ix, cy - ry, 18);
    pushArc(cx + ix, cy - iy, Math.PI * 1.5, Math.PI * 2, 14);

    const cum = [0];
    for (let i = 1; i <= pts.length; i++) {
      const a = pts[i - 1], b = pts[i % pts.length];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const total = cum[cum.length - 1];
    const sampleTrack = s => {
      const target = (((s % 1) + 1) % 1) * total;
      let lo = 0, hi = pts.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= target) lo = m; else hi = m - 1; }
      const a = pts[lo], b = pts[(lo + 1) % pts.length];
      const seg = cum[lo + 1] - cum[lo] || 1;
      const k = (target - cum[lo]) / seg;
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    };
    const nearestTrackS = (px, py) => {
      let best = 0, bd = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const d = Math.hypot(pts[i][0] - px, pts[i][1] - py);
        if (d < bd) { bd = d; best = cum[i] / total; }
      }
      return { s: best, dist: bd };
    };
    return { CW, CH, cell, gw, gh, ox, oy, cx, cy, rx, ry, cr, sampleTrack, nearestTrackS };
  }

  function cellsOccupiedBy(ignoreId = -1) {
    const used = new Map();
    for (let i = 0; i < def.pieces.length; i++) {
      if (i === ignoreId) continue;
      const p = def.pieces[i];
      for (const [c, r] of animalCells({ ...p, len: p.kind === 'chick' ? 1 : 2 })) {
        used.set(r * def.cols + c, i);
      }
    }
    return used;
  }

  function canPlace(kind, c, r, dir, ignoreId = -1) {
    const len = kind === 'chick' ? 1 : 2;
    const cells = animalCells({ c, r, len, dir });
    const used = cellsOccupiedBy(ignoreId);
    for (const [cc, rr] of cells) {
      if (cc < 0 || cc >= def.cols || rr < 0 || rr >= def.rows) return false;
      if (used.has(rr * def.cols + cc)) return false;
    }
    return true;
  }

  function findPieceAtCell(c, r) {
    for (let i = def.pieces.length - 1; i >= 0; i--) {
      const p = def.pieces[i];
      for (const [cc, rr] of animalCells({ ...p, len: p.kind === 'chick' ? 1 : 2 })) {
        if (cc === c && rr === r) return i;
      }
    }
    return -1;
  }

  function findWolfAtPoint(px, py) {
    for (let i = lastWolfHits.length - 1; i >= 0; i--) {
      const w = lastWolfHits[i];
      if (Math.hypot(px - w.x, py - w.y) <= w.r) return w.idx;
    }
    return -1;
  }

  function changed(record = true) {
    if (record) pushUndo();
    if (selId >= def.pieces.length) selId = -1;
    if (selWolfIdx >= def.wolves.length) selWolfIdx = -1;
    // 同步 bossHp 字段，保持旧字段兼容
    const firstBoss = def.wolves.find(w => w.variant === 'boss');
    if (firstBoss) def.bossHp = firstBoss.hp;
    valRes = null;
    renderChrome();
    drawPreview();
    clearTimeout(valTimer);
    valTimer = setTimeout(() => {
      valRes = validateCustom(def);
      renderFoot();
      if (showOrder) drawPreview();
    }, 100);
  }

  // ---- 画布渲染（缓存 2x 棋盘草地 + 外圈土路与狼群实时预览） ----
  function drawPreview() {
    if (drawRaf) return;
    drawRaf = requestAnimationFrame(() => { drawRaf = 0; drawPreviewNow(); });
  }
  function drawPreviewNow() {
    if (!ctx || !def) return;
    const M = layoutMetrics();
    const { CW, CH, cell, gw, gh, ox, oy, cx, cy, rx, ry, cr } = M;

    const bgKey = `${CW}|${CH}|${def.cols}|${def.rows}|${app.S.grass1}|${app.S.grass2}`;
    if (bgKey !== bBgKey) {
      bBgKey = bgKey;
      if (!bBgCanvas) bBgCanvas = document.createElement('canvas');
      bBgCanvas.width = CW; bBgCanvas.height = CH;
      const bg = bBgCanvas.getContext('2d');
      // 外围草坪
      bg.fillStyle = '#4e7a28'; bg.fillRect(0, 0, CW, CH);
      // 椭圆土路跑道
      ART.rr(bg, cx - rx - 34, cy - ry - 34, (rx + 34) * 2, (ry + 34) * 2, cr + 30);
      bg.fillStyle = '#c8af74'; bg.fill();
      bg.lineWidth = 5; bg.strokeStyle = '#6c8d30'; bg.stroke();
      // 土路虚线中轴提示（方便摆放小怪！）
      ART.rr(bg, cx - rx, cy - ry, rx * 2, ry * 2, cr);
      bg.save(); bg.strokeStyle = 'rgba(130,96,44,0.28)'; bg.lineWidth = 3; bg.setLineDash([12, 10]); bg.stroke(); bg.restore();
      // 右上角木门出怪口标识（稳居顶部深绿外框右上，绝不遮挡跑道小怪！）
      bg.save(); bg.translate(CW - 88, 28);
      ART.rr(bg, -62, -17, 124, 34, 10); bg.fillStyle = '#8b572a'; bg.fill(); bg.lineWidth = 3; bg.strokeStyle = '#2d1808'; bg.stroke();
      bg.fillStyle = '#fff5d6'; bg.font = `800 17px ${FONT}`; bg.textAlign = 'center'; bg.textBaseline = 'middle';
      bg.fillText('🚪 木门出怪口', 0, 1);
      bg.restore();
      // 棋盘绿草地
      ART.rr(bg, ox - 12, oy - 12, gw + 24, gh + 24, 24);
      bg.fillStyle = '#6c912c'; bg.fill();
      bg.save();
      ART.rr(bg, ox - 4, oy - 4, gw + 8, gh + 8, 18); bg.clip();
      for (let r = 0; r < def.rows; r++) {
        for (let c = 0; c < def.cols; c++) {
          bg.fillStyle = (r + c) % 2 === 0 ? (app.S.grass1 || '#88be3d') : (app.S.grass2 || '#7cb035');
          bg.fillRect(ox + c * cell, oy + r * cell, cell + 0.5, cell + 0.5);
        }
      }
      bg.restore();
      bg.strokeStyle = 'rgba(42,74,16,0.22)'; bg.lineWidth = 1.5;
      bg.beginPath();
      for (let c = 0; c <= def.cols; c++) { bg.moveTo(ox + c * cell, oy); bg.lineTo(ox + c * cell, oy + gh); }
      for (let r = 0; r <= def.rows; r++) { bg.moveTo(ox, oy + r * cell); bg.lineTo(ox + gw, oy + r * cell); }
      bg.stroke();
    }
    ctx.drawImage(bBgCanvas, 0, 0);

    // 左侧土路 TNT 红炸药预览
    if ((def.tntCount || 0) > 0) {
      const tntPt = M.sampleTrack(0.635);
      const tA = ART.trackTntAsset(def.tntCount);
      ctx.drawImage(tA.canvas, tntPt.x - tA.ox * 0.85, tntPt.y - tA.oy * 0.85, tA.w * 0.85, tA.h * 0.85);
    }

    // ---- 绘制外圈土路上的小怪编队（可直接在画布点选/右键删除！） ----
    lastWolfHits = [];
    const offs = wolfOffsets();
    const headS = def.wolfHeadS != null ? def.wolfHeadS : 0.815;
    let waitingCount = 0;
    for (let i = def.wolves.length - 1; i >= 0; i--) {
      const w = def.wolves[i];
      const ws = headS + offs[i];
      if (ws > 0.99) { waitingCount++; continue; }
      if (ws < 0.02) continue;
      const tp = M.sampleTrack(ws);
      const facingLeft = Math.cos(tp.ang + Math.PI) <= 0;
      const A = ART.wolfAsset(w.variant, facingLeft, false);
      const sc = 0.86;
      ctx.drawImage(A.canvas, tp.x - A.ox * sc, tp.y - A.oy * sc, A.w * sc, A.h * sc);
      lastWolfHits.push({ idx: i, x: tp.x, y: tp.y, r: w.variant === 'boss' ? 42 : 34 });

      // 选中高光圈
      if (i === selWolfIdx) {
        ctx.save();
        ctx.strokeStyle = '#ff9800'; ctx.lineWidth = 5; ctx.setLineDash([8, 5]);
        ctx.beginPath(); ctx.arc(tp.x, tp.y, w.variant === 'boss' ? 44 : 36, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      // 血量数字 + 队序小标
      const hpY = tp.y - (w.variant === 'boss' ? 46 : 36);
      ctx.save();
      ctx.font = `800 ${w.variant === 'boss' ? 24 : 20}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 5.5; ctx.strokeStyle = '#181410'; ctx.strokeText(String(w.hp), tp.x, hpY);
      ctx.fillStyle = i === selWolfIdx ? '#ffe052' : '#ffffff'; ctx.fillText(String(w.hp), tp.x, hpY);
      // 队序胶囊 #1
      ctx.font = `800 13px ${FONT}`;
      const tag = `#${i + 1}`;
      ctx.fillStyle = i === selWolfIdx ? '#eb8c1a' : 'rgba(28,36,64,0.82)';
      ART.rr(ctx, tp.x - 16, tp.y + 24, 32, 18, 9); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillText(tag, tp.x, tp.y + 34);
      ctx.restore();
    }
    if (waitingCount > 0) {
      ctx.save();
      ART.rr(ctx, CW - 294, 13, 134, 30, 12);
      ctx.fillStyle = 'rgba(28,38,82,0.92)'; ctx.fill();
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#ffe680'; ctx.font = `800 16px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`门后待命 +${waitingCount}`, CW - 227, 29);
      ctx.restore();
    }

    // ---- 绘制草地上的所有动物 ----
    const orderMap = new Map();
    if (showOrder && valRes && valRes.solution) {
      valRes.solution.forEach((pid, idx) => orderMap.set(pid, idx + 1));
    }

    for (let i = 0; i < def.pieces.length; i++) {
      const p = def.pieces[i];
      const len = p.kind === 'chick' ? 1 : 2;
      const cxp = ox + (p.c + (len === 2 && (p.dir === 'L' || p.dir === 'R') ? 1 : 0.5)) * cell;
      const cyp = oy + (p.r + (len === 2 && (p.dir === 'U' || p.dir === 'D') ? 1 : 0.5)) * cell;
      const A = p.kind === 'chick' ? ART.chickAsset(p.dir, cell * 0.5, app.S) : ART.sheepAsset(p.kind, p.dir, cell * 0.5, app.S, p.fuse || 0);
      if (A) {
        const sc = 2;
        ctx.drawImage(A.canvas, cxp - A.ox * sc, cyp - A.oy * sc, A.w * sc, A.h * sc);
      }
      if (i === selId) {
        const w = (len === 2 && (p.dir === 'L' || p.dir === 'R') ? 2 : 1) * cell;
        const hh = (len === 2 && (p.dir === 'U' || p.dir === 'D') ? 2 : 1) * cell;
        ctx.save();
        ctx.strokeStyle = '#ff9800'; ctx.lineWidth = 5; ctx.setLineDash([10, 6]);
        ART.rr(ctx, ox + p.c * cell + 3, oy + p.r * cell + 3, w - 6, hh - 6, 14); ctx.stroke();
        ctx.restore();
      }
      if (showOrder && orderMap.has(i)) {
        ctx.save();
        ctx.fillStyle = '#202a59'; ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cxp, cyp, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = `800 17px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(orderMap.get(i)), cxp, cyp + 1);
        ctx.restore();
      }
    }

    // 悬停幽灵预览（动物在草地上 / 小怪在土路跑道上！）
    if (WOLF_TOOL_MAP[tool] && hoverPt) {
      const nt = M.nearestTrackS(hoverPt.x, hoverPt.y);
      if (nt.dist < 64) {
        const tp = M.sampleTrack(nt.s);
        const variant = WOLF_TOOL_MAP[tool];
        const facingLeft = Math.cos(tp.ang + Math.PI) <= 0;
        const A = ART.wolfAsset(variant, facingLeft, false);
        ctx.save();
        ctx.globalAlpha = 0.65;
        ctx.drawImage(A.canvas, tp.x - A.ox * 0.86, tp.y - A.oy * 0.86, A.w * 0.86, A.h * 0.86);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#28a820'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(tp.x, tp.y, variant === 'boss' ? 40 : 32, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    } else if (hoverCell && ['sheep', 'chick', 'bomb', 'blackSheep'].includes(tool)) {
      const { c, r } = hoverCell;
      const ok = canPlace(tool, c, r, brushDir);
      const len = tool === 'chick' ? 1 : 2;
      const w = (len === 2 && (brushDir === 'L' || brushDir === 'R') ? 2 : 1) * cell;
      const hh = (len === 2 && (brushDir === 'U' || brushDir === 'D') ? 2 : 1) * cell;
      ctx.save();
      ctx.fillStyle = ok ? 'rgba(110,245,90,0.28)' : 'rgba(255,60,60,0.34)';
      ctx.strokeStyle = ok ? '#28a820' : '#d62828'; ctx.lineWidth = 4;
      ART.rr(ctx, ox + c * cell + 2, oy + r * cell + 2, w - 4, hh - 4, 12);
      ctx.fill(); ctx.stroke();
      if (ok) {
        ctx.globalAlpha = 0.65;
        const cxp = ox + (c + (len === 2 && (brushDir === 'L' || brushDir === 'R') ? 1 : 0.5)) * cell;
        const cyp = oy + (r + (len === 2 && (brushDir === 'U' || brushDir === 'D') ? 1 : 0.5)) * cell;
        const A = tool === 'chick' ? ART.chickAsset(brushDir, cell * 0.5, app.S) : ART.sheepAsset(tool, brushDir, cell * 0.5, app.S, tool === 'bomb' ? 3 : 0);
        if (A) ctx.drawImage(A.canvas, cxp - A.ox * 2, cyp - A.oy * 2, A.w * 2, A.h * 2);
      }
      ctx.restore();
    }
  }

  function eventPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * canvas.width,
      y: (e.clientY - rect.top) / rect.height * canvas.height,
    };
  }
  function pointToCell(pt) {
    const M = layoutMetrics();
    const c = Math.floor((pt.x - M.ox) / M.cell), r = Math.floor((pt.y - M.oy) / M.cell);
    if (c < 0 || c >= def.cols || r < 0 || r >= def.rows) return null;
    return { c, r };
  }

  // 在土路上点击添加小怪（根据点击跑道位置智能插入队头/队中/队尾）
  function addWolfOnTrack(variant, trackS) {
    pushUndo();
    const sp = def.wolfSpacing || 0.032;
    const hp = WOLF_VARIANTS[variant].defaultHp;
    const headS = def.wolfHeadS != null ? def.wolfHeadS : 0.815;
    if (!def.wolves.length) {
      def.wolfHeadS = clamp(trackS, 0.35, 0.94);
      def.wolves.push({ variant, hp, gap: 0 });
      selWolfIdx = 0;
    } else {
      const offs = wolfOffsets();
      // 按 s 值插入对应顺序，若在队头更靠前则插入队头
      let insIdx = def.wolves.length;
      for (let i = 0; i < offs.length; i++) {
        if (trackS < headS + offs[i]) { insIdx = i; break; }
      }
      if (insIdx === 0) {
        const diff = clamp(headS - trackS, 0.022, 0.08);
        def.wolfHeadS = clamp(headS - diff, 0.35, 0.94);
        def.wolves[0].gap = diff;
        def.wolves.unshift({ variant, hp, gap: 0 });
        selWolfIdx = 0;
      } else {
        def.wolves.splice(insIdx, 0, { variant, hp, gap: sp });
        selWolfIdx = insIdx;
      }
    }
    selId = -1;
    tab = 'wolf';
    changed(false);
    app.toast(`已添加 ${WOLF_VARIANTS[variant].label} (#${selWolfIdx + 1})`);
  }

  function onDown(e) {
    if (!def) return;
    const pt = eventPoint(e);
    const wolfHit = findWolfAtPoint(pt.x, pt.y);

    // 右键：删除命中的小怪或草地动物
    if (e.button === 2) {
      if (wolfHit >= 0) {
        pushUndo();
        def.wolves.splice(wolfHit, 1);
        if (def.wolves.length) def.wolves[0].gap = 0;
        selWolfIdx = -1;
        changed(false);
        return;
      }
      const cell = pointToCell(pt);
      if (cell) {
        const hit = findPieceAtCell(cell.c, cell.r);
        if (hit >= 0) { pushUndo(); def.pieces.splice(hit, 1); if (selId === hit) selId = -1; changed(false); }
      }
      return;
    }

    // 橡皮模式：可擦除小怪也可擦除草地动物
    if (tool === 'erase') {
      if (wolfHit >= 0) {
        pushUndo();
        def.wolves.splice(wolfHit, 1);
        if (def.wolves.length) def.wolves[0].gap = 0;
        selWolfIdx = -1;
        changed(false);
        return;
      }
      const cell = pointToCell(pt);
      if (cell) {
        const hit = findPieceAtCell(cell.c, cell.r);
        if (hit >= 0) { pushUndo(); def.pieces.splice(hit, 1); if (selId === hit) selId = -1; changed(false); }
      }
      return;
    }

    // 小怪画笔模式：点击土路直接添加小怪，点中已有小怪则选中它
    if (WOLF_TOOL_MAP[tool]) {
      const M = layoutMetrics();
      const nt = M.nearestTrackS(pt.x, pt.y);
      if (nt.dist < 68) {
        addWolfOnTrack(WOLF_TOOL_MAP[tool], nt.s);
        return;
      }
      app.toast('请点击草地外圈的土路跑道放置小怪');
      return;
    }

    // 非小怪画笔时：点击外圈上的小怪可直接选中并进入精调！
    if (wolfHit >= 0) {
      selWolfIdx = wolfHit; selId = -1;
      tab = 'wolf';
      renderChrome(); drawPreview();
      return;
    }

    const cell = pointToCell(pt);
    if (!cell) return;
    const hit = findPieceAtCell(cell.c, cell.r);

    if (tool === 'select') {
      selId = hit; selWolfIdx = -1;
      if (hit >= 0) {
        dragMove = { id: hit, origC: def.pieces[hit].c, origR: def.pieces[hit].r, moved: false };
      }
      renderChrome(); drawPreview();
      return;
    }
    if (hit >= 0) {
      selId = hit; selWolfIdx = -1;
      renderChrome(); drawPreview();
      return;
    }
    if (canPlace(tool, cell.c, cell.r, brushDir)) {
      pushUndo();
      def.pieces.push({ kind: tool, c: cell.c, r: cell.r, dir: brushDir, fuse: tool === 'bomb' ? 3 : 0 });
      selId = def.pieces.length - 1; selWolfIdx = -1;
      changed(false);
    } else {
      app.toast('该位置空间不足或与已有动物重叠');
    }
  }

  function onMove(e) {
    const pt = eventPoint(e);
    hoverPt = pt;
    const cell = pointToCell(pt);
    hoverCell = cell;
    if (dragMove && cell) {
      const p = def.pieces[dragMove.id];
      if (p && (cell.c !== p.c || cell.r !== p.r) && canPlace(p.kind, cell.c, cell.r, p.dir, dragMove.id)) {
        if (!dragMove.moved) { pushUndo(); dragMove.moved = true; }
        p.c = cell.c; p.r = cell.r;
        drawPreview();
        return;
      }
    }
    drawPreview();
  }

  function onUp() {
    if (dragMove && dragMove.moved) changed(false);
    dragMove = null;
  }

  // ---- 小怪操作辅助 ----
  function appendWolf(variant) {
    pushUndo();
    const sp = def.wolfSpacing || 0.032;
    def.wolves.push({ variant, hp: WOLF_VARIANTS[variant].defaultHp, gap: def.wolves.length ? sp : 0 });
    selWolfIdx = def.wolves.length - 1; selId = -1;
    changed(false);
  }
  function moveWolf(idx, delta) {
    const ni = idx + delta;
    if (ni < 0 || ni >= def.wolves.length) return;
    pushUndo();
    const tmp = def.wolves[idx];
    def.wolves[idx] = def.wolves[ni];
    def.wolves[ni] = tmp;
    const sp = def.wolfSpacing || 0.032;
    def.wolves[0].gap = 0;
    if (def.wolves[1] && !def.wolves[1].gap) def.wolves[1].gap = sp;
    selWolfIdx = ni;
    changed(false);
  }
  function applyWolfPreset(preset) {
    pushUndo();
    const sp = def.wolfSpacing || 0.032;
    if (preset === 'classic') {
      def.wolves = defaultWolfWave({ bossHp: 600, wolfSpacing: sp });
      def.wolfHeadS = 0.815; def.wolfSpeed = 0.0085;
    } else if (preset === 'armored') {
      def.wolves = [{ variant: 'boss', hp: 500, gap: 0 }];
      for (let i = 0; i < 11; i++) def.wolves.push({ variant: 'armored', hp: 6 + i * 3, gap: sp });
      def.wolfHeadS = 0.815; def.wolfSpeed = 0.0082;
    } else if (preset === 'brown') {
      def.wolves = [];
      for (let i = 0; i < 14; i++) def.wolves.push({ variant: 'brown', hp: 4 + Math.floor(i / 2) * 3, gap: i === 0 ? 0 : sp });
      def.wolfHeadS = 0.815; def.wolfSpeed = 0.0115;
    } else if (preset === 'doubleBoss') {
      def.wolves = [
        { variant: 'boss', hp: 450, gap: 0 },
        { variant: 'armored', hp: 9, gap: sp },
        { variant: 'armored', hp: 12, gap: sp },
        { variant: 'brown', hp: 12, gap: sp },
        { variant: 'boss', hp: 600, gap: sp * 1.2 },
        { variant: 'armored', hp: 15, gap: sp },
        { variant: 'armored', hp: 18, gap: sp },
        { variant: 'brown', hp: 18, gap: sp },
      ];
      def.wolfHeadS = 0.815; def.wolfSpeed = 0.009;
    } else if (preset === 'none') {
      def.wolves = [];
    }
    selWolfIdx = def.wolves.length ? 0 : -1; selId = -1;
    changed(false);
  }

  // ---- UI 渲染 ----
  function renderChrome() {
    if (!ov) return;
    if (nameInput && nameInput.value !== (def.name || '')) nameInput.value = def.name || '';
    const tools = [
      ['select', '🖱 选择', 'V', false],
      ['sheep',  '🐑 白羊', '1', false],
      ['chick',  '🐥 小鸡', '2', false],
      ['bomb',   '💣 炸弹羊', '3', false],
      ['blackSheep', '🐏 黑羊', '4', false],
      ['erase',  '🧹 橡皮', '5', false],
    ];
    const wolfTools = [
      ['wolf_boss',    '🐺 Boss狼', '6'],
      ['wolf_armored', '🛡 黑甲狼', '7'],
      ['wolf_brown',   '🦊 棕毛狼', '8'],
    ];
    ribbonEl.innerHTML = '';
    for (const [k, lb, key] of tools) {
      ribbonEl.appendChild(h('button', { class: 'se-tool' + (tool === k ? ' on' : ''), onclick: () => { tool = k; renderChrome(); drawPreview(); } }, lb, h('kbd', null, key)));
    }
    ribbonEl.appendChild(h('span', { class: 'se-sep' }));
    for (const d of ['R', 'L', 'D', 'U']) {
      const sym = d === 'R' ? '→' : d === 'L' ? '←' : d === 'D' ? '↓' : '↑';
      ribbonEl.appendChild(h('button', { class: 'se-tool' + (brushDir === d ? ' on' : ''), title: DIR_LBL[d], onclick: () => {
        brushDir = d;
        if (selId >= 0 && def.pieces[selId]) {
          const p = def.pieces[selId];
          if (canPlace(p.kind, p.c, p.r, d, selId)) { pushUndo(); p.dir = d; changed(false); return; }
        }
        renderChrome(); drawPreview();
      }}, sym));
    }
    ribbonEl.appendChild(h('span', { class: 'se-sep' }));
    for (const [k, lb, key] of wolfTools) {
      ribbonEl.appendChild(h('button', { class: 'se-tool wolf' + (tool === k ? ' on' : ''), title: '点击外圈土路放置该小怪', onclick: () => { tool = k; tab = 'wolf'; renderChrome(); drawPreview(); } }, lb, h('kbd', null, key)));
    }

    cbarEl.innerHTML = '';
    cbarEl.appendChild(h('button', { class: 'se-btn sm ' + (showOrder ? 'green' : 'ghost'), onclick: () => { showOrder = !showOrder; renderChrome(); drawPreview(); } }, showOrder ? '👁 解序:开' : '👁 显示解序'));
    cbarEl.appendChild(h('button', { class: 'se-btn sm orange', onclick: () => { pushUndo(); def = fixDeadlocksCustom(def, Date.now() & 0xffff); app.toast('已自动理顺全部朝向，100% 零死锁！'); changed(false); } }, '🛠 一键修死锁'));
    cbarEl.appendChild(h('button', { class: 'se-btn sm ghost', onclick: doUndo }, '↩ 撤销'));
    cbarEl.appendChild(h('button', { class: 'se-btn sm red', onclick: () => { pushUndo(); def.pieces = []; selId = -1; changed(false); } }, '🗑 清空动物'));

    tabsEl.innerHTML = '';
    for (const [tk, tlb] of [['prop', '🎛 草地属性'], ['wolf', `🐺 小怪(${def.wolves.length})`], ['gen', '⚡ 模板生成'], ['lib', '📚 关卡库']]) {
      tabsEl.appendChild(h('button', { class: 'se-tab' + (tab === tk ? ' on' : ''), onclick: () => { tab = tk; renderChrome(); } }, tlb));
    }
    renderPane();
    renderFoot();
  }

  function buildSelectedWolfCard() {
    if (selWolfIdx < 0 || !def.wolves[selWolfIdx]) return null;
    const w = def.wolves[selWolfIdx];
    const sp = def.wolfSpacing || 0.032;
    return h('div', { class: 'se-card', style: 'border-color:#eb8c1a;background:#fffbf0' },
      h('h4', null,
        `已选小怪 #${selWolfIdx + 1} · ${WOLF_VARIANTS[w.variant].label}`,
        h('span', { style: 'display:flex;gap:3px' },
          h('button', { class: 'se-btn xs ghost', title: '前移一位', onclick: () => moveWolf(selWolfIdx, -1) }, '↑'),
          h('button', { class: 'se-btn xs ghost', title: '后移一位', onclick: () => moveWolf(selWolfIdx, 1) }, '↓'),
          h('button', { class: 'se-btn xs blue', title: '复制一只', onclick: () => { pushUndo(); def.wolves.splice(selWolfIdx + 1, 0, { ...w, gap: sp }); selWolfIdx++; changed(false); } }, '复制'),
          h('button', { class: 'se-btn xs red', onclick: () => { pushUndo(); def.wolves.splice(selWolfIdx, 1); if (def.wolves.length) def.wolves[0].gap = 0; selWolfIdx = Math.min(selWolfIdx, def.wolves.length - 1); changed(false); } }, '删')
        )
      ),
      h('div', { class: 'se-row' }, h('label', null, '小怪类型'), h('div', { class: 'se-grid3', style: 'flex:1' }, ...Object.entries(WOLF_VARIANTS).map(([vk, info]) =>
        h('button', { class: 'se-btn sm ' + (w.variant === vk ? 'orange' : 'ghost'), onclick: () => { pushUndo(); w.variant = vk; changed(false); } }, info.short)
      ))),
      h('div', { class: 'se-row' }, h('label', null, '血量 HP'),
        h('input', { type: 'number', min: 1, max: 9999, step: 1, value: w.hp, onchange: e => { pushUndo(); w.hp = clamp(Math.round(+e.target.value || 1), 1, 9999); changed(false); } })
      ),
      h('div', { class: 'se-pills' }, ...[2, 6, 12, 18, 60, 200, 600].map(v =>
        h('button', { class: 'se-btn xs ' + (w.hp === v ? 'orange' : 'ghost'), onclick: () => { pushUndo(); w.hp = v; changed(false); } }, String(v))
      )),
      selWolfIdx > 0 && h('div', { class: 'se-row', style: 'margin-top:6px' },
        h('label', null, `前距 ${(w.gap != null ? w.gap : sp).toFixed(3)}`),
        h('input', { type: 'range', min: 0.018, max: 0.08, step: 0.002, value: w.gap != null ? w.gap : sp, oninput: e => { w.gap = +e.target.value; drawPreview(); }, onchange: () => changed(true) })
      )
    );
  }

  function renderPane() {
    paneEl.innerHTML = '';
    if (tab === 'prop') {
      const cGrid = h('div', { class: 'se-card' }, h('h4', null, '草地网格规格'),
        h('div', { class: 'se-row' }, h('label', null, '列数 (5~12)'), h('input', { type: 'number', min: 5, max: 12, value: def.cols, onchange: e => { pushUndo(); def.cols = clamp(+e.target.value || 10, 5, 12); bBgKey = ''; changed(false); } })),
        h('div', { class: 'se-row' }, h('label', null, '行数 (6~16)'), h('input', { type: 'number', min: 6, max: 16, value: def.rows, onchange: e => { pushUndo(); def.rows = clamp(+e.target.value || 14, 6, 16); bBgKey = ''; changed(false); } }))
      );
      paneEl.appendChild(cGrid);

      if (selId >= 0 && def.pieces[selId]) {
        const p = def.pieces[selId];
        const cSel = h('div', { class: 'se-card', style: 'border-color:#eb8c1a;background:#fffbf0' },
          h('h4', null, `已选动物 #${selId + 1} · ${KIND_LBL[p.kind] || p.kind}`, h('button', { class: 'se-btn sm red', onclick: () => { pushUndo(); def.pieces.splice(selId, 1); selId = -1; changed(false); } }, '删除')),
          h('div', { class: 'se-row' }, h('label', null, '类型'), h('select', { onchange: e => {
            const nk = e.target.value;
            if (!canPlace(nk, p.c, p.r, p.dir, selId)) { app.toast('当前格位装不下该体型'); e.target.value = p.kind; return; }
            pushUndo(); p.kind = nk; if (nk === 'bomb' && !p.fuse) p.fuse = 3; changed(false);
          }}, ...Object.entries(KIND_LBL).map(([k, v]) => h('option', { value: k, selected: p.kind === k }, v)))),
          h('div', { class: 'se-row' }, h('label', null, '朝向'), h('div', { class: 'se-grid4', style: 'flex:1' }, ...['R', 'L', 'D', 'U'].map(d =>
            h('button', { class: 'se-btn sm ' + (p.dir === d ? 'orange' : 'ghost'), onclick: () => {
              if (!canPlace(p.kind, p.c, p.r, d, selId)) { app.toast('转向后与相邻动物重叠或越界'); return; }
              pushUndo(); p.dir = d; changed(false);
            }}, d === 'R' ? '→' : d === 'L' ? '←' : d === 'D' ? '↓' : '↑')
          ))),
          p.kind === 'bomb' && h('div', { class: 'se-row' }, h('label', null, '炸弹引信'), h('input', { type: 'number', min: 1, max: 9, value: p.fuse || 3, onchange: e => { pushUndo(); p.fuse = clamp(+e.target.value || 3, 1, 9); changed(false); } }))
        );
        paneEl.appendChild(cSel);
      } else {
        const wCard = buildSelectedWolfCard();
        if (wCard) paneEl.appendChild(wCard);
        paneEl.appendChild(h('div', { class: 'se-card' }, h('h4', null, '快捷操作指南'),
          h('div', { style: 'font-size:12px;color:#556b2f;line-height:1.6' },
            '• 草地动物：1~4 选择羊/鸡/炸弹羊/黑羊，左键放置、右键删除', h('br'),
            '• 外圈小怪：6~8 选择 Boss狼/黑甲狼/棕毛狼，点击外圈土路直接摆放', h('br'),
            '• 直接点击画布上任意小怪或动物即可精调血量、类型与朝向', h('br'),
            '• 选择模式(V)可拖动动物换位，R 转向 / Space 180°翻转'
          )
        ));
      }
    } else if (tab === 'wolf') {
      // 1. 全局狼群行军参数
      const cWave = h('div', { class: 'se-card' }, h('h4', null, '狼群防线全局参数'),
        h('div', { class: 'se-row' },
          h('label', null, `行军速度 ${(def.wolfSpeed * 1000).toFixed(1)}`),
          h('input', { type: 'range', min: 0.003, max: 0.025, step: 0.0005, value: def.wolfSpeed, oninput: e => { def.wolfSpeed = +e.target.value; renderPane(); } })
        ),
        h('div', { class: 'se-row' },
          h('label', null, `队头起点 ${Math.round(def.wolfHeadS * 100)}%`),
          h('input', { type: 'range', min: 0.45, max: 0.94, step: 0.005, value: def.wolfHeadS, oninput: e => { def.wolfHeadS = +e.target.value; drawPreview(); }, onchange: () => changed(false) })
        ),
        h('div', { class: 'se-row' },
          h('label', null, `队列间距 ${def.wolfSpacing.toFixed(3)}`),
          h('input', { type: 'range', min: 0.020, max: 0.060, step: 0.002, value: def.wolfSpacing, oninput: e => {
            def.wolfSpacing = +e.target.value;
            for (let i = 1; i < def.wolves.length; i++) def.wolves[i].gap = def.wolfSpacing;
            drawPreview();
          }, onchange: () => changed(false) })
        ),
        h('div', { class: 'se-row' },
          h('label', null, '左路 TNT 次数'),
          h('div', { class: 'se-grid4', style: 'flex:1' }, ...[0, 1, 2, 3].map(cnt =>
            h('button', { class: 'se-btn sm ' + ((def.tntCount ?? 1) === cnt ? 'orange' : 'ghost'), onclick: () => { pushUndo(); def.tntCount = cnt; changed(false); } }, cnt === 0 ? '无' : `${cnt}个`)
          ))
        )
      );
      paneEl.appendChild(cWave);

      // 2. 快捷添加 & 波次预设
      const cAdd = h('div', { class: 'se-card' }, h('h4', null, '添加小怪 & 快捷波次预设'),
        h('div', { class: 'se-grid3' },
          h('button', { class: 'se-btn sm red', onclick: () => appendWolf('boss') }, '+ 🐺 Boss'),
          h('button', { class: 'se-btn sm', onclick: () => appendWolf('armored') }, '+ 🛡 黑甲'),
          h('button', { class: 'se-btn sm orange', onclick: () => appendWolf('brown') }, '+ 🦊 棕狼')
        ),
        h('div', { class: 'se-pills', style: 'margin-top:6px' },
          h('button', { class: 'se-btn xs ghost', onclick: () => applyWolfPreset('classic') }, '经典混编(17)'),
          h('button', { class: 'se-btn xs ghost', onclick: () => applyWolfPreset('armored') }, '保安重甲(12)'),
          h('button', { class: 'se-btn xs ghost', onclick: () => applyWolfPreset('brown') }, '棕狼快攻(14)'),
          h('button', { class: 'se-btn xs orange', onclick: () => applyWolfPreset('doubleBoss') }, '双Boss压境'),
          h('button', { class: 'se-btn xs red', onclick: () => applyWolfPreset('none') }, '清空无狼')
        )
      );
      paneEl.appendChild(cAdd);

      // 3. 已选小怪精调卡片
      const wCard = buildSelectedWolfCard();
      if (wCard) paneEl.appendChild(wCard);

      // 4. 完整编队清单（支持行内改类型/血量/排序/删除）
      const offs = wolfOffsets();
      const headS = def.wolfHeadS != null ? def.wolfHeadS : 0.815;
      const cList = h('div', { class: 'se-card' },
        h('h4', null, `编队清单（共 ${def.wolves.length} 只，点击选中）`,
          def.wolves.length > 1 && h('button', { class: 'se-btn xs ghost', onclick: () => {
            pushUndo();
            def.wolves.forEach((w, idx) => { if (w.variant !== 'boss') w.hp = 3 + idx * 3; });
            changed(false);
          }}, '小怪递增血')
        ),
        !def.wolves.length && h('div', { style: 'font-size:12px;color:#7a8a58' }, '当前为纯解谜无狼模式，点上方按钮或用画笔 6~8 点击外圈土路即可添加小怪。'),
        h('div', { class: 'se-wlist' }, ...def.wolves.map((w, idx) => {
          const onTrack = headS + offs[idx] <= 0.99;
          return h('div', { class: 'se-wrow' + (idx === selWolfIdx ? ' sel' : ''), onclick: () => { selWolfIdx = idx; selId = -1; renderChrome(); drawPreview(); } },
            h('span', { class: 'idx' }, `#${idx + 1}`),
            h('span', { class: 'tag ' + (onTrack ? 'on' : 'wait') }, onTrack ? '场上' : '门后'),
            h('select', { onclick: e => e.stopPropagation(), onchange: e => { pushUndo(); w.variant = e.target.value; selWolfIdx = idx; changed(false); } },
              ...Object.entries(WOLF_VARIANTS).map(([vk, info]) => h('option', { value: vk, selected: w.variant === vk }, info.short))
            ),
            h('input', { type: 'number', min: 1, max: 9999, value: w.hp, onclick: e => e.stopPropagation(), onchange: e => { pushUndo(); w.hp = clamp(Math.round(+e.target.value || 1), 1, 9999); selWolfIdx = idx; changed(false); } }),
            h('button', { class: 'se-btn xs ghost', title: '前移', onclick: e => { e.stopPropagation(); moveWolf(idx, -1); } }, '↑'),
            h('button', { class: 'se-btn xs ghost', title: '后移', onclick: e => { e.stopPropagation(); moveWolf(idx, 1); } }, '↓'),
            h('button', { class: 'se-btn xs red', title: '删除', onclick: e => { e.stopPropagation(); pushUndo(); def.wolves.splice(idx, 1); if (def.wolves.length) def.wolves[0].gap = 0; if (selWolfIdx === idx) selWolfIdx = -1; changed(false); } }, '×')
          );
        }))
      );
      paneEl.appendChild(cList);
    } else if (tab === 'gen') {
      const cTpl = h('div', { class: 'se-card' }, h('h4', null, '一键载入内置 10 关模板'),
        h('div', { class: 'se-grid2' }, ...LEVELS.map(lvDef =>
          h('button', { class: 'se-btn sm ' + (lvDef.id === 1 ? 'orange' : 'ghost'), onclick: () => {
            pushUndo();
            const built = buildLevel(lvDef, (app.S.seed || 1) + lvDef.id * 31);
            def = ensureWolfFields({
              name: lvDef.name, cols: built.cols, rows: built.rows,
              bossHp: lvDef.bossHp, wolfSpeed: lvDef.wolfSpeed,
              wolfHeadS: 0.815, wolfSpacing: 0.032, tntCount: 1,
              wolves: defaultWolfWave(lvDef),
              pieces: built.pieces.map(p => ({ kind: p.kind, c: p.c, r: p.r, dir: p.dir, fuse: p.fuse || 0 })),
            });
            selId = -1; selWolfIdx = -1; bBgKey = ''; changed(false);
          }}, `L${lvDef.id} ${lvDef.name.slice(0, 7)}`)
        ))
      );
      paneEl.appendChild(cTpl);

      const cGen = h('div', { class: 'se-card' }, h('h4', null, '参数化高密牧场生成器'),
        h('div', { class: 'se-row' }, h('label', null, `网格 ${genCfg.cols}×${genCfg.rows}`),
          h('input', { type: 'range', min: 6, max: 12, value: genCfg.cols, oninput: e => { genCfg.cols = +e.target.value; renderPane(); } }),
          h('input', { type: 'range', min: 8, max: 16, value: genCfg.rows, oninput: e => { genCfg.rows = +e.target.value; renderPane(); } })
        ),
        h('div', { class: 'se-row' }, h('label', null, `小鸡 ${genCfg.chicks}`), h('input', { type: 'range', min: 0, max: 18, value: genCfg.chicks, oninput: e => { genCfg.chicks = +e.target.value; renderPane(); } })),
        h('div', { class: 'se-row' }, h('label', null, `炸弹羊 ${genCfg.bombs}`), h('input', { type: 'range', min: 0, max: 5, value: genCfg.bombs, oninput: e => { genCfg.bombs = +e.target.value; renderPane(); } })),
        h('div', { class: 'se-row' }, h('label', null, `黑羊 ${genCfg.blackSheep}`), h('input', { type: 'range', min: 0, max: 12, value: genCfg.blackSheep, oninput: e => { genCfg.blackSheep = +e.target.value; renderPane(); } })),
        h('div', { class: 'se-row' }, h('label', null, '流派'), h('select', { onchange: e => { genCfg.bias = e.target.value; } },
          h('option', { value: 'inward', selected: genCfg.bias === 'inward' }, '外向内围合'),
          h('option', { value: 'cross', selected: genCfg.bias === 'cross' }, '十字交错'),
          h('option', { value: 'spiral', selected: genCfg.bias === 'spiral' }, '螺旋堵塞')
        )),
        h('button', { class: 'se-btn green', style: 'width:100%;margin-top:6px', onclick: () => {
          pushUndo();
          genCfg.seed = Math.floor(Math.random() * 99999) + 1;
          const built = buildLevel({ ...genCfg, id: 99, name: '随机高密盘' }, genCfg.seed, { noCache: true });
          def = ensureWolfFields({
            ...def,
            name: `自定义 ${built.cols}×${built.rows}`, cols: built.cols, rows: built.rows,
            pieces: built.pieces.map(p => ({ kind: p.kind, c: p.c, r: p.r, dir: p.dir, fuse: p.fuse || 0 })),
          });
          selId = -1; bBgKey = ''; changed(false);
        }}, '🎲 生成 100% 可解密排牧场（保留当前小怪）')
      );
      paneEl.appendChild(cGen);
    } else {
      const cLib = h('div', { class: 'se-card' }, h('h4', null, `本地关卡库 (${CUSTOM.list.length})`,
        h('button', { class: 'se-btn sm green', onclick: () => {
          const item = cloneDef(def);
          const idx = CUSTOM.list.findIndex(x => x.name === item.name);
          if (idx >= 0) CUSTOM.list[idx] = item; else CUSTOM.list.push(item);
          saveCustomLibrary(); app.refreshLevelSelect(); renderPane(); app.toast('已保存到本地关卡库');
        }}, '💾 存入库')),
        !CUSTOM.list.length && h('div', { style: 'font-size:12px;color:#7a8a58' }, '暂无保存的自定义关卡'),
        ...CUSTOM.list.map((it, idx) => h('div', { class: 'se-lib-item' },
          h('span', { style: 'flex:1;font-weight:800' }, `${it.name} (${it.pieces.length}羊/${Array.isArray(it.wolves) ? it.wolves.length : 17}狼)`),
          h('button', { class: 'se-btn sm ghost', onclick: () => { pushUndo(); def = ensureWolfFields(cloneDef(it)); selId = -1; selWolfIdx = -1; bBgKey = ''; changed(false); } }, '载入'),
          h('button', { class: 'se-btn sm red', onclick: () => { CUSTOM.list.splice(idx, 1); saveCustomLibrary(); app.refreshLevelSelect(); renderPane(); } }, '删')
        ))
      );
      paneEl.appendChild(cLib);

      const cJson = h('div', { class: 'se-card' }, h('h4', null, 'JSON 导入导出（含草地动物与小怪编队）'),
        h('div', { class: 'se-grid2' },
          h('button', { class: 'se-btn sm blue', onclick: () => {
            const b = new Blob([JSON.stringify(def, null, 2)], { type: 'application/json' });
            const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${def.name || 'sheep_level'}.json`; a.click();
          }}, '⬇ 导出 JSON'),
          h('button', { class: 'se-btn sm ghost', onclick: () => {
            const inp = h('input', { type: 'file', accept: '.json' });
            inp.onchange = async () => {
              const f = inp.files[0]; if (!f) return;
              try {
                const j = JSON.parse(await f.text());
                if (Array.isArray(j.pieces)) { pushUndo(); def = ensureWolfFields(j); selId = -1; selWolfIdx = -1; bBgKey = ''; changed(false); app.toast('JSON 导入成功'); }
              } catch (e) { app.toast('JSON 格式错误'); }
            };
            inp.click();
          }}, '⬆ 导入 JSON')
        )
      );
      paneEl.appendChild(cJson);
    }
  }

  function renderFoot() {
    if (!footEl) return;
    footEl.innerHTML = '';
    const v = valRes;
    const badge = v ? (v.solvable ? h('span', { class: 'se-badge ok' }, `✅ 可解 · ${v.steps} 步 (${v.ms}ms)`) : h('span', { class: 'se-badge err' }, '❌ 存在死锁/冲突'))
      : h('span', { class: 'se-badge' }, '检测中…');
    footEl.appendChild(badge);
    footEl.appendChild(h('span', null, `${def.cols}×${def.rows} · ${def.pieces.length} 动物 · ${def.wolves.length} 小怪`));
    if (v && v.items.length) footEl.appendChild(h('span', { style: 'color:#b5261e;flex:1' }, v.items[0].t));
    else footEl.appendChild(h('span', { style: 'flex:1' }));
    footEl.appendChild(h('button', { class: 'se-btn green', onclick: () => {
      CUSTOM.draft = cloneDef(def);
      app.newGame(true, CUSTOM_DRAFT_N);
      close();
      app.toast('已载入草稿（含自定义小怪编队）到主舞台试玩！');
    }}, '▶ 立即试玩'));
  }

  function buildUI() {
    if (ov) return;
    nameInput = h('input', { class: 'se-name', placeholder: '关卡名称', oninput: e => { def.name = e.target.value; } });
    ribbonEl = h('div', { class: 'se-ribbon' });
    cbarEl = h('div', { class: 'se-cbar' });
    canvas = h('canvas', { id: 'se-canvas', width: 920, height: 1260 });
    ctx = canvas.getContext('2d');
    canvas.onpointerdown = onDown;
    canvas.onpointermove = onMove;
    canvas.onpointerup = onUp;
    canvas.onpointerleave = () => { hoverCell = null; hoverPt = null; drawPreview(); };
    canvas.oncontextmenu = e => e.preventDefault();
    tabsEl = h('div', { class: 'se-tabs' });
    paneEl = h('div', { class: 'se-pane' });
    footEl = h('div', { class: 'se-foot' });

    ov = h('div', { id: 'se-ov' },
      h('div', { id: 'se-box' },
        h('div', { class: 'se-top' },
          h('h2', null, '🛠 羊群突围 · 工作室级关卡搭建器'),
          nameInput,
          h('span', { class: 'sp' }),
          h('button', { class: 'se-btn ghost', onclick: close }, '✕ 关闭')
        ),
        ribbonEl,
        h('div', { class: 'se-body' },
          h('div', { class: 'se-left' }, cbarEl, canvas),
          h('div', { class: 'se-right' }, tabsEl, paneEl)
        ),
        footEl
      )
    );
    document.body.appendChild(ov);
    window.addEventListener('keydown', e => {
      if (!ov || !ov.classList.contains('open')) return;
      if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      const k = e.key.toLowerCase();
      const map = { v: 'select', '1': 'sheep', '2': 'chick', '3': 'bomb', '4': 'blackSheep', '5': 'erase', '6': 'wolf_boss', '7': 'wolf_armored', '8': 'wolf_brown' };
      if (map[k]) {
        tool = map[k];
        if (WOLF_TOOL_MAP[tool]) tab = 'wolf';
        renderChrome(); drawPreview(); return;
      }
      if (k === 'r' || k === ' ') {
        e.preventDefault();
        const nextD = k === ' ' ? DIRS[brushDir].opp : DIR_CYCLE[(DIR_CYCLE.indexOf(brushDir) + 1) % 4];
        brushDir = nextD;
        if (selId >= 0 && def.pieces[selId]) {
          const p = def.pieces[selId];
          const nd = k === ' ' ? DIRS[p.dir].opp : DIR_CYCLE[(DIR_CYCLE.indexOf(p.dir) + 1) % 4];
          if (canPlace(p.kind, p.c, p.r, nd, selId)) { pushUndo(); p.dir = nd; changed(false); return; }
        }
        renderChrome(); drawPreview();
      } else if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); doUndo(); }
      else if (k === 'escape') close();
    });
  }

  function open() {
    buildUI();
    def = makeDefFromCurrent();
    selId = -1; selWolfIdx = -1; undoStack = []; bBgKey = '';
    ov.classList.add('open');
    changed(false);
  }
  function close() { if (ov) ov.classList.remove('open'); }

  return { open, close, isOpen: () => !!(ov && ov.classList.contains('open')), get def() { return def; } };
}
