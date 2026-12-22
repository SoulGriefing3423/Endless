// Stelle: la moneta di Endless.
// Si guadagnano con il giornaliero (più ricco se lo prendi tutti i giorni),
// chattando, stando in vocale e salendo di livello. Si spendono nello shop e
// nei giochi.
import { get, run, all } from './db.js';
import { getSettings } from './settings.js';

const cfg = () => getSettings('economy');
export const MAX_STARS = 999_999_999;

// Il "giorno" è quello italiano: il giornaliero si azzera a mezzanotte di Roma.
const ROME = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }); // uno solo: crearlo ogni volta è lento
export const romeDay = (ms = Date.now()) => ROME.format(ms);
const yesterday = () => romeDay(Date.now() - 86_400_000);
export function nextMidnight() {
  const now = Date.now();
  const today = romeDay(now);
  let before = now, after = now + 26 * 3_600_000; // si dimezza l'intervallo fino al secondo giusto (vale anche col cambio dell'ora)
  while (after - before > 1000) {
    const mid = Math.floor((before + after) / 2);
    if (romeDay(mid) === today) before = mid; else after = mid;
  }
  return after;
}

const rand = (min, max) => Math.floor(min + Math.random() * (max - min + 1));
export const fmt = (n) => Number(n).toLocaleString('it-IT');

async function row(userId) {
  await run('INSERT INTO economy (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', userId);
  return get('SELECT * FROM economy WHERE user_id = ?', userId);
}

export const wallet = row;
export const getStars = async (userId) => Number((await row(userId)).stars);

// Saldo + n, mai sotto zero e mai oltre il massimo. Il conto lo fa il database in
// un colpo solo: due premi nello stesso momento si sommano sempre.
const plus = `CASE WHEN economy.stars + ? < 0 THEN 0 WHEN economy.stars + ? > ${MAX_STARS} THEN ${MAX_STARS} ELSE economy.stars + ? END`;

export async function addStars(userId, amount) {
  const n = Math.round(amount);
  const r = await run(`INSERT INTO economy (user_id, stars) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET stars = ${plus} RETURNING stars`,
    userId, Math.max(0, Math.min(MAX_STARS, n)), n, n, n);
  return Number(r.stars);
}

// Toglie le stelle solo se ci sono tutte: il saldo nuovo, oppure null se non bastano.
export async function spendStars(userId, amount) {
  const r = await run('UPDATE economy SET stars = stars - ? WHERE user_id = ? AND stars >= ? RETURNING stars', amount, userId, amount);
  return r ? Number(r.stars) : null;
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
  const taken = (streak) => Object.assign(new Error('già preso'), { next: nextMidnight(), streak });
  if (w.daily_day === today) throw taken(w.streak);
  const streak = w.daily_day === yesterday() ? w.streak + 1 : 1;
  const { dailyMin, dailyMax, streakDays } = cfg();
  const streakBonus = Math.min(streak - 1, streakDays - 1) / (streakDays - 1); // 0 → 1
  const base = rand(dailyMin, dailyMax);
  const amount = Math.round(base * (1 + streakBonus) * levelMultiplier(level) * extra);
  // giorno, serie e stelle insieme, e solo se oggi non l'ha già preso (doppio clic)
  const r = await run(`UPDATE economy SET daily_day = ?, streak = ?, stars = ${plus} WHERE user_id = ? AND (daily_day IS NULL OR daily_day <> ?) RETURNING stars`,
    today, streak, amount, amount, amount, userId, today);
  if (!r) throw taken(streak);
  const total = Number(r.stars);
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
  // stelle e limite del giorno si controllano di nuovo mentre si tolgono: due comandi insieme non li superano
  const r = await run(`UPDATE economy SET stars = stars - ?, paid_amount = CASE WHEN paid_day = ? THEN paid_amount ELSE 0 END + ?, paid_day = ?
    WHERE user_id = ? AND stars >= ? AND CASE WHEN paid_day = ? THEN paid_amount ELSE 0 END + ? <= ? RETURNING paid_amount`,
  amount, today, amount, today, fromId, amount, today, amount, limit);
  if (!r) fail('Non è andata: il tuo saldo è appena cambiato. Riprova.');
  try { await addStars(toId, amount); } catch (err) { await addStars(fromId, amount); throw err; }
  return { left: limit - Number(r.paid_amount) };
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
