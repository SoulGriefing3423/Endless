// Il gioco del server: ognuno ha la sua astronave e la fa crescere con le stelle.
// - La nave estrae cristalli da sola, finché la stiva è piena: poi si raccolgono.
// - Le STELLE si spendono per i 4 pezzi (trivella, stiva, motore, radar).
// - I CRISTALLI servono a tre cose: viaggiare verso il pianeta dopo, venderli per
//   stelle (con un massimo al giorno) o donarli alla Stazione Endless.
// - La STAZIONE è l'obiettivo di tutti: ogni livello dà a tutto il server più XP e
//   più stelle, e un premio a chi ha donato.
// Le stelle che si guadagnano hanno sempre un limite: la nave è soprattutto un posto
// dove spenderle, così restano preziose anche per i gradi dello shop.
// Finché `ships.live` è spento il gioco è in prova: si gioca con stelle finte (quelle
// vere non si toccano), niente ruoli e niente bonus al server.
import { all, claimFile, get, run } from './db.js';
import { addStars, getStars, romeDay, spendStars } from './economy.js';
import { badWord } from './chatguard.js';
import { checkBadge } from './perks.js';
import { hasTier, tierPerk } from './shop.js';
import { getSettings } from './settings.js';
import { setStationLevel } from './stationbonus.js';
import { inLine } from './lock.js';
import { PAINTS } from './space.js';

const HOUR = 3_600_000;
const oops = (text) => { throw Object.assign(new Error(text), { userMessage: text }); };
export const fmt = (n) => Number(n ?? 0).toLocaleString('it-IT', { useGrouping: 'always' });

// ─── I pezzi della nave ───────────────────────────────────────────────────

export const MAX = 10;
export const MODULES = {
  drill: { name: 'Trivella', the: 'la trivella', icon: 'hammer', colors: ['#c9cfe6', '#7d84a8'], base: 150, does: 'più cristalli ogni ora' },
  cargo: { name: 'Stiva', the: 'la stiva', icon: 'chest', colors: ['#ffc24d', '#e08a1a'], base: 120, does: 'lavora più ore da sola' },
  engine: { name: 'Motore', the: 'il motore', icon: 'flame', colors: ['#ff8a5c', '#e0457b'], base: 200, does: 'pianeti più lontani, viaggi più corti' },
  radar: { name: 'Radar', the: 'il radar', icon: 'radar', colors: ['#7fe0ff', '#3498db'], base: 150, does: 'vendi più cristalli ogni giorno' },
};
const RATE = [12, 18, 26, 36, 48, 62, 78, 96, 116, 140]; // trivella: cristalli all'ora
const HOLD = [4, 5, 6, 8, 10, 12, 14, 16, 20, 24]; // stiva: ore prima di riempirsi
export const MARKET = [60, 90, 120, 150, 190, 230, 270, 320, 380, 450]; // radar: stelle al giorno vendendo
export const PER_STAR = 10; // cristalli per una stella
export const costOf = (key, level) => (level >= MAX ? null : Math.round((MODULES[key].base * 1.6 ** (level - 1)) / 10) * 10);

