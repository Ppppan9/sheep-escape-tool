// 羊群突围（小羊跑跑 / 箭头like 华容道变种 + 狼群环形防线）· 主程序（60fps 渲染 + 物理撞击 + 狼群推进 + 自动通关 + 录制 + AE / H5 导出）
import {
  STAGE, MEADOW, DIRS, LEVELS, CUSTOM, CUSTOM_DRAFT_N, isCustomN, defaultWolfWave,
  gridMetrics, localToWorld, worldToLocal, cellLocal, animalLocalCenter, buildTrackGeometry,
  newState, checkEscape, applyTap, applyRemove, applyShuffle, applyFlip, applyUndo,
  solve, makeLevel,
} from './core.js';
import * as ART from './art.js';
import { sfx, setAudio, resumeAudio, getAudioStream } from './audio.js';
import { SCHEMA, DEFAULTS, SETTINGS_VERSION } from './settings.js';
import { createAERecorder } from './ae/recorder.js';
import { exportH5PlayableFromPage, applyPlayableMode, isPlayableNoHand } from './h5/index.js';
import { DEFAULT_HAND } from './default_hand.js';
import { createBuilder } from './builder.js';

const PLAYABLE = window.__PLAYABLE__ || null;
const H5_NO_HAND = isPlayableNoHand();
const LS_KEY = 'sheepEscapeTool.settings.v1';

// ---------------- 设置与持久化 ----------------
const S = { ...DEFAULTS };
try {
  const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
  if (saved && saved.__v === SETTINGS_VERSION) Object.assign(S, saved);
} catch (e) {}
if (PLAYABLE && PLAYABLE.settings) Object.assign(S, PLAYABLE.settings);
function saveSettings() {
  if (PLAYABLE) return;
  try { localStorage.setItem(LS_KEY, JSON.stringify({ ...S, __v: SETTINGS_VERSION })); } catch (e) {}
}

// ---------------- DOM 与画布 ----------------
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const W = STAGE.w, H = STAGE.h, U = W / 720;
canvas.width = W; canvas.height = H;
const $ = id => document.getElementById(id);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const easeOut = t => 1 - (1 - t) * (1 - t);
const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const easeBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const tweens = [];
function tween(dur, fn, ease = easeOut) {
  return new Promise(res => {
    if (dur <= 1) { fn(1, 1); res(); return; }
    tweens.push({ t0: performance.now(), dur, fn, ease, res });
  });
}

let toastT = 0;
function toast(msg, ms = 1900) {
  const el = $('toast'); if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------------- 图片与手指 ----------------
const IMG = { handImage: null, endIcon: null };
function loadImg(key, src) {
  if (!src) { IMG[key] = null; return; }
  const im = new Image(); im.onload = () => { IMG[key] = im; drawHandPreview(); }; im.src = src;
}
loadImg('handImage', S.handImage);

const HAND = { x: W * 0.8, y: H * 1.12, visible: false, alpha: 0, press: 0 };
const AUTO = { running: false, token: 0 };
const REC = { rec: null, chunks: [], t0: 0, auto: false, list: [] };

let LV = null, ST = null, G = null, TRACK = null, METRICS = null;
let fxId = 0;

function endCardHidesHand() { return G && G.panel === 'end' && !S.endCardHand; }
function handCursorHidden() { return !H5_NO_HAND && S.hideCursor && (AUTO.running || (S.manualHand && HAND.visible)) && !endCardHidesHand(); }
function updateCursor() { const c = handCursorHidden() ? 'none' : 'pointer'; if (canvas.style.cursor !== c) canvas.style.cursor = c; }

// ---------------- 显示列表（仅 AE 录制时记录，日常零分配） ----------------
let FRAME = { items: [] };
let aeRecording = false;
function put(id, A, x, y, o) {
  let sx = U, sy = U, a = 1, rot = 0, crop = 1, ax = A.ox / A.w, ay = A.oy / A.h;
  if (o) {
    if (o.sx !== undefined) { sx = o.sx * U; sy = (o.sy !== undefined ? o.sy : o.sx) * U; }
    else if (o.sy !== undefined) { sy = o.sy * U; }
    if (o.a !== undefined) a = o.a;
    if (o.rot) rot = o.rot;
    if (o.crop !== undefined) crop = o.crop;
    if (o.ax !== undefined) ax = o.ax;
    if (o.ay !== undefined) ay = o.ay;
  }
  if (a <= 0.002) return;
  const dw = A.w * sx, dh = A.h * sy;
  if (rot === 0 && a >= 0.999 && crop === 1) {
    ctx.drawImage(A.canvas, x - ax * dw, y - ay * dh, dw, dh);
  } else {
    ctx.save();
    if (a < 0.999) ctx.globalAlpha = a;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (crop < 1) ctx.drawImage(A.canvas, 0, 0, A.canvas.width * crop, A.canvas.height, -ax * dw, -ay * dh, dw * crop, dh);
    else ctx.drawImage(A.canvas, -ax * dw, -ay * dh, dw, dh);
    ctx.restore();
  }
  if (aeRecording) FRAME.items.push({ id, key: A.key, A, x, y, sx, sy, rot, a, ax, ay, crop });
}

// ---------------- 静态背景缓存 ----------------
let bgCanvas = null, bgKey = '';
function drawBackground() {
  const key = [W, H, LV ? LV.cols : 0, LV ? LV.rows : 0, S.boardTilt, S.skyTop, S.skyMid, S.grass1, S.grass2, S.trackCol1, S.trackCol2].join('|');
  if (key !== bgKey && LV && TRACK) {
    if (!bgCanvas) bgCanvas = document.createElement('canvas');
    bgCanvas.width = W; bgCanvas.height = H;
    ART.drawMeadowBackground(bgCanvas.getContext('2d'), W, H, S, LV, TRACK);
    bgKey = key;
  }
  if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0);
}

// ---------------- 狼群队列初始化与实时推进 ----------------
function initWolves(lv) {
  const hasCustom = Array.isArray(lv.def.wolves);
  const spec = hasCustom
    ? defaultWolfWave(lv.def)
    : defaultWolfWave({ ...lv.def, bossHp: lv.def.bossHp || S.bossHp || 600 });
  const defGap = lv.def.wolfSpacing || 0.032;
  let off = 0;
  return spec.map((w, i) => {
    if (i > 0) off += (w.gap != null ? w.gap : defGap);
    return {
      id: i,
      variant: w.variant,
      hp: w.hp,
      maxHp: w.hp,
      offset: off,
      hitT: 0,
    };
  });
}

function updateWolves(dt, now) {
  if (!G || !S.wolfEnabled || G.over || G.panel || G.paused) return;
  if (!G.wolves.length) return;
  let leadS = Infinity;
  for (const w of G.wolves) {
    if (w.hp > 0) leadS = Math.min(leadS, G.wolfHeadS + w.offset);
  }
  if (!isFinite(leadS)) return;

  const baseSpd = (LV.def.wolfSpeed || 0.0085) * (S.wolfSpeedMul || 1.0);
  // 逆时针沿土路推进（s 从 0.96 逐渐减小，走到 0.06 绕场一周包围草地）
  G.wolfHeadS = Math.max(0.04, G.wolfHeadS - baseSpd * dt);
  leadS -= baseSpd * dt;

  // 触发左侧土路 TNT 红炸药（当领头存活狼走到 s <= 0.64 时自动引爆保护牧场！）
  if (G.tntLeft > 0 && leadS <= 0.64) {
    triggerTrackTnt();
  }

  // 若领头存活狼绕满一整圈（到达底部右侧 s <= 0.08），触发失败
  if (S.allowFail && leadS <= 0.08) {
    onFail();
  }
}

