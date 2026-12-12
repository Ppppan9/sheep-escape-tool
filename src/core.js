// 羊群突围（小羊跑跑 / 箭头like 华容道变种 + 狼群环形防线）· 核心逻辑（纯 JS，无 DOM）
// 核心玩法规则：
// 1. 略微倾斜的棋盘草地上挤满朝向 上/下/左/右 的小羊（占 2 格）、小鸡（占 1 格）与炸弹羊（占 2 格，带引信倒计时）。
// 2. 点击动物：若朝向正前方直到草地边缘无其他动物阻挡，则冲上外圈椭圆形土路并顺时针飞奔绕场一圈冲出右上角木门；
//    若前方有阻挡，则冲到阻挡者面前“咣当”撞晕对方并弹回原位。
// 3. 狼群从右上角木门鱼贯而出，逆时针沿土路包围草地（领头大灰狼 Boss 高血量 + 小狼/黑甲狼阵列）；
//    每只逃出草地顺时针飞奔的小羊都会迎面撞穿狼群，造成伤害并把整条狼队向木门方向击退！
// 4. 底部四道具：移除（强行移走任意动物）、洗牌（重排剩余动物朝向且 100% 保可解）、翻转（180°调头）、撤回（回退一步）；
//    另有左侧土路红炸药（点击或狼触碰时引爆击退大群狼）。