// ─── Il viaggio ───────────────────────────────────────────────────────────
// engine: livello del motore che serve · fuel: cristalli · hours: durata · stars: premio all'arrivo
export const ROUTE = [
  { key: 'terra', name: 'Terra' },
  { key: 'luna', name: 'Luna', on: 'sulla Luna', engine: 1, fuel: 150, hours: 0.5, stars: 200 },
  { key: 'marte', name: 'Marte', on: 'su Marte', engine: 2, fuel: 500, hours: 1, stars: 400 },
  { key: 'giove', name: 'Giove', on: 'su Giove', engine: 3, fuel: 1200, hours: 2, stars: 700 },
  { key: 'saturno', name: 'Saturno', on: 'su Saturno', engine: 4, fuel: 2500, hours: 3, stars: 1000 },
  { key: 'urano', name: 'Urano', on: 'su Urano', engine: 5, fuel: 4500, hours: 4, stars: 1400 },
  { key: 'nettuno', name: 'Nettuno', on: 'su Nettuno', engine: 6, fuel: 7500, hours: 6, stars: 1900 },
  { key: 'plutone', name: 'Plutone', on: 'su Plutone', engine: 7, fuel: 12000, hours: 8, stars: 2500 },
  { key: 'andromeda', name: 'Andromeda', on: 'ad Andromeda', engine: 8, fuel: 20000, hours: 12, stars: 3500 },
  { key: 'buconero', name: 'Buco nero', on: 'al buco nero', engine: 9, fuel: 32000, hours: 16, stars: 5000 },
  { key: 'endless', name: 'Pianeta Endless', on: 'sul Pianeta Endless', engine: 10, fuel: 50000, hours: 24, stars: 10000 },
];
export const PLANET_BONUS = 8; // % di cristalli in più per ogni pianeta raggiunto
// I titoli: un ruolo che cambia andando avanti.
export const RANKS = [
  { planet: 3, name: '🛰️・Esploratore', color: '#7fe0ff' },
  { planet: 6, name: '🚀・Capitano', color: '#ff8a5c' },
  { planet: 10, name: '🌌・Ammiraglio', color: '#c77bff' },
];
export const LAUNCH = 'meta/astronavi-lancio'; // c'è solo da quando il gioco è aperto a tutti
const START = 150; // cristalli di partenza: bastano per il primo viaggio

// I colori della nave; due sono dei gradi dello shop.
export const PAINT_NAMES = { rosso: 'Rosso', blu: 'Blu', verde: 'Verde', viola: 'Viola', rosa: 'Rosa', arancio: 'Arancio', nero: 'Nero', oro: 'Oro' };
export const PAINT_TIER = { nero: 'premium', oro: 'titanium' };

// ─── Il portafoglio: stelle vere, o finte durante la prova ────────────────

export const isLive = () => Boolean(getSettings('ships').live);
const real = (row) => (row ? Number(row.test_stars) : null);
export const purse = async (userId) => (isLive() ? getStars(userId) : real(await get('SELECT test_stars FROM ships WHERE user_id = ?', userId)) ?? 0);
const spend = async (userId, n) => (isLive() ? spendStars(userId, n) : real(await run('UPDATE ships SET test_stars = test_stars - ? WHERE user_id = ? AND test_stars >= ? RETURNING test_stars', n, userId, n)));
async function earn(userId, n, tries = 3) {
  if (!isLive()) return real(await run('UPDATE ships SET test_stars = test_stars + ? WHERE user_id = ? RETURNING test_stars', n, userId)) ?? 0;
  // un premio non va perso perché il database ha avuto un attimo di vuoto
  try { return await addStars(userId, n); } catch (err) { if (tries <= 1) throw err; await new Promise((r) => setTimeout(r, 1500)); return earn(userId, n, tries - 1); }
}

// ─── La nave di ognuno ────────────────────────────────────────────────────

const NUM = ['drill', 'cargo', 'engine', 'radar', 'crystals', 'collected_at', 'planet', 'sold', 'mined', 'donated', 'spent', 'test_stars', 'created_at'];
const clean = (row) => { if (!row) return null; const s = { ...row }; for (const k of NUM) s[k] = Number(s[k]); for (const k of ['trip_to', 'trip_from', 'trip_until']) s[k] = s[k] == null ? null : Number(s[k]); return s; };
const pilots = new Set(); // chi ha una nave: gli altri non costano niente al database
export async function loadShips() {
  // la prima volta che il gioco apre a tutti si riparte da zero: via le navi di prova (una volta sola)
  const launched = isLive() && await claimFile(LAUNCH, Buffer.from(String(Date.now())));
  if (launched) for (const t of ['ships', 'station', 'station_gifts']) await run(`DELETE FROM ${t}`);
  pilots.clear();
  for (const r of await all('SELECT user_id FROM ships')) pilots.add(r.user_id);
  const st = await station();
  setStationLevel(isLive() ? st.level : 0); // in prova il server non riceve niente
  return { ships: pilots.size, launched };
}
export const shipOf = async (userId) => clean(await get('SELECT * FROM ships WHERE user_id = ?', userId));
export async function openShip(userId, now = Date.now()) {
  const made = await run('INSERT INTO ships (user_id, crystals, collected_at, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO NOTHING RETURNING *', userId, START, now, now);
  pilots.add(userId);
  return { ship: made ? clean(made) : await shipOf(userId), created: Boolean(made) };
}

