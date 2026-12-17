import React from "react";
import { random } from "remotion";
import { drift } from "../core/motion";

// Particelle di luce sfocate su tre piani (parallasse).
// Sono gradienti radiali già morbidi: niente filtri costosi.
type P = { x: number; y: number; r: number; a: number; hue: number; layer: number };

export const makeBokeh = (seed: string, count: number, spreadX = 2400, spreadY = 1400): P[] =>
  Array.from({ length: count }, (_, i) => ({
    x: (random(`${seed}x${i}`) - 0.5) * spreadX,
    y: (random(`${seed}y${i}`) - 0.5) * spreadY,
    r: 3 + random(`${seed}r${i}`) ** 2.2 * 26,
    a: 0.05 + random(`${seed}a${i}`) * 0.22,
    hue: random(`${seed}h${i}`),
    layer: Math.floor(random(`${seed}l${i}`) * 3),
  }));

const COLORS = ["255,255,255", "170,160,255", "140,200,255"];

/** Campo 2D: offset e zoom della camera, ogni piano si muove con la sua profondità. */
export const Bokeh2D: React.FC<{ points: P[]; frame: number; zoom?: number; dx?: number; dy?: number; opacity?: number }> = ({
  points,
  frame,
  zoom = 1,
  dx = 0,
  dy = 0,
  opacity = 1,
}) => (
  <div style={{ position: "absolute", left: "50%", top: "50%", opacity }}>
    {points.map((p, i) => {
      const depth = [0.35, 0.6, 1][p.layer];
      const z = 1 + (zoom - 1) * depth;
      const x = (p.x + drift(frame, i, 18 * depth, 0.6)) * z + dx * depth;
      const y = (p.y + drift(frame, i + 40, 14 * depth, 0.5)) * z + dy * depth;
      const r = p.r * (0.6 + depth * 0.6) * Math.sqrt(z);
      const c = COLORS[Math.floor(p.hue * 3)];
      return (
        <div
          key={i}
          style={{
            position: "absolute",
            left: x - r,
            top: y - r,
            width: r * 2,
            height: r * 2,
            borderRadius: "50%",
            background: `radial-gradient(circle, rgba(${c},${p.a}) 0%, rgba(${c},${p.a * 0.5}) 35%, rgba(${c},0) 70%)`,
          }}
        />
      );
    })}
  </div>
);
