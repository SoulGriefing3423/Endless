import React from "react";
import { LOGO_D, LOGO_H, LOGO_W } from "./logoPath";

// Il marchio Endless in SVG.
// draw: 0→1 disegna il contorno; fill: 0→1 lo riempie; sweep: posizione del riflesso (-1 → 2, fuori = spento).
export const Logo: React.FC<{
  height: number;
  draw?: number;
  fill?: number;
  sweep?: number;
  stroke?: number; // spessore del contorno in px a schermo
  color?: string;
  id: string;
  style?: React.CSSProperties;
}> = ({ height, draw = 1, fill = 1, sweep = -2, stroke = 2.2, color = "#f5f5f7", id, style }) => {
  const width = (height * LOGO_W) / LOGO_H;
  // Il tracciato vive in coordinate x10: lo spessore va convertito.
  const unit = (LOGO_H / height) * 10;
  const showSweep = sweep > -1 && sweep < 2;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${LOGO_W} ${LOGO_H}`} style={{ overflow: "visible", ...style }}>
      <defs>
        <linearGradient id={`${id}-sweep`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={LOGO_W} y2={LOGO_H * 0.6}>
          <stop offset={sweep - 0.25} stopColor={color} />
          <stop offset={sweep - 0.06} stopColor="#ffffff" />
          <stop offset={sweep} stopColor="#d9d4ff" />
          <stop offset={sweep + 0.06} stopColor="#ffffff" />
          <stop offset={sweep + 0.25} stopColor={color} />
        </linearGradient>
      </defs>
      <g transform={`translate(0,${LOGO_H}) scale(0.1,-0.1)`}>
        {fill > 0 ? (
          <path d={LOGO_D} fill={showSweep ? `url(#${id}-sweep)` : color} fillOpacity={fill} />
        ) : null}
        {draw < 1 || fill < 1 ? (
          <path
            d={LOGO_D}
            fill="none"
            stroke={color}
            strokeWidth={stroke * unit}
            strokeLinejoin="round"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={1 - draw}
            strokeOpacity={1 - fill}
          />
        ) : null}
      </g>
    </svg>
  );
};

// Punto del marchio da cui passa la camera (un varco scuro tra le due forme), in coordinate del viewBox.
export const LOGO_GAP = { x: 640, y: 560 };
