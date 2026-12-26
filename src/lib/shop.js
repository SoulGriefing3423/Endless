// Shop di Endless, nello stesso identico stile di quello di prima.
// - Le immagini (copertina "Endless #shop" e le card di Plus+, Premium e
//   Titanium) sono quelle originali: il bot le ricopia una volta dal canale
//   ⭐・shop e le ripubblica con i suoi pulsanti.
// - "Acquista ora!" compra il grado con le stelle (chiede conferma prima).
// - "Regala" fa la stessa cosa per un'altra persona, e lo annuncia in general.
// - "Vantaggi" porta a un thread per grado, con l'immagine dei vantaggi
//   disegnata nello stesso stile delle card (card bianca su sfondo blurple).
// - I vantaggi li applica il bot: più XP in chat e in vocale, più stelle dal
//   giornaliero. Chi passa a un grado più alto paga solo la differenza.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, PermissionFlagsBits, ThreadAutoArchiveDuration,
} from 'discord.js';
import { createCanvas } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';
import { all, get, loadFile, run, saveFile } from './db.js';
import { DEFAULTS, getSettings, updateSettings } from './settings.js';
import { channelUrl, findText } from './channels.js';
import { freshChannel } from './relocate.js';
import { topicIcon, verticalCover } from './cards.js'; // registra anche i caratteri
import { addStars, wallet } from './economy.js';
import { changeRoles } from './roles.js';
import { oneAtATime } from './lock.js';
import { freeBonus } from './freeperks.js';
import { backToTop } from './backtotop.js';
import { repriceCard } from './shopprice.js';
import { seasonTag } from './season.js';
import { png } from './season.js';

const LAYOUT = 'v1';
const PERKS_LAYOUT = 'v2'; // immagine dei vantaggi nei thread
const BLUE = '#5a63e1', LIGHT = '#8188e7', WHITE = '#ffffff';

// ─── Gradi ────────────────────────────────────────────────────────────────

// I campi nuovi (puntata massima, protezioni…) vengono dai valori di base anche
// se nel database c'è una lista salvata prima che esistessero.
const baseItem = (key) => DEFAULTS.shop.items.find((t) => t.key === key) ?? {};
export const items = () => getSettings('shop').items.map((t) => ({ ...baseItem(t.key), ...t }));
export const itemOf = (key) => items().find((t) => t.key === key) ?? null;
export const tierIndex = (key) => items().findIndex((t) => t.key === key);
const roleRe = (t) => new RegExp(t.role, 'i');
export const tierRole = (guild, t) => guild.roles.cache.filter((r) => roleRe(t).test(r.name)).sort((a, b) => b.position - a.position).first() ?? null;

// Il server, per i vantaggi che partono da un id (le puntate dei giochi).
let home = null;
export const setShopGuild = (guild) => { home = guild; };
export const memberOf = (userId) => home?.members.cache.get(userId) ?? null;

// Il grado più alto che ha (indice in items(), -1 se nessuno).
export function ownedTier(member) {
  if (!member?.guild || !member.roles?.cache) return -1;
  let best = -1;
  items().forEach((t, i) => { const r = tierRole(member.guild, t); if (r && member.roles.cache.has(r.id)) best = i; });
  return best;
}
export const hasTier = (member, key) => ownedTier(member) >= tierIndex(key) && tierIndex(key) >= 0;

// Il valore di un vantaggio per lui (quello del grado più alto, mai sotto la base).
export function tierPerk(member, field, base = 0) {
  const i = ownedTier(member);
  return i < 0 ? base : Math.max(base, Number(items()[i][field] ?? base));
}
// Moltiplicatore dei vantaggi: kind = 'xp' oppure 'daily'.
// (più i vantaggi gratis: supporter con l'invito nello stato e booster)
export const shopBoost = (member, kind) => 1 + (tierPerk(member, kind, 0) + freeBonus(member, kind)) / 100;
export const maxBetFor = (member, base) => tierPerk(member, 'maxBet', base);
export const chestFactor = (member) => tierPerk(member, 'chest', 1);
export const giveawayTickets = (member) => tierPerk(member, 'tickets', 1);
export const extraFreezes = (member) => tierPerk(member, 'freezes', 0);

