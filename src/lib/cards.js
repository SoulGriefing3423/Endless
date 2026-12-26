// Immagini disegnate dal bot (stile scuro, vetro e luci): scheda del ban,
// copertina della prigione e intestazione del regolamento.
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { png } from './season.js';

const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets');
for (const [file, family] of [
  ['Montserrat-ExtraBold.ttf', 'MontX'], ['Montserrat-Bold.ttf', 'MontB'],
  ['Inter-Regular.otf', 'Inter'], ['Inter-Medium.otf', 'InterM'], ['Inter-SemiBold.otf', 'InterS'],
]) GlobalFonts.registerFromPath(path.join(ASSETS, 'fonts', file), family);

const BLURPLE = '#5865f2';
const WHITE = '#ffffff';
const dim = (a) => `rgba(255,255,255,${a})`;

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

async function image(src) {
  if (!src) return null;
  try {
    if (Buffer.isBuffer(src)) return await loadImage(src);
    const res = await fetch(src, { signal: AbortSignal.timeout(8000) }); // una miniatura lenta non blocca la grafica
    return res.ok ? await loadImage(Buffer.from(await res.arrayBuffer())) : null;
  } catch { return null; }
}

// Testo che non esce dallo spazio: accorcia con "…".
function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function background(ctx, W, H, { tint = '88,101,242', beam = true, grid = false } = {}) {
  ctx.fillStyle = '#07070b'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.5, H * 1.05, 10, W * 0.5, H * 1.05, W * 0.75);
  g.addColorStop(0, `rgba(${tint},0.24)`); g.addColorStop(1, `rgba(${tint},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (beam) {
    ctx.save(); ctx.translate(W * 0.12, -40); ctx.rotate(-0.55); ctx.filter = 'blur(28px)';
    const b = ctx.createLinearGradient(0, 0, 0, H * 0.9);
    b.addColorStop(0, dim(0.16)); b.addColorStop(1, dim(0));
    ctx.fillStyle = b;
    ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(60, 0); ctx.lineTo(260, H * 0.9); ctx.lineTo(-260, H * 0.9); ctx.fill();
    ctx.restore();
  }
  if (grid) {
    ctx.save(); ctx.strokeStyle = dim(0.045); ctx.lineWidth = 1.5;
    for (let x = 0; x <= W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    const v = ctx.createRadialGradient(W / 2, H * 0.45, 50, W / 2, H * 0.45, W * 0.7);
    v.addColorStop(0, 'rgba(7,7,11,0)'); v.addColorStop(1, 'rgba(7,7,11,1)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  ctx.fillStyle = dim(0.05);
  for (let i = 0; i < 260; i++) ctx.fillRect((i * 9301 + 49297) % W, (i * 233280 + 1234) % H, 2, 2);
}

function glass(ctx, x, y, w, h, r) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 20;
  rr(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, 'rgba(30,30,44,0.94)'); g.addColorStop(1, 'rgba(16,16,24,0.94)');
  ctx.fillStyle = g; ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r);
  const s = ctx.createLinearGradient(x, y, x, y + h);
  s.addColorStop(0, dim(0.14)); s.addColorStop(1, dim(0.04));
  ctx.strokeStyle = s; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
}

function glowBar(ctx, x, y, w, h, color, glow = 22) {
  if (w <= 0) return;
  ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = glow; rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = color; ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, x, y, w, h / 2, h / 4); ctx.fillStyle = dim(0.18); ctx.fill(); ctx.restore();
}

function pill(ctx, text, x, y, { color = '#8f98ff', bg = 'rgba(88,101,242,0.16)', font = '24px InterS', align = 'left' } = {}) {
  ctx.font = font;
  const w = ctx.measureText(text).width + 36;
  const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  rr(ctx, left, y, w, 46, 23); ctx.fillStyle = bg; ctx.fill();
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.fillText(text, left + 18, y + 31);
  return w;
}

const remaining = (ms) => {
  const m = Math.max(1, Math.ceil(ms / 60_000));
  const d = Math.floor(m / 1440); const h = Math.floor((m % 1440) / 60); const min = m % 60;
  if (d) return h ? `${d}g ${h}h` : `${d}g`;
  if (h) return `${h}h ${min}m`;
  return `${min}m`;
};
const total = (ms) => {
  const h = Math.round(ms / 3_600_000);
  if (h >= 24 && h % 24 === 0) return `${h / 24} ${h / 24 === 1 ? 'giorno' : 'giorni'}`;
  if (h >= 1) return `${h} ${h === 1 ? 'ora' : 'ore'}`;
  return `${Math.round(ms / 60_000)} minuti`;
};
const date = (ms) => new Date(ms).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });

// ─── Aiuti per il formato verticale ───────────────────────────────────────
function vShrink(ctx, text, max, size, min, family) {
  let sz = size;
  do { ctx.font = `${sz}px ${family}`; sz -= 2; } while (sz > min && ctx.measureText(text).width > max);
  return fit(ctx, text, max);
}
function vPanel(ctx, x, y, w, h, { r = 44, fill = 'rgba(20,20,27,0.94)', edge = 0.08 } = {}) {
  rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r); ctx.strokeStyle = dim(edge); ctx.lineWidth = 1.5; ctx.stroke();
}
function vGlow(ctx, W, H, x, y, r, rgb, a) {
  const g = ctx.createRadialGradient(x, y, 10, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// Va a capo da solo con il carattere già impostato.
function wrapLines(ctx, text, max) {
  const lines = []; let line = '';
  for (const w of String(text ?? '').split(/\s+/)) { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > max && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}

// ─── Scheda "Il mio ban" (verticale, come la guida) ───────────────────────
// { name, avatar, mod, caseId, createdAt, expiresAt, rule, reason, appeal }
export async function banCard(d) {
  const W = 1080, H = 1404, X = 60, R = W - 60;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  const perma = !d.expiresAt;
  const accent = perma ? '#ff4d6d' : '#7c83ff';
  const tint = perma ? '255,77,109' : '88,101,242';
  background(ctx, W, H, { tint, grid: true, beam: false });
  vGlow(ctx, W, H, W / 2, 140, 520, tint, 0.32);

  // foto, nome e chi ti ha bannato
  const as = 190, ay = 64;
  ctx.save(); ctx.shadowColor = accent; ctx.shadowBlur = 50; ctx.beginPath(); ctx.arc(W / 2, ay + as / 2, as / 2 + 7, 0, 7); ctx.fillStyle = accent; ctx.fill(); ctx.restore();
  const av = await image(d.avatar);
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2, ay + as / 2, as / 2, 0, 7); ctx.clip();
  if (av) ctx.drawImage(av, W / 2 - as / 2, ay, as, as); else { ctx.fillStyle = '#23232f'; ctx.fillRect(W / 2 - as / 2, ay, as, as); }
  ctx.restore();
  ctx.textAlign = 'center'; ctx.fillStyle = WHITE;
  ctx.fillText(vShrink(ctx, d.name, R - X - 40, 76, 44, 'MontX'), W / 2, ay + as + 92);
  ctx.fillStyle = dim(0.6); ctx.fillText(vShrink(ctx, `Bannato/a da ${d.mod}  ·  ${date(d.createdAt)}`, R - X - 40, 34, 24, 'InterM'), W / 2, ay + as + 142);
  ctx.textAlign = 'left';

  // quanto manca
  let y = 450;
  vPanel(ctx, X, y, R - X, 330);
  ctx.fillStyle = dim(0.55); ctx.font = '32px InterS'; ctx.fillText(perma ? 'DURATA' : 'ESCI TRA', X + 40, y + 62);
  if (d.caseId) pill(ctx, `Caso #${d.caseId}`, R - 40, y + 26, { align: 'right', color: perma ? '#ff8da1' : '#a5abff', bg: perma ? 'rgba(255,77,109,0.16)' : 'rgba(88,101,242,0.2)', font: '30px InterS' });
  const now = Date.now();
  const pct = perma ? 1 : Math.min(1, Math.max(0, (now - d.createdAt) / (d.expiresAt - d.createdAt)));
  ctx.fillStyle = WHITE; ctx.fillText(vShrink(ctx, perma ? 'Per sempre' : remaining(d.expiresAt - now), R - X - 300, 120, 70, 'MontX'), X + 40, y + 180);
  if (!perma) { ctx.textAlign = 'right'; ctx.font = '64px MontB'; ctx.fillText(`${Math.floor(pct * 100)}%`, R - 40, y + 178); ctx.textAlign = 'left'; }
  const segs = 4, gap = 14, bw = (R - X - 80 - gap * (segs - 1)) / segs;
  for (let i = 0; i < segs; i++) {
    const sx = X + 40 + i * (bw + gap), sy = y + 236;
    rr(ctx, sx, sy, bw, 24, 12); ctx.fillStyle = dim(0.07); ctx.fill();
    glowBar(ctx, sx, sy, bw * Math.max(0, Math.min(1, pct * segs - i)), 24, accent);
  }
  ctx.fillStyle = dim(0.6); ctx.fillText(vShrink(ctx, perma ? 'Ban permanente: puoi solo fare appello' : `Ban di ${total(d.expiresAt - d.createdAt)}  ·  fino al ${date(d.expiresAt)}`, R - X - 80, 32, 24, 'InterM'), X + 40, y + 306);

  // il motivo
  y += 360;
  vPanel(ctx, X, y, R - X, 270);
  ctx.fillStyle = dim(0.55); ctx.font = '32px InterS'; ctx.fillText(d.rule ? 'REGOLA INFRANTA' : 'MOTIVO', X + 40, y + 62);
  const motivo = d.rule ? `${d.rule.code} · ${d.rule.title}` : (d.reason ?? 'Nessun motivo');
  ctx.fillStyle = WHITE; ctx.fillText(vShrink(ctx, motivo, R - X - 80, 56, 34, 'MontX'), X + 40, y + 136);
  const extra = d.rule && d.reason && d.reason !== d.rule.title ? d.reason : (d.rule ? null : null);
  if (extra) {
    ctx.fillStyle = dim(0.7); ctx.font = '34px InterM';
    wrapLines(ctx, extra, R - X - 80).slice(0, 2).forEach((l, i) => ctx.fillText(l, X + 40, y + 194 + i * 46));
  } else { ctx.fillStyle = dim(0.5); ctx.font = '32px InterM'; ctx.fillText('Rileggila con il pulsante «Regolamento»', X + 40, y + 200); }

  // l'appello: inviato → letto → risposta
  y += 300;
  const bottom = H - 60;
  vPanel(ctx, X, y, R - X, bottom - y);
  const appeal = { pending: ['In valutazione', 2, 'Lo staff ti risponde in privato'], rejected: ['Rifiutato', 3, 'Potrai riprovare più avanti'] }[d.appeal] ?? ['Non inviato', 0, 'Pensi sia un errore? Fai appello'];
  ctx.fillStyle = dim(0.55); ctx.font = '32px InterS'; ctx.fillText('APPELLO', X + 40, y + 62);
  ctx.fillStyle = WHITE; ctx.fillText(vShrink(ctx, appeal[0], 420, 58, 36, 'MontX'), X + 40, y + 138);
  ctx.fillStyle = dim(0.6); ctx.fillText(vShrink(ctx, appeal[2], 470, 30, 22, 'InterM'), X + 40, y + 190);
  const steps = ['Inviato', 'Letto', 'Risposta'];
  for (let i = 0; i < 3; i++) {
    const cx = R - 90 - (2 - i) * 130, cy = y + 104;
    const done = i < appeal[1];
    const color = d.appeal === 'rejected' && i === 2 ? '#ff4d6d' : BLURPLE;
    ctx.save();
    if (done) { ctx.shadowColor = color; ctx.shadowBlur = 22; ctx.fillStyle = color; } else ctx.fillStyle = dim(0.08);
    ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (done) {
      ctx.strokeStyle = WHITE; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
      if (color !== BLURPLE) { ctx.moveTo(cx - 12, cy - 12); ctx.lineTo(cx + 12, cy + 12); ctx.moveTo(cx + 12, cy - 12); ctx.lineTo(cx - 12, cy + 12); }
      else { ctx.moveTo(cx - 14, cy); ctx.lineTo(cx - 4, cy + 10); ctx.lineTo(cx + 15, cy - 10); }
      ctx.stroke();
    }
    ctx.textAlign = 'center'; ctx.fillStyle = done ? WHITE : dim(0.5); ctx.font = '28px InterS'; ctx.fillText(steps[i], cx, cy + 82); ctx.textAlign = 'left';
  }
  return png(c);
}

// ─── Icone semplici disegnate a mano ──────────────────────────────────────
function icon(ctx, kind, x, y, s) {
  ctx.save(); ctx.strokeStyle = WHITE; ctx.fillStyle = WHITE; ctx.lineWidth = s * 0.09; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (kind === 'clock') { ctx.beginPath(); ctx.arc(x, y, s * 0.45, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 0.27); ctx.moveTo(x, y); ctx.lineTo(x + s * 0.2, y + s * 0.1); ctx.stroke(); }
  if (kind === 'mail') { rr(ctx, x - s * 0.48, y - s * 0.34, s * 0.96, s * 0.68, s * 0.1); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - s * 0.4, y - s * 0.24); ctx.lineTo(x, y + s * 0.06); ctx.lineTo(x + s * 0.4, y - s * 0.24); ctx.stroke(); }
  if (kind === 'book') { rr(ctx, x - s * 0.42, y - s * 0.4, s * 0.84, s * 0.8, s * 0.08); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - s * 0.2, y - s * 0.12); ctx.lineTo(x + s * 0.2, y - s * 0.12); ctx.moveTo(x - s * 0.2, y + s * 0.08); ctx.lineTo(x + s * 0.12, y + s * 0.08); ctx.stroke(); }
  ctx.restore();
}

function header(ctx, W, logo, kicker, title, lines) {
  if (logo) { ctx.save(); ctx.shadowColor = BLURPLE; ctx.shadowBlur = 50; rr(ctx, W / 2 - 42, 70, 84, 84, 24); ctx.clip(); ctx.drawImage(logo, W / 2 - 42, 70, 84, 84); ctx.restore(); }
  ctx.font = '24px InterS';
  const pw = ctx.measureText(kicker).width + 64;
  rr(ctx, W / 2 - pw / 2, 186, pw, 44, 22); ctx.fillStyle = dim(0.06); ctx.fill();
  ctx.fillStyle = '#ff5c7a'; ctx.beginPath(); ctx.arc(W / 2 - pw / 2 + 26, 208, 6, 0, 7); ctx.fill();
  ctx.fillStyle = dim(0.75); ctx.textAlign = 'center'; ctx.fillText(kicker, W / 2 + 10, 216);
  ctx.fillStyle = WHITE; ctx.font = '84px MontB'; ctx.fillText(title, W / 2, 330);
  ctx.fillStyle = dim(0.5); ctx.font = '27px Inter';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 392 + i * 38));
  ctx.textAlign = 'left';
}