function triggerTrackTnt() {
  if (!G || G.tntLeft <= 0 || G.over || G.panel) return false;
  G.tntLeft--;
  const pos = TRACK.tntPos;
  sfx('Boom');
  G.shakeT = performance.now(); G.shakeAmp = 10;
  G.booms.push({ id: ++fxId, x: pos.x, y: pos.y, t0: performance.now(), dur: 460 });
  // 炸伤前排狼并大幅击退整条狼队！
  const dmg = 45;
  for (const w of G.wolves) {
    if (w.hp <= 0) continue;
    const ws = G.wolfHeadS + w.offset;
    if (ws <= 0.98 && Math.abs(ws - 0.55) < 0.25) {
      w.hp = Math.max(w.variant === 'boss' ? 1 : 0, w.hp - dmg);
      w.hitT = performance.now();
    }
  }
  G.wolfHeadS = Math.min(0.95, G.wolfHeadS + 0.16 * (S.sheepKnockback || 1));
  if (S.dmgPopup) spawnFloater(`BOOM -${dmg}`, pos.x, pos.y - 36, { size: 34, grad: ['#fff678', '#ff591a'] });
  showTip('💥 土路 TNT 引爆，狼群被大幅击退！', 1800);
  return true;
}

// ---------------- 粒子、烟尘、飘字、提示 ----------------
function showTip(text, ms = 2200) {
  if (!S.showHints || !G) return;
  for (let i = G.tips.length - 1; i >= 0; i--) if (G.tips[i].text === text) G.tips.splice(i, 1);
  G.tips.push({ text, t0: performance.now(), dur: ms });
}
function spawnFloater(text, x, y, o = {}) {
  G.floaters.push({ id: 'fl_' + (++fxId), text, x, y, t0: performance.now(), dur: o.dur || 680, vy: o.vy ?? -52, size: o.size || 28, fill: o.fill || '#ffe84d', stroke: o.stroke || '#3a1a04', grad: o.grad });
}
function spawnDust(x, y, big = false) {
  if (!S.dustTrail || !G) return;
  const now = performance.now();
  const cnt = big ? 2 : 1;
  for (let i = 0; i < cnt; i++) {
    G.dusts.push({
      id: 'd_' + (++fxId),
      x: x + rand(-11, 11), y: y + rand(-9, 9),
      vx: rand(-18, 18), vy: rand(-18, 8),
      t0: now, dur: rand(340, 520), sc: rand(big ? 0.85 : 0.65, big ? 1.38 : 1.05),
    });
  }
}
function rainConfetti(n) {
  const cols = ['#ff4252', '#ffe03b', '#36d6ff', '#52f06a', '#ff78b8', '#b880ff', '#ffa630'];
  for (let i = 0; i < n; i++) {
    const isRibbon = i % 3 === 0;
    G.parts.push({
      id: 'p_' + (++fxId), kind: isRibbon ? 'ribbon' : 'conf', col: cols[i % cols.length],
      x: rand(20 * U, W - 20 * U), y: -rand(0, H * 0.25),
      vx: rand(-90, 90) * U, vy: rand(230, 580) * U,
      rot: rand(-0.6, 0.6), vr: isRibbon ? rand(-2.5, 2.5) : rand(-11, 11),
      t0: performance.now() + rand(0, 380), life: rand(2000, 3200),
      size: rand(0.85, 1.3), g: (isRibbon ? 95 : 140) * U,
    });
  }
}

// ---------------- 新开一局 ----------------
let gameGen = 0;
function buildGame(n) {
  const gen = ++gameGen;
  stopAuto(true);
  LV = makeLevel(S, n);
  ST = newState(LV);
  METRICS = gridMetrics(LV, S.boardTilt);
  TRACK = buildTrackGeometry(S.boardTilt);
  bgKey = '';

  G = {
    gen, n,
    over: null, panel: null, panelT: 0, cleared: false, paused: false,
    mode: null, // null | 'remove' | 'flip'
    wolves: initWolves(LV),
    wolfHeadS: LV.def.wolfHeadS != null ? LV.def.wolfHeadS : 0.815,
    tntLeft: LV.def.tntCount != null ? LV.def.tntCount : (S.tntCount ?? 1),
    runners: [],     // 正在冲出草地并沿跑道顺时针飞奔撞狼的动物
    bonks: new Map(),// 被阻挡撞晕弹回动画 { id -> { t0, dur, dx, dy } }
    dizzies: new Map(), // 阻挡者被撞时的抖动与冒星星 { id -> { t0, dur } }
    hops: new Map(), // 洗牌/翻转弹跳动画
    hits: [],        // 撞狼星爆
    arcs: [],        // 冲撞弯月冲击波弧
    booms: [],       // 爆炸特效
    dusts: [],       // 奔跑浓密烟尘
    shakeT: 0, shakeAmp: 0, // 微震屏反馈
    floaters: [],
    tips: [],
    parts: [],
    ripples: [],
  };
  if (LV.def.hint) showTip(LV.def.hint, 2800);
  updateStatus();
  syncLevelSelect();
}
function newGame(reset = true, n = null) {
  const target = n != null ? n : (G ? G.n : S.startLevel);
  buildGame(target);
}

// ---------------- 核心交互动作执行 ----------------
function tapAnimal(id) {
  if (!G || G.over || G.panel || !ST.present[id]) return false;
  const p = LV.pieces[id];

  // 1. 处于「移除」道具模式
  if (G.mode === 'remove') {
    const startW = localToWorld(METRICS, animalLocalCenter(METRICS, p).x, animalLocalCenter(METRICS, p).y);
    const dir = ST.dirs[id];
    const r = applyRemove(LV, ST, id);
    G.mode = null;
    if (r.ok) {
      sfx(p.kind === 'chick' ? 'Chick' : 'Dash');
      launchRunner(id, p.kind, dir, r.dmg, startW, startW);
      if (r.win) scheduleWin();
      updateStatus();
    }
    return r.ok;
  }

  // 2. 处于「翻转」道具模式
  if (G.mode === 'flip') {
    const r = applyFlip(LV, ST, id);
    G.mode = null;
    if (r.ok) {
      sfx('Flip');
      G.hops.set(id, { t0: performance.now(), dur: 240 });
      showTip('已将该动物 180° 翻转调头！', 1600);
      updateStatus();
    }
    return r.ok;
  }

  // 3. 普通点击：射线检测是否畅通
  const startL = animalLocalCenter(METRICS, p);
  const startW = localToWorld(METRICS, startL.x, startL.y);
  const res = applyTap(LV, ST, id);
  if (!res.ok) {
    if (res.why === 'blocked') {
      sfx('Bonk');
      const D = DIRS[res.dir];
      const travel = Math.max(0.28, res.stepsBeforeHit + 0.18) * METRICS.cell;
      const endW = localToWorld(METRICS, startL.x + D.dc * travel, startL.y + D.dr * travel);
      const now = performance.now();
      G.bonks.set(id, { t0: now, dur: S.bonkMs || 260, dx: endW.x - startW.x, dy: endW.y - startW.y, hitFired: false, hitX: endW.x, hitY: endW.y, blockerId: res.blockerId });
      G.dizzies.set(res.blockerId, { t0: now + (S.bonkMs || 260) * 0.36, dur: 580 });
    }
    return false;
  }

  // 畅通：发射跑道冲锋小羊（冲出草地 -> 顺时针沿土路飞奔 -> 迎面撞穿狼群！）
  sfx(p.kind === 'chick' ? 'Chick' : 'Dash');
  const D = DIRS[res.dir];
  const exitDist = (res.stepsToEdge + 0.75) * METRICS.cell;
  const edgeW = localToWorld(METRICS, startL.x + D.dc * exitDist, startL.y + D.dr * exitDist);
  launchRunner(id, res.kind, res.dir, res.dmg, startW, edgeW);
  if (res.win) scheduleWin();
  updateStatus();
  return true;
}

function launchRunner(id, kind, dir, dmg, startW, edgeW) {
  const dashDist = Math.hypot(edgeW.x - startW.x, edgeW.y - startW.y);
  const dashDur = Math.max(0.08, dashDist / (S.dashSpeed || 920));
  let s0 = TRACK.nearestS(edgeW.x, edgeW.y);
  // 若离木门极近（s0 > 0.96），让它仍稍微跑过上边缘再出门
  if (s0 > 0.96) s0 = 0.92;
  G.runners.push({
    id: ++fxId, pieceId: id, kind, dir, dmg,
    phase: 'dash', t: 0, dashDur,
    sx: startW.x, sy: startW.y, ex: edgeW.x, ey: edgeW.y,
    x: startW.x, y: startW.y, velAng: Math.atan2(edgeW.y - startW.y, edgeW.x - startW.x),
    s: s0, lastDustT: 0, hitWolves: new Set(), exploded: false,
  });
  // 起跑脚底爆出一团白尘
  spawnDust(startW.x, startW.y, true);
}

