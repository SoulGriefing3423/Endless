// Regalo di Natale: un annuncio in 📣・news con un pacco a testa pieno di stelle.
// - Appena il bot parte manda l'ANTEPRIMA nel canale di prova (lo vedono solo gli
//   amministratori): i pulsanti funzionano, ma le stelle non vengono date.
// - Esce solo con l'ok dell'owner: il pulsante "Pubblica" sotto l'anteprima
//   (oppure `approved: true` nelle impostazioni). All'ora scelta va in news con
//   @everyone, e alla fine il pulsante si spegne da solo.
// - Le grafiche sono già pronte in assets/natale/ (le disegna scripts/regalo-natale.mjs):
//   se tutti aprono il pacco insieme il bot deve solo mandare un file.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, TextDisplayBuilder,
} from 'discord.js';
import { createHash, randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { claimFile, get, loadFile, run, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { channelUrl, findText } from './channels.js';
import { addStars, getStars } from './economy.js';
import { isConfined } from './joinroles.js';
import { inLine } from './lock.js';
import { publishChangelog } from './changelog.js';
import { backToTop } from './backtotop.js';
import { sendLog } from './security.js';
import { e } from './theme.js';

const cfg = () => getSettings('gift');
const fmt = (n) => Number(n).toLocaleString('it-IT', { useGrouping: 'always' });
const oops = (text) => { throw Object.assign(new Error(text), { userMessage: text }); };

// Cosa può esserci nel pacco: `chance` su 100 (in tutto fanno 100).
export const PRIZES = [
  { stars: 500, chance: 30, look: 'regalo' },
  { stars: 750, chance: 25, look: 'regalo' },
  { stars: 1000, chance: 20, look: 'grande' },
  { stars: 1500, chance: 12, look: 'grande' },
  { stars: 2000, chance: 7, look: 'oro' },
  { stars: 3000, chance: 3, look: 'oro' },
  { stars: 5000, chance: 2, look: 'leggendario' },
  { stars: 10000, chance: 1, look: 'super' },
];
export function drawPrize(roll = randomInt(100)) {
  let left = roll;
  for (const p of PRIZES) { if (left < p.chance) return p; left -= p.chance; }
  return PRIZES[0];
}

// ─── Stato ────────────────────────────────────────────────────────────────

const stateFile = () => `meta/regalo-${cfg().id}`;
// c'è solo se il regalo è uscito davvero: la novità nel changelog aspetta questo file
export const outFile = (id = cfg().id) => `meta/regalo-${id}-uscito`;
const readState = async () => JSON.parse((await loadFile(stateFile()))?.toString() ?? '{}');
const writeState = (s) => saveFile(stateFile(), Buffer.from(JSON.stringify(s)));
// una modifica alla volta: due insieme non si cancellano a vicenda
const patchState = (patch) => inLine('regalo-stato', async () => { const s = { ...await readState(), ...patch }; await writeState(s); return s; });
const times = () => ({ from: Date.parse(cfg().from), to: Date.parse(cfg().to) });
// l'ok arriva dal pulsante o dalle impostazioni; "Annulla l'uscita" vale in tutti e due i casi
const isApproved = (s) => Boolean(s.approvedAt || (cfg().approved && !s.cancelledAt));

const when = (ms) => {
  const part = (options) => new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', ...options }).format(ms);
  return { day: part({ day: 'numeric', month: 'long' }), hour: part({ hour: '2-digit', minute: '2-digit' }), short: part({ day: 'numeric' }) };
};
const lastDay = () => when(times().to - 1).day; // chiude a mezzanotte: l'ultimo giorno utile è quello prima

// ─── Il messaggio ─────────────────────────────────────────────────────────

const art = (name) => readFile(new URL(`../../assets/natale/${name}`, import.meta.url));
const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
const PAGES = ['annuncio-1.webp', 'annuncio-2.webp'];
const general = (guild) => findText(guild, (n) => /・general$/i.test(n)) ?? findText(guild, 'general');
const button = (id, label, style, emoji, off = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setEmoji(emoji).setDisabled(off);
const greet = (guild, label) => { const ch = general(guild); return ch ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, ch)).setLabel(label).setEmoji('💬')] : []; };

