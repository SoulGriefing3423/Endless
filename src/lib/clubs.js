// Club privati: nella categoria "›› Club privati" c'è la chat "🔐・club-privati"
// con le immagini e due pulsanti.
// - "Crea il tuo club": una vocale privata tutta tua (una a testa), se hai
//   Endless Titanium oppure sei almeno al livello impostato (30).
// - "Gestisci il tuo club": una scheda che vedi solo tu, con l'immagine del
//   club e pochi pulsanti (nome, invita, rimuovi, limite, mostra/nascondi, elimina).
// Il club resta anche quando è vuoto. Se il proprietario esce dal server e non
// rientra entro 7 giorni, si elimina da solo.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder, MediaGalleryItemBuilder,
  MessageFlags, OverwriteType, PermissionFlagsBits as P, StringSelectMenuBuilder, TextDisplayBuilder, UserSelectMenuBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { all, get, loadFile, run, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { channelUrl, findText } from './channels.js';
import { getLevelRow, levelFromXp } from './levels.js';
import { hasTier, itemOf } from './shop.js';
import { themeOf } from './perks.js';
import { isConfined } from './joinroles.js';
import { memberOrGone } from './roles.js';
import { sendLog } from './security.js';
import { isTester } from './testmode.js';
import { e } from './theme.js';
import { backToTop, findPanel } from './backtotop.js';
import { seasonTag } from './season.js';

const LAYOUT = 'v1';
const COLORS = ['#c9a7ff', '#7b4dff'];
const cfg = () => getSettings('clubs');
// Club potenziato (Endless Titanium): il doppio degli invitati.
const isTitanium = (guild, userId) => { const m = guild.members.cache.get(userId); return Boolean(m && hasTier(m, 'titanium')); };
export const limitFor = (guild, ownerId) => (isTitanium(guild, ownerId) ? cfg().maxMembers * 2 : cfg().maxMembers);

// ─── Categoria e chat ─────────────────────────────────────────────────────

export const clubCategory = (guild) => guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && /club\s*privat/i.test(c.name)) ?? null;

// Ruoli che non devono vedere niente (prigione, quarantena, bannati).
function blockedRoles(guild) {
  const jail = getSettings('jail').role;
  return [...guild.roles.cache.filter((r) => /quarantine|quarantena/i.test(r.name) || r.id === jail || /・bannato$/i.test(r.name)).values()];
}

// La chat: la cerca, se no la crea in cima alla categoria. Tutti la vedono, nessuno ci scrive.
export async function clubsChannel(guild) {
  const id = cfg().channel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return { channel: saved };
  const found = findText(guild, (n) => /club-privati$/i.test(n));
  if (found) { updateSettings('clubs', (v) => { v.channel = found.id; }); return { channel: found }; }
  const parent = clubCategory(guild);
  if (!parent) return { channel: null };
  const deny = P.SendMessages | P.AddReactions | P.CreatePublicThreads | P.CreatePrivateThreads | P.SendMessagesInThreads;
  const overwrites = [
    { id: guild.id, type: OverwriteType.Role, allow: P.ViewChannel | P.ReadMessageHistory, deny },
    { id: guild.client.user.id, type: OverwriteType.Member, allow: P.ViewChannel | P.SendMessages | P.EmbedLinks | P.AttachFiles | P.ReadMessageHistory },
    ...blockedRoles(guild).map((r) => ({ id: r.id, type: OverwriteType.Role, deny: P.ViewChannel })),
  ];
  const channel = await guild.channels.create({
    name: '🔐・club-privati', type: ChannelType.GuildText, parent: parent.id, permissionOverwrites: overwrites,
    topic: 'Crea il tuo club privato: una vocale tutta tua dove entra solo chi inviti tu (Titanium o livello alto).', reason: 'Chat dei club privati',
  });
  updateSettings('clubs', (v) => { v.channel = channel.id; });
  return { channel, created: true };
}

// ─── Il pannello nella chat ───────────────────────────────────────────────

const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));

