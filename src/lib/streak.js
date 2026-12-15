// Streak: basta un messaggio in chat al giorno (giorno italiano) e la fiamma
// cresce. Ogni giorno qualche stella, ai traguardi premi più grossi, una
// "protezione" che salva un giorno saltato e due ruoli per le streak lunghe.
// Chi vuole riceve in privato la scheda della streak ogni giorno, un
// promemoria la sera e un avviso se la perde.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, SeparatorBuilder, SeparatorSpacingSize, TextDisplayBuilder,
} from 'discord.js';
import { all, get, run } from './db.js';
import { getSettings } from './settings.js';
import { addStars, fmt, romeDay } from './economy.js';
import { streakCard } from './cards.js';
import { bannerFile } from './banners.js';
import { findText, channelUrl } from './channels.js';
import { e } from './theme.js';

const DAY = 86_400_000;
const cfg = () => getSettings('streak');
const KEEP = 40; // giorni tenuti per la scheda (bastano per la settimana e le protezioni)

// ─── Giorni ───────────────────────────────────────────────────────────────

const dayIndex = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY;
export const addDays = (d, k) => new Date((dayIndex(d) + k) * DAY).toISOString().slice(0, 10);
export const between = (a, b) => dayIndex(b) - dayIndex(a);
const weekday = (d) => (new Date(dayIndex(d) * DAY).getUTCDay() + 6) % 7; // lunedì = 0
const romeHour = (ms) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Rome', hour: 'numeric', hourCycle: 'h23' }).format(ms));
const plural = (k, one, many) => `${fmt(k)} ${k === 1 ? one : many}`;
export const giorni = (k) => plural(k, 'giorno', 'giorni');

// ─── Premi ────────────────────────────────────────────────────────────────

const FREEZES = { 7: 1, 14: 1, 30: 1, 60: 1, 100: 1, 200: 1, 365: 2 };

export function milestones() {
  const c = cfg();
  return Object.entries(c.rewards).map(([d, stars]) => ({ days: Number(d), stars: Number(stars), freeze: FREEZES[d] ?? 0 }))
    .filter((m) => m.days > 0).sort((a, b) => a.days - b.days)
    .map((m) => ({ ...m, role: m.days === c.fireDays ? 'fire' : m.days === c.legendDays ? 'legend' : null }));
}

// Il premio di quel giorno di streak (null se non è un traguardo).
export function rewardFor(days) {
  const list = milestones(); const c = cfg();
  const m = list.find((x) => x.days === days);
  if (m) return m;
  const last = list.at(-1)?.days ?? 0;
  if (c.everyDays > 0 && days > last && (days - last) % c.everyDays === 0) return { days, stars: c.everyStars, freeze: 1, role: null };
  return null;
}

export function nextMilestone(current) {
  const list = milestones(); const c = cfg();
  const m = list.find((x) => x.days > current);
  if (m) return m;
  if (!(c.everyDays > 0)) return null;
  const last = list.at(-1)?.days ?? 0;
  return rewardFor(last + (Math.floor((current - last) / c.everyDays) + 1) * c.everyDays);
}

export const rewardLabel = (m) => [`+${fmt(m.stars)} stelle`, m.freeze ? (m.freeze > 1 ? `${m.freeze} protezioni` : 'protezione') : null, m.role ? 'ruolo' : null].filter(Boolean).join(' · ');
export const dailyStars = (current) => { const c = cfg(); return Math.min(c.dailyMax, c.dailyBase + c.dailyStep * Math.max(0, current - 1)); };

const ROLES = {
  fire: { setting: 'fireRole', days: 'fireDays', find: /streak\s*di\s*fuoco/i, name: '🔥・Streak di Fuoco', color: 0xff6a2b },
  legend: { setting: 'legendRole', days: 'legendDays', find: /streak\s*leggendaria/i, name: '☄️・Streak Leggendaria', color: 0xff3d6e },
};

export function streakRole(guild, key) {
  const r = ROLES[key]; const id = cfg()[r.setting];
  return (id && guild.roles.cache.get(id)) || guild.roles.cache.find((x) => r.find.test(x.name)) || null;
}

async function ensureRole(guild, key) {
  return streakRole(guild, key) ?? guild.roles.create({ name: ROLES[key].name, color: ROLES[key].color, permissions: [], reason: 'Premi della streak' }).catch((err) => { console.error('Streak (ruolo):', err.message); return null; });
}

