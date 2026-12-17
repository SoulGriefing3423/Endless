import React from "react";
import { AbsoluteFill, random } from "remotion";
import { T } from "../core/timeline";
import { Camera, Layer, useCamera } from "../core/Camera";
import { CAMERA, IN, LINEAR, OUT, WHIP, clamp01, drift, lerp, prog, springAt, track, tween } from "../core/motion";
import { DISPLAY } from "../fonts";
import { ACCENT, glass, gradText, grad } from "../theme";
import { CHAT_H, CHAT_W, ChatWindow, LevelToast, StarChip } from "../ui/ChatWindow";
import { CardBack, ImageCard, LevelCard, StarsCard, VoiceCard } from "../ui/Cards";
import { Emoji } from "../ui/bits";
import { Logo } from "../ui/Logo";
import { DOT } from "./typeLayout";

// 3–5. Un unico mondo 3D, una sola camera:
// il punto dello slogan diventa la finestra della chat → la camera orbita,
// la notifica viene in primo piano (cambio di fuoco) → dolly indietro: la finestra
// è una delle tante card dello spazio → colpi di frusta tra le card, con le parole
// che escono da dietro i bordi → le card si dispongono ad anello, l'anello gira
// e si chiude in un punto di luce al centro.

type Kind = "window" | "img" | "level" | "voice" | "stars" | "tile";
type Obj = { id: string; kind: Kind; w: number; h: number; src?: string; emoji?: string; at: { x: number; y: number; z: number; ry: number }; ring: number };

const OBJS: Obj[] = [
  { id: "win", kind: "window", w: CHAT_W, h: CHAT_H, at: { x: 0, y: 0, z: 0, ry: 0 }, ring: 0.4 },
  { id: "slot", kind: "img", src: "slot.webp", w: 480, h: 624, at: { x: -2700, y: -250, z: -600, ry: 12 }, ring: 0.8 },
  { id: "level", kind: "level", w: 460, h: 290, at: { x: -200, y: -2150, z: -2000, ry: 8 }, ring: 1.05 },
  { id: "chest", kind: "img", src: "chest.webp", w: 480, h: 624, at: { x: 3000, y: 300, z: -1400, ry: -12 }, ring: 0.8 },
  { id: "voice", kind: "voice", w: 460, h: 290, at: { x: -1700, y: 1450, z: -1100, ry: 10 }, ring: 1.05 },
  { id: "streak", kind: "img", src: "streak.webp", w: 480, h: 624, at: { x: 3800, y: -1600, z: -2500, ry: -14 }, ring: 0.8 },
  { id: "stars", kind: "stars", w: 460, h: 290, at: { x: 2500, y: 1450, z: -700, ry: -10 }, ring: 1.05 },
  { id: "titanium", kind: "img", src: "titanium.png", w: 480, h: 624, at: { x: -3600, y: 1050, z: -2200, ry: 16 }, ring: 0.8 },
];

// Piccole tessere con le emoji del server: riempiono lo spazio e formano l'anello interno.
const TILES: Obj[] = (
  [
    ["Fiamma", -1250, -1350, -500],
    ["Trofeo", 1700, -1350, -1000],
    ["Microfono", -2300, 450, -200],
    ["Regalo", 2200, -300, -100],
    ["Gemma", -600, 1600, -1700],
    ["Ticket", 1200, 1500, -1300],
    ["Corona", -2600, -1100, -1600],
    ["Musica", 1300, 2000, -2600],
  ] as const
).map(([emoji, x, y, z], i) => ({ id: `tile-${emoji}`, kind: "tile", emoji, w: 220, h: 220, at: { x, y, z, ry: i % 2 ? -10 : 10 }, ring: 1.15 }));

const RING_Z = -1800;
const RING_R = 1250;
const INNER_R = 640;

// Le tre fermate della camera, con la parola che esce da dietro la card.
const WORDS = [
  { obj: "slot", text: "Gioca.", size: 170, side: 1, colors: ACCENT.play },
  { obj: "chest", text: "Vinci.", size: 170, side: -1, colors: ACCENT.win },
  { obj: "level", text: "Sali di livello.", size: 132, side: 1, colors: ACCENT.level },
];
const WORD_W = [461, 403, 701]; // larghezze misurate (per inquadrare)

const obj = (id: string) => OBJS.find((o) => o.id === id)!;

const stopTarget = (i: number) => {
  const w = WORDS[i];
  const o = obj(w.obj);
  const near = o.at.x + (w.side * o.w) / 2;
  const far = near + w.side * (70 + WORD_W[i]);
  return { x: (o.at.x - (w.side * o.w) / 2 + far) / 2, y: o.at.y, z: o.at.z };
};

const S = [stopTarget(0), stopTarget(1), stopTarget(2)];
const [A, B, C] = T.stops;

