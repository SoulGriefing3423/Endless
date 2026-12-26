// Compleanni: ognuno segna giorno e mese con /compleanno (mai l'anno di nascita).
// La mattina giusta il bot fa gli auguri in general con una grafica, dà il ruolo
// "🎂・Compleanno" fino a sera e, una volta l'anno, le stelle.
import { AttachmentBuilder } from 'discord.js';
import { all, get, run } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { addStars, romeDay } from './economy.js';
import { birthdayCard } from './cards.js';
import { isConfined } from './joinroles.js';
import { memberOrGone } from './roles.js';
import { placeRole, PLACES } from './weekly.js';
import { inLine } from './lock.js';

const DAY = 86_400_000;
const cfg = () => getSettings('birthday');
const oops = (text) => { throw Object.assign(new Error(text), { userMessage: text }); };
export const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const LENGTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const dateText = (day, month) => `${day === 1 ? '1°' : day} ${MONTHS[month - 1]}`;
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const hour = (ms) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Rome', hour: 'numeric', hourCycle: 'h23' }).format(ms));
const parts = (ms) => romeDay(ms).split('-').map(Number); // [anno, mese, giorno] in Italia
// chi è nato il 29 febbraio, negli anni normali festeggia il 28
const isToday = (b, [y, m, d]) => (b.month === m && b.day === d) || (b.month === 2 && b.day === 29 && m === 2 && d === 28 && !leap(y));

export const birthdayOf = (userId) => get('SELECT * FROM birthdays WHERE user_id = ?', userId);
export const removeBirthday = (userId) => run('DELETE FROM birthdays WHERE user_id = ? RETURNING user_id', userId);

export async function setBirthday(userId, day, month, now = Date.now()) {
  if (!(month >= 1 && month <= 12) || !(day >= 1 && day <= LENGTH[month - 1])) oops('Questa data non esiste: controlla giorno e mese.');
  const old = await birthdayOf(userId);
  if (old && Number(old.day) === day && Number(old.month) === month) return { same: true };
  // si corregge subito se è un errore, poi una volta al mese: niente compleanno ogni settimana
  const age = old ? now - Number(old.set_at) : Infinity;
  if (age > 10 * 60_000 && age < 30 * DAY) oops(`La data si può cambiare una volta al mese: riprova <t:${Math.floor((Number(old.set_at) + 30 * DAY) / 1000)}:R>.`);
  await run('INSERT INTO birthdays (user_id, day, month, set_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET day = ?, month = ?, set_at = ?', userId, day, month, now, day, month, now);
  return { saved: true };
}

// I prossimi, dal più vicino (solo chi è nel server).
export async function upcoming(guild, limit = 6, now = Date.now()) {
  const [y, m, d] = parts(now), today = Date.UTC(y, m - 1, d);
  const list = [];
  for (const b of await all('SELECT * FROM birthdays')) {
    const member = guild.members.cache.get(b.user_id);
    if (!member) continue;
    const day = Number(b.day), month = Number(b.month);
    const at = (year) => Date.UTC(year, month - 1, month === 2 && day === 29 && !leap(year) ? 28 : day);
    const next = at(y) >= today ? at(y) : at(y + 1);
    list.push({ member, day, month, days: Math.round((next - today) / DAY) });
  }
  return list.sort((a, b) => a.days - b.days).slice(0, limit);
}

// ─── Il ruolo di un giorno ────────────────────────────────────────────────

export const birthdayRole = (guild) => (cfg().role && guild.roles.cache.get(cfg().role)) || guild.roles.cache.find((r) => !r.managed && /🎂.*compleann/i.test(r.name)) || null;
async function ensureRole(guild) {
  const old = birthdayRole(guild);
  if (old) return old;
  const role = await guild.roles.create({ name: '🎂・Compleanno', color: '#ff5ea8', hoist: true, permissions: [], reason: 'Auguri di compleanno' }).catch(() => null);
  // sopra "Member Of The Week", così si vede nella lista dei membri
  const near = placeRole(guild, PLACES[0]);
  if (role && near && near.position + 1 < guild.members.me.roles.highest.position) await role.setPosition(near.position + 1).catch(() => {});
  return role;
}

// ─── Gli auguri ───────────────────────────────────────────────────────────

export const birthdayTick = (guild, now = Date.now()) => inLine('compleanni', async () => {
  if (!cfg().enabled) return { wished: 0 };
  const today = parts(now);
  const list = (await all('SELECT * FROM birthdays')).map((b) => ({ ...b, day: Number(b.day), month: Number(b.month) }));
  const now_ = new Set(list.filter((b) => isToday(b, today)).map((b) => b.user_id));
  // finita la giornata il ruolo se ne va
  const role = birthdayRole(guild);
  for (const m of role?.members?.values() ?? []) if (!now_.has(m.id)) await m.roles.remove(role.id, 'Compleanno finito').catch(() => {});
  if (hour(now) < cfg().hour) return { wished: 0 };
  let wished = 0;
  for (const b of list) {
    if (!now_.has(b.user_id) || Number(b.wished_year) === today[0]) continue;
    try { if (await wish(guild, b, today[0], now)) wished++; } catch (err) { console.error('Compleanno:', err.message); }
  }
  return { wished };
});

async function wish(guild, b, year, now) {
  const member = await memberOrGone(guild, b.user_id);
  if (!member || await isConfined(b.user_id)) return false;
  const channel = (cfg().channel && guild.channels.cache.get(cfg().channel)) || findText(guild, (n) => /・general$/i.test(n)) || findText(guild, 'general');
  if (!channel) return false;
  // una volta l'anno, anche se in quel momento girano due copie del bot
  const mine = await run('UPDATE birthdays SET wished_year = ? WHERE user_id = ? AND (wished_year IS NULL OR wished_year <> ?) RETURNING user_id', year, b.user_id, year);
  if (!mine) return false;
  // le stelle solo se la data era segnata da un po': non basta scriverla il giorno stesso
  const stars = now - Number(b.set_at) >= cfg().waitDays * DAY ? cfg().stars : 0;
  try {
    const img = await birthdayCard({ name: member.displayName, avatar: member.displayAvatarURL({ extension: 'png', size: 512 }), stars });
    await channel.send({ content: `🎂 Oggi è il compleanno di ${member}: tanti auguri!`, files: [new AttachmentBuilder(img, { name: 'compleanno.png' })], allowedMentions: { users: [member.id] } });
  } catch (err) { // gli auguri non sono partiti: si riprova tra poco
    await run('UPDATE birthdays SET wished_year = ? WHERE user_id = ?', b.wished_year ?? null, b.user_id);
    throw err;
  }
  if (stars) await addStars(member.id, stars);
  const role = await ensureRole(guild);
  if (role) await member.roles.add(role.id, 'Buon compleanno!').catch(() => {});
  return true;
}

export function startBirthdays(guild) {
  const tick = () => birthdayTick(guild).catch((err) => console.error('Compleanni:', err.message));
  tick();
  return setInterval(tick, 5 * 60_000);
}
