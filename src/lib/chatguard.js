// Guardia della chat, come il "calore" di Wick.
// Ogni messaggio scalda chi lo scrive (di più se ha menzioni, emoji, link, caps,
// ripetizioni…) e il calore scende da solo ogni secondo. A 100 scatta il mute,
// sempre più lungo se ci ricasca entro qualche ora. In più: filtro parole,
// link truffa, inviti, slowmode automatico e d'emergenza, blocco dei canali.
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { all, get, run } from './db.js';
import { getSettings } from './settings.js';
import { getRule } from './rules.js';
import { recordAction, sendLog } from './security.js';
import { e } from './theme.js';

const sec = () => getSettings('security');
const now = () => Date.now();

// ─── Testo: normalizzare per i filtri ─────────────────────────────────────

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '€': 'e' };
let lastText = null, lastNorm = ''; // lo stesso messaggio si normalizza più volte: si ricorda l'ultimo
export function normalize(text) {
  if (text !== lastText) { lastNorm = clean(text); lastText = text; }
  return lastNorm;
}
function clean(text) {
  return (text ?? '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    // "p0rc0", "n3gr0": i numeri valgono come lettere solo dentro le parole
    .split(/\s+/).map((t) => (/[a-z]/.test(t) ? t.replace(/[0134578@$€]/g, (c) => LEET[c]) : t)).join(' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/([a-z])\1+/g, '$1') // porcoooo → porco
    .replace(/\s+/g, ' ').trim();
}
const squash = (t) => t.replace(/([a-z])\1+/g, '$1');

// Bestemmie: anche scritte attaccate o spezzate ("porcodio", "p o r c o d i o"),
// ma sempre partendo e finendo a fine parola (niente "studio canale").
const BLASPHEMY = ['porcodio', 'porcadio', 'porcamadona', 'dioporco', 'diocane', 'diomaiale', 'diobestia', 'dioboia', 'diomerda',
  'diostronzo', 'diobastardo', 'porcogesu', 'porcocristo', 'cristoporco', 'madonaputana', 'madonatroia', 'diocan', 'diaporco'].map(squash);
// Parole discriminatorie: solo come parole intere (niente "montenegro").
const SLURS = ['negro', 'negra', 'negre', 'frocio', 'froci', 'frocia', 'frocie', 'ricione', 'ricioni', 'niger', 'nigers', 'niga', 'nigas', 'fagot', 'fagots'].map(squash);

const wordCache = new Map(); // parola dello staff → com'è normalizzata
// { kind: 'blasphemy'|'slur'|'custom', word } oppure null
export function badWord(text) {
  const n = normalize(text);
  if (!n) return null;
  const tokens = n.split(' ');
  // tutte le parole attaccate a partire da ogni parola: "dio", "diocane"…
  const joined = new Set();
  for (let i = 0; i < tokens.length; i++) {
    let acc = '';
    for (let j = i; j < Math.min(tokens.length, i + 12) && acc.length < 24; j++) { acc = squash(acc + tokens[j]); joined.add(acc); }
  }
  const b = BLASPHEMY.find((w) => joined.has(w));
  if (b) return { kind: 'blasphemy', word: b };
  const words = new Set(tokens);
  const s = SLURS.find((w) => words.has(w));
  if (s) return { kind: 'slur', word: s };
  for (const raw of sec().chat.words) {
    if (!wordCache.has(raw)) wordCache.set(raw, squash(clean(raw).replace(/ /g, '')));
    const w = wordCache.get(raw);
    if (w && joined.has(w)) return { kind: 'custom', word: raw };
  }
  return null;
}

// Link truffa: finti Nitro e finti siti di Discord e Steam.
const URL_RE = /https?:\/\/([^\s/<>]+)/gi;
const REAL = /(^|\.)(discord\.com|discord\.gg|discord\.media|discordapp\.com|discordapp\.net|discord\.gift|discord\.new|steamcommunity\.com|steampowered\.com|tenor\.com|youtube\.com|youtu\.be)$/i;
export function scamLink(text) {
  const hosts = [...(text ?? '').matchAll(URL_RE)].map((m) => m[1].toLowerCase().replace(/:\d+$/, ''));
  for (const h of hosts) {
    if (REAL.test(h)) continue;
    const bare = h.replace(/[^a-z0-9]/g, '');
    if (/d[il1]+[sc]+[co0]+r[dcl]|dlsc|disc0|dicsord|discrod|disocrd/.test(bare) && /(nitro|gift|free|drop|claim|airdrop|promo|app|com|gg)/.test(bare + text.toLowerCase())) return h;
    if (/st[ea]+m[ckom]{2,}un[il1]t|steamcommun|stearn|steamc0m|steamgift/.test(bare)) return h;
  }
  if (hosts.length && /(free|gratis|regalo)\s*(discord\s*)?nitro|nitro\s*(gratis|free)|@everyone.*(nitro|gift|steam)/i.test(text)) return hosts[0];
  return null;
}

const INVITE = /(?:discord(?:app)?\.com\/invite|discord\.gg)\/([\w-]+)/i;
const inviteGuild = new Map();
async function foreignInvite(message) {
  const code = message.content.match(INVITE)?.[1];
  if (!code || code === message.guild.vanityURLCode) return false;
  if (!inviteGuild.has(code)) {
    try { inviteGuild.set(code, (await message.client.fetchInvite(code)).guild?.id ?? null); }
    catch (err) { return err.code === 10006; } // non esiste (più) = di altri; Discord non risponde = nel dubbio niente mute
  }
  return inviteGuild.get(code) !== message.guild.id;
}

// ─── Calore ───────────────────────────────────────────────────────────────

const heatMap = new Map(); // utente → { value, at }
const history = new Map(); // utente → [{ id, channelId, text, at }]
const warned = new Map(); // utente → ultimo avviso

export function heatOf(userId) {
  const h = heatMap.get(userId);
  if (!h) return 0;
  return Math.max(0, h.value - ((now() - h.at) / 1000) * sec().heat.decay);
}
const setHeat = (userId, value) => heatMap.set(userId, { value: Math.max(0, value), at: now() });
export const resetHeat = (userId) => { heatMap.delete(userId); history.delete(userId); };

const EMOJI = /<a?:\w+:\d+>|\p{Extended_Pictographic}/gu;
// Quanto scalda un messaggio, e perché (le voci più pesanti).
export function messageHeat(message, previous = []) {
  const a = sec().heat.add;
  const s = sec().antispam;
  const text = message.content ?? '';
  const parts = [['messaggio', a.message]];
  const add = (why, n) => { if (n > 0) parts.push([why, n]); };
  const lines = text.split('\n').length;
  add('righe', Math.max(0, lines - 2) * a.line);
  add('menzioni', (message.mentions.users.filter((u) => !u.bot && u.id !== message.author.id).size + message.mentions.roles.size) * a.mention);
  if (message.mentions.everyone || /@(everyone|here)/.test(text)) add('@everyone', a.everyone);
  add('emoji', Math.max(0, (text.match(EMOJI)?.length ?? 0) - 3) * a.emoji);
  add('allegati', message.attachments.size * a.attachment);
  add('sticker', message.stickers.size * a.sticker);
  add('link', (text.match(URL_RE)?.length ?? 0) * a.link);
  const letters = text.replace(/<[^>]+>/g, '').replace(/[^\p{L}]/gu, '');
  if (letters.length >= 12 && letters.replace(/\p{Ll}/gu, '').length / letters.length > 0.7) add('maiuscole', a.caps);
  const marks = text.normalize('NFD').match(/\p{M}/gu)?.length ?? 0;
  if (marks > 12 && marks > text.length * 0.3) add('caratteri strani', a.zalgo);
  if (lines > s.maxLines || text.length > s.maxLength) add('muro di testo', a.wall);
  else if (text.length > 600) add('messaggio lungo', a.long);
  const norm = normalize(text);
  // uguale a uno dei suoi ultimi messaggi (quelli cortissimi come "ok" o "ahah" pesano meno)
  if (norm && previous.some((p) => p.text === norm)) add('ripetuto', norm.length >= 6 ? a.duplicate : a.similar);
  else if (norm.length >= 10 && previous.some((p) => p.text.length >= 10 && similarity(p.text, norm) >= 0.85)) add('quasi uguale', a.similar);
  return { total: parts.reduce((t, [, n]) => t + n, 0), parts };
}

// Quanto si somigliano due testi (0–1), confrontando le coppie di lettere.
function similarity(x, y) {
  const pairs = (t) => { const m = new Map(); for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); m.set(k, (m.get(k) ?? 0) + 1); } return m; };
  const px = pairs(x); const py = pairs(y);
  let common = 0;
  for (const [k, n] of px) common += Math.min(n, py.get(k) ?? 0);
  return (2 * common) / Math.max(1, x.length - 1 + y.length - 1);
}

