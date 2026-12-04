// Starlight Voyager — tiny synthesized sound effects with WebAudio. No
// audio files: every blip is an oscillator, so the game stays fully offline.
export function createAudio() {
  return { ctx: null, muted: false };
}

function ensure(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return null;
    audio.ctx = new Ctx();
    return audio.ctx;
  } catch {
    return null;
  }
}

function tone(audio, freq, dur, type = 'sine', gain = 0.05, slide = 0) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx || ctx.state === 'suspended') return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), ctx.currentTime + dur);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

export function playScan(audio) { tone(audio, 880, 0.35, 'sine', 0.05, 440); }
export function playMine(audio) { tone(audio, 220, 0.12, 'square', 0.04, -80); }
export function playDock(audio) { tone(audio, 520, 0.18, 'triangle', 0.05, 180); }
export function playHit(audio) { tone(audio, 140, 0.25, 'sawtooth', 0.07, -60); }
export function playCoin(audio) { tone(audio, 660, 0.12, 'sine', 0.05, 330); }
export function playWin(audio) {
  tone(audio, 523, 0.25, 'triangle', 0.06);
  setTimeout(() => tone(audio, 659, 0.25, 'triangle', 0.06), 140);
  setTimeout(() => tone(audio, 784, 0.45, 'triangle', 0.06), 280);
}
export function playThrust(audio) { tone(audio, 90, 0.08, 'sawtooth', 0.015, 30); }