const cameraAt = (f: number) =>
  track(f, [
    { f: T.world.from, v: { x: 0, y: 0, z: 0, dolly: 0, rx: 0, ry: 0, ap: 0.55 } },
    { f: T.orbit[0], v: {} },
    { f: T.orbit[0] + 82, v: { ry: -13, rx: 6, dolly: 40 }, e: CAMERA },
    { f: T.pull[0] - 6, v: { ry: 9, rx: 3, dolly: 80 }, e: CAMERA },
    { f: T.pull[0], v: { dolly: 96 }, e: OUT }, // anticipazione: un filo avanti prima di arretrare
    { f: T.pull[1], v: { ry: 0, rx: 0, dolly: -2600, y: -40, ap: 0.2 }, e: CAMERA },
    { f: A.whip[1], v: { ...S[0], dolly: 300, ry: 7, ap: 0.42 }, e: WHIP },
    { f: A.hold, v: { x: S[0].x + 40, ry: 3, dolly: 330 }, e: LINEAR },
    { f: B.whip[1], v: { ...S[1], dolly: 300, ry: -7 }, e: WHIP },
    { f: B.hold, v: { x: S[1].x - 40, ry: -3, dolly: 330 }, e: LINEAR },
    { f: C.whip[1], v: { ...S[2], dolly: 70, ry: 5, rx: 0 }, e: WHIP },
    { f: C.hold, v: { x: S[2].x + 40, ry: 2, dolly: 110 }, e: LINEAR },
    { f: T.ring[1], v: { x: 0, y: 0, z: RING_Z, dolly: -1650, ry: 0, rx: -17, ap: 0 }, e: CAMERA },
    { f: T.collapse[1], v: { dolly: 700, rx: 0 }, e: IN },
  ]);

// Cambio di fuoco: dalla finestra alla notifica in primo piano, e ritorno.
const rackAt = (f: number) => {
  const go = prog(f, T.rack[0], T.rack[0] + 22, CAMERA);
  const back = prog(f, T.rack[1], T.rack[1] + 28, CAMERA);
  return 210 * (go - back);
};

// Particelle lontane per la profondità.
const FAR = Array.from({ length: 70 }, (_, i) => ({
  x: (random(`fx${i}`) - 0.5) * 9000,
  y: (random(`fy${i}`) - 0.5) * 5200,
  z: -2600 - random(`fz${i}`) * 3800,
  r: 10 + random(`fr${i}`) ** 2 * 60,
  a: 0.06 + random(`fa${i}`) * 0.18,
  c: ["255,255,255", "170,160,255", "140,200,255"][Math.floor(random(`fc${i}`) * 3)],
}));

