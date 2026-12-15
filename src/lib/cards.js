// Immagini disegnate dal bot (stile scuro, vetro e luci): scheda del ban,
// copertina della prigione e intestazione del regolamento.
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
    const res = await fetch(src);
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

// ─── Scheda "Il mio ban" ──────────────────────────────────────────────────
// { name, avatar, mod, caseId, createdAt, expiresAt, rule, reason, appeal }
export async function banCard(d) {
  const W = 1200, H = 760;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  const perma = !d.expiresAt;
  const accent = perma ? '#ff4d6d' : '#7c83ff';
  background(ctx, W, H, { tint: perma ? '255,77,109' : '88,101,242' });
  const X = 130, Y = 150, CW = 940, CH = 470;
  glass(ctx, X, Y, CW, CH, 40);

  // foto con anello luminoso
  const ax = X + 60, ay = Y + 54, ar = 52;
  ctx.save(); ctx.shadowColor = accent; ctx.shadowBlur = 40; ctx.beginPath(); ctx.arc(ax + ar, ay + ar, ar + 6, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill(); ctx.restore();
  const av = await image(d.avatar);
  ctx.save(); ctx.beginPath(); ctx.arc(ax + ar, ay + ar, ar, 0, Math.PI * 2); ctx.clip();
  if (av) ctx.drawImage(av, ax, ay, ar * 2, ar * 2); else { ctx.fillStyle = '#23232f'; ctx.fill(); }
  ctx.restore();

  const caseW = d.caseId ? (ctx.font = '24px InterS', ctx.measureText(`Caso #${d.caseId}`).width + 36) : 0;
  if (d.caseId) pill(ctx, `Caso #${d.caseId}`, X + CW - 60, ay + 18, { align: 'right', color: perma ? '#ff8da1' : '#8f98ff', bg: perma ? 'rgba(255,77,109,0.15)' : 'rgba(88,101,242,0.16)' });
  const textX = ax + ar * 2 + 34;
  ctx.textAlign = 'left'; ctx.fillStyle = WHITE; ctx.font = '42px MontB';
  ctx.fillText(fit(ctx, d.name, X + CW - 80 - caseW - textX), textX, ay + 48);
  ctx.fillStyle = dim(0.55); ctx.font = '25px Inter';
  ctx.fillText(fit(ctx, `Bannato/a da ${d.mod}  ·  ${date(d.createdAt)}`, X + CW - 60 - textX), textX, ay + 90);

  ctx.save(); ctx.setLineDash([12, 10]); ctx.strokeStyle = dim(0.12); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(X + 60, Y + 190); ctx.lineTo(X + CW - 60, Y + 190); ctx.stroke(); ctx.restore();

  // tempo e barra
  const now = Date.now();
  const pct = perma ? 1 : Math.min(1, Math.max(0, (now - d.createdAt) / (d.expiresAt - d.createdAt)));
  ctx.fillStyle = dim(0.55); ctx.font = '27px Inter';
  ctx.fillText(perma ? 'Ban permanente  ·  puoi solo fare appello' : `Esci tra ${remaining(d.expiresAt - now)}  ·  ban di ${total(d.expiresAt - d.createdAt)}`, X + 60, Y + 262);
  ctx.fillStyle = WHITE; ctx.font = '58px MontB'; ctx.textAlign = 'right';
  ctx.fillText(perma ? '∞' : `${Math.floor(pct * 100)}%`, X + CW - 60, Y + 268); ctx.textAlign = 'left';
  const segs = 4, gap = 14, bw = (CW - 120 - gap * (segs - 1)) / segs;
  for (let i = 0; i < segs; i++) {
    const sx = X + 60 + i * (bw + gap), sy = Y + 300;
    rr(ctx, sx, sy, bw, 20, 10); ctx.fillStyle = dim(0.07); ctx.fill();
    glowBar(ctx, sx, sy, bw * Math.max(0, Math.min(1, pct * segs - i)), 20, accent);
  }

  // fascia bassa: regola e appello
  ctx.save(); rr(ctx, X + 1, Y + 360, CW - 2, CH - 361, [0, 0, 39, 39]); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill(); ctx.restore();
  ctx.strokeStyle = dim(0.06); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X, Y + 360); ctx.lineTo(X + CW, Y + 360); ctx.stroke();
  const col = (x, a, b, max) => {
    ctx.fillStyle = WHITE; ctx.font = '29px InterS'; ctx.fillText(fit(ctx, a, max), x, Y + 410);
    ctx.fillStyle = dim(0.45); ctx.font = '23px Inter'; ctx.fillText(fit(ctx, b, max), x, Y + 444);
  };
  const motivo = d.rule ? `${d.rule.code} · ${d.rule.title}` : (d.reason ?? 'Nessun motivo');
  const sotto = d.rule ? (d.reason && d.reason !== d.rule.title ? d.reason : 'Regola infranta') : 'Motivo';
  col(X + 60, motivo, sotto, 370);
  const appeal = { pending: ['In valutazione', 2], rejected: ['Rifiutato', 3] }[d.appeal] ?? ['Non inviato', 0];
  col(X + 470, appeal[0], 'Appello', 200);
  // tappe dell'appello: inviato → letto → risposta
  for (let i = 0; i < 3; i++) {
    const cx = X + CW - 84 - (2 - i) * 62, cy = Y + 418;
    const done = i < appeal[1];
    const color = d.appeal === 'rejected' && i === 2 ? '#ff4d6d' : BLURPLE;
    ctx.save();
    if (done) { ctx.shadowColor = color; ctx.shadowBlur = 18; ctx.fillStyle = color; } else ctx.fillStyle = dim(0.08);
    ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (done) {
      ctx.strokeStyle = WHITE; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath();
      if (color !== BLURPLE) { ctx.moveTo(cx - 8, cy - 8); ctx.lineTo(cx + 8, cy + 8); ctx.moveTo(cx + 8, cy - 8); ctx.lineTo(cx - 8, cy + 8); }
      else { ctx.moveTo(cx - 9, cy); ctx.lineTo(cx - 2, cy + 7); ctx.lineTo(cx + 10, cy - 7); }
      ctx.stroke();
    }
  }
  return c.toBuffer('image/png');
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
  return c.toBuffer('image/png');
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
  return c.toBuffer('image/png');
}