function fanCard(ctx, cx, top, w, h, angle, [c1, c2], title, sub, kind) {
  ctx.save(); ctx.translate(cx, top + h); ctx.rotate(angle);
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
  rr(ctx, -w / 2, -h, w, h, 36);
  const g = ctx.createLinearGradient(-w / 2, -h, w / 2, 0); g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fill();
  ctx.shadowColor = 'transparent';
  rr(ctx, -w / 2 + 1, -h + 1, w - 2, h - 2, 35); ctx.strokeStyle = dim(0.35); ctx.lineWidth = 2; ctx.stroke();
  const r = ctx.createLinearGradient(0, -h, 0, -h * 0.4); r.addColorStop(0, dim(0.22)); r.addColorStop(1, dim(0));
  rr(ctx, -w / 2, -h, w, h, 36); ctx.fillStyle = r; ctx.fill();
  ctx.fillStyle = WHITE; ctx.font = '38px MontB'; ctx.fillText(title, -w / 2 + 30, -h + 70);
  ctx.fillStyle = dim(0.75); ctx.font = '22px InterM'; ctx.fillText(sub, -w / 2 + 30, -h + 104);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 30; icon(ctx, kind, 0, -h * 0.36, w * 0.42); ctx.restore();
  ctx.restore();
}

// ─── Copertina del canale prigione ────────────────────────────────────────
export async function jailCover(logoSrc) {
  const W = 1200, H = 900;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false });
  header(ctx, W, await image(logoSrc), 'Endless  —  Prigione', 'Sei in prigione.', [
    'Hai infranto il regolamento di Endless. Qui sotto trovi',
    'il tuo ban e puoi chiedere allo staff di rivederlo.',
  ]);
  fanCard(ctx, 260, 580, 300, 380, -0.16, ['#3a3f5c', '#1f2236'], 'Regole', 'Rileggile', 'book');
  fanCard(ctx, 940, 580, 300, 380, 0.16, ['#ff6b8a', '#d9346a'], 'Appello', 'Fai appello', 'mail');
  fanCard(ctx, 600, 520, 330, 420, 0, ['#6f7bff', '#4752e0'], 'Il mio ban', 'Motivo e timer', 'clock');
  return png(c);
}

// ─── Intestazione del regolamento ─────────────────────────────────────────
// categories: [{ name, count, first }]
export async function rulesHeader(logoSrc, categories, recidivaGiorni, opts = {}) {
  const W = 1200, H = 900;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false });
  header(ctx, W, await image(logoSrc), opts.kicker ?? 'Endless  —  Regolamento', opts.title ?? 'Regolamento.', opts.lines ?? [
    'Ogni regola ha la sua sanzione, e sale se la infrangi di nuovo.',
    `Le infrazioni restano sulla tua fedina per ${recidivaGiorni} giorni.`,
  ]);
  const colors = [['#6f7bff', '#4752e0'], ['#2fd5a0', '#159b74'], ['#ffb547', '#e2821b'], ['#ff6b8a', '#d9346a'], ['#a77bff', '#7344e0'], ['#3a3f5c', '#1f2236']];
  const cols = 3, gw = 320, gh = 150, gx = (W - cols * gw - 2 * 30) / 2, gy = 520;
  categories.slice(0, 6).forEach((cat, i) => {
    const x = gx + (i % cols) * (gw + 30), y = gy + Math.floor(i / cols) * (gh + 30);
    const [c1, c2] = colors[i % colors.length];
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
    rr(ctx, x, y, gw, gh, 30); const g = ctx.createLinearGradient(x, y, x + gw, y + gh); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    rr(ctx, x + 1, y + 1, gw - 2, gh - 2, 29); ctx.strokeStyle = dim(0.3); ctx.lineWidth = 2; ctx.stroke();
    const r = ctx.createLinearGradient(0, y, 0, y + gh * 0.6); r.addColorStop(0, dim(0.2)); r.addColorStop(1, dim(0));
    rr(ctx, x, y, gw, gh, 30); ctx.fillStyle = r; ctx.fill();
    ctx.fillStyle = dim(0.25); ctx.font = '96px MontX'; ctx.textAlign = 'right'; ctx.fillText(String(i + 1), x + gw - 22, y + gh - 22); ctx.textAlign = 'left';
    let size = 31;
    do { ctx.font = `${size}px MontB`; size -= 1; } while (size > 20 && ctx.measureText(cat.name).width > gw - 52);
    ctx.fillStyle = WHITE; ctx.fillText(fit(ctx, cat.name, gw - 52), x + 26, y + 58);
    ctx.fillStyle = dim(0.8); ctx.font = '22px InterM'; ctx.fillText(`${cat.count} regole · da ${cat.first}`, x + 26, y + 94);
  });
  return png(c);
}

// ─── Banner in fondo a ogni blocco di regole ──────────────────────────────
// Immagine lunga e bassa come i banner della Guida, ma nello stile nuovo:
// l'icona dell'argomento e il nome della sezione al centro.
export const CATEGORY_COLORS = [['#6f7bff', '#4752e0'], ['#2fd5a0', '#159b74'], ['#ffb547', '#e2821b'], ['#ff6b8a', '#d9346a'], ['#a77bff', '#7344e0'], ['#8a90b8', '#3a3f5c']];
export const CATEGORY_ICONS = ['heart', 'chat', 'link', 'card', 'mic', 'shield'];

export function topicIcon(ctx, kind, x, y, s, color = WHITE) {
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = s * 0.1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.translate(x, y); ctx.scale(s / 100, s / 100); ctx.lineWidth = 9;
  ctx.beginPath();
  if (kind === 'heart') {
    ctx.moveTo(0, 38); ctx.bezierCurveTo(-60, 0, -48, -46, -20, -40); ctx.bezierCurveTo(-8, -38, -2, -28, 0, -20);
    ctx.bezierCurveTo(2, -28, 8, -38, 20, -40); ctx.bezierCurveTo(48, -46, 60, 0, 0, 38); ctx.fill();
  } else if (kind === 'bell') {
    // campanella: corpo pieno, bordo in basso e batacchio
    ctx.moveTo(-34, 22); ctx.bezierCurveTo(-26, 10, -26, -2, -26, -12); ctx.bezierCurveTo(-26, -32, -14, -42, 0, -42);
    ctx.bezierCurveTo(14, -42, 26, -32, 26, -12); ctx.bezierCurveTo(26, -2, 26, 10, 34, 22); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-40, 20, 80, 10, 5); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 38, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -46, 6, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'chat') {
    ctx.roundRect(-42, -36, 84, 58, 18); ctx.moveTo(-18, 22); ctx.lineTo(-26, 42); ctx.lineTo(2, 22); ctx.stroke();
    ctx.beginPath(); for (const dx of [-18, 0, 18]) { ctx.moveTo(dx + 5, -7); ctx.arc(dx, -7, 5, 0, 7); } ctx.fill();
  } else if (kind === 'link') {
    ctx.rotate(-Math.PI / 4);
    ctx.roundRect(-46, -17, 50, 34, 17); ctx.roundRect(-4, -17, 50, 34, 17); ctx.stroke();
  } else if (kind === 'card') {
    ctx.roundRect(-46, -32, 92, 64, 12); ctx.stroke();
    ctx.beginPath(); ctx.arc(-20, -6, 10, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-34, 18); ctx.quadraticCurveTo(-20, 4, -6, 18); ctx.moveTo(8, -10); ctx.lineTo(32, -10); ctx.moveTo(8, 8); ctx.lineTo(26, 8); ctx.stroke();
  } else if (kind === 'mic') {
    ctx.roundRect(-14, -44, 28, 52, 14); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-28, -4); ctx.quadraticCurveTo(-28, 26, 0, 26); ctx.quadraticCurveTo(28, 26, 28, -4); ctx.moveTo(0, 26); ctx.lineTo(0, 42); ctx.moveTo(-14, 42); ctx.lineTo(14, 42); ctx.stroke();
  } else if (kind === 'music') {
    // nota doppia
    ctx.beginPath(); ctx.ellipse(-24, 30, 16, 12, -0.4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(26, 20, 16, 12, -0.4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-10, 28); ctx.lineTo(-10, -32); ctx.lineTo(40, -44); ctx.lineTo(40, 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, -16); ctx.lineTo(40, -28); ctx.lineWidth = 12; ctx.stroke();
  } else if (kind === 'hammer') {
    ctx.rotate(-Math.PI / 4); ctx.roundRect(-30, -40, 60, 26, 6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 44); ctx.lineWidth = 13; ctx.stroke();
  } else if (kind === 'micoff') {
    ctx.roundRect(-14, -44, 28, 52, 14); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-28, -4); ctx.quadraticCurveTo(-28, 26, 0, 26); ctx.quadraticCurveTo(28, 26, 28, -4); ctx.moveTo(0, 26); ctx.lineTo(0, 42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-40, -40); ctx.lineTo(40, 40); ctx.strokeStyle = '#07070b'; ctx.lineWidth = 20; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 9; ctx.stroke();
  } else if (kind === 'alert') {
    ctx.moveTo(0, -42); ctx.lineTo(44, 36); ctx.lineTo(-44, 36); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 10); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 24, 5, 0, 7); ctx.fill();
  } else if (kind === 'clock') {
    ctx.arc(0, 0, 42, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -26); ctx.moveTo(0, 0); ctx.lineTo(18, 10); ctx.stroke();
  } else if (kind === 'check') {
    ctx.arc(0, 0, 42, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-5, 14); ctx.lineTo(20, -14); ctx.stroke();
  } else if (kind === 'door') {
    ctx.moveTo(6, -42); ctx.lineTo(-34, -42); ctx.lineTo(-34, 42); ctx.lineTo(6, 42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(42, 0); ctx.moveTo(26, -16); ctx.lineTo(42, 0); ctx.lineTo(26, 16); ctx.stroke();
  } else if (kind === 'mail') {
    ctx.roundRect(-46, -32, 92, 64, 12); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-38, -22); ctx.lineTo(0, 8); ctx.lineTo(38, -22); ctx.stroke();
  } else if (kind === 'lock') {
    ctx.roundRect(-36, -8, 72, 52, 12); ctx.fill(); ctx.beginPath(); ctx.moveTo(-22, -8); ctx.lineTo(-22, -22); ctx.arc(0, -22, 22, Math.PI, 0); ctx.lineTo(22, -8); ctx.stroke();
  } else if (kind === 'book') {
    ctx.roundRect(-38, -42, 76, 84, 10); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-20, -16); ctx.lineTo(20, -16); ctx.moveTo(-20, 4); ctx.lineTo(12, 4); ctx.stroke();
  } else if (kind === 'doc') {
    ctx.moveTo(-32, -44); ctx.lineTo(14, -44); ctx.lineTo(34, -24); ctx.lineTo(34, 44); ctx.lineTo(-32, 44); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); for (const y of [-12, 6, 24]) { ctx.moveTo(-16, y); ctx.lineTo(18, y); } ctx.stroke();
  } else if (kind === 'sparkle') {
    ctx.moveTo(0, -46); ctx.quadraticCurveTo(6, -6, 46, 0); ctx.quadraticCurveTo(6, 6, 0, 46); ctx.quadraticCurveTo(-6, 6, -46, 0); ctx.quadraticCurveTo(-6, -6, 0, -46); ctx.fill();
  } else if (kind === 'star') {
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 20 : 46, a = -Math.PI / 2 + (k * Math.PI) / 5;
      ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r + 4);
    }
    ctx.closePath(); ctx.fill();
  } else if (kind === 'bars') {
    ctx.roundRect(-40, 6, 20, 36, 6); ctx.roundRect(-10, -18, 20, 60, 6); ctx.roundRect(20, -42, 20, 84, 6); ctx.fill();
  } else if (kind === 'drop') {
    ctx.moveTo(0, -44); ctx.bezierCurveTo(30, -8, 38, 8, 38, 18); ctx.arc(0, 18, 38, 0, Math.PI); ctx.bezierCurveTo(-38, 8, -30, -8, 0, -44); ctx.fill();
  } else if (kind === 'ticket') {
    ctx.moveTo(-46, -28); ctx.lineTo(46, -28); ctx.lineTo(46, -10); ctx.arc(46, 0, 10, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(46, 28);
    ctx.lineTo(-46, 28); ctx.lineTo(-46, 10); ctx.arc(-46, 0, 10, Math.PI / 2, -Math.PI / 2, true); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.setLineDash([8, 9]); ctx.moveTo(14, -20); ctx.lineTo(14, 22); ctx.stroke(); ctx.setLineDash([]);
  } else if (kind === 'gift') {
    ctx.roundRect(-38, -10, 76, 52, 8); ctx.stroke(); ctx.beginPath(); ctx.roundRect(-44, -26, 88, 18, 6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, 42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -26); ctx.bezierCurveTo(-10, -50, -36, -44, -22, -28); ctx.moveTo(0, -26); ctx.bezierCurveTo(10, -50, 36, -44, 22, -28); ctx.stroke();
  } else if (kind === 'flag') {
    ctx.moveTo(-30, 44); ctx.lineTo(-30, -42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-30, -40); ctx.quadraticCurveTo(0, -52, 16, -38); ctx.quadraticCurveTo(30, -28, 42, -36); ctx.lineTo(42, 4);
    ctx.quadraticCurveTo(30, 12, 16, 2); ctx.quadraticCurveTo(0, -10, -30, 0); ctx.closePath(); ctx.fill();
  } else if (kind === 'users') {
    ctx.arc(-14, -16, 16, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(-44, 38); ctx.quadraticCurveTo(-44, 6, -14, 6); ctx.quadraticCurveTo(16, 6, 16, 38); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(22, -24, 13, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(28, 0); ctx.quadraticCurveTo(46, 2, 46, 28); ctx.stroke();
  } else if (kind === 'dice') {
    ctx.roundRect(-40, -40, 80, 80, 18); ctx.stroke();
    ctx.beginPath(); for (const [dx, dy] of [[-18, -18], [18, -18], [0, 0], [-18, 18], [18, 18]]) { ctx.moveTo(dx + 7, dy); ctx.arc(dx, dy, 7, 0, 7); } ctx.fill();
  } else if (kind === 'cards') {
    ctx.save(); ctx.rotate(-0.22); ctx.roundRect(-44, -38, 52, 74, 10); ctx.stroke(); ctx.restore();
    ctx.beginPath(); ctx.save(); ctx.rotate(0.12); ctx.roundRect(-6, -40, 52, 74, 10); ctx.fill(); ctx.restore();
  } else if (kind === 'coin') {
    ctx.arc(0, 0, 42, 0, 7); ctx.stroke(); ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 9 : 22; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r + 2); }
    ctx.closePath(); ctx.fill();
  } else if (kind === 'slot') {
    ctx.roundRect(-44, -34, 88, 68, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-15, -22); ctx.lineTo(-15, 22); ctx.moveTo(15, -22); ctx.lineTo(15, 22); ctx.stroke();
    ctx.beginPath(); for (const dx of [-30, 0, 30]) { ctx.moveTo(dx + 7, 0); ctx.arc(dx, 0, 7, 0, 7); } ctx.fill();
  } else if (kind === 'chest') {
    ctx.roundRect(-42, -8, 84, 46, 8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-42, -8); ctx.quadraticCurveTo(-42, -40, 0, -40); ctx.quadraticCurveTo(42, -40, 42, -8); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-9, -12, 18, 22, 4); ctx.fill();
  } else if (kind === 'radar') {
    ctx.arc(0, 0, 42, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 22, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, -30); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill();
  } else if (kind === 'flame') {
    ctx.moveTo(0, 46); ctx.bezierCurveTo(-28, 46, -40, 26, -38, 6); ctx.bezierCurveTo(-36, -14, -22, -24, -16, -38); ctx.bezierCurveTo(-10, -26, -4, -22, 0, -20);
    ctx.bezierCurveTo(2, -34, 8, -42, 14, -48); ctx.bezierCurveTo(18, -28, 38, -16, 38, 8); ctx.bezierCurveTo(38, 30, 24, 46, 0, 46); ctx.fill();
  } else if (kind === 'snow') {
    for (let k = 0; k < 3; k++) {
      ctx.save(); ctx.rotate((k * Math.PI) / 3); ctx.moveTo(0, -44); ctx.lineTo(0, 44);
      for (const d of [-1, 1]) { ctx.moveTo(0, d * 26); ctx.lineTo(-12, d * 38); ctx.moveTo(0, d * 26); ctx.lineTo(12, d * 38); }
      ctx.restore();
    }
    ctx.stroke();
  } else if (kind === 'hash') {
    ctx.moveTo(-12, -42); ctx.lineTo(-22, 42); ctx.moveTo(22, -42); ctx.lineTo(12, 42);
    ctx.moveTo(-38, -14); ctx.lineTo(42, -14); ctx.moveTo(-42, 16); ctx.lineTo(38, 16); ctx.stroke();
  } else if (kind === 'shield') {
    ctx.moveTo(0, -44); ctx.lineTo(36, -30); ctx.lineTo(36, 0); ctx.quadraticCurveTo(34, 30, 0, 44); ctx.quadraticCurveTo(-34, 30, -36, 0); ctx.lineTo(-36, -30); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-3, 11); ctx.lineTo(16, -10); ctx.stroke();
  }
  ctx.restore();
}

