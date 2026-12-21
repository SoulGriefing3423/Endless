// Le due immagini della descrizione per le partnership (una sotto l'altra).
// Sopra (logo) e sotto (telefono con Sputnik) sono gli originali; la card blu in
// mezzo, che continua tra le due immagini, la ridisegniamo con cose che contano.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { png } from './season.js';
import { topicIcon } from './cards.js'; // registra anche i caratteri

const base = (n) => fileURLToPath(new URL(`../../assets/partner/base-${n}.png`, import.meta.url));
const ASTRO = fileURLToPath(new URL('../../assets/partner/astronauta.png', import.meta.url));
const BLUE = '#5a65ea'; // lo sfondo in alto è lo stesso blu della card
const CARD = '#5a65ea', WHITE = '#ffffff';
const X = 71, W = 435, R = 30; // la card degli originali
const CW = 310; // la parte della card con il testo: a destra ci sta l'astronauta

// Cosa trovi su Endless: 4 riquadri bianchi come la "pillola" dell'originale.
export const FEATURES = [
  { icon: 'dice', title: 'Minigiochi', text: 'vinci le stelle' },
  { icon: 'star', title: 'Livelli', text: 'con premi veri' },
  { icon: 'mic', title: 'Vocali tue', text: 'create al volo' },
  { icon: 'gift', title: 'Eventi', text: 'anche Nitro' },
];

const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const font = (ctx, size, family) => { ctx.font = `${size}px ${family}`; };
function fit(ctx, text, max, size, family) {
  let s = size;
  font(ctx, s, family);
  while (ctx.measureText(text).width > max && s > 10) font(ctx, --s, family);
}

// Bordo dell'onda tra y 640 e la fine dell'immagine 1: parte da dove è
// l'originale e arriva dove comincia l'onda dell'immagine 2, con la stessa pendenza.
const WAVE = { y0: 640, x0: 40, m0: 0.33, x1: 48, m1: 0.17 };
function wave(g) {
  const { y0, x0, m0, x1, m1 } = WAVE, n = 720 - y0;
  for (let y = y0; y < 720; y++) {
    const t = (y + 0.5 - y0) / n, t2 = t * t, t3 = t2 * t;
    const e = (2 * t3 - 3 * t2 + 1) * x0 + (t3 - 2 * t2 + t) * m0 * n + (-2 * t3 + 3 * t2) * x1 + (t3 - t2) * m1 * n;
    g.fillStyle = WHITE; g.fillRect(0, y, 66, 1);
    g.fillStyle = BLUE; g.fillRect(0, y, Math.floor(e), 1);
    g.globalAlpha = e - Math.floor(e); g.fillRect(Math.floor(e), y, 1, 1); g.globalAlpha = 1;
  }
}

export const VERSION = 'v9'; // cambia se cambia il disegno: il messaggio nel canale si aggiorna
export const BAR_TEXT = 'Sali a bordo con noi!';

export async function partnerArt({ since = 2022, features = FEATURES, title = 'Cosa trovi su Endless', bar = BAR_TEXT } = {}) {
  const [a, b, astro] = await Promise.all([loadImage(base(1)), loadImage(base(2)), loadImage(ASTRO)]);

  // ── immagine 1: la parte alta della card
  const c1 = createCanvas(a.width, a.height), g = c1.getContext('2d');
  g.drawImage(a, 0, 0);
  // Logo e scritta restano al centro: si toglie solo "BETA" e si ricentra
  // "discord community", che nell'originale era 7 px a destra.
  g.fillStyle = BLUE; g.fillRect(150, 231, 42, 13);
  const S = { x: 170, y: 303, w: 252, h: 29 };
  const sub = createCanvas(S.w, S.h);
  sub.getContext('2d').drawImage(a, S.x, S.y, S.w, S.h, 0, 0, S.w, S.h);
  g.fillRect(S.x, S.y, S.w, S.h); g.drawImage(sub, S.x - 7, S.y);

  // L'onda blu a sinistra: nell'originale a fine immagine rientra di qualche
  // pixel e sotto riparte più larga. La ridisegniamo perché continui liscia.
  wave(g);

  // La card resta centrata come nell'originale; il testo sta a sinistra e
  // l'astronauta appoggiato sul lato destro, un po' sopra la card.
  g.fillStyle = WHITE; g.fillRect(X, 441, W + 10, a.height - 441); // via la card vecchia
  g.fillStyle = CARD; rr(g, X, 442, W, 400, R); g.fill();

  const inX = X + 20, inW = CW - 20;
  g.fillStyle = WHITE; fit(g, title, inW, 22, 'MontX'); g.fillText(title, inX, 478);
  const th = 40, gap = 7;
  features.forEach((f, i) => {
    const y = 491 + i * (th + gap);
    g.fillStyle = WHITE; rr(g, inX, y, inW, th, th / 2); g.fill();
    const cx = inX + 5 + 15, cy = y + th / 2;
    g.fillStyle = CARD; g.beginPath(); g.arc(cx, cy, 15, 0, Math.PI * 2); g.fill();
    topicIcon(g, f.icon, cx, cy, 18, WHITE);
    const tx = cx + 25;
    g.fillStyle = CARD; fit(g, f.title, 120, 16, 'MontX'); g.fillText(f.title, tx, cy + 6);
    const tw = g.measureText(f.title).width;
    g.fillStyle = '#7f88ee'; fit(g, f.text, inX + inW - 14 - (tx + tw + 8), 13, 'MontB'); g.fillText(f.text, tx + tw + 8, cy + 5);
  });
  g.textAlign = 'center'; g.fillStyle = WHITE; fit(g, `Community italiana • dal ${since}`, inW, 16, 'MontB');
  g.fillText(`Community italiana • dal ${since}`, inX + inW / 2, 699);
  g.textAlign = 'left';

  const aw = 168, ah = Math.round(aw * astro.height / astro.width), ax = inX + inW + 4, ay = 684 - ah;
  g.save();
  g.shadowColor = 'rgba(20,24,90,0.35)'; g.shadowBlur = 14; g.shadowOffsetX = -3; g.shadowOffsetY = 5;
  g.drawImage(astro, ax, ay, aw, ah);
  g.restore();

  // ── immagine 2: la fine della card, con il messaggio per chi la vede
  const c2 = createCanvas(b.width, b.height), h = c2.getContext('2d');
  h.drawImage(b, 0, 0);
    h.fillStyle = CARD; rr(h, X, -400, W, 445, R); h.fill();
  const line = bar;
  h.textAlign = 'center'; h.fillStyle = WHITE; fit(h, line, W - 40, 25, 'MontX'); h.fillText(line, X + W / 2, 30);

  return [png(c1), png(c2)];
}

