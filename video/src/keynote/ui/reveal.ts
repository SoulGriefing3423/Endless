import type React from "react";
import { springAt } from "../core/motion";

/** "Materializza, non dissolvere": sale di poco, perde la sfocatura e prende opacità insieme. */
export const materialize = (frame: number, start: number, { dy = 18, blur = 10, response = 0.42, scale = 0.985 } = {}): React.CSSProperties => {
  const p = springAt(frame, start, { response, damping: 0.86 });
  const q = Math.min(1, Math.max(0, p));
  if (q <= 0) return { opacity: 0 };
  return {
    opacity: Math.min(1, q * 1.4),
    transform: `translate3d(0, ${(1 - p) * dy}px, 0) scale(${scale + (1 - scale) * p})`,
    filter: q < 0.98 ? `blur(${((1 - q) * blur).toFixed(2)}px)` : undefined,
  };
};