// Quanto costa a lui (con lo sconto se ha già un grado più basso).
// currency: 'stelle' oppure 'eur'. gift: è un regalo per lui (cambia solo il testo degli errori).
export function priceFor(member, key, currency = 'stelle', gift = false) {
  const list = items(); const i = tierIndex(key); const owned = ownedTier(member);
  if (i < 0) return { error: 'Questo grado non esiste.' };
  const has = gift ? `${member} ha` : 'Hai';
  if (owned >= i) return { error: owned === i ? `${has} già **${list[i].name}**.` : `${has} già **${list[owned].name}**, che è più alto.` };
  const from = owned >= 0 ? list[owned] : null;
  const discount = from && getSettings('shop').upgradeDiscount;
  if (currency === 'eur') {
    const cents = Math.round(list[i].eur * 100) - (discount ? Math.round(from.eur * 100) : 0);
    if (!list[i].eur || cents <= 0) return { error: 'Questo grado non si compra con PayPal.' };
    return { item: list[i], cents, eur: (cents / 100).toFixed(2), from };
  }
  return { item: list[i], price: list[i].price - (discount ? from.price : 0), from, discount: discount ? from.price : 0 };
}

// Controlla che il bot possa dare tutti i ruoli fino a quel grado.
export function tierRolesUpTo(guild, key) {
  const i = tierIndex(key); const list = items();
  const top = tierRole(guild, list[i]);
  if (!top) return { error: `Nel server non c'è il ruolo di ${list[i].name}.` };
  const roles = list.slice(0, i + 1).map((t) => tierRole(guild, t)).filter(Boolean);
  if (roles.some((r) => r.position >= guild.members.me.roles.highest.position)) return { error: 'Il ruolo del bot deve stare più in alto di quelli dello shop: avvisa lo staff.' };
  return { roles };
}

// Dà il grado: il suo ruolo e quelli più bassi (i gradi si sommano), più le
// protezioni della streak in regalo. Lo usano le stelle e PayPal.
export async function grantTier(member, key, reason) {
  const t = itemOf(key); const from = ownedTier(member) >= 0 ? items()[ownedTier(member)] : null;
  const r = tierRolesUpTo(member.guild, key);
  if (r.error) return r;
  const add = r.roles.filter((role) => !member.roles.cache.has(role.id));
  await changeRoles(member, { add }, reason);
  const gift = Math.max(0, Number(t.freezes ?? 0) - Number(from?.freezes ?? 0));
  if (gift) {
    await run('INSERT INTO streaks (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', member.id);
    await run('UPDATE streaks SET freezes = freezes + ? WHERE user_id = ?', gift, member.id);
  }
  return { item: t, from, gift };
}

// Compra con le stelle: le toglie in un colpo solo, poi dà il grado (se non ci
// riesce, le stelle tornano indietro).
// Un acquisto alla volta: due clic non pagano due volte. Con `to` è un regalo:
// paga `member`, il grado va all'altra persona (e nemmeno a lei ne arrivano due insieme).
const BUSY = () => ({ error: 'Sto già facendo un acquisto: aspetta un attimo.' });
export const buy = (member, key, { to = null, ...options } = {}) => oneAtATime(`shop:${member.id}`, () => (to
  ? oneAtATime(`shop:${to.id}`, () => buyNow(member, key, { ...options, to }), BUSY)
  : buyNow(member, key, options)), BUSY);