// Quanto estrae all'ora: trivella, pianeti raggiunti e grado dello shop.
export const tierBonus = (member) => (member ? tierPerk(member, 'daily', 0) : 0);
export const rateOf = (ship, member = null) => RATE[ship.drill - 1] * (1 + (ship.planet * PLANET_BONUS) / 100) * (1 + tierBonus(member) / 100);
export const holdOf = (ship) => HOLD[ship.cargo - 1];
export const marketOf = (ship) => MARKET[ship.radar - 1];
export const soldToday = (ship, now = Date.now()) => (ship.sold_day === romeDay(now) ? ship.sold : 0);
export function pendingOf(ship, member = null, now = Date.now()) {
  const rate = rateOf(ship, member), hours = Math.max(0, (now - ship.collected_at) / HOUR), max = holdOf(ship);
  const amount = Math.floor(rate * Math.min(hours, max) + 1e-6);
  return { amount, capacity: Math.floor(rate * max), rate, full: hours >= max, fullAt: ship.collected_at + max * HOUR, left: Math.max(0, hours - amount / rate) };
}
export const levelOf = (ship) => ship.drill + ship.cargo + ship.engine + ship.radar - 3; // da 1 a 37

// Mette in cassa quello che è stato estratto finora. Il controllo sull'ora di
// prima evita di raccogliere due volte con due clic insieme.
async function settle(ship, member, now = Date.now()) {
  const p = pendingOf(ship, member, now);
  if (!p.amount) return { ship, got: 0 };
  const at = Math.round(p.full ? now : now - p.left * HOUR); // la frazione non ancora intera resta da parte
  const row = await run('UPDATE ships SET crystals = crystals + ?, mined = mined + ?, collected_at = ? WHERE user_id = ? AND collected_at = ? RETURNING *', p.amount, p.amount, at, ship.user_id, ship.collected_at);
  return row ? { ship: clean(row), got: p.amount } : { ship: await shipOf(ship.user_id), got: 0 };
}
const need = async (userId) => (await shipOf(userId)) ?? oops('Non hai ancora un\'astronave: aprila con `/astronave`.');
const mine = (userId, fn) => inLine(`nave:${userId}`, fn); // una cosa alla volta per persona

export const collect = (member, now) => mine(member.id, async () => {
  const r = await settle(await need(member.id), member, now);
  if (!r.got) oops('La stiva è ancora vuota: torna tra qualche minuto.');
  return r;
});

// from: il livello che si vedeva sul pulsante. Due clic veloci non comprano due livelli.
export const upgrade = (member, key, from = null) => mine(member.id, async () => {
  if (!MODULES[key]) oops('Pezzo sconosciuto.');
  const ship = await need(member.id), level = ship[key], cost = costOf(key, level);
  if (!cost) oops(`${MODULES[key].name}: è già al livello massimo.`);
  if (from != null && Number(from) !== level) oops(`${MODULES[key].name}: è già al livello **${level}**. Per il prossimo servono **${fmt(cost)}** stelle.`);
  const have = await purse(member.id), few = () => oops(`Per migliorare ${MODULES[key].the} servono **${fmt(cost)}** stelle, tu ne hai **${fmt(have)}**.`);
  if (have < cost) few();
  await settle(ship, member); // quello estratto finora si conta con il livello di prima
  const left = await spend(member.id, cost);
  if (left === null) few();
  const row = await run(`UPDATE ships SET ${key} = ${key} + 1, spent = spent + ? WHERE user_id = ? AND ${key} = ? RETURNING *`, cost, member.id, level).catch(async (err) => { await earn(member.id, cost); throw err; });
  if (!row) { await earn(member.id, cost); oops('Il pezzo è appena cambiato: riprova.'); }
  return { ship: clean(row), cost, level: level + 1, stars: left };
});

