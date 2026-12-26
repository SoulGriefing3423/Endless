// Il gioco delle astronavi visto da Discord: i messaggi con i pulsanti (nave, mappa,
// mercato, stazione, classifica, colori), il canale con il pannello, il diario di
// bordo e gli arrivi. Le regole stanno in ships.js, i disegni in shipcards.js.
//
// Due versioni dello stesso gioco (impostazione `ships.live`):
// - in prova: tutto sta in "🧪・sezione-test", che vede solo chi è amministratore. Le
//   stelle sono finte e sotto la nave ci sono i pulsanti per andare avanti nel tempo;
// - aperto: il canale "🚀・astronavi", per tutti. Le prove si cancellano da sole.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle as S, ChannelType, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags,
  MessageType, ModalBuilder, OverwriteType, PermissionFlagsBits as P, StringSelectMenuBuilder, TextDisplayBuilder, TextInputBuilder, TextInputStyle, ThreadAutoArchiveDuration,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { get, loadFile, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { backToTop } from './backtotop.js';
import { gamesChannel, lockGamesChannel } from './games.js';
import { isConfined } from './joinroles.js';
import { changeRoles, ensureMembers, memberOrGone, safeRole } from './roles.js';
import { seasonTag } from './season.js';
import { PER_LEVEL } from './stationbonus.js';
import { isTester } from './testmode.js';
import { HOW, howCard, mapCard, marketCard, rankingCard, shipCard, shipsCover, span, stationCard, styleCard } from './shipcards.js';
import {
  arrivals, arrive, canPaint, canSell, costOf, fmt, isLive, LAUNCH, levelOf, loadShips, MARKET, marketOf, MODULES, nextStop, openShip, PAINT_NAMES,
  PAINT_TIER, pendingOf, PER_STAR, purse, ranking, RANKS, shipOf, soldToday, station, STATION, stationPrize, topDonors, tripMs,
} from './ships.js';

const oops = (text) => { throw Object.assign(new Error(text), { userMessage: text }); };
const hash = (...parts) => createHash('sha1').update(JSON.stringify(parts)).digest('hex');

// ─── Pezzi comuni dei messaggi ────────────────────────────────────────────

const btn = (id, label, style = S.Secondary, emoji = null, disabled = false) => { const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled); if (emoji) b.setEmoji(emoji); return b; };
const row = (...list) => new ActionRowBuilder().addComponents(list.filter(Boolean));
const picture = (file) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${file}`));
function message(file, buffer, rows = [], { text = null, mention = [] } = {}) {
  return {
    flags: MessageFlags.IsComponentsV2,
    components: [...(text ? [new TextDisplayBuilder().setContent(text)] : []), picture(file), ...rows],
    files: [new AttachmentBuilder(buffer, { name: file })],
    allowedMentions: { users: mention },
  };
}
const MINE = (style = S.Primary) => btn('nave:apri:nave', 'La mia astronave', style, '🚀');
const back = (id) => btn(`nave:v:${id}:nave`, 'La nave', S.Secondary, '⬅️');
// In prova: pulsanti in più, spiegati da una riga piccola.
const testTools = (...list) => (isLive() ? [] : [new TextDisplayBuilder().setContent('-# 🧪 Strumenti di prova: quando il gioco apre a tutti spariscono.'), row(...list)]);

// ─── Le viste ─────────────────────────────────────────────────────────────

const GLYPH = { drill: '⛏️', cargo: '📦', engine: '🔥', radar: '📡' };
const arrivalNote = (stop) => `Arrivo ${stop.on}! +${fmt(stop.stars)} stelle`;

// La nave: chi non ce l'ha la riceve adesso. `mine: false` = la guarda qualcun altro (niente pulsanti).
async function shipView(member, { ship = null, stars = null, note = null, mine = true } = {}) {
  let first = ship;
  if (!first) {
    const r = mine ? await openShip(member.id) : { ship: await shipOf(member.id) };
    if (!r.ship) oops(`${member.displayName} non ha ancora un'astronave.`);
    if (r.created) note ??= 'Ecco la tua nave: parti per la Luna!';
    first = r.ship;
  }
  // se il viaggio è finito proprio adesso si atterra subito, senza aspettare il giro del minuto
  const landed = first.trip_to != null && first.trip_until <= Date.now() ? await land(member.guild, member.id, { member, here: true }) : null;
  if (landed) { first = landed.ship; stars = null; note = arrivalNote(landed.stop); }
  const now = Date.now(), id = member.id;
  const img = await shipCard({ owner: member.displayName, ship: first, pending: pendingOf(first, member, now), now, level: levelOf(first), stars: stars ?? await purse(id), note });
  if (!mine) return message('astronave.webp', img, [row(MINE())]);
  const up = (key) => { const cost = costOf(key, first[key]); return btn(`nave:up:${id}:${key}:${first[key]}`, cost ? `${MODULES[key].name} · ${fmt(cost)}` : `${MODULES[key].name} al massimo`, S.Secondary, GLYPH[key], !cost); };
  return message('astronave.webp', img, [
    row(btn(`nave:raccogli:${id}`, 'Raccogli', S.Success, '💎'), btn(`nave:v:${id}:mappa`, first.trip_to == null ? 'Viaggia' : 'Il viaggio', S.Primary, '🪐'),
      btn(`nave:v:${id}:mercato`, 'Vendi', S.Secondary, '⭐'), btn(`nave:v:${id}:stazione`, 'Stazione', S.Secondary, '🛰️')),
    row(...Object.keys(MODULES).map(up)),
    row(btn(`nave:v:${id}:stile`, 'Nome e colore', S.Secondary, '🎨'), btn(`nave:v:${id}:classifica`, 'Classifica', S.Secondary, '🏆'), btn(`nave:v:${id}:nave`, 'Aggiorna', S.Secondary, '🔄')),
    ...testTools(btn(`nave:prova:${id}:ora`, '+1 ora', S.Secondary, '⏩'), btn(`nave:prova:${id}:mezza`, '+12 ore', S.Secondary, '⏩'), btn(`nave:prova:${id}:stelle`, '+10.000', S.Secondary, '⭐'),
      btn(`nave:prova:${id}:cristalli`, '+5.000', S.Secondary, '💎'), btn(`nave:prova:${id}:zero`, 'Da capo', S.Danger, '🧹')),
  ]);
}

