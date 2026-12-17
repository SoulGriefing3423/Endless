import React from "react";
import { AbsoluteFill } from "remotion";
import { T } from "../core/timeline";
import { Camera, Layer } from "../core/Camera";
import { CAMERA, OUT, clamp01, lerp, prog, springAt, tween } from "../core/motion";
import { Logo, LOGO_GAP } from "../ui/Logo";
import { LOGO_H, LOGO_W } from "../ui/logoPath";
import { Bokeh2D, makeBokeh } from "../ui/Bokeh";

// 1. Intro minimale: un punto di luce, il marchio si disegna, si riempie,
// un riflesso lo attraversa; poi la camera ci passa dentro, nel varco scuro.
const H = 380;
const W = (H * LOGO_W) / LOGO_H;
const GAP = { x: (LOGO_GAP.x / LOGO_W) * W - W / 2, y: (LOGO_GAP.y / LOGO_H) * H - H / 2 };
const POINTS = makeBokeh("intro", 46);

export const S1Intro: React.FC<{ frame: number }> = ({ frame: f }) => {
  // Arrivo lento: la camera avanza e raddrizza la prospettiva.
  const dolly = tween(f, 0, T.anticipation[0], -320, 0, OUT);
  const ry = tween(f, 0, T.anticipation[0], 16, 0, OUT);
  const rx = tween(f, 0, T.anticipation[0], -7, 0, OUT);

  // Anticipazione e zoom esponenziale attraverso il varco.
  const back = tween(f, T.anticipation[0], T.anticipation[1], 1, 0.965, OUT);
  // Accelerazione quadratica su scala esponenziale: si "vola" dentro sempre più veloci.
  const z = prog(f, T.zoom[0], T.zoom[1], (t) => t * t);
  const zoom = back * Math.pow(90 / 0.965, z);
  // Il varco scivola al centro dello schermo mentre ci si entra.
  const centerGap = prog(f, T.zoom[0] - 4, T.zoom[0] + 20, CAMERA);
  const ox = -GAP.x * centerGap;
  const oy = -GAP.y * centerGap;

  const spark = springAt(f, T.spark, { response: 0.5, damping: 1 });
  const sparkFade = 1 - prog(f, T.draw[0] + 6, T.draw[0] + 40, OUT);
  const draw = prog(f, T.draw[0], T.draw[1], (t) => OUT(t) * 0.25 + CAMERA(t) * 0.75);
  const fill = prog(f, T.fill[0], T.fill[1], OUT);
  const sweep = lerp(-0.35, 1.45, prog(f, T.sweep[0], T.sweep[1], CAMERA));

  return (
    <AbsoluteFill>
      <Bokeh2D points={POINTS} frame={f} zoom={(1 + dolly / 1500) * Math.pow(zoom, 0.35)} opacity={tween(f, 0, 40, 0, 1, OUT)} />
      <Camera pose={{ dolly, ry, rx }}>
        <Layer w={W} h={H} dof={false}>
          <div
            style={{
              width: W,
              height: H,
              transformOrigin: `${W / 2 + GAP.x}px ${H / 2 + GAP.y}px`,
              transform: `translate(${ox}px, ${oy}px) scale(${zoom})`,
              filter: fill < 1 ? `blur(${((1 - fill) * fill * 4 * 3).toFixed(2)}px)` : undefined,
            }}
          >
            <Logo id="intro" height={H} draw={draw} fill={fill} sweep={sweep} stroke={2} />
          </div>
        </Layer>
        {/* Punto di luce iniziale */}
        <Layer w={200} h={200} z={30} dof={false} opacity={clamp01(spark) * sparkFade}>
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "50%",
              transform: `scale(${0.15 + spark * 0.85})`,
              background: "radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(255,255,255,0.9) 4%, rgba(200,190,255,0.35) 12%, rgba(140,120,255,0.08) 30%, rgba(0,0,0,0) 60%)",
            }}
          />
        </Layer>
      </Camera>
    </AbsoluteFill>
  );
};