// ─── Viaggi ───────────────────────────────────────────────────────────────

export const nextStop = (ship) => ROUTE[ship.planet + 1] ?? null;
export const tripMs = (stop, ship) => Math.round(stop.hours * HOUR * (1 - 0.04 * (ship.engine - 1)));
export const depart = (member, to, now = Date.now()) => mine(member.id, async () => {
  let ship = await need(member.id);
  if (ship.trip_to != null) oops('Sei già in viaggio!');
  const stop = nextStop(ship);
  if (!stop) oops('Hai raggiunto tutti i pianeti: complimenti, Ammiraglio!');
  if (to != null && to !== ship.planet + 1) oops('La rotta è cambiata: riapri la mappa.');
  if (ship.engine < stop.engine) oops(`Per arrivare ${stop.on} serve il motore al livello **${stop.engine}**.`);
  ship = (await settle(ship, member, now)).ship;
  const until = now + tripMs(stop, ship);
  const row = await run('UPDATE ships SET crystals = crystals - ?, trip_to = ?, trip_from = ?, trip_until = ? WHERE user_id = ? AND trip_to IS NULL AND planet = ? AND crystals >= ? RETURNING *', stop.fuel, ship.planet + 1, now, until, member.id, ship.planet, stop.fuel);
  if (!row) oops(`Per il viaggio servono **${fmt(stop.fuel)}** cristalli, tu ne hai **${fmt(ship.crystals)}**.`);
  return { ship: clean(row), stop, until };
});

// Chi è arrivato: il pianeta è suo e riceve il premio, una volta sola.
export const arrive = (userId, member = null, now = Date.now()) => mine(userId, async () => {
  const ship = await shipOf(userId);
  if (!ship || ship.trip_to == null || ship.trip_until > now) return null;
  await settle(ship, member, now);
  const row = await run('UPDATE ships SET planet = trip_to, trip_to = NULL, trip_from = NULL, trip_until = NULL WHERE user_id = ? AND trip_to = ? RETURNING *', userId, ship.trip_to);
  if (!row) return null;
  const stop = ROUTE[ship.trip_to];
  await earn(userId, stop.stars);
  return { ship: clean(row), stop };
});
export const arrivals = async (now = Date.now()) => (await all('SELECT user_id FROM ships WHERE trip_to IS NOT NULL AND trip_until <= ?', now)).map((r) => r.user_id);

// ─── Mercato e stazione ───────────────────────────────────────────────────

// Quante stelle può fare oggi vendendo tutto: contano anche i cristalli ancora in stiva.
export const canSell = (ship, member = null, now = Date.now()) => Math.max(0, Math.min(marketOf(ship) - soldToday(ship, now), Math.floor((ship.crystals + pendingOf(ship, member, now).amount) / PER_STAR)));

// Vende cristalli per `want` stelle (10 l'una), fino al massimo del giorno.
export const sell = (member, want, now = Date.now()) => mine(member.id, async () => {
  const ship = (await settle(await need(member.id), member, now)).ship, day = romeDay(now), left = marketOf(ship) - soldToday(ship, now);
  if (left <= 0) oops(`Per oggi il mercato è pieno: hai già venduto per **${fmt(marketOf(ship))}** stelle. Con il radar più alto vendi di più.`);
  const stars = Math.min(Math.floor(want), left, Math.floor(ship.crystals / PER_STAR)), used = stars * PER_STAR;
  if (!(stars > 0)) oops(`Servono almeno **${PER_STAR}** cristalli per una stella.`);
  const row = await run(`UPDATE ships SET crystals = crystals - ?, sold = CASE WHEN sold_day = ? THEN sold ELSE 0 END + ?, sold_day = ?
    WHERE user_id = ? AND crystals >= ? AND CASE WHEN sold_day = ? THEN sold ELSE 0 END + ? <= ? RETURNING *`, used, day, stars, day, member.id, used, day, stars, marketOf(ship));
  if (!row) oops('Qualcosa è appena cambiato: riprova.');
  return { ship: clean(row), stars, used, total: await earn(member.id, stars) };
});