// mode: 'preview' (canale di prova), 'open' (in news), 'closed' (finito)
export async function giftPanel(guild, mode, state = {}) {
  const components = [];
  if (mode === 'preview') components.push(new TextDisplayBuilder().setContent(previewText(guild, state)));
  components.push(...PAGES.map(gallery), new ActionRowBuilder().addComponents(
    mode === 'closed' ? button('gift:open', 'Regalo finito', ButtonStyle.Secondary, '🎁', true)
      : button(mode === 'preview' ? 'gift:try' : 'gift:open', 'Apri il regalo', ButtonStyle.Danger, '🎁'),
    ...greet(guild, 'Auguri in general'),
    button('alert:toggle', 'Avvisami in privato', ButtonStyle.Primary, '🔔'),
  ));
  if (mode === 'preview' && !state.message && Date.now() < times().to) {
    const { short, hour } = when(times().from);
    components.push(new ActionRowBuilder().addComponents(isApproved(state)
      ? button('gift:cancel', 'Annulla l\'uscita', ButtonStyle.Secondary, '✖️')
      : button('gift:approve', `Pubblica il ${short} alle ${hour}`, ButtonStyle.Success, '✅')));
  }
  const pictures = await Promise.all(PAGES.map(art));
  return {
    flags: MessageFlags.IsComponentsV2, components, allowedMentions: { parse: [] },
    files: pictures.map((b, k) => new AttachmentBuilder(b, { name: PAGES[k] })),
    version: createHash('sha1').update(JSON.stringify(components.map((c) => c.toJSON()))).update(Buffer.concat(pictures)).digest('hex'),
  };
}

function previewText(guild, s) {
  const { from } = times(), t = Math.floor(from / 1000), news = `<#${cfg().channel}>`;
  if (s.message) return `## 🎁 Il regalo è uscito\n[Vai al messaggio](https://discord.com/channels/${guild.id}/${s.message.channel}/${s.message.id})`;
  if (isApproved(s)) return `## ✅ Approvato${s.approvedBy ? ` da <@${s.approvedBy}>` : ''}\nEsce da solo in ${news} con @everyone <t:${t}:F> (<t:${t}:R>).`;
  const { day, hour } = when(from);
  return [
    '## 👀 Anteprima: la vedete solo voi',
    'Provate i pulsanti: da qui le stelle **non** vengono date e il pacco vero resta da aprire.',
    `Esce in ${news} il **${day} alle ${hour}** con @everyone **solo** se premi il pulsante verde in fondo.`,
  ].join('\n');
}

// ─── Anteprima e ok dell'owner ────────────────────────────────────────────

// Una volta sola: poi si modifica sul posto, e solo se è cambiata.
export const syncPreview = (guild) => inLine('regalo-anteprima', async () => {
  if (!cfg().enabled) return { skipped: 'spento' };
  const s = await readState();
  const channel = guild.channels.cache.get(cfg().preview);
  if (!channel) return { skipped: 'canale di prova non trovato' };
  // finito e mai uscito: niente anteprima nuova
  if (!s.preview && Date.now() >= times().to) return { skipped: 'finito' };
  const { version, ...payload } = await giftPanel(guild, 'preview', s);
  if (s.preview?.version === version) return { skipped: 'già aggiornata' };
  const old = s.preview?.message
    ? await channel.messages.fetch(s.preview.message).catch((err) => { if (err.code === 10008) return null; throw err; })
    : null;
  if (!old && s.message) return { skipped: 'già uscito' };
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  await patchState({ preview: { channel: channel.id, message: msg.id, version } });
  return { published: !old, edited: Boolean(old), channel: channel.name };
});