// ─── Mute a gradini ───────────────────────────────────────────────────────

const strikes = new Map(); // canale → [{ user, at }] (per lo slowmode d'emergenza)
const cooldown = new Map(); // utente → ultimo mute (evita doppioni)

export async function strikesOf(userId) {
  const since = now() - sec().heat.windowHours * 3_600_000;
  return Number((await get("SELECT COUNT(*) AS n FROM cases WHERE user_id = ? AND type = 'antispam' AND created_at > ?", userId, since)).n);
}

async function strike(message, reason, { rule = '2.1', minutes = null, extra = [] } = {}) {
  const { member, author, channel, guild } = message;
  // un mute ogni 10 secondi, tranne se quello nuovo è più lungo (link truffa dopo un flood)
  const last = cooldown.get(author.id);
  if (last && now() - last.at < 10_000 && (minutes ?? 0) <= last.minutes) return null;
  cooldown.set(author.id, { at: now(), minutes: minutes ?? 0 });
  const before = await strikesOf(author.id);
  const steps = sec().heat.timeouts;
  const mins = minutes ?? steps[Math.min(before, steps.length - 1)];
  // via i suoi messaggi degli ultimi secondi in questo canale
  const ids = (history.get(author.id) ?? []).filter((h) => h.id && h.channelId === channel.id && now() - h.at < 30_000).map((h) => h.id);
  if (ids.length > 1) await channel.bulkDelete(ids, true).catch(() => {});
  else if (ids.length) await channel.messages.delete(ids[0]).catch(() => {});
  resetHeat(author.id);
  if (member?.moderatable) await member.timeout(mins * 60_000, `Calore: ${reason}`).catch(() => {});
  await recordAction(guild, {
    type: 'antispam', user: author, reason: `${reason} in ${channel}`, duration: mins * 60_000, rule: rule ? getRule(rule) : null,
    extra: [`${e.fiamma} ${before + 1}° mute nelle ultime ${sec().heat.windowHours} ore`, ...extra],
  });
  await notice(channel, `🔥 ${author} mutato per **${fmtMin(mins)}**: ${reason.toLowerCase()}.`, 8000);
  await panicCheck(channel, author.id);
  return mins;
}