// Ruoli delle streak lunghe: ce li hai finché la streak è viva.
export async function syncStreakRoles(member, current) {
  const added = [];
  for (const key of Object.keys(ROLES)) {
    const min = Number(cfg()[ROLES[key].days]);
    const should = min > 0 && current >= min;
    const role = should ? await ensureRole(member.guild, key) : streakRole(member.guild, key);
    if (!role) continue;
    const has = member.roles.cache.has(role.id);
    if (should && !has) { await member.roles.add(role, `Streak di ${current} giorni`).catch(() => {}); added.push(role); }
    if (!should && has) await member.roles.remove(role, 'Streak finita').catch(() => {});
  }
  return added;
}

// ─── Stato ────────────────────────────────────────────────────────────────

const parse = (v) => { try { return JSON.parse(v ?? '[]'); } catch { return []; } };

export async function getStreak(userId) {
  await run('INSERT INTO streaks (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', userId);
  return get('SELECT * FROM streaks WHERE user_id = ?', userId);
}

// La streak com'è adesso, anche se oggi non hai ancora scritto.
export function effective(row, today = romeDay()) {
  const r = { current: 0, best: Number(row?.best ?? 0), freezes: Number(row?.freezes ?? 0), doneToday: false, atRisk: false, protect: 0 };
  if (!row?.last_day || !row.current) return r;
  const gap = between(row.last_day, today);
  if (gap <= 0) return { ...r, current: row.current, doneToday: true };
  const missed = gap - 1;
  if (missed <= r.freezes) return { ...r, current: row.current, atRisk: true, protect: missed };
  return r; // finita: il timer la azzera
}

// I sette giorni di questa settimana per la scheda.
export function weekView(row, today = romeDay()) {
  const days = new Set(parse(row?.days)); const frozen = new Set(parse(row?.frozen));
  const eff = effective(row, today);
  for (let k = 1; k <= eff.protect; k++) frozen.add(addDays(row.last_day, k)); // salvati da una protezione
  const wd = weekday(today);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i - wd);
    const state = days.has(d) ? 'done' : frozen.has(d) ? 'frozen' : d === today ? 'today' : d < today ? 'missed' : 'future';
    return { day: d, state, today: d === today };
  });
}

export async function streakImage(row, today = romeDay()) {
  const eff = effective(row, today);
  const next = nextMilestone(eff.current);
  return streakCard({ current: eff.current, best: eff.best, freezes: eff.freezes, week: weekView(row, today), next: next && { days: next.days, label: rewardLabel(next) } });
}

// ─── Il messaggio del giorno ──────────────────────────────────────────────

// Segna la giornata: aggiorna la streak, dà i premi. null se oggi era già segnata.
export async function checkIn(member, now = Date.now()) {
  const c = cfg();
  const today = romeDay(now);
  const r = await getStreak(member.id);
  if (r.last_day === today) return null;
  const gap = r.last_day ? between(r.last_day, today) : null;
  if (gap !== null && gap < 0) return null;
  const days = parse(r.days); const frozen = parse(r.frozen);
  let current; let freezes = Number(r.freezes); let used = 0; let lost = 0;
  if (!r.last_day || !r.current) current = 1;
  else if (gap === 1) current = r.current + 1;
  else if (gap - 1 <= freezes) {
    used = gap - 1; freezes -= used;
    for (let k = 1; k <= used; k++) frozen.push(addDays(r.last_day, k));
    current = r.current + 1;
  } else { lost = r.current; current = 1; }
  days.push(today);
  const milestone = rewardFor(current);
  const gained = milestone ? Math.min(milestone.freeze, Math.max(0, c.freezeMax - freezes)) : 0;
  freezes += gained;
  const best = Math.max(Number(r.best), current);
  // solo se nel frattempo nessun altro messaggio l'ha già segnata
  const done = await all(`UPDATE streaks SET current = ?, best = ?, last_day = ?, days = ?, frozen = ?, freezes = ?, total_days = total_days + 1, lost = ?, lost_day = ?
    WHERE user_id = ? AND ${r.last_day ? 'last_day = ?' : 'last_day IS NULL'} RETURNING user_id`,
  current, best, today, JSON.stringify(days.slice(-KEEP)), JSON.stringify(frozen.slice(-KEEP)), freezes, lost || r.lost, lost ? today : r.lost_day,
  member.id, ...(r.last_day ? [r.last_day] : []));
  if (!done.length) return null;
  const daily = dailyStars(current);
  await addStars(member.id, daily + (milestone?.stars ?? 0));
  const roles = await syncStreakRoles(member, current);
  return {
    current, best, freezes, used, lost, daily, milestone, gained, roles,
    first: !r.last_day, restarted: Boolean(r.last_day) && !r.current,
    record: current > Number(r.best) && Number(r.best) > 0 && current > 1,
    row: { ...r, current, best, last_day: today, days: JSON.stringify(days), frozen: JSON.stringify(frozen), freezes },
  };
}