async function buyNow(member, key, { test = false, to = null } = {}) {
  const p = priceFor(to ?? member, key, 'stelle', Boolean(to));
  if (p.error) return p;
  const check = tierRolesUpTo(member.guild, key);
  if (check.error) return check;
  if (test) return { ...p, test: true, balance: await stars(member.id) };
  await wallet(member.id);
  const left = await run('UPDATE economy SET stars = stars - ? WHERE user_id = ? AND stars >= ? RETURNING stars', p.price, member.id, p.price);
  if (!left) return { error: `Non hai abbastanza stelle: ne servono **${fmt(p.price)}**, ne hai **${fmt(await stars(member.id))}**.` };
  let g;
  try {
    g = await grantTier(to ?? member, key, to ? `Shop: ${p.item.name} regalato da ${member.user.username} per ${p.price} stelle` : `Shop: ${p.item.name} comprato per ${p.price} stelle`);
    if (g.error) throw new Error(g.error);
  } catch (err) {
    await addStars(member.id, p.price); // indietro
    return { error: `Non sono riuscito a dare il ruolo, le stelle sono tornate indietro. (${err.message})` };
  }
  await run('INSERT INTO shop_purchases (user_id, item, price, created_at, gift_from) VALUES (?, ?, ?, ?, ?)', (to ?? member).id, p.item.key, p.price, Date.now(), to ? member.id : null);
  return { ...p, gift: g.gift, balance: Number(left.stars) };
}

// Un grado regalato si annuncia in general: lo scopre così anche chi lo riceve.
export async function announceGift(guild, from, to, item) {
  const channel = findText(guild, (n) => /・general$/i.test(n)) ?? findText(guild, 'general');
  if (!channel) return false;
  const img = await verticalCover({
    logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Regalo', icon: 'gift', mascot: 'regalo', colors: ['#ff8fb1', '#e0457b'],
    lines: [`${plain(from.displayName)} ha regalato`, `${item.name} a ${plain(to.displayName)}!`],
  });
  await channel.send({ content: `🎁 ${to}, hai un regalo da ${from}: ora hai **${item.name}**!`, files: [new AttachmentBuilder(img, { name: 'regalo.png' })], allowedMentions: { users: [to.id] } });
  return true;
}
const plain = (name) => String(name).replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').trim() || 'Qualcuno';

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

// PayPal attivo (le chiavi stanno su Render): solo allora le immagini mostrano gli euro.
export const payOn = () => Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET && getSettings('shop').paypal);
const euro = (v) => `${Number(v).toFixed(2).replace('.', ',')} €`;

