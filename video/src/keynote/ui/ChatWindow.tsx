import React from "react";
import { DISPLAY, UI } from "../fonts";
import { MUTED, WHITE } from "../theme";
import { Avatar, Emoji } from "./bits";
import { Logo } from "./Logo";
import { materialize } from "./reveal";
import { springAt, tween, OUT } from "../core/motion";

// Interfaccia originale di Endless (non copia di nessuna app):
// barra dei server, canali, chat con messaggi che arrivano.
export const CHAT_W = 1180;
export const CHAT_H = 700;

const Speaker: React.FC<{ size: number; color: string }> = ({ size, color }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill={color} />
    <path d="M15.5 9c1 .8 1.5 1.8 1.5 3s-.5 2.2-1.5 3M18 6.5c1.8 1.4 2.8 3.3 2.8 5.5s-1 4.1-2.8 5.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const Hash: React.FC<{ color: string }> = ({ color }) => (
  <span style={{ color, fontWeight: 500, fontSize: 22, width: 20, display: "inline-block", textAlign: "center" }}>#</span>
);

const MESSAGES = [
  { who: "Giulia", text: "chi c'è in vocale stasera?", emoji: "Cuffie" },
  { who: "Marco", text: "io! prima però provo lo slot", emoji: "Moneta" },
  { who: "Endless", bot: true, text: "Sara è salita al livello 12", emoji: "Classifica" },
  { who: "Sara", text: "finalmente!!", emoji: "Scintille" },
];

