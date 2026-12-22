// Classifica settimanale: ogni domenica alle 12:00 (ora italiana) i tre più
// attivi della settimana (XP da chat e vocale) prendono un ruolo per sette
// giorni e delle stelle. Il post è quello di sempre, tre immagini
// (copertina, premi, podio) rifatte nello stile nuovo.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder,
  AuditLogEvent, MediaGalleryItemBuilder, MessageFlags, PermissionFlagsBits as P, PermissionsBitField,
} from 'discord.js';
import { all, claimFile, listFiles, loadFile, run, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { addStars, fmt, romeDay } from './economy.js';
import { weeklyCover, weeklyPodium, weeklyPrizes } from './cards.js';
import { e } from './theme.js';
import { ensureMembers } from './roles.js';

const DAY = 86_400_000;
const cfg = () => getSettings('weekly');

// I tre ruoli: il primo è quello che c'è già, gli altri il bot li crea.
export const PLACES = [
  { setting: 'firstRole', find: /member\s*of\s*the\s*week/i, name: '🏆・Member Of The Week', color: 0xb67a31, prize: 'prize1', boost: 'boost1', medal: '🥇',
    perms: [P.ChangeNickname, P.UseExternalEmojis, P.UseExternalStickers, P.SendVoiceMessages], perk: 'nickname e vocali' },
  { setting: 'secondRole', find: /argento\s*della\s*settimana/i, name: '🥈・Argento della Settimana', color: 0xc0c7d6, prize: 'prize2', boost: 'boost2', medal: '🥈',
    perms: [P.UseExternalEmojis, P.UseExternalStickers, P.SendVoiceMessages], perk: 'emoji esterne, vocali' },
  { setting: 'thirdRole', find: /bronzo\s*della\s*settimana/i, name: '🥉・Bronzo della Settimana', color: 0xc27c4e, prize: 'prize3', boost: 'boost3', medal: '🥉',
    perms: [P.UseExternalEmojis, P.UseExternalStickers], perk: 'emoji esterne' },
];

export function placeRole(guild, place) {
  const id = cfg()[place.setting];
  return (id && guild.roles.cache.get(id)) || guild.roles.cache.find((r) => place.find.test(r.name)) || null;
}

// Crea i ruoli che mancano (sotto il Member Of The Week) e aggiunge i vantaggi.
export async function ensureRoles(guild) {
  const out = [];
  let above = null;
  for (const place of PLACES) {
    let role = placeRole(guild, place);
    if (!role) {
      role = await guild.roles.create({ name: place.name, color: place.color, permissions: place.perms, reason: 'Classifica settimanale' });
      if (above) await role.setPosition(above.position, { reason: 'Sotto il ruolo del posto prima' }).catch(() => {});
    } else if (!role.permissions.has(place.perms)) {
      await role.setPermissions(new PermissionsBitField(role.permissions).add(place.perms), 'Vantaggi della classifica settimanale').catch(() => {});
    }
    out.push(role);
    above = role;
  }
  return out;
}

// Più XP per chi ha uno dei tre ruoli (+50%, +25%, +10%).
export function weeklyBoost(member) {
  if (!member?.roles?.cache || !member.guild) return 1;
  let best = 0;
  for (const place of PLACES) {
    const role = placeRole(member.guild, place);
    if (role && member.roles.cache.has(role.id)) best = Math.max(best, cfg()[place.boost] ?? 0);
  }
  return 1 + best / 100;
}

// i nomi con lettere "decorate" (𝐜𝐥𝐚𝐬𝐬𝐢𝐟𝐢𝐜𝐚) contano come lettere normali
const plain = (n) => String(n).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const weeklyChannel = (guild) => (cfg().channel && guild.channels.cache.get(cfg().channel))
  || findText(guild, (n) => /・classifica$/i.test(plain(n))) || findText(guild, (n) => /classific|leaderboard/i.test(plain(n)));

// ─── Classifica ───────────────────────────────────────────────────────────

// Lo staff non entra in classifica: ruoli dello staff, permessi da amministratore, l'owner.
// (i ruoli "[EXTRA]" come pic perm o Diary access sono vantaggi, non staff: non escludono)
const STAFF_RE = /staffer|・\s*(co\s*owner|owner|supervisor|admin|staff\b|staff manager|moderatore|helper|trial staff|event manager|partner manager|gestore)/i;
export const isStaffMember = (member) => member.id === member.guild.ownerId
  || member.permissions?.has(P.Administrator)
  || member.roles.cache.some((r) => STAFF_RE.test(r.name));

// I primi della settimana ancora nel server (niente bot, staff né chi è in prigione).
export async function standings(guild, limit = 10, { cacheOnly = false } = {}) {
  const rows = await all('SELECT user_id, week_xp, xp FROM levels WHERE week_xp > 0 ORDER BY week_xp DESC, xp DESC LIMIT ?', limit + 50);
  const jailed = new Set((await all('SELECT user_id FROM jail')).map((r) => r.user_id));
  const out = [];
  for (const r of rows) {
    if (jailed.has(r.user_id)) continue;
    const member = guild.members.cache.get(r.user_id) ?? (cacheOnly ? null : await guild.members.fetch(r.user_id).catch(() => null));
    if (!member || member.user.bot || isStaffMember(member)) continue;
    out.push({ member, xp: Number(r.week_xp) });
    if (out.length >= limit) break;
  }
  return out;
}

// Chi aveva più XP del primo ma non è in classifica, e perché (per poter controllare dopo).
async function excluded(guild, firstXp) {
  const rows = await all('SELECT user_id, week_xp FROM levels WHERE week_xp > ? ORDER BY week_xp DESC LIMIT 20', firstXp);
  const jailed = new Set((await all('SELECT user_id FROM jail')).map((r) => r.user_id));
  const out = [];
  for (const r of rows) {
    const m = guild.members.cache.get(r.user_id) ?? await guild.members.fetch(r.user_id).catch(() => null);
    const why = !m ? 'uscito' : m.user.bot ? 'bot' : jailed.has(r.user_id) ? 'prigione' : isStaffMember(m) ? 'staff' : 'altro';
    out.push({ id: r.user_id, xp: Number(r.week_xp), perche: why });
  }
  return out;
}

// La tua posizione, contando come la classifica vera (niente bot, prigione o chi è uscito).
export async function myWeek(guild, userId) {
  const list = await standings(guild, 1000, { cacheOnly: true });
  const i = list.findIndex((t) => t.member.id === userId);
  return { xp: list[i]?.xp ?? 0, position: i >= 0 ? i + 1 : null, third: list[2]?.xp ?? 0 };
}

// ─── Quando: domenica alle 12 di Roma ─────────────────────────────────────

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function rome(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Rome', weekday: 'short', hour: 'numeric', hourCycle: 'h23' })
    .formatToParts(ms).map((x) => [x.type, x.value]));
  return { day: romeDay(ms), weekday: WEEKDAYS.indexOf(p.weekday), hour: Number(p.hour) };
}

