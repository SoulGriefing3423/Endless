import React from "react";
import { AbsoluteFill } from "remotion";

// Tutto il trailer è disegnato su un palco di 1920×1080 "punti".
// Con scale > 1 lo zoom CSS fa rasterizzare testi, SVG e bordi alla
// risoluzione piena (non è un ingrandimento di un'immagine).
export const DESIGN_W = 1920;
export const DESIGN_H = 1080;

export const Stage: React.FC<{ children: React.ReactNode; scale: number }> = ({ children, scale }) => (
  <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
    <div style={{ position: "absolute", left: 0, top: 0, width: DESIGN_W, height: DESIGN_H, zoom: scale, overflow: "hidden" }}>
      {children}
    </div>
  </AbsoluteFill>
);
