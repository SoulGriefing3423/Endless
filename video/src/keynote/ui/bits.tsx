import React from "react";
import { Img, staticFile } from "remotion";
import { UI } from "../fonts";

// Emoji 3D del server (immagini, non caratteri: niente quadratini vuoti).
export const Emoji: React.FC<{ name: string; size: number; style?: React.CSSProperties }> = ({ name, size, style }) => (
  <Img src={staticFile(`emoji/${name}.png`)} style={{ width: size, height: size, objectFit: "contain", ...style }} />
);

const AV: Record<string, [string, string]> = {
  Giulia: ["#ff9a8b", "#ff6a88"],
  Marco: ["#5ef0ff", "#3d8bff"],
  Sara: ["#c9a2ff", "#7b61ff"],
  Luca: ["#a8ff78", "#2fbf71"],
  Endless: ["#2b2b33", "#121217"],
  Noemi: ["#ffe27a", "#ff9a3c"],
};

export const Avatar: React.FC<{ name: string; size: number; logo?: React.ReactNode; ring?: boolean }> = ({ name, size, logo, ring }) => {
  const [a, b] = AV[name] ?? ["#666", "#333"];
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        flex: "none",
        background: `linear-gradient(145deg, ${a}, ${b})`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "rgba(255,255,255,0.92)",
        fontFamily: UI,
        fontWeight: 600,
        fontSize: size * 0.42,
        boxShadow: ring ? "0 0 0 3px rgba(10,10,14,1), 0 0 0 5px #3ddc84" : "inset 0 1px 0 rgba(255,255,255,0.25)",
      }}
    >
      {logo ?? name[0]}
    </div>
  );
};
