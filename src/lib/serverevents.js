// Eventi organizzati dallo staff con /evento (serata giochi, film, quiz in vocale…).
// - Crea l'evento di Discord (chi preme "Interessato" riceve la notifica da Discord)
//   e l'annuncio con la grafica in 📣・news, con il ping degli eventi.
// - "Ci sono": quando inizia, il bot tagga solo chi l'ha premuto.
// - Conta i minuti in vocale: alla fine chi è rimasto abbastanza riceve le stelle.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, GuildScheduledEventEntityType, GuildScheduledEventPrivacyLevel,
  GuildScheduledEventStatus, PermissionFlagsBits as P,
} from 'discord.js';
import { all, get, run } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { addStars, romeDay } from './economy.js';
import { canDecide } from './applications.js';
import { verticalInfo } from './cards.js';
import { parseDuration } from './perks.js';
import { PINGS, pingRole } from './pings.js';
import { sendLog } from './security.js';
import { inLine } from './lock.js';
import { e } from './theme.js';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const cfg = () => getSettings('events');
const fmt = (n) => Number(n).toLocaleString('it-IT');
const oops = (text) => { throw Object.assign(new Error(text), { userMessage: text }); };
const parse = (v) => { try { return JSON.parse(v ?? '[]'); } catch { return []; } };
const ts = (ms, f = 'F') => `<t:${Math.floor(Number(ms) / 1000)}:${f}>`;

// Chi può organizzare: Event Manager, chi gestisce gli eventi su Discord e i gradi più alti.
export const canHost = (member) => canDecide(member) || member.permissions.has(P.ManageEvents) || member.permissions.has(P.ManageGuild)
  || member.roles.cache.some((r) => /event\s*manager|gestore\s*eventi/i.test(r.name));

// ─── "sabato 21:30" → data vera, con l'ora italiana ───────────────────────

const ROME = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function offset(ms) {
  const p = Object.fromEntries(ROME.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / MIN) * MIN;
}
export function romeMs(y, m, d, h, min) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  return guess - offset(guess - offset(guess)); // due volte: attorno al cambio dell'ora la prima può sbagliare
}
const WEEK = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
// "27/12 21:30", "oggi 21", "stasera 21:30", "domani 21.30", "sabato 21", "tra 2 ore"
export function parseWhen(raw, now = Date.now()) {
  const said = String(raw ?? '').toLowerCase().trim(), later = said.match(/^(?:tra|fra)\s+(.+)$/);
  if (later) { const s = parseDuration(later[1]); return s ? now + s * 1000 : null; }
  const text = said.replace(/\b(alle|ore|h)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const m = text.match(/^(.+?)\s+(\d{1,2})(?:[:.](\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[2]), min = Number(m[3] ?? 0);
  if (h > 23 || min > 59) return null;
  const [y, mo, d] = romeDay(now).split('-').map(Number);
  const plus = (n) => { const x = new Date(Date.UTC(y, mo - 1, d + n)); return romeMs(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), h, min); };
  if (/^(oggi|stasera)$/.test(m[1])) return plus(0);
  if (m[1] === 'domani') return plus(1);
  if (m[1] === 'dopodomani') return plus(2);
  const wd = WEEK.indexOf(m[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 3));
  if (wd >= 0 && /^[a-zì]+$/.test(m[1])) { const n = (wd - new Date(Date.UTC(y, mo - 1, d)).getUTCDay() + 7) % 7; return plus(n) > now ? plus(n) : plus(n + 7); }
  const date = m[1].match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/);
  if (!date) return null;
  const dd = Number(date[1]), mm = Number(date[2]);
  const real = (yy) => { const x = new Date(Date.UTC(yy, mm - 1, dd)); return x.getUTCMonth() === mm - 1 && x.getUTCDate() === dd; };
  const year = date[3] ? Number(date[3]) : real(y) && romeMs(y, mm, dd, h, min) > now - DAY ? y : y + 1;
  return real(year) ? romeMs(year, mm, dd, h, min) : null;
}

// ─── L'annuncio ───────────────────────────────────────────────────────────

export const newsChannel = (guild) => (cfg().channel && guild.channels.cache.get(cfg().channel)) || findText(guild, (n) => /・news$/i.test(n));
export const eventVoice = (guild) => guild.channels.cache.find((c) => c.type === ChannelType.GuildVoice && /・\s*evento/i.test(c.name)) ?? null;
const clean = (name) => String(name ?? '').replace(/^[^\p{L}\p{N}]+/u, '').trim() || 'vocale';
const needed = (ev) => Math.max(1, Math.min(10, Math.ceil((Number(ev.ends_at) - Number(ev.starts_at)) / MIN / 2)));
const when = (ms) => new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', day: 'numeric', month: 'long' }).format(ms);
const time = (ms) => new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' }).format(ms);

async function eventCard(guild, ev) {
  const start = Number(ev.starts_at), day = when(start);
  return verticalInfo({
    colors: ['#ff8fb1', '#e0457b'], heading: ev.title.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').trim().toUpperCase() || 'EVENTO', factLines: 4,
    facts: [
      { icon: 'clock', colors: ['#ffe08a', '#e09a1f'], title: `${day[0].toUpperCase()}${day.slice(1)}`, text: `Alle ${time(start)}, fino alle ${time(Number(ev.ends_at))} circa` },
      { icon: 'mic', colors: ['#5ef0b0', '#1fae74'], title: 'In vocale', text: `Ci vediamo in ${clean(guild.channels.cache.get(ev.voice_id)?.name)}` },
      ...(ev.about ? [{ icon: 'chat', colors: ['#6f7bff', '#4752e0'], title: 'Di cosa si tratta', text: ev.about }] : []),
      ...(Number(ev.stars) ? [{ icon: 'star', colors: ['#ffe08a', '#e09a1f'], title: `${fmt(ev.stars)} stelle in regalo`, text: `A chi resta in vocale almeno ${needed(ev)} minuti` }] : []),
    ],
    footer: 'Premi "Ci sono" e ti taggo quando inizia',
  });
}
export function eventRow(guild, ev) {
  const n = parse(ev.going).length, open = ev.status === 'planned' || ev.status === 'live';
  const label = { done: 'Evento finito', cancelled: 'Evento annullato' }[ev.status] ?? `Ci sono${n ? ` (${n})` : ''}`;
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`evento:go:${ev.id}`).setLabel(label).setStyle(open ? ButtonStyle.Success : ButtonStyle.Secondary).setEmoji('🙋').setDisabled(!open),
    ...(open && ev.discord_id ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`https://discord.com/events/${guild.id}/${ev.discord_id}`).setLabel('Vedi l\'evento').setEmoji('📅')] : []));
}
export const openEvents = () => all("SELECT * FROM events WHERE status IN ('planned', 'live') ORDER BY starts_at");
export const eventById = (id) => get('SELECT * FROM events WHERE id = ?', id);