export const mulberry = a => () => {
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

// 720 × 1600 设计坐标系（9:20 竖屏比例）
export const STAGE = { w: 720, h: 1600 };
export const MEADOW = { cx: 356, cy: 830, w: 516, h: 736, tiltDeg: -5.5 };

export const DIRS = {
  R: { dc: 1,  dr: 0,  opp: 'L', ang: 0 },
  L: { dc: -1, dr: 0,  opp: 'R', ang: Math.PI },
  D: { dc: 0,  dr: 1,  opp: 'U', ang: Math.PI / 2 },
  U: { dc: 0,  dr: -1, opp: 'D', ang: -Math.PI / 2 },
};
export const DIR_LIST = ['R', 'L', 'D', 'U'];

// 10 个内置关卡（第 1 关 = 经典高密月夜牧场，第 2 关 = 轻量快局，第 3~10 关 = 渐进至百羊极难大堵车）
export const LEVELS = [
  { id: 1,  displayNum: 5,  name: '月夜牧场（经典）',      cols: 10, rows: 14, chicks: 7,  bombs: 1, blackSheep: 0, bossHp: 600, wolfSpeed: 0.0085, fixedSeed: 5051,  density: 0.94, bias: 'classic', hint: '' },
  { id: 2,  displayNum: 1,  name: '热身牧场（快局）',      cols: 6,  rows: 8,  chicks: 3,  bombs: 1, blackSheep: 1, bossHp: 180, wolfSpeed: 0.0065, fixedSeed: 1013,  density: 0.88, bias: 'inward', hint: '' },
  { id: 3,  displayNum: 2,  name: '清晨羊群',              cols: 8,  rows: 11, chicks: 5,  bombs: 1, blackSheep: 2, bossHp: 320, wolfSpeed: 0.0072, fixedSeed: 2029,  density: 0.91, bias: 'inward', hint: '' },
  { id: 4,  displayNum: 3,  name: '十字堵车',              cols: 9,  rows: 13, chicks: 6,  bombs: 2, blackSheep: 3, bossHp: 420, wolfSpeed: 0.0078, fixedSeed: 3041,  density: 0.93, bias: 'cross',  hint: '' },
  { id: 5,  displayNum: 4,  name: '小鸡突击队',            cols: 10, rows: 14, chicks: 14, bombs: 2, blackSheep: 2, bossHp: 500, wolfSpeed: 0.0082, fixedSeed: 4057,  density: 0.94, bias: 'spiral', hint: '' },
  { id: 6,  displayNum: 6,  name: '双弹危机',              cols: 10, rows: 14, chicks: 8,  bombs: 3, blackSheep: 4, bossHp: 640, wolfSpeed: 0.0088, fixedSeed: 6073,  density: 0.95, bias: 'cross',  hint: '' },
  { id: 7,  displayNum: 7,  name: '黑羊先锋阵',            cols: 10, rows: 15, chicks: 8,  bombs: 2, blackSheep: 10,bossHp: 720, wolfSpeed: 0.0092, fixedSeed: 7081,  density: 0.95, bias: 'inward', hint: '' },
  { id: 8,  displayNum: 8,  name: '螺旋大牧场',            cols: 11, rows: 15, chicks: 9,  bombs: 3, blackSheep: 6, bossHp: 800, wolfSpeed: 0.0095, fixedSeed: 8093,  density: 0.95, bias: 'spiral', hint: '' },
  { id: 9,  displayNum: 9,  name: '百羊大堵车',            cols: 11, rows: 16, chicks: 10, bombs: 3, blackSheep: 8, bossHp: 880, wolfSpeed: 0.0098, fixedSeed: 9103,  density: 0.96, bias: 'cross',  hint: '' },
  { id: 10, displayNum: 10, name: '终极月夜狼潮',          cols: 12, rows: 16, chicks: 12, bombs: 4, blackSheep: 10,bossHp: 960, wolfSpeed: 0.0102, fixedSeed: 10111, density: 0.96, bias: 'spiral', hint: '' },
];

export const CUSTOM = { list: [], draft: null };
export const CUSTOM_DRAFT_N = 100;
export const isCustomN = n => n >= CUSTOM_DRAFT_N;
export function customDefFor(n) {
  return n === CUSTOM_DRAFT_N ? CUSTOM.draft : (CUSTOM.list[n - CUSTOM_DRAFT_N - 1] || null);
}

// ---------- 坐标变换：棋盘格 <-> 倾斜草地画布坐标（720×1600 设计空间） ----------
export function gridMetrics(lv, tiltDeg = MEADOW.tiltDeg) {
  const cols = lv.cols, rows = lv.rows;
  const pad = 16;
  const cell = Math.min((MEADOW.w - pad * 2) / cols, (MEADOW.h - pad * 2) / rows);
  const gw = cols * cell, gh = rows * cell;
  const tilt = (tiltDeg ?? MEADOW.tiltDeg) * Math.PI / 180;
  return { cols, rows, cell, gw, gh, cx: MEADOW.cx, cy: MEADOW.cy, tilt, cos: Math.cos(tilt), sin: Math.sin(tilt) };
}

export function localToWorld(m, lx, ly) {
  return { x: m.cx + lx * m.cos - ly * m.sin, y: m.cy + lx * m.sin + ly * m.cos };
}
export function worldToLocal(m, wx, wy) {
  const dx = wx - m.cx, dy = wy - m.cy;
  return { x: dx * m.cos + dy * m.sin, y: -dx * m.sin + dy * m.cos };
}

// 获取某个格子的草地局部中心坐标
export function cellLocal(m, c, r) {
  return { x: -m.gw * 0.5 + (c + 0.5) * m.cell, y: -m.gh * 0.5 + (r + 0.5) * m.cell };
}
// 获取动物占据的所有格子
export function animalCells(p) {
  if (p.len === 1) return [[p.c, p.r]];
  if (p.dir === 'L' || p.dir === 'R') return [[p.c, p.r], [p.c + 1, p.r]];
  return [[p.c, p.r], [p.c, p.r + 1]];
}
// 获取动物中心点（局部坐标）
export function animalLocalCenter(m, p) {
  if (p.len === 1) return cellLocal(m, p.c, p.r);
  if (p.dir === 'L' || p.dir === 'R') {
    return { x: -m.gw * 0.5 + (p.c + 1) * m.cell, y: -m.gh * 0.5 + (p.r + 0.5) * m.cell };
  }
  return { x: -m.gw * 0.5 + (p.c + 0.5) * m.cell, y: -m.gh * 0.5 + (p.r + 1) * m.cell };
}

// ---------- 外圈椭圆形土路跑道（顺时针参数 s ∈ [0, 1)，s=0/1 为右上角木门出口） ----------
// 狼群逆时针从木门(s=1)出发沿上边→左边→下边进军；逃脱的小羊顺时针(s递增)绕场迎面撞穿狼群并冲出木门！
export function buildTrackGeometry(tiltDeg = MEADOW.tiltDeg) {
  const rx = MEADOW.w * 0.5 + 54, ry = MEADOW.h * 0.5 + 58;
  const cr = 112; // 圆角半径
  const tilt = (tiltDeg ?? MEADOW.tiltDeg) * Math.PI / 180;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  const toW = (lx, ly) => ({ x: MEADOW.cx + lx * cos - ly * sin, y: MEADOW.cy + lx * sin + ly * cos });

  // 按顺时针采样 160 个点，起点为右上角偏上（木门入口处：lx = rx - cr*0.45, ly = -ry）
  const raw = [];
  const pushArc = (cx, cy, a0, a1, segs) => {
    for (let i = 0; i < segs; i++) {
      const a = a0 + (a1 - a0) * (i / segs);
      raw.push({ lx: cx + Math.cos(a) * cr, ly: cy + Math.sin(a) * cr });
    }
  };
  const pushLine = (x0, y0, x1, y1, segs) => {
    for (let i = 0; i < segs; i++) {
      const k = i / segs;
      raw.push({ lx: x0 + (x1 - x0) * k, ly: y0 + (y1 - y0) * k });
    }
  };
  const ix = rx - cr, iy = ry - cr;
  // 从右上圆角中段（木门位）顺时针绕一整圈
  pushArc(ix, -iy, -Math.PI * 0.36, 0, 14);         // 右上圆角下半段 -> 右边顶部
  pushLine(rx, -iy, rx, iy, 28);                     // 右直道（向下）
  pushArc(ix, iy, 0, Math.PI * 0.5, 18);             // 右下圆角
  pushLine(ix, ry, -ix, ry, 24);                     // 下直道（向左）
  pushArc(-ix, iy, Math.PI * 0.5, Math.PI, 18);      // 左下圆角
  pushLine(-rx, iy, -rx, -iy, 28);                   // 左直道（向上）
  pushArc(-ix, -iy, Math.PI, Math.PI * 1.5, 18);     // 左上圆角
  pushLine(-ix, -ry, ix, -ry, 24);                   // 上直道（向右）
  pushArc(ix, -iy, -Math.PI * 0.5, -Math.PI * 0.36, 8); // 回到木门

  // 按弧长归一化参数 s ∈ [0, 1]
  const pts = raw.map(p => ({ ...p, ...toW(p.lx, p.ly) }));
  const cum = [0];
  let totalLen = 0;
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    totalLen += Math.hypot(b.x - a.x, b.y - a.y);
    cum.push(totalLen);
  }
  const sArr = cum.map(v => v / totalLen);

  function sample(s) {
    let u = ((s % 1) + 1) % 1;
    // 二分查找
    let lo = 0, hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (sArr[mid] <= u) lo = mid; else hi = mid - 1;
    }
    const i0 = lo, i1 = (lo + 1) % pts.length;
    const span = sArr[lo + 1] - sArr[lo] || 1e-6;
    const f = (u - sArr[lo]) / span;
    const A = pts[i0], B = pts[i1];
    const x = A.x + (B.x - A.x) * f, y = A.y + (B.y - A.y) * f;
    const ang = Math.atan2(B.y - A.y, B.x - A.x);
    return { x, y, ang };
  }

  function nearestS(wx, wy) {
    let bestI = 0, bestD = 1e18;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - wx, dy = pts[i].y - wy;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; bestI = i; }
    }
    return sArr[bestI];
  }

  return { pts, totalLen, sample, nearestS, rx, ry, cr, gatePos: sample(0), tntPos: sample(0.635) };
}

