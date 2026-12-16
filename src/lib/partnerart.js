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

export const VERSION = 'v2'; // cambia se cambia il disegno: il messaggio nel canale si aggiorna
export const BAR_TEXT = 'Sali a bordo con noi!';

export async function partnerArt({ since = 2022 } = {}) {
  const [a, b, astro] = await Promise.all([loadImage(base(1)), loadImage(base(2)), loadImage(ASTRO)]);

  // ── immagine 1: la parte alta della card
  const c1 = createCanvas(a.width, a.height), g = c1.getContext('2d');
  g.drawImage(a, 0, 0);
  // Logo e scritta (senza "BETA") un po' a sinistra, a destra l'astronauta in viaggio.
  const L = { x: 150, y: 40, w: 280, h: 292 }, SHIFT = -86;
  const logo = createCanvas(L.w, L.h), lg = logo.getContext('2d');
  lg.drawImage(a, L.x, L.y, L.w, L.h, 0, 0, L.w, L.h);
  lg.fillStyle = BLUE; lg.fillRect(150 - L.x, 231 - L.y, 42, 13); // "BETA"
  g.fillStyle = BLUE; g.fillRect(L.x, L.y, L.w, L.h);
  g.drawImage(logo, L.x + SHIFT, L.y);
  const aw = 196, ah = Math.round(aw * astro.height / astro.width), ax = 360, ay = 404 - ah;
  g.fillStyle = 'rgba(90,101,234,0.22)'; g.beginPath(); g.ellipse(ax + aw * 0.55, ay + ah - 2, aw * 0.42, 7, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(astro, ax, ay, aw, ah);
  g.fillStyle = CARD; rr(g, X, 442, W, 400, R); g.fill(); // copre la card vecchia, stessa forma
  const inX = 104, inW = 369;
  g.fillStyle = WHITE; fit(g, 'Cosa trovi su Endless', inW, 24, 'MontX'); g.fillText('Cosa trovi su Endless', inX, 487);
  const tw = (inW - 12) / 2, th = 64;
  FEATURES.forEach((f, i) => {
    const x = inX + (i % 2) * (tw + 12), y = 508 + Math.floor(i / 2) * (th + 12);
    g.fillStyle = WHITE; rr(g, x, y, tw, th, th / 2); g.fill();
    const cx = x + 8 + 24, cy = y + th / 2;
    g.fillStyle = CARD; g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.fill();
    topicIcon(g, f.icon, cx, cy, 28, WHITE);
    const tx = cx + 34, tmax = x + tw - 14 - tx;
    g.fillStyle = CARD; fit(g, f.title, tmax, 18, 'MontX'); g.fillText(f.title, tx, cy - 2);
    g.fillStyle = '#7f88ee'; fit(g, f.text, tmax, 13, 'MontB'); g.fillText(f.text, tx, cy + 16);
  });
  g.textAlign = 'center'; g.fillStyle = WHITE; fit(g, `Community italiana • dal ${since}`, inW, 19, 'MontB');
  g.fillText(`Community italiana • dal ${since}`, X + W / 2, 686);

  // ── immagine 2: la fine della card, con il messaggio per chi la vede
  const c2 = createCanvas(b.width, b.height), h = c2.getContext('2d');
  h.drawImage(b, 0, 0);
  h.fillStyle = CARD; rr(h, X, -400, W, 445, R); h.fill();
  const line = BAR_TEXT;
  h.textAlign = 'center'; h.fillStyle = WHITE; fit(h, line, W - 40, 25, 'MontX'); h.fillText(line, X + W / 2, 30);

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