const fmtMin = (m) => (m >= 1440 ? `${m / 1440} ${m === 1440 ? 'giorno' : 'giorni'}` : m >= 60 ? `${m / 60} ${m === 60 ? 'ora' : 'ore'}` : `${m} minuti`);

async function notice(channel, content, ms = 6000) {
  const msg = await channel.send({ content, allowedMentions: { parse: [] } }).catch(() => null);
  if (msg) setTimeout(() => msg.delete().catch(() => {}), ms).unref?.();
}

// ─── Il controllo di ogni messaggio ───────────────────────────────────────

export function exempt(message, isWhitelisted, isTicketChannel) {
  if (!message.inGuild() || message.author.bot || !message.member) return true;
  const s = sec();
  if (s.antispam.ignoredChannels.includes(message.channelId) || s.antispam.ignoredChannels.includes(message.channel.parentId)) return true;
  if (isTicketChannel(message.channelId)) return true;
  if (isWhitelisted(message.guild, message.author.id)) return true;
  return message.member.permissions.has(P.ManageMessages);
}

// Link truffa, inviti e parole vietate. Vale per i messaggi nuovi e per quelli modificati.
async function checkContent(message) {
  const s = sec();
  const text = message.content ?? '';
  const { author, channel } = message;
  // 1. link truffa: quasi sempre account rubati → mute di un giorno, subito
  if (s.chat.scam) {
    const host = scamLink(text);
    if (host) {
      await message.delete().catch(() => {});
      await strike(message, 'Link truffa', { rule: '3.3', minutes: 1440, extra: [`${e.attenzione} Link: \`${host}\` · forse l'account è stato rubato`] });
      return { done: 'scam' };
    }
  }
  // 2. inviti ad altri server (non nei canali partner)
  if (s.antispam.blockInvites && !/partner/i.test(channel.name ?? '') && INVITE.test(text) && (await foreignInvite(message))) {
    await message.delete().catch(() => {});
    await strike(message, 'Invito a un altro server', { rule: '3.1' });
    return { done: 'invite' };
  }
  // 3. parole vietate: messaggio via e tanto calore (discriminazione = mute subito)
  let filtered = null;
  let what = null;
  if (s.chat.wordFilter) {
    filtered = badWord(text);
    if (filtered) {
      await message.delete().catch(() => {});
      what = { blasphemy: 'Bestemmia', slur: 'Parola discriminatoria', custom: 'Parola vietata' }[filtered.kind];
      await sendLog(message.guild, { type: 'antispam', user: author, mod: message.client.user, reason: `${what} in ${channel}`, extra: [`${e.reply} Testo: ||${text.slice(0, 300)}||`] });
      await notice(channel, `🚫 ${author} messaggio tolto: ${what.toLowerCase()}.`);
    }
  }
  return { filtered, what };
}

