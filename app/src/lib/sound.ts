// Tiny synthesised sounds: no files to load, off by one tap, silent until the first click.
const KEY = "menko.sound";
let on = true;
try {
  on = localStorage.getItem(KEY) !== "off";
} catch {
  /* private window */
}
let ctx: AudioContext | null = null;
window.addEventListener("pointerdown", () => {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
});

function tone(freq: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  if (!on || !ctx || ctx.state !== "running") return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur);
}

export const sound = {
  flip: (rarity: number) => {
    tone(320 + rarity * 120, 640 + rarity * 220, 0.12, "triangle", 0.12);
    if (rarity >= 2) [0.1, 0.2, 0.3].forEach((d, i) => tone(660 * (1 + i * 0.25), 700 * (1 + i * 0.25), 0.18, "triangle", 0.09, d));
  },
  slam: () => {
    tone(170, 38, 0.28, "sine", 0.55);
    tone(900, 120, 0.05, "square", 0.08);
    navigator.vibrate?.(40);
  },
  bell: () => [0, 0.32].forEach((d) => [880, 1320, 1760].forEach((f, i) => tone(f, f * 0.995, 1.1, "sine", 0.12 / (i + 1), d))),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, "triangle", 0.12, 0.7 + i * 0.11)),
  isOn: () => on,
  toggle: () => {
    on = !on;
    try {
      localStorage.setItem(KEY, on ? "on" : "off");
    } catch {
      /* ignore */
    }
    return on;
  },
};