export async function panelPayload(guild, { draw = true } = {}) {
  const { minLevel, maxMembers } = cfg();
  const cover = {
    logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Club privati', icon: 'lock', mascot: 'club', look: COVER_LOOK, colors: COLORS,
    lines: ['Una vocale privata tutta tua', 'dove entra solo chi inviti tu'],
  };
  const who = {
    colors: COLORS, heading: 'CHI PUÒ CREARLO',
    tiers: [
      { icon: 'sparkle', colors: ['#d9e2ff', '#7d8cff'], title: 'Grado', pre: 'con', big: 'Titanium', post: 'dallo shop', pill: 'Stelle o PayPal' },
      { icon: 'bars', colors: COLORS, title: 'Livello', pre: 'dal livello', big: String(minLevel), post: 'in su', pill: 'Chat e vocale', highlight: true },
    ],
    factsHeading: 'DA SAPERE',
    facts: [
      { icon: 'check', colors: ['#5ef0b0', '#1fae74'], text: 'Basta una delle due: non servono entrambe.' },
      { icon: 'users', colors: ['#6f7bff', '#4752e0'], text: `Un club a testa: fino a ${maxMembers} invitati, ${maxMembers * 2} con Titanium.` },
    ],
  };
  const how = {
    colors: COLORS, heading: 'COSA PUOI FARE',
    rows: [
      { icon: 'door', colors: COLORS, title: 'Crea il tuo club', text: 'Una vocale privata qui in Club privati. Entra solo chi inviti tu.' },
      { icon: 'card', colors: ['#6f7bff', '#4752e0'], title: 'Gestisci il tuo club', text: 'Nome, persone, limite e visibilità con pochi pulsanti. Lo vedi solo tu.' },
    ],
    factsHeading: 'COME FUNZIONA',
    facts: [
      { icon: 'lock', colors: COLORS, text: 'Chi non hai invitato non può entrare.' },
      { icon: 'mic', colors: ['#ff8fb1', '#e0457b'], text: 'Il club resta tuo anche quando è vuoto.' },
      { icon: 'radar', colors: ['#a8e6ff', '#3d8bff'], text: 'Puoi tenerlo nascosto o mostrarlo nella lista.' },
    ],
  };
  const [a, b, c] = await drawAll(draw, () => [verticalCover(cover), verticalInfo(who), verticalInfo(how)]);
  const components = [
    gallery('club.png'), gallery('club-chi.png'), gallery('club-come.png'),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('club:create').setLabel('Crea il tuo club').setStyle(ButtonStyle.Success).setEmoji('🔐'),
      new ButtonBuilder().setCustomId('club:manage').setLabel('Gestisci il tuo club').setStyle(ButtonStyle.Secondary).setEmoji('⚙️'),
    ),
  ];
  const { logo, ...stable } = cover;
  return {
    flags: MessageFlags.IsComponentsV2, components,
    files: [new AttachmentBuilder(a, { name: 'club.png' }), new AttachmentBuilder(b, { name: 'club-chi.png' }), new AttachmentBuilder(c, { name: 'club-come.png' })],
    version: createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify([stable, who, how, components.map((x) => x.toJSON())])).digest('hex'),
  };
}