// Banner generico: { title, icon, colors: [c1, c2], number?, logo? (immagine già caricata) }
export function banner({ title: name, icon, colors: [c1, c2], number = null, logo = null }) {
  const W = 1600, H = 200;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  ctx.fillStyle = '#07070b'; ctx.fillRect(0, 0, W, H);
  // fascia colorata in diagonale a sinistra e curva a destra, come i banner della Guida
  ctx.save();
  let g = ctx.createLinearGradient(0, 0, 420, H); g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.globalAlpha = 0.9; ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(340, 0); ctx.lineTo(250, H); ctx.lineTo(0, H); ctx.fill();
  g = ctx.createLinearGradient(W - 300, 0, W, H); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(W + 30, H + 40, 250, 230, 0, 0, 7); ctx.fill();
  ctx.restore();
  // riflesso sulle fasce e alone al centro
  const shine = ctx.createLinearGradient(0, 0, 0, H * 0.7); shine.addColorStop(0, dim(0.18)); shine.addColorStop(1, dim(0));
  ctx.fillStyle = shine; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(340, 0); ctx.lineTo(250, H); ctx.lineTo(0, H); ctx.fill();
  const halo = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 560);
  halo.addColorStop(0, `${c1}40`); halo.addColorStop(1, `${c1}00`);
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = dim(0.05);
  for (let i = 0; i < 140; i++) ctx.fillRect((i * 9301 + 49297) % W, (i * 233280 + 1234) % H, 2, 2);
  // numero grande sbiadito nella fascia di sinistra
  if (number !== null) { ctx.fillStyle = dim(0.22); ctx.font = '210px MontX'; ctx.fillText(String(number), 60, H + 22); }

  // al centro: icona dell'argomento + nome della sezione
  let size = 86;
  do { ctx.font = `${size}px MontB`; size -= 2; } while (size > 50 && ctx.measureText(name).width > 860);
  const label = fit(ctx, name, 860), tw = ctx.measureText(label).width;
  const s = 124, gap = 40, total = s + gap + tw, x = (W - total) / 2, y = (H - s) / 2;
  ctx.save(); ctx.shadowColor = c1; ctx.shadowBlur = 40;
  rr(ctx, x, y, s, s, 36); g = ctx.createLinearGradient(x, y, x + s, y + s); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  const gloss = ctx.createLinearGradient(0, y, 0, y + s * 0.6); gloss.addColorStop(0, dim(0.3)); gloss.addColorStop(1, dim(0));
  rr(ctx, x, y, s, s, 36); ctx.fillStyle = gloss; ctx.fill();
  rr(ctx, x + 1, y + 1, s - 2, s - 2, 35); ctx.strokeStyle = dim(0.35); ctx.lineWidth = 2; ctx.stroke();
  if (logo) { ctx.save(); rr(ctx, x + 6, y + 6, s - 12, s - 12, 30); ctx.clip(); ctx.drawImage(logo, x + 6, y + 6, s - 12, s - 12); ctx.restore(); }
  else topicIcon(ctx, icon, x + s / 2, y + s / 2, s * 0.62);
  ctx.save(); ctx.shadowColor = `${c1}aa`; ctx.shadowBlur = 30;
  ctx.fillStyle = WHITE; ctx.fillText(label, x + s + gap, H / 2 + size * 0.36); ctx.restore();
  return png(c);
}

export const rulesBanner = (index, name) => banner({ title: name, icon: CATEGORY_ICONS[index % CATEGORY_ICONS.length], colors: CATEGORY_COLORS[index % CATEGORY_COLORS.length], number: index + 1 });
export const loadLogo = image;

// Le immagini di un pannello. Con draw = false non si disegna niente (sono la parte
// lenta dell'avvio): serve solo a calcolare la versione e capire se è cambiato.
export const NOT_DRAWN = Buffer.alloc(0);
export const drawAll = (draw, make, count = 3) => (draw ? Promise.all(make()) : Promise.resolve(Array(count).fill(NOT_DRAWN)));

// ─── Intestazione dei pannelli (ticket, partnership) ──────────────────────
// Stessa base della prigione e del regolamento: logo, titolo e sotto delle
// "tessere" colorate, una per ogni scelta del pannello.
// tiles: [{ name, sub, colors: [c1, c2], icon }]
export async function panelCover({ logo, kicker, title, lines, tiles, dot = '#ff5c7a' }) {
  const W = 1200, H = 900;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false });
  header(ctx, W, await image(logo), kicker, title, lines);
  // pallino del kicker nel colore del pannello
  ctx.font = '24px InterS';
  const pw = ctx.measureText(kicker).width + 64;
  ctx.fillStyle = dot; ctx.beginPath(); ctx.arc(W / 2 - pw / 2 + 26, 208, 6, 0, 7); ctx.fill();

  const n = tiles.length, cols = n === 4 ? 2 : n, rows = Math.ceil(n / cols), gap = 28;
  const gw = Math.min(520, (W - 120 - (cols - 1) * gap) / cols), gh = rows > 1 ? 150 : 250;
  const gx = (W - cols * gw - (cols - 1) * gap) / 2, gy = rows > 1 ? 500 : 520;
  tiles.forEach((t, i) => {
    const x = gx + (i % cols) * (gw + gap), y = gy + Math.floor(i / cols) * (gh + gap);
    const [c1, c2] = t.colors;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
    rr(ctx, x, y, gw, gh, 30); const g = ctx.createLinearGradient(x, y, x + gw, y + gh); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    rr(ctx, x + 1, y + 1, gw - 2, gh - 2, 29); ctx.strokeStyle = dim(0.3); ctx.lineWidth = 2; ctx.stroke();
    const r = ctx.createLinearGradient(0, y, 0, y + gh * 0.6); r.addColorStop(0, dim(0.2)); r.addColorStop(1, dim(0));
    rr(ctx, x, y, gw, gh, 30); ctx.fillStyle = r; ctx.fill();
    // icona grande e sbiadita sul lato destro
    ctx.save(); ctx.globalAlpha = rows > 1 ? 0.2 : 0.16; rr(ctx, x, y, gw, gh, 30); ctx.clip();
    if (rows > 1) topicIcon(ctx, t.icon, x + gw - gh * 0.42, y + gh * 0.56, gh * 0.95);
    else topicIcon(ctx, t.icon, x + gw - gh * 0.3, y + gh * 0.32, gh * 0.62);
    ctx.restore();
    if (rows > 1) {
      // riga: icona piccola, nome e sottotitolo
      const s = 64, ix = x + 26, iy = y + (gh - s) / 2;
      rr(ctx, ix, iy, s, s, 20); ctx.fillStyle = dim(0.18); ctx.fill();
      topicIcon(ctx, t.icon, ix + s / 2, iy + s / 2, s * 0.6);
      let size = 34;
      do { ctx.font = `${size}px MontB`; size -= 1; } while (size > 22 && ctx.measureText(t.name).width > gw - 150 - gh * 0.3);
      ctx.fillStyle = WHITE; ctx.fillText(fit(ctx, t.name, gw - 130), ix + s + 22, y + gh / 2 - 4);
      ctx.fillStyle = dim(0.82); ctx.font = '22px InterM'; ctx.fillText(fit(ctx, t.sub, gw - 130), ix + s + 22, y + gh / 2 + 30);
    } else {
      // colonna: icona in alto, nome e sottotitolo in basso
      const s = 72, ix = x + 28, iy = y + 28;
      rr(ctx, ix, iy, s, s, 22); ctx.fillStyle = dim(0.18); ctx.fill();
      topicIcon(ctx, t.icon, ix + s / 2, iy + s / 2, s * 0.6);
      let size = 36;
      do { ctx.font = `${size}px MontB`; size -= 1; } while (size > 22 && ctx.measureText(t.name).width > gw - 56);
      ctx.fillStyle = WHITE; ctx.fillText(fit(ctx, t.name, gw - 56), x + 28, y + gh - 64);
      ctx.fillStyle = dim(0.82); ctx.font = '22px InterM'; ctx.fillText(fit(ctx, t.sub, gw - 56), x + 28, y + gh - 30);
    }
  });
  return png(c);
}

// ─── Pallino colorato per le emoji dei colori ─────────────────────────────
export function colorDot(hex) {
  const S = 128;
  const c = createCanvas(S, S); const ctx = c.getContext('2d');
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 6, 0, 7); ctx.fillStyle = hex; ctx.fill();
  // riflesso leggero in alto, come le emoji del server
  const g = ctx.createLinearGradient(0, 6, 0, S * 0.7); g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 6, 0, 7); ctx.fillStyle = g; ctx.fill();
  // bordo sottile: si vede anche il bianco su Discord chiaro e il nero su quello scuro
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 6, 0, 7); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(128,132,142,0.55)'; ctx.stroke();
  return png(c);
}

// ─── Classifica settimanale ───────────────────────────────────────────────
// Le tre immagini di sempre (copertina, premi, podio), in verticale 4:5,
// rifatte nello stile scuro: trofeo e medaglie disegnati, avatar veri.
const GOLD = ['#ffe08a', '#e09a1f'], SILVER = ['#eef1f7', '#9aa3b5'], BRONZE = ['#f2b48a', '#b0643a'];
export const PODIUM_COLORS = [GOLD, SILVER, BRONZE];