// Le righe dell'immagine: solo le novità del grado (i gradi si sommano).
export function perksFor(t, i) {
  const n = (v) => fmt(v);
  const ships = getSettings('ships').live; // i vantaggi sull'astronave compaiono quando il gioco apre a tutti
  const rows = [ships ? { icon: 'bars', title: `+${t.xp}% di XP, stelle e cristalli`, text: 'In chat, in vocale, dal giornaliero e con l\'astronave' }
    : { icon: 'bars', title: `+${t.xp}% di XP e di stelle`, text: 'In chat, in vocale e dal giornaliero' }];
  if (t.key === 'plus') rows.push(
    { icon: 'users', title: 'Cambia il nickname', text: 'Quando vuoi, anche con /nick' },
    { icon: 'mic', title: 'Messaggi vocali', text: 'Mandali nelle chat del server' },
    { icon: 'heart', title: 'La tua emoji', text: 'Il bot la mette quando ti taggano, con /reazione' },
    { icon: 'clock', title: '/afk, /promemoria, /playnext', text: 'Sei via, il bot ti ricorda le cose, la tua canzone prima' });
  if (t.key === 'premium') rows.push(
    { icon: 'drop', title: '3 colori esclusivi', text: ships ? 'Oro, Aurora e Rubino con /colore, e l\'astronave nera' : 'Oro, Aurora e Rubino con /colore' },
    { icon: 'chest', title: 'Forziere doppio', text: 'Quando lo apri tu vale il doppio' },
    { icon: 'lock', title: 'Vocale Premium e soundboard', text: 'La stanza ▸ Premium 💎 e i suoni del server' },
    { icon: 'sparkle', title: '/tema, /playlist, /salvastreak', text: 'Colori della scheda, playlist salvate, streak salva' });
  if (t.key === 'titanium') rows.push(
    { icon: 'sparkle', title: 'Ruolo personale', text: 'Nome e colore li scegli tu con /ruolo' },
    { icon: 'chat', title: 'Salotto e club più grande', text: 'Chat e vocale solo Titanium, 50 invitati nel club' },
    { icon: 'card', title: '/emoji e /sfondo', text: ships ? 'La tua emoji, la tua foto e l\'astronave d\'oro' : 'La tua emoji nel server e la tua foto sulla scheda' },
    { icon: 'gift', title: '/giveaway, /badge, /dj', text: 'Regala stelle, il tuo distintivo, comandi la musica' });
  if (t.maxBet) rows.push({ icon: 'dice', title: `Puntate fino a ${n(t.maxBet)}`, text: t.tickets > 1 ? `Nei giochi, e ${t.tickets} biglietti nei giveaway` : `Nei giochi del server (di base ${n(getSettings('games').maxBet)})` });
  if (t.freezes) {
    const prev = Number(items()[i - 1]?.freezes ?? 0); const more = t.freezes - prev;
    rows.push({ icon: 'snow', title: `${t.freezes} ${t.freezes === 1 ? 'protezione' : 'protezioni'} della streak in più`, text: more > 0 ? `Te ne regaliamo ${more} subito e ne tieni di più` : 'Ne tieni di più' });
  }
  if (i === 0) rows.push({ icon: 'check', title: 'Per sempre', text: 'Lo compri una volta e non scade mai' });
  return rows;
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
  ctx.fillStyle = LIGHT; ctx.font = '44px MontX'; ctx.fillText('Vantaggi', VW / 2, Y + 105);
  ctx.fillStyle = BLUE; fitFont(ctx, t.name, W - 120, 100, 60, 'MontX'); ctx.fillText(t.name, VW / 2, Y + 210);
  // "Tutto di <grado sotto>, e in più:" nella pillola chiara
  const prev = items()[i - 1];
  let top = Y + 270;
  if (prev) {
    const label = `Tutto di ${prev.name}, e in più:`;
    ctx.font = '32px MontX'; const lw = ctx.measureText(label).width + 64;
    rr(ctx, VW / 2 - lw / 2, Y + 248, lw, 58, 29); ctx.fillStyle = '#eceefd'; ctx.fill();
    ctx.fillStyle = BLUE; ctx.fillText(label, VW / 2, Y + 288);
    top = Y + 330;
  }
  ctx.textAlign = 'left';
  // il riquadro del prezzo in basso
  const PX = X + 60, PW = W - 120, PH = 214, PY = Y + H - PH - 50;
  // le righe: icona nel cerchio blurple, titolo pesante e testo chiaro
  const rows = perksFor(t, i);
  const step = Math.min(128, (PY - 24 - top) / rows.length);
  const rad = Math.min(46, step * 0.4), ix = X + 64, tx = ix + rad * 2 + 40, tw = X + W - 56 - tx;
  rows.forEach((r, k) => {
    const cy = top + k * step + step / 2;
    ctx.fillStyle = BLUE; ctx.beginPath(); ctx.arc(ix + rad, cy, rad, 0, Math.PI * 2); ctx.fill();
    topicIcon(ctx, r.icon, ix + rad, cy, rad * 1.08, WHITE);
    ctx.fillStyle = BLUE; fitFont(ctx, r.title, tw, 44, 28, 'MontX'); ctx.fillText(r.title, tx, cy - 4);
    ctx.fillStyle = LIGHT; fitFont(ctx, r.text, tw, 29, 20, 'MontB'); ctx.fillText(r.text, tx, cy + 34);
  });
  ctx.save(); ctx.shadowColor = 'rgba(20,24,80,0.16)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 8;
  rr(ctx, PX, PY, PW, PH, 56); ctx.fillStyle = WHITE; ctx.fill(); ctx.restore();
  ctx.textAlign = 'center';
  const price = `Prezzo: ${fmt(t.price)}`;
  ctx.fillStyle = BLUE; ctx.font = '74px MontX';
  const pw = ctx.measureText(price).width, sx = VW / 2 - 32;
  ctx.fillText(price, sx, PY + 92);
  topicIcon(ctx, 'star', sx + pw / 2 + 42, PY + 66, 58, BLUE);
  ctx.fillStyle = LIGHT;
  const sub = payOn() && t.eur ? `oppure ${euro(t.eur)} con PayPal, una volta sola` : 'Compralo con "Acquista ora!"';
  fitFont(ctx, sub, PW - 60, 36, 24, 'MontX'); ctx.fillText(sub, VW / 2, PY + 146);
  const note = prev ? `Hai già ${prev.name}? Paghi solo la differenza` : 'Per sempre, niente abbonamenti';
  ctx.fillStyle = '#a3a8ee'; fitFont(ctx, note, PW - 60, 28, 20, 'MontB'); ctx.fillText(note, VW / 2, PY + 188);
  ctx.textAlign = 'left';
  return png(c);
}