export const createEvent = (member, { title, about = null, startsAt, minutes = 90, voice = null, stars = 0 }) => inLine('evento-nuovo', async () => {
  const guild = member.guild, now = Date.now();
  if (!startsAt) oops('Non ho capito quando: scrivi per esempio `27/12 21:30`, `domani 21`, `sabato 21:30` oppure `tra 2 ore`.');
  if (startsAt < now + 5 * MIN) oops('L\'evento deve iniziare tra almeno 5 minuti.');
  if (startsAt > now + 60 * DAY) oops('Si può programmare al massimo 60 giorni prima.');
  const room = voice ?? eventVoice(guild);
  if (!room) oops('Scegli la vocale dell\'evento (opzione `canale`).');
  if ((await openEvents()).length >= 5) oops('Ci sono già 5 eventi in programma: aspettate che ne finisca uno.');
  const channel = newsChannel(guild);
  if (!channel) oops('Non trovo il canale news per l\'annuncio.');
  let ev = await run('INSERT INTO events (title, about, host_id, voice_id, stars, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *',
    title, about, member.id, room.id, stars, startsAt, startsAt + minutes * MIN, now);
  // l'evento di Discord aiuta (notifiche a chi è interessato) ma non è indispensabile
  const native = await guild.scheduledEvents.create({
    name: title.slice(0, 100), description: about?.slice(0, 1000) || undefined, scheduledStartTime: startsAt, scheduledEndTime: startsAt + minutes * MIN,
    privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly, channel: room.id,
    entityType: room.type === ChannelType.GuildStageVoice ? GuildScheduledEventEntityType.StageInstance : GuildScheduledEventEntityType.Voice, reason: `Evento di ${member.user.username}`,
  }).catch((err) => { console.error('Evento di Discord:', err.message); return null; });
  ev = { ...ev, discord_id: native?.id ?? null };
  try {
    const ping = pingRole(guild, PINGS.find((x) => x.key === 'eventi'));
    const msg = await channel.send({
      content: `${ping ? `${ping} ` : ''}📅 **${title}** · ${ts(startsAt)}`, files: [new AttachmentBuilder(await eventCard(guild, ev), { name: 'evento.png' })],
      components: [eventRow(guild, ev)], allowedMentions: { roles: ping ? [ping.id] : [] },
    });
    return await run('UPDATE events SET discord_id = ?, channel_id = ?, message_id = ? WHERE id = ? RETURNING *', ev.discord_id, channel.id, msg.id, ev.id);
  } catch (err) { // niente annuncio, niente evento
    await native?.delete().catch(() => {});
    await run('DELETE FROM events WHERE id = ?', ev.id);
    throw err;
  }
});

// "Ci sono": premi per entrare, ripremi per uscire.
export const toggleGoing = (id, userId) => inLine(`evento:${id}`, async () => {
  const ev = await eventById(id);
  if (!ev || !['planned', 'live'].includes(ev.status)) oops('Questo evento è finito.');
  const list = parse(ev.going), inside = list.includes(userId);
  const next = inside ? list.filter((x) => x !== userId) : [...list, userId];
  return { inside: !inside, event: await run('UPDATE events SET going = ? WHERE id = ? RETURNING *', JSON.stringify(next), id) };
});

