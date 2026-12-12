// 羊群突围 · 导出 After Effects 工程（纯 2D 显示列表记录器：每只小羊/小鸡/狼群/特效/HUD/手指皆为原生 AE 图层）
import { makeZip } from './zip.js';
import JSX_TEXT from './build_ae_project.jsx';
import README_TEXT from './README_AE.md';
import { onSfx, renderWavBytes } from '../audio.js';

const LABEL = { ui: 15, animal: 11, wolf: 1, fx: 3, hand: 12, audio: 16, end: 5, bg: 8 };
const r3 = v => Math.round(v * 1000) / 1000, r4 = v => Math.round(v * 10000) / 10000;
const safe = k => String(k).replace(/[^A-Za-z0-9_-]/g, m => '_' + m.charCodeAt(0).toString(16)).slice(0, 80);

function simplify(T, V, n, tol) {
  const m = T.length, keep = [0];
  if (m <= 2) return T.map((_, i) => i);
  let i = 0;
  while (i < m - 1) {
    let best = i + 1;
    for (let j = i + 2; j < m; j++) {
      let ok = true;
      for (let k = i + 1; k < j && ok; k++) {
        const u = (T[k] - T[i]) / (T[j] - T[i]);
        for (let c = 0; c < n; c++) {
          const a = V[i * n + c], b = V[j * n + c];
          if (Math.abs(V[k * n + c] - (a + (b - a) * u)) > tol[c]) { ok = false; break; }
        }
      }
      if (ok) best = j; else break;
    }
    keep.push(best); i = best;
  }
  return keep;
}
function propOf(T, V, n, tol, conv, bake = false) {
  const idx = bake ? T.map((_, i) => i) : simplify(T, V, n, Array.isArray(tol) ? tol : Array(n).fill(tol));
  const t = idx.map(i => r4(T[i]));
  const v = idx.map(i => { const a = []; for (let c = 0; c < n; c++) a.push(V[i * n + c]); return conv(a); });
  const same = v.every(x => JSON.stringify(x) === JSON.stringify(v[0]));
  return same ? v[0] : { t, v };
}
const keyCount = P => (P && typeof P === 'object' && !Array.isArray(P) && P.t) ? P.t.length : 0;
const toBytes = c => new Promise(res => c.toBlob(b => b.arrayBuffer().then(x => res(new Uint8Array(x))), 'image/png'));