// Cosa serve per ogni livello della stazione, e le stelle divise tra chi ha donato.
export const STATION = [2000, 5000, 12000, 25000, 45000, 75000, 120000, 180000, 260000, 400000];
export const stationPrize = (level) => level * 1000;
export async function station() {
  const r = (await get("SELECT * FROM station WHERE id = 'main'")) ?? await run("INSERT INTO station (id) VALUES ('main') ON CONFLICT (id) DO UPDATE SET level = station.level RETURNING *");
  const level = Number(r.level);
  return { level, crystals: Number(r.crystals), goal: STATION[level] ?? null };
}
export const topDonors = (limit = 5) => all('SELECT user_id, donated FROM ships WHERE donated > 0 ORDER BY donated DESC LIMIT ?', limit);

const addGift = (userId, level, n) => run('INSERT INTO station_gifts (user_id, level, crystals) VALUES (?, ?, ?) ON CONFLICT (user_id, level) DO UPDATE SET crystals = station_gifts.crystals + ?', userId, level, n, n);
// (una donazione alla volta per tutto il server: così i premi si dividono giusti)
export const donate = (member, amount) => mine(member.id, () => inLine('stazione', async () => {
  const ship = (await settle(await need(member.id), member)).ship, st = await station();
  if (!st.goal) oops('La stazione è completa: ce l\'avete fatta tutti insieme!');
  const room = STATION.slice(st.level).reduce((sum, goal) => sum + goal, 0) - st.crystals; // non se ne prendono più di quanti ne servono
  const n = Math.min(ship.crystals, Math.floor(amount), room);
  if (!(n > 0)) oops('Non hai cristalli da donare: raccogli prima quelli in stiva.');
  const row = await run('UPDATE ships SET crystals = crystals - ?, donated = donated + ? WHERE user_id = ? AND crystals >= ? RETURNING *', n, n, member.id, n);
  if (!row) oops('Qualcosa è appena cambiato: riprova.');
  await run("UPDATE station SET crystals = crystals + ? WHERE id = 'main'", n);
  await addGift(member.id, st.level + 1, n);
  return { ship: clean(row), given: n, ups: await levelUp(member.id) };
}));

// Sale di livello finché i cristalli bastano. Il premio si divide tra chi ha donato per
// quel livello; quello che avanza dall'ultima donazione conta per il livello dopo.
async function levelUp(donorId) {
  const ups = [];
  for (;;) {
    const st = await station();
    if (!st.goal || st.crystals < st.goal) break;
    const row = await run("UPDATE station SET level = level + 1, crystals = crystals - ? WHERE id = 'main' AND level = ? AND crystals >= ? RETURNING level, crystals", st.goal, st.level, st.goal);
    if (!row) continue; // l'ha già fatto un'altra copia del bot
    const level = Number(row.level), extra = Number(row.crystals);
    if (extra > 0 && STATION[level]) { await run('UPDATE station_gifts SET crystals = crystals - ? WHERE user_id = ? AND level = ?', extra, donorId, level); await addGift(donorId, level + 1, extra); }
    const gifts = await all('SELECT user_id, crystals FROM station_gifts WHERE level = ? AND crystals > 0', level), sum = gifts.reduce((t, g) => t + Number(g.crystals), 0);
    if (isLive()) setStationLevel(level);
    const winners = [];
    for (const g of gifts) { const stars = Math.floor((stationPrize(level) * Number(g.crystals)) / sum); if (stars) { await earn(g.user_id, stars); winners.push({ user_id: g.user_id, stars }); } }
    ups.push({ level, winners: winners.sort((a, b) => b.stars - a.stars) });
  }
  return ups;
}