// L'ultima domenica alle 12 già passata: la sua data e quanti giorni fa.
export function lastDue(now = Date.now()) {
  const { day, hour } = cfg();
  const t = rome(now);
  if (t.weekday === day && t.hour >= hour) return { key: t.day, daysAgo: 0 };
  for (let d = 1; d <= 7; d++) {
    const x = rome(now - d * DAY);
    if (x.weekday === day) return { key: x.day, daysAgo: d };
  }
  return { key: t.day, daysAgo: 0 };
}

const DAY_NAMES = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
export function weekLabel(from, to) {
  const f = (ms, o) => new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', ...o }).format(ms);
  const sameMonth = f(from, { month: 'long' }) === f(to, { month: 'long' });
  return sameMonth ? `${f(from, { day: 'numeric' })} – ${f(to, { day: 'numeric', month: 'long' })}` : `${f(from, { day: 'numeric', month: 'long' })} – ${f(to, { day: 'numeric', month: 'long' })}`;
}

const readMeta = async () => JSON.parse((await loadFile('meta/classifica'))?.toString() ?? 'null');
const writeMeta = (m) => saveFile('meta/classifica', Buffer.from(JSON.stringify(m)));

// ─── Il post ──────────────────────────────────────────────────────────────

async function buildPost(guild, top, { from, to, roles }) {
  const s = cfg();
  const logo = guild.iconURL({ extension: 'png', size: 256 });
  const week = weekLabel(from, to);
  const cmd = findText(guild, (n) => /・bots$/i.test(n)) ?? findText(guild, 'comandi');
  const [cover, prizes, podium] = await Promise.all([
    weeklyCover({ logo, week }),
    weeklyPrizes({
      prizes: PLACES.map((p, i) => ({ role: (roles[i]?.name ?? p.name).replace(/^\S+・/, ''), stars: s[p.prize], perk: `+${s[p.boost]}% XP · ${p.perk}` })),
      rankCommand: '/rank', channel: cmd ? `# ${cmd.name.replace(/^\S+・/, '')}` : '# comandi', day: DAY_NAMES[s.day], hour: `${String(s.hour).padStart(2, '0')}:00`,
    }),
    weeklyPodium({ logo, top: top.slice(0, 3).map((t) => ({ name: t.member.displayName, avatar: t.member.displayAvatarURL({ extension: 'png', size: 256 }), xp: t.xp })) }),
  ]);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const ids = top.slice(0, 3).map((t) => t.member.id);
  return {
    // solo le immagini (e il pulsante); i vincitori si menzionano nel messaggio subito sotto
    flags: MessageFlags.IsComponentsV2,
    components: [
      gallery('classifica.png'), gallery('premi.png'), gallery('podio.png'),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('classifica:me').setLabel('La mia posizione').setStyle(ButtonStyle.Secondary).setEmoji(e.classifica)),
    ],
    files: [new AttachmentBuilder(cover, { name: 'classifica.png' }), new AttachmentBuilder(prizes, { name: 'premi.png' }), new AttachmentBuilder(podium, { name: 'podio.png' })],
    allowedMentions: { parse: [] },
    ping: { content: top.slice(0, 3).map((t, i) => `${PLACES[i].medal} <@${t.member.id}>`).join('  '), allowedMentions: { users: ids } },
  };
}