const myShip = async (member, ship) => ship ?? await shipOf(member.id) ?? oops('Non hai ancora un\'astronave: aprila con **La mia astronave**.');

async function mapView(member, { ship: given = null } = {}) {
  const ship = await myShip(member, given), now = Date.now(), next = nextStop(ship), id = member.id, trip = ship.trip_to != null;
  const have = ship.crystals + pendingOf(ship, member, now).amount;
  const img = await mapCard({ ship, next, have, time: next ? span(trip ? Math.max(0, ship.trip_until - now) : tripMs(next, ship)) : null });
  return message('mappa.webp', img, [row(
    next && !trip && btn(`nave:parti:${id}:${ship.planet + 1}`, `Parti per ${next.name}`, S.Success, '🚀'), back(id),
    !next && btn(`nave:v:${id}:stazione`, 'Stazione', S.Primary, '🛰️'))]);
}

async function marketView(member, { ship: given = null, note = null } = {}) {
  const ship = await myShip(member, given), now = Date.now(), id = member.id, can = canSell(ship, member, now), sold = soldToday(ship, now), limit = marketOf(ship);
  const have = ship.crystals + pendingOf(ship, member, now).amount;
  const img = await marketCard({ ship, have, can, sold, limit, next: MARKET[ship.radar] ?? null, note });
  const lots = [...new Set([Math.min(10, can), Math.floor(can / 2), can])].filter((n) => n > 0).sort((a, b) => a - b);
  return message('mercato.webp', img, [
    lots.length ? row(...lots.map((n, k) => btn(`nave:vendi:${id}:${n}`, `${fmt(n * PER_STAR)} cristalli → ${fmt(n)} ${n === 1 ? 'stella' : 'stelle'}`, k === lots.length - 1 ? S.Success : S.Secondary, '⭐')))
      : row(btn('nave:niente', sold >= limit ? 'Per oggi hai venduto tutto il possibile' : `Servono almeno ${PER_STAR} cristalli`, S.Secondary, null, true)),
    row(back(id)),
  ]);
}