export const ChatWindow: React.FC<{ frame: number; start: number }> = ({ frame, start }) => {
  const f = frame;
  const s = start;
  const typing = f - (s + 74);
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", fontFamily: UI, color: WHITE, overflow: "hidden", borderRadius: 34 }}>
      {/* Barra dei server */}
      <div style={{ width: 84, background: "rgba(0,0,0,0.28)", display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 22, gap: 14 }}>
        <div style={{ ...materialize(f, s), position: "relative" }}>
          <div style={{ width: 52, height: 52, borderRadius: 17, background: "linear-gradient(150deg, #8b7bff, #4b6bff)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.35)" }}>
            <Logo id="rail" height={30} />
          </div>
          <div style={{ position: "absolute", left: -22, top: 10, width: 6, height: 32, borderRadius: 3, background: WHITE }} />
        </div>
        <div style={{ ...materialize(f, s + 3), width: 30, height: 2, borderRadius: 1, background: "rgba(255,255,255,0.12)" }} />
        {[["#ff9a8b", "#ff6a88"], ["#5ef0ff", "#3d8bff"], ["#a8ff78", "#2fbf71"]].map(([a, b], i) => (
          <div key={i} style={{ ...materialize(f, s + 5 + i * 2), width: 52, height: 52, borderRadius: 26, background: `linear-gradient(150deg, ${a}, ${b})`, opacity: 0.85 }} />
        ))}
      </div>

      {/* Canali */}
      <div style={{ width: 268, background: "rgba(255,255,255,0.025)", padding: "24px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ ...materialize(f, s + 4), fontFamily: DISPLAY, fontWeight: 700, fontSize: 25, letterSpacing: "-0.01em", padding: "0 10px 14px" }}>Endless</div>
        <div style={{ ...materialize(f, s + 6), fontSize: 13, fontWeight: 600, letterSpacing: "0.08em", color: MUTED, padding: "6px 10px" }}>CHAT</div>
        {["generale", "giochi", "livelli", "shop"].map((c, i) => (
          <div
            key={c}
            style={{
              ...materialize(f, s + 7 + i * 2),
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "9px 10px",
              borderRadius: 12,
              fontSize: 20,
              fontWeight: 500,
              color: i === 0 ? WHITE : "#9a9aa3",
              background: i === 0 ? "rgba(255,255,255,0.08)" : undefined,
            }}
          >
            <Hash color={i === 0 ? WHITE : "#6c6c75"} />
            {c}
          </div>
        ))}
        <div style={{ ...materialize(f, s + 15), fontSize: 13, fontWeight: 600, letterSpacing: "0.08em", color: MUTED, padding: "16px 10px 6px" }}>VOCALI</div>
        <div style={{ ...materialize(f, s + 17), display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", fontSize: 20, fontWeight: 500, color: "#d6d6dc" }}>
          <Speaker size={22} color="#9a9aa3" /> Lounge
        </div>
        {["Giulia", "Noemi", "Luca"].map((n, i) => (
          <div key={n} style={{ ...materialize(f, s + 19 + i * 2), display: "flex", alignItems: "center", gap: 10, padding: "4px 10px 4px 42px", fontSize: 17, color: "#a9a9b2" }}>
            <Avatar name={n} size={26} ring={i === 0 && Math.floor((f - s) / 14) % 2 === 0} /> {n}
          </div>
        ))}
        <div style={{ ...materialize(f, s + 25), display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", fontSize: 20, fontWeight: 500, color: "#9a9aa3" }}>
          <Speaker size={22} color="#6c6c75" /> Gaming
        </div>
      </div>

      {/* Chat */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <div style={{ ...materialize(f, s + 8), height: 76, display: "flex", alignItems: "center", gap: 12, padding: "0 30px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <Hash color="#8e8e96" />
          <span style={{ fontSize: 22, fontWeight: 600 }}>generale</span>
          <span style={{ fontSize: 17, color: MUTED, marginLeft: 8 }}>il cuore del server</span>
          <div style={{ marginLeft: "auto", display: "flex" }}>
            {["Giulia", "Marco", "Sara", "Luca"].map((n, i) => (
              <div key={n} style={{ marginLeft: i ? -10 : 0, borderRadius: 20, boxShadow: "0 0 0 3px #15151b" }}>
                <Avatar name={n} size={32} />
              </div>
            ))}
          </div>
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: "0 30px 10px", gap: 22 }}>
          {MESSAGES.map((m, i) => {
            const at = s + 16 + i * 13;
            return (
              <div key={i} style={{ ...materialize(f, at, { dy: 30, blur: 12 }), display: "flex", gap: 16, alignItems: "flex-start" }}>
                <Avatar name={m.who} size={48} logo={m.bot ? <Logo id={`av${i}`} height={26} /> : undefined} />
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 19, fontWeight: 600, color: m.bot ? "#b9adff" : WHITE }}>{m.who}</span>
                    {m.bot ? (
                      <span style={{ fontSize: 12, fontWeight: 600, padding: "3px 7px", borderRadius: 6, background: "#6a5cff", letterSpacing: "0.04em" }}>BOT</span>
                    ) : null}
                    <span style={{ fontSize: 15, color: "#6c6c75" }}>oggi alle 21:{String(14 + i).padStart(2, "0")}</span>
                  </div>
                  {m.bot ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 18px", borderRadius: 16, background: "rgba(139,123,255,0.12)", boxShadow: "inset 0 0 0 1px rgba(139,123,255,0.25)" }}>
                      <Emoji name={m.emoji} size={36} />
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <span style={{ fontSize: 20, fontWeight: 500 }}>{m.text}</span>
                        <div style={{ width: 300, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
                          <div style={{ width: `${tween(f, at + 6, at + 50, 8, 100, OUT)}%`, height: "100%", borderRadius: 3, background: "linear-gradient(90deg, #c9a2ff, #7b61ff)" }} />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: 21, color: "#dcdce2", display: "flex", alignItems: "center", gap: 8 }}>
                      {m.text} <Emoji name={m.emoji} size={26} />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          <div style={{ ...materialize(f, s + 74), display: "flex", alignItems: "center", gap: 10, fontSize: 16, color: MUTED, height: 22 }}>
            <div style={{ display: "flex", gap: 5 }}>
              {[0, 1, 2].map((d) => {
                const k = (Math.sin((typing / 60) * Math.PI * 2 * 1.6 - d * 0.9) + 1) / 2;
                return <div key={d} style={{ width: 8, height: 8, borderRadius: 4, background: "#c4c4cc", opacity: 0.35 + k * 0.65, transform: `translateY(${-k * 3}px)` }} />;
              })}
            </div>
            <span>
              <b style={{ color: "#c4c4cc", fontWeight: 600 }}>Luca</b> sta scrivendo…
            </span>
          </div>
        </div>
        <div style={{ ...materialize(f, s + 12), margin: "4px 26px 24px", height: 58, borderRadius: 16, background: "rgba(255,255,255,0.06)", display: "flex", alignItems: "center", padding: "0 20px", fontSize: 19, color: "#6c6c75", gap: 14 }}>
          <div style={{ width: 28, height: 28, borderRadius: 14, background: "rgba(255,255,255,0.12)", display: "flex", alignItems: "center", justifyContent: "center", color: "#c4c4cc", fontSize: 22 }}>+</div>
          Scrivi in #generale
        </div>
      </div>
    </div>
  );
};

/** Notifica in primo piano: "Livello 12" con barra che si riempie. */
export const LevelToast: React.FC<{ frame: number; start: number }> = ({ frame, start }) => {
  const fill = tween(frame, start + 10, start + 60, 0.15, 1, OUT);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "22px 28px", width: "100%", height: "100%", boxSizing: "border-box" }}>
      <div style={{ width: 70, height: 70, borderRadius: 20, background: "linear-gradient(150deg, rgba(201,162,255,0.35), rgba(123,97,255,0.2))", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.25)" }}>
        <Emoji name="Classifica" size={46} />
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, fontFamily: UI }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 700, letterSpacing: "-0.015em", color: WHITE }}>Livello 12</span>
          <span style={{ fontSize: 17, fontWeight: 600, color: "#c9b8ff" }}>+500 stelle</span>
        </div>
        <span style={{ fontSize: 17, color: MUTED }}>Hai sbloccato un nuovo ruolo</span>
        <div style={{ height: 7, borderRadius: 4, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
          <div style={{ width: `${fill * 100}%`, height: "100%", borderRadius: 4, background: "linear-gradient(90deg, #c9a2ff, #7b61ff)" }} />
        </div>
      </div>
    </div>
  );
};

/** Badge che galleggia: "+250" stelle. */
export const StarChip: React.FC<{ frame: number; start: number }> = ({ frame, start }) => {
  const n = Math.round(tween(frame, start + 4, start + 40, 0, 250, OUT));
  const pop = springAt(frame, start + 2, { response: 0.35, damping: 0.72 });
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, height: "100%", padding: "0 26px 0 14px", fontFamily: DISPLAY, fontWeight: 700, fontSize: 32, color: WHITE, letterSpacing: "-0.01em" }}>
      <Emoji name="Stella" size={52} style={{ transform: `rotate(${(1 - pop) * -40}deg) scale(${0.6 + 0.4 * pop})` }} />+{n}
    </div>
  );
};
