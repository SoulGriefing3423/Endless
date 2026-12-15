// Classifica settimanale: ogni domenica alle 12:00 (ora italiana) i tre più
// attivi della settimana (XP da chat e vocale) prendono un ruolo per sette
// giorni e delle stelle. Il post è quello di sempre, tre immagini
// (copertina, premi, podio) rifatte nello stile nuovo.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, PermissionFlagsBits as P, PermissionsBitField, SeparatorBuilder,
  SeparatorSpacingSize, TextDisplayBuilder,
} from 'discord.js';
import { all, loadFile, run, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { addStars, fmt, romeDay } from './economy.js';
import { weeklyCover, weeklyPodium, weeklyPrizes } from './cards.js';
import { e } from './theme.js';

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

export const weeklyChannel = (guild) => (cfg().channel && guild.channels.cache.get(cfg().channel)) || findText(guild, (n) => /・classifica$/i.test(n)) || findText(guild, 'classifica');

// ─── Classifica ───────────────────────────────────────────────────────────

// I primi della settimana ancora nel server (niente bot né chi è in prigione).
export async function standings(guild, limit = 10, { cacheOnly = false } = {}) {
  const rows = await all('SELECT user_id, week_xp, xp FROM levels WHERE week_xp > 0 ORDER BY week_xp DESC, xp DESC LIMIT ?', limit + 50);
  const jailed = new Set((await all('SELECT user_id FROM jail')).map((r) => r.user_id));
  const out = [];
  for (const r of rows) {
    if (jailed.has(r.user_id)) continue;
    const member = guild.members.cache.get(r.user_id) ?? (cacheOnly ? null : await guild.members.fetch(r.user_id).catch(() => null));
    if (!member || member.user.bot) continue;
    out.push({ member, xp: Number(r.week_xp) });
    if (out.length >= limit) break;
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
  const podiumLines = top.slice(0, 3).map((t, i) => {
    const role = roles[i];
    return `${PLACES[i].medal} **${i + 1}°** ${t.member} · **${fmt(t.xp)} XP**\n-# ${role ? `${role} per una settimana · ` : ''}+${fmt(s[PLACES[i].prize])} stelle · +${s[PLACES[i].boost]}% XP`;
  });
  const rest = top.slice(3, 10).map((t, i) => `**${i + 4}.** ${t.member} · ${fmt(t.xp)} XP`);
  const container = new ContainerBuilder().setAccentColor(0x7c4dff)
    .addMediaGalleryComponents(gallery('classifica.png'), gallery('premi.png'), gallery('podio.png'))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent([`## ${e.trofeo} Classifica della settimana`, `-# ${week}`, '', ...podiumLines].join('\n')));
  if (rest.length) container.addTextDisplayComponents(new TextDisplayBuilder().setContent([`### ${e.classifica} Dal 4° al ${3 + rest.length}°`, ...rest].join('\n')));
  container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Contano gli XP di chat e vocale. La classifica riparte da zero adesso: la prossima esce ${DAY_NAMES[s.day].toLowerCase()} alle ${String(s.hour).padStart(2, '0')}:00.`))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('classifica:me').setLabel('La mia posizione').setStyle(ButtonStyle.Secondary).setEmoji(e.classifica)));
  const ids = top.slice(0, 3).map((t) => t.member.id);
  return {
    flags: MessageFlags.IsComponentsV2,
    components: [new TextDisplayBuilder().setContent(`${e.trofeo} ${ids.map((id) => `<@${id}>`).join(' ')}`), container],
    files: [new AttachmentBuilder(cover, { name: 'classifica.png' }), new AttachmentBuilder(prizes, { name: 'premi.png' }), new AttachmentBuilder(podium, { name: 'podio.png' })],
    allowedMentions: { users: ids },
  };
}

// preview: solo il messaggio, senza ruoli, stelle né azzeramento.
export async function runWeekly(guild, { preview = false, now = Date.now() } = {}) {
  const meta = await readMeta();
  const from = meta?.lastAt ?? now - 7 * DAY;
  const top = await standings(guild, 10);
  const roles = preview ? PLACES.map((p) => placeRole(guild, p)) : await ensureRoles(guild);
  if (!top.length) {
    if (!preview) await writeMeta({ lastKey: lastDue(now).key, lastAt: now });
    return { empty: true };
  }
  const payload = await buildPost(guild, top, { from, to: now, roles });
  if (preview) return { payload, top };

  // ruoli: via a chi li aveva, ai tre nuovi
  await guild.members.fetch().catch(() => {});
  for (const [i, role] of roles.entries()) {
    if (!role) continue;
    for (const m of role.members.values()) if (m.id !== top[i]?.member.id) await m.roles.remove(role, 'Fine della settimana').catch(() => {});
    const winner = top[i]?.member;
    if (winner && !winner.roles.cache.has(role.id)) await winner.roles.add(role, `${i + 1}° nella classifica settimanale`).catch((err) => console.error('Classifica (ruolo):', err.message));
  }
  for (const [i, t] of top.slice(0, 3).entries()) await addStars(t.member.id, cfg()[PLACES[i].prize]);

  const channel = weeklyChannel(guild);
  const msg = channel ? await channel.send(payload).catch((err) => console.error('Classifica (post):', err.message)) : null;
  for (const [i, t] of top.slice(0, 3).entries()) {
    await t.member.send({ content: `${PLACES[i].medal} Sei **${i + 1}°** nella classifica settimanale di **${guild.name}** con ${fmt(t.xp)} XP: ${roles[i] ? `hai il ruolo **${roles[i].name}** per una settimana e ` : ''}+${fmt(cfg()[PLACES[i].prize])} stelle.${msg ? `\n${msg.url}` : ''}` }).catch(() => {});
  }
  await saveFile(`classifica/${romeDay(now)}.json`, Buffer.from(JSON.stringify(top.map((t) => ({ id: t.member.id, name: t.member.user.username, xp: t.xp })))));
  await run('UPDATE levels SET week_xp = 0 WHERE week_xp > 0');
  await writeMeta({ lastKey: lastDue(now).key, lastAt: now });
  return { posted: Boolean(msg), channel: channel?.name ?? null, top: top.slice(0, 3).map((t) => t.member.user.username) };
}

// Ogni minuto: è domenica dopo le 12 e non è ancora uscita? Allora esce.
let running = false;
export async function tickWeekly(guild, now = Date.now()) {
  if (!cfg().enabled || running) return null;
  const meta = await readMeta();
  const due = lastDue(now);
  // prima volta: si comincia a contare da adesso, senza pubblicare
  if (!meta) { await writeMeta({ lastKey: due.key, lastAt: now }); return { started: true }; }
  if (meta.lastKey === due.key) return null;
  // bot spento per giorni: niente classifica in ritardo, si continua a contare
  if (due.daysAgo > 2) { await writeMeta({ ...meta, lastKey: due.key }); return { skipped: 'troppo tardi' }; }
  running = true;
  try { return await runWeekly(guild, { now }); } finally { running = false; }
}

export function startWeeklyTimer(client, guildId) {
  const tick = () => {
    const guild = client.guilds.cache.get(guildId);
    if (guild) tickWeekly(guild).then((r) => r && !r.started && console.log('🏆 Classifica settimanale:', JSON.stringify(r))).catch((err) => console.error('Classifica settimanale:', err.message));
  };
  setTimeout(tick, 30_000);
  return setInterval(tick, 60_000);
}
