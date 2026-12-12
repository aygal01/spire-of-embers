// Synthesized WebAudio sound effects — no audio assets, no network.
let ctx = null;
export let soundOn = localStorage.getItem('soe-sound') !== 'off';
export function toggleSound() {
  soundOn = !soundOn;
  localStorage.setItem('soe-sound', soundOn ? 'on' : 'off');
  return soundOn;
}
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur = 0.12, type = 'sine', gain = 0.12, slide = 0) {
  if (!soundOn) return;
  try {
    const a = ac(), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), a.currentTime + dur);
    g.gain.setValueAtTime(gain, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + dur);
  } catch { /* audio unavailable */ }
}
export const sfx = {
  click: () => tone(660, 0.06, 'triangle', 0.06),
  card: () => tone(520, 0.09, 'triangle', 0.09, 240),
  attack: () => tone(180, 0.16, 'sawtooth', 0.13, -110),
  block: () => tone(320, 0.12, 'square', 0.07, -80),
  hurt: () => tone(120, 0.22, 'sawtooth', 0.14, -60),
  poison: () => tone(900, 0.18, 'sine', 0.08, -650),
  gold: () => { tone(1320, 0.09, 'triangle', 0.09); setTimeout(() => tone(1760, 0.12, 'triangle', 0.09), 70); },
  heal: () => tone(523, 0.25, 'sine', 0.1, 260),
  death: () => tone(220, 0.5, 'sawtooth', 0.12, -180),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.12), i * 140)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'triangle', 0.12), i * 180)),
  potion: () => tone(740, 0.16, 'sine', 0.1, 420),
  turn: () => tone(440, 0.08, 'triangle', 0.07),
};