function updateRunners(dt, now) {
  if (!G || !G.runners.length) return;
  const trackSpd = S.trackSpeed || 0.52;
  for (let i = G.runners.length - 1; i >= 0; i--) {
    const r = G.runners[i];
    if (r.phase === 'dash') {
      r.t += dt / r.dashDur;
      if (r.t >= 1) {
        r.phase = 'track';
        r.x = r.ex; r.y = r.ey;
      } else {
        const k = r.t;
        r.x = r.sx + (r.ex - r.sx) * k;
        r.y = r.sy + (r.ey - r.sy) * k;
      }
      if (now - r.lastDustT > 26) { r.lastDustT = now; spawnDust(r.x, r.y, false); }
    } else {
      const prevS = r.s;
      r.s += trackSpd * dt;
      const tp = TRACK.sample(Math.min(0.999, r.s));
      r.x = tp.x; r.y = tp.y; r.velAng = tp.ang;
      const ca = Math.cos(tp.ang), sa = Math.sin(tp.ang);
      r.dir = Math.abs(ca) >= Math.abs(sa) ? (ca >= 0 ? 'R' : 'L') : (sa >= 0 ? 'D' : 'U');
      // 跑道上留下浓密连绵的白色棉云尾迹
      if (now - r.lastDustT > 24) { r.lastDustT = now; spawnDust(r.x - ca * 14, r.y - sa * 14, true); }

      // 顺时针飞奔小羊迎面撞击狼群！
      if (S.wolfEnabled && !G.over) {
        for (const w of G.wolves) {
          if (w.hp <= 0 || r.hitWolves.has(w.id)) continue;
          const ws = G.wolfHeadS + w.offset;
          if (ws > 0.99) continue;
          if (prevS <= ws + 0.025 && r.s >= ws - 0.015) {
            r.hitWolves.add(w.id);
            w.hitT = now;
            const wp = TRACK.sample(ws);
            // 弯月冲撞冲击波 + 尖锐黄白火花斩击
            G.arcs.push({ id: ++fxId, x: wp.x, y: wp.y, rot: tp.ang, t0: now, dur: 210 });
            if (r.kind === 'bomb' && !r.exploded) {
              r.exploded = true;
              sfx('Boom');
              G.shakeT = now; G.shakeAmp = 9;
              G.booms.push({ id: ++fxId, x: wp.x, y: wp.y, t0: now, dur: 460 });
              w.hp = Math.max(w.variant === 'boss' ? 1 : 0, w.hp - r.dmg);
              G.wolfHeadS = Math.min(0.94, G.wolfHeadS + 0.09 * (S.sheepKnockback || 1));
              if (S.dmgPopup) spawnFloater(`-${r.dmg}`, wp.x, wp.y - 36, { size: 34, grad: ['#fff678', '#ff591a'] });
            } else {
              w.hp = Math.max(w.variant === 'boss' ? 1 : 0, w.hp - r.dmg);
              G.hits.push({ id: ++fxId, x: wp.x, y: wp.y - 4, rot: rand(-0.6, 0.6), t0: now, dur: 210 });
              if (r.hitWolves.size === 1) {
                sfx('WolfHit', { vol: 0.65 });
                G.shakeT = now; G.shakeAmp = 3.2;
                G.wolfHeadS = Math.min(0.94, G.wolfHeadS + 0.009 * (S.sheepKnockback || 1));
              }
              // 每撞一只狼头顶都升起亮黄绿色粗描边伤害数字
              if (S.dmgPopup) {
                spawnFloater(String(r.dmg), wp.x + rand(-5, 5), wp.y - 36, { size: 26, fill: '#e6f538', stroke: '#2c2408', vy: -68, dur: 640 });
              }
            }
          }
        }
      }
      if (r.s >= 0.995) G.runners.splice(i, 1);
    }
  }
}

function scheduleWin() {
  if (G.cleared) return;
  G.cleared = true; G.over = 'win';
  const gen = G.gen;
  // 让最后几只羊跑一小段撞狼再弹「胜利」聚光灯结算页
  setTimeout(() => {
    if (!G || G.gen !== gen) return;
    sfx('Win');
    if (S.confettiOnWin) rainConfetti(S.confettiCount);
    const isEnd = S.endAfterLevels > 0 && G.n < CUSTOM_DRAFT_N && G.n >= S.endAfterLevels && S.endCard;
    if (isEnd) { G.panel = 'end'; G.panelT = performance.now(); }
    else if (S.winPanel) { G.panel = 'win'; G.panelT = performance.now(); }
    else nextLevel();
    updateStatus();
    if (REC.rec && S.autoStop && (REC.auto || AUTO.running)) {
      const wait = (isEnd ? S.endDelay + 2200 : 1800) + S.tailSec * 1000;
      const rr = REC.rec;
      setTimeout(() => { if (REC.rec === rr) stopRecording(); }, wait);
    }
  }, 620);
}

function onFail() {
  if (G.over) return;
  G.over = 'fail'; G.panel = 'fail'; G.panelT = performance.now();
  sfx('Fail'); updateStatus();
}
function nextLevel() {
  if (G.n >= CUSTOM_DRAFT_N) buildGame(G.n);
  else buildGame(G.n >= LEVELS.length ? 1 : G.n + 1);
}

