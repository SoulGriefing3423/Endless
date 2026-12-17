import React, { createContext, useContext } from "react";

// Camera 3D in CSS: il "mondo" si muove al contrario della camera.
// Le coordinate del mondo hanno l'origine al centro dello schermo,
// x verso destra, y verso il basso, z verso chi guarda (come in CSS).
// Un oggetto a z = 0 con dolly 0 si vede alla sua dimensione reale.

export type Pose = {
  x?: number; // punto guardato dalla camera (x)
  y?: number; // punto guardato dalla camera (y)
  z?: number; // punto guardato dalla camera (z): è anche il perno delle rotazioni
  dolly?: number; // avanti (+) / indietro (−) rispetto al punto guardato
  rx?: number; // inclinazione (gradi)
  ry?: number; // rotazione orizzontale (gradi)
  rz?: number; // rollio (gradi)
  focus?: number; // profondità a fuoco (z del mondo; di base il punto guardato)
  aperture?: number; // quanto sfoca ciò che è fuori fuoco (px di blur per 100 di distanza)
};

export const PERSPECTIVE = 1500;

const Ctx = createContext<Required<Pose>>({ x: 0, y: 0, z: 0, dolly: 0, rx: 0, ry: 0, rz: 0, focus: 0, aperture: 0 });
export const useCamera = () => useContext(Ctx);

export const Camera: React.FC<{ pose: Pose; children: React.ReactNode; perspective?: number }> = ({
  pose,
  children,
  perspective = PERSPECTIVE,
}) => {
  const p: Required<Pose> = { x: 0, y: 0, z: 0, dolly: 0, rx: 0, ry: 0, rz: 0, aperture: 0, ...pose, focus: pose.focus ?? pose.z ?? 0 };
  return (
    <Ctx.Provider value={p}>
      <div style={{ position: "absolute", inset: 0, perspective, perspectiveOrigin: "50% 50%", overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: 0,
            height: 0,
            transformStyle: "preserve-3d",
            transform: `translateZ(${p.dolly}px) rotateX(${p.rx}deg) rotateY(${p.ry}deg) rotateZ(${p.rz}deg) translate3d(${-p.x}px, ${-p.y}px, ${-p.z}px)`,
          }}
        >
          {children}
        </div>
      </div>
    </Ctx.Provider>
  );
};

/** Sfocatura di profondità per un oggetto a profondità z (stima dalla distanza dal piano a fuoco). */
export const useDof = (z: number) => {
  const c = useCamera();
  return (Math.abs(z - c.focus) / 100) * c.aperture;
};

/**
 * Un oggetto piatto nel mondo 3D, centrato su (x, y, z).
 * La sfocatura di profondità viene dalla camera, a meno che non si passi blur.
 */
export const Layer: React.FC<{
  x?: number;
  y?: number;
  z?: number;
  w: number;
  h: number;
  rx?: number;
  ry?: number;
  rz?: number;
  scale?: number;
  opacity?: number;
  blur?: number;
  dof?: boolean;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ x = 0, y = 0, z = 0, w, h, rx = 0, ry = 0, rz = 0, scale = 1, opacity = 1, blur, dof = true, style, children }) => {
  const d = useDof(z);
  const b = (blur ?? 0) + (dof ? d : 0);
  return (
    <div
      style={{
        position: "absolute",
        left: -w / 2,
        top: -h / 2,
        width: w,
        height: h,
        transform: `translate3d(${x}px, ${y}px, ${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${scale})`,
        opacity,
        filter: b > 0.15 ? `blur(${b.toFixed(2)}px)` : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
