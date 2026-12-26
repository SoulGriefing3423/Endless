// Minigiochi con le stelle: testa o croce, dadi, slot e blackjack contro il
// banco; sasso-carta-forbici e tris contro un altro utente; il forziere che
// compare in chat. Ogni messaggio è un'immagine grande con i pulsanti sotto.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, ModalBuilder, OverwriteType, PermissionFlagsBits, TextDisplayBuilder, TextInputBuilder,
  TextInputStyle, UserSelectMenuBuilder,
} from 'discord.js';
import { createHash, randomBytes } from 'node:crypto';
import { all, run, loadFile, saveFile } from './db.js';
import { MAX_STARS, addStars, fmt, getStars, wallet } from './economy.js';
import { bumpQuiet } from './missions.js';
import { getSettings, updateSettings } from './settings.js';
import { findText } from './channels.js';
import { e } from './theme.js';
import { isTester } from './testmode.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { chestFactor, maxBetFor, memberOf } from './shop.js';
import { blackjackCard, chestCard, coinCard, diceCard, duelCard, slotCard, trisCard } from './gamecards.js';
import { backToTop } from './backtotop.js';
import { seasonTag } from './season.js';

const cfg = () => getSettings('games');
const rand = (min, max) => Math.floor(min + Math.random() * (max - min + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const LAYOUT = 'v2'; // v2: si gioca nei thread, pulsante Sfida

export class GameError extends Error {
  constructor(message) { super(message); this.userMessage = message; }
}
const fail = (message) => { throw new GameError(message); };

// ─── Puntate e stelle ─────────────────────────────────────────────────────

// "100", "1.000", "1,5k", "metà", "tutto"
// Il saldo serve solo per «metà» e «tutto»: per un numero il controllo lo fa
// direttamente il database quando toglie le stelle (una richiesta in meno).
export const needsBalance = (raw) => !/^[\d.,]+k?$/i.test(String(raw ?? '').trim().replace(/\s+/g, ''));
export async function readBet(raw, userId) {
  return parseBet(raw, needsBalance(raw) ? await getStars(userId) : null, betCap(userId));
}

// La puntata massima di una persona: quella dei giochi, più alta con i gradi dello shop.
export const betCap = (userId, member = null) => maxBetFor(member ?? memberOf(userId), cfg().maxBet);

export function parseBet(raw, balance = null, maxBet = cfg().maxBet) {
  const { minBet } = cfg();
  const s = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
  let n;
  if (['tutto', 'all', 'max', 'allin'].includes(s)) n = Math.min(balance, maxBet);
  else if (['metà', 'meta', 'half'].includes(s)) n = Math.floor(balance / 2);
  else {
    const m = s.replace(/\.(?=\d{3}(\D|$))/g, '').match(/^(\d+(?:[.,]\d+)?)(k)?$/);
    if (!m) fail('Scrivi una puntata valida: un numero, «metà» o «tutto».');
    n = Math.floor(Number(m[1].replace(',', '.')) * (m[2] ? 1000 : 1));
  }
  if (!Number.isFinite(n) || n < minBet) fail(`La puntata minima è **${fmt(minBet)}** stelle.`);
  if (n > maxBet) fail(`La puntata massima è **${fmt(maxBet)}** stelle.`);
  if (balance !== null && n > balance) fail(`Non hai abbastanza stelle: ne hai **${fmt(balance)}**.`);
  return n;
}

// Toglie la puntata in un colpo solo, così due giocate insieme non vanno sotto zero.
// Se la riga non c'è ancora (mai avuto stelle) la creiamo e riproviamo.
async function moveStars(userId, sql, ...args) {
  let row = await run(sql, ...args);
  if (!row) { await wallet(userId); row = await run(sql, ...args); }
  if (!row) fail(`Non hai abbastanza stelle: ne hai **${fmt(await getStars(userId))}**.`);
  return Number(row.stars);
}
export const takeStars = (userId, amount) => moveStars(userId,
  'UPDATE economy SET stars = stars - ? WHERE user_id = ? AND stars >= ? RETURNING stars', amount, userId, amount);

// Giochi istantanei: puntata tolta e vincita aggiunta in una sola richiesta.
// (ogni partita conta anche per le missioni del giorno)
const settleBet = (userId, bet, back) => played(userId, moveStars(userId,
  'UPDATE economy SET stars = CASE WHEN stars - ? + ? > ? THEN CAST(? AS BIGINT) ELSE stars - ? + ? END WHERE user_id = ? AND stars >= ? RETURNING stars',
  bet, back, MAX_STARS, MAX_STARS, bet, back, userId, bet));
const played = async (userId, result) => { const r = await result; await bumpQuiet(userId, 'games'); return r; };

// Puntate di partite ancora aperte: le segniamo, così se il bot si riavvia a metà
// partita (es. a ogni aggiornamento) tornano a chi le aveva puntate.
const hold = (key, userId, amount) => run('INSERT INTO game_escrow (game_key, user_id, amount, created_at) VALUES (?, ?, ?, ?)', key, userId, amount, Date.now());
// Chi toglie le righe ha il diritto di pagare: durante un aggiornamento girano due
// copie del bot e la partita non deve essere sia rimborsata sia pagata.
const release = (key) => all('DELETE FROM game_escrow WHERE game_key = ? RETURNING user_id, amount', key);
const giveBack = async (rows) => { for (const r of rows) await addStars(r.user_id, Number(r.amount)); };
const refunded = () => fail('Il bot si è appena aggiornato: la puntata è già tornata a chi l\'aveva messa.');
export async function refundOpenGames() {
  const rows = await all('DELETE FROM game_escrow RETURNING user_id, amount');
  await giveBack(rows);
  return rows.length;
}

// Una giocata ogni 2 secondi a testa: niente spam di pulsanti.
const lastPlay = new Map();
function cooldown(userId) {
  const now = Date.now();
  if (now - (lastPlay.get(userId) ?? 0) < 2000) fail('Piano! Aspetta un attimo tra una giocata e l\'altra.');
  lastPlay.set(userId, now);
}

export const who = (user, member = null) => ({
  id: user.id,
  name: member?.displayName ?? user.globalName ?? user.username,
  avatar: user.displayAvatarURL?.({ extension: 'png', size: 256 }) ?? null,
});

// Messaggio: solo l'immagine e i pulsanti (più l'eventuale menzione per avvisare).
function payload(file, buffer, rows = [], { mention = null } = {}) {
  const components = [];
  if (mention) components.push(new TextDisplayBuilder().setContent(mention.map((id) => `<@${id}>`).join(' ')));
  components.push(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${file}`)), ...rows);
  return {
    flags: MessageFlags.IsComponentsV2, components,
    files: [new AttachmentBuilder(buffer, { name: file })],
    allowedMentions: { users: mention ?? [] },
  };
}
const btn = (id, label, style = ButtonStyle.Secondary, emoji = null, disabled = false) => {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
  if (emoji) b.setEmoji(emoji);
  return b;
};

// "Rigioca" e "Raddoppia" sotto ogni risultato.
function againRow(userId, game, bet, choice = '') {
  const max = betCap(userId);
  return new ActionRowBuilder().addComponents(
    btn(`game:again:${userId}:${game}:${bet}:${choice}`, 'Rigioca', ButtonStyle.Primary, '🔁'),
    btn(`game:again:${userId}:${game}:${bet * 2}:${choice}`, `Raddoppia (${fmt(bet * 2)})`, ButtonStyle.Secondary, '✖️', bet * 2 > max),
    ...(game === 'moneta' ? [btn(`game:again:${userId}:moneta:${bet}:${choice === 'testa' ? 'croce' : 'testa'}`, choice === 'testa' ? 'Punta su croce' : 'Punta su testa')] : []),
    closeButton(),
  );
}

// "Chiudi": cancella il tavolo (il thread) quando hai finito di giocare.
export const closeButton = () => btn('game:close', 'Chiudi', ButtonStyle.Danger, '🚪');

// ─── Canale dei giochi ────────────────────────────────────────────────────

export async function gamesChannel(guild, { create = false } = {}) {
  const id = cfg().channel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return saved;
  const found = findText(guild, (n) => /・(giochi|gioca|casin[oò])$/i.test(n));
  if (found) { updateSettings('games', (v) => { v.channel = found.id; }); return found; }
  if (!create) return null;
  // vicino a ・bots, con gli stessi permessi della categoria (prigione compresa)
  const near = findText(guild, (n) => /・bots?$/i.test(n)) ?? findText(guild, (n) => /・general$/i.test(n));
  const parent = near?.parent ?? null;
  const overwrites = parent ? parent.permissionOverwrites.cache.map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield })) : [];
  const channel = await guild.channels.create({
    name: '🎰・giochi', type: ChannelType.GuildText, parent: parent?.id ?? null, permissionOverwrites: overwrites,
    topic: 'Gioca le tue stelle: testa o croce, dadi, slot e blackjack. Sfida qualcuno con /sfida.', reason: 'Canale dei minigiochi',
  });
  if (near && near.parentId === channel.parentId) await channel.setPosition(near.position + 1).catch(() => {});
  updateSettings('games', (v) => { v.channel = channel.id; });
  return channel;
}

// Si gioca solo nel canale dei giochi (chi prova il bot può ovunque).
export async function checkChannel(interaction) {
  const channel = interaction.guild && await gamesChannel(interaction.guild);
  if (!channel || interaction.channelId === channel.id || interaction.channel?.parentId === channel.id || isTester(interaction.member)) return;
  fail(`Si gioca in ${channel}.`);
}

// ─── Testa o croce, dadi, slot ────────────────────────────────────────────

const outcomeOf = (diff) => (diff > 0 ? 'win' : diff < 0 ? 'lose' : 'push');

export async function playCoin(user, bet, choice) {
  cooldown(user.id);
  const side = Math.random() < 0.5 ? 'testa' : 'croce';
  const win = side === choice;
  const balance = await settleBet(user.id, bet, win ? bet * 2 : 0);
  const img = await coinCard({ bet, choice, side, outcome: win ? 'win' : 'lose', delta: win ? bet : -bet, balance });
  return payload('moneta.webp', img, [againRow(user.id, 'moneta', bet, choice)]);
}

export async function playDice(user, bet, member, bank) {
  cooldown(user.id);
  const mine = [rand(1, 6), rand(1, 6)], theirs = [rand(1, 6), rand(1, 6)];
  const outcome = outcomeOf(mine[0] + mine[1] - theirs[0] - theirs[1]);
  const balance = await settleBet(user.id, bet, outcome === 'win' ? bet * 2 : outcome === 'push' ? bet : 0);
  const img = await diceCard({ you: who(user, member), bank, bet, mine, theirs, outcome, delta: outcome === 'win' ? bet : outcome === 'lose' ? -bet : 0, balance });
  return payload('dadi.webp', img, [againRow(user.id, 'dadi', bet)]);
}

// Più un simbolo è raro, più paga. Restituisce circa il 95% delle puntate.
export const SLOT = {
  seven: { weight: 1, three: 100, name: '7' },
  Gemma: { weight: 2, three: 50, name: 'Gemma' },
  Corona: { weight: 3, three: 25, name: 'Corona' },
  Trofeo: { weight: 4, three: 15, name: 'Trofeo' },
  Moneta: { weight: 5, three: 10, name: 'Moneta' },
  Stella: { weight: 6, three: 8, name: 'Stella' },
  Fulmine: { weight: 7, three: 5, name: 'Fulmine' },
};
export const SLOT_PAIR = 1.5, SLOT_TWO_SEVENS = 5;
const spinOne = () => {
  const total = Object.values(SLOT).reduce((t, s) => t + s.weight, 0);
  let r = Math.random() * total;
  for (const [k, s] of Object.entries(SLOT)) { r -= s.weight; if (r < 0) return k; }
  return 'Fulmine';
};
export function slotResult(line) {
  const [a, b, c] = line;
  if (a === b && b === c) return { mult: SLOT[a].three, combo: `3 × ${SLOT[a].name} · x${SLOT[a].three}` };
  if (line.filter((s) => s === 'seven').length === 2) return { mult: SLOT_TWO_SEVENS, combo: `2 × 7 · x${SLOT_TWO_SEVENS}` };
  if (a === b || b === c || a === c) return { mult: SLOT_PAIR, combo: 'Coppia · x1,5' };
  return { mult: 0, combo: 'Niente questa volta' };
}

export async function playSlot(user, bet) {
  cooldown(user.id);
  const reels = [0, 1, 2].map(() => [spinOne(), spinOne(), spinOne()]);
  const { mult, combo } = slotResult(reels.map((r) => r[1]));
  const won = Math.floor(bet * mult);
  const balance = await settleBet(user.id, bet, won);
  const outcome = won > bet ? 'win' : won === bet ? 'push' : 'lose';
  const img = await slotCard({ bet, reels, outcome, delta: won - bet, balance, combo });
  return payload('slot.webp', img, [againRow(user.id, 'slot', bet)]);
}

// ─── Blackjack ────────────────────────────────────────────────────────────

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const newDeck = () => {
  const deck = [];
  for (const s of ['h', 'd', 's', 'c']) for (const r of RANKS) deck.push({ r, s });
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return deck;
};
export function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    if (c.r === 'A') { total += 11; aces++; } else total += ['J', 'Q', 'K'].includes(c.r) ? 10 : Number(c.r);
  }
  while (total > 21 && aces) { total -= 10; aces--; }
  return total;
}
const isBlackjack = (cards) => cards.length === 2 && handValue(cards) === 21;

const tables = new Map(); // userId → partita
const BJ_IDLE = 120_000;

function bjButtons(t) {
  return new ActionRowBuilder().addComponents(
    btn(`game:bj:hit:${t.user.id}`, 'Carta', ButtonStyle.Primary, '🃏'),
    btn(`game:bj:stand:${t.user.id}`, 'Stai', ButtonStyle.Secondary, '✋'),
    btn(`game:bj:double:${t.user.id}`, `Raddoppia (${fmt(t.bet * 2)})`, ButtonStyle.Success, '✖️', t.player.length !== 2),
  );
}

async function bjRender(t, final = null) {
  const balance = t.balance;
  const img = await blackjackCard({
    bet: t.bet, dealer: t.dealer, player: t.player, hideDealer: !final,
    dealerTotal: handValue(t.dealer), playerTotal: handValue(t.player),
    outcome: final?.outcome ?? null, delta: final?.delta ?? 0, balance, note: final?.note ?? null,
  });
  return payload('blackjack.webp', img, [final ? againRow(t.user.id, 'blackjack', t.baseBet) : bjButtons(t)]);
}

async function bjFinish(t, { natural = false } = {}) {
  clearTimeout(t.timer);
  tables.delete(t.user.id);
  if (!(await release(`bj:${t.user.id}`)).length) refunded();
  const p = handValue(t.player);
  if (p <= 21 && !natural) while (handValue(t.dealer) < 17) t.dealer.push(t.deck.pop());
  const d = handValue(t.dealer);
  let outcome, back;
  if (p > 21) { outcome = 'lose'; back = 0; }
  else if (natural && !isBlackjack(t.dealer)) { outcome = 'win'; back = Math.floor(t.bet * 2.5); }
  else if (isBlackjack(t.dealer) && !isBlackjack(t.player)) { outcome = 'lose'; back = 0; }
  else if (d > 21 || p > d) { outcome = 'win'; back = t.bet * 2; }
  else if (p === d) { outcome = 'push'; back = t.bet; }
  else { outcome = 'lose'; back = 0; }
  if (back) t.balance = await addStars(t.user.id, back);
  await bumpQuiet(t.user.id, 'games');
  return bjRender(t, { outcome, delta: back - t.bet });
}

// Se non tocchi niente per 2 minuti, stai con quello che hai.
function bjIdle(t) {
  clearTimeout(t.timer);
  t.timer = setTimeout(async () => {
    if (tables.get(t.user.id) !== t) return;
    const done = await bjFinish(t).catch(() => null);
    if (done && t.message) await t.message.edit({ ...done, attachments: [] }).catch(() => {});
  }, BJ_IDLE);
  t.timer.unref?.();
}

const starting = new Set(); // chi sta aprendo un tavolo in questo momento
export async function startBlackjack(user, bet) {
  if (tables.has(user.id) || starting.has(user.id)) fail('Hai già una partita di blackjack aperta: finiscila prima.');
  cooldown(user.id);
  starting.add(user.id);
  try { return await openTable(user, bet); } finally { starting.delete(user.id); }
}

async function openTable(user, bet) {
  await giveBack(await release(`bj:${user.id}`)); // una puntata rimasta appesa torna indietro
  const balance = await takeStars(user.id, bet);
  try { await hold(`bj:${user.id}`, user.id, bet); } catch (err) { await addStars(user.id, bet); throw err; }
  const deck = newDeck();
  const t = { user: { id: user.id }, bet, baseBet: bet, balance, deck, player: [deck.pop()], dealer: [deck.pop()], message: null, timer: null };
  t.player.push(deck.pop()); t.dealer.push(deck.pop());
  tables.set(user.id, t);
  if (isBlackjack(t.player) || isBlackjack(t.dealer)) return { payload: await bjFinish(t, { natural: isBlackjack(t.player) }), table: null };
  bjIdle(t);
  return { payload: await bjRender(t), table: t };
}

export async function blackjackAction(userId, action) {
  const t = tables.get(userId);
  if (!t) fail('Questa partita è già finita.');
  if (t.busy) fail('Un attimo: sto già raddoppiando.');
  if (action === 'double') {
    if (t.player.length !== 2) fail('Puoi raddoppiare solo con le prime due carte.');
    // finché le stelle non sono tolte la partita è ferma: un secondo clic non raddoppia due volte
    t.busy = true;
    clearTimeout(t.timer);
    try {
      t.balance = await takeStars(userId, t.bet);
      try { await hold(`bj:${userId}`, userId, t.bet); } catch (err) { await addStars(userId, t.bet); throw err; }
    } catch (err) { t.busy = false; bjIdle(t); throw err; }
    t.bet *= 2;
    t.player.push(t.deck.pop());
    return bjFinish(t);
  }
  if (action === 'hit') {
    t.player.push(t.deck.pop());
    if (handValue(t.player) >= 21) return bjFinish(t);
    bjIdle(t);
    return bjRender(t);
  }
  return bjFinish(t);
}
export const blackjackTable = (userId) => tables.get(userId) ?? null;

// ─── Sfide tra utenti: sasso-carta-forbici e tris ─────────────────────────

const duels = new Map();
const INVITE_MS = 120_000, MOVE_MS = 120_000;
export const DUEL_GAMES = { rps: 'Sasso, carta, forbici', tris: 'Tris' };
const BEATS = { sasso: 'forbici', carta: 'sasso', forbici: 'carta' };
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

function duelTimer(d, ms, onTimeout) {
  clearTimeout(d.timer);
  d.timer = setTimeout(async () => {
    if (duels.get(d.id) !== d) return;
    const out = await onTimeout().catch(() => null);
    if (out && d.message) await d.message.edit({ ...out, attachments: [] }).catch(() => {});
  }, ms);
  d.timer.unref?.();
}

async function duelRender(d, { final = false } = {}) {
  if (d.game === 'tris' && d.phase !== 'invite' && d.phase !== 'expired' && d.phase !== 'declined') {
    const img = await trisCard({ x: d.marks.x, o: d.marks.o, board: d.board, turn: d.turn, winner: d.winnerMark, line: d.line, bet: d.bet, draw: d.draw });
    const rows = [0, 1, 2].map((r) => new ActionRowBuilder().addComponents([0, 1, 2].map((c) => {
      const i = r * 3 + c, mark = d.board[i];
      const b = new ButtonBuilder().setCustomId(`game:d:t:${d.id}:${i}`).setStyle(mark === 'x' ? ButtonStyle.Primary : mark === 'o' ? ButtonStyle.Danger : ButtonStyle.Secondary).setDisabled(Boolean(mark) || final);
      return mark ? b.setEmoji(mark === 'x' ? '✖️' : '⭕') : b.setLabel(String(i + 1));
    })));
    if (final) rows.push(doneRow(d));
    return payload('tris.webp', img, rows);
  }
  const img = await duelCard({
    a: { ...d.a, ready: Boolean(d.choices[d.a.id]), choice: d.choices[d.a.id] }, b: { ...d.b, ready: Boolean(d.choices[d.b.id]), choice: d.choices[d.b.id] },
    bet: d.bet, phase: d.phase, winner: d.winner, title: DUEL_GAMES[d.game], hands: d.game === 'rps',
  });
  let rows = [];
  if (d.phase === 'invite') {
    rows = [new ActionRowBuilder().addComponents(
      btn(`game:d:accept:${d.id}`, 'Accetta', ButtonStyle.Success, '✅'),
      btn(`game:d:decline:${d.id}`, 'Rifiuta', ButtonStyle.Danger, '✖️'),
    )];
  } else if (d.phase === 'choose') {
    rows = [new ActionRowBuilder().addComponents(
      btn(`game:d:rps:${d.id}:sasso`, 'Sasso', ButtonStyle.Secondary, '🪨'),
      btn(`game:d:rps:${d.id}:carta`, 'Carta', ButtonStyle.Secondary, '📄'),
      btn(`game:d:rps:${d.id}:forbici`, 'Forbici', ButtonStyle.Secondary, '✂️'),
    )];
  } else if (d.phase === 'done') {
    rows = [doneRow(d)];
  }
  return payload('sfida.webp', img, rows, { mention: d.phase === 'invite' ? [d.b.id] : null });
}

// Finita la sfida: rivincita, un'altra sfida (anche con un'altra persona) o chiudi.
const doneRow = (d) => new ActionRowBuilder().addComponents(
  btn(`game:d:rematch:${d.id}`, 'Rivincita', ButtonStyle.Primary, '🔁'),
  btn('game:duel', 'Nuova sfida', ButtonStyle.Secondary, '⚔️'),
  closeButton(),
);

// ─── Preparare una sfida (nel thread) ─────────────────────────────────────
// 1. scegli il gioco → 2. la puntata (vuota = amichevole) → 3. chi sfidi.

export async function duelSetupPayload(user, member) {
  const img = await duelCard({ a: who(user, member), b: { id: '?', name: '?' }, bet: 0, phase: 'setup', title: 'Nuova sfida', hands: false, headline: 'Nuova sfida', note: 'Prima scegli il gioco qui sotto' });
  return payload('sfida.webp', img, [new ActionRowBuilder().addComponents(
    btn(`game:dset:g:${user.id}:rps`, DUEL_GAMES.rps, ButtonStyle.Primary, '✂️'),
    btn(`game:dset:g:${user.id}:tris`, DUEL_GAMES.tris, ButtonStyle.Primary, '⭕'),
    closeButton(),
  )]);
}

export function duelBetModal(userId, game, max = cfg().maxBet) {
  return new ModalBuilder().setCustomId(`game:dset:bet:${userId}:${game}`).setTitle(`${DUEL_GAMES[game]} · puntata`).addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('puntata').setLabel('Quante stelle a testa? (vuoto = amichevole)').setStyle(TextInputStyle.Short)
        .setPlaceholder(`es. 100 (da ${fmt(cfg().minBet)} a ${fmt(max)}), o lascia vuoto`).setRequired(false).setMaxLength(12),
    ),
  );
}

export async function duelPickPayload(user, member, game, bet) {
  if (!DUEL_GAMES[game]) fail('Gioco non valido.');
  const img = await duelCard({ a: who(user, member), b: { id: '?', name: '?' }, bet, phase: 'setup', title: DUEL_GAMES[game], hands: false, note: 'Scegli chi sfidare qui sotto' });
  return payload('sfida.webp', img, [
    new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`game:dset:who:${user.id}:${game}:${bet}`).setPlaceholder('Chi vuoi sfidare?').setMinValues(1).setMaxValues(1)),
    new ActionRowBuilder().addComponents(btn('game:duel:back', 'Cambia gioco', ButtonStyle.Secondary, '↩️'), closeButton()),
  ]);
}

export async function createDuel(a, b, game, bet) {
  if (b.bot) fail('I bot non giocano: sfida una persona.');
  if (a.id === b.id) fail('Non puoi sfidare te stesso/a.');
  if (!DUEL_GAMES[game]) fail('Gioco non valido.');
  if ([...duels.values()].some((d) => d.phase === 'invite' && d.a.id === a.id)) fail('Hai già una sfida in attesa.');
  if (bet) {
    const { minBet } = cfg();
    // in una sfida vale la puntata massima più bassa dei due
    const maxBet = Math.min(betCap(a.id), betCap(b.id));
    if (bet < minBet || bet > maxBet) fail(`La puntata va da **${fmt(minBet)}** a **${fmt(maxBet)}** stelle.`);
    { const have = await getStars(a.id); if (have < bet) fail(`Non hai abbastanza stelle: ne hai **${fmt(have)}**.`); }
  }
  const d = { id: randomBytes(4).toString('hex'), game, a, b, bet, phase: 'invite', choices: {}, winner: null, message: null, timer: null };
  duels.set(d.id, d);
  inviteTimer(d);
  return { duel: d, payload: await duelRender(d) };
}
const inviteTimer = (d) => duelTimer(d, INVITE_MS, async () => { d.phase = 'expired'; duels.delete(d.id); return duelRender(d); });
export const getDuel = (id) => duels.get(id) ?? null;

export async function acceptDuel(d, userId) {
  if (userId !== d.b.id) fail('Questa sfida non è per te.');
  if (d.phase !== 'invite') fail('Questa sfida è già partita.');
  // da qui la sfida è presa: un secondo clic su "Accetta" non toglie altre stelle
  d.phase = 'starting';
  clearTimeout(d.timer);
  if (d.bet) {
    const paid = [];
    try {
      await takeStars(d.a.id, d.bet).catch((err) => { throw err instanceof GameError ? new GameError(`${d.a.name} non ha più abbastanza stelle per questa sfida.`) : err; });
      paid.push(d.a.id);
      await takeStars(d.b.id, d.bet).catch((err) => { throw err instanceof GameError ? new GameError(`Non hai abbastanza stelle: servono **${fmt(d.bet)}**.`) : err; });
      paid.push(d.b.id);
      await run('INSERT INTO game_escrow (game_key, user_id, amount, created_at) VALUES (?, ?, ?, ?), (?, ?, ?, ?)',
        `d:${d.id}`, d.a.id, d.bet, Date.now(), `d:${d.id}`, d.b.id, d.bet, Date.now());
    } catch (err) {
      for (const id of paid) await addStars(id, d.bet).catch((x) => console.error('Sfida (rimborso):', x.message));
      d.phase = 'invite';
      inviteTimer(d);
      throw err;
    }
  }
  if (d.game === 'rps') {
    d.phase = 'choose';
    duelTimer(d, MOVE_MS, () => rpsTimeout(d));
  } else {
    d.phase = 'play';
    d.board = Array(9).fill(null);
    // chi inizia lo decide la moneta
    const first = Math.random() < 0.5 ? d.a : d.b;
    d.marks = { x: first, o: first === d.a ? d.b : d.a };
    d.turn = 'x';
    duelTimer(d, MOVE_MS, () => trisTimeout(d));
  }
  return duelRender(d);
}

export async function declineDuel(d, userId) {
  if (![d.a.id, d.b.id].includes(userId)) fail('Questa sfida non è per te.');
  if (d.phase !== 'invite') fail('Questa sfida è già partita.');
  clearTimeout(d.timer);
  d.phase = userId === d.a.id ? 'expired' : 'declined';
  duels.delete(d.id);
  return duelRender(d);
}

async function settle(d, winnerId) {
  clearTimeout(d.timer);
  duels.delete(d.id);
  d.rematch = { game: d.game, a: d.a, b: d.b, bet: d.bet };
  rememberRematch(d);
  for (const p of [d.a, d.b]) await bumpQuiet(p.id, 'games');
  if (!d.bet) return;
  if (!(await release(`d:${d.id}`)).length) refunded();
  if (winnerId) await addStars(winnerId, d.bet * 2);
  else { await addStars(d.a.id, d.bet); await addStars(d.b.id, d.bet); }
}

export async function rpsChoose(d, userId, choice) {
  if (![d.a.id, d.b.id].includes(userId)) fail('Questa sfida non è per te.');
  if (d.phase !== 'choose') fail('Non è il momento di scegliere.');
  if (!BEATS[choice]) fail('Scelta non valida.');
  if (d.choices[userId]) fail('Hai già scelto: aspetta l\'altro/a.');
  d.choices[userId] = choice;
  const ca = d.choices[d.a.id], cb = d.choices[d.b.id];
  if (ca && cb) {
    d.phase = 'done';
    d.winner = ca === cb ? null : BEATS[ca] === cb ? d.a.id : d.b.id;
    await settle(d, d.winner);
  }
  return duelRender(d);
}

async function rpsTimeout(d) {
  // vince chi ha scelto; se nessuno ha scelto, si restituisce tutto
  const chose = [d.a, d.b].filter((p) => d.choices[p.id]);
  d.phase = 'done';
  d.winner = chose.length === 1 ? chose[0].id : null;
  await settle(d, d.winner);
  return duelRender(d, { final: true });
}

export async function trisMove(d, userId, cell) {
  if (d.phase !== 'play') fail('Questa partita è finita.');
  const player = d.marks[d.turn];
  if (userId !== player.id) fail([d.a.id, d.b.id].includes(userId) ? 'Non è il tuo turno.' : 'Questa partita non è tua.');
  if (d.board[cell]) fail('Casella già presa.');
  d.board[cell] = d.turn;
  const line = LINES.find((l) => l.every((i) => d.board[i] === d.turn));
  if (line) {
    d.phase = 'done'; d.winnerMark = d.turn; d.line = line;
    await settle(d, player.id);
    return duelRender(d, { final: true });
  }
  if (d.board.every(Boolean)) {
    d.phase = 'done'; d.draw = true;
    await settle(d, null);
    return duelRender(d, { final: true });
  }
  d.turn = d.turn === 'x' ? 'o' : 'x';
  duelTimer(d, MOVE_MS, () => trisTimeout(d));
  return duelRender(d);
}

async function trisTimeout(d) {
  // chi non muove in tempo perde
  d.phase = 'done';
  d.winnerMark = d.turn === 'x' ? 'o' : 'x';
  await settle(d, d.marks[d.winnerMark].id);
  return duelRender(d, { final: true });
}

// La rivincita: la sfida la lancia chi preme il pulsante.
const finished = new Map(); // id → dati per la rivincita (max 200)
export function rememberRematch(d) {
  if (!d.rematch) return;
  finished.set(d.id, d.rematch);
  if (finished.size > 200) finished.delete(finished.keys().next().value);
}
export async function rematch(id, userId) {
  const r = finished.get(id);
  if (!r) fail('Questa sfida è troppo vecchia per la rivincita: lanciane una nuova con /sfida.');
  if (![r.a.id, r.b.id].includes(userId)) fail('La rivincita la possono chiedere solo i due giocatori.');
  const [a, b] = userId === r.a.id ? [r.a, r.b] : [r.b, r.a];
  return createDuel(a, { ...b, bot: false }, r.game, r.bet);
}

// ─── Forziere in chat ─────────────────────────────────────────────────────

const chest = { last: Date.now(), count: 0, wait: null };
const chests = new Map(); // id del messaggio → { amount, claimed }

export function dropChannel(guild) {
  const id = cfg().drop.channel;
  return (id && guild.channels.cache.get(id)) ?? findText(guild, (n) => /・general$/i.test(n)) ?? findText(guild, 'general');
}

function chestRow(open = true) {
  return new ActionRowBuilder().addComponents(btn('game:chest:open', 'Apri il forziere', ButtonStyle.Success, e.forziere, !open));
}

export async function spawnChest(channel, amount = null) {
  const s = cfg().drop;
  const value = amount ?? rand(s.min, s.max);
  const msg = await channel.send(payload('forziere.webp', await chestCard({ amount: value }), [chestRow()]));
  const entry = { amount: value, claimed: false, message: msg };
  chests.set(msg.id, entry);
  const t = setTimeout(async () => {
    if (entry.claimed) return;
    entry.claimed = true; chests.delete(msg.id);
    await msg.edit({ ...payload('forziere.webp', await chestCard({ amount: value, expired: true })), attachments: [] }).catch(() => {});
  }, s.lifetimeMinutes * 60_000);
  t.unref?.();
  chest.last = Date.now(); chest.count = 0; chest.wait = null;
  return msg;
}

// Chiamata a ogni messaggio in chat: ogni tanto compare un forziere.
export async function onChatMessage(message) {
  const s = cfg().drop;
  if (!s.enabled || message.author.bot || !message.guild) return;
  const channel = dropChannel(message.guild);
  if (!channel || message.channelId !== channel.id) return;
  chest.count++;
  chest.wait ??= rand(s.minMinutes, s.maxMinutes) * 60_000;
  if (chest.count < s.minMessages || Date.now() - chest.last < chest.wait) return;
  await spawnChest(channel);
}

export const chestOpen = (messageId) => Boolean(chests.get(messageId) && !chests.get(messageId).claimed);

export async function claimChest(messageId, user, member) {
  const entry = chests.get(messageId);
  if (!entry || entry.claimed) fail('Troppo tardi: qualcuno l\'ha già aperto.');
  entry.claimed = true; // prima di ogni await: chi arriva dopo trova già preso
  chests.delete(messageId);
  const amount = entry.amount * chestFactor(member); // Premium e Titanium lo prendono doppio
  await addStars(user.id, amount);
  return payload('forziere.webp', await chestCard({ amount, winner: who(user, member) }));
}

// ─── Il pannello del canale ───────────────────────────────────────────────

const VIOLET = ['#9b7bff', '#6a3ff0'];
async function panelPayload(guild, { draw = true } = {}) {
  const { minBet, maxBet } = cfg();
  const cover = {
    logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Giochi', icon: 'dice', mascot: 'giochi', look: COVER_LOOK, colors: VIOLET,
    lines: ['Gioca le tue stelle:', 'vinci, perdi, raddoppia.'],
  };
  const info = {
    colors: VIOLET, heading: 'SCEGLI IL GIOCO',
    rows: [
      { icon: 'coin', colors: ['#ffdc73', '#e09a1f'], title: 'Testa o croce', text: 'Scegli testa o croce: se indovini raddoppi.' },
      { icon: 'dice', colors: ['#6f7bff', '#4752e0'], title: 'Dadi', text: 'Due dadi a testa contro il banco.' },
      { icon: 'slot', colors: ['#ff8fb1', '#e0457b'], title: 'Slot', text: 'Tre uguali: fino a 100 volte la puntata.' },
      { icon: 'cards', colors: ['#2fd5a0', '#159b74'], title: 'Blackjack', text: 'Arriva più vicino a 21 del banco senza sballare.' },
      { icon: 'users', colors: ['#ff9b6b', '#e0602b'], title: 'Sfida qualcuno', text: 'Sasso carta forbici o tris contro qualcuno.' },
    ],
    factsHeading: 'COME FUNZIONA',
    facts: [
      { icon: 'lock', colors: VIOLET, title: 'Il tuo tavolo', text: 'Si gioca in un thread privato che vedi solo tu' },
      { icon: 'clock', colors: ['#8a90b8', '#3a3f5c'], title: 'Si chiude da solo', text: 'Con il pulsante Chiudi o dopo 2 giorni di pausa' },
    ],
    footer: `Puntate da ${fmt(minBet)} a ${fmt(maxBet)} stelle (fino a 50.000 con lo shop)`,
  };
  const components = [
    new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://giochi.png')),
    new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://giochi-info.png')),
    new ActionRowBuilder().addComponents(
      btn('game:bet:moneta:testa', 'Testa', ButtonStyle.Secondary, e.moneta),
      btn('game:bet:moneta:croce', 'Croce', ButtonStyle.Secondary, e.moneta),
      btn('game:bet:dadi', 'Dadi', ButtonStyle.Secondary, '🎲'),
      btn('game:bet:slot', 'Slot', ButtonStyle.Secondary, '🎰'),
      btn('game:bet:blackjack', 'Blackjack', ButtonStyle.Secondary, '🃏'),
    ),
    new ActionRowBuilder().addComponents(btn('game:duel', 'Sfida qualcuno', ButtonStyle.Primary, '⚔️')),
  ];
  const { logo, ...stable } = cover;
  const version = createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify([stable, info, components.map((c) => c.toJSON())])).digest('hex');
  const [a, b] = await drawAll(draw, () => [verticalCover(cover), verticalInfo(info)]);
  return {
    flags: MessageFlags.IsComponentsV2, components, version,
    files: [new AttachmentBuilder(a, { name: 'giochi.png' }), new AttachmentBuilder(b, { name: 'giochi-info.png' })],
  };
}

export async function publishGamesPanel(guild, { force = false } = {}) {
  const channel = await gamesChannel(guild, { create: true });
  if (!channel) return { skipped: 'canale dei giochi non trovato' };
  const locked = await lockGamesChannel(channel).catch((err) => { console.error('Canale dei giochi:', err.message); return 0; });
  const { version } = await panelPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/giochi-panel'))?.toString() ?? 'null');
  const old = cfg().panelMessageId ? await channel.messages.fetch(cfg().panelMessageId).catch(() => null) : null;
  if (locked) await clearOldMessages(channel, old?.id).catch(() => {});
  if (!force && old && meta?.version === version) {
    await backToTop('giochi', channel, [old.id]);
    return { skipped: locked ? 'già aggiornato (canale chiuso)' : 'già aggiornato', channel: channel.name };
  }
  const { version: _, ...p } = await panelPayload(guild);
  const msg = old ? await old.edit({ ...p, attachments: [] }) : await channel.send(p);
  updateSettings('games', (v) => { v.panelMessageId = msg.id; });
  await saveFile('meta/giochi-panel', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  await backToTop('giochi', channel, [msg.id]);
  return { published: true, channel: channel.name };
}

// Il canale dei giochi è chiuso: nessuno ci scrive né apre thread o mette
// reazioni (si gioca nei thread privati, dove invece si può scrivere).
// Restituisce quante modifiche ha fatto (0 = era già chiuso).
const CLOSED = { SendMessages: false, CreatePublicThreads: false, CreatePrivateThreads: false, AddReactions: false };
const CLOSED_BITS = [PermissionFlagsBits.SendMessages, PermissionFlagsBits.CreatePublicThreads, PermissionFlagsBits.CreatePrivateThreads, PermissionFlagsBits.AddReactions];
export async function lockGamesChannel(channel) {
  const guild = channel.guild, me = guild.members.me ?? { id: guild.client.user.id };
  let changed = 0;
  const closed = (ow) => ow && CLOSED_BITS.every((b) => ow.deny.has(b));
  const everyone = channel.permissionOverwrites.cache.get(guild.id);
  if (!closed(everyone) || !everyone.allow.has(PermissionFlagsBits.SendMessagesInThreads)) {
    await channel.permissionOverwrites.edit(guild.id, { ...CLOSED, SendMessagesInThreads: true }, { reason: 'Giochi: si gioca nei thread' }); changed++;
  }
  // ruoli che avevano il permesso di scrivere: lo perdono (qui c'è solo il pannello)
  for (const ow of channel.permissionOverwrites.cache.values()) {
    if (ow.type !== OverwriteType.Role || ow.id === guild.id) continue;
    if (!CLOSED_BITS.some((b) => ow.allow.has(b))) continue;
    await channel.permissionOverwrites.edit(ow.id, CLOSED, { reason: 'Giochi: si gioca nei thread' }); changed++;
  }
  // il bot invece deve poter scrivere e creare i thread
  const mine = channel.permissionOverwrites.cache.get(me.id);
  const need = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.CreatePrivateThreads, PermissionFlagsBits.ManageThreads, PermissionFlagsBits.SendMessagesInThreads, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ReadMessageHistory];
  if (!mine || !need.every((b) => mine.allow.has(b))) {
    await channel.permissionOverwrites.edit(me.id, { ViewChannel: true, SendMessages: true, CreatePrivateThreads: true, ManageThreads: true, SendMessagesInThreads: true, AttachFiles: true, ReadMessageHistory: true }, { type: OverwriteType.Member, reason: 'Giochi: il bot crea i tavoli' });
    changed++;
  }
  return changed;
}

// Appena chiuso il canale, via i vecchi risultati: resta solo il pannello.
async function clearOldMessages(channel, keepId) {
  const msgs = await channel.messages.fetch({ limit: 100 });
  const old = msgs.filter((m) => m.id !== keepId && !m.pinned);
  if (old.size) await channel.bulkDelete(old, true);
}

// Mentre il bot lavora: pulsanti spenti e quello premuto dice "Sto giocando…",
// così si vede subito che ha preso il clic. Le immagini restano quelle di prima.
export function busyComponents(message, customId, label = 'Sto giocando…', { busy = true } = {}) {
  return message.components.map((c) => {
    const j = c.toJSON ? c.toJSON() : c;
    if (j.type === 12) {
      return { ...j, items: j.items.map((it) => {
        const name = decodeURIComponent(String(it.media?.url ?? '').split('?')[0].split('/').pop());
        return { ...it, media: { url: `attachment://${name}` } };
      }) };
    }
    if (j.type === 1) {
      if (!busy) return j;
      return { ...j, components: j.components.map((b) => ({
        ...b, disabled: true,
        ...(b.custom_id === customId ? { label, emoji: { name: '⏳' } } : {}),
      })) };
    }
    return j;
  });
}

// Gli stessi componenti di prima (per rimetterli se la giocata non va a buon fine).
export const sameComponents = (message) => busyComponents(message, null, null, { busy: false });

// Modulo per la puntata (dai pulsanti del pannello).
export function betModal(game, choice = '', max = cfg().maxBet) {
  const names = { moneta: `Testa o croce · ${choice || 'testa'}`, dadi: 'Dadi', slot: 'Slot', blackjack: 'Blackjack' };
  return new ModalBuilder().setCustomId(`game:play:${game}:${choice}`).setTitle(names[game] ?? 'Gioca').addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('puntata').setLabel('Quante stelle punti?').setStyle(TextInputStyle.Short)
        .setPlaceholder(`es. 100, metà, tutto (da ${fmt(cfg().minBet)} a ${fmt(max)})`).setRequired(true).setMaxLength(12),
    ),
  );
}