// ─── Pubblicazione ────────────────────────────────────────────────────────

const findShop = (guild) => findText(guild, (n) => /・\s*shop$/i.test(n));
const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
const fileName = (path) => path.split('/').pop();

function cardRow(t, thread, guild) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`shop:buy:${t.key}`).setLabel('Acquista ora!').setStyle(ButtonStyle.Primary).setEmoji('✅'),
    new ButtonBuilder().setCustomId(`shop:gift:${t.key}`).setLabel('Regala').setStyle(ButtonStyle.Secondary).setEmoji('🎁'));
  if (thread) row.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, thread)).setLabel('Vantaggi').setEmoji('🪧'));
  return row;
}

// Un thread per grado, chiuso (scrive solo il bot), con l'immagine dei vantaggi.
// back: grado → link al messaggio della card, per il pulsante "Torna indietro".
async function ensureThreads(guild, channel, back = {}) {
  const s = getSettings('shop');
  const threads = {};
  for (const [i, t] of items().entries()) {
    const version = createHash('sha1').update(seasonTag()).update(PERKS_LAYOUT + JSON.stringify(t) + JSON.stringify(perksFor(t, i)) + payOn() + (back[t.key] ?? '')).digest('hex');
    const saved = s.threads[t.key];
    let thread = saved?.id ? await guild.channels.fetch(saved.id).catch(() => null) : null;
    if (thread && thread.parentId !== channel.id) thread = null; // il canale è cambiato
    const components = [gallery(`vantaggi-${t.key}.png`)];
    if (back[t.key]) components.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(back[t.key]).setLabel('Torna indietro').setEmoji('↩️')));
    if (thread && saved.version === version) { threads[t.key] = saved; continue; }
    const payload = { flags: MessageFlags.IsComponentsV2, components, files: [new AttachmentBuilder(await perksCard(t, i), { name: `vantaggi-${t.key}.png` })] };
    if (!thread) {
      thread = await channel.threads.create({ name: `🪧・vantaggi ${t.name}`, type: ChannelType.PublicThread, autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek, reason: 'Shop: vantaggi del grado' });
      const msg = await thread.send(payload);
      await thread.setLocked(true).catch(() => {});
      threads[t.key] = { id: thread.id, message: msg.id, version };
      continue;
    }
    if (thread.archived) await thread.setArchived(false).catch(() => {});
    const msg = saved.message ? await thread.messages.fetch(saved.message).catch(() => null) : null;
    const sent = msg ? await msg.edit({ ...payload, attachments: [] }) : await thread.send(payload);
    threads[t.key] = { id: thread.id, message: sent.id, version };
  }
  updateSettings('shop', (v) => { v.threads = threads; });
  return threads;
}

// Prezzi in stelle rivisti (dicembre 2026): i gradi sono per sempre, quindi
// devono costare qualche settimana/mese di attività. Si applicano una volta sola.
const PRICES = { version: '2', plus: 15000, premium: 35000, titanium: 60000 };