// preview: solo il messaggio, senza ruoli, stelle né azzeramento.
// Ogni passo si segna in meta/classifica: se il post non esce, si riprova solo
// il post (niente stelle o ruoli due volte) e l'owner riceve un messaggio.
export async function runWeekly(guild, { preview = false, now = Date.now() } = {}) {
  const meta = await readMeta();
  const from = meta?.lastAt ?? now - 7 * DAY;
  const top = await standings(guild, 10);
  const roles = preview ? PLACES.map((p) => placeRole(guild, p)) : await ensureRoles(guild).catch((err) => {
    console.error('Classifica (ruoli):', err.message);
    return PLACES.map((p) => placeRole(guild, p));
  });
  if (!top.length) {
    if (!preview) await writeMeta({ lastKey: lastDue(now).key, lastAt: now, posted: false, empty: true, at: now });
    return { empty: true };
  }
  if (preview) return { payload: await buildPost(guild, top, { from, to: now, roles }), top };

  // prima si segna la settimana come fatta: così un riavvio a metà non ridà stelle e ruoli
  const key = lastDue(now).key;
  await saveFile(`classifica/${romeDay(now)}.json`, Buffer.from(JSON.stringify(top.map((t) => ({ id: t.member.id, name: t.member.user.username, xp: t.xp })))));
  await saveFile(`classifica-esclusi/${romeDay(now)}.json`, Buffer.from(JSON.stringify(await excluded(guild, top[0]?.xp ?? 0)))).catch(() => {});
  await writeMeta({ lastKey: key, lastAt: now, from, posted: false, day: romeDay(now), at: now, tries: 0 });
  await run('UPDATE levels SET week_xp = 0 WHERE week_xp > 0');

  // ruoli: via a chi li aveva, ai tre nuovi
  await ensureMembers(guild);
  for (const [i, role] of roles.entries()) {
    if (!role) continue;
    for (const m of role.members.values()) if (m.id !== top[i]?.member.id) await m.roles.remove(role, 'Fine della settimana').catch(() => {});
    const winner = top[i]?.member;
    if (winner && !winner.roles.cache.has(role.id)) await winner.roles.add(role, `${i + 1}° nella classifica settimanale`).catch((err) => console.error('Classifica (ruolo):', err.message));
  }
  for (const [i, t] of top.slice(0, 3).entries()) await addStars(t.member.id, cfg()[PLACES[i].prize]);

  const res = await postWeekly(guild, top, { from, to: now, roles });
  for (const [i, t] of top.slice(0, 3).entries()) {
    await t.member.send({ content: `${PLACES[i].medal} Sei **${i + 1}°** nella classifica settimanale di **${guild.name}** con ${fmt(t.xp)} XP: ${roles[i] ? `hai il ruolo **${roles[i].name}** per una settimana e ` : ''}+${fmt(cfg()[PLACES[i].prize])} stelle.${res.url ? `\n${res.url}` : ''}` }).catch(() => {});
  }
  return { posted: res.posted, channel: res.channel, error: res.error ?? null, top: top.slice(0, 3).map((t) => t.member.user.username) };
}