function trophy(ctx, x, y, s, logo = null) {
  // x, y = centro; s = altezza
  ctx.save(); ctx.translate(x, y); const k = s / 100;
  const g = ctx.createLinearGradient(-40 * k, -50 * k, 40 * k, 40 * k); g.addColorStop(0, GOLD[0]); g.addColorStop(1, GOLD[1]);
  ctx.shadowColor = 'rgba(255,190,60,0.55)'; ctx.shadowBlur = 40 * k;
  ctx.fillStyle = g; ctx.strokeStyle = g; ctx.lineWidth = 7 * k;
  // manici
  ctx.beginPath(); ctx.arc(-30 * k, -26 * k, 14 * k, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(30 * k, -26 * k, 14 * k, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
  // coppa
  ctx.beginPath(); ctx.moveTo(-34 * k, -48 * k); ctx.lineTo(34 * k, -48 * k); ctx.quadraticCurveTo(34 * k, 6 * k, 0, 10 * k); ctx.quadraticCurveTo(-34 * k, 6 * k, -34 * k, -48 * k); ctx.fill();
  ctx.shadowBlur = 0;
  // gambo e base
  ctx.fillRect(-6 * k, 8 * k, 12 * k, 18 * k);
  rr(ctx, -22 * k, 24 * k, 44 * k, 10 * k, 4 * k); ctx.fill();
  rr(ctx, -30 * k, 34 * k, 60 * k, 16 * k, 5 * k); ctx.fillStyle = '#2b2f45'; ctx.fill();
  rr(ctx, -12 * k, 38 * k, 24 * k, 7 * k, 2 * k); ctx.fillStyle = GOLD[0]; ctx.fill();
  // riflesso
  ctx.beginPath(); ctx.moveTo(-24 * k, -42 * k); ctx.quadraticCurveTo(-24 * k, -6 * k, -6 * k, 2 * k); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 4 * k; ctx.stroke();
  if (logo) { ctx.save(); ctx.beginPath(); ctx.arc(0, -22 * k, 15 * k, 0, 7); ctx.clip(); ctx.drawImage(logo, -15 * k, -37 * k, 30 * k, 30 * k); ctx.restore(); }
  ctx.restore();
}

function medal(ctx, x, y, s, n) {
  const [c1, c2] = PODIUM_COLORS[n - 1]; const k = s / 100;
  ctx.save(); ctx.translate(x, y);
  // nastro
  ctx.fillStyle = '#5865f2'; ctx.beginPath(); ctx.moveTo(-26 * k, -50 * k); ctx.lineTo(-6 * k, -50 * k); ctx.lineTo(8 * k, -8 * k); ctx.lineTo(-10 * k, -8 * k); ctx.fill();
  ctx.fillStyle = '#ff6b8a'; ctx.beginPath(); ctx.moveTo(26 * k, -50 * k); ctx.lineTo(6 * k, -50 * k); ctx.lineTo(-8 * k, -8 * k); ctx.lineTo(10 * k, -8 * k); ctx.fill();
  // disco
  const g = ctx.createLinearGradient(-30 * k, -10 * k, 30 * k, 50 * k); g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.shadowColor = c2; ctx.shadowBlur = 24 * k; ctx.beginPath(); ctx.arc(0, 18 * k, 30 * k, 0, 7); ctx.fillStyle = g; ctx.fill(); ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.arc(0, 18 * k, 22 * k, 0, 7); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3 * k; ctx.stroke();
  ctx.fillStyle = 'rgba(30,24,20,0.75)'; ctx.font = `${30 * k}px MontX`; ctx.textAlign = 'center'; ctx.fillText(String(n), 0, 29 * k); ctx.textAlign = 'left';
  ctx.restore();
}

const W4 = 864, H4 = 1080;
function weeklyBase(ctx) {
  background(ctx, W4, H4, { grid: true, beam: false, tint: '139,92,246' });
  // fasce viola come le grafiche di prima, in versione scura e sfumata
  ctx.save(); ctx.globalAlpha = 0.5; ctx.filter = 'blur(2px)';
  let g = ctx.createLinearGradient(0, 0, W4, 300); g.addColorStop(0, '#7c4dff'); g.addColorStop(1, '#4752e0');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W4, 0); ctx.lineTo(W4, 90); ctx.bezierCurveTo(W4 * 0.7, 300, W4 * 0.35, 200, 0, 330); ctx.fill();
  g = ctx.createLinearGradient(W4 - 300, H4 - 200, W4, H4); g.addColorStop(0, '#7c4dff'); g.addColorStop(1, '#4752e0');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(W4 + 20, H4 + 40, 230, 200, 0, 0, 7); ctx.fill();
  ctx.restore();
  const fade = ctx.createLinearGradient(0, 0, 0, 420); fade.addColorStop(0, 'rgba(7,7,11,0)'); fade.addColorStop(1, 'rgba(7,7,11,0.35)');
  ctx.fillStyle = fade; ctx.fillRect(0, 0, W4, 420);
}

function tile(ctx, x, y, s, [c1, c2], r = 40) {
  ctx.save(); ctx.shadowColor = c2; ctx.shadowBlur = 40;
  rr(ctx, x, y, s, s, r); const g = ctx.createLinearGradient(x, y, x + s, y + s); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  const gl = ctx.createLinearGradient(0, y, 0, y + s * 0.6); gl.addColorStop(0, dim(0.3)); gl.addColorStop(1, dim(0));
  rr(ctx, x, y, s, s, r); ctx.fillStyle = gl; ctx.fill();
  rr(ctx, x + 1, y + 1, s - 2, s - 2, r - 1); ctx.strokeStyle = dim(0.35); ctx.lineWidth = 2; ctx.stroke();
}

// 1. Copertina: logo, "Classifica." e la settimana.
export async function weeklyCover({ logo, week }) {
  const c = createCanvas(W4, H4); const ctx = c.getContext('2d');
  weeklyBase(ctx);
  const img = await image(logo);
  if (img) {
    ctx.save(); ctx.shadowColor = '#7c4dff'; ctx.shadowBlur = 80; rr(ctx, W4 / 2 - 110, 120, 220, 220, 60); ctx.fillStyle = '#111'; ctx.fill(); ctx.restore();
    ctx.save(); rr(ctx, W4 / 2 - 110, 120, 220, 220, 60); ctx.clip(); ctx.drawImage(img, W4 / 2 - 110, 120, 220, 220); ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.font = '26px InterS'; const kicker = `Endless  —  ${week}`; const pw = ctx.measureText(kicker).width + 70;
  rr(ctx, W4 / 2 - pw / 2, 400, pw, 50, 25); ctx.fillStyle = dim(0.07); ctx.fill();
  ctx.fillStyle = '#ffc94d'; ctx.beginPath(); ctx.arc(W4 / 2 - pw / 2 + 28, 425, 7, 0, 7); ctx.fill();
  ctx.fillStyle = dim(0.8); ctx.fillText(kicker, W4 / 2 + 10, 434);
  ctx.fillStyle = WHITE; ctx.font = '118px MontB'; ctx.fillText('Classifica.', W4 / 2, 580);
  ctx.fillStyle = dim(0.55); ctx.font = '32px Inter'; ctx.fillText('I più attivi della settimana', W4 / 2, 640);
  ctx.textAlign = 'left';
  // trofeo | freccia | punto interrogativo, come nella grafica di prima
  const s = 210, y = 730;
  tile(ctx, 150, y, s, ['#3b2f6b', '#1c1838']); trophy(ctx, 150 + s / 2, y + s / 2 + 6, 150);
  tile(ctx, W4 - 150 - s, y, s, ['#a77bff', '#7344e0']);
  ctx.fillStyle = WHITE; ctx.font = '150px MontX'; ctx.textAlign = 'center'; ctx.fillText('?', W4 - 150 - s / 2, y + s / 2 + 54); ctx.textAlign = 'left';
  ctx.strokeStyle = dim(0.35); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(W4 / 2, y + 20); ctx.lineTo(W4 / 2, y + 130); ctx.stroke();
  ctx.save(); ctx.shadowColor = '#7c4dff'; ctx.shadowBlur = 30; ctx.beginPath(); ctx.arc(W4 / 2, y + 200, 34, 0, 7); ctx.fillStyle = '#7c4dff'; ctx.fill(); ctx.restore();
  ctx.strokeStyle = WHITE; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(W4 / 2, y + 184); ctx.lineTo(W4 / 2, y + 214); ctx.moveTo(W4 / 2 - 13, y + 202); ctx.lineTo(W4 / 2, y + 215); ctx.lineTo(W4 / 2 + 13, y + 202); ctx.stroke();
  return png(c);
}

// 2. Premi: i tre ruoli con le stelle, come controllare il rank, quando esce.
// prizes: [{ role, stars, perk }]
export async function weeklyPrizes({ prizes, rankCommand = '/rank', channel = '# comandi', day = 'Domenica', hour = '12:00' }) {
  const c = createCanvas(W4, H4); const ctx = c.getContext('2d');
  weeklyBase(ctx);
  glass(ctx, 60, 70, W4 - 120, 520, 44);
  ctx.textAlign = 'center'; ctx.fillStyle = WHITE; ctx.font = '50px MontB'; ctx.fillText('Premi della settimana', W4 / 2, 160); ctx.textAlign = 'left';
  const rowY = [200, 330, 450];
  prizes.slice(0, 3).forEach((p, i) => {
    const big = i === 0, x = 100, y = rowY[i], w = W4 - 200, h = big ? 112 : 100;
    rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = dim(big ? 0.09 : 0.06); ctx.fill();
    rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, h / 2); ctx.strokeStyle = dim(0.1); ctx.lineWidth = 1.5; ctx.stroke();
    if (big) trophy(ctx, x + 62, y + h / 2 + 4, 84); else medal(ctx, x + 58, y + h / 2 + 2, 74, i + 1);
    let size = big ? 38 : 34;
    do { ctx.font = `${size}px MontB`; size -= 1; } while (size > 22 && ctx.measureText(p.role).width > w - 330);
    ctx.fillStyle = WHITE; ctx.fillText(fit(ctx, p.role, w - 320), x + 120, y + h / 2 - 2);
    ctx.fillStyle = dim(0.55); ctx.font = '22px InterM'; ctx.fillText(fit(ctx, p.perk, w - 320), x + 120, y + h / 2 + 30);
    pill(ctx, `+${Number(p.stars).toLocaleString('it-IT')} ★`, x + w - 24, y + (h - 46) / 2, { align: 'right', color: '#ffd46b', bg: 'rgba(255,200,80,0.14)', font: '24px InterS' });
  });
  glass(ctx, 60, 620, W4 - 120, 190, 44);
  ctx.textAlign = 'center'; ctx.fillStyle = WHITE; ctx.font = '40px MontB'; ctx.fillText('Controlla il tuo rank!', W4 / 2, 690); ctx.textAlign = 'left';
  ctx.font = '30px InterS'; const cw = ctx.measureText(rankCommand).width + 60;
  const total = cw + 70 + 320, sx = (W4 - total) / 2;
  rr(ctx, sx, 725, cw, 56, 28); ctx.fillStyle = 'rgba(124,77,255,0.25)'; ctx.fill(); ctx.fillStyle = '#c9b6ff'; ctx.fillText(rankCommand, sx + 30, 763);
  ctx.save(); ctx.beginPath(); ctx.arc(sx + cw + 35, 753, 22, 0, 7); ctx.fillStyle = '#7c4dff'; ctx.fill(); ctx.strokeStyle = WHITE; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx + cw + 25, 753); ctx.lineTo(sx + cw + 45, 753); ctx.moveTo(sx + cw + 37, 745); ctx.lineTo(sx + cw + 45, 753); ctx.lineTo(sx + cw + 37, 761); ctx.stroke(); ctx.restore();
  rr(ctx, sx + cw + 70, 725, 320, 56, 16); ctx.fillStyle = '#5865f2'; ctx.fill();
  ctx.fillStyle = WHITE; ctx.font = '26px InterS'; ctx.fillText(fit(ctx, channel, 270), sx + cw + 100, 762);
  ctx.textAlign = 'center'; ctx.fillStyle = dim(0.7); ctx.font = '40px MontB'; ctx.fillText(`Classifica ogni ${day}!`, W4 / 2, 900);
  ctx.fillStyle = WHITE; ctx.font = '78px MontX'; ctx.fillText(`Ore ${hour}`, W4 / 2, 990); ctx.textAlign = 'left';
  return png(c);
}

// 3. Podio: trofeo con il logo e i primi tre (avatar, nome, XP).
// top: [{ name, avatar, xp }]
export async function weeklyPodium({ logo, top }) {
  const c = createCanvas(W4, H4); const ctx = c.getContext('2d');
  weeklyBase(ctx);
  const halo = ctx.createRadialGradient(W4 / 2, 200, 10, W4 / 2, 200, 300); halo.addColorStop(0, 'rgba(255,200,80,0.28)'); halo.addColorStop(1, 'rgba(255,200,80,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W4, 480);
  trophy(ctx, W4 / 2, 210, 300, await image(logo));
  glass(ctx, 50, 380, W4 - 100, 640, 48);
  const rows = [{ y: 410, h: 210 }, { y: 640, h: 170 }, { y: 830, h: 170 }];
  for (let i = 0; i < 3; i++) {
    const p = top[i]; const { y, h } = rows[i]; const x = 80, w = W4 - 160;
    rr(ctx, x, y, w, h, 36); ctx.fillStyle = dim(i === 0 ? 0.08 : 0.05); ctx.fill();
    if (i === 0) { rr(ctx, x + 1, y + 1, w - 2, h - 2, 35); ctx.strokeStyle = 'rgba(255,210,110,0.4)'; ctx.lineWidth = 2; ctx.stroke(); }
    if (i === 0) trophy(ctx, x + 90, y + h / 2 + 6, 140); else medal(ctx, x + 82, y + h / 2 + 4, 118, i + 1);
    const av = p ? await image(p.avatar) : null, as = i === 0 ? 112 : 92, ax = x + 175, ay = y + (h - as) / 2;
    ctx.save(); ctx.beginPath(); ctx.arc(ax + as / 2, ay + as / 2, as / 2, 0, 7);
    if (av) { ctx.clip(); ctx.drawImage(av, ax, ay, as, as); } else { ctx.fillStyle = dim(0.08); ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); ctx.arc(ax + as / 2, ay + as / 2, as / 2 + 3, 0, 7); ctx.strokeStyle = PODIUM_COLORS[i][0]; ctx.lineWidth = 4; ctx.stroke();
    const tx = ax + as + 28, tw = x + w - tx - 30;
    if (p) {
      let size = i === 0 ? 50 : 42;
      do { ctx.font = `${size}px MontB`; size -= 1; } while (size > 26 && ctx.measureText(p.name).width > tw);
      ctx.fillStyle = WHITE; ctx.fillText(fit(ctx, p.name, tw), tx, y + h / 2 + 2);
      ctx.fillStyle = PODIUM_COLORS[i][0]; ctx.font = `${i === 0 ? 28 : 25}px InterS`;
      ctx.fillText(`${Number(p.xp).toLocaleString('it-IT')} XP questa settimana`, tx, y + h / 2 + 42);
    } else {
      ctx.fillStyle = dim(0.35); ctx.font = '36px MontB'; ctx.fillText('Posto libero', tx, y + h / 2 + 12);
    }
  }
  return png(c);
}

// ─── Streak e "Il mio account" ────────────────────────────────────────────
// Stile dei widget: nero, angoli molto tondi, fiamma con il bagliore, i sette
// giorni della settimana a pallini e una barra luminosa verso il traguardo.
export const FIRE = ['#ffb03a', '#ff3d6e'];
const ICE = ['#a8e6ff', '#3d8bff'];
const OFF = ['#4a4d5e', '#2c2e3a'];
const WEEK = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const n = (v) => Number(v ?? 0).toLocaleString('it-IT');

// Fiamma piena con la fiammella bianca dentro (x, y = centro; s = altezza).
function flame(ctx, x, y, s, { off = false, white = false } = {}) {
  const k = s / 100; const [c1, c2] = white ? [WHITE, WHITE] : off ? OFF : FIRE;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  const g = ctx.createLinearGradient(0, -50, 0, 48); g.addColorStop(0, c1); g.addColorStop(1, c2);
  if (!off && !white) { ctx.shadowColor = 'rgba(255,70,60,0.75)'; ctx.shadowBlur = 46; }
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(0, 48); ctx.bezierCurveTo(-30, 48, -42, 26, -40, 6); ctx.bezierCurveTo(-38, -14, -24, -24, -18, -38); ctx.bezierCurveTo(-12, -26, -6, -22, -2, -20);
  ctx.bezierCurveTo(0, -34, 8, -44, 14, -50); ctx.bezierCurveTo(18, -30, 40, -18, 40, 8); ctx.bezierCurveTo(40, 32, 26, 48, 0, 48); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = white ? 'rgba(0,0,0,0.16)' : off ? 'rgba(255,255,255,0.22)' : '#ffffff'; ctx.beginPath();
  ctx.moveTo(0, 40); ctx.bezierCurveTo(-14, 40, -20, 30, -19, 20); ctx.bezierCurveTo(-18, 8, -8, 2, -4, -8); ctx.bezierCurveTo(2, 2, 18, 8, 19, 20); ctx.bezierCurveTo(20, 32, 12, 40, 0, 40); ctx.fill();
  ctx.restore();
}

// Un giorno della settimana: fatto, salvato da una protezione, oggi, perso, futuro.
function dayDot(ctx, x, y, r, state) {
  ctx.save();
  if (state === 'done' || state === 'frozen') {
    const [c1, c2] = state === 'done' ? FIRE : ICE;
    ctx.shadowColor = c2; ctx.shadowBlur = 18;
    const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = g; ctx.fill(); ctx.shadowBlur = 0;
    const gl = ctx.createLinearGradient(0, y - r, 0, y + r * 0.2); gl.addColorStop(0, dim(0.3)); gl.addColorStop(1, dim(0));
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = gl; ctx.fill();
    if (state === 'done') {
      ctx.strokeStyle = '#1a0d10'; ctx.lineWidth = r * 0.17; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(x - r * 0.38, y + r * 0.02); ctx.lineTo(x - r * 0.1, y + r * 0.3); ctx.lineTo(x + r * 0.4, y - r * 0.28); ctx.stroke();
    } else {
      ctx.restore(); ctx.save(); ctx.globalAlpha = 0.9; topicIcon(ctx, 'snow', x, y, r * 1.15); ctx.restore(); ctx.save();
    }
  } else if (state === 'today') {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = dim(0.04); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r - r * 0.08, -Math.PI / 2, Math.PI * 1.25); ctx.strokeStyle = FIRE[1]; ctx.lineWidth = r * 0.14; ctx.lineCap = 'round';
    ctx.shadowColor = FIRE[1]; ctx.shadowBlur = 14; ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = state === 'missed' ? 'rgba(255,255,255,0.035)' : dim(0.07); ctx.fill();
    if (state === 'missed') { ctx.strokeStyle = dim(0.16); ctx.lineWidth = r * 0.1; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - r * 0.25, y - r * 0.25); ctx.lineTo(x + r * 0.25, y + r * 0.25); ctx.moveTo(x + r * 0.25, y - r * 0.25); ctx.lineTo(x - r * 0.25, y + r * 0.25); ctx.stroke(); }
  }
  ctx.restore();
}

function weekRow(ctx, x, y, w, r, week, { labels = true, font = 24 } = {}) {
  const step = (w - 2 * r) / 6;
  week.forEach((d, i) => {
    const cx = x + r + i * step;
    dayDot(ctx, cx, y + r, r, d.state);
    if (labels) {
      ctx.fillStyle = d.today ? WHITE : dim(0.55); ctx.font = `${font}px ${d.today ? 'InterS' : 'InterM'}`; ctx.textAlign = 'center';
      ctx.fillText(WEEK[i], cx, y + 2 * r + font + 14); ctx.textAlign = 'left';
    }
  });
}

function widget(ctx, x, y, w, h, r = 44, { fill = '#0d0d12', edge = 0.09 } = {}) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
  rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); ctx.restore();
  rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r); ctx.strokeStyle = dim(edge); ctx.lineWidth = 1.5; ctx.stroke();
}