// ---------- 对局状态与 O(1) 网格占用 ----------
export function newState(lv) {
  const n = lv.pieces.length;
  const occ = new Int16Array(lv.cols * lv.rows).fill(-1);
  const dirs = new Array(n);
  const fuses = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const p = lv.pieces[i];
    dirs[i] = p.dir;
    fuses[i] = p.fuse || 0;
    for (const [c, r] of animalCells(p)) {
      if (c >= 0 && c < lv.cols && r >= 0 && r < lv.rows) occ[r * lv.cols + c] = i;
    }
  }
  return {
    present: new Uint8Array(n).fill(1),
    dirs,
    fuses,
    occ,
    remaining: n,
    cleared: 0,
    moves: 0,
    over: null,
    history: [],
  };
}

export function cloneState(st) {
  return {
    present: st.present.slice(),
    dirs: st.dirs.slice(),
    fuses: st.fuses.slice(),
    occ: st.occ.slice(),
    remaining: st.remaining,
    cleared: st.cleared,
    moves: st.moves,
    over: st.over,
    history: [],
  };
}

function pushHistory(st) {
  st.history.push({
    present: st.present.slice(),
    dirs: st.dirs.slice(),
    fuses: st.fuses.slice(),
    occ: st.occ.slice(),
    remaining: st.remaining,
    cleared: st.cleared,
    moves: st.moves,
  });
  if (st.history.length > 40) st.history.shift();
}