// Messaggio modificato: niente calore da flood, ma il testo nuovo si controlla
// (altrimenti basterebbe scrivere "ciao" e poi cambiarlo in un link truffa).
export async function checkEdit(message) {
  const { done, filtered, what } = await checkContent(message);
  if (done || !filtered) return done ?? null;
  const { author } = message;
  setHeat(author.id, heatOf(author.id) + 60);
  if (heatOf(author.id) >= sec().heat.max) {
    await strike(message, what, { rule: RULE_OF[filtered.kind] ?? '2.1' });
    return 'strike';
  }
  return 'filter';
}
const RULE_OF = { blasphemy: '2.6', slur: '1.2' };

// Ritorna cosa è successo (per le prove): null, 'warn', 'strike', 'filter', 'scam', 'invite'
export async function checkMessage(message) {
  const s = sec();
  const text = message.content ?? '';
  const { author, channel } = message;
  rate(channel);
  const { done, filtered, what } = await checkContent(message);
  if (done) return done;
  // 4. calore
  const previous = (history.get(author.id) ?? []).filter((h) => now() - h.at < 30_000);
  const { total, parts } = messageHeat(message, previous);
  const mass = message.mentions.users.size + message.mentions.roles.size > s.antispam.maxMentions;
  const heat = heatOf(author.id) + total + (filtered ? 60 : 0);
  previous.push({ id: filtered ? null : message.id, channelId: channel.id, text: normalize(text), at: now() });
  history.set(author.id, previous.slice(-15));
  setHeat(author.id, heat);
  if (mass || heat >= s.heat.max) {
    const top = mass ? 'Troppe menzioni' : what ?? reasonFrom(parts);
    await strike(message, top, { rule: mass ? '2.2' : RULE_OF[filtered?.kind] ?? '2.1' });
    return 'strike';
  }
  if (heat >= s.heat.warnAt && now() - (warned.get(author.id) ?? 0) > 30_000) {
    warned.set(author.id, now());
    await notice(channel, `🌡️ ${author} rallenta: ancora un po' e scatta il mute.`);
    return filtered ? 'filter' : 'warn';
  }
  return filtered ? 'filter' : null;
}

function reasonFrom(parts) {
  const map = { ripetuto: 'Messaggi ripetuti', 'quasi uguale': 'Messaggi ripetuti', menzioni: 'Troppe menzioni', '@everyone': 'Menzioni di massa', emoji: 'Troppe emoji', maiuscole: 'Caps lock', 'muro di testo': 'Muro di testo', 'caratteri strani': 'Caratteri strani', allegati: 'Troppi allegati', link: 'Troppi link' };
  const top = parts.filter(([w]) => w !== 'messaggio').sort((x, y) => y[1] - x[1])[0];
  return (top && map[top[0]]) || 'Flood di messaggi';
}