// ---------------- 渲染：动物 / 狼群 / 特效 / HUD / 弹窗 ----------------
function drawScene(now) {
  const m = METRICS;

  // 1. 左侧土路 TNT 红炸药（若有剩余）
  if (G.tntLeft > 0) {
    const tp = TRACK.tntPos;
    put('prop_tnt', ART.trackTntAsset(G.tntLeft), tp.x * U, tp.y * U);
  }

  // 2. 浓密绵软白色棉云尘团（带漂浮扩撒与平滑消散）
  for (let i = G.dusts.length - 1; i >= 0; i--) {
    const d = G.dusts[i], k = (now - d.t0) / d.dur;
    if (k >= 1) { G.dusts.splice(i, 1); continue; }
    const x = d.x + (d.vx || 0) * k, y = d.y + (d.vy || 0) * k;
    put(d.id, ART.dustAsset(), x * U, y * U, { sx: d.sc * (0.55 + 0.85 * easeOut(k)), a: (1 - k * k) * 0.9 });
  }

  // 3. 狼群纵队（受击受白闪 + 后仰回弹挤压 + 鲜明粗黑边血量数字）
  if (S.wolfEnabled) {
    for (let i = G.wolves.length - 1; i >= 0; i--) {
      const w = G.wolves[i];
      if (w.hp <= 0) continue;
      const ws = G.wolfHeadS + w.offset;
      if (ws > 0.99 || ws < 0.02) continue;
      const tp = TRACK.sample(ws);
      const facingLeft = Math.cos(tp.ang + Math.PI) <= 0;
      const hitAge = now - w.hitT;
      const isFlash = hitAge >= 0 && hitAge < 85;
      const A = ART.wolfAsset(w.variant, facingLeft, isFlash);
      const bob = Math.abs(Math.sin(now * 0.011 + w.id * 1.4)) * 4.5;
      let sx = 1, sy = 1, rot = Math.sin(now * 0.011 + w.id * 1.4) * 0.05;
      if (hitAge >= 0 && hitAge < 180) {
        const hk = 1 - hitAge / 180;
        sx = 1 + 0.22 * hk; sy = 1 - 0.18 * hk;
        rot += (facingLeft ? 0.28 : -0.28) * hk;
      }
      put('wolf_' + w.id, A, tp.x * U, (tp.y - bob) * U, { sx, sy, rot });
      const hpA = ART.textAsset(String(w.hp), { size: w.variant === 'boss' ? 28 : 24, fill: '#ffffff', stroke: '#161210', sw: 5.5, shadow: false });
      put('wolfhp_' + w.id, hpA, tp.x * U, (tp.y - (w.variant === 'boss' ? 66 : 52) - bob) * U);
    }
  }

  // 4. 草地上所有在场动物（自然呼吸微动 + 撞击挤压火星 + 被撞摇晃冒金星）
  const drawList = [];
  for (let i = 0; i < LV.pieces.length; i++) {
    if (!ST.present[i]) continue;
    const p = LV.pieces[i];
    const lc = animalLocalCenter(m, p);
    const wc = localToWorld(m, lc.x, lc.y);
    drawList.push({ id: i, p, x: wc.x, y: wc.y });
  }
  drawList.sort((a, b) => a.y - b.y);

  for (let i = 0; i < drawList.length; i++) {
    const it = drawList[i], p = it.p, dir = ST.dirs[it.id];
    const breath = Math.sin(now * 0.0042 + it.id * 1.37);
    let x = it.x, y = it.y, sx = 1 + 0.022 * breath, sy = 1 - 0.022 * breath, rot = m.tilt;
    // 撞晕弹回位移 + 碰撞瞬间弹出小火星
    const bk = G.bonks.get(it.id);
    if (bk) {
      const k = (now - bk.t0) / bk.dur;
      if (k >= 1) G.bonks.delete(it.id);
      else {
        if (!bk.hitFired && k >= 0.36) {
          bk.hitFired = true;
          G.hits.push({ id: ++fxId, x: bk.hitX, y: bk.hitY, rot: rand(-0.4, 0.4), t0: now, dur: 170 });
        }
        const tri = k < 0.38 ? easeOut(k / 0.38) : easeOut(1 - (k - 0.38) / 0.62);
        x += bk.dx * tri; y += bk.dy * tri;
        if (k > 0.30 && k < 0.56) { sx = 1.22; sy = 0.80; }
      }
    }
    // 被撞抖动与头顶旋转金星
    const dz = G.dizzies.get(it.id);
    let showDizzy = false;
    if (dz) {
      const k = (now - dz.t0) / dz.dur;
      if (k >= 1) G.dizzies.delete(it.id);
      else if (k >= 0) {
        showDizzy = true;
        if (k < 0.42) {
          const wv = Math.sin(k * Math.PI * 7) * (1 - k / 0.42);
          sx = 1 + 0.16 * wv; sy = 1 - 0.14 * wv;
          rot += wv * 0.14;
        }
      }
    }
    // 洗牌/翻转弹跳
    const hp = G.hops.get(it.id);
    if (hp) {
      const k = (now - hp.t0) / hp.dur;
      if (k >= 1) G.hops.delete(it.id);
      else if (k >= 0) { y -= Math.sin(k * Math.PI) * 20; sx = 1 - 0.12 * Math.sin(k * Math.PI); sy = 1 + 0.15 * Math.sin(k * Math.PI); }
    }

    const A = p.kind === 'chick' ? ART.chickAsset(dir, m.cell, S) : ART.sheepAsset(p.kind, dir, m.cell, S, ST.fuses[it.id]);
    put('ani_' + it.id, A, x * U, y * U, { rot, sx, sy });

    if (showDizzy) {
      put('dz_' + it.id, ART.dizzyAsset(), x * U, (y - m.cell * 0.68) * U, { rot: Math.sin(now * 0.025) * 0.28 });
    }
    if (G.mode === 'remove' || G.mode === 'flip') {
      const pulse = 0.55 + 0.35 * Math.sin(now / 150);
      ctx.save(); ctx.strokeStyle = G.mode === 'remove' ? `rgba(255,70,70,${pulse})` : `rgba(80,220,255,${pulse})`;
      ctx.lineWidth = 3.5 * U; ctx.beginPath(); ctx.arc(x * U, y * U, m.cell * 0.65 * U, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }

  // 5. 正在冲刺与沿土路顺时针飞奔的小羊（弹性拉伸 + 活泼颠簸摇摆奔跑！）
  for (let i = 0; i < G.runners.length; i++) {
    const r = G.runners[i];
    const A = r.kind === 'chick' ? ART.chickAsset(r.dir, m.cell, S) : ART.sheepAsset(r.kind, r.dir, m.cell, S, r.kind === 'bomb' ? 1 : 0);
    const gallop = Math.sin(now * 0.032 + r.id * 2.1);
    const bounce = Math.abs(gallop) * 9;
    const isH = r.dir === 'L' || r.dir === 'R';
    const sx = isH ? (1.10 + 0.06 * gallop) : (0.94 - 0.05 * gallop);
    const sy = isH ? (0.92 - 0.05 * gallop) : (1.10 + 0.06 * gallop);
    const trotRot = (r.phase === 'dash' ? m.tilt : 0) + gallop * 0.13;
    put('run_' + r.id, A, r.x * U, (r.y - bounce) * U, { rot: trotRot, sx, sy });
  }

  // 6. 冲撞弯月冲击波 + 尖锐黄白火花斩击 + TNT 大爆炸
  for (let i = G.arcs.length - 1; i >= 0; i--) {
    const ac = G.arcs[i], k = (now - ac.t0) / ac.dur;
    if (k >= 1) { G.arcs.splice(i, 1); continue; }
    put('fx_a_' + ac.id, ART.shockArcAsset(), ac.x * U, ac.y * U, { rot: ac.rot, sx: 0.65 + 0.65 * easeOut(k), a: 1 - k });
  }
  for (let i = G.hits.length - 1; i >= 0; i--) {
    const ht = G.hits[i], k = (now - ht.t0) / ht.dur;
    if (k >= 1) { G.hits.splice(i, 1); continue; }
    put('fx_h_' + ht.id, ART.hitStarAsset(), ht.x * U, ht.y * U, { sx: 0.45 + 0.85 * easeOut(k), a: k > 0.55 ? (1 - k) / 0.45 : 1, rot: (ht.rot || 0) + k * 0.35 });
  }
  for (let i = G.booms.length - 1; i >= 0; i--) {
    const bm = G.booms[i], k = (now - bm.t0) / bm.dur;
    if (k >= 1) { G.booms.splice(i, 1); continue; }
    put('fx_b_' + bm.id, ART.explosionAsset(), bm.x * U, bm.y * U, { sx: 0.4 + 1.05 * easeOut(k), a: k > 0.6 ? (1 - k) / 0.4 : 1, rot: k * 0.4 });
  }
}

function drawHud() {
  if (!S.hudShow) return;
  put('hud_gear', ART.gearBtnAsset(), 66 * U, 122 * U);
  const lvNum = LV.def.custom ? (LV.def.name || '自定义') : `第 ${LV.def.displayNum ?? G.n} 关`;
  put('hud_title', ART.textAsset(lvNum, { size: 52, fill: '#ffffff', stroke: '#101424', sw: 8.5 }), 360 * U, 124 * U);
  if (S.showWechatCapsule && !H5_NO_HAND) put('hud_wxcap', ART.wechatCapsuleAsset(), 616 * U, 118 * U);
}

function boosterLayout() {
  const y = 1474 * U;
  return [
    { k: 'remove',  label: '移除', x: 98 * U,  y },
    { k: 'shuffle', label: '洗牌', x: 272 * U, y },
    { k: 'flip',    label: '翻转', x: 446 * U, y },
    { k: 'undo',    label: '撤回', x: 620 * U, y },
  ];
}
function drawBoosters() {
  if (!S.showBoosters) return;
  for (const b of boosterLayout()) {
    const active = (b.k === 'remove' && G.mode === 'remove') || (b.k === 'flip' && G.mode === 'flip');
    put('bst_' + b.k, ART.boosterBtnAsset(b.k, b.label, active), b.x, b.y);
  }
}

function drawTips(now) {
  if (!G.tips.length) return;
  for (let i = G.tips.length - 1; i >= 0; i--) if (now - G.tips[i].t0 >= G.tips[i].dur + 280) G.tips.splice(i, 1);
  const t = G.tips[G.tips.length - 1]; if (!t) return;
  const el = now - t.t0, a = Math.min(1, el / 160) * Math.min(1, (t.dur + 280 - el) / 280);
  put('tip', ART.tipAsset(t.text), 360 * U, 206 * U, { a, sx: 0.92 + 0.08 * easeBack(Math.min(1, el / 220)) });
}
function drawFloaters(now) {
  if (!G.floaters.length) return;
  for (let i = G.floaters.length - 1; i >= 0; i--) {
    const f = G.floaters[i], k = (now - f.t0) / f.dur;
    if (k >= 1) { G.floaters.splice(i, 1); continue; }
    const A = ART.textAsset(f.text, { size: f.size, fill: f.fill, stroke: f.stroke, grad: f.grad, sw: 4.5, shadow: false });
    put(f.id, A, f.x * U, (f.y + f.vy * k) * U, { sx: 0.8 + 0.25 * easeOut(Math.min(1, k * 3)), a: k > 0.65 ? (1 - k) / 0.35 : 1 });
  }
}
function drawParts(now) {
  if (!G.parts.length) return;
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i], t = (now - p.t0) / 1000;
    if (t < 0) continue;
    const life = p.life / 1000;
    if (t >= life) { G.parts.splice(i, 1); continue; }
    const k = t / life, x = p.x + p.vx * t, y = p.y + p.vy * t + 0.5 * p.g * t * t;
    const flip = p.kind === 'conf' ? (Math.abs(Math.cos(t * 9 + p.rot)) * 0.8 + 0.2) : 1;
    const A = p.kind === 'ribbon' ? ART.ribbonAsset(p.col) : ART.confettiAsset(p.col);
    put(p.id, A, x, y, { sx: p.size * flip, sy: p.size, rot: p.rot + p.vr * t, a: k > 0.7 ? (1 - k) / 0.3 : 1 });
  }
}