export async function publishShop(guild, { force = false } = {}) {
  if ((await loadFile('meta/prezzi-gradi'))?.toString() !== PRICES.version) {
    updateSettings('shop', (v) => { v.items = v.items.map((t) => (PRICES[t.key] ? { ...t, price: PRICES[t.key] } : t)); });
    await saveFile('meta/prezzi-gradi', Buffer.from(PRICES.version));
  }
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
  const names = files.map(fileName);
  // sulle card c'è il prezzo scritto: si ridisegna con quello di adesso
  for (const [i, t] of items().entries()) {
    const r = await repriceCard(buffers[i + 1], t.price).catch((err) => { console.error(`Shop (prezzo ${t.name}):`, err.message); return null; });
    if (r?.changed) { buffers[i + 1] = r.buffer; names[i + 1] = names[i + 1].replace(/\.\w+$/, '.png'); } else console.log(`⭐ Shop: prezzo di ${t.name} non trovato sulla card, resta quello disegnato`);
  }
  const payloads = [
    { flags: MessageFlags.IsComponentsV2, components: [gallery(names[0])], files: [new AttachmentBuilder(buffers[0], { name: names[0] })] },
    ...items().map((t, i) => {
      const thread = guild.channels.cache.get(threads[t.key]?.id) ?? (threads[t.key] ? { id: threads[t.key].id } : null);
      return {
        flags: MessageFlags.IsComponentsV2,
        components: [gallery(names[i + 1]), cardRow(t, thread, guild)],
        files: [new AttachmentBuilder(buffers[i + 1], { name: names[i + 1] })],
      };
    }),
  ];
  const version = createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify(payloads.map((p) => p.components.map((c) => c.toJSON())))
    + buffers.map((b) => createHash('sha1').update(b).digest('hex')).join()).digest('hex');
  const meta = JSON.parse((await loadFile('meta/shop-panel'))?.toString() ?? 'null');
  const existing = meta?.channel === channel.id
    ? (await Promise.all(s.messages.map((id) => channel.messages.fetch(id).catch(() => null)))).filter(Boolean) : [];
  if (!force && meta?.version === version && existing.length === payloads.length) {
    await backToTop('shop', channel, s.messages);
    return { skipped: 'già aggiornato', channel: channel.name };
  }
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
  await backToTop('shop', channel, ids);
  return { published: ids.length, channel: channel.name, cloned, note };
}

// ─── Vantaggi che vivono nel server (ruoli, canali) ───────────────────────

const PERMS = {
  plus: ['ChangeNickname', 'SendVoiceMessages'], // cambiare nickname, messaggi vocali
  premium: ['UseSoundboard', 'UseExternalSounds'], // soundboard in vocale
};
const divider = (guild, word) => guild.roles.cache.find((r) => new RegExp(`^[\\s\\u2060\\u2800⁣]*${word}[\\s\\u2800⁣]*$`, 'i').test(r.name)) ?? null;
// I colori esclusivi stanno in cima ai colori (sopra a quelli del canale colori),
// i ruoli personali sotto "Ruolo Custom", come quelli che ci sono già.
export const exclusiveSpot = (guild) => divider(guild, 'Colors');
export const customSpot = (guild) => divider(guild, 'Ruolo Custom');

export const exclusiveColors = () => getSettings('shop').colors;
export const exclusiveRole = (guild, c) => guild.roles.cache.find((r) => r.name === c.name) ?? null;

// Mette un ruolo appena creato subito sotto un "divisore" (se c'è).
export async function placeUnder(role, spot) {
  if (!spot || spot.position <= 1) return;
  const target = spot.position - (role.position < spot.position ? 1 : 0);
  if (target >= role.guild.members.me.roles.highest.position) return;
  await role.setPosition(target).catch(() => {});
}