// ─── Slowmode automatico e d'emergenza ────────────────────────────────────

const rates = new Map(); // canale → orari dei messaggi
function rate(channel) {
  const a = sec().chat.autoSlowmode;
  if (!a.enabled || channel.type !== ChannelType.GuildText) return;
  const list = (rates.get(channel.id) ?? []).filter((t) => now() - t < a.seconds * 1000);
  list.push(now());
  rates.set(channel.id, list);
  if (list.length >= a.messages && channel.rateLimitPerUser < a.slowmode) {
    rates.delete(channel.id);
    setSlowmode(channel, a.slowmode, a.minutes, 'Chat troppo veloce').catch((err) => console.error('Slowmode:', err.message));
  }
}

async function panicCheck(channel, userId) {
  const p = sec().chat.panic;
  if (!p.enabled || channel.type !== ChannelType.GuildText) return;
  const list = (strikes.get(channel.id) ?? []).filter((x) => now() - x.at < p.seconds * 1000);
  list.push({ user: userId, at: now() });
  strikes.set(channel.id, list);
  if (new Set(list.map((x) => x.user)).size >= p.strikes && channel.rateLimitPerUser < p.slowmode) {
    strikes.delete(channel.id);
    await setSlowmode(channel, p.slowmode, p.minutes, 'Troppi mute in poco tempo');
  }
}

// Slowmode (0 = tolto). Con i minuti torna com'era da solo.
export async function setSlowmode(channel, seconds, minutes = null, reason = 'Slowmode', mod = null) {
  const saved = await get("SELECT * FROM chat_timers WHERE channel_id = ? AND kind = 'slowmode'", channel.id);
  const previous = saved ? Number(saved.previous) : channel.rateLimitPerUser ?? 0;
  await channel.setRateLimitPerUser(seconds, reason);
  if (minutes) {
    await run(`INSERT INTO chat_timers (channel_id, kind, previous, until) VALUES (?, 'slowmode', ?, ?)
      ON CONFLICT (channel_id, kind) DO UPDATE SET until = excluded.until`, channel.id, String(previous), now() + minutes * 60_000);
  } else await run("DELETE FROM chat_timers WHERE channel_id = ? AND kind = 'slowmode'", channel.id);
  await sendLog(channel.guild, { type: 'slowmode', user: mod ?? channel.client.user, mod: mod ?? channel.client.user, reason: `${reason} in ${channel}`,
    extra: [`${e.timer} ${seconds ? `Un messaggio ogni **${seconds} s**` : 'Slowmode tolto'}${minutes ? ` per **${fmtMin(minutes)}**` : ''}`] });
  if (!mod && seconds) await notice(channel, `🐢 Chat rallentata: un messaggio ogni **${seconds} secondi** per ${fmtMin(minutes)}.`, 15000);
  return previous;
}

// ─── Blocco di un canale ──────────────────────────────────────────────────

const stateOf = (channel, id) => {
  const ow = channel.permissionOverwrites.cache.get(id);
  return ow?.allow.has(P.SendMessages) ? 'allow' : ow?.deny.has(P.SendMessages) ? 'deny' : 'none';
};
const value = (state) => (state === 'allow' ? true : state === 'deny' ? false : null);
const staffRole = (guild) => guild.roles.cache.find((r) => /endless\s*staffer/i.test(r.name)) ?? null;