function warmBackground(ctx, W, H) {
  ctx.fillStyle = '#060608'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.18, -H * 0.1, 10, W * 0.18, -H * 0.1, W * 0.7);
  g.addColorStop(0, 'rgba(255,61,110,0.28)'); g.addColorStop(1, 'rgba(255,61,110,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = dim(0.04);
  for (let i = 0; i < 200; i++) ctx.fillRect((i * 9301 + 49297) % W, (i * 233280 + 1234) % H, 2, 2);
}

// Barra verso il prossimo traguardo: { have, need } in giorni.
function progress(ctx, x, y, w, h, frac, colors = FIRE) {
  rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = dim(0.07); ctx.fill();
  if (frac <= 0) return;
  const fw = Math.max(h, w * Math.min(1, frac));
  ctx.save(); ctx.shadowColor = colors[1]; ctx.shadowBlur = 26;
  const g = ctx.createLinearGradient(x, 0, x + fw, 0); g.addColorStop(0, colors[0]); g.addColorStop(1, colors[1]);
  rr(ctx, x, y, fw, h, h / 2); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  rr(ctx, x, y, fw, h / 2, h / 4); ctx.fillStyle = dim(0.2); ctx.fill();
}

// ─── Formato verticale (come la guida turistica: 720×936, qui a 1,5×) ──────
// Immagini grandi e scritte grandi: si leggono bene sia dal telefono sia dal PC.
export const VW = 1080, VH = 1404;

// Scrive un testo rimpicciolendo il carattere finché non sta in `max`.
const shrinkText = vShrink;

// Icona bianca in un quadrato colorato con il bagliore.
function iconBadge(ctx, kind, [c1, c2], x, y, s, { round = false } = {}) {
  ctx.save(); ctx.shadowColor = c2; ctx.shadowBlur = s * 0.4;
  if (round) { ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s / 2, 0, 7); } else rr(ctx, x, y, s, s, s * 0.3);
  const g = ctx.createLinearGradient(x, y, x + s, y + s); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  if (kind === 'flame') flame(ctx, x + s / 2, y + s / 2 + s * 0.02, s * 0.62, { white: true });
  else topicIcon(ctx, kind, x + s / 2, y + s / 2, s * 0.56);
}

function panel(ctx, x, y, w, h, { r = 44, fill = '#14141a', edge = 0.07 } = {}) {
  rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r); ctx.strokeStyle = dim(edge); ctx.lineWidth = 1.5; ctx.stroke();
}

function glowAt(ctx, x, y, r, rgb, a) {
  const g = ctx.createRadialGradient(x, y, 10, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
}
const rgbOf = (hex) => { const v = parseInt((hex ?? '#5865f2').slice(1), 16); return `${(v >> 16) & 255},${(v >> 8) & 255},${v & 255}`; };

// Scheda della streak (messaggi privati e /streak), verticale.
// { current, best, freezes, week, next: {days,label}|null, title, kicker?, off?, notes: [{icon, colors, text}] }
export async function streakCard({ current, best, freezes, week, next, title = null, kicker = 'STREAK', off = !current, notes = [], big = null }) {
  const W = VW, H = VH, X = 60, R = W - 60;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  warmBackground(ctx, W, H);
  if (!off) glowAt(ctx, W / 2, 250, 460, '255,61,110', 0.3);
  // la fiamma grande e i giorni
  flame(ctx, W / 2, 230, 270, { off });
  ctx.textAlign = 'center';
  ctx.fillStyle = off ? dim(0.5) : FIRE[0]; ctx.font = '34px InterS'; ctx.fillText(kicker, W / 2, 432);
  ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, big ?? `${n(current)} ${current === 1 ? 'giorno' : 'giorni'}`, R - X, 132, 70, 'MontX'), W / 2, 556);
  ctx.fillStyle = dim(0.6); ctx.fillText(shrinkText(ctx, title ?? 'La tua streak su Endless', R - X, 42, 30, 'InterM'), W / 2, 616);
  ctx.textAlign = 'left';

  // la settimana
  let y = 660;
  panel(ctx, X, y, R - X, 230);
  ctx.fillStyle = dim(0.55); ctx.font = '30px InterS'; ctx.fillText('QUESTA SETTIMANA', X + 40, y + 58);
  ctx.textAlign = 'right'; ctx.fillText(`Record ${n(best)}  ·  ${n(freezes)} ${freezes === 1 ? 'protezione' : 'protezioni'}`, R - 40, y + 58); ctx.textAlign = 'left';
  weekRow(ctx, X + 40, y + 88, R - X - 80, 40, week, { font: 30 });

  // il prossimo traguardo
  y += 260;
  panel(ctx, X, y, R - X, 170);
  ctx.fillStyle = dim(0.55); ctx.font = '30px InterS'; ctx.fillText(next ? 'PROSSIMO TRAGUARDO' : 'TRAGUARDI', X + 40, y + 56);
  if (next) { ctx.textAlign = 'right'; ctx.fillStyle = WHITE; ctx.font = '34px MontB'; ctx.fillText(`${n(Math.min(current, next.days))} / ${n(next.days)}`, R - 40, y + 58); ctx.textAlign = 'left'; }
  ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, next ? `${n(next.days)} giorni · ${next.label}` : 'Tutti raggiunti!', R - X - 80, 44, 30, 'MontB'), X + 40, y + 112);
  progress(ctx, X + 40, y + 132, R - X - 80, 18, next ? current / next.days : 1);

  // le novità di oggi (stelle, traguardi, protezioni...)
  y += 200;
  const rows = notes.slice(0, 3); const rh = 72;
  rows.forEach((r, i) => {
    const ry = y + i * (rh + 16);
    panel(ctx, X, ry, R - X, rh, { r: 30, fill: 'rgba(255,255,255,0.045)' });
    iconBadge(ctx, r.icon, r.colors ?? FIRE, X + 14, ry + 10, 52, { round: true });
    ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, r.text, R - X - 110, 34, 24, 'InterS'), X + 88, ry + 48);
  });
  return png(c);
}

// Scheda "Il mio account", verticale: tutte le statistiche, la streak in evidenza.
// d = { name, username, avatar, accent, since, badges: [{text, color}], level, into, need, xp, rank,
//       stars, starsRank, messages, voice, invites, weekXp, weekPos, daily, best, freezes, current, next }
const ACC = { gold: GOLD, blue: ['#6f7bff', '#4752e0'], green: ['#2fd5a0', '#159b74'], purple: ['#a77bff', '#7344e0'], orange: ['#ffb547', '#e2821b'], pink: ['#ff8fb1', '#e0457b'] };
export async function accountCard(d) {
  const W = VW, H = VH, X = 60, R = W - 60;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false });
  const accent = d.accent ?? BLURPLE;
  const back = d.backdrop ? await loadImage(d.backdrop).catch(() => null) : null;
  const box = (...a) => panel(ctx, ...a.slice(0, 4), { ...a[4], ...(back ? { fill: 'rgba(14,14,20,0.8)', edge: 0.12 } : {}) });
  if (back) {
    // la sua immagine (Endless Titanium), scurita: le scritte si devono leggere sempre
    const k = Math.max(W / back.width, H / back.height), bw = back.width * k, bh = back.height * k;
    ctx.drawImage(back, (W - bw) / 2, (H - bh) / 2, bw, bh);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(7,7,11,0.5)'); g.addColorStop(0.35, 'rgba(7,7,11,0.6)'); g.addColorStop(1, 'rgba(7,7,11,0.72)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (d.theme) {
    // tema: due bagliori nei colori scelti, in alto e in fondo
    glowAt(ctx, W * 0.25, 80, 640, rgbOf(d.theme[0]), 0.4);
    glowAt(ctx, W * 0.8, 260, 560, rgbOf(d.theme[1]), 0.32);
    glowAt(ctx, W / 2, H + 60, 760, rgbOf(d.theme[1]), 0.26);
  } else glowAt(ctx, W / 2, 120, 520, rgbOf(accent), 0.32);

  // ── avatar, nome e distintivi al centro
  const av = await image(d.avatar); const as = 190, ax = W / 2 - as / 2, ay = 70;
  ctx.save(); ctx.shadowColor = accent; ctx.shadowBlur = 50; ctx.beginPath(); ctx.arc(W / 2, ay + as / 2, as / 2 + 7, 0, 7); ctx.fillStyle = accent; ctx.fill(); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2, ay + as / 2, as / 2, 0, 7); ctx.clip();
  if (av) ctx.drawImage(av, ax, ay, as, as); else { ctx.fillStyle = '#20212b'; ctx.fillRect(ax, ay, as, as); }
  ctx.restore();
  ctx.textAlign = 'center'; ctx.fillStyle = WHITE;
  ctx.fillText(shrinkText(ctx, d.name, R - X - 40, 80, 46, 'MontX'), W / 2, ay + as + 92);
  ctx.fillStyle = dim(0.55); ctx.fillText(shrinkText(ctx, `@${d.username}${d.since ? `  ·  su Endless da ${d.since}` : ''}`, R - X - 40, 34, 24, 'InterM'), W / 2, ay + as + 142);
  ctx.textAlign = 'left';
  const badges = (d.badges ?? []).slice(0, 3);
  // i distintivi: il carattere si rimpicciolisce finché stanno tutti su una riga
  let bf = 30, bws, cap = 400;
  const widths = () => badges.map((b) => { ctx.font = `${bf}px InterS`; return ctx.measureText(fit(ctx, b.text, cap)).width + bf * 2.2; });
  const span = () => bws.reduce((a, b) => a + b, 0) + 14 * Math.max(0, bws.length - 1);
  bws = widths();
  while (span() > R - X && bf > 22) { bf -= 1; bws = widths(); }
  while (span() > R - X && cap > 120) { cap -= 20; bws = widths(); }
  let bx = W / 2 - span() / 2; const by = ay + as + 168, bh = bf + 24;
  badges.forEach((b, i) => {
    rr(ctx, bx, by, bws[i], bh, bh / 2); ctx.fillStyle = `${b.color}2e`; ctx.fill();
    ctx.beginPath(); ctx.arc(bx + bf * 0.9, by + bh / 2, bf * 0.27, 0, 7); ctx.fillStyle = b.color; ctx.fill();
    ctx.fillStyle = WHITE; ctx.font = `${bf}px InterS`; ctx.fillText(fit(ctx, b.text, cap), bx + bf * 1.5, by + bh / 2 + bf * 0.36); bx += bws[i] + 14;
  });

  // ── la streak
  let y = 520;
  box(X, y, R - X, 220);
  if (d.current) { rr(ctx, X + 1, y + 1, R - X - 2, 218, 43); ctx.strokeStyle = 'rgba(255,90,90,0.4)'; ctx.lineWidth = 2.5; ctx.stroke(); }
  flame(ctx, X + 105, y + 104, 140, { off: !d.current });
  const sx = X + 200;
  ctx.fillStyle = dim(0.55); ctx.font = '30px InterS'; ctx.fillText('STREAK', sx, y + 56);
  ctx.textAlign = 'right'; ctx.fillText(`Record ${n(d.best)}  ·  ${n(d.freezes)} ${d.freezes === 1 ? 'protezione' : 'protezioni'}`, R - 36, y + 56); ctx.textAlign = 'left';
  ctx.fillStyle = WHITE; ctx.font = '84px MontX'; const cur = n(d.current); ctx.fillText(cur, sx, y + 140);
  const cw = ctx.measureText(cur).width; ctx.fillStyle = dim(0.85); ctx.font = '40px MontB'; ctx.fillText(d.current === 1 ? 'giorno' : 'giorni', sx + cw + 16, y + 138);
  const goal = d.next ? `Prossimo: ${n(d.next.days)} giorni · ${d.next.label}` : 'Tutti i traguardi raggiunti!';
  progress(ctx, sx, y + 158, R - 36 - sx, 16, d.next ? d.current / d.next.days : 1);
  ctx.fillStyle = FIRE[0]; ctx.fillText(shrinkText(ctx, goal, R - 36 - sx, 28, 22, 'InterS'), sx, y + 198);

  // ── il livello
  y += 250;
  box(X, y, R - X, 200);
  ctx.fillStyle = dim(0.55); ctx.font = '30px InterS'; ctx.fillText('LIVELLO', X + 40, y + 56);
  ctx.fillStyle = WHITE; ctx.font = '96px MontX'; const lv = n(d.level); ctx.fillText(lv, X + 40, y + 148);
  pill(ctx, `#${n(d.rank)} nel server`, X + 40 + ctx.measureText(lv).width + 24, y + 96, { color: '#ffcf7a', bg: 'rgba(255,181,71,0.16)', font: '30px InterS' });
  const pct = d.need ? Math.floor((d.into / d.need) * 100) : 0;
  ctx.textAlign = 'right'; ctx.fillStyle = dim(0.55); ctx.font = '30px InterM'; ctx.fillText(`${n(d.into)} / ${n(d.need)} XP`, R - 40, y + 56);
  ctx.fillStyle = WHITE; ctx.font = '60px MontB'; ctx.fillText(`${pct}%`, R - 40, y + 140); ctx.textAlign = 'left';
  progress(ctx, X + 40, y + 166, R - X - 80, 18, d.need ? d.into / d.need : 0, ACC.orange);

  // ── le statistiche: 3 × 2 tessere grandi
  y += 230;
  const tiles = [
    { icon: 'star', colors: ACC.gold, value: n(d.stars), label: d.starsRank ? `Stelle · #${n(d.starsRank)}` : 'Stelle' },
    { icon: 'chat', colors: ACC.blue, value: n(d.messages), label: 'Messaggi' },
    { icon: 'mic', colors: ACC.green, value: d.voice, label: 'Vocale' },
    { icon: 'users', colors: ACC.purple, value: n(d.invites), label: 'Inviti' },
    { icon: 'bars', colors: ACC.orange, value: n(d.weekXp), label: d.weekPos ? `Settimana · #${n(d.weekPos)}` : 'XP settimana' },
    { icon: 'gift', colors: ACC.pink, value: n(d.daily), label: 'Giornaliero' },
  ];
  const gap = 20, tW = (R - X - 2 * gap) / 3, tH = (H - 50 - y - gap) / 2;
  tiles.forEach((t, i) => {
    const x = X + (i % 3) * (tW + gap), ty = y + Math.floor(i / 3) * (tH + gap);
    box(x, ty, tW, tH, { r: 36 });
    iconBadge(ctx, t.icon, t.colors, x + 22, ty + 22, 54);
    ctx.fillStyle = dim(0.65); ctx.fillText(shrinkText(ctx, t.label, tW - 104, 28, 20, 'InterS'), x + 90, ty + 59);
    ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, String(t.value), tW - 44, 64, 32, 'MontX'), x + 24, ty + tH - 30);
  });
  return png(c);
}

// Copertina verticale di un canale o pannello (come la prima immagine della guida).
// { logo, title, kicker, icon, colors, lines? }
// La mascotte di Endless (l'astronauta) nelle copertine: una posa per sezione.
// I file sono in assets/mascotte/<nome>.png, già senza sfondo.
// Cambiarlo rifà tutte le copertine (ritagli o logo nuovi).
export const COVER_LOOK = 3;
let whiteLogoP = null;
const whiteLogo = () => (whiteLogoP ??= loadImage(path.join(ASSETS, 'logo-bianco.png')).catch(() => null));
const mascots = new Map();
async function mascotImage(name) {
  if (!mascots.has(name)) mascots.set(name, loadImage(path.join(ASSETS, 'mascotte', `${name}.png`)).catch(() => null));
  return mascots.get(name);
}