// ─── Inizio, presenze e fine ──────────────────────────────────────────────

const announcement = async (guild, ev) => (ev.message_id ? guild.channels.cache.get(ev.channel_id)?.messages.fetch(ev.message_id).catch(() => null) : null);
async function setNative(guild, ev, status) {
  const native = ev.discord_id ? await guild.scheduledEvents.fetch(ev.discord_id).catch(() => null) : null;
  await native?.setStatus(status).catch((err) => console.error('Evento di Discord:', err.message));
}
async function say(guild, ev, content, users = []) {
  const msg = await announcement(guild, ev), payload = { content, allowedMentions: { users, repliedUser: false } };
  await (msg ? msg.reply(payload) : guild.channels.cache.get(ev.channel_id)?.send(payload))?.catch((err) => console.error('Evento:', err.message));
}
const refresh = async (guild, ev) => { await (await announcement(guild, ev))?.edit({ components: [eventRow(guild, ev)] }).catch(() => {}); };

async function startNow(guild, id) {
  const ev = await run("UPDATE events SET status = 'live' WHERE id = ? AND status = 'planned' RETURNING *", id);
  if (!ev) return; // l'ha già fatto un'altra copia del bot
  await setNative(guild, ev, GuildScheduledEventStatus.Active);
  const going = parse(ev.going).slice(0, 70);
  await say(guild, ev, `🔴 **${ev.title}** è iniziato! Vi aspettiamo in <#${ev.voice_id}>.${going.length ? `\n${going.map((x) => `<@${x}>`).join(' ')}` : ''}`, going);
}

export async function endEvent(guild, id) {
  const ev = await run("UPDATE events SET status = 'done' WHERE id = ? AND status = 'live' RETURNING *", id);
  if (!ev) return null;
  await setNative(guild, ev, GuildScheduledEventStatus.Completed);
  const there = Number(ev.stars) ? await all('SELECT user_id FROM event_minutes WHERE event_id = ? AND minutes >= ?', id, needed(ev)) : [];
  for (const p of there) await addStars(p.user_id, Number(ev.stars)).catch((err) => console.error('Evento (stelle):', err.message));
  await refresh(guild, ev);
  await say(guild, ev, there.length
    ? `✅ **${ev.title}** è finito. **${there.length}** ${there.length === 1 ? 'persona riceve' : 'persone ricevono'} **${fmt(ev.stars)} stelle**. Grazie a chi c'era!`
    : `✅ **${ev.title}** è finito. Grazie a chi c'era!`);
  await sendLog(guild, { type: 'event', extra: [`${e.calendario} **${ev.title}** · organizzato da <@${ev.host_id}>`, `${e.stella} Stelle a **${there.length}** persone${there.length ? ` (${fmt(ev.stars)} a testa)` : ''}`] });
  return { event: ev, rewarded: there.length };
}
export async function cancelEvent(guild, id) {
  const ev = await run("UPDATE events SET status = 'cancelled' WHERE id = ? AND status = 'planned' RETURNING *", id);
  if (!ev) return null;
  const native = ev.discord_id ? await guild.scheduledEvents.fetch(ev.discord_id).catch(() => null) : null;
  await native?.delete().catch(() => {});
  await refresh(guild, ev);
  const going = parse(ev.going).slice(0, 70);
  await say(guild, ev, `✖️ **${ev.title}** è annullato.${going.length ? `\n${going.map((x) => `<@${x}>`).join(' ')}` : ''}`, going);
  return ev;
}

const counted = new Map(); // evento → ultimo minuto contato
export const eventTick = (guild, now = Date.now()) => inLine('eventi', async () => {
  for (const ev of await openEvents()) {
    if (ev.status === 'planned' && Number(ev.starts_at) <= now) await startNow(guild, ev.id);
    if (Number(ev.ends_at) <= now) { await endEvent(guild, ev.id); counted.delete(ev.id); continue; }
    if (Number(ev.starts_at) > now || now - (counted.get(ev.id) ?? 0) < MIN - 5000) continue;
    counted.set(ev.id, now);
    const people = [...(guild.channels.cache.get(ev.voice_id)?.members?.values() ?? [])].filter((m) => !m.user.bot);
    if (people.length < 2) continue; // da soli non conta
    for (const m of people) await run('INSERT INTO event_minutes (event_id, user_id, minutes) VALUES (?, ?, 1) ON CONFLICT (event_id, user_id) DO UPDATE SET minutes = event_minutes.minutes + 1', ev.id, m.id);
  }
});
export function startEvents(guild) {
  const tick = () => eventTick(guild).catch((err) => console.error('Eventi:', err.message));
  tick();
  return setInterval(tick, 30_000);
}
