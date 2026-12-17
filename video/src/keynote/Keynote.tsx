import React from "react";
import { AbsoluteFill, Freeze, useCurrentFrame } from "remotion";
import "./fonts";
import { DURATION, T, subframes } from "./core/timeline";
import { Stage } from "./core/Stage";
import { INK } from "./theme";
import { S1Intro } from "./scenes/S1Intro";
import { S2Type } from "./scenes/S2Type";
import { World } from "./scenes/World";
import { S6Close } from "./scenes/S6Close";

// Il trailer: le scene si passano il testimone secondo la timeline centrale.
const Scenes: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: INK }}>
      {/* lo slogan sta sotto: i bordi del marchio gli passano sopra durante lo zoom */}
      {f >= T.type.from && f < T.type.to ? <S2Type frame={f} /> : null}
      {f < T.intro.to ? <S1Intro frame={f} /> : null}
      {f >= T.world.from && f < T.world.to ? <World frame={f} /> : null}
      {f >= T.close.from ? <S6Close frame={f} /> : null}
      {/* vignettatura leggera: tiene lo sguardo al centro */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 75% 70% at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.5) 100%)", pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

/** Il trailer senza motion blur (anteprima nello Studio). */
export const Keynote: React.FC<{ scale: number }> = ({ scale }) => (
  <Stage scale={scale}>
    <Scenes />
  </Stage>
);

// Per il render finale: ogni frame del video è la media di più istanti
// dentro l'otturatore a 180°. Questa composizione li mette in fila.
export const SUBFRAMES: number[] = Array.from({ length: DURATION }, (_, i) => subframes(i)).flat();

export const KeynoteSubframes: React.FC<{ scale: number }> = ({ scale }) => {
  const s = useCurrentFrame();
  return (
    <Stage scale={scale}>
      <Freeze frame={SUBFRAMES[s] ?? 0}>
        <Scenes />
      </Freeze>
    </Stage>
  );
};