export async function verticalCover({ logo, title, kicker, icon: kind = 'sparkle', colors = ['#6f7bff', '#4752e0'], lines = [], mascot = null }) {
  const W = VW, H = VH;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false, tint: rgbOf(colors[0]) });
  // tutto il blocco centrato in altezza: logo, icona grande, "Endless", #sezione e le righe
  const s = 420, blockH = 100 + 50 + s + 330 + lines.length * 60;
  const top = Math.round((H - blockH) / 2);
  const x = W / 2 - s / 2, y = top + 150;
  glowAt(ctx, W / 2, y + s / 2, 560, rgbOf(colors[1]), 0.4);
  const m = mascot ? await mascotImage(mascot) : null;
  if (m) {
    // l'astronauta al posto del riquadro, con l'icona della sezione accanto in piccolo
    const k = Math.min(620 / m.width, (s + 45) / m.height);
    const mw = m.width * k, mh = m.height * k, mx = W / 2 - mw / 2 - 20, my = y + s + 20 - mh;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 18; ctx.drawImage(m, mx, my, mw, mh); ctx.restore();
    const bs = 160, bx = Math.min(mx + mw - 70, W - 80 - bs), by = y + s - bs + 10;
    ctx.save(); ctx.shadowColor = colors[1]; ctx.shadowBlur = 60; ctx.shadowOffsetY = 10;
    rr(ctx, bx, by, bs, bs, 48); const gb = ctx.createLinearGradient(bx, by, bx + bs, by + bs); gb.addColorStop(0, colors[0]); gb.addColorStop(1, colors[1]); ctx.fillStyle = gb; ctx.fill(); ctx.restore();
    rr(ctx, bx + 1.5, by + 1.5, bs - 3, bs - 3, 46); ctx.strokeStyle = dim(0.35); ctx.lineWidth = 3; ctx.stroke();
    if (kind === 'flame') flame(ctx, bx + bs / 2, by + bs / 2 + 4, bs * 0.62, { white: true }); else topicIcon(ctx, kind, bx + bs / 2, by + bs / 2, bs * 0.56);
  } else {
  ctx.save(); ctx.shadowColor = colors[1]; ctx.shadowBlur = 110; ctx.shadowOffsetY = 20;
  rr(ctx, x, y, s, s, 120); const g = ctx.createLinearGradient(x, y, x + s, y + s); g.addColorStop(0, colors[0]); g.addColorStop(1, colors[1]); ctx.fillStyle = g; ctx.fill(); ctx.restore();
  const sh = ctx.createLinearGradient(0, y, 0, y + s * 0.6); sh.addColorStop(0, dim(0.28)); sh.addColorStop(1, dim(0));
  rr(ctx, x, y, s, s, 120); ctx.fillStyle = sh; ctx.fill();
  rr(ctx, x + 1.5, y + 1.5, s - 3, s - 3, 118); ctx.strokeStyle = dim(0.35); ctx.lineWidth = 3; ctx.stroke();
  if (kind === 'flame') flame(ctx, W / 2, y + s / 2 + 8, s * 0.62, { white: true }); else topicIcon(ctx, kind, W / 2, y + s / 2, s * 0.56);
  }
  // il logo in alto: solo il simbolo bianco, senza sfondo (se manca, l'icona del server)
  const white = await whiteLogo();
  if (white) {
    const lh = 104, lw = white.width * lh / white.height;
    ctx.drawImage(white, W / 2 - lw / 2, top - 24, lw, lh);
  } else {
    const lg = await image(logo);
    if (lg) { ctx.save(); rr(ctx, W / 2 - 50, top, 100, 100, 30); ctx.clip(); ctx.drawImage(lg, W / 2 - 50, top, 100, 100); ctx.restore(); }
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, 'Endless', W - 160, 150, 90, 'MontX'), W / 2, y + s + 170);
  ctx.fillStyle = colors[0]; ctx.fillText(shrinkText(ctx, kicker ?? `#${title}`, W - 160, 76, 44, 'MontX'), W / 2, y + s + 270);
  ctx.fillStyle = dim(0.62);
  lines.forEach((l, i) => ctx.fillText(shrinkText(ctx, l, W - 160, 42, 30, 'InterM'), W / 2, y + s + 370 + i * 60));
  ctx.textAlign = 'left';
  return png(c);
}

// Seconda immagine di un pannello, con una gerarchia chiara:
//   heading  → titolo grande colorato (es. "SCEGLI IL TICKET")
//   rows     → riquadri grandi separati con icona: SOLO le cose che hanno un pulsante sotto (le scelte)
//   facts    → informazioni: un unico blocco raggruppato, righe più piccole divise da una linea
//   tiers    → 2 rettangoli alti affiancati, per confrontare due livelli (es. Livello 1 / Livello 2)
//   steps    → fino a 3 passaggi numerati, senza riquadro
//   footer   → riga piccola in fondo
// { heading?, rows?, factsHeading?, facts?: [{ icon, colors, title?, text, tag?: { text, colors, dark? } }], stepsHeading?, steps?, footer?, colors }
export async function verticalInfo({
  rows = [], footer = null, heading = null, steps = null, stepsHeading = 'COME FUNZIONA',
  facts = null, factsHeading = null, tiers = null, colors = ['#6f7bff', '#4752e0'], factLines = 2,
}) {
  const W = VW, H = VH, X = 60, R = W - 60;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false, tint: rgbOf(colors[0]) });
  glowAt(ctx, W, H, 700, rgbOf(colors[1]), 0.3);
  const list = rows.slice(0, 6), info = (facts ?? []).slice(0, 6), steps3 = (steps ?? []).slice(0, 3);
  const gap = 26, footH = footer ? 150 : 60, stepsH = steps3.length ? 250 : 0;
  let top = heading ? 160 : 60;
  if (heading) {
    ctx.textAlign = 'center'; ctx.fillStyle = colors[0];
    ctx.font = '44px MontX';
    if (ctx.measureText(heading).width <= W - 160) ctx.fillText(shrinkText(ctx, heading, W - 160, 60, 44, 'MontX'), W / 2, 115);
    else {
      // titolo lungo: su due righe invece di tagliarlo
      ctx.font = '48px MontX';
      let lines = wrapLines(ctx, heading, W - 160);
      if (lines.length > 2) { ctx.font = '40px MontX'; lines = wrapLines(ctx, heading, W - 140); }
      const lh = lines.length > 2 ? 52 : 62;
      lines.forEach((l, k) => ctx.fillText(l, W / 2, (lines.length > 2 ? 80 : 100) + k * lh));
      top = lines.length > 2 ? 80 + lines.length * lh + 20 : 210;
    }
    ctx.textAlign = 'left';
  }
  const subHeading = (text, y) => {
    ctx.textAlign = 'center'; ctx.fillStyle = dim(0.5); ctx.font = '30px MontX'; ctx.fillText(text, W / 2, y); ctx.textAlign = 'left';
  };

  // Blocco informazioni: misura prima le righe (vanno a capo fino a 2 volte)
  const tierList = (tiers ?? []).slice(0, 2);
  const alone = !list.length && !tierList.length; // senza scelte le informazioni sono il contenuto principale: più grandi
  const fSize = alone ? 38 : 34, fLine = alone ? 50 : 44, fIcon = alone ? 84 : 64, fX = X + 30, fTx = fX + fIcon + 28, fTw = R - 30 - fTx;
  ctx.font = `${fSize}px InterM`;
  const fRows = info.map((f) => {
    const all = wrapLines(ctx, f.text ?? '', fTw); const lines = all.slice(0, factLines);
    if (all.length > factLines) lines[factLines - 1] = fit(ctx, `${lines[factLines - 1]}…`, fTw);
    // titolo: si rimpicciolisce un po', poi va a capo (mai i puntini)
    let tLines = [], tSize = fSize + 6;
    if (f.title) {
      const tagW = f.tag ? (ctx.font = `${Math.round(fSize * 0.62)}px MontB`, ctx.measureText(f.tag.text).width + 60) : 0;
      const maxW = fTw - tagW;
      for (; tSize > fSize - 6; tSize -= 2) { ctx.font = `${tSize}px MontX`; if (ctx.measureText(f.title).width <= maxW) break; }
      ctx.font = `${tSize}px MontX`;
      if (ctx.measureText(f.title).width <= maxW) tLines = [f.title];
      else { tSize = fSize + 2; ctx.font = `${tSize}px MontX`; tLines = wrapLines(ctx, f.title, maxW); }
      ctx.font = `${fSize}px InterM`;
    }
    const tH = f.title ? fSize + 22 + (tLines.length - 1) * (tSize + 8) : 0;
    return { ...f, lines, tH, tLines, tSize, h: Math.max(fIcon + 36, tH + lines.length * fLine + (f.title ? 64 : 40)) };
  });
  const fHead = info.length && factsHeading ? 70 : 0;
  let factsH = info.length ? fHead + fRows.reduce((t, r) => t + r.h, 0) + 20 : 0;
  const avail = H - top - footH - stepsH;
  if (alone && info.length) {
    // niente scelte: le righe si allargano per riempire lo spazio
    const extra = Math.max(0, (avail - factsH) / fRows.length);
    fRows.forEach((r) => (r.h += Math.min(extra, 90)));
    factsH = fHead + fRows.reduce((t, r) => t + r.h, 0) + 20;
  }

  // Le scelte: riquadri grandi nello spazio che resta
  const rowsArea = avail - (factsH ? factsH + 30 : 0);
  const rh = list.length ? Math.min(320, (rowsArea - gap * (list.length - 1)) / list.length) : 0;
  const tierH = tierList.length ? Math.min(700, rowsArea) : 0;
  const main = list.length || tierList.length;
  const used = list.length ? rh * list.length + gap * (list.length - 1) : tierH;
  // tutto il contenuto (scelte + informazioni) centrato nello spazio disponibile
  let y0 = top + Math.max(0, (avail - used - (factsH ? factsH + (main ? 30 : 0) : 0)) / 2);
  if (tierList.length) {
    // due rettangoli alti affiancati: icona, nome, numero grande, "membri" e la pillola in fondo
    const tw = (R - X - gap) / 2;
    tierList.forEach((t, i) => {
      const x = X + i * (tw + gap), y = y0, cx = x + tw / 2, [c1, c2] = t.colors ?? colors;
      if (t.highlight) { ctx.save(); ctx.shadowColor = c2; ctx.shadowBlur = 60; rr(ctx, x, y, tw, tierH, 48); ctx.fillStyle = 'rgba(22,22,30,1)'; ctx.fill(); ctx.restore(); }
      panel(ctx, x, y, tw, tierH, { r: 48, fill: 'rgba(22,22,30,0.92)', edge: t.highlight ? 0.14 : 0.07 });
      // velo colorato in alto
      ctx.save(); rr(ctx, x, y, tw, tierH, 48); ctx.clip();
      const v = ctx.createLinearGradient(0, y, 0, y + tierH * 0.6);
      const [r1, g1, b1] = rgbOf(c1).split(','); v.addColorStop(0, `rgba(${r1},${g1},${b1},0.22)`); v.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
      ctx.fillStyle = v; ctx.fillRect(x, y, tw, tierH); ctx.restore();
      const k = tierH / 700; // tutto in proporzione all'altezza
      iconBadge(ctx, t.icon, [c1, c2], cx - 60 * k, y + 50 * k, 120 * k, { round: true });
      ctx.textAlign = 'center';
      ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, t.title, tw - 60, 54 * k, 30, 'MontX'), cx, y + 250 * k);
      ctx.fillStyle = dim(0.6); ctx.font = `${Math.round(34 * k)}px InterS`; ctx.fillText(t.pre ?? '', cx, y + 330 * k);
      ctx.fillStyle = c1; ctx.fillText(shrinkText(ctx, t.big, tw - 60, 120 * k, 50, 'MontX'), cx, y + 450 * k);
      ctx.fillStyle = dim(0.75); ctx.font = `${Math.round(36 * k)}px InterM`; ctx.fillText(t.post ?? '', cx, y + 505 * k);
      if (t.pill) {
        ctx.font = `${Math.round(32 * k)}px MontB`;
        const pw = Math.min(tw - 60, ctx.measureText(t.pill).width + 64 * k), ph = 64 * k, py = y + 560 * k;
        rr(ctx, cx - pw / 2, py, pw, ph, ph / 2);
        if (t.highlight) { const g = ctx.createLinearGradient(cx - pw / 2, 0, cx + pw / 2, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; } else ctx.fillStyle = dim(0.1);
        ctx.fill();
        ctx.fillStyle = t.highlight ? WHITE : dim(0.75); ctx.fillText(t.pill, cx, py + ph / 2 + 11 * k);
        if (t.note) { ctx.fillStyle = dim(0.55); ctx.fillText(shrinkText(ctx, t.note, tw - 60, 30 * k, 20, 'InterM'), cx, py + ph + 50 * k); }
      }
      ctx.textAlign = 'left';
    });
  }
  list.forEach((r, i) => {
    const y = y0 + i * (rh + gap);
    panel(ctx, X, y, R - X, rh, { r: 48, fill: 'rgba(22,22,30,0.92)' });
    const s = 96, tx = X + 34 + s + 30, tw = R - 40 - tx;
    ctx.font = '34px InterM';
    const max = Math.max(1, Math.floor((rh - 100) / 46));
    const all = wrapLines(ctx, r.text ?? '', tw);
    const lines = all.slice(0, max);
    if (all.length > max) lines[max - 1] = fit(ctx, `${lines[max - 1]}…`, tw);
    const block = 50 + (lines.length ? 16 + lines.length * 46 : 0);
    const by = y + (rh - block) / 2;
    iconBadge(ctx, r.icon, r.colors ?? colors, X + 34, y + (rh - s) / 2, s, { round: true });
    ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, r.title, tw, 50, 34, 'MontX'), tx, by + 44);
    ctx.fillStyle = dim(0.7); ctx.font = '34px InterM';
    lines.forEach((l, k) => ctx.fillText(l, tx, by + 50 + 16 + 34 + k * 46));
  });

  if (info.length) {
    let y = y0 + used + (main ? 30 : 0);
    if (fHead) { subHeading(factsHeading, y + 40); y += fHead; }
    const bh = fRows.reduce((t, r) => t + r.h, 0);
    // un solo blocco, più scuro e senza bagliore: si legge come "informazioni", non come pulsanti
    panel(ctx, X, y, R - X, bh, { r: 40, fill: 'rgba(16,16,22,0.85)', edge: 0.05 });
    fRows.forEach((f, i) => {
      if (i) { ctx.fillStyle = dim(0.07); ctx.fillRect(fTx, y, R - 30 - fTx, 2); }
      const cy = y + f.h / 2;
      ctx.save(); ctx.globalAlpha = 0.9;
      const [c1, c2] = f.colors ?? colors; ctx.beginPath(); ctx.arc(fX + fIcon / 2, cy, fIcon / 2, 0, 7);
      const g = ctx.createLinearGradient(fX, cy - fIcon / 2, fX + fIcon, cy + fIcon / 2); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fill();
      ctx.restore();
      topicIcon(ctx, f.icon, fX + fIcon / 2, cy, fIcon * 0.56);
      // titolo (facoltativo) e testo, centrati in altezza nella riga
      const blockH = f.tH + (f.lines.length - 1) * fLine;
      let ty = cy - blockH / 2 + fSize * 0.36;
      if (f.title) {
        // etichetta facoltativa accanto al titolo (es. "PREMIUM"): una pillola colorata
        let tagW = 0;
        const tagFont = `${Math.round(fSize * 0.62)}px MontB`;
        if (f.tag) { ctx.font = tagFont; tagW = ctx.measureText(f.tag.text).width + 40; }
        ctx.font = `${f.tSize}px MontX`; ctx.fillStyle = WHITE;
        f.tLines.forEach((l, k) => ctx.fillText(l, fTx, ty + k * (f.tSize + 8)));
        const t = f.tLines[0];
        if (tagW) {
          const px = fTx + ctx.measureText(t).width + 20, ph = Math.round(fSize * 1.05), py = ty - fSize * 0.36 - ph / 2 - 4;
          const [t1, t2] = f.tag.colors ?? colors;
          const g = ctx.createLinearGradient(px, py, px + tagW, py + ph); g.addColorStop(0, t1); g.addColorStop(1, t2);
          rr(ctx, px, py, tagW, ph, ph / 2); ctx.fillStyle = g; ctx.fill();
          ctx.font = tagFont; ctx.fillStyle = f.tag.dark ? '#1a1a22' : WHITE; ctx.textAlign = 'center';
          ctx.fillText(f.tag.text, px + tagW / 2, py + ph / 2 + fSize * 0.22); ctx.textAlign = 'left';
        }
        ty += f.tH;
      }
      ctx.fillStyle = f.title ? dim(0.7) : dim(0.85); ctx.font = `${fSize}px InterM`;
      f.lines.forEach((l, k) => ctx.fillText(l, fTx, ty + k * fLine));
      y += f.h;
    });
  }

  if (stepsH) {
    // passaggi numerati: niente riquadro, solo cerchi uniti da una linea
    const sy = H - footH - stepsH + 30, n = steps3.length, step = 330;
    subHeading(stepsHeading, sy + 40);
    ctx.textAlign = 'center';
    const cy = sy + 110, x0 = W / 2 - ((n - 1) * step) / 2;
    ctx.strokeStyle = dim(0.18); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x0 + (n - 1) * step, cy); ctx.stroke();
    steps3.forEach((t, i) => {
      const cx = x0 + i * step;
      ctx.save(); ctx.shadowColor = colors[1]; ctx.shadowBlur = 30;
      ctx.beginPath(); ctx.arc(cx, cy, 38, 0, 7);
      const g = ctx.createLinearGradient(cx - 38, cy - 38, cx + 38, cy + 38); g.addColorStop(0, colors[0]); g.addColorStop(1, colors[1]);
      ctx.fillStyle = g; ctx.fill(); ctx.restore();
      ctx.fillStyle = WHITE; ctx.font = '40px MontX'; ctx.fillText(String(i + 1), cx, cy + 14);
      ctx.fillStyle = dim(0.8); ctx.fillText(shrinkText(ctx, t, step - 30, 32, 24, 'InterS'), cx, cy + 92);
    });
    ctx.textAlign = 'left';
  }
  if (footer) {
    ctx.textAlign = 'center'; ctx.fillStyle = dim(0.55); ctx.fillText(shrinkText(ctx, footer, W - 140, 34, 24, 'InterS'), W / 2, H - 70); ctx.textAlign = 'left';
  }
  return png(c);
}

