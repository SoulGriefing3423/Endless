import React from "react";
import { AbsoluteFill } from "remotion";
import { T } from "../core/timeline";
import { CAMERA, OUT, clamp01, lerp, prog, springAt } from "../core/motion";
import { BRAND, DISPLAY } from "../fonts";
import { MUTED, WHITE } from "../theme";
import { Logo } from "../ui/Logo";
import { LOGO_H, LOGO_W } from "../ui/logoPath";
import { Bokeh2D, makeBokeh } from "../ui/Bokeh";

// 6. Chiusura: il marchio nasce dal punto di luce, si sposta e il logotipo
// esce da dietro di lui; sotto, una riga sola. Un riflesso, poi fermo.
const MARK_H = 210;
const MARK_W = (MARK_H * LOGO_W) / LOGO_H;
const SIZE = 168;
const TEXT_W = (1154.2 * SIZE) / 280;
const GAP = 52;
const TOTAL = MARK_W + GAP + TEXT_W;
const MARK_X = -TOTAL / 2 + MARK_W / 2; // centro del marchio a fine animazione
const TEXT_X = -TOTAL / 2 + MARK_W + GAP; // bordo sinistro del logotipo
const POINTS = makeBokeh("close", 34);
const SUB = ["Il", "server", "che", "non", "finisce", "mai."];

export const S6Close: React.FC<{ frame: number }> = ({ frame: f }) => {
  const born = springAt(f, T.mark, { response: 0.55, damping: 0.8 });
  const q = clamp01(born);
  const light = 1 - prog(f, T.close.from, T.mark + 26, OUT);
  const move = springAt(f, T.lockup[0], { response: 0.62, damping: 0.88 });
  const markX = lerp(0, MARK_X, move);
  const reveal = springAt(f, T.lockup[0] + 4, { response: 0.66, damping: 0.9 });
  // Parte tutto nascosto dietro il bordo del marchio, poi scorre fuori.
  const textX = lerp(MARK_W / 2 + 10 - TEXT_W - 7 * 0.09 * SIZE - 30, TEXT_X, reveal);
  const maskLeft = markX + MARK_W / 2 + 10;
  const sweep = prog(f, T.sweep2[0], T.sweep2[1], CAMERA);
  const dolly = 1 + 0.045 * prog(f, T.close.from, T.close.to, (t) => 1 - (1 - t) ** 2);

  return (
    <AbsoluteFill>
      <Bokeh2D points={POINTS} frame={f} zoom={dolly} opacity={prog(f, T.mark, T.mark + 60, OUT) * 0.8} />
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0, transform: `scale(${dolly})` }}>
        {/* punto di luce ereditato dall'anello */}
        {light > 0 ? (
          <div
            style={{
              position: "absolute",
              left: -280,
              top: -280,
              width: 560,
              height: 560,
              borderRadius: "50%",
              opacity: light,
              transform: `scale(${0.3 + light * 0.7})`,
              background: "radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(255,255,255,0.85) 5%, rgba(200,190,255,0.35) 16%, rgba(140,120,255,0.08) 36%, rgba(0,0,0,0) 62%)",
            }}
          />
        ) : null}

        {/* marchio */}
        <div
          style={{
            position: "absolute",
            left: markX - MARK_W / 2,
            top: -MARK_H / 2 - 40,
            transform: `scale(${0.12 + born * 0.88})`,
            filter: q < 0.98 ? `blur(${((1 - q) * 16).toFixed(2)}px)` : undefined,
            opacity: Math.min(1, q * 2),
          }}
        >
          <Logo id="close" height={MARK_H} sweep={lerp(-0.4, 1.5, sweep)} />
        </div>

        {/* logotipo che esce da dietro il marchio */}
        <div style={{ position: "absolute", left: maskLeft, top: -MARK_H / 2 - 40 - 20, width: 1200, height: MARK_H + 40, overflow: "hidden" }}>
          <div
            style={{
              position: "absolute",
              left: textX - maskLeft,
              top: 20 + MARK_H / 2 - SIZE * 0.6,
              fontFamily: BRAND,
              fontWeight: 800,
              fontSize: SIZE,
              lineHeight: 1.2,
              letterSpacing: `${lerp(0.08, -0.004, reveal)}em`,
              whiteSpace: "pre",
              backgroundImage: `linear-gradient(100deg, ${WHITE} 0%, ${WHITE} ${lerp(-30, 100, sweep)}%, #cfc6ff ${lerp(-15, 115, sweep)}%, ${WHITE} ${lerp(0, 130, sweep)}%, ${WHITE} 100%)`,
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            Endless
          </div>
        </div>

        {/* riga sotto */}
        <div style={{ position: "absolute", left: 0, top: MARK_H / 2 + 20, transform: "translateX(-50%)", display: "flex", gap: 13, fontFamily: DISPLAY, fontWeight: 500, fontSize: 42, letterSpacing: "-0.01em", color: MUTED, whiteSpace: "pre" }}>
          {SUB.map((w, i) => {
            const p = springAt(f, T.sub + i * 3, { response: 0.5, damping: 0.86 });
            const k = clamp01(p);
            return (
              <div key={i} style={{ overflow: "hidden", padding: "4px 0 8px" }}>
                <div style={{ transform: `translate3d(0, ${(1 - p) * 56}px, 0)`, filter: k < 0.97 ? `blur(${((1 - k) * 6).toFixed(2)}px)` : undefined, color: i === SUB.length - 1 ? WHITE : MUTED }}>
                  {w}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