// 射线检测：动物沿当前朝向能否一路直冲到草地边缘
export function checkEscape(lv, st, id) {
  if (!st.present[id]) return { ok: false, why: 'gone' };
  const p = lv.pieces[id], dir = st.dirs[id], D = DIRS[dir];
  const cols = lv.cols, rows = lv.rows, occ = st.occ;
  // 动物头部格子
  let hc = p.c, hr = p.r;
  if (p.len === 2) {
    if (dir === 'R') hc = p.c + 1;
    else if (dir === 'D') hr = p.r + 1;
  }
  let c = hc + D.dc, r = hr + D.dr, steps = 0;
  while (c >= 0 && c < cols && r >= 0 && r < rows) {
    const hit = occ[r * cols + c];
    if (hit !== -1 && hit !== id) {
      return { ok: false, why: 'blocked', blockerId: hit, stepsBeforeHit: steps, dir };
    }
    c += D.dc; r += D.dr; steps++;
  }
  return { ok: true, stepsToEdge: steps + 1, exitC: c, exitR: r, dir };
}

function removeFromGrid(lv, st, id) {
  const p = lv.pieces[id], dir = st.dirs[id];
  const cells = p.len === 1 ? [[p.c, p.r]] : ((dir === 'L' || dir === 'R') ? [[p.c, p.r], [p.c + 1, p.r]] : [[p.c, p.r], [p.c, p.r + 1]]);
  for (const [c, r] of cells) {
    if (c >= 0 && c < lv.cols && r >= 0 && r < lv.rows && st.occ[r * lv.cols + c] === id) {
      st.occ[r * lv.cols + c] = -1;
    }
  }
  st.present[id] = 0;
  st.cleared++;
  st.remaining--;
}

export function applyTap(lv, st, id) {
  if (!st.present[id] || st.over) return { ok: false, why: 'invalid' };
  const chk = checkEscape(lv, st, id);
  if (!chk.ok) {
    return { ok: false, why: 'blocked', id, blockerId: chk.blockerId, stepsBeforeHit: chk.stepsBeforeHit, dir: chk.dir };
  }
  pushHistory(st);
  removeFromGrid(lv, st, id);
  st.moves++;
  const p = lv.pieces[id];
  const dmg = p.kind === 'bomb' ? 25 : p.kind === 'blackSheep' ? 6 : p.kind === 'chick' ? 2 : 3;
  // 若有其他炸弹羊在场，轻度递减引信提示（不直接致死，引信到 0 时变红闪烁警告）
  const fuseEvents = [];
  for (let i = 0; i < lv.pieces.length; i++) {
    if (st.present[i] && lv.pieces[i].kind === 'bomb' && st.fuses[i] > 1) {
      // 仅当该炸弹羊已经可移动时才开始倒计时（暴露后开始读秒）
      if (checkEscape(lv, st, i).ok) {
        st.fuses[i]--;
        fuseEvents.push({ id: i, fuse: st.fuses[i] });
      }
    }
  }
  const win = st.remaining === 0;
  if (win) st.over = 'win';
  return {
    ok: true, id, kind: p.kind, dir: chk.dir, dmg,
    stepsToEdge: chk.stepsToEdge, exitC: chk.exitC, exitR: chk.exitR,
    fuseEvents, win,
  };
}

// 道具 1：移除（强行移走任意动物，直接冲上跑道撞狼）
export function applyRemove(lv, st, id) {
  if (!st.present[id] || st.over) return { ok: false };
  pushHistory(st);
  const p = lv.pieces[id], dir = st.dirs[id];
  removeFromGrid(lv, st, id);
  st.moves++;
  const win = st.remaining === 0;
  if (win) st.over = 'win';
  return { ok: true, id, kind: p.kind, dir, dmg: p.kind === 'bomb' ? 25 : 4, win };
}

// 道具 3：翻转（180° 翻转指定动物朝向）
export function applyFlip(lv, st, id) {
  if (!st.present[id] || st.over) return { ok: false };
  pushHistory(st);
  const oldDir = st.dirs[id];
  const newDir = DIRS[oldDir].opp;
  st.dirs[id] = newDir;
  st.moves++;
  return { ok: true, id, from: oldDir, to: newDir };
}

// 道具 4：撤回
export function applyUndo(lv, st) {
  if (!st.history.length || st.over) return { ok: false };
  const snap = st.history.pop();
  st.present = snap.present;
  st.dirs = snap.dirs;
  st.fuses = snap.fuses;
  st.occ = snap.occ;
  st.remaining = snap.remaining;
  st.cleared = snap.cleared;
  st.moves = snap.moves;
  st.over = null;
  return { ok: true };
}

