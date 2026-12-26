// Counting: in "💯・counting" si conta insieme, un numero a testa.
// - Vale il numero giusto anche come calcolo (es. 5*20, (3+2)x4, 10:2).
// - Non si conta due volte di fila: il messaggio sparisce e il conto resta.
// - Numero sbagliato: si riparte da 1, a meno che il server abbia un
//   salvataggio (se ne guadagna uno ogni 100 numeri, massimo 3).
// - Ogni 100 numeri stelle a chi scrive il numero tondo; stelle anche a chi
//   supera il record del server.
// - I messaggi senza numero si ignorano: si può anche chiacchierare.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { all, get, loadFile, run, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { findText } from './channels.js';
import { addStars } from './economy.js';
import { bumpQuiet } from './missions.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { seasonTag } from './season.js';

const cfg = () => getSettings('counting');
const fmt = (n) => Number(n ?? 0).toLocaleString('it-IT');
const GREEN = ['#5ef0b0', '#1fae74'];
const BLUE = ['#6f7bff', '#4752e0'];
const GOLD = ['#ffe08a', '#e09a1f'];
const RED = ['#ff6b8a', '#d9346a'];
export const OLD_BOT = '510016054391734273'; // il vecchio bot "counting"

// ─── Lettura del numero ───────────────────────────────────────────────────

// Calcolatrice minima: + - * x × / : ÷ ^ e parentesi. Niente eval.
function evaluate(src) {
  const s = src.replace(/\s+/g, '');
  let i = 0;
  const peek = () => s[i];
  const number = () => {
    const m = /^\d+/.exec(s.slice(i));
    if (!m) throw new Error('numero');
    i += m[0].length;
    return Number(m[0]);
  };
  const primary = () => {
    if (peek() === '(') { i++; const v = expr(); if (peek() !== ')') throw new Error(')'); i++; return v; }
    return number();
  };
  const unary = () => (peek() === '-' ? (i++, -unary()) : peek() === '+' ? (i++, unary()) : primary());
  const power = () => {
    const base = unary();
    if (peek() !== '^') return base;
    i++;
    const exp = power();
    if (Math.abs(exp) > 64) throw new Error('troppo grande');
    return base ** exp;
  };
  const term = () => {
    let v = power();
    while (/[*x×/:÷]/i.test(peek() ?? '')) {
      const op = s[i++].toLowerCase();
      const r = power();
      v = op === '*' || op === 'x' || op === '×' ? v * r : v / r;
    }
    return v;
  };
  const expr = () => {
    let v = term();
    while (peek() === '+' || peek() === '-') { const op = s[i++]; const r = term(); v = op === '+' ? v + r : v - r; }
    return v;
  };
  const v = expr();
  if (i !== s.length) throw new Error('resto');
  return v;
}