async function stationData(guild) {
  const [st, top, members] = await Promise.all([station(), topDonors(20), ensureMembers(guild)]);
  return {
    level: st.level, crystals: st.crystals, goal: st.goal, bonus: st.level * PER_LEVEL, prize: stationPrize(st.level + 1),
    donors: top.filter((d) => members.has(d.user_id)).slice(0, 3).map((d) => ({ name: members.get(d.user_id).displayName, donated: Number(d.donated) })),
  };
}
async function stationView(member, { ship: given = null, note = null, celebrate = false } = {}) {
  const [ship, data] = await Promise.all([given ?? shipOf(member.id), stationData(member.guild)]), id = member.id;
  const img = await stationCard({ ...data, note, celebrate });
  if (!ship) return message('stazione.webp', img, [row(MINE())]); // senza nave si guarda e basta
  const have = ship.crystals + pendingOf(ship, member).amount, half = Math.floor(have / 2);
  return message('stazione.webp', img, [
    ...(data.goal ? [have > 0
      ? row(have > 100 && btn(`nave:dona:${id}:100`, 'Dona 100', S.Secondary, '💎'), half > 0 && half !== 100 && btn(`nave:dona:${id}:${half}`, `Dona metà · ${fmt(half)}`, S.Secondary, '💎'),
        btn(`nave:dona:${id}:tutto`, `Dona tutto · ${fmt(have)}`, S.Success, '💎'), btn(`nave:quanto:${id}`, 'Altra quantità', S.Secondary, '✏️'))
      : row(btn('nave:niente', 'Raccogli prima un po\' di cristalli', S.Secondary, null, true))] : []),
    row(back(id)),
    ...testTools(btn(`nave:prova:${id}:quasi`, 'Quasi al livello dopo', S.Secondary, '⏩', !data.goal), btn(`nave:prova:${id}:vuota`, 'Stazione da capo', S.Danger, '🧹')),
  ]);
}

async function rankView(member) {
  const members = await ensureMembers(member.guild), all = (await ranking()).filter((s) => members.has(s.user_id)), place = all.findIndex((s) => s.user_id === member.id) + 1;
  const img = await rankingCard({ rows: all.slice(0, 7).map((ship) => ({ ship, name: members.get(ship.user_id).displayName, level: levelOf(ship) })), me: place ? { place, total: all.length } : null });
  return message('classifica-navi.webp', img, [row(place ? back(member.id) : MINE())]);
}

async function styleView(member, { ship: given = null, note = null } = {}) {
  const ship = await myShip(member, given), id = member.id, tester = isTester(member), open = Object.keys(PAINT_NAMES).filter((c) => canPaint(member, c, tester));
  const img = await styleCard({ ship, owner: member.displayName, open, note });
  const menu = new StringSelectMenuBuilder().setCustomId(`nave:colore:${id}`).setPlaceholder('Scegli il colore').addOptions(Object.entries(PAINT_NAMES).map(([value, label]) => ({
    value, label, default: ship.color === value, ...(PAINT_TIER[value] ? { description: `Con Endless ${PAINT_TIER[value] === 'premium' ? 'Premium' : 'Titanium'}` } : {}),
  })));
  return message('colori-nave.webp', img, [row(menu), row(btn(`nave:nome:${id}`, 'Cambia nome', S.Primary, '✏️'), back(id))]);
}

const VIEWS = { nave: shipView, mappa: mapView, mercato: marketView, stazione: stationView, classifica: rankView, stile: styleView };
export const view = (kind, member, opts) => (VIEWS[kind] ?? shipView)(member, opts);

const field = (id, label, placeholder, max) => new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setPlaceholder(placeholder).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(max));
export const nameModal = (id) => new ModalBuilder().setCustomId(`nave:nome2:${id}`).setTitle('Il nome della tua nave').addComponents(field('nome', 'Come si chiama?', 'es. Stella Polare', 20));
export const giveModal = (id) => new ModalBuilder().setCustomId(`nave:quanto2:${id}`).setTitle('Dona alla Stazione Endless').addComponents(field('quanti', 'Quanti cristalli doni?', 'es. 250, metà, tutto', 12));

// ─── Chi può giocare e dove ───────────────────────────────────────────────

