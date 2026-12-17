// La sequenza dei verbi: ogni parola con il suo effetto, e i pezzi del bot che fluttuano.
import React from "react";
import { AbsoluteFill, Img, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BlurWords, GlowText, ScatterLetters, Typewriter, gradientText } from "./Text";
import { Shell } from "./Shell";
import { Logo } from "./scenes1";
import { BLURPLE, CLAMP, EASE, GRAD } from "./theme";
import { SANS } from "./fonts";

export const Chatta: React.FC<{ dur: number }> = ({ dur }) => (
  <Shell dur={dur} out={3}>
    <Typewriter text="Chatta." delay={1} size={170} />
  </Shell>
);

// Notifiche in vetro su fondo chiaro (come nel secondo video).
const NOTES = [
  { at: 1, title: "Nuovo livello!", text: "Sei salito al livello 12. +500 stelle" },
  { at: 10, title: "Forziere aperto", text: "L'hai aperto per primo: +750 stelle" },
  { at: 19, title: "Streak di 27 giorni", text: "Non hai mai saltato un giorno. Continua così" },
];

const Note: React.FC<{ title: string; text: string; style: React.CSSProperties; content?: number }> = ({ title, text, style, content = 1 }) => (
  <div
    style={{
      position: "absolute",
      width: 900,
      height: 168,
      borderRadius: 52,
      display: "flex",
      alignItems: "center",
      gap: 34,
      padding: "0 44px",
      background: "rgba(255,255,255,0.62)",
      border: "1.5px solid rgba(255,255,255,0.9)",
      boxShadow: "0 30px 70px rgba(40,50,120,0.18), 0 4px 14px rgba(40,50,120,0.08)",
      backdropFilter: "blur(30px)",
      ...style,
    }}
  >
    <div style={{ width: 96, height: 96, borderRadius: 26, background: `linear-gradient(145deg, #7b86ff, ${BLURPLE})`, display: "flex", justifyContent: "center", alignItems: "center", flexShrink: 0, opacity: content }}>
      <Logo size={64} />
    </div>
    <div style={{ fontFamily: SANS, display: "flex", flexDirection: "column", gap: 6, flex: 1, opacity: content }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, color: "rgba(30,32,60,0.5)", fontWeight: 500 }}>
        <span>ENDLESS</span>
        <span>adesso</span>
      </div>
      <div style={{ fontSize: 42, fontWeight: 600, color: "#14142b", letterSpacing: "-0.02em" }}>{title}</div>
      <div style={{ fontSize: 32, fontWeight: 500, color: "rgba(20,20,43,0.6)" }}>{text}</div>
    </div>
  </div>
);

export const Notifications: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Shell dur={dur} out={0} bg="linear-gradient(180deg, #f4f5fb 0%, #e6e8f4 100%)">
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 30% 75%, rgba(120,130,255,0.35) 0%, transparent 50%), radial-gradient(ellipse at 80% 20%, rgba(255,140,200,0.25) 0%, transparent 45%)" }} />
      {NOTES.map((n, i) => {
        const enter = spring({ frame: frame - n.at, fps, config: { damping: 16, stiffness: 240 } });
        // quante notifiche più nuove sono già arrivate: questa scivola dietro
        const behind = NOTES.slice(i + 1).reduce((t, m) => t + spring({ frame: frame - m.at, fps, config: { damping: 18, stiffness: 240 } }), 0);
        return (
          <Note
            key={n.title}
            title={n.title}
            text={n.text}
            content={Math.max(0, 1 - behind * 1.4)}
            style={{
              translate: `0 ${(1 - enter) * -420 + behind * 34}px`,
              scale: String(1.25 * (1 - behind * 0.06) * interpolate(enter, [0, 1], [0.9, 1])),
              opacity: enter * (1 - Math.max(0, behind - 1.6)),
              filter: `blur(${(1 - enter) * 14 + behind * 1.5}px)`,
              zIndex: 10 + i,
            }}
          />
        );
      })}
    </Shell>
  );
};

