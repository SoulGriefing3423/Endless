import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import "./fonts";
import { Dock, Intro, Lockup, Tagline } from "./scenes1";
import { Chatta, Collage, Features, Finale, Gioca, Gradi, Gratis, Livello, Notifications, Parla, Slot, Vinci } from "./scenes2";
import { whip } from "./Whip";

// Trailer di Endless, nello stile dei video Apple: nero, testo che entra
// parola per parola, una parola per ogni cosa che si fa nel server.
export const TRAILER_FRAMES = 1029;
const W = 10; // fotogrammi di ogni passaggio "a frusta"

export const Trailer: React.FC = () => {
  const { fps } = useVideoConfig();
  const s = (sec: number) => Math.round(sec * fps);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <TransitionSeries>
        <TransitionSeries.Sequence name="Apertura" durationInFrames={s(2.8)}>
          <Intro dur={s(2.8)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Logo" durationInFrames={s(2.5)}>
          <Lockup dur={s(2.5)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Endless community" durationInFrames={s(1.8)}>
          <Tagline dur={s(1.8)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Dock" durationInFrames={s(2.4)}>
          <Dock dur={s(2.4)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Chatta" durationInFrames={s(1.4)}>
          <Chatta dur={s(1.4)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={whip()} timing={linearTiming({ durationInFrames: W })} />
        <TransitionSeries.Sequence name="Notifiche" durationInFrames={s(2.6)}>
          <Notifications dur={s(2.6)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={whip()} timing={linearTiming({ durationInFrames: W })} />
        <TransitionSeries.Sequence name="Sali di livello" durationInFrames={s(1.7)}>
          <Livello dur={s(1.7)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Gioca" durationInFrames={s(1.3)}>
          <Gioca dur={s(1.3)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Slot" durationInFrames={s(2.4)}>
          <Slot dur={s(2.4)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Vinci" durationInFrames={s(1.3)}>
          <Vinci dur={s(1.3)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={whip()} timing={linearTiming({ durationInFrames: W })} />
        <TransitionSeries.Sequence name="Schede del bot" durationInFrames={s(2.4)}>
          <Collage dur={s(2.4)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Parla" durationInFrames={s(2.2)}>
          <Parla dur={s(2.2)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Gradi" durationInFrames={s(2.6)}>
          <Gradi dur={s(2.6)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Gratis" durationInFrames={s(1.9)}>
          <Gratis dur={s(1.9)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Moduli" durationInFrames={s(2.8)}>
          <Features dur={s(2.8)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Finale" durationInFrames={s(3.2)}>
          <Finale dur={s(3.2)} />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
};