const Content: React.FC<{ o: Obj; f: number }> = ({ o, f }) => {
  if (o.kind === "img") return <ImageCard src={o.src!} />;
  if (o.kind === "level") return <LevelCard fill={tween(f, C.word, C.word + 60, 0.35, 0.86, OUT)} />;
  if (o.kind === "voice") return <VoiceCard frame={f} />;
  if (o.kind === "tile")
    return (
      <div style={{ position: "absolute", inset: 0, ...glass(54, 0.08), display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Emoji name={o.emoji!} size={128} />
      </div>
    );
  if (o.kind === "stars") return <StarsCard value={tween(f, B.word, B.word + 50, 12090, 12840, OUT)} />;
  return null;
};

/** Il pannello che nasce dal punto: cerchio → vetro → finestra della chat. */
const Window: React.FC<{ f: number }> = ({ f }) => {
  const travel = springAt(f, T.dot[0], { response: 0.42, damping: 0.86 });
  const grow = springAt(f, T.dot[0] + 2, { response: 0.4, damping: 0.8 });
  const pw = springAt(f, T.morph[0], { response: 0.58, damping: 0.88 });
  const ph = springAt(f, T.morph[0] + 9, { response: 0.56, damping: 0.86 });
  const d = lerp(DOT.r * 2, 120, grow);
  const w = lerp(d, CHAT_W, pw);
  const h = lerp(d, CHAT_H, ph);
  const r = Math.min(Math.min(w, h) / 2, lerp(60, 34, clamp01(ph)));
  const cx = lerp(DOT.x, 0, travel);
  const cy = lerp(DOT.y, 0, travel);
  const accent = 1 - prog(f, T.morph[0] + 6, T.morph[0] + 40, OUT);
  return (
    <div
      style={{
        position: "absolute",
        left: CHAT_W / 2 + cx - w / 2,
        top: CHAT_H / 2 + cy - h / 2,
        width: w,
        height: h,
        borderRadius: r,
        overflow: "hidden",
        ...glass(r, 0.05),
      }}
    >
      <div style={{ position: "absolute", left: (w - CHAT_W) / 2, top: (h - CHAT_H) / 2, width: CHAT_W, height: CHAT_H }}>
        {f >= T.ui ? <ChatWindow frame={f} start={T.ui} /> : null}
      </div>
      {accent > 0 ? <div style={{ position: "absolute", inset: 0, background: grad(ACCENT.endless, 135), opacity: accent }} /> : null}
    </div>
  );
};

/** Una card del mondo: ha un fronte e un retro (si vede quando l'anello la gira). */
const Thing: React.FC<{ o: Obj; f: number; pose: { x: number; y: number; z: number; ry: number; s: number }; shade: number }> = ({ o, f, pose, shade }) => {
  const cam = useCamera();
  const blur = (Math.abs(pose.z - cam.focus) / 100) * cam.aperture;
  return (
    <div
      style={{
        position: "absolute",
        left: -o.w / 2,
        top: -o.h / 2,
        width: o.w,
        height: o.h,
        transformStyle: "preserve-3d",
        transform: `translate3d(${pose.x}px, ${pose.y}px, ${pose.z}px) rotateY(${pose.ry}deg) scale(${pose.s})`,
      }}
    >
      <div style={{ position: "absolute", inset: 0, backfaceVisibility: "hidden", filter: blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : undefined }}>
        {o.kind === "window" ? <Window f={f} /> : <Content o={o} f={f} />}
        {shade > 0.01 ? <div style={{ position: "absolute", inset: 0, borderRadius: 30, background: "#000", opacity: shade }} /> : null}
      </div>
      <div style={{ position: "absolute", inset: 0, backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
        <CardBack>
          <Logo id={`back-${o.id}`} height={Math.min(o.h, o.w) * 0.32} color="rgba(255,255,255,0.5)" />
        </CardBack>
      </div>
    </div>
  );
};

const Word: React.FC<{ i: number; f: number }> = ({ i, f }) => {
  const w = WORDS[i];
  const o = obj(w.obj);
  const stop = T.stops[i];
  const next = i < 2 ? T.stops[i + 1].whip[0] : T.ring[0];
  const out = springAt(f, stop.word, { response: 0.62, damping: 0.86 });
  const back = prog(f, next - 10, next + 4, IN);
  const e = out * (1 - back);
  if (f < stop.word || back > 0.999) return null;
  const edge = o.at.x + (w.side * o.w) / 2; // bordo della card da cui esce
  const from = edge - w.side * (WORD_W[i] + 40); // tutta nascosta dietro la card
  const to = edge + w.side * 70;
  const anchor = lerp(from, to, e);
  const ls = lerp(0.1, -0.035, e);
  // Il riquadro ha dimensioni vere: un filtro (sfocatura di profondità) su un box vuoto taglierebbe il testo.
  const bw = WORD_W[i] * 1.25 + 120;
  const bh = w.size * 1.6;
  const cx = anchor + (w.side * WORD_W[i]) / 2;
  return (
    <Layer x={cx} y={o.at.y} z={o.at.z - 60} w={bw} h={bh}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: DISPLAY,
          fontWeight: 700,
          fontSize: w.size,
          lineHeight: 1.2,
          letterSpacing: `${ls}em`,
          whiteSpace: "pre",
        }}
      >
        <span style={{ ...gradText(w.colors, 100), paddingBottom: "0.06em" }}>{w.text}</span>
      </div>
    </Layer>
  );
};

// Durante i colpi di frusta la camera arretra ad arco: a metà corsa nell'inquadratura
// passano la finestra e le tessere (scie di motion blur), mai uno schermo vuoto.
const arcAt = (f: number) => {
  const bump = (from: number, to: number, depth: number) => depth * Math.sin(Math.PI * prog(f, from, to, LINEAR)) ** 2;
  return bump(B.whip[0], B.whip[1], 1500) + bump(C.whip[0], C.whip[1], 1000);
};

export const World: React.FC<{ frame: number }> = ({ frame: f }) => {
  const cam = cameraAt(f);
  cam.dolly -= arcAt(f);
  const rack = rackAt(f);

  // Anello
  const spin = 300 * prog(f, T.spin[0], T.spin[1], (t) => t * t * (1.6 - 0.6 * t));
  const collapse = prog(f, T.collapse[0], T.collapse[1], IN);

  // Notifica e badge: nascono dalla finestra, vengono avanti, poi rientrano.
  const retract = prog(f, T.retract[0], T.retract[1], IN);
  const toastIn = springAt(f, T.toast, { response: 0.5, damping: 0.82 });
  const chipIn = springAt(f, T.chip, { response: 0.48, damping: 0.8 });
  const glow = prog(f, T.morph[0], T.morph[1], OUT) * (1 - prog(f, T.pull[0], T.pull[1], CAMERA) * 0.7);
  const light = prog(f, T.collapse[0] + 10, T.collapse[1], IN);

  return (
    <AbsoluteFill>
      <Camera pose={{ x: cam.x, y: cam.y, z: cam.z, dolly: cam.dolly, rx: cam.rx, ry: cam.ry, aperture: cam.ap, focus: cam.z + rack }}>
        {/* particelle lontane */}
        {FAR.map((p, i) => (
          <Layer key={i} x={p.x + drift(f, i, 40)} y={p.y + drift(f, i + 9, 30)} z={p.z} w={p.r * 2} h={p.r * 2} dof={false}>
            <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: `radial-gradient(circle, rgba(${p.c},${p.a}) 0%, rgba(${p.c},${p.a * 0.4}) 40%, rgba(${p.c},0) 70%)` }} />
          </Layer>
        ))}

        {/* alone colorato dietro la finestra */}
        <Layer z={-420} w={2400} h={1500} dof={false} opacity={glow}>
          <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 50%, rgba(110,90,255,0.22) 0%, rgba(70,120,255,0.08) 38%, rgba(0,0,0,0) 68%)" }} />
        </Layer>

        {[...OBJS, ...TILES].map((o, k) => {
          const inner = o.kind === "tile";
          const i = inner ? k - OBJS.length : k;
          const pIn = springAt(f, T.ring[0] + (inner ? 6 + i * 3 : i * 3), { response: 0.8, damping: 0.9 });
          let base = i * 45 + (inner ? 22.5 : 0);
          if (base > 180) base -= 360;
          // L'anello interno gira al contrario: due moti che si incrociano.
          const phi = base + (inner ? -spin * 0.8 : spin);
          const rad = (phi * Math.PI) / 180;
          const r = (inner ? INNER_R : RING_R) * (1 - collapse);
          const ringPose = { x: r * Math.sin(rad), y: 0, z: RING_Z + r * Math.cos(rad), ry: phi, s: o.ring * (1 - 0.96 * collapse) };
          const p = f < T.ring[0] ? 0 : pIn;
          const pose = {
            x: lerp(o.at.x, ringPose.x, p),
            y: lerp(o.at.y, ringPose.y, p),
            z: lerp(o.at.z, ringPose.z, p),
            ry: lerp(o.at.ry, ringPose.ry, p),
            s: lerp(1, ringPose.s, p),
          };
          // Le card di lato prendono meno luce.
          const facing = Math.cos(((pose.ry + cam.ry) * Math.PI) / 180);
          const shade = clamp01(p) * (1 - Math.abs(facing)) * 0.55;
          // Prima del passaggio la finestra non c'è ancora; le altre card esistono già (fuori campo).
          if (o.kind === "window" && f < T.dot[0]) return null;
          // Le altre card entrano in scena solo col dolly indietro (fino ad allora sono fuori campo).
          if (o.kind !== "window" && f < T.pull[0] - 4) return null;
          return <Thing key={o.id} o={o} f={f} pose={pose} shade={shade} />;
        })}

        {/* Notifica "Livello 12" e badge "+250" in primo piano */}
        {f >= T.toast && retract < 1 ? (
          <Layer x={400} y={268} z={lerp(40, 210, toastIn) * (1 - retract)} w={540} h={132} scale={lerp(0.92, 1, toastIn) * (1 - retract * 0.35)} opacity={clamp01(toastIn * 1.5) * (1 - retract)} style={{ ...glass(30, 0.09), backdropFilter: "blur(26px) saturate(1.5)" }}>
            <LevelToast frame={f} start={T.toast} />
          </Layer>
        ) : null}
        {f >= T.chip && retract < 1 ? (
          <Layer x={-470} y={-260} z={lerp(60, 300, chipIn) * (1 - retract)} w={210} h={84} scale={lerp(0.85, 1, chipIn) * (1 - retract * 0.35)} opacity={clamp01(chipIn * 1.5) * (1 - retract)} style={{ ...glass(42, 0.1), backdropFilter: "blur(22px) saturate(1.5)" }}>
            <StarChip frame={f} start={T.chip} />
          </Layer>
        ) : null}

        {WORDS.map((_, i) => (
          <Word key={i} i={i} f={f} />
        ))}

        {/* Il punto di luce in cui si chiude l'anello */}
        {light > 0 ? (
          <Layer z={RING_Z} w={320} h={320} dof={false} opacity={light} scale={0.4 + light * 0.6}>
            <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(255,255,255,0.85) 5%, rgba(200,190,255,0.35) 16%, rgba(140,120,255,0.08) 36%, rgba(0,0,0,0) 62%)" }} />
          </Layer>
        ) : null}
      </Camera>
    </AbsoluteFill>
  );
};
