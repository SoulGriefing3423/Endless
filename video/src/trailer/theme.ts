import { Easing } from "remotion";

// Curve "alla Apple": partenza rapida e arrivo morbidissimo.
export const EASE = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_IN = Easing.bezier(0.7, 0, 0.84, 0);
export const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const BLURPLE = "#5865f2";
export const GRAD = {
  blurple: "linear-gradient(90deg, #8f9bff 0%, #5865f2 50%, #b18cff 100%)",
  purple: "linear-gradient(90deg, #c084fc 0%, #a855f7 45%, #6366f1 100%)",
  green: "linear-gradient(90deg, #d9ff5c 0%, #4ade80 50%, #22c55e 100%)",
  cyan: "linear-gradient(90deg, #67e8f9 0%, #38bdf8 50%, #818cf8 100%)",
  blue: "linear-gradient(90deg, #60a5fa 0%, #3b82f6 60%, #2563eb 100%)",
  warm: "linear-gradient(90deg, #ffd166 0%, #ff8a3d 50%, #ff4d6d 100%)",
  gold: "linear-gradient(90deg, #fff1a8 0%, #ffcf4a 45%, #f59e0b 100%)",
  violet: "linear-gradient(90deg, #a5b4fc 0%, #818cf8 40%, #c084fc 100%)",
  silver: "linear-gradient(90deg, #ffffff 0%, #c7ccd6 45%, #8e96a8 100%)",
  pink: "linear-gradient(90deg, #ffb3d1 0%, #ff5ca8 50%, #d946ef 100%)",
};
