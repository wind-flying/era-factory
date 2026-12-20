/**
 * 声音：全部用 WebAudio 现场合成，不带音频文件。
 * 浏览器要求先有一次用户操作才能出声，所以 unlock 放在第一次点击里。
 */
let ctx = null;
let master = null;
let noiseBuffer = null;
let enabled = true;
let lastShot = 0;

function audio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = audio();
  if (c && c.state === "suspended") c.resume();
}

export function setSoundEnabled(on) {
  enabled = !!on;
  if (enabled) unlockAudio();
}

function tone(freq, { at = 0, dur = 0.12, type = "sine", gain = 0.07, to = null } = {}) {
  const c = audio();
  if (!c) return;
  const t0 = c.currentTime + at;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({ at = 0, dur = 0.07, gain = 0.05, cutoff = 1800 } = {}) {
  const c = audio();
  if (!c) return;
  if (!noiseBuffer) {
    const len = Math.floor(c.sampleRate * 0.3);
    noiseBuffer = c.createBuffer(1, len, c.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  const t0 = c.currentTime + at;
  const src = c.createBufferSource();
  const filter = c.createBiquadFilter();
  const g = c.createGain();
  src.buffer = noiseBuffer;
  filter.type = "bandpass";
  filter.frequency.value = cutoff;
  filter.Q.value = 0.9;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

const voices = {
  place() {
    tone(420, { dur: 0.08, type: "square", gain: 0.04, to: 300 });
  },
  undo() {
    tone(300, { dur: 0.09, type: "square", gain: 0.035, to: 200 });
  },
  tick() {
    tone(760, { dur: 0.055, type: "triangle", gain: 0.028, to: 980 });
  },
  settle() {
    tone(520, { dur: 0.1, type: "triangle", gain: 0.035 });
    tone(780, { at: 0.06, dur: 0.1, type: "triangle", gain: 0.03 });
  },
  shot() {
    const now = performance.now();
    if (now - lastShot < 45) return;
    lastShot = now;
    noise({ dur: 0.06, gain: 0.05, cutoff: 2400 });
    tone(900, { dur: 0.06, type: "sawtooth", gain: 0.025, to: 380 });
  },
  hurt() {
    tone(150, { dur: 0.2, type: "sine", gain: 0.09, to: 90 });
  },
  unlock() {
    [523, 659, 784].forEach((f, i) => tone(f, { at: i * 0.07, dur: 0.14, type: "triangle", gain: 0.05 }));
  },
  era() {
    tone(392, { dur: 0.4, type: "triangle", gain: 0.05, to: 784 });
    tone(523, { at: 0.12, dur: 0.4, type: "sine", gain: 0.045, to: 1046 });
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, { at: i * 0.11, dur: 0.24, type: "triangle", gain: 0.055 }));
  },
  lose() {
    [392, 330, 262].forEach((f, i) => tone(f, { at: i * 0.13, dur: 0.3, type: "sine", gain: 0.055 }));
  },
};

export function play(name) {
  if (!enabled) return;
  if (!audio()) return;
  if (ctx.state === "suspended") ctx.resume();
  voices[name]?.();
}