export function createAERecorder(api) {
  let R = null;
  const active = () => !!R;
  const elapsed = () => R ? (performance.now() - R.t0) / 1000 : 0;

  onSfx((name, opt) => {
    if (!R) return;
    const t = elapsed();
    R.events.push([t, name]);
    R.sfx.push({ t, name, vol: (opt && opt.vol) ?? 1 });
  });

  function start() {
    const E = api.env();
    R = {
      t0: performance.now(), W: E.W, H: E.H, U: E.U, fps: +E.S.aeFps || 30, f: -1, frames: 0,
      tracks: new Map(), order: [], hand: [], handWH: null, handOn: false, handImg: null,
      sfx: [], events: [], bg: false, dim: [], endBg: [], endCols: null,
    };
  }

  function sample(now, frame) {
    if (!R) return;
    const t = (now - R.t0) / 1000, f = Math.floor(t * R.fps);
    if (f <= R.f) return;
    R.f = f; R.frames++;
    const ts = f / R.fps;
    for (const it of frame.items) {
      if (it.bg) { R.bg = true; continue; }
      if (it.dim != null) { R.dim.push([ts, it.dim]); continue; }
      if (it.endBg) { R.endCols = it.endBg; R.endBg.push([ts, it.a ?? 1]); continue; }
      if (!it.A || !it.key) continue;
      let tr = R.tracks.get(it.id);
      if (!tr) {
        tr = { id: it.id, key: it.key, A: it.A, ax: it.ax, ay: it.ay, T: [], P: [], S: [], R: [], O: [] };
        R.tracks.set(it.id, tr); R.order.push(it.id);
      }
      tr.T.push(ts);
      tr.P.push(it.x, it.y);
      tr.S.push(it.sx * 100, it.sy * 100);
      tr.R.push((it.rot || 0) * 180 / Math.PI);
      tr.O.push((it.a ?? 1) * 100);
    }
    const hs = api.handState();
    if (hs) {
      R.handOn = true; R.handImg = api.handImage();
      if (!R.handWH) R.handWH = [hs.w, hs.h];
      R.hand.push([ts, hs.x, hs.y, hs.sx * 100, hs.sy * 100, hs.rot, hs.alpha * 100]);
    }
  }

  async function stopAndExport() {
    if (!R) return null;
    const rec = R; R = null;
    const E = api.env();
    const dur = Math.max(0.2, (rec.f + 1) / rec.fps);
    const files = {};
    const assets = {};

    // 背景图
    if (rec.bg && E.bgCanvas) {
      files['assets/bg.png'] = await toBytes(E.bgCanvas);
      assets.bg = { file: 'assets/bg.png', w: E.W, h: E.H };
    }
    // 导出图层与去重 PNG
    const layers = [];
    if (assets.bg) {
      layers.push({ name: 'bg', asset: 'bg', in: 0, out: r4(dur), label: LABEL.bg, pos: [E.W / 2, E.H / 2], scale: [100, 100], rot: 0, opacity: 100, anchor: [E.W / 2, E.H / 2] });
    }
    const bake = !!E.S.aeBake;
    let totalKeys = 0;
    for (const id of rec.order) {
      const tr = rec.tracks.get(id);
      const ak = safe(tr.key);
      if (!assets[ak]) {
        files[`assets/${ak}.png`] = await toBytes(tr.A.canvas);
        assets[ak] = { file: `assets/${ak}.png`, w: tr.A.canvas.width, h: tr.A.canvas.height };
      }
      const pos = propOf(tr.T, tr.P, 2, [0.5, 0.5], a => [r3(a[0]), r3(a[1])], bake);
      const scale = propOf(tr.T, tr.S, 2, [0.3, 0.3], a => [r3(a[0] / (tr.A.canvas.width / tr.A.w)), r3(a[1] / (tr.A.canvas.height / tr.A.h))], bake);
      const rot = propOf(tr.T, tr.R, 1, [0.2], a => r3(a[0]), bake);
      const opacity = propOf(tr.T, tr.O, 1, [0.5], a => r3(a[0]), bake);
      totalKeys += keyCount(pos) + keyCount(scale) + keyCount(rot) + keyCount(opacity);
      const lbl = id.startsWith('hud_') || id.startsWith('bst_') || id.startsWith('modal_') ? LABEL.ui
        : id.startsWith('wolf_') ? LABEL.wolf
        : id.startsWith('fx_') || id.startsWith('p_') ? LABEL.fx : LABEL.animal;
      layers.push({
        name: id, asset: ak,
        in: r4(tr.T[0]), out: r4(Math.min(dur, tr.T[tr.T.length - 1] + 1 / rec.fps)),
        label: lbl,
        anchor: [r3(tr.ax * tr.A.canvas.width), r3(tr.ay * tr.A.canvas.height)],
        pos, scale, rot, opacity,
      });
    }
    if (rec.handOn && rec.hand.length && rec.handImg) {
      const hc = document.createElement('canvas'); hc.width = rec.handImg.width; hc.height = rec.handImg.height;
      hc.getContext('2d').drawImage(rec.handImg, 0, 0);
      files['assets/hand.png'] = await toBytes(hc);
      assets.hand = { file: 'assets/hand.png', w: hc.width, h: hc.height };
      const T = rec.hand.map(x => x[0]);
      const P = rec.hand.flatMap(x => [x[1], x[2]]);
      const Sc = rec.hand.flatMap(x => [x[3] * rec.handWH[0] / hc.width, x[4] * rec.handWH[1] / hc.height]);
      const Rt = rec.hand.map(x => x[5]);
      const Op = rec.hand.map(x => x[6]);
      layers.push({
        name: 'hand', asset: 'hand', in: r4(T[0]), out: r4(Math.min(dur, T[T.length - 1] + 1 / rec.fps)),
        label: LABEL.hand,
        anchor: [r3(E.S.handAnchorX * hc.width), r3(E.S.handAnchorY * hc.height)],
        pos: propOf(T, P, 2, [0.5, 0.5], a => [r3(a[0]), r3(a[1])], bake),
        scale: propOf(T, Sc, 2, [0.4, 0.4], a => [r3(a[0]), r3(a[1])], bake),
        rot: propOf(T, Rt, 1, [0.2], a => r3(a[0]), bake),
        opacity: propOf(T, Op, 1, [0.6], a => r3(a[0]), bake),
      });
    }

    // 音频 WAV
    const audio = [];
    if (E.S.aeAudio !== false && rec.sfx.length) {
      const uniqueNames = [...new Set(rec.sfx.map(s => s.name))];
      for (const nm of uniqueNames) {
        const wav = await renderWavBytes(nm);
        if (wav.length) files[`audio/${nm}.wav`] = wav;
      }
      for (const s of rec.sfx) {
        if (files[`audio/${s.name}.wav`]) audio.push({ file: `audio/${s.name}.wav`, t: r4(s.t), vol: r3(s.vol) });
      }
    }

    const timeline = {
      tool: 'sheep-escape-tool',
      version: 1,
      comp: { name: 'SheepEscape_Comp', w: E.W, h: E.H, fps: rec.fps, dur: r4(dur) },
      assets, layers, audio,
    };
    const enc = new TextEncoder();
    files['timeline.json'] = enc.encode(JSON.stringify(timeline, null, 2));
    files['build_ae_project.jsx'] = enc.encode(JSX_TEXT);
    files['README_AE.md'] = enc.encode(README_TEXT);

    const blob = makeZip(Object.entries(files).map(([name, data]) => ({ name, data })));
    return {
      blob,
      size: blob.size,
      stats: { layers: layers.length, assets: Object.keys(assets).length, audio: audio.length, keys: totalKeys, dur: r4(dur), frames: rec.frames },
    };
  }

  return { start, sample, stopAndExport, active, elapsed };
}