// Il numero di un messaggio, o null se non è un tentativo di contare.
export function parseCount(content) {
  const text = String(content ?? '').trim();
  if (!/^[\d(+-]/.test(text)) return null;
  if (/^\d+[.,]\d/.test(text)) return null; // decimali o "1.000": non valgono
  const lead = /^[\d\s+\-*/x×:÷^()]+/i.exec(text)?.[0] ?? '';
  const candidates = [lead.trim(), lead.replace(/[\s+\-*/x×:÷^(]+$/i, '').trim()];
  for (const c of candidates) {
    if (!c || !/\d/.test(c)) continue;
    // "5 x" o "12 xd": la x è una parola, non un "per"
    if (/x$/i.test(c)) continue;
    try {
      const v = evaluate(c);
      if (Number.isInteger(v) && Math.abs(v) <= 1e12) return v;
      return null;
    } catch { /* prova il prossimo */ }
  }
  const plain = /^(\d+)(?!\d)/.exec(text);
  if (plain && !/^\d+\s*[x×]\s*\d/i.test(text)) return Number(plain[1]);
  return null;
}

// ─── Stato ────────────────────────────────────────────────────────────────

let state = null;
async function load() {
  if (state) return state;
  state = await get("SELECT * FROM counting_state WHERE id = 'main'");
  if (!state) {
    await run("INSERT INTO counting_state (id, current, record, saves, runs) VALUES ('main', 0, 0, 0, 0) ON CONFLICT (id) DO NOTHING");
    state = await get("SELECT * FROM counting_state WHERE id = 'main'");
    state.fresh = true;
  }
  for (const k of ['current', 'record', 'saves', 'runs']) state[k] = Number(state[k] ?? 0);
  return state;
}
async function save() {
  const s = state;
  await run("UPDATE counting_state SET current = ?, last_user = ?, last_message = ?, record = ?, record_at = ?, saves = ?, runs = ? WHERE id = 'main'",
    s.current, s.last_user ?? null, s.last_message ?? null, s.record, s.record_at ?? null, s.saves, s.runs);
}
export const countingState = async () => ({ ...(await load()) });
export function resetCache() { state = null; }

async function bumpUser(userId, { ok, n }) {
  const now = Date.now();
  if (ok) {
    await run(`INSERT INTO counting_users (user_id, counts, mistakes, best, last_at) VALUES (?, 1, 0, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET counts = counting_users.counts + 1, best = CASE WHEN counting_users.best < ? THEN ? ELSE counting_users.best END, last_at = ?`,
    userId, n, now, n, n, now);
  } else {
    await run(`INSERT INTO counting_users (user_id, counts, mistakes, best, last_at) VALUES (?, 0, 1, 0, ?)
      ON CONFLICT (user_id) DO UPDATE SET mistakes = counting_users.mistakes + 1, last_at = ?`, userId, now, now);
  }
}
export async function userStats(userId) {
  const r = await get('SELECT * FROM counting_users WHERE user_id = ?', userId);
  const counts = Number(r?.counts ?? 0);
  const rank = counts ? Number((await get('SELECT COUNT(*) AS n FROM counting_users WHERE counts > ?', counts)).n) + 1 : null;
  return { counts, mistakes: Number(r?.mistakes ?? 0), best: Number(r?.best ?? 0), rank };
}
export const topCounters = (limit = 6) => all('SELECT * FROM counting_users WHERE counts > 0 ORDER BY counts DESC, mistakes ASC LIMIT ?', limit);

// ─── Canale ───────────────────────────────────────────────────────────────

export function countingChannel(guild) {
  const id = cfg().channel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return saved;
  const found = findText(guild, (n) => /counting$/i.test(n));
  if (found) updateSettings('counting', (v) => { v.channel = found.id; });
  return found ?? null;
}

// La prima volta riprende il conto del vecchio bot: l'ultimo "Next number is
// **N**" oppure gli ultimi due numeri di fila scritti dagli utenti.
export async function resumeFromHistory(channel) {
  const msgs = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  if (!msgs) return null;
  const list = [...msgs.values()].sort((a, b) => b.createdTimestamp - a.createdTimestamp);
  for (let k = 0; k < list.length; k++) {
    const m = list[k];
    const next = m.author?.bot ? /next number is \**(\d+)\**/i.exec(m.content ?? '') : null;
    if (next) return { current: Number(next[1]) - 1, from: m };
    if (m.author?.bot) continue;
    const n = parseCount(m.content);
    if (n === null) continue;
    const prev = list.slice(k + 1).find((p) => !p.author?.bot && parseCount(p.content) !== null);
    if (prev && parseCount(prev.content) === n - 1) return { current: n, from: m };
  }
  return null;
}

// ─── Il conto ─────────────────────────────────────────────────────────────

let chain = Promise.resolve();
const serial = (fn) => (chain = chain.then(fn).catch((err) => console.error('Counting:', err.message)));
const react = (message, emoji) => message.react(emoji).catch(() => {});
const tempNotice = async (channel, content, ms = 6000) => {
  const m = await channel.send({ content, allowedMentions: { parse: [] } }).catch(() => null);
  if (m) setTimeout(() => m.delete().catch(() => {}), ms).unref?.();
};

// Ritorna cosa è successo (per le prove): null, 'ok', 'twice', 'saved', 'ruined'
export function handleMessage(message) {
  if (!message.inGuild() || message.author.bot) return Promise.resolve(null);
  const channel = countingChannel(message.guild);
  if (!channel || message.channelId !== channel.id) return Promise.resolve(null);
  const n = parseCount(message.content);
  if (n === null) return Promise.resolve(null);
  let result = null;
  return serial(async () => {
    const st = await load();
    const c = cfg();
    const expected = st.current + 1;
    const who = message.author.id;

    if (who === st.last_user) {
      await message.delete().catch(() => {});
      await tempNotice(channel, `⏳ <@${who}> non puoi contare due volte di fila: tocca a qualcun altro scrivere **${fmt(expected)}**.`);
      result = 'twice';
      return;
    }

    if (n === expected) {
      st.current = n; st.last_user = who; st.last_message = message.id;
      const notes = [];
      let stars = 0;
      await bumpQuiet(who, 'counting'); // missioni del giorno
      await react(message, n % c.milestone === 0 ? '💯' : '✅');
      if (n % c.milestone === 0 && c.milestoneStars > 0) { stars += c.milestoneStars; notes.push(`**${fmt(n)}**! +${fmt(c.milestoneStars)} ⭐ a <@${who}>`); }
      if (n % c.saveEvery === 0 && st.saves < c.maxSaves) {
        st.saves += 1;
        await react(message, '🛟');
        notes.push(`il server guadagna un salvataggio (**${st.saves}/${c.maxSaves}**)`);
      }
      if (n > st.record) {
        if (st.record > 0 && n === st.record + 1) {
          await react(message, '🏆');
          if (c.recordStars > 0) stars += c.recordStars;
          notes.push(`nuovo record del server, battuto il vecchio **${fmt(st.record)}**${c.recordStars > 0 ? ` (+${fmt(c.recordStars)} ⭐ a <@${who}>)` : ''}`);
        }
        st.record = n; st.record_at = Date.now();
      }
      await save();
      await bumpUser(who, { ok: true, n });
      if (stars) await addStars(who, stars);
      if (notes.length) await channel.send({ content: `🎉 ${notes.join(' · ')}`, allowedMentions: { parse: [] } }).catch(() => {});
      result = 'ok';
      return;
    }

    await react(message, '❌');
    await bumpUser(who, { ok: false, n });
    if (st.saves > 0) {
      st.saves -= 1;
      await save();
      await channel.send({
        content: `🛟 <@${who}> ha scritto **${fmt(n)}** invece di **${fmt(expected)}**, ma un salvataggio vi ha salvato! Ne restano **${st.saves}**. Il prossimo numero è ancora **${fmt(expected)}**.`,
        allowedMentions: { users: [who] },
      }).catch(() => {});
      result = 'saved';
      return;
    }
    const reached = st.current;
    st.current = 0; st.last_user = null; st.last_message = null; st.runs += 1;
    await save();
    await channel.send({
      content: `💥 <@${who}> ha sbagliato: ha scritto **${fmt(n)}**, toccava a **${fmt(expected)}**. Eravate arrivati a **${fmt(reached)}**. Si riparte: il prossimo numero è **1**. Record: **${fmt(st.record)}**.`,
      allowedMentions: { users: [who] },
    }).catch(() => {});
    result = 'ruined';
  }).then(() => result);
}

// Chi cancella o cambia l'ultimo numero non fa perdere il conto: il bot lo ricorda.
export function handleRemoved(message, how = 'cancellato') {
  if (!message.guildId) return Promise.resolve();
  return serial(async () => {
    const st = await load();
    if (!st.last_message || message.id !== st.last_message) return;
    if (how === 'modificato' && parseCount(message.content) === st.current) return;
    st.last_message = null;
    await save();
    const channel = message.channel ?? countingChannel(message.guild);
    await channel?.send({
      content: `⚠️ <@${st.last_user}> ha ${how} il suo numero: era **${fmt(st.current)}**. Il prossimo è **${fmt(st.current + 1)}**.`,
      allowedMentions: { parse: [] },
    }).catch(() => {});
  });
}

// Lo staff può rimettere il conto a mano (es. dopo un problema).
export function setCount(value, saves = null) {
  return serial(async () => {
    const st = await load();
    st.current = Math.max(0, value); st.last_user = null; st.last_message = null;
    if (st.current > st.record) { st.record = st.current; st.record_at = Date.now(); }
    if (saves !== null) st.saves = Math.max(0, Math.min(cfg().maxSaves, saves));
    await save();
  });
}

// ─── Grafiche ─────────────────────────────────────────────────────────────

const gallery = (...names) => new MediaGalleryBuilder().addItems(...names.map((n) => new MediaGalleryItemBuilder().setURL(`attachment://${n}`)));

export async function statsCard(member) {
  const st = await load();
  const me = await userStats(member.id);
  const c = cfg();
  return verticalInfo({
    colors: BLUE, heading: member.displayName.toUpperCase().slice(0, 28),
    tiers: [
      { icon: 'hash', colors: BLUE, title: 'Il server', pre: 'siamo a', big: fmt(st.current), post: `record ${fmt(st.record)}`, pill: `${st.saves}/${c.maxSaves} salvataggi` },
      { icon: 'star', colors: me.counts ? GREEN : GOLD, title: 'Tu', pre: 'numeri giusti', big: fmt(me.counts), post: me.rank ? `${me.rank}° in classifica` : 'inizia a contare', pill: `il più alto: ${fmt(me.best)}`, highlight: Boolean(me.counts) },
    ],
    facts: [
      { icon: 'check', colors: GREEN, title: 'Prossimo numero', text: `Tocca a chi scrive ${fmt(st.current + 1)}` },
      { icon: 'alert', colors: RED, title: `Errori · ${fmt(me.mistakes)}`, text: 'Numeri sbagliati che hai scritto' },
    ],
  });
}

export async function boardCard(guild) {
  const rows = await topCounters(6);
  const medal = ['1°', '2°', '3°', '4°', '5°', '6°'];
  const colors = [GOLD, ['#dfe3f2', '#8a90b8'], ['#ffb547', '#c2681b'], BLUE, BLUE, BLUE];
  const facts = await Promise.all(rows.map(async (r, k) => {
    const m = guild.members.cache.get(r.user_id) ?? await guild.members.fetch(r.user_id).catch(() => null);
    return { icon: k < 3 ? 'star' : 'hash', colors: colors[k], title: `${medal[k]} ${m?.displayName ?? 'Utente uscito'}`.slice(0, 40), text: `${fmt(r.counts)} numeri giusti · ${fmt(r.mistakes)} errori` };
  }));
  const st = await load();
  return verticalInfo({ colors: BLUE, heading: 'CLASSIFICA COUNTING', factsHeading: `RECORD DEL SERVER: ${fmt(st.record)}`, facts: facts.length ? facts : [{ icon: 'hash', colors: BLUE, title: 'Ancora nessuno', text: 'Scrivi 1 nel canale counting per iniziare' }] });
}

// ─── Pannello ─────────────────────────────────────────────────────────────

export async function panelPayload(guild, { draw = true } = {}) {
  const c = cfg();
  const cover = { logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Counting', icon: 'hash', mascot: 'counting', look: COVER_LOOK, colors: BLUE, lines: ['Contiamo insieme fino all\'infinito:', 'un numero a testa, senza sbagliare'] };
  const info = {
    colors: BLUE, heading: 'COME SI GIOCA',
    rows: [
      { icon: 'bars', colors: BLUE, title: 'Le mie statistiche', text: 'Numeri giusti, errori e il tuo record' },
      { icon: 'star', colors: GOLD, title: 'Classifica', text: 'Chi ha contato di più in Endless' },
    ],
    facts: [
      { icon: 'sparkle', colors: GREEN, title: 'Anche con i calcoli', text: '100 si scrive anche 5*20 o 200:2' },
      { icon: 'shield', colors: ['#a77bff', '#7344e0'], title: `Salvataggi · massimo ${c.maxSaves}`, text: `Uno ogni ${fmt(c.saveEvery)} numeri: salva il conto da un errore` },
      { icon: 'coin', colors: GOLD, title: 'Stelle', text: `+${fmt(c.milestoneStars)} ogni ${fmt(c.milestone)}, +${fmt(c.recordStars)} a chi batte il record` },
    ],
    steps: ['Il numero dopo', 'Mai due di fila', 'Sbagli? Da 1'],
    stepsHeading: 'LE REGOLE',
  };
  const [a, b] = await drawAll(draw, () => [verticalCover(cover), verticalInfo(info)]);
  const components = [
    gallery('counting.png', 'counting-regole.png'),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('counting:me').setLabel('Le mie statistiche').setStyle(ButtonStyle.Secondary).setEmoji('📊'),
      new ButtonBuilder().setCustomId('counting:top').setLabel('Classifica').setStyle(ButtonStyle.Secondary).setEmoji('🏆'),
    ),
  ];
  const { logo, ...stable } = cover;
  return {
    flags: MessageFlags.IsComponentsV2, components,
    files: [new AttachmentBuilder(a, { name: 'counting.png' }), new AttachmentBuilder(b, { name: 'counting-regole.png' })],
    version: createHash('sha1').update(seasonTag()).update('v1' + JSON.stringify([stable, info, components.map((x) => x.toJSON())])).digest('hex'),
  };
}