// All'avvio: permessi dei ruoli, colori esclusivi e salotto Titanium.
// Crea solo quello che manca e non tocca quello che c'è già.
export async function ensureTierPerks(guild) {
  const done = [];
  const me = guild.members.me;
  for (const [key, perms] of Object.entries(PERMS)) {
    const t = itemOf(key); const role = t && tierRole(guild, t);
    if (!role || role.position >= me.roles.highest.position) continue;
    const missing = perms.filter((p) => !role.permissions.has(p) && me.permissions.has(p));
    if (missing.length) {
      await role.setPermissions(role.permissions.add(missing), 'Shop: vantaggi del grado').then(() => done.push(`permessi ${t.name}`)).catch(() => {});
    }
  }
  // i 3 colori esclusivi
  for (const c of exclusiveColors()) {
    if (exclusiveRole(guild, c)) continue;
    const role = await guild.roles.create({ name: c.name, colors: { primaryColor: c.color }, permissions: [], hoist: false, mentionable: false, reason: 'Shop: colore esclusivo' }).catch(() => null);
    if (!role) continue;
    await placeUnder(role, exclusiveSpot(guild));
    done.push(`colore ${c.name}`);
  }
  // il salotto Titanium: chat e vocale, accanto alla vocale ▸ Premium
  const tit = tierRole(guild, itemOf('titanium') ?? {});
  if (tit) {
    const s = getSettings('shop').lounge;
    const has = (id) => id && guild.channels.cache.get(id);
    if (!has(s.voice) || !has(s.text)) {
      const premiumRole = tierRole(guild, itemOf('premium') ?? {});
      const twin = guild.channels.cache.find((c) => c.type === ChannelType.GuildVoice && /premium/i.test(c.name)) ?? null;
      const everyone = guild.roles.everyone.id;
      const base = (twin ? twin.permissionOverwrites.cache.filter((o) => o.id !== premiumRole?.id && o.id !== everyone && o.id !== me.id)
        .map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield })) : []);
      // nessun altro la vede (come la vocale Premium)
      const evDeny = twin?.permissionOverwrites.cache.get(everyone)?.deny.bitfield ?? 0n;
      base.push({ id: everyone, deny: evDeny | PermissionFlagsBits.ViewChannel });
      const lounge = { ...s };
      if (!has(s.voice)) {
        const v = await guild.channels.create({
          name: '▸ Titanium 🪨', type: ChannelType.GuildVoice, parent: twin?.parentId ?? null, reason: 'Shop: salotto Titanium',
          permissionOverwrites: [...base, { id: tit.id, allow: ['ViewChannel', 'Connect', 'Speak', 'Stream'] }, { id: me.id, allow: ['ViewChannel', 'Connect', 'ManageChannels'] }],
        }).catch(() => null);
        if (v) { if (twin) await v.setPosition(twin.position + 1).catch(() => {}); lounge.voice = v.id; done.push('vocale Titanium'); }
      }
      if (!has(s.text)) {
        const t = await guild.channels.create({
          name: '🪨・titanium-lounge', type: ChannelType.GuildText, parent: twin?.parentId ?? null, reason: 'Shop: salotto Titanium',
          topic: 'Il salotto di chi ha Endless Titanium.',
          permissionOverwrites: [...base, { id: tit.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'AttachFiles', 'EmbedLinks'] }, { id: me.id, allow: ['ViewChannel', 'SendMessages'] }],
        }).catch(() => null);
        if (t) { lounge.text = t.id; done.push('chat Titanium'); }
      }
      updateSettings('shop', (v) => { v.lounge = lounge; });
    }
  }
  return done;
}

// ─── Comandi riservati ai gradi ───────────────────────────────────────────

// null se può usarlo, altrimenti il testo da mostrare (con il link allo shop).
export function tierGate(member, key, testers = false) {
  if (testers || hasTier(member, key)) return null;
  const t = itemOf(key); const ch = getSettings('shop').channel;
  return `Questo comando è per chi ha **${t?.name ?? key}** o un grado più alto.\n-# Lo trovi nello shop${ch ? `: <#${ch}>` : ''}, con le stelle o con PayPal.`;
}