// ─── Stile nuovo (dicembre 2026): come le schede del bot, scure e verticali ──
// Due immagini: la copertina con l'astronauta e "Solo su Endless" con le cose
// che negli altri server non ci sono.
const BLUE2 = ['#6f7bff', '#4752e0'];
export const MODERN = {
  cover: { kicker: '#Atterra con stile', icon: 'sparkle', mascot: 'pianeta', colors: BLUE2, lines: ['Community italiana · dal 2022', 'Un server così non l\'hai mai visto!'] },
  info: {
    colors: BLUE2, heading: 'SOLO SU ENDLESS',
    rows: [
      { icon: 'bars', colors: BLUE2, title: 'Dashboard tua', text: 'Livello, stelle e streak sul nostro sito' },
      { icon: 'sparkle', colors: ['#a77bff', '#7344e0'], title: 'Bot su misura', text: 'Ticket, partnership e livelli in automatico' },
      { icon: 'flame', colors: ['#ffb03a', '#ff3d6e'], title: 'Streak e premi', text: 'Stelle ogni giorno e gradi da sbloccare' },
      { icon: 'lock', colors: ['#2fd5a0', '#159b74'], title: 'Club privati', text: 'Chat e vocale solo per te e i tuoi amici' },
    ],
    factsHeading: 'E IN PIÙ',
    facts: [
      { icon: 'dice', colors: ['#2fd5a0', '#159b74'], text: 'Minigiochi per vincere le stelle' },
      { icon: 'star', colors: ['#ffe08a', '#e09a1f'], text: 'Livelli con premi veri' },
      { icon: 'mic', colors: ['#7fd0ff', '#3498db'], text: 'Vocali tue, create al volo' },
      { icon: 'gift', colors: ['#ff8fb1', '#e0457b'], text: 'Eventi, anche con Nitro in palio' },
    ],
    footer: 'Ti aspettiamo a bordo!',
  },
};

export async function modernPartnerArt(guild = null) {
  const { verticalCover, verticalInfo } = await import('./cards.js');
  const logo = guild?.iconURL?.({ extension: 'png', size: 256 }) ?? null;
  return Promise.all([verticalCover({ ...MODERN.cover, logo }), verticalInfo(MODERN.info)]);
}

// ─── Dove escono ──────────────────────────────────────────────────────────
// Nel canale della descrizione: un messaggio nuovo, una volta sola (non si
// cancella né si sostituisce niente). Sul sito: /partner/1.png e /partner/2.png,
// con il numero di membri sempre aggiornato (si rifanno al massimo ogni ora).

let cache = null;
export async function partnerArtImages(guild = null) {
  cache ??= modernPartnerArt(guild);
  return cache;
}

export async function publishPartnerArt(guild, channel) {
  const { loadFile, saveFile } = await import('./db.js');
  const { AttachmentBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags } = await import('discord.js');
  const meta = JSON.parse((await loadFile('meta/partner-arte'))?.toString() || 'null');
  if (meta?.version === VERSION) return { skipped: 'già aggiornate' };
  if (!channel) return { skipped: 'canale della descrizione non trovato' };
  const [a, b] = await partnerArtImages(guild);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const payload = {
    flags: MessageFlags.IsComponentsV2,
    components: [gallery('endless-1.png'), gallery('endless-2.png')],
    files: [new AttachmentBuilder(a, { name: 'endless-1.png' }), new AttachmentBuilder(b, { name: 'endless-2.png' })],
  };
  // Il nostro messaggio di prima si modifica sul posto; se non c'è, se ne manda uno nuovo.
  const old = meta?.messageId ? await channel.messages.fetch(meta.messageId).catch(() => null) : null;
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  await saveFile('meta/partner-arte', Buffer.from(JSON.stringify({ messageId: msg.id, channel: channel.id, version: VERSION })));
  return { published: true, channel: channel.name, edited: Boolean(old) };
}