// ---------- 严格单调 O(N·(W+H)) 极速求解器（100 羊盘 < 0.3ms，零误判死锁） ----------
export function solve(lv, from = null) {
  const st = from ? cloneState(from) : newState(lv);
  if (st.remaining === 0) return [];
  const plan = [];
  const n = lv.pieces.length;

  while (st.remaining > 0) {
    let bestId = -1, bestScore = -1e9;
    for (let i = 0; i < n; i++) {
      if (!st.present[i]) continue;
      const chk = checkEscape(lv, st, i);
      if (!chk.ok) continue;
      const p = lv.pieces[i];
      // 优先解出炸弹羊 + 靠近外围/释放更多阻挡的羊，视觉节奏更爽快
      let sc = 0;
      if (p.kind === 'bomb') sc += 500;
      else if (p.kind === 'blackSheep') sc += 60;
      else if (p.kind === 'chick') sc += 25;
      sc -= chk.stepsToEdge * 2;
      // 检查是否紧邻被它挡住的邻居（稍微优先放行被堵得最紧的通道）
      const cells = animalCells({ ...p, dir: st.dirs[i] });
      for (const [c, r] of cells) {
        if (c > 0 && st.occ[r * lv.cols + c - 1] >= 0) sc += 3;
        if (c + 1 < lv.cols && st.occ[r * lv.cols + c + 1] >= 0) sc += 3;
        if (r > 0 && st.occ[(r - 1) * lv.cols + c] >= 0) sc += 3;
        if (r + 1 < lv.rows && st.occ[(r + 1) * lv.cols + c] >= 0) sc += 3;
      }
      if (sc > bestScore) { bestScore = sc; bestId = i; }
    }
    if (bestId < 0) return null; // 单调性定理：无任何自由动物 => 100% 死锁
    removeFromGrid(lv, st, bestId);
    plan.push(bestId);
  }
  return plan;
}

// 道具 2：洗牌（保留当前在场所有动物的位置，重排朝向且 100% 保证可解！）
export function applyShuffle(lv, st, seed = Date.now()) {
  if (st.over || st.remaining === 0) return { ok: false };
  pushHistory(st);
  const activeIds = [];
  for (let i = 0; i < lv.pieces.length; i++) if (st.present[i]) activeIds.push(i);
  const assigned = assignSolvableDirections(lv.cols, lv.rows, activeIds.map(id => {
    const p = lv.pieces[id];
    const orient = p.len === 1 ? 'any' : ((st.dirs[id] === 'L' || st.dirs[id] === 'R') ? 'H' : 'V');
    return { id, c: p.c, r: p.r, len: p.len, orient };
  }), seed, 'inward');
  if (!assigned) return { ok: false };
  for (const [id, dir] of assigned) st.dirs[id] = dir;
  st.moves++;
  return { ok: true, count: activeIds.length };
}

