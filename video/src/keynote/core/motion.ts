import { Easing } from "remotion";

// Curve di animazione del trailer. Tutte le funzioni accettano frame
// frazionari: il motion blur campiona tra un frame e l'altro.

// Uscita lunga e morbida, per gli arrivi ("ease out" alla Apple).
export const OUT = Easing.bezier(0.16, 1, 0.3, 1);
// Arrivo deciso con coda breve: testi e card che si posano.
export const SETTLE = Easing.bezier(0.22, 1, 0.36, 1);
// Accelerazione pulita per le uscite e i movimenti di camera veloci.
export const IN = Easing.bezier(0.6, 0, 0.84, 0.2);
// Movimento di camera: parte con inerzia, arriva senza strappi.
export const CAMERA = Easing.bezier(0.65, 0, 0.25, 1);
// Colpo di frusta: quasi tutto lo spostamento a metà corsa (pan veloci).
export const WHIP = Easing.bezier(0.83, 0, 0.17, 1);
// Lineare per derive lente e continue.
export const LINEAR = (t: number) => t;

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Avanzamento 0→1 tra due frame, con una curva. */
export const prog = (frame: number, from: number, to: number, ease: (t: number) => number = OUT) =>
  ease(clamp01((frame - from) / (to - from)));

/** Valore da a→b tra due frame, con una curva. */
export const tween = (frame: number, from: number, to: number, a: number, b: number, ease: (t: number) => number = OUT) =>
  lerp(a, b, prog(frame, from, to, ease));

/**
 * Molla analitica (deterministica, frame frazionari ok).
 * response = secondi per arrivare circa a destinazione, damping = rapporto di smorzamento.
 * damping 1 = critica (nessun rimbalzo); 0.8 ≈ 1.5% di overshoot; 0.76 ≈ 2.5%.
 */
export const springAt = (frame: number, start: number, { response = 0.45, damping = 0.82, fps = 60 } = {}) => {
  const t = (frame - start) / fps;
  if (t <= 0) return 0;
  const w = (2 * Math.PI) / response;
  if (damping >= 1) {
    return 1 - Math.exp(-w * t) * (1 + w * t);
  }
  const wd = w * Math.sqrt(1 - damping * damping);
  const v = 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w) / wd) * Math.sin(wd * t));
  return v;
};

/** Molla che va da a a b. */
export const springTo = (frame: number, start: number, a: number, b: number, opts?: Parameters<typeof springAt>[2]) =>
  lerp(a, b, springAt(frame, start, opts));

/** Rumore morbido e deterministico (somma di seni): per derive e "respiro" degli oggetti. */
export const drift = (frame: number, seed: number, amp = 1, speed = 1) => {
  const t = frame / 60;
  return (
    amp *
    (Math.sin(t * 0.9 * speed + seed * 1.7) * 0.6 +
      Math.sin(t * 1.7 * speed + seed * 3.1) * 0.3 +
      Math.sin(t * 2.9 * speed + seed * 5.3) * 0.1)
  );
};

type Ease = (t: number) => number;
export type Key<T extends Record<string, number>> = { f: number; v: T; e?: Ease };

/**
 * Traccia a fotogrammi chiave: ogni chiave dice dove si trova l'oggetto
 * a quel frame e con quale curva ci arriva (e = curva del tratto che finisce lì).
 * Le chiavi successive possono lasciare fuori dei valori: restano uguali.
 */
export const track = <T extends Record<string, number>>(frame: number, keys: Key<T>[]): T => {
  const full: T[] = [];
  keys.forEach((k, i) => full.push({ ...(i ? full[i - 1] : {}), ...k.v } as T));
  if (frame <= keys[0].f) return full[0];
  for (let i = 1; i < keys.length; i++) {
    if (frame <= keys[i].f) {
      const t = (keys[i].e ?? CAMERA)(clamp01((frame - keys[i - 1].f) / (keys[i].f - keys[i - 1].f)));
      const a = full[i - 1];
      const b = full[i];
      const out: Record<string, number> = {};
      for (const key of Object.keys(b)) out[key] = lerp(a[key] ?? b[key], b[key], t);
      return out as T;
    }
  }
  return full[full.length - 1];
};
