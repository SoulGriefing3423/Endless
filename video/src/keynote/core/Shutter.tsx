import React from "react";
import { AbsoluteFill, Freeze, useCurrentFrame } from "remotion";

// Motion blur da otturatore cinematografico.
// Ogni frame è la media di N istanti dentro l'apertura dell'otturatore
// (180° = mezzo frame), centrati sul frame: ciò che si muove veloce lascia
// una scia lunga quanto la sua velocità, ciò che è fermo resta nitido.
// Il numero di campioni dipende dal frame (più campioni nei passaggi veloci):
// i fotogrammi lenti restano identici, quelli veloci non mostrano gradini.
export const Shutter: React.FC<{
  children: React.ReactNode;
  angle?: number;
  samples: (frame: number) => number;
}> = ({ children, angle = 180, samples }) => {
  const frame = useCurrentFrame();
  const n = Math.max(1, Math.round(samples(frame)));
  if (n === 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  const open = angle / 360;
  return (
    <AbsoluteFill style={{ isolation: "isolate", background: "#000" }}>
      {Array.from({ length: n }, (_, i) => {
        const t = frame + open * ((i + 0.5) / n - 0.5);
        return (
          <AbsoluteFill key={i} style={{ mixBlendMode: "plus-lighter", filter: `opacity(${1 / n})` }}>
            <Freeze frame={Math.max(0, t)}>{children}</Freeze>
          </AbsoluteFill>
        );
      })}
    </AbsoluteFill>
  );
};