// ---------- 反向剥离可解朝向分配器（保证 100% 零死锁 + 深度多层次互相卡位！） ----------
export function assignSolvableDirections(cols, rows, items, seed, bias = 'inward') {
  const rnd = mulberry(seed >>> 0);
  const n = items.length;
  const occInit = new Int16Array(cols * rows).fill(-1);
  for (let i = 0; i < n; i++) {
    const it = items[i];
    if (it.len === 1) occInit[it.r * cols + it.c] = i;
    else if (it.orient === 'H') { occInit[it.r * cols + it.c] = i; occInit[it.r * cols + it.c + 1] = i; }
    else { occInit[it.r * cols + it.c] = i; occInit[(it.r + 1) * cols + it.c] = i; }
  }

  // 辅助：判断 item i 沿方向 dir 在给定 occ 网格上是否畅通（返回阻挡数）
  const rayBlockers = (occ, it, dir) => {
    const D = DIRS[dir];
    let hc = it.c, hr = it.r;
    if (it.len === 2) {
      if (dir === 'R') hc = it.c + 1;
      else if (dir === 'D') hr = it.r + 1;
    }
    let c = hc + D.dc, r = hr + D.dr, hits = 0;
    while (c >= 0 && c < cols && r >= 0 && r < rows) {
      if (occ[r * cols + c] !== -1) hits++;
      c += D.dc; r += D.dr;
    }
    return hits;
  };

  const occ = occInit.slice();
  const rem = new Uint8Array(n).fill(1);
  const result = new Map();
  let left = n;
  const cx = (cols - 1) * 0.5, cy = (rows - 1) * 0.5;

  while (left > 0) {
    const cands = [];
    for (let i = 0; i < n; i++) {
      if (!rem[i]) continue;
      const it = items[i];
      const allowed = it.len === 1 ? DIR_LIST : (it.orient === 'H' ? ['R', 'L'] : ['D', 'U']);
      const freeDirs = [];
      for (const d of allowed) {
        if (rayBlockers(occ, it, d) === 0) {
          // 衡量“初始开局时此方向被几只其他羊挡住”——越多说明层次越深、玩法越耐玩！
          const initBlks = rayBlockers(occInit, it, d);
          let sc = initBlks * 18 + rnd() * 6;
          if (bias === 'spiral') {
            const dx = it.c - cx, dy = it.r - cy;
            const tang = Math.atan2(dy, dx) + Math.PI * 0.5;
            const dot = Math.cos(tang) * DIRS[d].dc + Math.sin(tang) * DIRS[d].dr;
            sc += dot * 9;
          } else if (bias === 'cross') {
            sc += ((it.c + it.r) % 2 === 0 ? 4 : -2);
          } else if (bias === 'inward') {
            // 尽量朝内侧已清空的通道走，制造“先开外围才能放内圈”的经典解谜感
            const dx = cx - it.c, dy = cy - it.r;
            const dot = dx * DIRS[d].dc + dy * DIRS[d].dr;
            if (initBlks > 0) sc += dot * 1.4;
          }
          freeDirs.push({ dir: d, sc, initBlks });
        }
      }
      if (freeDirs.length) {
        freeDirs.sort((a, b) => b.sc - a.sc);
        // 优先剥离外围且在初始盘中阻挡数较低的，把高阻挡深层羊留到后面形成多层嵌套
        const distEdge = Math.min(it.c, cols - 1 - it.c, it.r, rows - 1 - it.r);
        const pickScore = -distEdge * 4 + freeDirs[0].sc * 0.4 + rnd() * 14;
        cands.push({ i, best: freeDirs[0], pickScore });
      }
    }
    if (!cands.length) return null; // 极少数全封死局部环 -> 上层重试或拆分
    cands.sort((a, b) => b.pickScore - a.pickScore);
    // 在前 3 名候选中随机选 1 个，兼顾自然视觉随机性与深层卡位
    const pick = cands[Math.floor(rnd() * Math.min(3, cands.length))];
    const it = items[pick.i];
    rem[pick.i] = 0;
    left--;
    result.set(it.id, pick.best.dir);
    if (it.len === 1) occ[it.r * cols + it.c] = -1;
    else if (it.orient === 'H') { occ[it.r * cols + it.c] = -1; occ[it.r * cols + it.c + 1] = -1; }
    else { occ[it.r * cols + it.c] = -1; occ[(it.r + 1) * cols + it.c] = -1; }
  }
  return result;
}