// Solo il post (immagini e menzioni), con lo stato salvato.
async function postWeekly(guild, top, { from, to, roles }) {
  const channel = weeklyChannel(guild);
  let error = null, msg = null;
  try {
    if (!channel) throw new Error('canale classifica non trovato');
    const { ping, ...post } = await buildPost(guild, top, { from, to, roles });
    msg = await channel.send(post);
    await channel.send(ping).catch((err) => console.error('Classifica (menzioni):', err.message));
  } catch (err) { error = err.message; console.error('Classifica (post):', err.message); }
  const meta = await readMeta();
  await writeMeta({ ...meta, posted: Boolean(msg), message: msg?.id ?? null, error, tries: (meta?.tries ?? 0) + 1 });
  if (error) await tellOwner(guild, `${e.attenzione} La classifica settimanale non è uscita: ${error}. Riprovo da solo tra poco.`);
  return { posted: Boolean(msg), url: msg?.url ?? null, channel: channel?.name ?? null, error };
}

async function tellOwner(guild, text) {
  const owner = await guild.client.users.fetch(guild.ownerId).catch(() => null);
  await owner?.send({ content: text, allowedMentions: { parse: [] } }).catch(() => {});
}

// Già uscita? (un post con il podio nel canale dopo l'ora giusta)
async function alreadyPosted(guild, since) {
  const channel = weeklyChannel(guild);
  const page = await channel?.messages.fetch({ limit: 30 }).catch(() => null);
  return [...(page?.values() ?? [])].some((m) => m.author.id === guild.client.user.id && m.createdTimestamp >= since && m.attachments.some((a) => a.name === 'podio.png'));
}

// La settimana è stata chiusa (stelle e ruoli dati) ma il post non è uscito: si rifà solo il post.
async function retryPost(guild, meta, now) {
  const saved = JSON.parse((await loadFile(`classifica/${meta.day ?? romeDay(meta.lastAt)}.json`))?.toString() ?? 'null');
  if (!saved?.length) { await writeMeta({ ...meta, posted: false, error: 'classifica della settimana non salvata', tries: 99 }); return { skipped: 'niente da ripubblicare' }; }
  if (await alreadyPosted(guild, meta.lastAt - 60_000)) { await writeMeta({ ...meta, posted: true }); return { skipped: 'era già uscita' }; }
  await ensureMembers(guild);
  const top = saved.map((t) => ({ member: guild.members.cache.get(t.id), xp: t.xp })).filter((t) => t.member);
  if (!top.length) { await writeMeta({ ...meta, tries: 99, error: 'i vincitori non sono più nel server' }); return { skipped: 'vincitori usciti' }; }
  const roles = PLACES.map((p) => placeRole(guild, p));
  const res = await postWeekly(guild, top, { from: meta.from ?? meta.lastAt - 7 * DAY, to: meta.lastAt, roles });
  return { retried: true, ...res };
}