function buttons(guild, { dmOff = false, chat = false } = {}) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('account:me').setLabel('Vedi il mio account').setStyle(ButtonStyle.Primary).setEmoji(e.fiamma),
  );
  const general = chat && (findText(guild, (n) => /・general$/i.test(n)) ?? findText(guild, 'general'));
  if (general) row.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, general)).setLabel('Vai in chat').setEmoji(e.chat));
  row.addComponents(new ButtonBuilder().setCustomId('account:dm').setLabel(dmOff ? 'Riattiva questi messaggi' : 'Disattiva questi messaggi').setStyle(ButtonStyle.Secondary));
  return row;
}

async function dmPayload(guild, row, lines, { accent = 0xff3d6e, chat = false, today } = {}) {
  const img = await streakImage(row, today);
  const container = new ContainerBuilder().setAccentColor(accent)
    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://streak.png')))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.filter((l) => l !== null).join('\n')))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
    .addActionRowComponents(buttons(guild, { chat }))
    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://banner-streak.png')));
  return { flags: MessageFlags.IsComponentsV2, components: [container], files: [new AttachmentBuilder(img, { name: 'streak.png' }), bannerFile('streak')] };
}

export async function checkInPayload(member, res, today) {
  const g = member.guild;
  const next = nextMilestone(res.current);
  const lines = [
    `## ${e.fiamma} Streak di ${giorni(res.current)}`,
    res.first ? `Hai acceso la tua prima streak su **${g.name}**! Scrivi almeno un messaggio ogni giorno: più giorni di fila, più premi.`
      : res.current === 1 ? `Nuova streak su **${g.name}**: si riparte da oggi${res.lost ? ` (quella di prima era di ${giorni(res.lost)})` : ''}.`
        : `Hai scritto anche oggi su **${g.name}**: la tua streak sale a **${giorni(res.current)}**.`,
    res.used ? `Hai usato **${plural(res.used, 'protezione', 'protezioni')}** per ${res.used === 1 ? 'il giorno saltato' : 'i giorni saltati'}: la streak è salva 🧊` : null,
    res.record ? `Nuovo record personale 🏅` : null,
    '',
    `${e.moneta} **+${fmt(res.daily)}** stelle per la streak di oggi`,
    res.milestone ? `${e.regalo} **Traguardo dei ${giorni(res.milestone.days)}:** +${fmt(res.milestone.stars)} stelle${res.gained ? ` e ${plural(res.gained, 'protezione', 'protezioni')}` : ''}` : null,
    ...res.roles.map((r) => `${e.trofeo} Hai il ruolo **${r.name}** finché tieni viva la streak`),
    '',
    next ? `-# Prossimo traguardo: **${giorni(next.days)}** (${rewardLabel(next)}). Scrivi ogni giorno prima di mezzanotte.` : '-# Scrivi ogni giorno prima di mezzanotte per non perderla.',
  ];
  return dmPayload(g, res.row, lines, { today });
}

// ─── Messaggi in chat ─────────────────────────────────────────────────────

const seen = new Map(); // utente → giorno già segnato (per non leggere il database a ogni messaggio)
const counts = new Map(); // messaggi da salvare
export const forgetSeen = (userId) => seen.delete(userId);

export async function onStreakMessage(message) {
  const c = cfg();
  if (!c.enabled || !message.guild || message.author.bot || message.webhookId || message.system) return;
  const lv = getSettings('levels');
  if (lv.ignoredChannels?.includes(message.channelId) || /bannat/i.test(message.channel?.name ?? '')) return;
  const id = message.author.id;
  counts.set(id, (counts.get(id) ?? 0) + 1);
  const today = romeDay();
  if (seen.get(id) === today) return;
  seen.set(id, today);
  const member = message.member ?? await message.guild.members.fetch(id).catch(() => null);
  if (!member) return;
  try {
    const res = await checkIn(member);
    if (!res) return;
    if (c.dm && !res.row.dm_off) await member.send(await checkInPayload(member, res, today)).catch(() => {});
    return res;
  } catch (err) {
    seen.delete(id);
    throw err;
  }
}

