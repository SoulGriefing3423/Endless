// Impaginazione fissa dello slogan (larghezze misurate con Inter Display SemiBold a 104 px):
// così si sa sempre dove si trova il punto finale, che diventa la finestra della scena dopo.
export const TAG_SIZE = 104;
export const TAG_LS = -0.015; // tracking in em
export const TAG_Y = 40; // bordo alto della riga, dal centro dello schermo
const SPACE = 23.5;
const MEASURED: [string, number][] = [
  ["Il", 50.2],
  ["server", 297.1],
  ["che", 173.7],
  ["non", 178.4],
  ["finisce", 310.9],
  ["mai", 170.8],
];
const DOT_R = 9.5;
const ls = TAG_LS * TAG_SIZE;
const widths = MEASURED.map(([w, px]) => px + w.length * ls);
const total = widths.reduce((a, b) => a + b, 0) + SPACE * (MEASURED.length - 1) + 6 + DOT_R * 2;
let x = -total / 2;
export const TAG_WORDS = MEASURED.map(([w], i) => {
  const item = { text: w, x, w: widths[i] };
  x += widths[i] + SPACE;
  return item;
});
const last = TAG_WORDS[TAG_WORDS.length - 1];
// Linea di base di Inter Display con line-height 1: 0,864 em dal bordo alto.
export const TAG_BASELINE = TAG_Y + 0.864 * TAG_SIZE;
export const DOT = { x: last.x + last.w + 6 + DOT_R, y: TAG_BASELINE - DOT_R, r: DOT_R };