// Ogni minuto: è domenica dopo le 12 e non è ancora uscita? Allora esce.
let running = false;
export async function tickWeekly(guild, now = Date.now()) {
  if (!cfg().enabled || running) return null;
  const meta = await readMeta();
  const due = lastDue(now);
  // prima volta: si comincia a contare da adesso, senza pubblicare
  if (!meta) { await writeMeta({ lastKey: due.key, lastAt: now }); return { started: true }; }
  if (meta.lastKey === due.key) {
    // chiusa ma senza post (o stato vecchio senza "posted"): si riprova il post, al massimo 5 volte e solo lo stesso giorno
    // canale che mancava e ora c'è: si riprova anche se i tentativi erano finiti
    const fixedChannel = /canale classifica non trovato/.test(meta.error ?? '') && weeklyChannel(guild);
    if (fixedChannel && (meta.tries ?? 0) > 0) meta.tries = 0;
    if (meta.posted || meta.empty || (meta.tries ?? 0) >= 5 || !meta.lastAt || now - meta.lastAt > DAY) return null;
    if ((meta.tries ?? 0) > 0 && now - (meta.at ?? meta.lastAt) < (meta.tries ?? 0) * 5 * 60_000) return null;
    // una copia sola del bot riprova (durante un aggiornamento per pochi secondi sono due)
    if (!(await claimFile(`lock/classifica/${due.key}/post-${meta.tries ?? 0}`, Buffer.from(String(now))))) return null;
    running = true;
    try { return await retryPost(guild, { ...meta, at: now }, now); } finally { running = false; }
  }
  // bot spento per giorni: niente classifica in ritardo, si continua a contare
  if (due.daysAgo > 2) { await writeMeta({ ...meta, lastKey: due.key }); return { skipped: 'troppo tardi' }; }
  // la settimana la chiude una copia sola del bot: l'altra trova il lucchetto e lascia stare
  if (!(await claimFile(`lock/classifica/${due.key}`, Buffer.from(String(now))))) return { skipped: 'già in corso in un\'altra copia del bot' };
  running = true;
  try { return await runWeekly(guild, { now }); } finally { running = false; }
}