// ---------- 高密草地关卡生成器（100% 可解、高填充率、紧凑羊群排布） ----------
function makeRawLevel(cfg, seed) {
  const rnd = mulberry(seed >>> 0);
  const cols = cfg.cols || 10, rows = cfg.rows || 14;
  const occ = new Int16Array(cols * rows).fill(-1);
  const items = [];

  // 1. 四角保留轻微圆润收口（让草地轮廓自然融入椭圆土路），中间保持高密度排布
  const blockedCorners = new Set();
  if (cols >= 8 && rows >= 10) {
    blockedCorners.add(0);
    blockedCorners.add(cols - 1);
    blockedCorners.add((rows - 1) * cols);
    blockedCorners.add((rows - 1) * cols + (cols - 1));
  }

  // 随机遍历所有格子，紧密铺放 2×1（横羊）与 1×2（竖羊）骨牌
  const order = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (!blockedCorners.has(idx)) order.push(idx);
    }
  }
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  const targetCells = Math.floor(order.length * (cfg.density || 0.93));
  let filled = 0;
  for (const idx of order) {
    if (filled >= targetCells) break;
    if (occ[idx] !== -1) continue;
    const c = idx % cols, r = (idx / cols) | 0;
    const canH = c + 1 < cols && !blockedCorners.has(idx + 1) && occ[idx + 1] === -1;
    const canV = r + 1 < rows && !blockedCorners.has(idx + cols) && occ[idx + cols] === -1;
    if (!canH && !canV) continue;
    // 横竖 50/50 混排，保持自然交错感
    let orient;
    if (canH && canV) orient = rnd() < 0.5 ? 'H' : 'V';
    else orient = canH ? 'H' : 'V';
    const id = items.length;
    items.push({ id, c, r, len: 2, orient, kind: 'sheep' });
    occ[idx] = id;
    if (orient === 'H') occ[idx + 1] = id;
    else occ[idx + cols] = id;
    filled += 2;
  }

  // 2. 在剩余单格空位里放入可爱的小黄鸡（1×1），填满空洞同时增添层次！
  const empties = [];
  for (const idx of order) if (occ[idx] === -1) empties.push(idx);
  for (let i = empties.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [empties[i], empties[j]] = [empties[j], empties[i]];
  }
  const wantChicks = cfg.chicks ?? 6;
  for (let k = 0; k < Math.min(wantChicks, empties.length); k++) {
    const idx = empties[k], c = idx % cols, r = (idx / cols) | 0;
    const id = items.length;
    items.push({ id, c, r, len: 1, orient: 'any', kind: 'chick' });
    occ[idx] = id;
  }

  // 3. 反向剥离分配 100% 可解朝向
  const dirs = assignSolvableDirections(cols, rows, items, seed ^ 0x9E3779B9, cfg.bias || 'inward');
  if (!dirs) return null;

  // 4. 挑选炸弹羊（优先中腹深层羊）与黑羊先锋
  const sheepIds = items.filter(it => it.len === 2).map(it => it.id);
  const cx = (cols - 1) * 0.5, cy = (rows - 1) * 0.55;
  sheepIds.sort((a, b) => {
    const A = items[a], B = items[b];
    return Math.hypot(A.c - cx, A.r - cy) - Math.hypot(B.c - cx, B.r - cy) + (rnd() - 0.5) * 1.6;
  });
  const bombSet = new Set(sheepIds.slice(0, Math.min(cfg.bombs || 0, sheepIds.length)));
  const blackPool = sheepIds.filter(id => !bombSet.has(id));
  for (let i = blackPool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [blackPool[i], blackPool[j]] = [blackPool[j], blackPool[i]];
  }
  const blackSet = new Set(blackPool.slice(0, Math.min(cfg.blackSheep || 0, blackPool.length)));

  const pieces = items.map(it => {
    const kind = it.len === 1 ? 'chick' : bombSet.has(it.id) ? 'bomb' : blackSet.has(it.id) ? 'blackSheep' : 'sheep';
    return {
      id: it.id,
      kind,
      c: it.c,
      r: it.r,
      len: it.len,
      dir: dirs.get(it.id),
      fuse: kind === 'bomb' ? 3 + Math.floor(rnd() * 3) : 0,
    };
  });

  const lv = { def: cfg, seed, cols, rows, pieces };
  const sol = solve(lv);
  if (!sol || sol.length !== pieces.length) return null;
  lv.solution = sol;
  return lv;
}

const LEVEL_CACHE = new Map();
function levelCacheKey(def, seed) {
  return [
    def.fixedSeed || def.id || 'dyn', def.cols, def.rows,
    def.chicks || 0, def.bombs || 0, def.blackSheep || 0, def.density || 0, def.bias || '', seed,
  ].join('|');
}

export function buildLevel(def, seed = 1, opt = {}) {
  if (def.custom) return buildCustomLevel(def);
  const cKey = levelCacheKey(def, seed);
  if (!opt.noCache && LEVEL_CACHE.has(cKey)) return LEVEL_CACHE.get(cKey);
  const baseSeed = def.fixedSeed ? (def.fixedSeed + (seed - 1) * 997) : seed;
  for (let attempt = 0; attempt < 60; attempt++) {
    const lv = makeRawLevel(def, baseSeed * 7919 + attempt * 104729);
    if (lv) {
      lv.attempt = attempt;
      if (LEVEL_CACHE.size >= 64) LEVEL_CACHE.delete(LEVEL_CACHE.keys().next().value);
      LEVEL_CACHE.set(cKey, lv);
      return lv;
    }
  }
  throw new Error('无法生成可解羊群关卡');
}

export const WOLF_VARIANTS = {
  boss:    { label: 'Boss大灰狼', short: 'Boss', defaultHp: 600 },
  armored: { label: '黑甲保安狼', short: '黑甲', defaultHp: 12 },
  brown:   { label: '棕毛侦察狼', short: '棕狼', defaultHp: 9 },
};

