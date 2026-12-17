// Shop di Endless, nello stesso identico stile di quello di prima.
// - Le immagini (copertina "Endless #shop" e le card di Plus+, Premium e
//   Titanium) sono quelle originali: il bot le ricopia una volta dal canale
//   ⭐・shop e le ripubblica con i suoi pulsanti.
// - "Acquista ora!" compra il grado con le stelle (chiede conferma prima).
// - "Vantaggi" porta a un thread per grado, con l'immagine dei vantaggi
//   disegnata nello stesso stile delle card (card bianca su sfondo blurple).
// - I vantaggi li applica il bot: più XP in chat e in vocale, più stelle dal
//   giornaliero. Chi passa a un grado più alto paga solo la differenza.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, ThreadAutoArchiveDuration,
} from 'discord.js';
import { createCanvas } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { all, get, loadFile, run, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { channelUrl, findText } from './channels.js';
import { freshChannel } from './relocate.js';
import { topicIcon } from './cards.js'; // registra anche i caratteri
import { wallet } from './economy.js';

const LAYOUT = 'v1';
const BLUE = '#5a63e1', LIGHT = '#8188e7', WHITE = '#ffffff';

// ─── Gradi ────────────────────────────────────────────────────────────────

export const items = () => getSettings('shop').items;
export const itemOf = (key) => items().find((t) => t.key === key) ?? null;
const roleRe = (t) => new RegExp(t.role, 'i');
export const tierRole = (guild, t) => guild.roles.cache.filter((r) => roleRe(t).test(r.name)).sort((a, b) => b.position - a.position).first() ?? null;

// Il grado più alto che ha (indice in items(), -1 se nessuno).
export function ownedTier(member) {
  let best = -1;
  items().forEach((t, i) => { const r = tierRole(member.guild, t); if (r && member.roles?.cache?.has(r.id)) best = i; });
  return best;
}

// Moltiplicatore dei vantaggi: kind = 'xp' oppure 'daily'.
export function shopBoost(member, kind) {
  if (!member?.guild || !member.roles?.cache) return 1;
  const i = ownedTier(member);
  return i < 0 ? 1 : 1 + (items()[i][kind] ?? 0) / 100;
}

// Quanto costa a lui (con lo sconto se ha già un grado più basso).
export function priceFor(member, key) {
  const list = items(); const i = list.findIndex((t) => t.key === key); const owned = ownedTier(member);
  if (i < 0) return { error: 'Questo grado non esiste.' };
  if (owned >= i) return { error: owned === i ? `Hai già **${list[i].name}**.` : `Hai già **${list[owned].name}**, che è più alto.` };
  const discount = owned >= 0 && getSettings('shop').upgradeDiscount ? list[owned].price : 0;
  return { item: list[i], price: list[i].price - discount, from: owned >= 0 ? list[owned] : null, discount };
}

// Compra: toglie le stelle in un colpo solo, dà il ruolo e toglie quelli più bassi.
export async function buy(member, key, { test = false } = {}) {
  const p = priceFor(member, key);
  if (p.error) return p;
  const role = tierRole(member.guild, p.item);
  if (!role) return { error: `Nel server non c'è il ruolo di ${p.item.name}.` };
  if (role.position >= member.guild.members.me.roles.highest.position) return { error: 'Il ruolo del bot deve stare più in alto di quelli dello shop: avvisa lo staff.' };
  if (test) return { ...p, test: true, balance: await stars(member.id) };
  await wallet(member.id);
  const left = await run('UPDATE economy SET stars = stars - ? WHERE user_id = ? AND stars >= ? RETURNING stars', p.price, member.id, p.price);
  if (!left) return { error: `Non hai abbastanza stelle: ne servono **${fmt(p.price)}**, ne hai **${fmt(await stars(member.id))}**.` };
  try {
    await member.roles.add(role, `Shop: ${p.item.name} comprato per ${p.price} stelle`);
  } catch (err) {
    await run('UPDATE economy SET stars = stars + ? WHERE user_id = ?', p.price, member.id); // indietro
    return { error: `Non sono riuscito a darti il ruolo, le stelle sono tornate indietro. (${err.message})` };
  }
  const lower = items().slice(0, items().indexOf(p.item)).map((t) => tierRole(member.guild, t)).filter((r) => r && member.roles.cache.has(r.id));
  if (lower.length) await member.roles.remove(lower, `Shop: passato a ${p.item.name}`).catch(() => {});
  await run('INSERT INTO shop_purchases (user_id, item, price, created_at) VALUES (?, ?, ?, ?)', member.id, p.item.key, p.price, Date.now());
  return { ...p, balance: Number(left.stars) };
}

export const fmt = (n) => Number(n ?? 0).toLocaleString('it-IT');
const stars = async (userId) => Number((await get('SELECT stars FROM economy WHERE user_id = ?', userId))?.stars ?? 0);
export const purchases = (limit = 20) => all('SELECT * FROM shop_purchases ORDER BY created_at DESC LIMIT ?', limit);

// ─── Le immagini originali ────────────────────────────────────────────────

const imageUrls = (m) => [
  ...[...(m.attachments?.values?.() ?? [])].filter((a) => /^image\//.test(a.contentType ?? '') || /\.(png|jpe?g|gif|webp)(\?|$)/i.test(a.url)).map((a) => a.url),
  ...(m.embeds ?? []).flatMap((e) => [e.image?.url ?? e.data?.image?.url, e.thumbnail?.url ?? e.data?.thumbnail?.url]).filter(Boolean),
];
const hasBuy = (m) => JSON.stringify((m.components ?? []).map((c) => c.toJSON?.() ?? c)).match(/acquista/i);

// Legge il canale di prima e salva copertina e card (una volta sola).
export async function captureOriginals(channel, botId) {
  const saved = JSON.parse((await loadFile('meta/shop-originali'))?.toString() ?? 'null');
  if (saved) return saved;
  if (!channel) return { error: 'canale ⭐・shop non trovato' };
  const msgs = [];
  let before;
  for (let n = 0; n < 3; n++) {
    const page = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    msgs.push(...page.values());
    if (page.size < 100) break;
    before = page.last().id;
  }
  const list = msgs.filter((m) => m.author?.id !== botId && imageUrls(m).length).sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const cards = list.filter(hasBuy);
  const cover = list.find((m) => !hasBuy(m) && (!cards.length || m.createdTimestamp < cards[0].createdTimestamp));
  if (!cover || cards.length < items().length) return { error: `nel canale ho trovato ${cover ? 1 : 0} copertina e ${cards.length} card (ne servono ${items().length})` };
  const out = { cover: null, items: {}, from: channel.id };
  const grab = async (m, name) => {
    const url = imageUrls(m)[0];
    const res = await fetch(url);
    if (!res.ok) throw new Error(`immagine ${name}: ${res.status}`);
    const ext = (res.headers.get('content-type') ?? '').split('/')[1]?.replace('jpeg', 'jpg') || url.match(/\.(png|jpe?g|gif|webp)/i)?.[1] || 'png';
    const file = `shop/${name}.${ext}`;
    await saveFile(file, Buffer.from(await res.arrayBuffer()));
    return file;
  };
  out.cover = await grab(cover, 'copertina');
  // le card sono in ordine di prezzo, come nel canale (Plus+, Premium, Titanium)
  const last = cards.slice(-items().length);
  for (const [i, t] of items().entries()) out.items[t.key] = await grab(last[i], t.key);
  await saveFile('meta/shop-originali', Buffer.from(JSON.stringify(out)));
  return out;
}

// ─── L'immagine dei vantaggi, nello stile delle card ─────────────────────

const VW = 1080, VH = 1404;
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
function fitFont(ctx, text, max, size, min, family) {
  let s = size;
  ctx.font = `${s}px ${family}`;
  while (ctx.measureText(text).width > max && s > min) ctx.font = `${--s}px ${family}`;
  return text;
}

export function perksFor(t, i) {
  const prev = items()[i - 1];
  return [
    { icon: 'star', title: `Ruolo ${t.name}`, text: 'Lo vedono tutti nel tuo profilo' },
    { icon: 'bars', title: `+${t.xp}% di XP`, text: 'In chat e in vocale: sali di livello prima' },
    { icon: 'coin', title: `+${t.daily}% di stelle`, text: 'Ogni giorno, quando prendi il giornaliero' },
    prev
      ? { icon: 'sparkle', title: 'Paghi la differenza', text: `Hai già ${prev.name}? Ti costa ${fmt(t.price - prev.price)} stelle` }
      : { icon: 'check', title: 'Per sempre', text: 'Lo compri una volta e non scade mai' },
  ];
}

export async function perksCard(t, i) {
  const c = createCanvas(VW, VH); const ctx = c.getContext('2d');
  ctx.fillStyle = WHITE; ctx.fillRect(0, 0, VW, VH);
  // le forme blurple negli angoli, come nelle card dello shop
  ctx.fillStyle = BLUE;
  ctx.beginPath(); ctx.moveTo(VW * 0.62, 0); ctx.lineTo(VW, 0); ctx.lineTo(VW, VH * 0.42); ctx.bezierCurveTo(VW * 0.9, VH * 0.3, VW * 0.72, VH * 0.12, VW * 0.62, 0); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, VH * 0.6); ctx.bezierCurveTo(VW * 0.2, VH * 0.72, VW * 0.42, VH * 0.86, VW * 0.5, VH); ctx.lineTo(0, VH); ctx.fill();
  // la card bianca con l'ombra morbida
  const X = 52, Y = 70, W = VW - 104, H = VH - 140;
  ctx.save(); ctx.shadowColor = 'rgba(20,24,80,0.18)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 12;
  rr(ctx, X, Y, W, H, 64); ctx.fillStyle = WHITE; ctx.fill(); ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = LIGHT; ctx.font = '46px MontX'; ctx.fillText('Vantaggi', VW / 2, Y + 120);
  ctx.fillStyle = BLUE; fitFont(ctx, t.name, W - 120, 104, 60, 'MontX'); ctx.fillText(t.name, VW / 2, Y + 235);
  ctx.textAlign = 'left';
  // le righe: icona nel cerchio blurple, titolo pesante e testo chiaro
  const rows = perksFor(t, i), top = Y + 320, step = 158, ix = X + 70, tx = ix + 140, tw = X + W - 60 - tx;
  rows.forEach((r, k) => {
    const cy = top + k * step + 60;
    ctx.fillStyle = BLUE; ctx.beginPath(); ctx.arc(ix + 54, cy, 54, 0, Math.PI * 2); ctx.fill();
    topicIcon(ctx, r.icon, ix + 54, cy, 58, WHITE);
    ctx.fillStyle = BLUE; fitFont(ctx, r.title, tw, 50, 32, 'MontX'); ctx.fillText(r.title, tx, cy - 6);
    ctx.fillStyle = LIGHT; fitFont(ctx, r.text, tw, 32, 22, 'MontB'); ctx.fillText(r.text, tx, cy + 40);
  });
  // il riquadro del prezzo, come quello delle card
  const PX = X + 60, PW = W - 120, PH = 230, PY = Y + H - PH - 60;
  ctx.save(); ctx.shadowColor = 'rgba(20,24,80,0.16)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 8;
  rr(ctx, PX, PY, PW, PH, 56); ctx.fillStyle = WHITE; ctx.fill(); ctx.restore();
  ctx.textAlign = 'center';
  const price = `Prezzo: ${t.price}`;
  ctx.fillStyle = BLUE; ctx.font = '82px MontX';
  const pw = ctx.measureText(price).width, sx = VW / 2 - 34;
  ctx.fillText(price, sx, PY + 112);
  topicIcon(ctx, 'star', sx + pw / 2 + 44, PY + 84, 64, BLUE);
  ctx.fillStyle = LIGHT; ctx.font = '40px MontX';
  ctx.fillText('Compralo con "Acquista ora!"', VW / 2, PY + 178);
  ctx.textAlign = 'left';
  return c.toBuffer('image/png');
}

// ─── Pubblicazione ────────────────────────────────────────────────────────

const findShop = (guild) => findText(guild, (n) => /・\s*shop$/i.test(n));
const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
const fileName = (path) => path.split('/').pop();

function cardRow(t, thread, guild) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`shop:buy:${t.key}`).setLabel('Acquista ora!').setStyle(ButtonStyle.Primary).setEmoji('✅'));
  if (thread) row.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, thread)).setLabel('Vantaggi').setEmoji('🪧'));
  return row;
}

