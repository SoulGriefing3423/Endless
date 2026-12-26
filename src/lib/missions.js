// Missioni: tre al giorno, uguali per tutti (così chi cerca compagnia per la
// vocale o il counting la trova). Le stelle arrivano da sole appena una è finita.
import { createHash } from 'node:crypto';
import { get, run } from './db.js';
import { getSettings } from './settings.js';
import { addStars, romeDay } from './economy.js';
import { missionsCard } from './cards.js';

const cfg = () => getSettings('missions');
const many = (n, one, more) => (n === 1 ? one : more.replace('#', n));
export const KINDS = {
  messages: { icon: 'chat', title: (n) => many(n, 'Scrivi un messaggio', 'Scrivi # messaggi'), hint: 'In qualsiasi chat del server' },
  replies: { icon: 'link', title: (n) => many(n, 'Rispondi a un messaggio', 'Rispondi a # messaggi'), hint: 'Di altre persone, con "Rispondi"' },
  voice: { icon: 'mic', title: (n) => `${n} minuti in vocale`, hint: 'Con almeno un\'altra persona, microfono acceso' },
  games: { icon: 'dice', title: (n) => many(n, 'Gioca una partita', 'Gioca # partite'), hint: 'Con /gioca o /sfida' },
  counting: { icon: 'hash', title: (n) => many(n, 'Conta un numero', 'Conta # numeri'), hint: 'Nel canale counting, a turno con gli altri' },
  daily: { icon: 'gift', title: () => 'Prendi il giornaliero', hint: 'Con /giornaliero' },
};
// Una facile, una media e una difficile: [cosa, quante]
const POOL = [
  [['messages', 5], ['daily', 1], ['games', 1], ['replies', 1]],
  [['messages', 15], ['replies', 3], ['games', 3], ['counting', 3]],
  [['voice', 15], ['messages', 30], ['replies', 8], ['voice', 30]],
];

// Scelte dalla data: stesso giorno, stesse missioni, anche dopo un riavvio. Mai due uguali.
export function missionsOf(day) {
  const used = new Set();
  return POOL.map((options, k) => {
    const start = createHash('sha1').update(`${day}:${k}`).digest().readUInt32BE(0) % options.length;
    const [kind, goal] = [...options.slice(start), ...options.slice(0, start)].find(([x]) => !used.has(x));
    used.add(kind);
    return { kind, goal, stars: cfg().stars[k], icon: KINDS[kind].icon, title: KINDS[kind].title(goal), hint: KINDS[kind].hint };
  });
}

// Qualcuno ha fatto qualcosa. Ritorna le missioni finite adesso (di solito nessuna).
export async function bump(userId, kind, n = 1, day = romeDay()) {
  if (!cfg().enabled || !KINDS[kind]) return [];
  const list = missionsOf(day);
  if (!list.some((m) => m.kind === kind)) return []; // oggi non serve: niente database
  const row = await run(`INSERT INTO missions (user_id, day, ${kind}) VALUES (?, ?, ?) ON CONFLICT (user_id, day) DO UPDATE SET ${kind} = missions.${kind} + ? RETURNING *`, userId, day, n, n);
  const won = [];
  let done = Number(row.done);
  // chi segna il bit dà le stelle: due cose insieme non le danno due volte
  const claim = async (bit, stars, what) => {
    const r = await run('UPDATE missions SET done = done + ? WHERE user_id = ? AND day = ? AND (done & ?) = 0 RETURNING done', bit, userId, day, bit);
    if (!r) return;
    done = Number(r.done);
    await addStars(userId, stars);
    won.push({ ...what, stars });
  };
  for (const [k, m] of list.entries()) if (Number(row[m.kind]) >= m.goal && !(done & (1 << k))) await claim(1 << k, m.stars, m);
  if ((done & 7) === 7 && !(done & 8)) await claim(8, cfg().bonus, { title: 'Tutte e tre' });
  return won;
}
// Per i posti dove non deve mai dare errore (giochi, vocale, counting).
export const bumpQuiet = (userId, kind, n) => bump(userId, kind, n).catch((err) => { console.error('Missioni:', err.message); return []; });

export async function missionsImage(userId, day = romeDay()) {
  const row = await get('SELECT * FROM missions WHERE user_id = ? AND day = ?', userId, day);
  const done = Number(row?.done ?? 0);
  const missions = missionsOf(day).map((m, k) => ({ ...m, have: Number(row?.[m.kind] ?? 0), done: Boolean(done & (1 << k)) }));
  const date = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${day}T12:00:00Z`));
  return missionsCard({
    date: date[0].toUpperCase() + date.slice(1), missions, bonus: cfg().bonus, all: Boolean(done & 8),
    total: missions.filter((m) => m.done).reduce((t, m) => t + m.stars, 0) + (done & 8 ? cfg().bonus : 0),
  });
}

// Una volta al giorno: via i conti vecchi (dopo un mese non servono più a niente).
export const cleanMissions = () => run('DELETE FROM missions WHERE day < ?', romeDay(Date.now() - 30 * 86_400_000));