export async function approveGift(guild, userId) {
  const s = await readState();
  if (s.message) oops('Il regalo è già uscito.');
  if (Date.now() >= times().to) oops('È troppo tardi: i giorni del regalo sono passati.');
  await patchState({ approvedAt: Date.now(), approvedBy: userId, cancelledAt: null, tries: 0, lastTry: null });
  await syncPreview(guild);
  tickGift(guild).catch((err) => console.error('Regalo:', err.message)); // se l'ora è già passata esce subito
  return times().from;
}
export async function cancelGift(guild) {
  const s = await readState();
  if (s.message) oops('Troppo tardi: il regalo è già uscito.');
  await patchState({ approvedAt: null, approvedBy: null, cancelledAt: Date.now() });
  await syncPreview(guild);
}

// ─── Uscita e chiusura ────────────────────────────────────────────────────

const RETRY = 2 * 60_000, MAX_TRIES = 5;

export const tickGift = (guild) => inLine('regalo', async () => {
  if (!cfg().enabled) return null;
  const s = await readState(), now = Date.now(), { from, to } = times();
  if (s.message) return !s.closed && now >= to ? closeGift(guild, s) : null;
  if (!isApproved(s) || now < from || now >= to) return null;
  const n = s.tries ?? 0;
  if (n >= MAX_TRIES || (s.lastTry && now - s.lastTry < RETRY)) return null;
  // durante un aggiornamento per qualche secondo ci sono due copie del bot: ci pensa una sola
  const lock = `lock/regalo/${cfg().id}/${s.approvedAt ?? 0}-${n}`;
  if (!(await claimFile(lock, Buffer.from(String(now))))) {
    // l'altra copia si è spenta a metà: dopo due minuti si passa al tentativo dopo
    if (now - Number((await loadFile(lock))?.toString()) > RETRY) await patchState({ tries: n + 1 });
    return null;
  }
  await patchState({ tries: n + 1, lastTry: now, error: null });
  try { return await publishGift(guild); } catch (err) { await patchState({ error: err.message }); throw err; }
});

async function publishGift(guild) {
  const channel = guild.channels.cache.get(cfg().channel) ?? findText(guild, (n) => /・news$/i.test(n));
  if (!channel) throw new Error('canale news non trovato');
  const { from, to } = times();
  // già mandato da un tentativo che si è fermato prima di segnarlo: si tiene quello
  const recent = await channel.messages.fetch({ limit: 20 }).catch(() => null);
  let msg = [...(recent?.values() ?? [])].find((m) => m.author?.id === guild.client.user.id && m.createdTimestamp >= from - 60_000
    && [...m.attachments.values()].some((a) => a.name === PAGES[0]));
  if (!msg) {
    const { version: _, ...payload } = await giftPanel(guild, 'open'); // prima si prepara tutto, poi si manda il ping
    const limit = to - Date.now() > 86_400_000 ? 'entro domani sera' : 'entro stasera';
    // questa riga è quella che si legge nella notifica del telefono
    const ping = await channel.send({ content: `@everyone 🎁 **Buon Natale da Endless!** C'è un pacco per ognuno di voi: apritelo ${limit}.`, allowedMentions: { parse: ['everyone'] } });
    for (let k = 0; !msg; k++) {
      try { msg = await channel.send(payload); } catch (err) {
        if (k < 2) { await new Promise((r) => setTimeout(r, 4000)); continue; }
        await ping.delete().catch(() => {}); // mai un @everyone senza il regalo sotto
        throw err;
      }
    }
  }
  await patchState({ message: { channel: channel.id, id: msg.id, at: Date.now() }, error: null });
  await saveFile(outFile(), Buffer.from(String(Date.now())));
  // da qui in poi il regalo è uscito: quello che segue non deve più bloccarlo
  await backToTop(`regalo-${cfg().id}`, channel, [msg.id]).catch(() => {});
  await syncPreview(guild).catch((err) => console.error('Regalo (anteprima):', err.message));
  await publishChangelog(guild).catch((err) => console.error('Changelog:', err.message));
  return { published: true, channel: channel.name };
}

