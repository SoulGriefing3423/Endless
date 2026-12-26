// Vantaggi dei gradi che vivono nel bot (oltre a /nick, /colore e /ruolo):
// - Plus+: /afk, /promemoria, /playnext, /reazione
// - Premium: /tema, /playlist, /salvastreak
// - Titanium: /giveaway, /badge, /dj, club potenziato, /emoji e /sfondo (perkrequests.js)
// Qui c'è la parte comune: la riga "perks" di ogni utente, l'AFK, i temi,
// il distintivo, i promemoria e il recupero della streak.
import { all, get, run } from './db.js';
import { romeDay } from './economy.js';
import { addDays, between, getStreak, syncStreakRoles } from './streak.js';

// ─── La riga di ogni utente ───────────────────────────────────────────────

const FIELDS = ['afk', 'afk_since', 'theme', 'badge', 'badge_color', 'streak_save', 'reaction'];
export async function perksOf(userId) {
  return (await get('SELECT * FROM perks WHERE user_id = ?', userId)) ?? { user_id: userId };
}
export async function setPerks(userId, patch) {
  await run('INSERT INTO perks (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', userId);
  for (const [k, v] of Object.entries(patch)) if (FIELDS.includes(k)) await run(`UPDATE perks SET ${k} = ? WHERE user_id = ?`, v, userId);
  cache.delete(userId);
}

// Tema e distintivo servono a ogni scheda: li teniamo in memoria.
const cache = new Map();
export async function looksOf(userId) {
  if (!cache.has(userId)) cache.set(userId, await perksOf(userId));
  return cache.get(userId);
}

// ─── Temi (Premium): colori della scheda account, di /rank e del club ─────

export const THEMES = [
  { key: 'oceano', name: 'Oceano', colors: ['#36c9ff', '#3d6bff'] },
  { key: 'tramonto', name: 'Tramonto', colors: ['#ffb03a', '#ff3d6e'] },
  { key: 'foresta', name: 'Foresta', colors: ['#5ef0b0', '#159b74'] },
  { key: 'galassia', name: 'Galassia', colors: ['#c77bff', '#ff5fd2'] },
  { key: 'oro', name: 'Oro', colors: ['#ffe08a', '#e09a1f'] },
  { key: 'ghiaccio', name: 'Ghiaccio', colors: ['#d9f3ff', '#7fb8ff'] },
  { key: 'rubino', name: 'Rubino', colors: ['#ff6b8a', '#b3123f'] },
  { key: 'notte', name: 'Notte', colors: ['#7d8cff', '#2b2f8f'] },
];
export const themeByKey = (key) => THEMES.find((t) => t.key === key) ?? null;
export async function themeOf(userId) { return themeByKey((await looksOf(userId)).theme); }

// ─── Distintivo (Titanium) ────────────────────────────────────────────────

