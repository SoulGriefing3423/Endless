import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { CLAMP, EASE, EASE_IN } from "./theme";

// Fondo nero e uscita morbida (sfoca e scompare negli ultimi fotogrammi).
export const Shell: React.FC<{ dur: number; out?: number; bg?: string; children: React.ReactNode; style?: React.CSSProperties; punch?: number }> = ({
  dur, out = 5, bg = "#000", children, style, punch = 0.06,
}) => {
  const frame = useCurrentFrame();
  const p = out ? interpolate(frame, [dur - out, dur], [0, 1], { ...CLAMP, easing: EASE_IN }) : 0;
  const z = interpolate(frame, [0, 10], [1 + punch, 1], { ...CLAMP, easing: EASE });
  return (
    <AbsoluteFill style={{ background: bg, justifyContent: "center", alignItems: "center", ...style }}>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: 1 - p, filter: `blur(${p * 16}px)`, scale: String(z * (1 + p * 0.04)) }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};
