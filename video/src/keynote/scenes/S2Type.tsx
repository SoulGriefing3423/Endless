import React from "react";
import { AbsoluteFill } from "remotion";
import { T } from "../core/timeline";
import { IN, OUT, clamp01, prog, springAt, tween } from "../core/motion";
import { BRAND, DISPLAY } from "../fonts";
import { ACCENT, WHITE, gradText, grad } from "../theme";
import { DOT, TAG_LS, TAG_SIZE, TAG_WORDS, TAG_Y } from "./typeLayout";

// 2. Tipografia: "Endless" sale lettera per lettera da una linea-maschera,
// il tracking si stringe; poi diventa piccolo in alto e lascia spazio
// allo slogan. Il punto finale resta: è l'elemento che passa alla scena dopo.
const WORD = "Endless";
const SIZE = 280;

export const S2Type: React.FC<{ frame: number }> = ({ frame: f }) => {
  const track = tween(f, T.tracking[0], T.tracking[1], 0.16, -0.012, OUT);
  const k = springAt(f, T.kicker[0], { response: 0.62, damping: 0.9 });
  const scale = 1 - k * 0.64;
  const y = -k * 112; // il centro della parola sale
  const tint = prog(f, T.kicker[0] + 10, T.kicker[1], OUT);

  // Uscita: tutto (tranne il punto) scappa verso l'alto, accelerando.
  const exit = (delay: number) => prog(f, T.tagExit[0] + delay, T.tagExit[1] + delay, IN);
  const exitStyle = (delay: number): React.CSSProperties => {
    const e = exit(delay);
    return { transform: `translate3d(0, ${-e * 820}px, 0) scale(${1 + e * 0.12})` };
  };

  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0 }}>
        {/* Endless */}
        <div style={{ position: "absolute", left: 0, top: 0, ...exitStyle(0) }}>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: y,
              transform: `translate(-50%, -50%) scale(${scale})`,
              fontFamily: BRAND,
              fontWeight: 800,
              fontSize: SIZE,
              lineHeight: 1.2,
              letterSpacing: `${track}em`,
              whiteSpace: "pre",
              // Maschera: le lettere nascono dalla linea di base.
              overflow: "hidden",
              padding: "0 0.1em",
              marginRight: `${-track}em`,
            }}
          >
            {WORD.split("").map((ch, i) => {
              const p = springAt(f, T.letters + i * 3, { response: 0.55, damping: 0.8 });
              return (
                <span key={i} style={{ display: "inline-block", transform: `translate3d(0, ${(1 - p) * 1.05}em, 0)`, position: "relative" }}>
                  <span style={{ color: WHITE }}>{ch}</span>
                  <span style={{ position: "absolute", left: 0, top: 0, ...gradText(ACCENT.endless, 100), opacity: tint }}>{ch}</span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Slogan, parola per parola */}
        {TAG_WORDS.map((w, i) => {
          const at = T.tagline + i * 4;
          const p = springAt(f, at, { response: 0.5, damping: 0.84 });
          const q = clamp01(p);
          return (
            <div key={w.text} style={{ position: "absolute", left: w.x, top: TAG_Y - 14, height: TAG_SIZE * 1.3, overflow: "hidden", ...exitStyle(1 + (TAG_WORDS.length - i) * 0.6) }}>
              <div
                style={{
                  paddingTop: 14,
                  fontFamily: DISPLAY,
                  fontWeight: 600,
                  fontSize: TAG_SIZE,
                  lineHeight: 1,
                  letterSpacing: `${TAG_LS}em`,
                  color: WHITE,
                  whiteSpace: "pre",
                  transform: `translate3d(0, ${(1 - p) * TAG_SIZE * 1.1}px, 0)`,
                  filter: q < 0.97 ? `blur(${((1 - q) * 8).toFixed(2)}px)` : undefined,
                }}
              >
                {w.text}
              </div>
            </div>
          );
        })}

        {/* Il punto: fino al passaggio lo disegna questa scena */}
        {f < T.dot[0] ? (
          <div
            style={{
              position: "absolute",
              left: DOT.x - DOT.r,
              top: DOT.y - DOT.r,
              width: DOT.r * 2,
              height: DOT.r * 2,
              borderRadius: "50%",
              background: grad(ACCENT.endless, 135),
              transform: `scale(${Math.max(0, springAt(f, T.tagline + TAG_WORDS.length * 4 + 2, { response: 0.4, damping: 0.78 }))})`,
            }}
          />
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

