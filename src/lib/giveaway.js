// /giveaway (Endless Titanium): regali le TUE stelle. Le stelle si tolgono
// subito dal tuo saldo; alla fine vincono a caso tra chi ha premuto
// "Partecipa" e si dividono il premio. Se non partecipa nessuno, tornano a te.
// Con Premium si hanno 2 biglietti, con Titanium 3: più possibilità, ma si vince una volta sola.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, MediaGalleryItemBuilder,
  MessageFlags, PermissionFlagsBits as P, TextDisplayBuilder,
} from 'discord.js';
import { all, get, run } from './db.js';
import { addStars, fmt, getStars, spendStars } from './economy.js';
import { verticalInfo } from './cards.js';
import { oneAtATime } from './lock.js';
import { giveawayTickets } from './shop.js';

export const MIN_STARS = 100;
export const MAX_STARS = 1_000_000;
export const MIN_SECONDS = 5 * 60;
export const MAX_SECONDS = 7 * 86400;
const MIN_DAYS = 3; // per partecipare: nel server da almeno 3 giorni (niente account appena creati)
const GOLD = ['#ffe08a', '#e09a1f'];

const parse = (v) => { try { return JSON.parse(v ?? '[]'); } catch { return []; } };
const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
const ts = (ms, f = 'R') => `<t:${Math.floor(Number(ms) / 1000)}:${f}>`;

async function card(g, host, { winners = null } = {}) {
  const ended = Boolean(winners);
  return verticalInfo({
    colors: GOLD, heading: ended ? 'GIVEAWAY FINITO' : 'GIVEAWAY',
    tiers: [
      { icon: 'star', colors: GOLD, title: 'Premio', pre: 'in palio', big: fmt(g.stars), post: 'stelle', pill: `da ${host}`, highlight: true },
      { icon: 'users', colors: ['#6f7bff', '#4752e0'], title: 'Vincitori', pre: ended ? 'hanno vinto' : 'vinceranno', big: String(ended ? winners.length : g.winners), post: Number(g.winners) === 1 ? 'persona' : 'persone', pill: `${fmt(parse(g.entrants).length)} iscritti` },
    ],
    factsHeading: ended ? 'CHI HA VINTO' : 'COME SI PARTECIPA',
    facts: ended
      ? (winners.length ? winners.slice(0, 5).map((w) => ({ icon: 'gift', colors: GOLD, title: w.name, text: `+${fmt(w.stars)} stelle` }))
        : [{ icon: 'alert', colors: ['#8a90b8', '#3a3f5c'], text: 'Non ha partecipato nessuno: le stelle sono tornate a chi le ha messe in palio.' }])
      : [
        { icon: 'check', colors: ['#5ef0b0', '#1fae74'], text: 'Premi «Partecipa» qui sotto. Ripremi per uscire.' },
        { icon: 'star', colors: GOLD, text: 'Le stelle si dividono tra i vincitori, estratti a caso.' },
        { icon: 'ticket', colors: ['#d38bff', '#8a3fe0'], text: 'Con Endless Premium hai 2 biglietti, con Titanium 3.' },
      ],
  });
}

const hostName = (guild, id) => guild.members.cache.get(id)?.displayName ?? 'un membro';

function payload(g, img, { ended = false } = {}) {
  const n = parse(g.entrants).length;
  const components = [gallery('giveaway.png')];
  if (!ended) {
    components.push(new TextDisplayBuilder().setContent(`-# Finisce ${ts(g.ends_at)} · ${ts(g.ends_at, 'f')}`));
    components.push(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`perk:gw:${g.id}`).setLabel(`Partecipa (${fmt(n)})`).setStyle(ButtonStyle.Success).setEmoji('🎉')));
  }
  return { flags: MessageFlags.IsComponentsV2, components, ...(img ? { files: [new AttachmentBuilder(img, { name: 'giveaway.png' })], attachments: [] } : {}), allowedMentions: { parse: [] } };
}

// Un giveaway alla volta, anche con due comandi insieme.
export const startGiveaway = (member, channel, options) => oneAtATime(`giveaway:${member.id}`, () => openGiveaway(member, channel, options),
  () => ({ error: 'Sto già pubblicando il tuo giveaway: aspetta un attimo.' }));

async function openGiveaway(member, channel, { stars, winners, seconds }) {
  if (!Number.isInteger(stars) || stars < MIN_STARS || stars > MAX_STARS) return { error: `Metti in palio da ${fmt(MIN_STARS)} a ${fmt(MAX_STARS)} stelle.` };
  if (seconds < MIN_SECONDS || seconds > MAX_SECONDS) return { error: 'Il giveaway dura da 5 minuti a 7 giorni.' };
  if (winners < 1 || winners > 10 || stars / winners < 10) return { error: 'Da 1 a 10 vincitori, almeno 10 stelle a testa.' };
  const me = channel.guild.members.me;
  if (!channel.permissionsFor(me)?.has([P.ViewChannel, P.SendMessages, P.AttachFiles])) return { error: 'In questo canale non posso scrivere: usalo in un\'altra chat.' };
  if (!channel.permissionsFor(member)?.has(P.SendMessages)) return { error: 'In questo canale non puoi scrivere.' };
  const open = await get('SELECT id FROM giveaways WHERE host_id = ? AND done = 0', member.id);
  if (open) return { error: 'Hai già un giveaway in corso: aspetta che finisca.' };
  if (await spendStars(member.id, stars) === null) return { error: `Non hai abbastanza stelle: ne hai **${fmt(await getStars(member.id))}**.` }; // le stelle si tolgono subito
  const endsAt = Date.now() + seconds * 1000;
  const g = await run('INSERT INTO giveaways (host_id, stars, winners, ends_at, channel_id, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING *',
    member.id, stars, winners, endsAt, channel.id, Date.now()).catch(async (err) => { await addStars(member.id, stars); throw err; });
  try {
    const msg = await channel.send(payload(g, await card(g, member.displayName)));
    await run('UPDATE giveaways SET message_id = ? WHERE id = ?', msg.id, g.id);
    return { giveaway: g, message: msg };
  } catch (err) {
    await run('UPDATE giveaways SET done = 1 WHERE id = ?', g.id);
    await addStars(member.id, stars); // non è partito: restituite
    return { error: 'Non sono riuscito a pubblicarlo. Le stelle ti sono tornate.' };
  }
}

