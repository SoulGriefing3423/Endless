// Le due immagini della descrizione per le partnership (una sotto l'altra).
// Sopra (logo) e sotto (telefono con Sputnik) sono gli originali; la card blu in
// mezzo, che continua tra le due immagini, la ridisegniamo con cose che contano.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { topicIcon } from './cards.js'; // registra anche i caratteri

const base = (n) => fileURLToPath(new URL(`../../assets/partner/base-${n}.png`, import.meta.url));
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

export async function partnerArt({ members = 280, since = 2022 } = {}) {
  const [a, b] = await Promise.all([loadImage(base(1)), loadImage(base(2))]);

  // ── immagine 1: la parte alta della card
  const c1 = createCanvas(a.width, a.height), g = c1.getContext('2d');
  g.drawImage(a, 0, 0);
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
  const line = `+${members} membri ti aspettano`;
  h.textAlign = 'center'; h.fillStyle = WHITE; fit(h, line, W - 40, 25, 'MontX'); h.fillText(line, X + W / 2, 30);

  return [c1.toBuffer('image/png'), c2.toBuffer('image/png')];
}

// ─── Dove escono ──────────────────────────────────────────────────────────
// Nel canale della descrizione: un messaggio nuovo, una volta sola (non si
// cancella né si sostituisce niente). Sul sito: /partner/1.png e /partner/2.png,
// con il numero di membri sempre aggiornato (si rifanno al massimo ogni ora).

const membersOf = (guild) => Math.max(10, Math.floor((guild?.memberCount ?? 280) / 10) * 10);
let cache = { at: 0, members: 0, images: null };
export async function partnerArtImages(guild) {
  const members = membersOf(guild);
  if (!cache.images || cache.members !== members || Date.now() - cache.at > 3_600_000) {
    cache = { at: Date.now(), members, images: await partnerArt({ members }) };
  }
  return cache.images;
}

export async function publishPartnerArt(guild, channel) {
  const { loadFile, saveFile } = await import('./db.js');
  const { AttachmentBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags } = await import('discord.js');
  if ((await loadFile('meta/partner-arte'))?.toString()) return { skipped: 'già pubblicate' };
  if (!channel) return { skipped: 'canale della descrizione non trovato' };
  const [a, b] = await partnerArtImages(guild);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const msg = await channel.send({
    flags: MessageFlags.IsComponentsV2,
    components: [gallery('endless-1.png'), gallery('endless-2.png')],
    files: [new AttachmentBuilder(a, { name: 'endless-1.png' }), new AttachmentBuilder(b, { name: 'endless-2.png' })],
  });
  await saveFile('meta/partner-arte', Buffer.from(JSON.stringify({ messageId: msg.id, channel: channel.id })));
  return { published: true, channel: channel.name };
}