// ─── Musica ───────────────────────────────────────────────────────────────

const MUSIC = ['#ff5f6d', '#c2185b'];
const clock = (sec) => {
  if (!Number.isFinite(sec) || sec <= 0) return '—';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};
export const musicClock = clock;

// La copertina del video (16:9, le miniature "hq" hanno le bande nere sopra e sotto: le tagliamo).
function drawThumb(ctx, img, x, y, w, h, r) {
  ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip();
  if (img) {
    const ir = img.width / img.height;
    let sw = img.width, sh = img.height, sx = 0, sy = 0;
    if (Math.abs(ir - 4 / 3) < 0.05) { sh = img.width * 9 / 16; sy = (img.height - sh) / 2; }
    else if (ir > w / h) { sw = img.height * (w / h); sx = (img.width - sw) / 2; } else { sh = img.width / (w / h); sy = (img.height - sh) / 2; }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, MUSIC[0]); g.addColorStop(1, MUSIC[1]);
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    topicIcon(ctx, 'music', x + w / 2, y + h / 2, h * 0.45);
  }
  ctx.restore();
  rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r); ctx.strokeStyle = dim(0.1); ctx.lineWidth = 1.5; ctx.stroke();
}

// Scheda "In riproduzione", verticale.
// { track: { title, author, duration, thumb, by }, status: 'play'|'pause'|'end', loop: 'off'|'one'|'all', next: [{ title, duration }], more, channel }
export async function musicCard({ track, status = 'play', loop = 'off', next = [], more = 0, channel = null, elapsed = 0 }) {
  const W = VW, H = VH, X = 60, R = W - 60;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { tint: rgbOf(MUSIC[0]), beam: false, grid: true });
  const img = await image(track?.thumb);
  // la copertina sfocata dietro, come un bagliore
  if (img) { ctx.save(); ctx.globalAlpha = 0.35; ctx.filter = 'blur(70px)'; ctx.drawImage(img, -100, -60, W + 200, 760); ctx.restore(); }
  else glowAt(ctx, W / 2, 330, 520, rgbOf(MUSIC[0]), 0.3);
  const fade = ctx.createLinearGradient(0, 420, 0, 900); fade.addColorStop(0, 'rgba(7,7,11,0)'); fade.addColorStop(1, 'rgba(7,7,11,1)');
  ctx.fillStyle = fade; ctx.fillRect(0, 420, W, 480);

  // in alto: stato
  const label = status === 'pause' ? 'IN PAUSA' : status === 'end' ? 'MUSICA FINITA' : 'IN RIPRODUZIONE';
  ctx.textAlign = 'center'; ctx.fillStyle = status === 'play' ? MUSIC[0] : dim(0.6); ctx.font = '34px MontX';
  ctx.fillText(label, W / 2, 96);
  if (channel) { ctx.fillStyle = dim(0.55); ctx.fillText(shrinkText(ctx, channel, R - X, 30, 22, 'InterS'), W / 2, 142); }
  ctx.textAlign = 'left';

  // la copertina
  const tw = 840, th = Math.round(tw * 9 / 16), ty = 172, tx = (W - tw) / 2;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20; rr(ctx, tx, ty, tw, th, 40); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
  drawThumb(ctx, img, tx, ty, tw, th, 40);
  if (status !== 'play') { rr(ctx, tx, ty, tw, th, 40); ctx.fillStyle = 'rgba(7,7,11,0.45)'; ctx.fill(); }

  // titolo, autore e durata
  let y = ty + th + 84;
  ctx.font = '56px MontX';
  const lines = wrapLines(ctx, track?.title ?? 'Niente in riproduzione', R - X).slice(0, 2);
  if (wrapLines(ctx, track?.title ?? '', R - X).length > 2) lines[1] = fit(ctx, `${lines[1]}…`, R - X);
  ctx.fillStyle = WHITE; lines.forEach((l, i) => ctx.fillText(l, X, y + i * 66));
  y += (lines.length - 1) * 66 + 56;
  ctx.fillStyle = dim(0.6); ctx.fillText(shrinkText(ctx, track?.author ?? '', R - X, 36, 26, 'InterM'), X, y);

  // barra: a che punto è (la scheda si ridisegna quando cambia qualcosa)
  y += 50;
  const dur = Number(track?.duration) || 0;
  progress(ctx, X, y, R - X, 14, status === 'end' ? 1 : dur ? Math.min(1, elapsed / dur) : 0, MUSIC);
  ctx.fillStyle = dim(0.55); ctx.font = '30px InterS';
  ctx.fillText(clock(Math.max(0.001, elapsed)).replace('—', '0:00'), X, y + 58);
  ctx.textAlign = 'right'; ctx.fillText(clock(dur), R, y + 58); ctx.textAlign = 'left';

  // pillole: chi l'ha chiesta e se ripete
  let px = X; const py = y + 90;
  if (track?.by) px += pill(ctx, `Chiesta da ${track.by}`, px, py, { color: dim(0.8), bg: dim(0.07), font: '28px InterS' }) + 14;
  if (loop !== 'off') pill(ctx, loop === 'one' ? 'Ripete questa canzone' : 'Ripete la coda', px, py, { color: MUSIC[0], bg: 'rgba(255,95,109,0.14)', font: '28px InterS' });

  // prossime in coda
  const list = next.slice(0, 3);
  const qy = H - 50 - (list.length ? list.length * 72 + 76 : 90);
  panel(ctx, X, qy, R - X, H - 50 - qy, { r: 40, fill: 'rgba(16,16,22,0.85)', edge: 0.05 });
  ctx.fillStyle = dim(0.5); ctx.font = '28px MontX';
  ctx.fillText(list.length ? `PROSSIME${more ? ` · +${more}` : ''}` : 'CODA VUOTA', X + 36, qy + 50);
  if (!list.length) { ctx.fillStyle = dim(0.5); ctx.font = '28px InterM'; ctx.textAlign = 'right'; ctx.fillText('Aggiungi con /play', R - 36, qy + 50); ctx.textAlign = 'left'; }
  list.forEach((t, i) => {
    const ry = qy + 70 + i * 72;
    if (i) { ctx.fillStyle = dim(0.07); ctx.fillRect(X + 36, ry - 2, R - X - 72, 2); }
    ctx.fillStyle = MUSIC[0]; ctx.font = '32px MontX'; ctx.fillText(String(i + 1), X + 36, ry + 42);
    ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, fitTitle(ctx, t.title, R - X - 260), R - X - 240, 32, 26, 'InterS'), X + 90, ry + 42);
    ctx.fillStyle = dim(0.5); ctx.font = '30px InterM'; ctx.textAlign = 'right'; ctx.fillText(clock(t.duration), R - 36, ry + 42); ctx.textAlign = 'left';
  });
  return png(c);
}
function fitTitle(ctx, text, max) { ctx.font = '32px InterS'; return fit(ctx, text ?? '', max); }

// ─── Giornaliero e nuovo livello (verticali) ──────────────────────────────
const GOLD_RGB = '255,190,60';
const ORANGE = ['#ffb547', '#e2821b'];

// Testo centrato con una stella disegnata subito dopo (es. "+238 ★").
function centerWithStar(ctx, text, cx, y, size, family, colors) {
  ctx.font = `${size}px ${family}`;
  const tw = ctx.measureText(text).width, ss = size * 0.78, gap = size * 0.14;
  const left = cx - (tw + gap + ss) / 2;
  const g = ctx.createLinearGradient(0, y - size, 0, y); g.addColorStop(0, colors[0]); g.addColorStop(1, colors[1]);
  ctx.save(); ctx.shadowColor = `rgba(${GOLD_RGB},0.45)`; ctx.shadowBlur = 40;
  ctx.fillStyle = g; ctx.textAlign = 'left'; ctx.fillText(text, left, y); ctx.restore();
  topicIcon(ctx, 'star', left + tw + gap + ss / 2, y - size * 0.36, ss, colors[0]);
}

// Un giorno della serie del giornaliero: moneta piena se fatto, vuota se no.
function dailyCoin(ctx, x, y, r, n, state) {
  ctx.save();
  if (state === 'done') {
    ctx.shadowColor = GOLD[1]; ctx.shadowBlur = 22;
    const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, GOLD[0]); g.addColorStop(1, GOLD[1]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = g; ctx.fill(); ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, 7); ctx.strokeStyle = 'rgba(120,70,0,0.35)'; ctx.lineWidth = r * 0.07; ctx.stroke();
    ctx.fillStyle = '#5a3500';
  } else {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = dim(0.06); ctx.fill();
    ctx.strokeStyle = state === 'next' ? `rgba(${GOLD_RGB},0.8)` : dim(0.12); ctx.lineWidth = r * 0.08;
    if (state === 'next') { ctx.setLineDash([r * 0.22, r * 0.16]); }
    ctx.beginPath(); ctx.arc(x, y, r - r * 0.04, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = state === 'next' ? GOLD[0] : dim(0.4);
  }
  ctx.font = `${Math.round(r * 0.8)}px MontX`; ctx.textAlign = 'center'; ctx.fillText(n, x, y + r * 0.29);
  ctx.restore();
}

// Scheda del giornaliero.
// { amount, streak, streakDays, total, maxed, bonuses: [testo], done (già preso oggi) }
export async function dailyCard({ amount = 0, streak = 0, streakDays = 7, total = 0, maxed = false, bonuses = [], done = false }) {
  const W = VW, H = VH, X = 60, R = W - 60;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false, tint: GOLD_RGB });
  glowAt(ctx, W / 2, 330, 560, GOLD_RGB, done ? 0.18 : 0.32);

  // l'astronauta sdraiato sulle monete (o in relax, se l'ha già preso)
  const m = await mascotImage(done ? 'sdraio' : 'monete');
  if (m) {
    const k = Math.min(780 / m.width, 440 / m.height), mw = m.width * k, mh = m.height * k;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 18;
    ctx.drawImage(m, W / 2 - mw / 2, 520 - mh, mw, mh); ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD[0]; ctx.font = '34px InterS'; ctx.fillText(done ? 'GIORNALIERO GIÀ PRESO' : 'GIORNALIERO', W / 2, 596);
  if (done) {
    ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, 'Torna domani', R - X, 130, 70, 'MontX'), W / 2, 730);
    ctx.fillStyle = dim(0.6); ctx.font = '40px MontB'; ctx.fillText('dalle 00:00 è di nuovo pronto', W / 2, 800);
  } else {
    centerWithStar(ctx, `+${n(amount)}`, W / 2, 735, 150, 'MontX', GOLD);
    ctx.fillStyle = dim(0.7); ctx.font = '42px MontB'; ctx.textAlign = 'center'; ctx.fillText('stelle', W / 2, 800);
  }
  if (bonuses.length) pill(ctx, bonuses.join('  ·  '), W / 2, 822, { color: '#ffd77a', bg: 'rgba(255,181,71,0.16)', font: '28px InterS', align: 'center' });
  ctx.textAlign = 'left';

  // i giorni di fila
  let y = 900;
  panel(ctx, X, y, R - X, 250);
  ctx.fillStyle = dim(0.55); ctx.font = '30px InterS'; ctx.fillText('GIORNI DI FILA', X + 40, y + 58);
  ctx.textAlign = 'right'; ctx.fillStyle = WHITE; ctx.font = '34px MontB'; ctx.fillText(`${n(streak)} ${streak === 1 ? 'giorno' : 'giorni'}`, R - 40, y + 60); ctx.textAlign = 'left';
  const r = 44, step = (R - X - 80 - 2 * r) / (streakDays - 1), filled = Math.min(streak, streakDays);
  for (let i = 0; i < streakDays; i++) {
    const state = i < filled ? 'done' : i === filled ? 'next' : 'off';
    dailyCoin(ctx, X + 40 + r + i * step, y + 132, r, i === streakDays - 1 ? '×2' : String(i + 1), state);
  }
  ctx.fillStyle = maxed ? GOLD[0] : dim(0.6);
  ctx.fillText(shrinkText(ctx, maxed ? 'Serie al massimo: vale il doppio finché non salti un giorno' : `Torna ogni giorno: al ${streakDays}° di fila vale il doppio`, R - X - 80, 30, 22, 'InterS'), X + 40, y + 222);

  // quante ne hai e quando torna
  y += 280;
  const gap = 20, tw = (R - X - gap) / 2, th = H - 54 - y;
  [
    { icon: 'star', colors: GOLD, label: 'ORA HAI', value: n(total), unit: 'stelle' },
    { icon: 'clock', colors: ['#6f7bff', '#4752e0'], label: 'IL PROSSIMO', value: '00:00', unit: 'a mezzanotte' },
  ].forEach((t, i) => {
    const tx = X + i * (tw + gap);
    panel(ctx, tx, y, tw, th, { r: 36 });
    iconBadge(ctx, t.icon, t.colors, tx + 26, y + 26, 58);
    ctx.fillStyle = dim(0.6); ctx.font = '28px InterS'; ctx.fillText(t.label, tx + 102, y + 66);
    ctx.fillStyle = WHITE; const v = shrinkText(ctx, t.value, tw - 52, 64, 34, 'MontX'); ctx.fillText(v, tx + 26, y + th - 34);
    const vw = ctx.measureText(v).width; ctx.fillStyle = dim(0.6); ctx.fillText(shrinkText(ctx, t.unit, tw - 52 - vw - 14, 28, 18, 'InterS'), tx + 26 + vw + 14, y + th - 36);
  });
  return png(c);
}