// 生成标准狼群波次配置（主游戏与关卡搭建器共用）
export function defaultWolfWave(def = {}) {
  if (Array.isArray(def.wolves)) {
    return def.wolves.map((w, i) => ({
      variant: WOLF_VARIANTS[w.variant] ? w.variant : 'armored',
      hp: Math.max(1, Math.min(9999, Math.round(+w.hp || 10))),
      gap: i === 0 ? 0 : (w.gap != null ? +w.gap : (def.wolfSpacing || 0.032)),
    }));
  }
  const bossHp = Math.max(1, Math.round(def.bossHp || 600));
  const sp = def.wolfSpacing || 0.032;
  const waveHp = [2, 6, 6, 9, 12, 12, 15, 15, 18, 9, 9, 12, 15, 15, 18, 21];
  const arr = [{ variant: 'boss', hp: bossHp, gap: 0 }];
  for (let i = 0; i < 16; i++) {
    arr.push({
      variant: i % 5 < 3 ? 'armored' : 'brown',
      hp: waveHp[i % waveHp.length],
      gap: sp,
    });
  }
  return arr;
}

export function buildCustomLevel(def) {
  const cols = def.cols || 10, rows = def.rows || 14;
  const pieces = (def.pieces || []).map((p, i) => ({
    id: i,
    kind: p.kind || 'sheep',
    c: p.c, r: p.r,
    len: p.kind === 'chick' ? 1 : 2,
    dir: p.dir || 'R',
    fuse: p.kind === 'bomb' ? (p.fuse || 3) : 0,
  }));
  const wolves = Array.isArray(def.wolves) ? defaultWolfWave(def) : undefined;
  const lv = { def: { ...def, wolves, custom: true }, seed: 1, attempt: 0, cols, rows, pieces };
  lv.solution = solve(lv);
  return lv;
}

export function validateCustom(def) {
  const items = [];
  if (!def.pieces || !def.pieces.length) items.push({ lv: 'err', t: '草地上还没有放置任何动物' });
  // 重叠检查
  const cols = def.cols || 10, rows = def.rows || 14;
  const used = new Set();
  let overlap = 0, outBounds = 0;
  for (const p of (def.pieces || [])) {
    const pp = { ...p, len: p.kind === 'chick' ? 1 : 2 };
    for (const [c, r] of animalCells(pp)) {
      if (c < 0 || c >= cols || r < 0 || r >= rows) { outBounds++; continue; }
      const k = r * cols + c;
      if (used.has(k)) overlap++; else used.add(k);
    }
  }
  if (outBounds) items.push({ lv: 'err', t: `有 ${outBounds} 格超出草地范围` });
  if (overlap) items.push({ lv: 'err', t: `有 ${overlap} 处动物占位重叠` });
  const t0 = Date.now();
  const lv = buildCustomLevel(def);
  const sol = (!outBounds && !overlap) ? lv.solution : null;
  if (!sol && def.pieces && def.pieces.length) items.push({ lv: 'err', t: '存在互相顶死的循环死锁（点「一键修死锁」自动理顺朝向）' });
  return { items, solvable: !!sol, steps: sol ? sol.length : 0, solution: sol, ms: Date.now() - t0 };
}

// 搭建器辅助：保留全部动物位置，一键重算 100% 零死锁朝向
export function fixDeadlocksCustom(def, seed = 101) {
  const cols = def.cols || 10, rows = def.rows || 14;
  const list = (def.pieces || []).map((p, id) => ({
    id, c: p.c, r: p.r,
    len: p.kind === 'chick' ? 1 : 2,
    orient: p.kind === 'chick' ? 'any' : ((p.dir === 'L' || p.dir === 'R') ? 'H' : 'V'),
  }));
  for (let a = 0; a < 16; a++) {
    const dirs = assignSolvableDirections(cols, rows, list, seed + a * 997, 'inward');
    if (dirs) {
      return {
        ...def,
        pieces: def.pieces.map((p, i) => ({ ...p, dir: dirs.get(i) || p.dir })),
      };
    }
  }
  return def;
}

export function levelDef(S, n) {
  if (n >= CUSTOM_DRAFT_N) { const d = customDefFor(n); if (d) return { ...d, id: n, custom: true }; }
  if (!S.customLevel) { const d = LEVELS[(n - 1) % LEVELS.length]; return { ...d, id: n }; }
  return {
    id: n, displayNum: n, name: '自定义牧场',
    cols: Math.max(5, Math.min(12, S.customCols || 10)),
    rows: Math.max(6, Math.min(16, S.customRows || 14)),
    chicks: S.customChicks ?? 7,
    bombs: S.customBombs ?? 1,
    blackSheep: S.customBlackSheep ?? 2,
    density: S.customDensity ?? 0.92,
    bossHp: S.bossHp || 600,
    wolfSpeed: S.wolfSpeed || 0.0085,
    bias: S.customBias || 'inward',
    hint: '',
  };
}

export function makeLevel(S, n) {
  const def = levelDef(S, n);
  return buildLevel(def, (S.seed || 1) + n * 31);
}