export async function setupCounting(guild, { force = false } = {}) {
  let channel = countingChannel(guild);
  let created = false;
  if (!channel) {
    const main = guild.channels.cache.find((ch) => ch.type === ChannelType.GuildCategory && /^main$/i.test(ch.name));
    channel = await guild.channels.create({ name: '💯・counting', type: ChannelType.GuildText, parent: main?.id, rateLimitPerUser: 5, reason: 'Counting' });
    updateSettings('counting', (v) => { v.channel = channel.id; });
    created = true;
  }
  // la prima volta riprende da dove era arrivato il vecchio bot
  const st = await load();
  let resumed = null;
  if (st.fresh) {
    delete st.fresh;
    const found = created ? null : await resumeFromHistory(channel);
    if (found && found.current > 0) {
      st.current = found.current; st.record = Math.max(st.record, found.current); st.last_user = found.from.author?.bot ? null : found.from.author?.id ?? null;
      await save();
      resumed = found.current;
    }
  }
  const { version } = await panelPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/counting-panel'))?.toString() ?? 'null');
  const id = cfg().panelMessageId;
  const old = id ? await channel.messages.fetch(id).catch(() => null) : null;
  let published = false;
  if (force || !old || meta?.version !== version) {
    const { version: _, ...payload } = await panelPayload(guild);
    const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
    if (!old) await msg.pin().catch(() => {});
    updateSettings('counting', (v) => { v.panelMessageId = msg.id; });
    await saveFile('meta/counting-panel', Buffer.from(JSON.stringify({ version, channel: channel.id })));
    published = true;
  }
  return { channel: channel.name, created, published, resumed, current: st.current, oldBot: guild.members.cache.has(OLD_BOT) };
}