// In prova si gioca solo nella sezione test, così gli altri non vedono niente.
export async function checkPlace(i) {
  if (isLive()) return;
  const id = (await load()).channel;
  if (!id || (i.channelId !== id && i.channel?.parentId !== id)) oops(`Il gioco delle astronavi è ancora in prova${id ? `: si prova in <#${id}>` : ''}.`);
}
export const checkPlayer = async (member) => { if (await isConfined(member.id)) oops('Adesso non puoi giocare.'); };

// ─── Quello che il bot ricorda: canale, pannello, stazione, diario, ruoli ─

const FILE = (live = isLive()) => `meta/astronavi-${live ? 'aperto' : 'prova'}`;
let state = null;
const load = async () => (state ??= JSON.parse((await loadFile(FILE()))?.toString() ?? '{}'));
const patch = async (p) => { state = { ...(await load()), ...p }; await saveFile(FILE(), Buffer.from(JSON.stringify(state))); return state; };

export async function shipsChannel(guild, { create = false } = {}) {
  const saved = (await load()).channel, live = isLive();
  if (saved && guild.channels.cache.get(saved)) return guild.channels.cache.get(saved);
  const found = findText(guild, live ? (n) => /・astronavi$/i.test(n) : (n) => /・sezione-test$/i.test(n));
  if (found) { await patch({ channel: found.id }); return found; }
  if (!create) return null;
  const channel = live ? await openChannel(guild) : await testChannel(guild);
  await patch({ channel: channel.id });
  return channel;
}
// La sezione test: accanto al canale di prova, nascosta a tutti tranne agli amministratori (e al bot).
async function testChannel(guild) {
  const near = guild.channels.cache.get(getSettings('gift').preview) ?? null, me = guild.members.me?.id ?? guild.client.user.id;
  const channel = await guild.channels.create({
    name: '🧪・sezione-test', type: ChannelType.GuildText, parent: near?.parentId ?? null, reason: 'Sezione test: si prova qui prima di aprire a tutti',
    topic: 'Qui si provano le novità prima di aprirle a tutti. La vede solo chi è amministratore.',
    permissionOverwrites: [
      { id: guild.id, type: OverwriteType.Role, deny: P.ViewChannel },
      { id: me, type: OverwriteType.Member, allow: P.ViewChannel | P.SendMessages | P.AttachFiles | P.EmbedLinks | P.ReadMessageHistory | P.ManageMessages | P.CreatePublicThreads | P.SendMessagesInThreads | P.ManageThreads },
    ],
  });
  if (near && near.parentId === channel.parentId) await channel.setPosition(near.position + 1).catch(() => {});
  return channel;
}
// Il canale vero: sopra i giochi, con gli stessi permessi (chiuso: si gioca con i pulsanti).
async function openChannel(guild) {
  const near = await gamesChannel(guild);
  const overwrites = near ? near.permissionOverwrites.cache.map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield })) : [];
  const channel = await guild.channels.create({
    name: '🚀・astronavi', type: ChannelType.GuildText, parent: near?.parentId ?? null, permissionOverwrites: overwrites, reason: 'Il gioco delle astronavi',
    topic: 'Costruisci la tua astronave con le stelle, raggiungi i pianeti e aiuta la Stazione Endless.',
  });
  if (near && near.parentId === channel.parentId) await channel.setPosition(near.position).catch(() => {});
  await lockGamesChannel(channel);
  return channel;
}

// ─── Il diario di bordo: un thread con gli arrivi ─────────────────────────

async function diaryThread(guild) {
  const channel = await shipsChannel(guild); if (!channel) return null;
  const id = (await load()).diary, old = id ? guild.channels.cache.get(id) ?? await guild.channels.fetch(id).catch((err) => { if (err.code === 10003) return null; throw err; }) : null;
  if (old) return old;
  const thread = await channel.threads.create({ name: '📡・diario di bordo', type: ChannelType.PublicThread, autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek, reason: 'Astronavi: gli arrivi sui pianeti' });
  await patch({ diary: thread.id });
  // via la riga "ha iniziato un thread": nel canale resta solo il pannello
  const last = await channel.messages.fetch({ limit: 5 }).catch(() => null);
  for (const m of last?.values() ?? []) if (m.type === MessageType.ThreadCreated && m.author?.id === guild.client.user.id) await m.delete().catch(() => {});
  return thread;
}

// ─── Arrivi e titoli ──────────────────────────────────────────────────────