function winModalRects() {
  const cx = W / 2, cy = H * 0.45, ms = 1.04;
  const mx = cx - ART.MODAL.w * 0.5 * ms * U, my = cy - ART.MODAL.h * 0.5 * ms * U;
  return {
    cx, cy, ms,
    home:  { x: mx + (46 + 57) * ms * U,   y: my + (1026 + 48) * ms * U, w: 114 * ms * U, h: 96 * ms * U },
    next:  { x: mx + (184 + 146) * ms * U, y: my + (1020 + 52) * ms * U, w: 292 * ms * U, h: 104 * ms * U },
    share: { x: mx + (500 + 57) * ms * U,  y: my + (1026 + 48) * ms * U, w: 114 * ms * U, h: 96 * ms * U },
  };
}
function failModalBtnRect() { return { x: W / 2, y: H * 0.5 + 104 * U, w: 280 * U, h: 84 * U }; }
function endButtonRect() { return { x: W / 2, y: H * 0.69, w: W * 0.62, h: H * 0.082 }; }

function drawModalOverlay(now) {
  if (!G.panel || G.panel === 'end') return;
  const el = now - G.panelT, k = easeOut(Math.min(1, el / 280));
  ctx.save(); ctx.fillStyle = `rgba(10,14,24,${0.74 * k})`; ctx.fillRect(0, 0, W, H); ctx.restore();
  if (aeRecording) FRAME.items.push({ id: 'dim', dim: 0.74 * k });
  const sc = 0.72 + 0.28 * easeBack(Math.min(1, el / 340));
  if (G.panel === 'win') {
    const R = winModalRects();
    put('modal_win', ART.winModalAsset(S, S.winCoins || 25, 67), R.cx, R.cy, { sx: sc * R.ms, a: k });
  } else if (G.panel === 'fail') {
    put('modal_fail', ART.failModalAsset(S), W / 2, H * 0.5, { sx: sc, a: k });
  }
}

function drawEndCard(now) {
  if (G.panel !== 'end') return;
  const el = now - G.panelT, a = Math.min(1, el / 450), pul = 1 + 0.04 * Math.sin(el / 160);
  ctx.save(); ctx.globalAlpha = a;
  const gr = ctx.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, S.endBg1); gr.addColorStop(1, S.endBg2);
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); ctx.restore();
  if (aeRecording) FRAME.items.push({ id: 'end_bg', endBg: [S.endBg1, S.endBg2], a });
  put('end_sheep', ART.sheepAsset('sheep', 'R', 76, S), W * 0.5, H * 0.29, { sx: 1.35, a });
  put('end_title', ART.textAsset(S.endTitle, { size: 78, fill: S.endTitleColor, stroke: '#161b38', sw: 11 }), W / 2, H * 0.48, { a });
  const b = endButtonRect();
  put('end_btn', ART.endBtnAsset(Math.round(b.w / U), Math.round(b.h / U), S.endBtnColor, S.endButton), b.x, b.y, { sx: pul, a });
}

// ---------------- 手指与自动通关 ----------------
function resetHand() { HAND.x = W * 0.82; HAND.y = H * 1.12; HAND.press = 0; }
function handMoveTo(x, y, dur) {
  const fx = HAND.x, fy = HAND.y, dx = x - fx, dy = y - fy, dist = Math.hypot(dx, dy) || 1;
  const bend = (Math.random() < 0.5 ? -1 : 1) * S.curve * dist * rand(0.4, 1);
  const cx = (fx + x) / 2 - dy / dist * bend, cy = (fy + y) / 2 + dx / dist * bend;
  return tween(dur, k => {
    const a = (1 - k) * (1 - k), b = 2 * (1 - k) * k, c = k * k;
    HAND.x = a * fx + b * cx + c * x; HAND.y = a * fy + b * cy + c * y;
  }, easeInOut);
}
function addRipple(x, y) { if (G && S.tapRipple) G.ripples.push({ x, y, t0: performance.now() }); }
async function handPress(onDown, spd = 1) {
  await tween(72 / spd, k => { HAND.press = k; }, easeOut);
  addRipple(HAND.x, HAND.y);
  const r = onDown && onDown();
  await tween(95 / spd, k => { HAND.press = 1 - k; }, easeOut);
  return r;
}
function handState() {
  if (H5_NO_HAND || !IMG.handImage || HAND.alpha <= 0.01 || endCardHidesHand()) return null;
  const im = IMG.handImage, w = W * S.handSize, h = w * im.height / im.width, p = S.pressEnabled ? HAND.press * S.pressDepth : 0;
  return { x: HAND.x, y: HAND.y + p * h * 0.14, rot: S.handRotation, sx: (S.handFlip ? -1 : 1) * (1 - p * 0.48), sy: 1 - p * 0.55, alpha: HAND.alpha, press: HAND.press, w, h };
}
function drawHand() {
  if (H5_NO_HAND) return;
  const q = handState(); if (!q) return;
  const im = IMG.handImage, ax = S.handAnchorX * q.w, ay = S.handAnchorY * q.h;
  ctx.save(); ctx.globalAlpha = q.alpha; ctx.translate(q.x, q.y); ctx.rotate(q.rot * Math.PI / 180); ctx.scale(q.sx, q.sy);
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 16 * U; ctx.shadowOffsetX = 7 * U * (1 - q.press); ctx.shadowOffsetY = 9 * U * (1 - q.press);
  ctx.drawImage(im, -ax, -ay, q.w, q.h); ctx.restore();
}
function stopAuto(silent) { AUTO.token++; if (AUTO.running) { AUTO.running = false; if (!silent) toast('已停止自动通关'); } updateButtons(); }

