import React from "react";
import { interpolate, interpolateColors, random, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CLAMP, EASE } from "./theme";
import { SANS } from "./fonts";

export const gradientText = (gradient: string): React.CSSProperties => ({
  backgroundImage: gradient,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
});

const base = (size: number): React.CSSProperties => ({
  fontFamily: SANS,
  fontWeight: 600,
  fontSize: size,
  letterSpacing: "-0.035em",
  lineHeight: 1.05,
  whiteSpace: "pre",
});

// Parola per parola: dal grigio sfocato al bianco nitido (come "Do you wanna learn to…").
export const BlurWords: React.FC<{
  text: string;
  delay?: number;
  stagger?: number;
  size?: number;
  style?: React.CSSProperties;
  wordStyle?: (i: number) => React.CSSProperties | undefined;
}> = ({ text, delay = 0, stagger = 4, size = 120, style, wordStyle }) => {
  const frame = useCurrentFrame();
  const words = text.split(" ");
  return (
    <div style={{ ...base(size), display: "flex", flexWrap: "wrap", justifyContent: "center", ...style }}>
      {words.map((w, i) => {
        const f = frame - delay - i * stagger;
        const p = interpolate(f, [0, 16], [0, 1], { ...CLAMP, easing: EASE });
        const extra = wordStyle?.(i);
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              marginRight: i < words.length - 1 ? "0.26em" : 0,
              opacity: p,
              filter: `blur(${(1 - p) * 18}px)`,
              translate: `0 ${(1 - p) * 0.18 * size}px`,
              color: interpolateColors(f, [0, 24], ["#5d5d66", "#ffffff"]),
              ...extra,
            }}
          >
            {w}
          </span>
        );
      })}
    </div>
  );
};

// Macchina da scrivere con il cursore che brilla (come "Wri|t").
export const Typewriter: React.FC<{ text: string; delay?: number; perChar?: number; size?: number; caret?: string }> = ({
  text, delay = 0, perChar = 2.4, size = 150, caret = "#ffd60a",
}) => {
  const frame = useCurrentFrame();
  const n = Math.floor(interpolate(frame - delay, [0, text.length * perChar], [0, text.length], CLAMP));
  const typing = n < text.length;
  const on = typing || Math.floor((frame - delay) / 9) % 2 === 0;
  return (
    <div style={{ ...base(size), color: "white", display: "flex", alignItems: "center" }}>
      <span>{text.slice(0, n)}</span>
      <span
        style={{
          display: "inline-block",
          width: size * 0.06,
          height: size * 0.95,
          marginLeft: size * 0.04,
          borderRadius: 4,
          background: caret,
          boxShadow: `0 0 ${size * 0.25}px ${caret}`,
          opacity: on ? 1 : 0,
        }}
      />
    </div>
  );
};

// Lettere sparse che si ricompongono (come "Move it.").
export const ScatterLetters: React.FC<{ text: string; delay?: number; size?: number; seed?: string; style?: React.CSSProperties }> = ({
  text, delay = 0, size = 160, seed = "s", style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ ...base(size), color: "white", display: "flex", ...style }}>
      {text.split("").map((ch, i) => {
        const s = spring({ frame: frame - delay - i * 1.2, fps, config: { damping: 14, stiffness: 120, mass: 0.7 } });
        const rx = (random(`${seed}x${i}`) - 0.5) * 520;
        const ry = (random(`${seed}y${i}`) - 0.5) * 360;
        const rr = (random(`${seed}r${i}`) - 0.5) * 140;
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              translate: `${(1 - s) * rx}px ${(1 - s) * ry}px`,
              rotate: `${(1 - s) * rr}deg`,
              scale: String(interpolate(s, [0, 1], [0.4, 1])),
              opacity: interpolate(s, [0, 0.25], [0, 1], CLAMP),
              filter: `blur(${(1 - Math.min(1, s)) * 10}px)`,
            }}
          >
            {ch === " " ? "\u00a0" : ch}
          </span>
        );
      })}
    </div>
  );
};

// Testo a gradiente che si accende, con un riflesso che lo attraversa.
export const GlowText: React.FC<{ text: string; gradient: string; glow: string; delay?: number; size?: number; style?: React.CSSProperties }> = ({
  text, gradient, glow, delay = 0, size = 150, style,
}) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame - delay, [0, 20], [0, 1], { ...CLAMP, easing: EASE });
  const sweep = interpolate(frame - delay, [6, 40], [-60, 160], CLAMP);
  return (
    <div style={{ position: "relative", ...base(size), opacity: p, filter: `blur(${(1 - p) * 20}px)`, scale: String(interpolate(p, [0, 1], [1.08, 1])), ...style }}>
      <span style={{ position: "absolute", inset: 0, ...gradientText(gradient), filter: `blur(${size * 0.18}px)`, opacity: 0.75 }}>{text}</span>
      <span style={{ position: "relative", ...gradientText(`linear-gradient(100deg, transparent ${sweep - 18}%, rgba(255,255,255,0.95) ${sweep}%, transparent ${sweep + 18}%), ${gradient}`) }}>
        {text}
      </span>
      <span style={{ position: "absolute", inset: 0, textShadow: `0 0 ${size * 0.4}px ${glow}`, color: "transparent" }}>{text}</span>
    </div>
  );
};