// Premi "Partecipa": entri, ripremi ed esci. In fila per non perdere nessuno.
const queue = new Map();
const lastEdit = new Map();
export function toggleEntry(guild, id, member) {
  const run1 = (queue.get(id) ?? Promise.resolve()).then(async () => {
    const g = await get('SELECT * FROM giveaways WHERE id = ?', id);
    if (!g || g.done || Date.now() >= Number(g.ends_at)) return { error: 'Questo giveaway è finito.' };
    if (g.host_id === member.id) return { error: 'Non puoi partecipare al tuo giveaway.' };
    if (member.user.bot) return { error: 'I bot non partecipano.' };
    if (member.joinedTimestamp && Date.now() - member.joinedTimestamp < MIN_DAYS * 86_400_000) return { error: `Per partecipare devi essere nel server da almeno ${MIN_DAYS} giorni.` };
    const list = parse(g.entrants);
    const inside = list.includes(member.id);
    const next = inside ? list.filter((x) => x !== member.id) : [...list, member.id];
    await run('UPDATE giveaways SET entrants = ? WHERE id = ?', JSON.stringify(next), id);
    scheduleCount(guild, { ...g, entrants: JSON.stringify(next) });
    return { joined: !inside, count: next.length, tickets: giveawayTickets(member) };
  });
  queue.set(id, run1.catch(() => {}));
  return run1;
}

// Il numero sul pulsante si aggiorna al massimo ogni 3 secondi (niente immagine nuova).
function scheduleCount(guild, g) {
  if (lastEdit.get(g.id)?.timer) { lastEdit.get(g.id).g = g; return; }
  const state = { g, timer: setTimeout(async () => {
    lastEdit.delete(g.id);
    const fresh = await get('SELECT * FROM giveaways WHERE id = ?', g.id);
    if (!fresh || fresh.done) return;
    const channel = guild.channels.cache.get(fresh.channel_id);
    const msg = fresh.message_id && await channel?.messages.fetch(fresh.message_id).catch(() => null);
    if (msg) await msg.edit(payload(fresh, null)).catch(() => {});
  }, 3000) };
  lastEdit.set(g.id, state);
}

// Ogni biglietto ha la stessa possibilità; chi è uscito una volta non viene estratto di nuovo.
export function drawWinners(pool, count, tickets = giveawayTickets, random = Math.random) {
  const left = pool.map((m) => ({ m, n: tickets(m) }));
  const out = [];
  while (out.length < count && left.length) {
    let roll = random() * left.reduce((t, x) => t + x.n, 0);
    const k = left.findIndex((x) => (roll -= x.n) < 0);
    out.push(left.splice(k < 0 ? left.length - 1 : k, 1)[0].m);
  }
  return out;
}

// Estrazione: a caso tra gli iscritti ancora nel server.
export async function finishGiveaway(guild, g) {
  const done = await all('UPDATE giveaways SET done = 1 WHERE id = ? AND done = 0 RETURNING *', g.id);
  if (!done.length) return null;
  queue.delete(g.id);
  const pool = [];
  for (const id of parse(g.entrants)) {
    const m = guild.members.cache.get(id) ?? await guild.members.fetch(id).catch(() => null);
    if (m && !m.user.bot && id !== g.host_id) pool.push(m);
  }
  const picked = drawWinners(pool, Number(g.winners));
  const each = picked.length ? Math.floor(Number(g.stars) / picked.length) : 0;
  const winners = [];
  for (const m of picked) { await addStars(m.id, each); winners.push({ id: m.id, name: m.displayName, stars: each }); }
  const back = Number(g.stars) - each * picked.length; // il resto (o tutto, se nessuno) torna a chi l'ha fatto
  if (back > 0) await addStars(g.host_id, back);
  const channel = guild.channels.cache.get(g.channel_id);
  const msg = g.message_id && await channel?.messages.fetch(g.message_id).catch(() => null);
  const img = await card(g, hostName(guild, g.host_id), { winners });
  if (msg) await msg.edit(payload(g, img, { ended: true })).catch(() => {});
  if (channel) {
    const text = winners.length
      ? `🎉 Giveaway di <@${g.host_id}> finito! Hanno vinto ${winners.map((w) => `<@${w.id}>`).join(', ')}: **${fmt(each)} stelle** a testa.`
      : `🎉 Il giveaway di <@${g.host_id}> è finito senza iscritti: le **${fmt(g.stars)} stelle** sono tornate a chi le aveva messe in palio.`;
    await (msg ? msg.reply({ content: text, allowedMentions: { users: winners.map((w) => w.id) } }) : channel.send({ content: text, allowedMentions: { users: winners.map((w) => w.id) } })).catch(() => {});
  }
  return { winners, back };
}

export function startGiveaways(client, guildId) {
  const tick = async () => {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return;
    for (const g of await all('SELECT * FROM giveaways WHERE done = 0 AND ends_at <= ?', Date.now())) await finishGiveaway(guild, g);
  };
  setInterval(() => tick().catch((err) => console.error('Giveaway:', err.message)), 15_000).unref?.();
  tick().catch(() => {});
}