async function autoSolve() {
  if (AUTO.running) { stopAuto(); return; }
  if (!G) return;
  const tok = ++AUTO.token; AUTO.running = true; updateButtons();
  const alive = () => tok === AUTO.token && AUTO.running;
  const spd = S.autoSpeed || 1;
  if (S.autoRec && !REC.rec) startRecording(true);
  HAND.visible = true; if (HAND.y > H) resetHand();

  let plan = null, planGen = -1;
  while (alive()) {
    if (G.panel === 'win') {
      plan = null;
      await sleep(rand(450, 750) / spd); if (!alive()) break;
      if (S.autoNext) {
        const R = winModalRects();
        await handMoveTo(R.next.x, R.next.y, rand(S.moveMin, S.moveMax) / spd); if (!alive()) break;
        await handPress(() => { if (G.panel === 'win') nextLevel(); }, spd);
        await sleep(450 / spd); continue;
      } else break;
    }
    if (G.panel === 'end') {
      if (S.endCardHand) { const b = endButtonRect(); await handMoveTo(b.x, b.y, 460 / spd); await handPress(null, spd); }
      break;
    }
    if (G.panel === 'fail') {
      plan = null;
      const b = failModalBtnRect();
      await handMoveTo(b.x, b.y, 400 / spd); if (!alive()) break;
      await handPress(() => newGame(true, G.n), spd);
      await sleep(360 / spd); continue;
    }
    if (G.over || G.cleared) { await sleep(50); continue; }

    if (planGen !== G.gen) {
      planGen = G.gen;
      plan = (ST.moves === 0 && LV.solution) ? LV.solution.slice() : solve(LV, ST);
    }
    let id = -1;
    while (plan && plan.length) {
      const cand = plan.shift();
      if (ST.present[cand] && checkEscape(LV, ST, cand).ok) { id = cand; break; }
    }
    if (id < 0) {
      plan = solve(LV, ST);
      if (!plan || !plan.length) { toast('当前盘面存在死锁，自动通关已停止'); break; }
      id = plan.shift();
    }
    const p = LV.pieces[id];
    const wc = localToWorld(METRICS, animalLocalCenter(METRICS, p).x, animalLocalCenter(METRICS, p).y);
    const jit = S.jitter * U;
    await handMoveTo(wc.x * U + rand(-jit, jit), wc.y * U + rand(-jit, jit), rand(S.moveMin, S.moveMax) / spd);
    if (!alive()) break;
    if (Math.random() < S.thinkChance) await sleep(rand(60, S.thinkMax) / spd);
    if (!alive()) break;
    await handPress(() => tapAnimal(id), spd);
    await sleep(rand(S.delayMin, S.delayMax) / spd);
  }
  if (AUTO.token === tok) { AUTO.running = false; updateButtons(); }
}

