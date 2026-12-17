// Apertura: testo parola per parola, logo, "Endless community.", dock delle icone.
import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BlurWords, GlowText, gradientText } from "./Text";
import { Shell } from "./Shell";
import { CLAMP, EASE, GRAD } from "./theme";
import { BRAND, SANS } from "./fonts";

export const Intro: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const swap = 24;
  const first = interpolate(frame, [swap - 6, swap], [1, 0], CLAMP);
  return (
    <Shell dur={dur}>
      {frame < swap ? (
        <div style={{ opacity: first, filter: `blur(${(1 - first) * 12}px)` }}>
          <BlurWords text="C'è un server" delay={1} stagger={3} size={120} />
        </div>
      ) : (
        <BlurWords
          text="che non finisce mai."
          delay={swap}
          stagger={3}
          size={120}
          wordStyle={(i) => (i === 3 ? { ...gradientText(GRAD.blurple), filter: undefined } : undefined)}
        />
      )}
    </Shell>
  );
};

export const Logo: React.FC<{ size: number; style?: React.CSSProperties }> = ({ size, style }) => (
  <Img src={staticFile("logo.svg")} style={{ height: size, width: size * (1232 / 1584), ...style }} />
);

export const Lockup: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 16, stiffness: 220, mass: 0.7 } });
  const word = interpolate(frame, [5, 16], [0, 1], { ...CLAMP, easing: EASE });
  const glow = interpolate(frame, [0, 12, 40], [0, 1, 0.5], CLAMP);
  return (
    <Shell dur={dur}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, rgba(88,101,242,${0.35 * glow}) 0%, transparent 45%)` }} />
      <div style={{ display: "flex", alignItems: "center", gap: 48 }}>
        <div style={{ scale: String(interpolate(s, [0, 1], [0.6, 1])), opacity: s, filter: `blur(${(1 - s) * 24}px) drop-shadow(0 0 ${40 * glow}px rgba(140,150,255,0.9))` }}>
          <Logo size={230} />
        </div>
        <div style={{ overflow: "hidden", paddingRight: 10 }}>
          <div
            style={{
              fontFamily: BRAND,
              fontWeight: 800,
              fontSize: 190,
              color: "white",
              letterSpacing: "-0.02em",
              translate: `${(1 - word) * -260}px 0`,
              opacity: word,
              filter: `blur(${(1 - word) * 14}px)`,
            }}
          >
            Endless
          </div>
        </div>
      </div>
    </Shell>
  );
};

export const Tagline: React.FC<{ dur: number }> = ({ dur }) => (
  <Shell dur={dur}>
    <div style={{ display: "flex", gap: 34, alignItems: "baseline" }}>
      <BlurWords text="Endless" delay={0} size={128} />
      <GlowText text="community." gradient={GRAD.blurple} glow="rgba(110,120,255,0.6)" delay={5} size={128} />
    </div>
  </Shell>
);

const ICONS = ["Stella", "Moneta", "Fiamma", "Forziere", "Trofeo", "Microfono", "Corona", "Gemma", "Regalo", "Ticket", "Partner", "Scudo"];

export const Dock: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const size = 112, gap = 22;
  const total = ICONS.length * size + (ICONS.length - 1) * gap;
  const bar = spring({ frame, fps, config: { damping: 18, stiffness: 240 } });
  // il "mouse" che passa sopra e ingrandisce le icone
  const mx = interpolate(frame, [12, dur - 4], [-120, total + 120], CLAMP);
  return (
    <Shell dur={dur}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          gap,
          padding: "22px 30px",
          borderRadius: 44,
          background: "rgba(255,255,255,0.07)",
          border: "1.5px solid rgba(255,255,255,0.14)",
          boxShadow: "0 30px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.12)",
          scale: String(interpolate(bar, [0, 1], [0.85, 1])),
          opacity: bar,
          filter: `blur(${(1 - bar) * 10}px)`,
        }}
      >
        {ICONS.map((name, i) => {
          const pop = spring({ frame: frame - 2 - i, fps, config: { damping: 11, stiffness: 300 } });
          const cx = i * (size + gap) + size / 2;
          const mag = 1 + 0.5 * Math.exp(-(((mx - cx) / 150) ** 2));
          return (
            <div key={name} style={{ width: size, height: size, display: "flex", justifyContent: "center", alignItems: "flex-end" }}>
              <Img
                src={staticFile(`emoji/${name}.png`)}
                style={{
                  width: size,
                  height: size,
                  scale: String(pop * mag),
                  translate: `0 ${-(mag - 1) * size * 0.55}px`,
                  transformOrigin: "50% 100%",
                  filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.45))",
                }}
              />
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 250,
          fontFamily: SANS,
          fontWeight: 500,
          fontSize: 44,
          color: "rgba(255,255,255,0.55)",
          letterSpacing: "-0.01em",
          opacity: interpolate(frame, [8, 15], [0, 1], CLAMP),
        }}
      >
        Tutto quello che ti serve, in un solo server.
      </div>
    </Shell>
  );
};