export const Livello: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const fill = interpolate(frame, [5, 22], [0.08, 1], { ...CLAMP, easing: EASE });
  return (
    <Shell dur={dur}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 70 }}>
        <BlurWords text="Sali di livello." delay={0} stagger={2} size={150} wordStyle={(i) => (i === 2 ? { ...gradientText(GRAD.purple), filter: undefined } : undefined)} />
        <div style={{ width: 760, height: 22, borderRadius: 11, background: "rgba(255,255,255,0.1)", opacity: interpolate(frame, [3, 8], [0, 1], CLAMP) }}>
          <div style={{ width: `${fill * 100}%`, height: "100%", borderRadius: 11, backgroundImage: GRAD.purple, boxShadow: "0 0 40px rgba(168,85,247,0.8)" }} />
        </div>
      </div>
    </Shell>
  );
};

export const Gioca: React.FC<{ dur: number }> = ({ dur }) => (
  <Shell dur={dur} out={3}>
    <ScatterLetters text="Gioca." delay={0} size={190} seed="gioca" />
  </Shell>
);

// Una scheda del bot dentro un telefono che entra inclinato.
export const Phone: React.FC<{ src: string; width: number; style?: React.CSSProperties }> = ({ src, width, style }) => (
  <div
    style={{
      width,
      padding: width * 0.035,
      borderRadius: width * 0.13,
      background: "linear-gradient(160deg, #2b2b30, #0e0e10)",
      boxShadow: "0 60px 120px rgba(0,0,0,0.7), inset 0 0 0 2px rgba(255,255,255,0.08)",
      ...style,
    }}
  >
    <Img src={staticFile(src)} style={{ width: "100%", display: "block", borderRadius: width * 0.1 }} />
  </div>
);

export const Slot: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 17, stiffness: 220, mass: 0.8 } });
  const float = Math.sin(frame / 9) * 8;
  const lines = ["Slot.", "Dadi.", "Blackjack.", "Sfide 1 contro 1."];
  return (
    <Shell dur={dur}>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 68% 55%, rgba(34,197,94,0.22) 0%, transparent 40%)" }} />
      <div style={{ position: "absolute", left: 200, display: "flex", flexDirection: "column", gap: 10 }}>
        {lines.map((l, i) => (
          <BlurWords key={l} text={l} delay={2 + i * 3} size={90} style={{ justifyContent: "flex-start" }} />
        ))}
      </div>
      <div style={{ position: "absolute", right: 260, perspective: 1600 }}>
        <Phone
          src="slot.webp"
          width={560}
          style={{
            rotate: `x ${interpolate(s, [0, 1], [38, 6])}deg`,
            translate: `0 ${(1 - s) * 420 + float}px`,
            scale: String(interpolate(s, [0, 1], [0.8, 1])),
            opacity: s,
          }}
        />
      </div>
    </Shell>
  );
};

// "Vinci." con la linea che passa e lascia il verde (come "Upscale it.").
export const Vinci: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [1, 13], [-5, 105], { ...CLAMP, easing: EASE });
  const size = 190;
  const base: React.CSSProperties = { fontFamily: SANS, fontWeight: 600, fontSize: size, letterSpacing: "-0.035em" };
  return (
    <Shell dur={dur} out={3}>
      <div style={{ position: "relative" }}>
        <div style={{ ...base, color: "white", clipPath: `inset(0 0 0 ${x}%)`, filter: "blur(1.5px)", opacity: 0.8 }}>Vinci.</div>
        <div style={{ ...base, position: "absolute", inset: 0, ...gradientText(GRAD.green), clipPath: `inset(0 ${100 - x}% 0 0)` }}>Vinci.</div>
        <div style={{ ...base, position: "absolute", inset: 0, color: "transparent", textShadow: "0 0 70px rgba(132,255,92,0.75)", clipPath: `inset(0 ${100 - x}% 0 0)` }}>Vinci.</div>
        <div style={{ position: "absolute", top: -60, bottom: -60, left: `${x}%`, width: 3, background: "white", boxShadow: "0 0 24px white", opacity: x > 0 && x < 100 ? 1 : 0 }} />
      </div>
    </Shell>
  );
};