const titleOf = (k) => RANKS[k].name.split('・').at(-1);
async function giveTitle(member, planet) {
  const k = RANKS.findIndex((r) => r.planet === planet);
  if (k < 0) return null;
  if (!isLive()) return titleOf(k); // in prova il ruolo non si dà
  const guild = member.guild, ids = (await load()).roles ?? {}, find = (n) => (ids[n] && guild.roles.cache.get(ids[n])) || null;
  let role = find(k);
  if (!role) { role = await guild.roles.create({ name: RANKS[k].name, color: RANKS[k].color, permissions: [], reason: 'Astronavi: titoli' }); await patch({ roles: { ...ids, [k]: role.id } }); }
  const before = RANKS.map((_, n) => find(n)).filter((r) => r && r.id !== role.id && member.roles.cache.has(r.id));
  if (safeRole(guild, role)) await changeRoles(member, { add: [role], remove: before }, `Astronavi: ${titleOf(k)}`);
  return titleOf(k);
}

// Fa atterrare chi è arrivato: premio, titolo e una riga nel diario. here: sta già guardando la nave (niente notifica).
export async function land(guild, userId, { member = null, here = false } = {}) {
  const m = member ?? await memberOrGone(guild, userId); // se Discord non risponde si riprova tra un minuto
  const r = await arrive(userId, m);
  if (!r) return null;
  if (m) {
    const title = await giveTitle(m, r.ship.planet).catch((err) => { console.error('Astronavi (titolo):', err.message); return null; });
    const job = tellArrival(guild, m, r, title, here).catch((err) => console.error('Astronavi (diario):', err.message));
    if (!here) await job;
  }
  return r;
}
async function tellArrival(guild, member, { ship, stop }, title, here) {
  const thread = await diaryThread(guild); if (!thread) return;
  const now = Date.now(), img = await shipCard({ owner: member.displayName, ship, pending: pendingOf(ship, member, now), now, level: levelOf(ship), stars: await purse(member.id), note: arrivalNote(stop) });
  const text = `🚀 ${member} ha raggiunto **${stop.name}**!${title ? ` Nuovo titolo: **${title}**${isLive() ? '' : ' (in prova il ruolo non si dà)'}.` : ''}`;
  await thread.send(message('arrivo.webp', img, [row(MINE(S.Secondary))], { text, mention: here ? [] : [member.id] }));
}

export async function shipsTick(guild) {
  let landed = 0;
  for (const id of await arrivals()) {
    try { if (await land(guild, id)) landed++; } catch (err) { console.error('Astronavi (arrivi):', err.message); }
  }
  return landed;
}
export function startShips(guild) {
  const tick = () => shipsTick(guild).catch((err) => console.error('Astronavi:', err.message));
  tick();
  return setInterval(tick, 60_000);
}

// ─── La stazione sale di livello: lo sanno tutti ──────────────────────────

export async function tellLevel(guild, ups) {
  const level = ups.at(-1).level, prizes = new Map();
  for (const u of ups) for (const w of u.winners) prizes.set(w.user_id, (prizes.get(w.user_id) ?? 0) + w.stars);
  const best = [...prizes].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, stars]) => `<@${id}> +${fmt(stars)}`).join(' · ');
  const img = await stationCard({ ...(await stationData(guild)), celebrate: true, note: level >= STATION.length ? 'La Stazione è completa!' : `Livello ${level}!` });
  const text = `🛰️ **La Stazione Endless è al livello ${level}!** Adesso tutto il server ha **+${level * PER_LEVEL}%** di XP e di stelle del giornaliero.${best ? `\n⭐ Premi a chi ha donato: ${best}` : ''}`;
  // aperto a tutti: la notizia va in general; in prova resta nel diario
  const where = isLive() ? findText(guild, (n) => /・general$/i.test(n)) ?? findText(guild, 'general') : await diaryThread(guild);
  await where?.send(message('stazione.webp', img, [row(MINE())], { text }));
}

// ─── Il pannello del canale ───────────────────────────────────────────────

const TEST_TEXT = '## 🧪 Sezione test\nQui provi il gioco delle astronavi **prima di aprirlo a tutti**: questo canale lo vede solo chi è amministratore.\n'
  + '- le stelle sono **finte**: quelle vere non si toccano\n- sotto la tua nave ci sono i pulsanti per **andare avanti nel tempo** e avere più stelle e cristalli\n'
  + '- quando si apre a tutti, queste prove si cancellano e si riparte da zero';