// ─── Banner in fondo a ogni blocco di regole ──────────────────────────────
// Immagine lunga e bassa come i banner della Guida, ma nello stile nuovo:
// l'icona dell'argomento e il nome della sezione al centro.
export const CATEGORY_COLORS = [['#6f7bff', '#4752e0'], ['#2fd5a0', '#159b74'], ['#ffb547', '#e2821b'], ['#ff6b8a', '#d9346a'], ['#a77bff', '#7344e0'], ['#8a90b8', '#3a3f5c']];
export const CATEGORY_ICONS = ['heart', 'chat', 'link', 'card', 'mic', 'shield'];

function topicIcon(ctx, kind, x, y, s) {
  ctx.save(); ctx.strokeStyle = WHITE; ctx.fillStyle = WHITE; ctx.lineWidth = s * 0.1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.translate(x, y); ctx.scale(s / 100, s / 100); ctx.lineWidth = 9;
  ctx.beginPath();
  if (kind === 'heart') {
    ctx.moveTo(0, 38); ctx.bezierCurveTo(-60, 0, -48, -46, -20, -40); ctx.bezierCurveTo(-8, -38, -2, -28, 0, -20);
    ctx.bezierCurveTo(2, -28, 8, -38, 20, -40); ctx.bezierCurveTo(48, -46, 60, 0, 0, 38); ctx.fill();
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
  } else if (kind === 'hammer') {
    ctx.rotate(-Math.PI / 4); ctx.roundRect(-30, -40, 60, 26, 6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 44); ctx.lineWidth = 13; ctx.stroke();
  } else if (kind === 'micoff') {
    ctx.roundRect(-14, -44, 28, 52, 14); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-28, -4); ctx.quadraticCurveTo(-28, 26, 0, 26); ctx.quadraticCurveTo(28, 26, 28, -4); ctx.moveTo(0, 26); ctx.lineTo(0, 42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-40, -40); ctx.lineTo(40, 40); ctx.strokeStyle = '#07070b'; ctx.lineWidth = 20; ctx.stroke();
    ctx.strokeStyle = WHITE; ctx.lineWidth = 9; ctx.stroke();
  } else if (kind === 'alert') {
    ctx.moveTo(0, -42); ctx.lineTo(44, 36); ctx.lineTo(-44, 36); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 10); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 24, 5, 0, 7); ctx.fill();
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
  return c.toBuffer('image/png');
}