// Le schede vere del bot che arrivano da lati diversi, sfocate dal movimento.
const CARDS = [
  { src: "chest.webp", x: -600, from: [-900, 300], rot: -7, at: 0 },
  { src: "streak.webp", x: 0, from: [0, 900], rot: 0, at: 3 },
  { src: "titanium.png", x: 600, from: [900, 300], rot: 7, at: 6 },
];
export const Collage: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Shell dur={dur}>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 60%, rgba(88,101,242,0.25) 0%, transparent 55%)" }} />
      <div style={{ position: "absolute", perspective: 2000, width: "100%", height: "100%", display: "flex", justifyContent: "center", alignItems: "center" }}>
        {CARDS.map((c) => {
          const s = spring({ frame: frame - c.at, fps, config: { damping: 18, stiffness: 200 } });
          const v = spring({ frame: frame - c.at - 1, fps, config: { damping: 18, stiffness: 200 } }) - s; // velocità → mosso
          const drift = interpolate(frame, [0, dur], [0, 1]) * (c.x === 0 ? -20 : 0);
          return (
            <Img
              key={c.src}
              src={staticFile(c.src)}
              style={{
                position: "absolute",
                width: 470,
                borderRadius: 34,
                boxShadow: "0 50px 100px rgba(0,0,0,0.6)",
                translate: `${c.x + (1 - s) * c.from[0]}px ${(1 - s) * c.from[1] + drift}px`,
                rotate: `${c.rot * s}deg`,
                scale: String(c.x === 0 ? 1.06 : 0.96),
                opacity: Math.min(1, s * 2),
                filter: `blur(${Math.min(30, Math.abs(v) * 260)}px)`,
                zIndex: c.x === 0 ? 2 : 1,
              }}
            />
          );
        })}
      </div>
    </Shell>
  );
};

// "Parla." con le tracce audio colorate (come le tracce verdi e viola).
const TRACKS = [GRAD.green, GRAD.purple, GRAD.pink, GRAD.warm];
export const Parla: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const head = interpolate(frame, [6, dur], [0, 1]);
  return (
    <Shell dur={dur}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 60 }}>
        <BlurWords text="Parla." size={150} />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 14 }}>
          {TRACKS.map((g, i) => {
            const s = spring({ frame: frame - 3 - i * 2, fps, config: { damping: 15, stiffness: 260 } });
            return (
              <div
                key={i}
                style={{
                  width: 900,
                  height: 74,
                  borderRadius: 16,
                  backgroundImage: g,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "0 18px",
                  overflow: "hidden",
                  opacity: s,
                  translate: `${(1 - s) * 160}px 0`,
                  boxShadow: "0 0 40px rgba(255,255,255,0.08)",
                }}
              >
                {Array.from({ length: 70 }, (_, k) => {
                  const amp = 0.15 + random(`t${i}-${k}`) * 0.85 * (0.6 + 0.4 * Math.sin(frame / 2 + k / 2 + i));
                  return <div key={k} style={{ width: 6, height: `${amp * 70}%`, borderRadius: 3, background: "rgba(0,0,0,0.28)" }} />;
                })}
              </div>
            );
          })}
          <div style={{ position: "absolute", top: -16, bottom: -16, left: `${head * 100}%`, width: 3, background: "white", boxShadow: "0 0 18px white", opacity: interpolate(frame, [9, 13], [0, 1], CLAMP) }} />
        </div>
        <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 40, color: "rgba(255,255,255,0.55)", opacity: interpolate(frame, [8, 14], [0, 1], CLAMP) }}>
          Vocali tutte tue: le crei entrando, spariscono quando esci.
        </div>
      </div>
    </Shell>
  );
};

