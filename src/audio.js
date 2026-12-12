// 羊群突围 · WebAudio 程序化音效（咩咩冲锋 / 咣当撞晕 / 撞狼暴击 / 炸药爆炸 / 道具 / 胜利）+ 录屏混音 + AE 离线 WAV
let actx = null, recDest = null, masterGain = null, enabled = true, volume = 0.65;
const listeners = [];

export function onSfx(fn) { listeners.push(fn); }
export function setAudio(on, vol) {
  enabled = !!on;
  if (vol != null) volume = vol;
  if (masterGain && actx) masterGain.gain.setTargetAtTime(enabled ? volume : 0, actx.currentTime, 0.015);
}
export function getAudioStream() {
  ensure();
  return recDest ? recDest.stream : null;
}
export function resumeAudio() {
  ensure();
  if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
}
function ensure() {
  if (actx) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  actx = new Ctx();
  masterGain = actx.createGain();
  masterGain.gain.value = enabled ? volume : 0;
  masterGain.connect(actx.destination);
  try { recDest = actx.createMediaStreamDestination(); masterGain.connect(recDest); } catch (e) {}
}

function playSynth(ctx, dst, name, t0, vol = 1) {
  const g = ctx.createGain(); g.gain.value = vol; g.connect(dst);
  const tone = (type, f0, f1, dur, delay = 0, amp = 0.24) => {
    const o = ctx.createOscillator(), eg = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0 + delay);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + delay + dur);
    eg.gain.setValueAtTime(0.0001, t0 + delay);
    eg.gain.linearRampToValueAtTime(amp, t0 + delay + 0.012);
    eg.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
    o.connect(eg); eg.connect(g);
    o.start(t0 + delay); o.stop(t0 + delay + dur + 0.02);
  };
  const noise = (dur, delay = 0, amp = 0.22, hp = 300) => {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const flt = ctx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = hp;
    const eg = ctx.createGain(); eg.gain.setValueAtTime(amp, t0 + delay); eg.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
    src.connect(flt); flt.connect(eg); eg.connect(g);
    src.start(t0 + delay);
  };

  if (name === 'Dash') {
    // 欢快小羊起跑 + 轻俏“咩”滑音
    tone('triangle', 420, 760, 0.11, 0, 0.26);
    tone('sine', 640, 920, 0.09, 0.05, 0.16);
  } else if (name === 'Chick') {
    // 啾啾小鸡声
    tone('sine', 1100, 1650, 0.06, 0, 0.22);
    tone('sine', 1200, 1780, 0.06, 0.06, 0.18);
  } else if (name === 'Bonk') {
    // 撞到其他羊的弹性“咣当”钝响
    tone('triangle', 220, 95, 0.14, 0, 0.34);
    tone('sine', 150, 78, 0.12, 0.04, 0.2);
  } else if (name === 'WolfHit') {
    // 小羊撞击狼群清脆打击感
    tone('square', 320, 180, 0.07, 0, 0.16);
    tone('triangle', 680, 980, 0.07, 0.02, 0.18);
  } else if (name === 'Boom') {
    // TNT 炸药/炸弹羊大爆炸
    tone('sawtooth', 160, 38, 0.38, 0, 0.38);
    noise(0.36, 0, 0.38, 260);
  } else if (name === 'Shuffle' || name === 'Flip' || name === 'Undo') {
    tone('sine', 440, 660, 0.08, 0, 0.2);
    tone('sine', 660, 880, 0.09, 0.06, 0.18);
  } else if (name === 'Tap') {
    tone('sine', 520, 640, 0.05, 0, 0.14);
  } else if (name === 'Win') {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone('triangle', f, f * 1.01, 0.28, i * 0.09, 0.28));
  } else if (name === 'Fail') {
    [392, 349.2, 311.1, 261.6].forEach((f, i) => tone('sawtooth', f, f * 0.97, 0.24, i * 0.12, 0.2));
  }
}

export function sfx(name, opt = {}) {
  for (const fn of listeners) fn(name, opt);
  if (!enabled) return;
  ensure();
  if (!actx) return;
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  playSynth(actx, masterGain, name, actx.currentTime, opt.vol ?? 1);
}

// AE 导出离线渲染 WAV
export async function renderWavBytes(name) {
  const dur = (name === 'Win' || name === 'Fail' || name === 'Boom') ? 0.75 : 0.25;
  const sr = 22050, Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Off) return new Uint8Array(0);
  const octx = new Off(1, Math.ceil(sr * dur), sr);
  playSynth(octx, octx.destination, name, 0.01, 0.9);
  const buf = await octx.startRendering();
  const data = buf.getChannelData(0), n = data.length;
  const out = new ArrayBuffer(44 + n * 2), v = new DataView(out);
  const ws = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  ws(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, data[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true);
  }
  return new Uint8Array(out);
}
