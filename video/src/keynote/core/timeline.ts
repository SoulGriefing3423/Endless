// Timeline centrale del trailer (60 fps, 18,4 secondi = 1104 frame).
// Ogni scena legge i suoi tempi da qui: i passaggi tra una scena e l'altra
// (elementi condivisi, zoom attraverso, dolly) usano gli stessi numeri.

export const FPS = 60;
export const DURATION = 1104;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const T = {
  // 1. Intro minimale: il marchio si disegna nel buio
  intro: { from: 0, to: 168 },
  spark: 6, // nasce il punto di luce
  draw: [14, 86] as const, // il contorno si disegna
  fill: [62, 100] as const, // il marchio si riempie
  sweep: [84, 124] as const, // riflesso che attraversa il marchio
  anticipation: [106, 118] as const, // piccolo arretramento prima dello zoom
  zoom: [118, 162] as const, // la camera passa attraverso il marchio

  // 2. Tipografia: "Endless" sale dalla maschera, poi lascia spazio allo slogan
  type: { from: 150, to: 324 },
  letters: 154, // prima lettera
  tracking: [154, 244] as const,
  kicker: [214, 262] as const, // "Endless" si rimpicciolisce e sale
  tagline: 226, // prima parola dello slogan
  tagExit: [282, 308] as const, // le parole escono verso l'alto, resta il punto

  // 3–5. Il mondo 3D: interfaccia → spazio di card → anello
  world: { from: 298, to: 968 },
  dot: [298, 324] as const, // il punto va al centro e diventa un cerchio
  morph: [316, 364] as const, // cerchio → pannello di vetro → finestra
  ui: 336, // si accende l'interfaccia
  orbit: [354, 544] as const,
  toast: 428,
  chip: 454,
  rack: [442, 486] as const, // fuoco dalla finestra alla notifica e ritorno
  retract: [516, 542] as const, // notifica e badge rientrano nella finestra
  pull: [536, 616] as const, // dolly indietro: la finestra è una tra tante
  stops: [
    { whip: [616, 640] as const, word: 626, hold: 676 }, // Gioca.
    { whip: [676, 702] as const, word: 688, hold: 736 }, // Vinci.
    { whip: [736, 762] as const, word: 748, hold: 808 }, // Sali di livello.
  ],
  ring: [808, 870] as const, // le card si dispongono ad anello
  spin: [836, 958] as const,
  collapse: [914, 960] as const, // l'anello si chiude in un punto di luce

  // 6. Chiusura
  close: { from: 954, to: 1104 },
  mark: 958,
  lockup: [986, 1030] as const,
  sub: 1020,
  sweep2: [1034, 1090] as const,
};

// Motion blur: campioni per frame dentro l'otturatore a 180°.
// Nei passaggi veloci servono più campioni perché la scia sia continua.
const FAST: [number, number, number][] = [
  [114, 170, 12], // zoom attraverso il marchio
  [140, 200, 8], // lettere che salgono
  [210, 262, 6],
  [286, 324, 10], // parole che escono, punto che vola
  [324, 369, 6],
  [512, 624, 10], // rientro e dolly indietro
  [614, 644, 12], // colpi di frusta
  [674, 706, 12],
  [734, 766, 12],
  [804, 874, 8],
  [874, 964, 12], // anello che gira e si chiude
  [964, 1034, 6],
];

export const samplesAt = (frame: number) => {
  let n = 3;
  for (const [a, b, k] of FAST) if (frame >= a && frame < b) n = Math.max(n, k);
  return n;
};

/** Istanti (frame frazionari) da renderizzare per ogni frame finale. */
export const subframes = (frame: number, angle = 180) => {
  const n = samplesAt(frame);
  const open = angle / 360;
  return Array.from({ length: n }, (_, i) => frame + open * ((i + 0.5) / n - 0.5));
};