// Un thread per grado, chiuso (scrive solo il bot), con l'immagine dei vantaggi.
// back: grado → link al messaggio della card, per il pulsante "Torna indietro".
async function ensureThreads(guild, channel, back = {}) {
  const s = getSettings('shop');
  const threads = {};
  for (const [i, t] of items().entries()) {
    const img = await perksCard(t, i);
    const version = createHash('sha1').update(LAYOUT + JSON.stringify(t) + JSON.stringify(perksFor(t, i)) + (back[t.key] ?? '')).digest('hex');
    const saved = s.threads[t.key];
    let thread = saved?.id ? await guild.channels.fetch(saved.id).catch(() => null) : null;
    if (thread && thread.parentId !== channel.id) thread = null; // il canale è cambiato
    const components = [gallery(`vantaggi-${t.key}.png`)];
    if (back[t.key]) components.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(back[t.key]).setLabel('Torna indietro').setEmoji('↩️')));
    const payload = { flags: MessageFlags.IsComponentsV2, components, files: [new AttachmentBuilder(img, { name: `vantaggi-${t.key}.png` })] };
    if (!thread) {
      thread = await channel.threads.create({ name: `🪧・vantaggi ${t.name}`, type: ChannelType.PublicThread, autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek, reason: 'Shop: vantaggi del grado' });
      const msg = await thread.send(payload);
      await thread.setLocked(true).catch(() => {});
      threads[t.key] = { id: thread.id, message: msg.id, version };
      continue;
    }
    if (saved.version !== version) {
      if (thread.archived) await thread.setArchived(false).catch(() => {});
      const msg = saved.message ? await thread.messages.fetch(saved.message).catch(() => null) : null;
      const sent = msg ? await msg.edit({ ...payload, attachments: [] }) : await thread.send(payload);
      threads[t.key] = { id: thread.id, message: sent.id, version };
    } else threads[t.key] = saved;
  }
  updateSettings('shop', (v) => { v.threads = threads; });
  return threads;
}