// ─── Nome, colore, classifica e carburante dalla chat ─────────────────────

export const rename = (member, text) => mine(member.id, async () => {
  await need(member.id);
  const c = checkBadge(text); // stesse regole del distintivo: 2-20 caratteri, niente link né nomi dello staff
  if (badWord(text)) oops('Questo nome non si può usare: scegline un altro.');
  if (c.error) oops(c.error.replace('Il distintivo', 'Il nome').replace('nella scheda', 'nelle grafiche'));
  return clean(await run('UPDATE ships SET name = ? WHERE user_id = ? RETURNING *', c.text, member.id));
});
export const canPaint = (member, color, tester = false) => !PAINT_TIER[color] || tester || hasTier(member, PAINT_TIER[color]);
export const paint = (member, color, tester = false) => mine(member.id, async () => {
  await need(member.id);
  if (!PAINTS[color]) oops('Colore sconosciuto.');
  if (!canPaint(member, color, tester)) oops(`Il colore ${PAINT_NAMES[color]} è di chi ha Endless ${PAINT_TIER[color] === 'premium' ? 'Premium' : 'Titanium'}.`);
  return clean(await run('UPDATE ships SET color = ? WHERE user_id = ? RETURNING *', color, member.id));
});

// Tutte le navi, dalla più lontana (chi le mostra toglie chi non è più nel server).
export const ranking = async () => (await all('SELECT * FROM ships ORDER BY planet DESC, (drill + cargo + engine + radar) DESC, mined DESC, created_at')).map(clean);

// Chi partecipa al server va più veloce: qualche cristallo per ogni messaggio che dà XP e minuto in vocale.
export const CHAT_FUEL = 2, VOICE_FUEL = 1;
export async function refuel(userId, n) {
  if (!pilots.has(userId)) return;
  await run('UPDATE ships SET crystals = crystals + ?, mined = mined + ? WHERE user_id = ?', n, n, userId).catch((err) => console.error('Astronavi:', err.message));
}

// ─── Strumenti di prova (solo finché il gioco non è aperto a tutti) ───────

const onlyTest = () => { if (isLive()) oops('Gli strumenti di prova sono spenti: adesso si gioca davvero.'); };
export const TEST_HOURS = { ora: 1, mezza: 12 };
export const testShip = (userId, tool) => mine(userId, async () => {
  onlyTest(); await need(userId);
  const h = TEST_HOURS[tool];
  // andare avanti nel tempo = spostare indietro l'ultima raccolta e il viaggio in corso
  if (h) return clean(await run('UPDATE ships SET collected_at = collected_at - ?, trip_from = trip_from - ?, trip_until = trip_until - ?, sold = CASE WHEN ? = 1 THEN sold ELSE 0 END WHERE user_id = ? RETURNING *', h * HOUR, h * HOUR, h * HOUR, h, userId));
  if (tool === 'stelle') return clean(await run('UPDATE ships SET test_stars = test_stars + 10000 WHERE user_id = ? RETURNING *', userId));
  if (tool === 'cristalli') return clean(await run('UPDATE ships SET crystals = crystals + 5000 WHERE user_id = ? RETURNING *', userId));
  if (tool === 'zero') { await run('DELETE FROM ships WHERE user_id = ?', userId); return null; }
  return oops('Strumento sconosciuto.');
});
export async function testStation(tool) {
  onlyTest(); const st = await station();
  if (tool === 'zero') { await run("UPDATE station SET level = 0, crystals = 0 WHERE id = 'main'"); await run('DELETE FROM station_gifts'); return station(); }
  if (!st.goal) oops('La stazione è già completa: riparti da zero.');
  await run("UPDATE station SET crystals = ? WHERE id = 'main' AND level = ?", st.goal - 100, st.level); // ne mancano 100: li dona chi prova
  return station();
}