async function closeGift(guild, s) {
  const channel = guild.channels.cache.get(s.message.channel);
  const msg = await channel?.messages.fetch(s.message.id).catch((err) => { if (err.code === 10008) return null; throw err; });
  if (msg) {
    const { version: _, ...payload } = await giftPanel(guild, 'closed');
    await msg.edit({ ...payload, attachments: [] });
  }
  await patchState({ closed: true });
  const { n, stars } = await opened();
  await sendLog(guild, { type: 'gift', extra: [`${e.regalo} Pacchi aperti: **${fmt(n)}**`, `${e.stella} Stelle regalate: **${fmt(stars)}**`] });
  return { closed: true };
}

export function startGift(guild) {
  const tick = () => tickGift(guild).catch((err) => console.error('Regalo:', err.message));
  tick();
  return setInterval(tick, 30_000);
}

// ─── Aprire il pacco ──────────────────────────────────────────────────────

// Uno a testa, anche premendo due volte insieme: decide il database.
export async function openGift(member) {
  const s = await readState(), now = Date.now(), { from, to } = times(), id = cfg().id;
  if (now >= to) oops(`Il regalo si poteva aprire fino al ${lastDay()}: ci rivediamo alla prossima festa!`);
  if (!isApproved(s) || now < from) oops('Il regalo non è ancora uscito.');
  if (await isConfined(member.id)) oops('In questo momento non puoi aprire il regalo.');
  const prize = drawPrize();
  const mine = await run('INSERT INTO gifts (gift_id, user_id, stars, opened_at) VALUES (?, ?, ?, ?) ON CONFLICT (gift_id, user_id) DO NOTHING RETURNING stars', id, member.id, prize.stars, now);
  if (!mine) {
    const before = await get('SELECT stars FROM gifts WHERE gift_id = ? AND user_id = ?', id, member.id);
    return { stars: Number(before.stars), total: await getStars(member.id), already: true };
  }
  try {
    return { stars: prize.stars, total: await addStars(member.id, prize.stars) };
  } catch (err) { // le stelle non sono arrivate: il pacco torna chiuso
    await run('DELETE FROM gifts WHERE gift_id = ? AND user_id = ?', id, member.id);
    throw err;
  }
}

// La risposta (la vede solo chi ha aperto): il pacco e il pulsante per andare a salutare.
export async function openedPayload(guild, { stars, total = null, already = false, test = false }) {
  const name = `pacco-${stars}.webp`;
  const note = test ? '🧪 **Prova:** nessuna stella data. Il pacco vero lo apri in news.'
    : already ? `Il tuo pacco l'avevi già aperto: c'erano **${fmt(stars)}** stelle. Ora ne hai **${fmt(total)}**.`
      : `Ora hai **${fmt(total)}** stelle.`;
  const link = greet(guild, 'Fai gli auguri in general');
  return {
    flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] },
    components: [gallery(name), new TextDisplayBuilder().setContent(note), ...(link.length ? [new ActionRowBuilder().addComponents(link)] : [])],
    files: [new AttachmentBuilder(await art(name), { name })],
  };
}

// ─── Numeri ───────────────────────────────────────────────────────────────

async function opened() {
  const r = await get('SELECT COUNT(*) AS n, COALESCE(SUM(stars), 0) AS stars FROM gifts WHERE gift_id = ?', cfg().id);
  return { n: Number(r.n), stars: Number(r.stars) };
}
// Per la pagina di stato (è pubblica): solo a che punto è, senza nomi né dettagli.
export async function giftStatus() {
  const s = await readState();
  return {
    anteprima: Boolean(s.preview), approvato: isApproved(s), uscito: Boolean(s.message), chiuso: Boolean(s.closed),
    problemi: Boolean(s.error), pacchiAperti: (await opened()).n,
  };
}