export async function publishShop(guild, { force = false } = {}) {
  // prima si ricopiano le immagini dal canale di prima (finché c'è)
  const s = getSettings('shop');
  const before = s.channel ? guild.channels.cache.get(s.channel) : findShop(guild);
  const originals = await captureOriginals(before, guild.members.me.id);
  if (originals.error) return { skipped: `immagini originali non trovate: ${originals.error}` };

  const { channel, note, cloned } = s.channel ? { channel: before } : await freshChannel(guild, 'shop', findShop);
  if (!channel) return { skipped: note ?? 'canale ⭐・shop non trovato' };
  // il "Torna indietro" dei thread porta alla card del grado (se i messaggi ci sono già)
  const backTo = (ids) => Object.fromEntries(items().map((t, i) => [t.key, ids[i + 1] ? `https://discord.com/channels/${guild.id}/${channel.id}/${ids[i + 1]}` : null]).filter(([, u]) => u));
  const oldMeta = JSON.parse((await loadFile('meta/shop-panel'))?.toString() ?? 'null');
  const threads = await ensureThreads(guild, channel, oldMeta?.channel === channel.id ? backTo(s.messages) : {});

  const files = [originals.cover, ...items().map((t) => originals.items[t.key])];
  const buffers = await Promise.all(files.map((f) => loadFile(f)));
  const payloads = [
    { flags: MessageFlags.IsComponentsV2, components: [gallery(fileName(files[0]))], files: [new AttachmentBuilder(buffers[0], { name: fileName(files[0]) })] },
    ...items().map((t, i) => {
      const thread = guild.channels.cache.get(threads[t.key]?.id) ?? (threads[t.key] ? { id: threads[t.key].id } : null);
      return {
        flags: MessageFlags.IsComponentsV2,
        components: [gallery(fileName(files[i + 1])), cardRow(t, thread, guild)],
        files: [new AttachmentBuilder(buffers[i + 1], { name: fileName(files[i + 1]) })],
      };
    }),
  ];
  const version = createHash('sha1').update(LAYOUT + JSON.stringify(payloads.map((p) => p.components.map((c) => c.toJSON())))
    + buffers.map((b) => createHash('sha1').update(b).digest('hex')).join()).digest('hex');
  const meta = JSON.parse((await loadFile('meta/shop-panel'))?.toString() ?? 'null');
  const existing = meta?.channel === channel.id
    ? (await Promise.all(s.messages.map((id) => channel.messages.fetch(id).catch(() => null)))).filter(Boolean) : [];
  if (!force && meta?.version === version && existing.length === payloads.length) return { skipped: 'già aggiornato', channel: channel.name };
  let ids;
  if (existing.length === payloads.length) {
    for (const [i, m] of existing.entries()) await m.edit({ ...payloads[i], attachments: [] });
    ids = existing.map((m) => m.id);
  } else {
    // canale nuovo (o messaggi spariti): si mandano da capo, senza cancellare nulla
    ids = [];
    for (const p of payloads) ids.push((await channel.send(p)).id);
  }
  updateSettings('shop', (v) => { v.messages = ids; v.channel = channel.id; });
  await ensureThreads(guild, channel, backTo(ids)); // ora che i messaggi ci sono, il "Torna indietro" punta a loro
  await saveFile('meta/shop-panel', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  return { published: ids.length, channel: channel.name, cloned, note };
}
