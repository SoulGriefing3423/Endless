// Le due immagini della descrizione per le partnership (una sotto l'altra).
// Sopra (logo) e sotto (telefono con Sputnik) sono gli originali; la card blu in
// mezzo, che continua tra le due immagini, la ridisegniamo con cose che contano.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { topicIcon } from './cards.js'; // registra anche i caratteri

const base = (n) => fileURLToPath(new URL(`../../assets/partner/base-${n}.png`, import.meta.url));
const ASTRO = fileURLToPath(new URL('../../assets/partner/astronauta.png', import.meta.url));
const BLUE = '#5a65ea'; // lo sfondo in alto è lo stesso blu della card
const CARD = '#5a65ea', WHITE = '#ffffff';
const X = 71, W = 435, R = 30; // la card degli originali
const CW = 330; // la nostra, più stretta: a destra c'è l'astronauta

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

export const VERSION = 'v3'; // cambia se cambia il disegno: il messaggio nel canale si aggiorna
export const BAR_TEXT = 'Sali a bordo con noi!';

export async function partnerArt({ since = 2022 } = {}) {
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

  // La card si stringe e a destra, sul bianco, c'è l'astronauta in partenza.
  g.fillStyle = WHITE; g.fillRect(X, 441, W + 10, a.height - 441); // via la card vecchia
  g.fillStyle = CARD; rr(g, X, 442, CW, 400, R); g.fill();
  const aw = 150, ah = Math.round(aw * astro.height / astro.width), ax = X + CW + 6, ay = 706 - ah;
  g.fillStyle = 'rgba(90,101,234,0.16)'; g.beginPath(); g.ellipse(ax + aw * 0.55, ay + ah - 2, aw * 0.42, 6, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(astro, ax, ay, aw, ah);

  const inX = X + 20, inW = CW - 40;
  g.fillStyle = WHITE; fit(g, 'Cosa trovi su Endless', inW, 22, 'MontX'); g.fillText('Cosa trovi su Endless', inX, 478);
  const th = 40, gap = 7;
  FEATURES.forEach((f, i) => {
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
  g.fillText(`Community italiana • dal ${since}`, X + CW / 2, 699);

  // ── immagine 2: la fine della card, con il messaggio per chi la vede
  const c2 = createCanvas(b.width, b.height), h = c2.getContext('2d');
  h.drawImage(b, 0, 0);
  h.fillStyle = WHITE; h.fillRect(X, 0, W + 10, 70);
  h.fillStyle = CARD; rr(h, X, -400, CW, 445, R); h.fill();
  const line = BAR_TEXT;
  h.textAlign = 'center'; h.fillStyle = WHITE; fit(h, line, CW - 30, 23, 'MontX'); h.fillText(line, X + CW / 2, 30);

  return [c1.toBuffer('image/png'), c2.toBuffer('image/png')];
}

// ─── Dove escono ──────────────────────────────────────────────────────────
// Nel canale della descrizione: un messaggio nuovo, una volta sola (non si
// cancella né si sostituisce niente). Sul sito: /partner/1.png e /partner/2.png,
// con il numero di membri sempre aggiornato (si rifanno al massimo ogni ora).

let cache = null;
export async function partnerArtImages() {
  cache ??= partnerArt();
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
