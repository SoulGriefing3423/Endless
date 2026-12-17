import React from "react";
import { Img, staticFile } from "remotion";
import { DISPLAY, UI } from "../fonts";
import { MUTED, WHITE, glass } from "../theme";
import { Avatar, Emoji } from "./bits";

// Card del mondo 3D: immagini vere del bot e piccole card di interfaccia.

export const ImageCard: React.FC<{ src: string }> = ({ src }) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      borderRadius: 30,
      overflow: "hidden",
      boxShadow: "0 50px 120px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.08)",
      background: "#0d0d12",
    }}
  >
    <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    <div style={{ position: "absolute", inset: 0, borderRadius: 30, boxShadow: "inset 0 1px 0 rgba(255,255,255,0.18)" }} />
  </div>
);

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ position: "absolute", inset: 0, ...glass(30, 0.07), padding: 30, boxSizing: "border-box", fontFamily: UI, color: WHITE, display: "flex", flexDirection: "column" }}>
    {children}
  </div>
);

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: "0.08em", color: MUTED }}>{children}</span>
);

export const LevelCard: React.FC<{ fill: number }> = ({ fill }) => (
  <Shell>
    <Label>LIVELLI</Label>
    <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 22 }}>
      <Emoji name="Classifica" size={64} />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ fontFamily: DISPLAY, fontSize: 46, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.05 }}>Livello 12</span>
        <span style={{ fontSize: 18, color: MUTED }}>3.420 / 4.000 XP</span>
      </div>
    </div>
    <div style={{ marginTop: "auto", height: 10, borderRadius: 5, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
      <div style={{ width: `${fill * 100}%`, height: "100%", borderRadius: 5, background: "linear-gradient(90deg, #c9a2ff, #7b61ff)" }} />
    </div>
  </Shell>
);

export const VoiceCard: React.FC<{ frame: number }> = ({ frame }) => (
  <Shell>
    <Label>VOCALI</Label>
    <span style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: 700, letterSpacing: "-0.02em", marginTop: 16 }}>Lounge</span>
    <div style={{ display: "flex", alignItems: "center", marginTop: "auto", gap: 18 }}>
      <div style={{ display: "flex" }}>
        {["Giulia", "Marco", "Sara", "Luca"].map((n, i) => (
          <div key={n} style={{ marginLeft: i ? -12 : 0, borderRadius: 30, boxShadow: "0 0 0 4px #18181f" }}>
            <Avatar name={n} size={50} />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 5, height: 44 }}>
        {Array.from({ length: 9 }, (_, i) => {
          const h = 10 + 30 * Math.abs(Math.sin(frame * 0.11 + i * 0.9) * Math.sin(frame * 0.05 + i * 0.4));
          return <div key={i} style={{ width: 6, height: h, borderRadius: 3, background: "#3ddc84" }} />;
        })}
      </div>
    </div>
  </Shell>
);

export const StarsCard: React.FC<{ value: number }> = ({ value }) => (
  <Shell>
    <Label>STELLE</Label>
    <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 18 }}>
      <Emoji name="Stella" size={60} />
      <span style={{ fontFamily: DISPLAY, fontSize: 64, fontWeight: 700, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
        {Math.round(value).toLocaleString("it-IT")}
      </span>
    </div>
    <span style={{ marginTop: "auto", fontSize: 18, color: "#ffd66b", fontWeight: 600 }}>+750 dal forziere</span>
  </Shell>
);

// Retro delle card quando l'anello le mostra di spalle.
export const CardBack: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div style={{ position: "absolute", inset: 0, ...glass(30, 0.05), display: "flex", alignItems: "center", justifyContent: "center" }}>{children}</div>
);