// I gradi dello shop, ognuno con il suo colore.
const TIERS = [
  { name: "Endless Plus+", g: GRAD.gold, glow: "rgba(255,200,60,0.45)" },
  { name: "Endless Premium", g: GRAD.violet, glow: "rgba(140,120,255,0.5)" },
  { name: "Endless Titanium", g: GRAD.silver, glow: "rgba(220,225,240,0.45)" },
];
export const Gradi: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  return (
    <Shell dur={dur}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
        <div style={{ marginBottom: 30 }}>
          <GlowText text="Sali di grado." gradient={GRAD.warm} glow="rgba(255,120,60,0.55)" size={130} />
        </div>
        {TIERS.map((t, i) => (
          <GlowText key={t.name} text={t.name} gradient={t.g} glow={t.glow} delay={7 + i * 3} size={92} />
        ))}
        <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 40, color: "rgba(255,255,255,0.55)", marginTop: 30, opacity: interpolate(frame, [18, 25], [0, 1], CLAMP) }}>
          Con le stelle che guadagni giocando e chattando.
        </div>
      </div>
    </Shell>
  );
};

export const Gratis: React.FC<{ dur: number }> = ({ dur }) => (
  <Shell dur={dur}>
    <BlurWords
      text="Entra gratis. Resta per sempre."
      stagger={2}
      size={120}
      wordStyle={(i) => (i === 1 ? { ...gradientText(GRAD.cyan), filter: undefined } : undefined)}
    />
  </Shell>
);

// Carosello verticale dei moduli (come "Freeform / Keynote / Logic Pro").
const FEATURES = [
  { name: "Livelli", icon: "Classifica", g: GRAD.purple },
  { name: "Giochi", icon: "Moneta", g: GRAD.green },
  { name: "Streak", icon: "Fiamma", g: GRAD.warm },
  { name: "Shop", icon: "Gemma", g: GRAD.violet },
  { name: "Partnership", icon: "Partner", g: GRAD.cyan },
  { name: "Ticket", icon: "Ticket", g: GRAD.pink },
  { name: "Eventi", icon: "Regalo", g: GRAD.gold },
];
export const Features: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const step = 150;
  const pos = interpolate(frame, [0, dur - 6], [0, FEATURES.length - 1], { ...CLAMP, easing: (t) => t });
  return (
    <Shell dur={dur}>
      <div style={{ position: "relative", width: 1200, height: 700 }}>
        {FEATURES.map((f, i) => {
          const d = i - pos;
          const a = Math.max(0, 1 - Math.abs(d) * 0.45);
          return (
            <div
              key={f.name}
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 350 - 70 + d * step,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 30,
                opacity: a,
                scale: String(1 - Math.min(1, Math.abs(d)) * 0.3),
                filter: `blur(${Math.abs(d) * 3}px)`,
              }}
            >
              <Img src={staticFile(`emoji/${f.icon}.png`)} style={{ width: 110, height: 110 }} />
              <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 130, letterSpacing: "-0.035em", ...gradientText(f.g) }}>{f.name}</span>
            </div>
          );
        })}
      </div>
    </Shell>
  );
};

export const Finale: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 18, stiffness: 220 } });
  const sub = interpolate(frame, [9, 19], [0, 1], { ...CLAMP, easing: EASE });
  const end = interpolate(frame, [dur - 10, dur], [1, 0], CLAMP);
  return (
    <Shell dur={dur} out={0}>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 46%, rgba(88,101,242,0.28) 0%, transparent 42%)", opacity: s * end }} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 34, opacity: end }}>
        <div style={{ display: "flex", alignItems: "center", gap: 40, opacity: s, filter: `blur(${(1 - s) * 20}px)`, scale: String(interpolate(s, [0, 1], [0.92, 1])) }}>
          <Logo size={170} style={{ filter: "drop-shadow(0 0 30px rgba(140,150,255,0.7))" }} />
          <span style={{ fontFamily: "Montserrat, sans-serif", fontWeight: 800, fontSize: 150, color: "white", letterSpacing: "-0.02em" }}>Endless</span>
        </div>
        <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 46, color: "rgba(255,255,255,0.6)", opacity: sub, translate: `0 ${(1 - sub) * 20}px` }}>
          discord community · ti aspettiamo.
        </div>
      </div>
    </Shell>
  );
};
