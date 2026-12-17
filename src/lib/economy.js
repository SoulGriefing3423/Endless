// Stelle: la moneta di Endless.
// Si guadagnano con il giornaliero (più ricco se lo prendi tutti i giorni),
// chattando, stando in vocale e salendo di livello. Si spendono nello shop e
// nei giochi.
import { get, run, all } from './db.js';
import { getSettings } from './settings.js';

const cfg = () => getSettings('economy');
export const MAX_STARS = 999_999_999;

// Il "giorno" è quello italiano: il giornaliero si azzera a mezzanotte di Roma.
export const romeDay = (ms = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(ms);
const yesterday = () => romeDay(Date.now() - 86_400_000);
export function nextMidnight() {
  const now = Date.now();
  for (let t = now + 60_000; t < now + 26 * 3_600_000; t += 60_000) if (romeDay(t) !== romeDay(now)) return t;
  return now + 86_400_000;
}

const rand = (min, max) => Math.floor(min + Math.random() * (max - min + 1));
export const fmt = (n) => Number(n).toLocaleString('it-IT');

async function row(userId) {
  await run('INSERT INTO economy (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', userId);
  return get('SELECT * FROM economy WHERE user_id = ?', userId);
}

export const wallet = row;
export const getStars = async (userId) => Number((await row(userId)).stars);

export async function addStars(userId, amount) {
  const now = Number((await row(userId)).stars);
  const next = Math.max(0, Math.min(MAX_STARS, now + amount)); // mai sotto zero e mai oltre il massimo
  await run('UPDATE economy SET stars = ? WHERE user_id = ?', next, userId);
  return next;
}

export async function setStars(userId, amount) {
  await row(userId);
  await run('UPDATE economy SET stars = ? WHERE user_id = ?', Math.max(0, Math.min(MAX_STARS, amount)), userId);
}

// Bonus del giornaliero dato dal livello: +10% dal 10, doppio dal 50.
export const levelMultiplier = (level) => (level >= 50 ? 2 : level >= 10 ? 1.1 : 1);

// Giornaliero: 100–150 stelle, che salgono fino al doppio con la serie di giorni.
export async function claimDaily(userId, level = 0, extra = 1) {
  const w = await row(userId);
  const today = romeDay();
  if (w.daily_day === today) {
    const err = new Error('già preso');
    err.next = nextMidnight();
    err.streak = w.streak;
    throw err;
  }
  const streak = w.daily_day === yesterday() ? w.streak + 1 : 1;
  const { dailyMin, dailyMax, streakDays } = cfg();
  const streakBonus = Math.min(streak - 1, streakDays - 1) / (streakDays - 1); // 0 → 1
  const base = rand(dailyMin, dailyMax);
  const amount = Math.round(base * (1 + streakBonus) * levelMultiplier(level) * extra);
  await run('UPDATE economy SET daily_day = ?, streak = ? WHERE user_id = ?', today, streak, userId);
  const total = await addStars(userId, amount);
  return { amount, streak, total, streakDays, maxed: streak >= streakDays, next: nextMidnight() };
}

// Regalare stelle, con un limite al giorno (così non si travasano dagli account secondari).
export async function pay(fromId, toId, amount) {
  const fail = (msg) => { const e = new Error(msg); e.userMessage = msg; throw e; };
  if (fromId === toId) fail('Non puoi pagare te stesso.');
  if (!Number.isInteger(amount) || amount <= 0) fail('Scegli un numero di stelle valido.');
  const w = await row(fromId);
  const today = romeDay();
  const already = w.paid_day === today ? Number(w.paid_amount) : 0;
  const limit = cfg().payDailyLimit;
  if (already + amount > limit) fail(`Oggi puoi regalare ancora **${fmt(Math.max(0, limit - already))}** stelle (limite ${fmt(limit)} al giorno).`);
  if (Number(w.stars) < amount) fail(`Non hai abbastanza stelle: ne hai **${fmt(w.stars)}**.`);
  await addStars(fromId, -amount);
  await addStars(toId, amount);
  await run('UPDATE economy SET paid_day = ?, paid_amount = ? WHERE user_id = ?', today, already + amount, fromId);
  return { left: limit - already - amount };
}

export const topStars = (limit = 10) => all('SELECT user_id, stars FROM economy WHERE stars > 0 ORDER BY stars DESC LIMIT ?', limit);
export async function starsRank(userId) {
  const stars = await getStars(userId);
  return Number((await get('SELECT COUNT(*) AS n FROM economy WHERE stars > ?', stars)).n) + 1;
}

// Solo per la modalità test: rimette il giornaliero come se l'ultimo fosse ieri.
export async function setStreak(userId, streak) {
  await row(userId);
  await run('UPDATE economy SET daily_day = ?, streak = ? WHERE user_id = ?', streak > 0 ? yesterday() : null, Math.max(0, streak), userId);
}
