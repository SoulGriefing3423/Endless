import type React from "react";

// Palette: nero profondo, bianchi caldi, colore solo dove serve.
export const INK = "#030304";
export const WHITE = "#f5f5f7";
export const MUTED = "#8e8e96";
export const FAINT = "#4a4a52";

// Accenti (un colore per idea, mai tutti insieme).
export const ACCENT = {
  endless: ["#8b7bff", "#5b8cff", "#45d4ff"], // viola → blu → azzurro
  play: ["#5ef0ff", "#3d8bff"],
  win: ["#ffe27a", "#ffb02e"],
  level: ["#c9a2ff", "#7b61ff"],
};

export const grad = (c: string[], angle = 100) => `linear-gradient(${angle}deg, ${c.join(", ")})`;

export const gradText = (c: string[], angle = 100): React.CSSProperties => ({
  backgroundImage: grad(c, angle),
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
});

// Vetro scuro: superficie traslucida, bordo superiore luminoso, ombra diffusa.
export const glass = (radius = 28, tint = 0.06): React.CSSProperties => ({
  borderRadius: radius,
  background: `linear-gradient(180deg, rgba(255,255,255,${tint + 0.035}) 0%, rgba(255,255,255,${tint}) 40%, rgba(255,255,255,${tint * 0.6}) 100%), rgba(20,20,28,0.88)`,
  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.16), inset 0 0 0 1px rgba(255,255,255,0.07), 0 40px 120px rgba(0,0,0,0.55), 0 12px 32px rgba(0,0,0,0.35)`,
});