export async function publishClubs(guild, { force = false } = {}) {
  const { channel, created } = await clubsChannel(guild);
  if (!channel) return { skipped: 'categoria "Club privati" non trovata' };
  const { version } = await panelPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/clubs-panel'))?.toString() ?? 'null');
  const id = cfg().panelMessageId;
  const { message: old } = await findPanel(channel, id, 'club.png');
  if (!force && old && meta?.version === version) { await backToTop('club', channel, [old.id]); return { skipped: 'già aggiornato', channel: channel.name }; }
  const { version: _, ...payload } = await panelPayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  updateSettings('clubs', (v) => { v.panelMessageId = msg.id; });
  await saveFile('meta/clubs-panel', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  await backToTop('club', channel, [msg.id]);
  return { published: true, channel: channel.name, created: Boolean(created) };
}

// ─── Chi può averlo ───────────────────────────────────────────────────────

export async function eligibility(member) {
  const titanium = hasTier(member, 'titanium');
  const { level } = levelFromXp(Number((await getLevelRow(member.id)).xp));
  const ok = titanium || level >= cfg().minLevel || isTester(member);
  return { ok, titanium, level };
}

export function notEligibleText(level) {
  const shop = getSettings('shop').channel;
  return [
    `${e.lucchetto ?? '🔒'} Il club privato è per chi ha **${itemOf('titanium')?.name ?? 'Endless Titanium'}** oppure è almeno al **livello ${cfg().minLevel}**.`,
    `Ora sei al **livello ${level}**: ti mancano ${Math.max(0, cfg().minLevel - level)} livelli, oppure prendi Titanium${shop ? ` in <#${shop}>` : ' nello shop'}.`,
  ].join('\n');
}

// ─── Il club ──────────────────────────────────────────────────────────────

const OWNER = { ViewChannel: true, Connect: true, Speak: true, Stream: true, UseVAD: true, PrioritySpeaker: true, SendMessages: true, ReadMessageHistory: true };
const GUEST = { ViewChannel: true, Connect: true, Speak: true, Stream: true, UseVAD: true, SendMessages: true, ReadMessageHistory: true };
const busy = new Set();

const cleanName = (s) => String(s ?? '').replace(/[@#`*_~|<>]/g, '').replace(/\s+/g, ' ').trim();
// Le vocali di Endless si chiamano "▸ Nome": se il nome non inizia già con un simbolo o un'emoji lo aggiungiamo.
export const clubName = (raw) => { const n = cleanName(raw).slice(0, 88); return n && /^[\p{L}\p{N}]/u.test(n) ? `▸ ${n}` : n; };

// Il club di questa persona (se il canale è stato cancellato a mano, lo dimentichiamo).
export async function clubOf(guild, userId) {
  const row = await get('SELECT * FROM clubs WHERE owner_id = ?', userId);
  if (!row) return null;
  const channel = guild.channels.cache.get(row.channel_id);
  if (!channel) { await run('DELETE FROM clubs WHERE owner_id = ?', userId); return null; }
  return channel;
}

export async function createClub(member) {
  const guild = member.guild;
  const mine = await clubOf(guild, member.id);
  if (mine) return { channel: mine, existed: true };
  const check = await eligibility(member);
  if (!check.ok) return { error: notEligibleText(check.level) };
  const parent = clubCategory(guild);
  if (!parent) return { error: `${e.attenzione} Non trovo la categoria dei club privati.` };
  if (busy.has(member.id)) return { error: `${e.timer} Sto già creando il tuo club, un attimo.` };
  busy.add(member.id);
  try {
    const channel = await guild.channels.create({
      name: clubName(`Club di ${member.displayName}`) || '▸ Club', type: ChannelType.GuildVoice, parent: parent.id,
      permissionOverwrites: [
        { id: guild.id, type: OverwriteType.Role, deny: [P.ViewChannel, P.Connect] },
        { id: member.id, type: OverwriteType.Member, allow: Object.keys(OWNER).map((k) => P[k]) },
        { id: guild.client.user.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.Connect, P.Speak, P.ManageChannels, P.MoveMembers, P.SendMessages, P.AttachFiles, P.ManageRoles] },
        ...blockedRoles(guild).map((r) => ({ id: r.id, type: OverwriteType.Role, deny: [P.ViewChannel, P.Connect, P.SendMessages] })),
      ],
      reason: `Club privato di ${member.user.username}`,
    });
    await run('INSERT INTO clubs (owner_id, channel_id, created_at) VALUES (?, ?, ?) ON CONFLICT (owner_id) DO UPDATE SET channel_id = ?, left_at = NULL',
      member.id, channel.id, Date.now(), channel.id);
    return { channel, created: true };
  } finally { busy.delete(member.id); }
}

// Chi è stato invitato (escluso il proprietario e il bot).
export const guests = (channel, ownerId) => [...channel.permissionOverwrites.cache.values()]
  .filter((o) => o.type === OverwriteType.Member && o.id !== ownerId && o.id !== channel.client.user.id && o.allow.has(P.Connect));
export const isHidden = (channel) => Boolean(channel.permissionOverwrites.cache.get(channel.guild.id)?.deny.has(P.ViewChannel));

export async function invite(channel, ownerId, users) {
  const room = Math.max(0, limitFor(channel.guild, ownerId) - guests(channel, ownerId).length);
  const fresh = [];
  for (const u of users) {
    if (u.bot || u.id === ownerId || channel.permissionOverwrites.cache.get(u.id)?.allow.has(P.Connect)) continue;
    // chi è in prigione o in quarantena no: il permesso personale scavalcherebbe il blocco
    if (!(await isConfined(u.id))) fresh.push(u);
  }
  const added = fresh.slice(0, room);
  for (const u of added) await channel.permissionOverwrites.edit(u.id, GUEST, { reason: 'Invitato nel club' }).catch(() => {});
  return { added, full: fresh.length > added.length };
}

export async function removeGuests(channel, ownerId, ids) {
  const out = [];
  for (const id of ids) {
    if (id === ownerId || id === channel.client.user.id) continue;
    await channel.permissionOverwrites.delete(id, 'Tolto dal club').catch(() => {});
    const m = channel.members.get(id);
    if (m) await m.voice.disconnect('Tolto dal club').catch(() => {});
    out.push(id);
  }
  return out;
}

export async function setHidden(channel, hidden) {
  await channel.permissionOverwrites.edit(channel.guild.id, { ViewChannel: hidden ? false : true, Connect: false }, { reason: hidden ? 'Club nascosto' : 'Club visibile' });
}

export async function deleteClub(guild, userId, why = 'Club eliminato dal proprietario') {
  const channel = await clubOf(guild, userId);
  // si dimentica solo se il canale non c'è più davvero, sennò resterebbe lì per sempre
  if (channel) await channel.delete(why).catch((err) => { if (err.code !== 10003) throw err; });
  await run('DELETE FROM clubs WHERE owner_id = ?', userId);
  return Boolean(channel);
}

// ─── Il proprietario esce dal server ──────────────────────────────────────

const DAY = 86_400_000;

// Esce: partono i giorni di attesa, e chi è nel club lo sa.
export async function ownerLeft(guild, userId) {
  const now = Date.now();
  if (!(await run('UPDATE clubs SET left_at = ? WHERE owner_id = ? AND left_at IS NULL RETURNING owner_id', now, userId))) return false;
  const channel = await clubOf(guild, userId);
  await channel?.send({
    content: `${e.timer} Il proprietario di questo club è uscito dal server. Se non rientra, il club si elimina <t:${Math.floor((now + cfg().leaveDays * DAY) / 1000)}:R>.`,
    allowedMentions: { parse: [] },
  }).catch(() => {});
  return Boolean(channel);
}
// Rientra in tempo: il club resta suo.
export async function ownerBack(guild, userId) {
  if (!(await run('UPDATE clubs SET left_at = NULL WHERE owner_id = ? AND left_at IS NOT NULL RETURNING owner_id', userId))) return false;
  const channel = await clubOf(guild, userId);
  await channel?.send({ content: `${e.verificato} <@${userId}> è rientrato/a: il club resta.`, allowedMentions: { parse: [] } }).catch(() => {});
  return Boolean(channel);
}

// Ogni ora: elimina i club scaduti e trova chi è uscito o rientrato mentre il bot era spento.
// Se Discord non risponde non si tocca niente: si riprova l'ora dopo.
export async function sweepClubs(guild) {
  let deleted = 0;
  for (const row of await all('SELECT * FROM clubs')) {
    try {
      if (await memberOrGone(guild, row.owner_id)) { if (row.left_at) await ownerBack(guild, row.owner_id); continue; }
      if (!row.left_at) { await ownerLeft(guild, row.owner_id); continue; }
      if (Date.now() - Number(row.left_at) < cfg().leaveDays * DAY) continue;
      const channel = await clubOf(guild, row.owner_id);
      if (channel?.members.some((m) => !m.user.bot)) continue; // c'è gente dentro: si aspetta che escano
      const name = channel?.name;
      if (!(await deleteClub(guild, row.owner_id, 'Il proprietario è uscito dal server'))) continue;
      deleted++;
      const user = await guild.client.users.fetch(row.owner_id).catch(() => null);
      await sendLog(guild, { type: 'club', user: user ?? undefined, mod: guild.client.user, reason: `Il proprietario è fuori dal server da ${cfg().leaveDays} giorni`, extra: [`${e.archivio} Club: **${name}**`] });
    } catch (err) { console.error('Club (uscita):', err.message); }
  }
  return deleted;
}
export function startClubTimer(guild) {
  const tick = () => sweepClubs(guild).catch((err) => console.error('Club (uscita):', err.message));
  tick();
  return setInterval(tick, 3_600_000);
}

// ─── La scheda "Gestisci il tuo club" (la vedi solo tu) ───────────────────

const nameOf = (guild, id) => guild.members.cache.get(id)?.displayName ?? null;
const list = (names, more) => names.join(', ') + (more > 0 ? ` e altri ${more}` : '');

export async function clubCard(channel, ownerId, note = null) {
  const g = guests(channel, ownerId);
  const names = g.map((o) => nameOf(channel.guild, o.id)).filter(Boolean);
  const inside = channel.members.size;
  const hidden = isHidden(channel);
  // club potenziato: la scheda prende il tema del proprietario (/tema)
  const theme = isTitanium(channel.guild, ownerId) ? await themeOf(ownerId) : null;
  return verticalInfo({
    colors: theme?.colors ?? COLORS, heading: 'IL TUO CLUB',
    facts: [
      { icon: 'mic', colors: theme?.colors ?? COLORS, title: 'Nome', text: channel.name.replace(/^▸\s*/, '') },
      { icon: 'users', colors: ['#6f7bff', '#4752e0'], title: `Invitati · ${g.length}/${limitFor(channel.guild, ownerId)}`, text: g.length ? list(names.slice(0, 4), g.length - Math.min(4, names.length)) : 'Ancora nessuno: premi Invita.' },
      { icon: 'radar', colors: ['#a8e6ff', '#3d8bff'], title: hidden ? 'Nascosto' : 'Visibile', text: hidden ? 'Lo vede solo chi hai invitato.' : 'Tutti lo vedono nella lista, ma entra solo chi inviti.' },
      { icon: 'clock', colors: ['#ffe08a', '#e09a1f'], title: 'Limite', text: channel.userLimit ? `${channel.userLimit} persone alla volta.` : 'Nessun limite.' },
      { icon: 'chat', colors: ['#5ef0b0', '#1fae74'], title: 'Adesso dentro', text: inside ? `${inside} ${inside === 1 ? 'persona' : 'persone'}.` : 'Nessuno.' },
    ],
    footer: note,
  });
}

const btn = (id, label, emoji, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(`club:${id}`).setLabel(label).setEmoji(emoji).setStyle(style);

export async function managePayload(channel, ownerId, note = null) {
  const img = await clubCard(channel, ownerId, note);
  const hidden = isHidden(channel);
  return {
    flags: MessageFlags.IsComponentsV2,
    components: [
      gallery('il-tuo-club.png'),
      new ActionRowBuilder().addComponents(
        btn('name', 'Nome', '✏️'), btn('invite', 'Invita', '➕', ButtonStyle.Success), btn('remove', 'Rimuovi', '➖'), btn('limit', 'Limite', '👥'),
      ),
      new ActionRowBuilder().addComponents(
        btn('hide', hidden ? 'Mostra nella lista' : 'Nascondi', hidden ? '👁️' : '🙈'),
        new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(channel.guild, channel)).setLabel('Vai al club'),
        btn('delete', 'Elimina', '🗑️', ButtonStyle.Danger),
      ),
    ],
    files: [new AttachmentBuilder(img, { name: 'il-tuo-club.png' })],
    attachments: [],
    allowedMentions: { parse: [] },
  };
}

// Le schermate di scelta tengono l'immagine e cambiano solo i pulsanti sotto.
const back = () => new ActionRowBuilder().addComponents(btn('back', 'Torna indietro', '↩️'));
export const invitePicker = () => ({
  components: [gallery('il-tuo-club.png'),
    new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId('club:invitepick').setPlaceholder('Chi vuoi invitare nel club?').setMinValues(1).setMaxValues(10)),
    back()],
});
export const removePicker = (channel, ownerId) => ({
  components: [gallery('il-tuo-club.png'),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('club:removepick').setPlaceholder('Chi vuoi togliere dal club?')
      .setMinValues(1).setMaxValues(Math.min(25, guests(channel, ownerId).length))
      .addOptions(guests(channel, ownerId).slice(0, 25).map((o) => {
        const m = channel.guild.members.cache.get(o.id);
        return { label: (m?.displayName ?? o.id).slice(0, 100), description: m ? `@${m.user.username}`.slice(0, 100) : undefined, value: o.id };
      }))),
    back()],
});
export const deleteConfirm = () => ({
  components: [gallery('il-tuo-club.png'),
    new ActionRowBuilder().addComponents(btn('deleteyes', 'Sì, elimina il club', '🗑️', ButtonStyle.Danger), btn('back', 'Annulla', '↩️'))],
});
export const doneText = (text) => ({ flags: MessageFlags.IsComponentsV2, components: [new TextDisplayBuilder().setContent(text)], files: [], attachments: [] });