// Ruolo personale (Titanium): un ruolo a testa, sotto "Ruolo Custom".
const BLOCKED = /staff|admin|owner|founder|\bmod(eratore)?\b|helper|manager|developer|supervisor|\bbot\b|\b(everyone|here)\b|discord/i;
export function checkRoleName(guild, name, mine = null) {
  const n = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (n.length < 2 || n.length > 32) return { error: 'Il nome deve avere da 2 a 32 caratteri.' };
  if (/[@#<>`]/.test(n)) return { error: 'Nel nome non si possono usare @ # < > e `.' };
  if (BLOCKED.test(n)) return { error: 'Questo nome sembra un ruolo dello staff: scegline un altro.' };
  if (guild.roles.cache.some((r) => r.id !== mine && r.name.trim().toLowerCase() === n.toLowerCase())) return { error: 'C\'è già un ruolo con questo nome.' };
  return { name: n };
}
export function parseColor(raw) {
  if (raw === null || raw === undefined || raw === '') return { color: null };
  const m = String(raw).trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return { error: 'Il colore va scritto come codice, per esempio **#ff66aa**.' };
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return { color: `#${h.toLowerCase()}` };
}
export async function customRoleOf(member) {
  const row = await get('SELECT role_id FROM custom_roles WHERE user_id = ?', member.id);
  return row ? member.guild.roles.cache.get(row.role_id) ?? null : null;
}
export async function setCustomRole(member, rawName, rawColor) {
  const guild = member.guild;
  const current = await customRoleOf(member);
  const nm = checkRoleName(guild, rawName, current?.id);
  if (nm.error) return nm;
  const col = parseColor(rawColor);
  if (col.error) return col;
  const color = col.color ?? (current ? null : '#99aab5');
  let role = current;
  if (role) {
    await role.edit({ name: nm.name, ...(color ? { colors: { primaryColor: color } } : {}), reason: `Ruolo personale di ${member.user.username}` });
  } else {
    role = await guild.roles.create({ name: nm.name, colors: { primaryColor: color }, permissions: [], hoist: false, mentionable: false, reason: `Ruolo personale di ${member.user.username}` });
    await placeUnder(role, customSpot(guild));
    await run('INSERT INTO custom_roles (user_id, role_id, created_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET role_id = excluded.role_id', member.id, role.id, Date.now());
  }
  if (!member.roles.cache.has(role.id)) await member.roles.add(role, 'Ruolo personale (Titanium)');
  // un colore del canale colori o un colore esclusivo sta più in alto e lo copre
  const covering = member.roles.cache.find((r) => r.id !== role.id && r.position > role.position && (r.colors?.primaryColor ?? r.color));
  return { role, created: !current, covering };
}
export async function removeCustomRole(member) {
  const role = await customRoleOf(member);
  await run('DELETE FROM custom_roles WHERE user_id = ?', member.id);
  if (!role) return { none: true };
  await role.delete(`Ruolo personale tolto da ${member.user.username}`).catch(() => {});
  return { removed: role.name };
}

// Colore esclusivo (Premium): uno solo alla volta.
export async function setExclusiveColor(member, key) {
  const list = exclusiveColors();
  const roles = list.map((c) => exclusiveRole(member.guild, c)).filter(Boolean);
  const pick = key === 'nessuno' ? null : list.find((c) => c.key === key);
  if (key !== 'nessuno' && !pick) return { error: 'Questo colore non esiste.' };
  const role = pick ? exclusiveRole(member.guild, pick) : null;
  if (pick && !role) return { error: 'Il colore non è ancora pronto: riprova tra poco.' };
  const off = roles.filter((r) => r.id !== role?.id && member.roles.cache.has(r.id));
  await changeRoles(member, { remove: off, add: role && !member.roles.cache.has(role.id) ? [role] : [] }, 'Colore esclusivo (Premium)');
  return { pick, role };
}
