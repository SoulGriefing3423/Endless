import React from "react";
import { AbsoluteFill } from "remotion";
import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";

// Passaggio "a frusta": la scena scappa di lato tutta mossa e la nuova entra dall'altro.
const WhipComponent: React.FC<TransitionPresentationComponentProps<Record<string, never>>> = ({
  children, presentationDirection, presentationProgress: p,
}) => {
  const blur = Math.sin(Math.PI * p) * 46;
  const x = presentationDirection === "exiting" ? -p * 70 : (1 - p) * 70;
  return (
    <AbsoluteFill
      style={{
        translate: `${x}% 0`,
        scale: `${1 + Math.sin(Math.PI * p) * 0.25} 1`,
        filter: `blur(${blur}px)`,
        opacity: presentationDirection === "exiting" ? 1 - p * 0.6 : 0.4 + p * 0.6,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export const whip = (): TransitionPresentation<Record<string, never>> => ({ component: WhipComponent, props: {} });
