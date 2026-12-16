// Tavoli dei minigiochi: ogni giocatore gioca in un thread privato tutto suo,
// sotto il canale dei giochi (che resta chiuso: lì c'è solo il pannello).
// Le sfide hanno un thread a parte, dove entra anche l'avversario.
// Un tavolo si chiude con il pulsante "Chiudi" o da solo dopo 2 giorni senza giocare.
import { ChannelType, PermissionFlagsBits, ThreadAutoArchiveDuration } from 'discord.js';
import { all, get, run } from './db.js';
import { getSettings } from './settings.js';
import { gamesChannel, GameError } from './games.js';

const cfg = () => getSettings('games');
const fail = (message) => { throw new GameError(message); };
const NAMES = { solo: (n) => `🎰・${n}`, duel: (n) => `⚔️・sfida di ${n}` };

// È un tavolo dei giochi? (un thread sotto il canale dei giochi)
export const isGameThread = (channel) => Boolean(channel?.isThread?.() && cfg().channel && channel.parentId === cfg().channel);

export const threadRow = (threadId) => get('SELECT * FROM game_threads WHERE thread_id = ?', threadId);

// Ultima attività: la scriviamo al massimo ogni 5 minuti (non serve di più per 2 giorni).
const touched = new Map();
export function touchThread(threadId) {
  const now = Date.now();
  if (now - (touched.get(threadId) ?? 0) < 300_000) return;
  touched.set(threadId, now);
  run('UPDATE game_threads SET last_at = ? WHERE thread_id = ?', now, threadId).catch(() => {});
}

async function fetchThread(guild, id) {
  const t = guild.channels.cache.get(id) ?? await guild.channels.fetch(id).catch(() => null);
  return t?.isThread?.() ? t : null;
}

// Il tavolo di chi gioca: lo riapre se c'è già, altrimenti lo crea.
// Due clic veloci non creano due thread: aspettano lo stesso.
const pending = new Map();
export function tableThread(guild, user, member, kind = 'solo') {
  const key = `${user.id}:${kind}`;
  if (!pending.has(key)) pending.set(key, openThread(guild, user, member, kind).finally(() => pending.delete(key)));
  return pending.get(key);
}

async function openThread(guild, user, member, kind) {
  const old = await get('SELECT thread_id FROM game_threads WHERE owner_id = ? AND kind = ?', user.id, kind);
  if (old) {
    const t = await fetchThread(guild, old.thread_id);
    if (t) {
      if (t.archived) await t.setArchived(false).catch(() => {});
      await t.members.add(user.id).catch(() => {}); // se era uscito/a
      await run('UPDATE game_threads SET last_at = ? WHERE thread_id = ?', Date.now(), t.id);
      return t;
    }
    await run('DELETE FROM game_threads WHERE thread_id = ?', old.thread_id);
  }
  const channel = await gamesChannel(guild);
  if (!channel) fail('Non trovo il canale dei giochi.');
  const name = (member?.displayName ?? user.globalName ?? user.username ?? 'giocatore').slice(0, 80);
  const thread = await channel.threads.create({
    name: NAMES[kind](name), type: ChannelType.PrivateThread, invitable: false,
    autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek, reason: `Tavolo dei giochi di ${name}`,
  });
  await thread.members.add(user.id);
  await run('INSERT INTO game_threads (thread_id, owner_id, kind, guest_id, last_at) VALUES (?, ?, ?, NULL, ?)', thread.id, user.id, kind, Date.now());
  return thread;
}

// L'avversario entra nel thread della sfida (quello di prima, se c'era, esce).
export async function addGuest(thread, member) {
  if (!member) fail('Non trovo questa persona nel server.');
  const parent = thread.parent;
  if (parent && !parent.permissionsFor(member)?.has(PermissionFlagsBits.ViewChannel)) fail(`${member.displayName} non può vedere il canale dei giochi.`);
  const row = await threadRow(thread.id);
  if (row?.guest_id && row.guest_id !== member.id && row.guest_id !== row.owner_id) await thread.members.remove(row.guest_id).catch(() => {});
  await thread.members.add(member.id);
  await run('UPDATE game_threads SET guest_id = ?, last_at = ? WHERE thread_id = ?', member.id, Date.now(), thread.id);
}

// Chi può chiudere: il padrone del tavolo o il suo avversario.
export async function closeThread(thread, userId, { force = false } = {}) {
  const row = await threadRow(thread.id);
  if (!row) fail('Questo non è un tavolo dei giochi.');
  if (!force && ![row.owner_id, row.guest_id].includes(userId)) fail('Solo chi gioca a questo tavolo può chiuderlo.');
  await run('DELETE FROM game_threads WHERE thread_id = ?', thread.id);
  touched.delete(thread.id);
  await thread.delete('Tavolo dei giochi chiuso');
}

// Tavoli fermi da più di 2 giorni: si cancellano.
export async function sweepThreads(client) {
  const limit = Date.now() - cfg().threadIdleHours * 3_600_000;
  const rows = await all('SELECT thread_id FROM game_threads WHERE last_at < ?', limit);
  let removed = 0;
  for (const { thread_id: id } of rows) {
    const t = await client.channels.fetch(id).catch((err) => (err?.code === 10003 ? null : undefined));
    if (t === undefined) continue; // Discord non risponde: riproviamo dopo
    if (t) await t.delete('Tavolo dei giochi inattivo da 2 giorni').catch(() => {});
    await run('DELETE FROM game_threads WHERE thread_id = ?', id);
    touched.delete(id);
    removed++;
  }
  return removed;
}

export function startThreadSweeper(client) {
  const tick = () => sweepThreads(client)
    .then((n) => n && console.log(`🎰 Tavoli dei giochi chiusi per inattività: ${n}`))
    .catch((err) => console.error('Tavoli dei giochi:', err.message));
  tick();
  setInterval(tick, 30 * 60_000).unref?.();
}

// Thread cancellato a mano da Discord: lo togliamo dall'elenco.
export const forgetThread = (threadId) => run('DELETE FROM game_threads WHERE thread_id = ?', threadId).catch(() => {});