export const BADGE_COLORS = [
  { key: 'oro', name: 'Oro', color: '#f4c430' }, { key: 'viola', name: 'Viola', color: '#a77bff' },
  { key: 'rosa', name: 'Rosa', color: '#ff5fd2' }, { key: 'azzurro', name: 'Azzurro', color: '#36c9ff' },
  { key: 'verde', name: 'Verde', color: '#2fd5a0' }, { key: 'rosso', name: 'Rosso', color: '#ff4d6d' },
  { key: 'bianco', name: 'Bianco', color: '#e8ebff' },
];
const BLOCKED = /staff|admin|owner|founder|\bmod(eratore)?\b|helper|manager|developer|\bbot\b|discord|https?:|www\.|\.(com|gg|it)\b|@|<|>/i;
export function checkBadge(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length < 2 || t.length > 20) return { error: 'Il distintivo deve avere da 2 a 20 caratteri.' };
  if (BLOCKED.test(t)) return { error: 'Questo testo non si può usare (niente link, menzioni o nomi dello staff).' };
  if (!/^[\p{L}\p{N} .,!?'’&+\-_:()#*~]+$/u.test(t)) return { error: 'Usa solo lettere, numeri e la punteggiatura normale (le emoji non si vedono nella scheda).' };
  return { text: t };
}

// ─── AFK (Plus+) ──────────────────────────────────────────────────────────

const afk = new Map(); // utente → { text, since }
export async function loadAfk() {
  for (const r of await all('SELECT user_id, afk, afk_since FROM perks WHERE afk_since IS NOT NULL')) afk.set(r.user_id, { text: r.afk, since: Number(r.afk_since) });
  return afk.size;
}
export const afkOf = (userId) => afk.get(userId) ?? null;
export async function setAfk(userId, text) {
  const since = Date.now();
  afk.set(userId, { text, since });
  await setPerks(userId, { afk: text, afk_since: since });
}
export async function clearAfk(userId) {
  if (!afk.has(userId)) return false;
  afk.delete(userId);
  await setPerks(userId, { afk: null, afk_since: null });
  return true;
}

// ─── La tua emoji quando ti taggano (Plus+) ───────────────────────────────

const reactions = new Map(); // utente → emoji: serve a ogni messaggio, sta in memoria
export async function loadReactions() {
  for (const r of await all('SELECT user_id, reaction FROM perks WHERE reaction IS NOT NULL')) reactions.set(r.user_id, r.reaction);
  return reactions.size;
}
export const reactionOf = (userId) => reactions.get(userId) ?? null;
export async function setReaction(userId, emoji) {
  if (emoji) reactions.set(userId, emoji); else reactions.delete(userId);
  await setPerks(userId, { reaction: emoji });
}
// Un'emoji normale oppure una di questo server: quelle degli altri server il bot non le può usare.
export function checkEmoji(text, guild) {
  const t = String(text ?? '').trim();
  const custom = t.match(/^<a?:\w{2,32}:(\d{17,20})>$/);
  if (custom) return guild.emojis.cache.has(custom[1]) ? { emoji: t } : { error: 'Questa emoji è di un altro server: scegline una normale o una di Endless.' };
  return /^\p{RGI_Emoji}$/v.test(t) ? { emoji: t } : { error: 'Scrivi una sola emoji, per esempio 🔥.' };
}

// ─── Promemoria (Plus+) ───────────────────────────────────────────────────

export const MAX_REMINDERS = 10;
const UNITS = { s: 1, sec: 1, secondi: 1, m: 60, min: 60, minuti: 60, minuto: 60, h: 3600, o: 3600, ora: 3600, ore: 3600, g: 86400, d: 86400, giorno: 86400, giorni: 86400, sett: 604800, settimana: 604800, settimane: 604800 };
// "10m", "2h30m", "1 giorno", "3 ore e 20 minuti" → secondi
export function parseDuration(raw) {
  const text = String(raw ?? '').toLowerCase().replace(/,/g, '.').replace(/\be\b/g, ' ');
  const re = /(\d+(?:\.\d+)?)\s*([a-z]+)/g; let total = 0; let m; let rest = text;
  while ((m = re.exec(text))) {
    const unit = UNITS[m[2]];
    if (!unit) return null;
    total += Number(m[1]) * unit; rest = rest.replace(m[0], '');
  }
  if (rest.trim() || !total) return null;
  return Math.round(total);
}
export const remindersOf = (userId) => all('SELECT * FROM reminders WHERE user_id = ? ORDER BY due_at', userId);
export async function addReminder(userId, channelId, text, seconds) {
  const due = Date.now() + seconds * 1000;
  await run('INSERT INTO reminders (user_id, channel_id, text, due_at, created_at) VALUES (?, ?, ?, ?, ?)', userId, channelId, text, due, Date.now());
  return due;
}
export const deleteReminder = (userId, id) => all('DELETE FROM reminders WHERE user_id = ? AND id = ? RETURNING id', userId, id);

// Ogni 20 secondi: manda i promemoria scaduti (in privato, se no nel canale).
export function startReminders(client, guildId) {
  const tick = async () => {
    const due = await all('SELECT * FROM reminders WHERE due_at <= ? ORDER BY due_at LIMIT 20', Date.now());
    for (const r of due) {
      const gone = await all('DELETE FROM reminders WHERE id = ? RETURNING id', r.id);
      if (!gone.length) continue; // già mandato
      const text = `⏰ **Promemoria**\n${r.text}\n-# L'hai chiesto <t:${Math.floor(Number(r.created_at) / 1000)}:R> con /promemoria.`;
      const user = await client.users.fetch(r.user_id).catch(() => null);
      const sent = user && await user.send({ content: text, allowedMentions: { parse: [] } }).then(() => true).catch(() => false);
      if (sent) continue;
      const channel = r.channel_id && (client.guilds.cache.get(guildId)?.channels.cache.get(r.channel_id));
      await channel?.send({ content: `<@${r.user_id}> ${text}`, allowedMentions: { users: [r.user_id] } }).catch(() => {});
    }
  };
  setInterval(() => tick().catch((err) => console.error('Promemoria:', err.message)), 20_000).unref?.();
}

// ─── Recupero della streak (Premium, una volta al mese) ───────────────────

export const SAVE_DAYS = 7; // la streak persa si recupera entro 7 giorni
export async function streakSaveInfo(userId) {
  const r = await getStreak(userId);
  const today = romeDay();
  const month = today.slice(0, 7);
  const used = (await perksOf(userId)).streak_save === month;
  const lost = Number(r.lost ?? 0);
  const ago = r.lost_day ? between(r.lost_day, today) : null;
  const can = lost >= 2 && ago !== null && ago <= SAVE_DAYS && lost > Number(r.current ?? 0);
  return { row: r, today, month, used, lost, ago, can };
}

export async function saveStreak(member) {
  const info = await streakSaveInfo(member.id);
  if (info.used) return { error: 'Hai già recuperato una streak questo mese. Il prossimo recupero è dal 1° del mese.' };
  if (!info.can) return { error: info.lost >= 2 && info.ago > SAVE_DAYS ? `La streak si recupera entro ${SAVE_DAYS} giorni da quando l'hai persa.` : 'Non hai una streak persa da recuperare.' };
  const r = info.row;
  // se hai già ricominciato, i giorni nuovi si sommano a quelli persi;
  // se no la streak riparte da ieri e oggi basta scrivere per allungarla
  const current = info.lost + Number(r.current ?? 0);
  const lastDay = Number(r.current) > 0 ? r.last_day : addDays(info.today, -1);
  const done = await all('UPDATE streaks SET current = ?, best = ?, last_day = ?, lost = 0, lost_day = NULL WHERE user_id = ? AND lost = ? RETURNING user_id',
    current, Math.max(Number(r.best), current), lastDay, member.id, info.lost);
  if (!done.length) return { error: 'Riprova tra un attimo.' };
  await setPerks(member.id, { streak_save: info.month });
  await syncStreakRoles(member, current).catch(() => {});
  return { current, writeToday: lastDay !== info.today };
}