export async function lockChannel(channel, { minutes = null, reason = 'Canale bloccato', mod = null } = {}) {
  const everyone = channel.guild.roles.everyone;
  const staff = staffRole(channel.guild);
  const saved = await get("SELECT * FROM chat_timers WHERE channel_id = ? AND kind = 'lock'", channel.id);
  if (!saved) {
    // com'era prima, per @everyone e per lo staff (che continua a scrivere)
    const previous = JSON.stringify({ everyone: stateOf(channel, everyone.id), staff: staff?.id ?? null, staffState: staff ? stateOf(channel, staff.id) : null });
    await run("INSERT INTO chat_timers (channel_id, kind, previous, until) VALUES (?, 'lock', ?, ?)", channel.id, previous, minutes ? now() + minutes * 60_000 : null);
  } else await run("UPDATE chat_timers SET until = ? WHERE channel_id = ? AND kind = 'lock'", minutes ? now() + minutes * 60_000 : null, channel.id);
  await channel.permissionOverwrites.edit(everyone, { SendMessages: false, SendMessagesInThreads: false, CreatePublicThreads: false }, { reason });
  if (staff) await channel.permissionOverwrites.edit(staff, { SendMessages: true }, { reason }).catch(() => {});
  await sendLog(channel.guild, { type: 'chatlock', user: mod ?? channel.client.user, mod: mod ?? channel.client.user, reason: `${reason} · ${channel}`,
    extra: minutes ? [`${e.timer} Si sblocca da solo tra **${fmtMin(minutes)}**`] : [] });
  await channel.send({ content: `🔒 **Canale bloccato**${reason ? ` · ${reason}` : ''}${minutes ? `\nRiapre <t:${Math.floor((now() + minutes * 60_000) / 1000)}:R>.` : ''}`, allowedMentions: { parse: [] } }).catch(() => {});
  return !saved;
}

export async function unlockChannel(channel, { reason = 'Canale sbloccato', mod = null } = {}) {
  const saved = await get("SELECT * FROM chat_timers WHERE channel_id = ? AND kind = 'lock'", channel.id);
  if (!saved) return false;
  let prev; try { prev = JSON.parse(saved.previous); } catch { prev = { everyone: saved.previous }; }
  await channel.permissionOverwrites.edit(channel.guild.roles.everyone, { SendMessages: value(prev.everyone), SendMessagesInThreads: null, CreatePublicThreads: null }, { reason });
  if (prev.staff) {
    const ow = channel.permissionOverwrites.cache.get(prev.staff);
    // se l'overwrite dello staff l'avevamo creato noi ed è vuoto, lo togliamo
    if (prev.staffState === 'none' && ow && ow.allow.equals(P.SendMessages) && ow.deny.bitfield === 0n) await ow.delete(reason).catch(() => {});
    else await channel.permissionOverwrites.edit(prev.staff, { SendMessages: value(prev.staffState) }, { reason }).catch(() => {});
  }
  await run("DELETE FROM chat_timers WHERE channel_id = ? AND kind = 'lock'", channel.id);
  await sendLog(channel.guild, { type: 'chatunlock', user: mod ?? channel.client.user, mod: mod ?? channel.client.user, reason: `${reason} · ${channel}` });
  await channel.send({ content: '🔓 **Canale riaperto.** Si torna a scrivere!', allowedMentions: { parse: [] } }).catch(() => {});
  return true;
}

// Ogni 20 secondi: rimette com'erano slowmode e blocchi scaduti (anche dopo un riavvio).
export function startChatTimers(client, guildId) {
  const tick = async () => {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return;
    for (const row of await all('SELECT * FROM chat_timers WHERE until IS NOT NULL AND until <= ?', now())) {
      const channel = guild.channels.cache.get(row.channel_id);
      if (!channel) { await run('DELETE FROM chat_timers WHERE channel_id = ? AND kind = ?', row.channel_id, row.kind); continue; }
      if (row.kind === 'lock') await unlockChannel(channel, { reason: 'Fine blocco a tempo' }).catch((err) => console.error('Sblocco canale:', err.message));
      else {
        await channel.setRateLimitPerUser(Number(row.previous) || 0, 'Fine slowmode a tempo').catch(() => {});
        await run("DELETE FROM chat_timers WHERE channel_id = ? AND kind = 'slowmode'", row.channel_id);
        await sendLog(guild, { type: 'slowmode', user: client.user, mod: client.user, reason: `Fine slowmode a tempo in ${channel}`, extra: [`${e.timer} Tornato a ${Number(row.previous) || 0} s`] });
      }
    }
  };
  setInterval(() => tick().catch((err) => console.error('Timer chat:', err.message)), 20_000).unref?.();
  tick().catch(() => {});
}
