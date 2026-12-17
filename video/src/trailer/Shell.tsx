import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { CLAMP, EASE_IN } from "./theme";

// Fondo nero e uscita morbida (sfoca e scompare negli ultimi fotogrammi).
export const Shell: React.FC<{ dur: number; out?: number; bg?: string; children: React.ReactNode; style?: React.CSSProperties }> = ({
  dur, out = 8, bg = "#000", children, style,
}) => {
  const frame = useCurrentFrame();
  const p = out ? interpolate(frame, [dur - out, dur], [0, 1], { ...CLAMP, easing: EASE_IN }) : 0;
  return (
    <AbsoluteFill style={{ background: bg, justifyContent: "center", alignItems: "center", ...style }}>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: 1 - p, filter: `blur(${p * 16}px)` }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};
