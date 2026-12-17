import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import "./fonts";
import { Dock, Intro, Lockup, Tagline } from "./scenes1";
import { Chatta, Collage, Features, Finale, Gioca, Gradi, Gratis, Livello, Notifications, Parla, Slot, Vinci } from "./scenes2";
import { whip } from "./Whip";

// Trailer di Endless, nello stile dei video Apple: nero, testo che entra
// parola per parola, una parola per ogni cosa che si fa nel server.
export const TRAILER_FRAMES = 630;
const W = 7; // fotogrammi di ogni passaggio "a frusta"

export const Trailer: React.FC = () => {
  const { fps } = useVideoConfig();
  const s = (sec: number) => Math.round(sec * fps);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <TransitionSeries>
        <TransitionSeries.Sequence name="Apertura" durationInFrames={s(1.7)}>
          <Intro dur={s(1.7)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Logo" durationInFrames={s(1.4)}>
          <Lockup dur={s(1.4)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Endless community" durationInFrames={s(1.1)}>
          <Tagline dur={s(1.1)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Dock" durationInFrames={s(1.5)}>
          <Dock dur={s(1.5)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Chatta" durationInFrames={s(0.9)}>
          <Chatta dur={s(0.9)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={whip()} timing={linearTiming({ durationInFrames: W })} />
        <TransitionSeries.Sequence name="Notifiche" durationInFrames={s(1.6)}>
          <Notifications dur={s(1.6)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={whip()} timing={linearTiming({ durationInFrames: W })} />
        <TransitionSeries.Sequence name="Sali di livello" durationInFrames={s(1.0)}>
          <Livello dur={s(1.0)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Gioca" durationInFrames={s(0.8)}>
          <Gioca dur={s(0.8)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Slot" durationInFrames={s(1.5)}>
          <Slot dur={s(1.5)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Vinci" durationInFrames={s(0.8)}>
          <Vinci dur={s(0.8)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={whip()} timing={linearTiming({ durationInFrames: W })} />
        <TransitionSeries.Sequence name="Schede del bot" durationInFrames={s(1.4)}>
          <Collage dur={s(1.4)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Parla" durationInFrames={s(1.3)}>
          <Parla dur={s(1.3)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Gradi" durationInFrames={s(1.6)}>
          <Gradi dur={s(1.6)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Gratis" durationInFrames={s(1.1)}>
          <Gratis dur={s(1.1)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Moduli" durationInFrames={s(1.7)}>
          <Features dur={s(1.7)} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Sequence name="Finale" durationInFrames={s(2.3)}>
          <Finale dur={s(2.3)} />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
};