export async function flushMessages() {
  const batch = [...counts.entries()];
  counts.clear();
  for (const [id, k] of batch) {
    await run('INSERT INTO streaks (user_id, messages) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET messages = streaks.messages + ?', id, k, k)
      .catch((err) => { counts.set(id, (counts.get(id) ?? 0) + k); console.error('Streak (messaggi):', err.message); });
  }
}

// ─── Ogni pochi minuti: streak finite e promemoria ───────────────────────

export async function expireStreaks(guild, now = Date.now()) {
  const today = romeDay(now);
  const rows = await all('SELECT * FROM streaks WHERE current > 0 AND last_day < ?', addDays(today, -1));
  const out = [];
  for (const r of rows) {
    if (between(r.last_day, today) - 1 <= Number(r.freezes)) continue; // ancora salvata da una protezione
    const done = await all('UPDATE streaks SET current = 0, lost = ?, lost_day = ? WHERE user_id = ? AND last_day = ? AND current = ? RETURNING user_id', r.current, today, r.user_id, r.last_day, r.current);
    if (!done.length) continue;
    out.push({ id: r.user_id, lost: r.current });
    const member = guild.members.cache.get(r.user_id) ?? await guild.members.fetch(r.user_id).catch(() => null);
    if (!member) continue;
    await syncStreakRoles(member, 0);
    if (cfg().dm && !r.dm_off && r.current >= 2) {
      const row = { ...r, current: 0, lost: r.current, lost_day: today };
      const payload = await dmPayload(guild, row, [
        '## Streak finita 💔',
        `La tua streak di **${giorni(r.current)}** su **${guild.name}** si è spenta.${Number(r.best) > 0 ? ` Il tuo record resta di **${giorni(Number(r.best))}**.` : ''}`,
        '',
        'Scrivi un messaggio in chat oggi per accenderne una nuova: i premi dei traguardi tornano tutti.',
      ], { accent: 0x4a4d5e, chat: true, today });
      await member.send(payload).catch(() => {});
    }
  }
  return out;
}

export async function remindStreaks(guild, now = Date.now()) {
  const c = cfg();
  if (!c.remind || !c.dm || romeHour(now) < c.remindHour) return [];
  const today = romeDay(now);
  const rows = await all('SELECT * FROM streaks WHERE current >= ? AND dm_off = 0 AND last_day <> ? AND (reminded_day IS NULL OR reminded_day <> ?)', c.remindFrom, today, today);
  const out = [];
  for (const r of rows) {
    const eff = effective(r, today);
    await run('UPDATE streaks SET reminded_day = ? WHERE user_id = ?', today, r.user_id);
    if (!eff.current) continue;
    const member = guild.members.cache.get(r.user_id) ?? await guild.members.fetch(r.user_id).catch(() => null);
    if (!member) continue;
    const spare = eff.freezes - eff.protect; // protezioni che restano dopo i giorni già saltati
    const payload = await dmPayload(guild, r, [
      `## ${e.timer} La tua streak sta per finire`,
      `Oggi non hai ancora scritto su **${guild.name}**: la tua streak di **${giorni(eff.current)}** si spegne a mezzanotte.`,
      spare > 0 ? `-# Hai ${plural(spare, 'protezione', 'protezioni')}: se salti oggi ne usi una e la streak resta.` : '-# Basta un messaggio in qualsiasi chat.',
    ], { accent: 0xffb03a, chat: true, today });
    if (await member.send(payload).then(() => true).catch(() => false)) out.push(r.user_id);
  }
  return out;
}

let busy = false;
export function startStreakTimer(client, guildId) {
  setInterval(() => flushMessages().catch(() => {}), 60_000);
  const tick = async () => {
    const guild = client.guilds.cache.get(guildId);
    if (!guild || busy || !cfg().enabled) return;
    busy = true;
    try {
      const lost = await expireStreaks(guild);
      const reminded = await remindStreaks(guild);
      if (lost.length || reminded.length) console.log(`🔥 Streak: ${lost.length} finite, ${reminded.length} promemoria`);
    } catch (err) { console.error('Streak:', err.message); } finally { busy = false; }
  };
  setTimeout(tick, 45_000);
  return setInterval(tick, 5 * 60_000);
}

// Attiva o disattiva i messaggi privati della streak.
export async function toggleDm(userId) {
  const r = await getStreak(userId);
  const off = r.dm_off ? 0 : 1;
  await run('UPDATE streaks SET dm_off = ? WHERE user_id = ?', off, userId);
  return Boolean(off);
}