// Stato senza dati personali, per capire cosa è successo (/stato/classifica).
export async function weeklyStatus(guild) {
  const meta = await readMeta();
  const due = lastDue();
  const withXp = (await all('SELECT COUNT(*) AS n FROM levels WHERE week_xp > 0'))[0]?.n ?? null;
  const day = meta?.day ?? (meta?.lastAt ? romeDay(meta.lastAt) : null);
  const saved = day ? JSON.parse((await loadFile(`classifica/${day}.json`))?.toString() ?? 'null') : null;
  return {
    enabled: cfg().enabled, ultimaDomenica: due.key, giaFatta: meta?.lastKey === due.key,
    meta: meta && { lastKey: meta.lastKey, lastAt: meta.lastAt && new Date(meta.lastAt).toISOString(), posted: meta.posted ?? 'non segnato', empty: meta.empty ?? false, error: meta.error ?? null, tries: meta.tries ?? 0 },
    classificaSalvata: saved ? saved.length : 0, conXpOra: Number(withXp),
    canale: Boolean(guild && weeklyChannel(guild)), ruoli: guild ? PLACES.map((p) => Boolean(placeRole(guild, p))) : null,
    giaPubblicata: guild && meta?.lastAt ? await alreadyPosted(guild, meta.lastAt - 60_000) : null,
    xpSalvati: saved ? saved.map((t) => t.xp) : null,
    // tutte le classifiche chiuse finora (quando e quanti XP, niente nomi)
    storico: await Promise.all((await listFiles('classifica/')).map(async (f) => ({
      file: f.name, salvato: new Date(Number(f.created_at)).toISOString(),
      xp: (JSON.parse((await loadFile(f.name))?.toString() ?? '[]')).map((t) => t.xp),
    }))),
    ruoliDatiPrima: guild ? await roleGrants(guild) : null,
    // i ruoli che fanno contare qualcuno come staff (esclusi dalla classifica), con quante persone li hanno
    ruoliStaff: guild ? guild.roles.cache.filter((r) => STAFF_RE.test(r.name) || r.permissions.has(P.Administrator)).map((r) => `${r.name}: ${r.members.size}${r.permissions.has(P.Administrator) ? ' (admin)' : ''}`) : null,
    esclusi: day ? (JSON.parse((await loadFile(`classifica-esclusi/${day}.json`))?.toString() ?? 'null') ?? 'non salvati (settimana chiusa prima di questo controllo)')?.map?.((x) => ({ xp: x.xp, perche: x.perche })) ?? 'non salvati' : null,
    registro: guild ? await auditSummary(guild, meta, saved) : null,
    // canali che potrebbero essere quello della classifica (solo i nomi)
    simili: guild ? guild.channels.cache.filter((c) => /cla|top|lead|rank|podi|settim|class/i.test(plain(c.name))).map((c) => `${c.name} (${c.type})`) : null,
  };
}

// Dal registro attività del server: a chi il bot ha dato i ruoli della classifica
// dopo l'ultima domenica (solo numeri: quante volte, e se sono gli stessi salvati).
async function auditSummary(guild, meta, saved) {
  if (!meta?.lastAt) return null;
  const logs = await Promise.resolve().then(() => guild.fetchAuditLogs({ type: AuditLogEvent.MemberRoleUpdate, limit: 100 })).catch((err) => ({ error: err.message }));
  if (logs.error) return { errore: logs.error };
  const since = meta.lastAt - 10 * 60_000;
  const mine = [...logs.entries.values()].filter((x) => x.executorId === guild.client.user.id && x.createdTimestamp >= since && x.createdTimestamp < meta.lastAt + 60 * 60_000);
  const savedIds = (saved ?? []).map((t) => t.id);
  const out = {};
  for (const x of mine) {
    const m = /^(\d)° nella classifica settimanale/.exec(x.reason ?? '');
    const k = m ? `dato ${m[1]}°` : /Fine della settimana/.test(x.reason ?? '') ? 'tolto' : null;
    if (!k) continue;
    out[k] ??= [];
    out[k].push({ quando: new Date(x.createdTimestamp).toISOString().slice(11, 19), posizioneNeiSalvati: savedIds.indexOf(x.targetId) + 1 || 'non c\'è' });
  }
  return out;
}

// Ogni volta che il bot ha dato un ruolo della classifica (dal registro attività, solo orari).
async function roleGrants(guild) {
  const logs = await Promise.resolve().then(() => guild.fetchAuditLogs({ type: AuditLogEvent.MemberRoleUpdate, limit: 100, user: guild.client.user.id })).catch(() => null);
  if (!logs) return null;
  return [...logs.entries.values()].filter((x) => /nella classifica settimanale|Fine della settimana/.test(x.reason ?? ''))
    .map((x) => `${new Date(x.createdTimestamp).toISOString().slice(0, 19)} ${x.reason}`);
}

export function startWeeklyTimer(client, guildId) {
  const tick = () => {
    const guild = client.guilds.cache.get(guildId);
    if (guild) tickWeekly(guild).then((r) => r && !r.started && console.log('🏆 Classifica settimanale:', JSON.stringify(r))).catch((err) => console.error('Classifica settimanale:', err.message));
  };
  setTimeout(tick, 30_000);
  return setInterval(tick, 60_000);
}