async function publishPanel(guild, channel, diary) {
  const components = [
    ...(isLive() ? [] : [new TextDisplayBuilder().setContent(TEST_TEXT)]), picture('astronavi.webp'), picture('come-si-gioca.webp'),
    row(MINE(), btn('nave:apri:classifica', 'Classifica', S.Secondary, '🏆'),
      diary && new ButtonBuilder().setStyle(S.Link).setURL(`https://discord.com/channels/${guild.id}/${diary.id}`).setLabel('Diario di bordo').setEmoji('📡')),
  ];
  const { panel, panelVersion } = await load(), version = hash('v1', seasonTag(), HOW, components.map((c) => c.toJSON()));
  const old = panel ? await channel.messages.fetch(panel).catch((err) => { if (err.code === 10008) return null; throw err; }) : null;
  if (old && panelVersion === version) return { message: old };
  const [cover, info] = await Promise.all([shipsCover(), howCard()]);
  const payload = { flags: MessageFlags.IsComponentsV2, components, files: [new AttachmentBuilder(cover, { name: 'astronavi.webp' }), new AttachmentBuilder(info, { name: 'come-si-gioca.webp' })], allowedMentions: { parse: [] } };
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  await patch({ panel: msg.id, panelVersion: version });
  return { message: msg, changed: true, sent: !old };
}

// La stazione dal vivo, sotto il pannello: si modifica quando qualcuno dona.
export async function updateStation(guild) {
  const channel = await shipsChannel(guild); if (!channel) return null;
  const data = await stationData(guild), { station: id, stationVersion } = await load(), version = hash('s1', seasonTag(), data);
  const old = id ? await channel.messages.fetch(id).catch((err) => { if (err.code === 10008) return null; throw err; }) : null;
  if (old && stationVersion === version) return { message: old };
  const payload = message('stazione.webp', await stationCard(data), [row(MINE(), btn('nave:apri:stazione', 'Dona cristalli', S.Success, '💎'))]);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  await patch({ station: msg.id, stationVersion: version });
  return { message: msg, changed: true };
}
// Più donazioni vicine = una modifica sola.
let soon = null;
export function refreshStation(guild, wait = isLive() ? 90_000 : 4000) {
  soon ??= setTimeout(() => { soon = null; updateStation(guild).catch((err) => console.error('Stazione:', err.message)); }, wait);
}

export async function publishShips(guild) {
  const { ships, launched } = await loadShips(); state = null;
  if (launched) await closeTest(guild).catch((err) => console.error('Astronavi (prove):', err.message));
  const channel = await shipsChannel(guild, { create: true });
  const diary = await diaryThread(guild).catch((err) => { console.error('Astronavi (diario):', err.message); return null; });
  const panel = await publishPanel(guild, channel, diary);
  const s = await load();
  if (panel.sent && s.station) { await channel.messages.delete(s.station).catch(() => {}); await patch({ station: null }); } // pannello nuovo: la stazione deve restare sotto
  const st = await updateStation(guild);
  await backToTop('astronavi', channel, [panel.message.id, st.message.id]);
  return { channel: channel.name, live: isLive(), ships, launched, changed: Boolean(panel.changed || st.changed) };
}
// Il gioco apre a tutti: dalla sezione test se ne va il pannello di prova (il canale resta per le prossime prove).
async function closeTest(guild) {
  const old = JSON.parse((await loadFile(FILE(false)))?.toString() ?? '{}'), channel = old.channel && guild.channels.cache.get(old.channel);
  for (const id of [old.panel, old.station]) if (channel && id) await channel.messages.delete(id).catch(() => {});
}

// Per la pagina di stato: solo numeri, nessun nome.
export async function shipsStatus() {
  const s = await load(), st = await station(), n = async (where = '') => Number((await get(`SELECT COUNT(*) AS n FROM ships ${where}`)).n);
  return { aperto: isLive(), lanciato: Boolean(await loadFile(LAUNCH)), canale: Boolean(s.channel), pannello: Boolean(s.panel), stazioneDalVivo: Boolean(s.station), diario: Boolean(s.diary), navi: await n(), inViaggio: await n('WHERE trip_to IS NOT NULL'), stazione: { livello: st.level, cristalli: st.crystals, servono: st.goal } };
}