export const rulesBanner = (index, name) => banner({ title: name, icon: CATEGORY_ICONS[index % CATEGORY_ICONS.length], colors: CATEGORY_COLORS[index % CATEGORY_COLORS.length], number: index + 1 });
export const loadLogo = image;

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
  return c.toBuffer('image/png');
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
  return c.toBuffer('image/png');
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
  return c.toBuffer('image/png');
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
  return c.toBuffer('image/png');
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
  return c.toBuffer('image/png');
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
function flame(ctx, x, y, s, { off = false } = {}) {
  const k = s / 100; const [c1, c2] = off ? OFF : FIRE;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  const g = ctx.createLinearGradient(0, -50, 0, 48); g.addColorStop(0, c1); g.addColorStop(1, c2);
  if (!off) { ctx.shadowColor = 'rgba(255,70,60,0.75)'; ctx.shadowBlur = 46; }
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(0, 48); ctx.bezierCurveTo(-30, 48, -42, 26, -40, 6); ctx.bezierCurveTo(-38, -14, -24, -24, -18, -38); ctx.bezierCurveTo(-12, -26, -6, -22, -2, -20);
  ctx.bezierCurveTo(0, -34, 8, -44, 14, -50); ctx.bezierCurveTo(18, -30, 40, -18, 40, 8); ctx.bezierCurveTo(40, 32, 26, 48, 0, 48); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = off ? 'rgba(255,255,255,0.22)' : '#ffffff'; ctx.beginPath();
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

// Scheda della streak (nei messaggi privati e con /streak).
// { current, best, freezes, week: [{state, today}], next: { days, label } | null, title?, note? }
export async function streakCard({ current, best, freezes, week, next, title = null }) {
  const W = 1200, H = 560;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  warmBackground(ctx, W, H);
  widget(ctx, 40, 40, W - 80, H - 80, 64);
  // a sinistra: la fiamma e i giorni
  const lx = 76, ly = 76, lw = 360, lh = H - 152;
  rr(ctx, lx, ly, lw, lh, 44); ctx.fillStyle = '#17171d'; ctx.fill();
  const off = !current;
  if (!off) { const halo = ctx.createRadialGradient(lx + lw / 2, ly + 130, 10, lx + lw / 2, ly + 130, 200); halo.addColorStop(0, 'rgba(255,61,110,0.22)'); halo.addColorStop(1, 'rgba(255,61,110,0)'); ctx.fillStyle = halo; ctx.fillRect(lx, ly, lw, lh); }
  flame(ctx, lx + lw / 2, ly + 128, 150, { off });
  ctx.textAlign = 'center';
  let size = 76; const big = `${n(current)} ${current === 1 ? 'giorno' : 'giorni'}`;
  do { ctx.font = `${size}px MontB`; size -= 2; } while (size > 40 && ctx.measureText(big).width > lw - 40);
  ctx.fillStyle = WHITE; ctx.fillText(big, lx + lw / 2, ly + 300);
  ctx.fillStyle = dim(0.55); ctx.font = '28px InterM'; ctx.fillText(title ?? 'Streak di Endless', lx + lw / 2, ly + 346);
  ctx.textAlign = 'left';
  // a destra: traguardo e settimana
  const rx = lx + lw + 44, rw = W - 76 - rx;
  if (next) {
    ctx.fillStyle = WHITE; ctx.font = '78px MontB'; const a = n(Math.min(current, next.days)); ctx.fillText(a, rx, ly + 74);
    const aw = ctx.measureText(a).width; ctx.fillStyle = dim(0.45); ctx.font = '40px InterM'; ctx.fillText(` / ${n(next.days)}`, rx + aw, ly + 74);
    ctx.textAlign = 'right'; ctx.fillStyle = FIRE[0]; ctx.font = '26px InterS'; ctx.fillText(fit(ctx, next.label, rw - aw - 190), rx + rw, ly + 70); ctx.textAlign = 'left';
    progress(ctx, rx, ly + 108, rw, 34, current / next.days);
  } else {
    ctx.fillStyle = WHITE; ctx.font = '60px MontB'; ctx.fillText('Tutti i traguardi!', rx, ly + 74);
    progress(ctx, rx, ly + 108, rw, 34, 1);
  }
  const wy = ly + 172, wh = lh - 172;
  rr(ctx, rx, wy, rw, wh, 40); ctx.fillStyle = '#17171d'; ctx.fill();
  weekRow(ctx, rx + 34, wy + 30, rw - 68, 33, week, { font: 25 });
  // record e protezioni in basso a destra della scheda
  ctx.font = '24px InterM'; ctx.fillStyle = dim(0.5);
  ctx.save(); ctx.globalAlpha = 0.6; topicIcon(ctx, 'snow', rx + 46, wy + wh - 31, 26); ctx.restore();
  ctx.fillText(`${n(freezes)} ${freezes === 1 ? 'protezione' : 'protezioni'}`, rx + 72, wy + wh - 22);
  ctx.textAlign = 'right'; ctx.fillText(`Record ${n(best)} ${best === 1 ? 'giorno' : 'giorni'}`, rx + rw - 34, wy + wh - 22); ctx.textAlign = 'left';
  return c.toBuffer('image/png');
}

// Scheda "Il mio account": tutte le statistiche, la streak in alto a destra.
// d = { name, username, avatar, accent, since, badges: [{text, color}], level, into, need, xp, rank,
//       stars, starsRank, messages, voice, invites, weekXp, weekPos, daily, best, freezes, current, week, next }
const ACC = { gold: GOLD, blue: ['#6f7bff', '#4752e0'], green: ['#2fd5a0', '#159b74'], purple: ['#a77bff', '#7344e0'], orange: ['#ffb547', '#e2821b'], pink: ['#ff8fb1', '#e0457b'] };
export async function accountCard(d) {
  const W = 1500, H = 1190;
  const c = createCanvas(W, H); const ctx = c.getContext('2d');
  background(ctx, W, H, { grid: true, beam: false });
  const glowL = ctx.createRadialGradient(W - 260, 120, 10, W - 260, 120, 520); glowL.addColorStop(0, 'rgba(255,61,110,0.20)'); glowL.addColorStop(1, 'rgba(255,61,110,0)');
  ctx.fillStyle = glowL; ctx.fillRect(0, 0, W, H);
  widget(ctx, 40, 40, W - 80, H - 80, 64, { fill: 'rgba(12,12,17,0.94)' });
  const X = 90, R = W - 90;

  // ── intestazione: avatar, nome, distintivi
  const av = await image(d.avatar); const as = 150, ay = 92;
  ctx.save(); ctx.shadowColor = d.accent ?? BLURPLE; ctx.shadowBlur = 40; ctx.beginPath(); ctx.arc(X + as / 2, ay + as / 2, as / 2 + 5, 0, 7); ctx.fillStyle = d.accent ?? BLURPLE; ctx.fill(); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.arc(X + as / 2, ay + as / 2, as / 2, 0, 7); ctx.clip();
  if (av) ctx.drawImage(av, X, ay, as, as); else { ctx.fillStyle = '#20212b'; ctx.fillRect(X, ay, as, as); }
  ctx.restore();
  const tx = X + as + 36, tw = R - 420 - tx;
  let size = 62;
  do { ctx.font = `${size}px MontX`; size -= 2; } while (size > 34 && ctx.measureText(d.name).width > tw);
  ctx.fillStyle = WHITE; ctx.fillText(fit(ctx, d.name, tw), tx, ay + 62);
  ctx.fillStyle = dim(0.5); ctx.font = '28px InterM'; ctx.fillText(fit(ctx, `@${d.username}${d.since ? `  ·  su Endless da ${d.since}` : ''}`, tw), tx, ay + 104);
  let bx = tx;
  for (const b of (d.badges ?? []).slice(0, 3)) {
    ctx.font = '22px InterS'; const t = fit(ctx, b.text, 260); const bw = ctx.measureText(t).width + 50;
    if (bx + bw > tx + tw) break;
    rr(ctx, bx, ay + 124, bw, 40, 20); ctx.fillStyle = `${b.color}26`; ctx.fill();
    ctx.beginPath(); ctx.arc(bx + 20, ay + 144, 6, 0, 7); ctx.fillStyle = b.color; ctx.fill();
    ctx.fillStyle = WHITE; ctx.fillText(t, bx + 34, ay + 152); bx += bw + 12;
  }

  // ── in alto a destra: la streak
  const sw = 380, sh = 190, sx = R - sw, sy = 80;
  rr(ctx, sx, sy, sw, sh, 40); ctx.fillStyle = '#17171d'; ctx.fill();
  if (d.current) { rr(ctx, sx + 1, sy + 1, sw - 2, sh - 2, 39); ctx.strokeStyle = 'rgba(255,90,90,0.35)'; ctx.lineWidth = 2; ctx.stroke(); }
  flame(ctx, sx + 84, sy + sh / 2 + 4, 112, { off: !d.current });
  ctx.fillStyle = dim(0.5); ctx.font = '22px InterS'; ctx.fillText('STREAK', sx + 160, sy + 58);
  ctx.fillStyle = WHITE; ctx.font = '72px MontB'; const cur = n(d.current); ctx.fillText(cur, sx + 158, sy + 126);
  const cw = ctx.measureText(cur).width; ctx.fillStyle = dim(0.8); ctx.font = '28px InterS'; ctx.fillText(d.current === 1 ? 'GIORNO' : 'GIORNI', sx + 170 + cw, sy + 124);
  ctx.fillStyle = dim(0.45); ctx.font = '21px InterM'; ctx.fillText(`Record ${n(d.best)}`, sx + 160, sy + 162);

  // ── livello
  ctx.strokeStyle = dim(0.07); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X, 310); ctx.lineTo(R, 310); ctx.stroke();
  ctx.fillStyle = dim(0.5); ctx.font = '24px InterS'; ctx.fillText('LIVELLO', X, 362);
  ctx.fillStyle = WHITE; ctx.font = '92px MontB'; const lv = n(d.level); ctx.fillText(lv, X, 456);
  const lw = ctx.measureText(lv).width;
  pill(ctx, `#${n(d.rank)} nel server`, X + lw + 26, 404, { color: '#ffcf7a', bg: 'rgba(255,181,71,0.14)', font: '24px InterS' });
  ctx.font = '46px MontB'; ctx.fillStyle = WHITE; ctx.textAlign = 'right';
  const pct = d.need ? Math.floor((d.into / d.need) * 100) : 0;
  ctx.fillText(`${pct}%`, R, 452);
  ctx.font = '30px InterM'; ctx.fillStyle = dim(0.5); ctx.fillText(`${n(d.into)} / ${n(d.need)} XP per il ${n(d.level + 1)}`, R, 392); ctx.textAlign = 'left';
  progress(ctx, X, 486, R - X, 30, d.need ? d.into / d.need : 0, ACC.orange);

  // ── le statistiche, a tessere
  const tiles = [
    { icon: 'star', colors: ACC.gold, value: n(d.stars), label: 'Stelle', sub: `#${n(d.starsRank)} nel server` },
    { icon: 'chat', colors: ACC.blue, value: n(d.messages), label: 'Messaggi', sub: 'scritti in chat' },
    { icon: 'mic', colors: ACC.green, value: d.voice, label: 'Vocale', sub: 'in chiamata' },
    { icon: 'users', colors: ACC.purple, value: n(d.invites), label: 'Inviti', sub: 'ancora nel server' },
    { icon: 'bars', colors: ACC.orange, value: n(d.weekXp), label: 'XP settimana', sub: d.weekPos ? `#${n(d.weekPos)} in classifica` : 'fuori classifica' },
    { icon: 'gift', colors: ACC.pink, value: n(d.daily), label: 'Giornaliero', sub: 'giorni di fila' },
    { icon: 'flame', colors: FIRE, value: n(d.best), label: 'Record streak', sub: 'giorni di fila' },
    { icon: 'snow', colors: ICE, value: n(d.freezes), label: 'Protezioni', sub: 'salvano un giorno' },
  ];
  const gap = 24, tW = (R - X - 3 * gap) / 4, tH = 176, ty0 = 558;
  tiles.forEach((t, i) => {
    const x = X + (i % 4) * (tW + gap), y = ty0 + Math.floor(i / 4) * (tH + gap);
    rr(ctx, x, y, tW, tH, 34); ctx.fillStyle = '#16161c'; ctx.fill();
    rr(ctx, x + 0.75, y + 0.75, tW - 1.5, tH - 1.5, 34); ctx.strokeStyle = dim(0.05); ctx.lineWidth = 1.5; ctx.stroke();
    const s = 58, ix = x + 24, iy = y + 24;
    ctx.save(); ctx.shadowColor = t.colors[1]; ctx.shadowBlur = 22;
    rr(ctx, ix, iy, s, s, 18); const g = ctx.createLinearGradient(ix, iy, ix + s, iy + s); g.addColorStop(0, t.colors[0]); g.addColorStop(1, t.colors[1]); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    topicIcon(ctx, t.icon, ix + s / 2, iy + s / 2, s * 0.56);
    ctx.fillStyle = dim(0.6); ctx.font = '23px InterS'; ctx.fillText(t.label, ix + s + 16, iy + 37);
    let vs = 50;
    do { ctx.font = `${vs}px MontB`; vs -= 2; } while (vs > 28 && ctx.measureText(String(t.value)).width > tW - 48);
    ctx.fillStyle = WHITE; ctx.fillText(String(t.value), x + 24, y + 134);
    ctx.fillStyle = dim(0.4); ctx.font = '20px InterM'; ctx.fillText(fit(ctx, t.sub, tW - 48), x + 24, y + 162);
  });

  // ── la settimana della streak e il prossimo traguardo
  const by = ty0 + 2 * tH + gap + 26, bh = H - 80 - by;
  rr(ctx, X, by, R - X, bh, 36); ctx.fillStyle = '#16161c'; ctx.fill();
  weekRow(ctx, X + 36, by + 22, 640, 30, d.week, { font: 21 });
  const nx = X + 740, nw = R - 36 - nx;
  ctx.fillStyle = dim(0.5); ctx.font = '22px InterS'; ctx.fillText(d.next ? 'PROSSIMO TRAGUARDO' : 'TRAGUARDI', nx, by + 44);
  const goal = d.next ? `${n(d.next.days)} giorni · ${d.next.label}` : 'Tutti raggiunti!';
  let gs = 32;
  do { ctx.font = `${gs}px MontB`; gs -= 1; } while (gs > 22 && ctx.measureText(goal).width > nw);
  ctx.fillStyle = WHITE; ctx.fillText(fit(ctx, goal, nw), nx, by + 88);
  progress(ctx, nx, by + 108, nw, 18, d.next ? d.current / d.next.days : 1);
  return c.toBuffer('image/png');
}