// Scheda del nuovo livello.
// { name, avatar, level, bonus, unlocked: [{ name, text }], next: { name, level } | null }
export async function levelUpCard({ name, avatar, level, bonus = 0, unlocked = [], next = null }) {
  const W = VW, H = VH, X = 60, R = W - 60;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false, tint: rgbOf(ORANGE[0]) });
  const rows = [{ icon: 'star', colors: GOLD, title: `+${n(bonus)} stelle`, text: 'Il premio per il nuovo livello' },
    ...unlocked.slice(0, 2).map((u) => ({ icon: 'gift', colors: ['#ff8fb1', '#e0457b'], title: `Nuovo ruolo: ${u.name}`, text: u.text ?? 'Si vede accanto al tuo nome' }))];
  const as = 340, rowH = 128, blockH = as + 74 + 330 + rows.length * (rowH + 18) + (next ? 182 : 0);
  let y = Math.max(50, Math.round((H - blockH) / 2));

  // avatar grande con l'anello arancione
  const ay = y;
  glowAt(ctx, W / 2, ay + as / 2, 520, rgbOf(ORANGE[0]), 0.36);
  ctx.save(); ctx.shadowColor = ORANGE[1]; ctx.shadowBlur = 60;
  const ring = ctx.createLinearGradient(W / 2 - as / 2, ay, W / 2 + as / 2, ay + as); ring.addColorStop(0, ORANGE[0]); ring.addColorStop(1, ORANGE[1]);
  ctx.beginPath(); ctx.arc(W / 2, ay + as / 2, as / 2 + 12, 0, 7); ctx.fillStyle = ring; ctx.fill(); ctx.restore();
  const av = await image(avatar);
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2, ay + as / 2, as / 2, 0, 7); ctx.clip();
  ctx.fillStyle = '#20212b'; ctx.fillRect(W / 2 - as / 2, ay, as, as);
  const face = av ?? await mascotImage('account'); // senza avatar, l'astronauta
  if (face) { const k = av ? as / Math.min(face.width, face.height) : (as * 0.86) / Math.max(face.width, face.height); const fw = face.width * k, fh = face.height * k; ctx.drawImage(face, W / 2 - fw / 2, ay + as / 2 - fh / 2, fw, fh); }
  ctx.restore();
  // il bollino col trofeo sull'avatar
  const bs = 116; iconBadge(ctx, 'bars', ORANGE, W / 2 + as / 2 - bs + 20, ay + as - bs + 14, bs, { round: true });

  // LIVELLO e il numero enorme
  y = ay + as + 74;
  ctx.textAlign = 'center';
  ctx.fillStyle = ORANGE[0]; ctx.font = '36px InterS'; ctx.fillText('NUOVO LIVELLO', W / 2, y);
  ctx.save(); ctx.shadowColor = `rgba(${rgbOf(ORANGE[0])},0.5)`; ctx.shadowBlur = 50;
  const g = ctx.createLinearGradient(0, y + 20, 0, y + 210); g.addColorStop(0, '#ffe2a8'); g.addColorStop(1, ORANGE[1]);
  ctx.fillStyle = g; ctx.font = '230px MontX'; ctx.fillText(n(level), W / 2, y + 215); ctx.restore();
  ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, `${name} è salito/a di livello`, R - X - 40, 46, 28, 'MontB'), W / 2, y + 275);
  ctx.textAlign = 'left';

  // premi
  y += 330;
  rows.forEach((r) => {
    panel(ctx, X, y, R - X, rowH, { r: 36 });
    iconBadge(ctx, r.icon, r.colors, X + 28, y + 24, 80, { round: true });
    ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, r.title, R - X - 170, 42, 28, 'MontB'), X + 134, y + 62);
    ctx.fillStyle = dim(0.6); ctx.fillText(shrinkText(ctx, r.text, R - X - 170, 30, 22, 'InterS'), X + 134, y + 102);
    y += rowH + 18;
  });

  // il prossimo premio
  if (next) {
    y += 12;
    panel(ctx, X, y, R - X, 170);
    ctx.fillStyle = dim(0.55); ctx.font = '30px InterS'; ctx.fillText('PROSSIMO PREMIO', X + 40, y + 56);
    ctx.textAlign = 'right'; ctx.fillStyle = WHITE; ctx.font = '34px MontB'; ctx.fillText(`${n(level)} / ${n(next.level)}`, R - 40, y + 58); ctx.textAlign = 'left';
    ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, `${next.name} al livello ${n(next.level)}`, R - X - 80, 42, 28, 'MontB'), X + 40, y + 110);
    progress(ctx, X + 40, y + 134, R - X - 80, 18, level / next.level, ORANGE);
  }
  return png(c);
}

// ─── Compleanni, missioni e domanda del giorno (verticali) ────────────────
const INK = '#371a46'; // il contorno della mascotte, per i disegni in stile adesivo

// Coriandoli sempre uguali (stessa immagine → stesso risultato), solo dove non ci sono scritte.
function confetti(ctx, W, H, n = 70) {
  const colors = ['#ff5ea8', '#ffcf4a', '#3ddc84', '#5b8cff', '#9b7bff', '#ff8a4c'];
  let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < n; k++) {
    const x = rnd() * W, y = 60 + rnd() * (H * 0.62), w = 12 + rnd() * 16, side = Math.abs(x - W / 2) / (W / 2);
    ctx.save(); ctx.globalAlpha = 0.35 + side * 0.6; ctx.translate(x, y); ctx.rotate(rnd() * 3.1); ctx.fillStyle = colors[k % colors.length];
    if (k % 3) { rr(ctx, -w / 2, -w / 5, w, w / 2.5, 3); ctx.fill(); } else { ctx.beginPath(); ctx.arc(0, 0, w / 3, 0, 7); ctx.fill(); }
    ctx.restore();
  }
}

// { name, avatar, stars } — stars: 0 se il regalo quest'anno non c'è
export async function birthdayCard({ name, avatar, stars = 0 }) {
  const W = VW, H = VH, c = createCanvas(W, H), ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false, tint: '255,94,168' });
  glowAt(ctx, W / 2, 520, 640, '255,94,168', 0.34); glowAt(ctx, W, H, 700, '155,123,255', 0.32);
  confetti(ctx, W, H);
  // la foto, con il cappellino da festa
  const s = 420, cx = W / 2, cy = 560, av = await image(avatar);
  ctx.save(); ctx.shadowColor = '#ff5ea8'; ctx.shadowBlur = 70; ctx.beginPath(); ctx.arc(cx, cy, s / 2 + 12, 0, 7);
  const ring = ctx.createLinearGradient(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2); ring.addColorStop(0, '#ffcf4a'); ring.addColorStop(1, '#ff5ea8'); ctx.fillStyle = ring; ctx.fill(); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, s / 2, 0, 7); ctx.clip();
  if (av) ctx.drawImage(av, cx - s / 2, cy - s / 2, s, s); else { ctx.fillStyle = '#20212b'; ctx.fillRect(cx - s / 2, cy - s / 2, s, s); }
  ctx.restore();
  ctx.save(); ctx.translate(cx + 78, cy - s / 2 + 26); ctx.rotate(0.26); ctx.lineJoin = 'round';
  const cone = () => { ctx.beginPath(); ctx.moveTo(-96, 0); ctx.quadraticCurveTo(0, 34, 96, 0); ctx.lineTo(0, -216); ctx.closePath(); };
  cone(); ctx.strokeStyle = INK; ctx.lineWidth = 24; ctx.stroke(); cone(); ctx.fillStyle = '#9b7bff'; ctx.fill();
  ctx.save(); cone(); ctx.clip(); ctx.fillStyle = '#ffcf4a';
  for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-130, 24 - k * 66); ctx.lineTo(130, -40 - k * 66); ctx.lineTo(130, -66 - k * 66); ctx.lineTo(-130, -2 - k * 66); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, -220, 38, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.beginPath(); ctx.arc(0, -220, 27, 0, 7); ctx.fillStyle = '#ff5ea8'; ctx.fill();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff9ccb'; ctx.fillText(shrinkText(ctx, 'BUON COMPLEANNO', W - 160, 72, 44, 'MontX'), cx, 910);
  ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, name, W - 140, 130, 56, 'MontX'), cx, 1040);
  if (stars) centerWithStar(ctx, `+${n(stars)}`, cx, 1160, 84, 'MontX', GOLD);
  ctx.fillStyle = dim(0.7); ctx.fillText(shrinkText(ctx, stars ? 'il regalo di Endless · fate gli auguri qui sotto!' : 'Fate gli auguri qui sotto!', W - 160, 40, 28, 'InterM'), cx, stars ? 1240 : 1150);
  ctx.textAlign = 'left';
  return png(c);
}

// { date, missions: [{ icon, title, hint, have, goal, stars, done }], bonus, all, total }
export async function missionsCard({ date, missions, bonus, all, total }) {
  const W = VW, H = VH, X = 60, R = W - 60, c = createCanvas(W, H), ctx = c.getContext('2d');
  const LOOKS = [['#5ef0b0', '#1fae74'], ['#6f7bff', '#4752e0'], ['#ff8a5c', '#e0457b']];
  background(ctx, W, H, { grid: true, beam: false, tint: '94,240,176' });
  glowAt(ctx, W / 2, 40, 620, '94,240,176', 0.2); glowAt(ctx, W, H, 700, '71,82,224', 0.28);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5ef0b0'; ctx.font = '62px MontX'; ctx.fillText('LE MISSIONI DI OGGI', W / 2, 126);
  ctx.fillStyle = dim(0.55); ctx.font = '32px InterS'; ctx.fillText(date, W / 2, 180);
  ctx.textAlign = 'left';
  const h = 262, gap = 26;
  missions.forEach((m, k) => {
    const y = 224 + k * (h + gap), [c1, c2] = LOOKS[k % LOOKS.length], s = 104, tx = X + 36 + s + 32, tw = R - 40 - tx;
    panel(ctx, X, y, R - X, h, { r: 48, fill: 'rgba(22,22,30,0.92)' });
    if (m.done) { rr(ctx, X + 1.5, y + 1.5, R - X - 3, h - 3, 47); ctx.strokeStyle = c1; ctx.globalAlpha = 0.7; ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1; }
    iconBadge(ctx, m.done ? 'check' : m.icon, [c1, c2], X + 36, y + 44, s, { round: true });
    // le stelle a destra, il titolo prende lo spazio che resta
    ctx.font = '40px MontX'; const label = `+${n(m.stars)}`, lw = ctx.measureText(label).width;
    ctx.fillStyle = m.done ? c1 : GOLD[0]; ctx.fillText(label, R - 40 - 44 - lw, y + 88); topicIcon(ctx, 'star', R - 40 - 18, y + 74, 38, m.done ? c1 : GOLD[0]);
    ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, m.title, tw - lw - 80, 46, 28, 'MontX'), tx, y + 88);
    ctx.fillStyle = dim(0.6); ctx.fillText(shrinkText(ctx, m.done ? 'Fatta! Le stelle sono già tue.' : m.hint, tw, 31, 22, 'InterM'), tx, y + 136);
    const have = Math.min(m.have, m.goal), count = `${n(have)}/${n(m.goal)}`;
    ctx.font = '36px MontB'; const cw = ctx.measureText(count).width;
    progress(ctx, tx, y + 184, tw - cw - 28, 24, have / m.goal, [c1, c2]);
    ctx.fillStyle = dim(0.9); ctx.fillText(count, R - 40 - cw, y + 209);
  });
  const by = 224 + 3 * (h + gap) + 4, bh = 168;
  panel(ctx, X, by, R - X, bh, { r: 44, fill: all ? 'rgba(66,48,12,0.95)' : 'rgba(16,16,22,0.85)', edge: 0.08 });
  iconBadge(ctx, all ? 'check' : 'gift', GOLD, X + 36, by + (bh - 88) / 2, 88, { round: true });
  ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, all ? 'Tutte e tre fatte!' : 'Falle tutte e tre', 520, 44, 30, 'MontX'), X + 156, by + 76);
  ctx.fillStyle = dim(0.65); ctx.fillText(shrinkText(ctx, all ? `Oggi hai guadagnato ${n(total)} stelle` : `e vinci altre ${n(bonus)} stelle`, 620, 32, 22, 'InterM'), X + 156, by + 122);
  ctx.textAlign = 'center'; ctx.fillStyle = dim(0.5); ctx.font = '30px InterS'; ctx.fillText('Uguali per tutti · cambiano ogni notte a mezzanotte', W / 2, H - 62); ctx.textAlign = 'left';
  return png(c);
}

// { text, stars, by }
export async function questionCard({ text, stars, by }) {
  const W = VW, H = VH, c = createCanvas(W, H), ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false, tint: '111,123,255' });
  glowAt(ctx, W / 2, 360, 620, '111,123,255', 0.34); glowAt(ctx, 0, H, 640, '255,94,168', 0.2);
  const m = await mascotImage('domanda');
  if (m) { const k = Math.min(560 / m.width, 480 / m.height); ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 18; ctx.drawImage(m, W / 2 - (m.width * k) / 2, 70, m.width * k, m.height * k); ctx.restore(); }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8f98ff'; ctx.fillText(shrinkText(ctx, 'DOMANDA DEL GIORNO', W - 160, 54, 36, 'MontX'), W / 2, 636);
  // la domanda: più grande possibile, fino a 6 righe
  let size = 82, lines;
  for (;; size -= 4) { ctx.font = `${size}px MontX`; lines = wrapLines(ctx, text, W - 150); if ((lines.length * size * 1.18 <= 440 && lines.length <= 6) || size <= 40) break; }
  const lh = size * 1.18, top = 690 + (440 - lines.length * lh) / 2;
  ctx.fillStyle = WHITE; lines.slice(0, 8).forEach((l, k) => ctx.fillText(l, W / 2, top + (k + 0.8) * lh));
  // come si risponde
  panel(ctx, 60, 1160, W - 120, 150, { r: 44, fill: 'rgba(16,16,22,0.85)' });
  ctx.fillStyle = WHITE; ctx.fillText(shrinkText(ctx, 'Rispondi a questo messaggio', W - 220, 44, 30, 'MontX'), W / 2, 1222);
  ctx.fillStyle = GOLD[0]; ctx.fillText(shrinkText(ctx, stars ? `e vinci ${n(stars)} stelle, una volta a testa` : 'e di\' la tua', W - 220, 34, 24, 'InterS'), W / 2, 1276);
  if (by) { ctx.fillStyle = dim(0.45); ctx.fillText(shrinkText(ctx, `La domanda è di ${by}`, W - 200, 28, 20, 'InterM'), W / 2, 1352); }
  ctx.textAlign = 'left';
  return png(c);
}