// ---------------- 交互输入 ----------------
function canvasPoint(e) { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
function hitRect(p, x, y, w, h) { return Math.abs(p.x - x) <= w / 2 && Math.abs(p.y - y) <= h / 2; }

function pickAnimalAt(px, py) {
  const bx = px / U, by = py / U;
  const lc = worldToLocal(METRICS, bx, by);
  const c = Math.floor((lc.x + METRICS.gw * 0.5) / METRICS.cell);
  const r = Math.floor((lc.y + METRICS.gh * 0.5) / METRICS.cell);
  if (c >= 0 && c < LV.cols && r >= 0 && r < LV.rows) {
    const id = ST.occ[r * LV.cols + c];
    if (id >= 0 && ST.present[id]) return id;
  }
  // 边缘容差兜底
  let best = -1, bestD = METRICS.cell * 0.72;
  for (let i = 0; i < LV.pieces.length; i++) {
    if (!ST.present[i]) continue;
    const ac = animalLocalCenter(METRICS, LV.pieces[i]);
    const d = Math.hypot(lc.x - ac.x, lc.y - ac.y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function triggerCTA() {
  try {
    if (H5_NO_HAND) {
      if (typeof window.__h5Install === 'function') window.__h5Install();
      else if (typeof window.openAppStore === 'function') window.openAppStore();
    }
  } catch (e) {}
}

canvas.addEventListener('pointerdown', e => {
  if (AUTO.running || !G) return;
  const p = canvasPoint(e); resumeAudio();
  if (S.manualHand) { HAND.x = p.x; HAND.y = p.y; HAND.visible = true; if (S.hideCursor) HAND.alpha = 1; HAND.press = 1; }
  addRipple(p.x, p.y);

  if (G.panel === 'end') { triggerCTA(); return; }
  if (G.panel === 'win') {
    const R = winModalRects();
    if (hitRect(p, R.next.x, R.next.y, R.next.w, R.next.h)) { sfx('Tap'); nextLevel(); }
    else if (hitRect(p, R.home.x, R.home.y, R.home.w, R.home.h)) { sfx('Tap'); newGame(true, 1); }
    else if (hitRect(p, R.share.x, R.share.y, R.share.w, R.share.h)) { sfx('Tap'); toast('已复制战绩分享！'); }
    return;
  }
  if (G.panel === 'fail') {
    const b = failModalBtnRect();
    if (hitRect(p, b.x, b.y, b.w, b.h)) { sfx('Tap'); newGame(true, G.n); }
    return;
  }

  // 左上齿轮：暂停/继续
  if (S.hudShow && hitRect(p, 66 * U, 122 * U, 78 * U, 78 * U)) {
    G.paused = !G.paused; sfx('Tap'); toast(G.paused ? '已暂停狼群推进' : '已继续'); return;
  }

  // 左侧土路 TNT 红炸药：点击引爆击退狼群
  if (G.tntLeft > 0 && Math.hypot(p.x - TRACK.tntPos.x * U, p.y - TRACK.tntPos.y * U) <= 46 * U) {
    triggerTrackTnt(); return;
  }

  // 底部 4 个道具按钮：移除 / 洗牌 / 翻转 / 撤回
  if (S.showBoosters) {
    for (const b of boosterLayout()) {
      if (hitRect(p, b.x, b.y, ART.BOOSTER.w * U, ART.BOOSTER.h * U)) {
        sfx('Tap');
        if (b.k === 'remove') {
          G.mode = G.mode === 'remove' ? null : 'remove';
          if (G.mode === 'remove') showTip('移除模式：点任意小羊强行放飞撞狼！', 2400);
        } else if (b.k === 'shuffle') {
          G.mode = null;
          const r = applyShuffle(LV, ST, Date.now());
          if (r.ok) {
            sfx('Shuffle');
            const now = performance.now();
            for (let i = 0; i < LV.pieces.length; i++) if (ST.present[i]) G.hops.set(i, { t0: now + (i % 7) * 18, dur: 220 });
            showTip('洗牌完成！剩余羊群已重排为 100% 可解朝向', 2000);
          }
        } else if (b.k === 'flip') {
          G.mode = G.mode === 'flip' ? null : 'flip';
          if (G.mode === 'flip') showTip('翻转模式：点任意小羊将其 180° 调头！', 2400);
        } else if (b.k === 'undo') {
          G.mode = null;
          if (applyUndo(LV, ST).ok) { sfx('Undo'); showTip('已撤回上一步', 1400); }
          else showTip('没有可撤回的步骤', 1400);
        }
        updateStatus();
        return;
      }
    }
  }

  if (G.over) return;
  const hit = pickAnimalAt(p.x, p.y);
  if (hit >= 0) tapAnimal(hit);
});

canvas.addEventListener('pointermove', e => {
  const p = canvasPoint(e);
  if (!AUTO.running && S.manualHand) { HAND.x = p.x; HAND.y = p.y; HAND.visible = true; if (S.hideCursor) HAND.alpha = 1; }
});
canvas.addEventListener('pointerup', () => { if (!AUTO.running && S.manualHand) HAND.press = 0; });
canvas.addEventListener('pointerleave', () => { if (!AUTO.running) HAND.visible = false; });

// ---------------- 60fps 主循环 ----------------
let lastFrame = performance.now();
function frame() {
  try { frameBody(); } catch (e) { if (!frame.err) { frame.err = 1; console.error('frame error', e); } }
  requestAnimationFrame(frame);
}
function frameBody() {
  const now = performance.now(), dt = Math.min(0.08, (now - lastFrame) / 1000); lastFrame = now;
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i], k = Math.min(1, (now - tw.t0) / tw.dur);
    tw.fn(tw.ease(k), k);
    if (k >= 1) { tweens.splice(i, 1); tw.res(); }
  }
  aeRecording = AE.active();
  if (aeRecording) FRAME = { items: [] };
  if (G) {
    updateWolves(dt, now);
    updateRunners(dt, now);
  }
  updateCursor();
  if (endCardHidesHand()) { HAND.visible = false; HAND.alpha = 0; }
  else HAND.alpha += ((HAND.visible ? 1 : 0) - HAND.alpha) * Math.min(1, dt * 12);

  let sxOff = 0, syOff = 0;
  if (G && G.shakeT) {
    const sk = (now - G.shakeT) / 180;
    if (sk >= 1) G.shakeT = 0;
    else { const amp = G.shakeAmp * (1 - sk); sxOff = Math.sin(now * 0.09) * amp * U; syOff = Math.cos(now * 0.11) * amp * U; }
  }
  ctx.setTransform(1, 0, 0, 1, sxOff, syOff);
  drawBackground(); if (aeRecording) FRAME.items.push({ id: 'bg', bg: true });
  if (G) {
    if (G.panel !== 'end') {
      drawScene(now);
      drawHud();
      drawBoosters();
      drawTips(now);
      drawFloaters(now);
      if (G.panel !== 'win') drawParts(now);
      drawModalOverlay(now);
      if (G.panel === 'win') drawParts(now);
    }
    drawEndCard(now);
    if (G.ripples.length) {
      for (let i = G.ripples.length - 1; i >= 0; i--) {
        const r = G.ripples[i], k = (now - r.t0) / S.rippleDuration;
        if (k >= 1) { G.ripples.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = (1 - k) * 0.72;
        ctx.fillStyle = S.rippleColor; ctx.beginPath(); ctx.arc(r.x, r.y, W * S.rippleSize * (0.35 + 0.65 * k), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = S.rippleColor; ctx.lineWidth = S.rippleWidth * U; ctx.stroke(); ctx.restore();
      }
    }
  }
  drawHand();
  if (REC.rec) updateRecTime();
  if (AE.active()) { AE.sample(now, FRAME); updateAEButtons(); }
}

// ---------------- 录制 / 截图 / AE / H5 导出 ----------------
function startRecording(auto = false) {
  if (REC.rec) { stopRecording(); return; }
  resumeAudio();
  const vs = canvas.captureStream(+S.recFps || 60);
  const as = getAudioStream();
  const tracks = [...vs.getVideoTracks(), ...(as ? as.getAudioTracks() : [])];
  const stream = new MediaStream(tracks);
  const mimes = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mimeType = mimes.find(m => MediaRecorder.isTypeSupported(m)) || '';
  const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: (+S.recMbps || 12) * 1e6 });
  REC.rec = rec; REC.chunks = []; REC.t0 = performance.now(); REC.auto = auto;
  rec.ondataavailable = e => { if (e.data && e.data.size) REC.chunks.push(e.data); };
  rec.onstop = () => {
    const ext = (rec.mimeType || '').includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(REC.chunks, { type: rec.mimeType || 'video/webm' });
    const url = URL.createObjectURL(blob);
    const fn = `sheep_escape_L${G ? G.n : 1}_${Date.now()}.${ext}`;
    const a = document.createElement('a'); a.href = url; a.download = fn; a.textContent = `⬇ ${fn} (${(blob.size / 1048576).toFixed(2)} MB)`;
    if ($('recList')) $('recList').prepend(a);
    a.click();
    REC.rec = null; if ($('recInfo')) $('recInfo').textContent = ''; updateButtons();
  };
  rec.start(250); updateButtons(); toast('开始录制画布 + 音效');
}
function stopRecording() { if (REC.rec && REC.rec.state !== 'inactive') REC.rec.stop(); }
function updateRecTime() { if ($('recInfo')) $('recInfo').textContent = `⏺ 录制中 ${((performance.now() - REC.t0) / 1000).toFixed(1)}s`; }
function takeShot() {
  canvas.toBlob(b => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `sheep_escape_L${G ? G.n : 1}.png`; a.click();
  });
  toast('已保存高清截图');
}

const AE = createAERecorder({
  env: () => ({ W, H, U, S, bgCanvas }),
  handState,
  handImage: () => IMG.handImage,
});
function updateAEButtons() {
  const b = document.querySelector('[data-fn="aeToggle"]');
  if (b) { b.textContent = AE.active() ? `⏹ 记录中 ${AE.elapsed().toFixed(1)}s` : '开始记录 AE'; b.classList.toggle('on', AE.active()); }
}
async function aeStopAndExport() {
  if (!AE.active()) { toast('请先点击「开始记录 AE」'); return null; }
  const res = await AE.stopAndExport(); updateAEButtons();
  if (!res) return null;
  const a = document.createElement('a'); a.href = URL.createObjectURL(res.blob); a.download = `sheep_escape_ae_${Date.now()}.zip`; a.click();
  toast(`AE 工程已导出 (${(res.size / 1024).toFixed(0)} KB, ${res.stats.layers} 图层)`);
  return res;
}

async function exportH5Zip() {
  try {
    return await exportH5PlayableFromPage({
      toolId: 'sheep-escape-tool',
      S,
      stripDataUrls: [DEFAULT_HAND],
      status: m => toast(m),
      toast,
    });
  } catch (e) {
    console.error(e);
    toast('H5 导出失败：' + e.message);
    return null;
  }
}

// ---------------- 控制台渲染与联动 ----------------
const BUILDER = createBuilder({
  S,
  currentLevel: () => LV,
  newGame: (r, n) => newGame(r, n),
  toast,
  refreshLevelSelect: () => populateLevelSelect(),
});

function populateLevelSelect() {
  const sel = $('levelSel'); if (!sel) return;
  sel.innerHTML = '';
  for (const lv of LEVELS) {
    const o = document.createElement('option'); o.value = String(lv.id);
    o.textContent = `L${lv.id} · ${lv.name}`;
    sel.appendChild(o);
  }
  if (CUSTOM.draft) {
    const o = document.createElement('option'); o.value = String(CUSTOM_DRAFT_N);
    o.textContent = `🛠 草稿 · ${CUSTOM.draft.name || '未命名'}`; sel.appendChild(o);
  }
  CUSTOM.list.forEach((it, i) => {
    const o = document.createElement('option'); o.value = String(CUSTOM_DRAFT_N + 1 + i);
    o.textContent = `📚 ${it.name || '自定义' + (i + 1)}`; sel.appendChild(o);
  });
  syncLevelSelect();
}
function syncLevelSelect() { const sel = $('levelSel'); if (sel && G) sel.value = String(G.n); }

function updateStatus() {
  const el = $('status'); if (!el || !G || !LV) return;
  const alive = G.wolves.filter(w => w.hp > 0);
  const lead = alive[0];
  const wolfStr = G.wolves.length ? `狼群 ${alive.length}/${G.wolves.length} · 领头HP ${lead ? lead.hp : 0}` : '无狼群';
  const modeStr = G.mode === 'remove' ? ' · [移除模式]' : G.mode === 'flip' ? ' · [翻转模式]' : '';
  el.textContent = `L${G.n} (${LV.cols}×${LV.rows}) · 剩余 ${ST.remaining}/${LV.pieces.length} 只 · 步数 ${ST.moves} · ${wolfStr}${modeStr}`;
}
function updateButtons() {
  if ($('btnAuto')) { $('btnAuto').textContent = AUTO.running ? '⏹ 停止自动' : '▶ 自动通关'; $('btnAuto').classList.toggle('on', AUTO.running); }
  if ($('btnRec')) { $('btnRec').textContent = REC.rec ? '⏹ 停止录制' : '⏺ 开始录制'; $('btnRec').classList.toggle('on', !!REC.rec); }
}

function drawHandPreview() {
  const c = $('handPrev'); if (!c || !IMG.handImage) return;
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = '#e4edd0'; g.fillRect(0, 0, c.width, c.height);
  const im = IMG.handImage, sc = Math.min((c.width - 20) / im.width, (c.height - 20) / im.height);
  const w = im.width * sc, h = im.height * sc, x = (c.width - w) / 2, y = (c.height - h) / 2;
  g.drawImage(im, x, y, w, h);
  g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(x + S.handAnchorX * w, y + S.handAnchorY * h, 5, 0, Math.PI * 2); g.fill();
}

const ctrlMap = new Map();
function setSetting(k, v) {
  S[k] = v; saveSettings();
  if (k === 'sfxEnabled' || k === 'sfxVol') setAudio(S.sfxEnabled, S.sfxVol);
  if (k === 'handImage') loadImg('handImage', v);
  if (['boardTilt', 'skyTop', 'skyMid', 'grass1', 'grass2', 'trackCol1', 'trackCol2'].includes(k)) {
    if (LV) { METRICS = gridMetrics(LV, S.boardTilt); TRACK = buildTrackGeometry(S.boardTilt); }
    bgKey = '';
  }
  if (['sheepScale', 'winTitle', 'winNextBtn', 'failTitle', 'failBtn'].includes(k)) ART.clearArt();
  if (['seed', 'customLevel', 'customCols', 'customRows', 'customDensity', 'customChicks', 'customBombs', 'customBlackSheep', 'customBias'].includes(k)) newGame(true);
  if (['handAnchorX', 'handAnchorY'].includes(k)) drawHandPreview();
  updateShowIf();
}
function updateShowIf() {
  for (const [k, row] of ctrlMap) {
    const dep = row.dataset.showIf;
    if (dep) row.style.display = S[dep] ? '' : 'none';
  }
}

function buildPanel() {
  const body = $('panelBody'); if (!body) return;
  body.innerHTML = ''; ctrlMap.clear();
  let lastCat = '';
  for (const grp of SCHEMA) {
    if (grp.cat !== lastCat) {
      lastCat = grp.cat;
      const cat = document.createElement('div'); cat.className = 'pcat'; cat.textContent = grp.cat;
      body.appendChild(cat);
    }
    const det = document.createElement('details'); if (grp.open) det.open = true;
    const sum = document.createElement('summary');
    sum.innerHTML = `<span class="gi">${grp.icon}</span><span class="gn">${grp.title}</span><span class="gc">${grp.items.length}</span>`;
    det.appendChild(sum);

    for (const it of grp.items) {
      const row = document.createElement('div'); row.className = 'row t-' + it.t;
      if (it.showIf) row.dataset.showIf = it.showIf;
      row.dataset.search = (grp.title + ' ' + it.lb + ' ' + it.k).toLowerCase();

      if (it.t === 'btn') {
        const b = document.createElement('button'); b.className = it.cls || ''; b.textContent = it.lb; b.dataset.fn = it.fn; b.style.flex = '1';
        b.onclick = () => {
          if (it.fn === 'aeToggle') { if (AE.active()) aeStopAndExport(); else { AE.start(); updateAEButtons(); toast('开始记录 AE 显示列表'); } }
          else if (it.fn === 'aeExport') aeStopAndExport();
          else if (it.fn === 'h5Export') exportH5Zip();
        };
        row.appendChild(b);
      } else {
        const lb = document.createElement('label'); lb.textContent = it.lb; row.appendChild(lb);
        if (it.t === 'switch') {
          const sw = document.createElement('label'); sw.className = 'switch';
          const inp = document.createElement('input'); inp.type = 'checkbox'; inp.className = 'switch-input'; inp.checked = !!S[it.k];
          inp.onchange = () => setSetting(it.k, inp.checked);
          const sl = document.createElement('span'); sl.className = 'slider';
          sw.append(inp, sl); row.appendChild(sw);
        } else if (it.t === 'range') {
          const rng = document.createElement('input'); rng.type = 'range'; rng.min = it.min; rng.max = it.max; rng.step = it.step || 1; rng.value = S[it.k];
          const num = document.createElement('input'); num.type = 'number'; num.className = 'val'; num.min = it.min; num.max = it.max; num.step = it.step || 1; num.value = S[it.k];
          rng.oninput = () => { num.value = rng.value; setSetting(it.k, +rng.value); };
          num.onchange = () => { rng.value = num.value; setSetting(it.k, +num.value); };
          row.append(rng, num);
        } else if (it.t === 'int') {
          const num = document.createElement('input'); num.type = 'number'; num.min = it.min; num.max = it.max; num.value = S[it.k];
          num.onchange = () => setSetting(it.k, Math.round(+num.value));
          row.appendChild(num);
        } else if (it.t === 'color') {
          const inp = document.createElement('input'); inp.type = 'color'; inp.value = S[it.k];
          inp.oninput = () => setSetting(it.k, inp.value);
          row.appendChild(inp);
        } else if (it.t === 'text') {
          const inp = document.createElement('input'); inp.type = 'text'; inp.value = S[it.k] || '';
          inp.onchange = () => setSetting(it.k, inp.value);
          row.appendChild(inp);
        } else if (it.t === 'select') {
          const sel = document.createElement('select');
          for (const [v, t] of it.opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; if (String(S[it.k]) === String(v)) o.selected = true; sel.appendChild(o); }
          sel.onchange = () => setSetting(it.k, sel.value);
          row.appendChild(sel);
        } else if (it.t === 'image') {
          const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
          inp.onchange = () => { const f = inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => setSetting(it.k, rd.result); rd.readAsDataURL(f); };
          row.appendChild(inp);
        }
      }
      ctrlMap.set(it.k, row);
      det.appendChild(row);
    }
    if (grp.id === 'auto') {
      const hp = document.createElement('div'); hp.className = 'row handprev';
      hp.innerHTML = '<label>指尖锚点预览</label><canvas id="handPrev" width="150" height="190"></canvas>';
      det.appendChild(hp);
    }
    body.appendChild(det);
  }
  updateShowIf();
  drawHandPreview();
}

// 顶栏按钮绑定
if (!PLAYABLE) {
  buildPanel();
  populateLevelSelect();
  if ($('levelSel')) $('levelSel').onchange = e => newGame(true, +e.target.value);
  if ($('btnBuilder')) $('btnBuilder').onclick = () => BUILDER.open();
  if ($('btnNew')) $('btnNew').onclick = () => newGame(true);
  if ($('btnSeed')) $('btnSeed').onclick = () => { setSetting('seed', Math.floor(Math.random() * 999999) + 1); toast('已刷新随机种子'); };
  if ($('btnAuto')) $('btnAuto').onclick = () => autoSolve();
  if ($('btnRec')) $('btnRec').onclick = () => startRecording(false);
  if ($('btnShot')) $('btnShot').onclick = () => takeShot();
  if ($('btnExport')) $('btnExport').onclick = () => {
    const b = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'sheep_escape_settings.json'; a.click();
  };
  if ($('btnImport')) $('btnImport').onclick = () => $('importFile').click();
  if ($('importFile')) $('importFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { Object.assign(S, JSON.parse(await f.text())); saveSettings(); buildPanel(); newGame(true); toast('设置已导入'); } catch (err) { toast('导入失败'); }
  };
  if ($('btnReset')) $('btnReset').onclick = () => { Object.assign(S, DEFAULTS); saveSettings(); ART.clearArt(); buildPanel(); newGame(true); toast('已恢复默认设置'); };
  if ($('panelSearch')) $('panelSearch').oninput = e => {
    const q = e.target.value.trim().toLowerCase();
    for (const det of document.querySelectorAll('#panelBody details')) {
      let any = false;
      for (const r of det.querySelectorAll('.row')) {
        const hit = !q || (r.dataset.search || '').includes(q);
        r.classList.toggle('hidden-by-filter', !hit);
        if (hit) any = true;
      }
      det.classList.toggle('hidden-by-filter', !any);
      if (q && any) det.open = true;
    }
  };
  if ($('btnExpandAll')) $('btnExpandAll').onclick = () => document.querySelectorAll('#panelBody details').forEach(d => { d.open = true; });
  if ($('btnCollapseAll')) $('btnCollapseAll').onclick = () => document.querySelectorAll('#panelBody details').forEach(d => { d.open = false; });
}

const __h5 = applyPlayableMode({
  S,
  applySettings: patch => { Object.assign(S, patch); },
  onStart: () => {},
});
if (__h5) { try { const panel = document.getElementById('panel'); if (panel) panel.style.display = 'none'; } catch (e) {} }
setAudio(S.sfxEnabled, S.sfxVol);
newGame(true, S.startLevel || 1);
requestAnimationFrame(frame);

// 暴露自动化测试与调试接口
window.__app = {
  get G() { return G; },
  get LV() { return LV; },
  get ST() { return ST; },
  get S() { return S; },
  BUILDER,
  setSetting,
  newGame,
  tapAnimal,
  triggerTrackTnt,
  autoSolve,
  stopAuto,
  aeStart: () => AE.start(),
  aeStopAndExport,
  exportH5Zip,
};
