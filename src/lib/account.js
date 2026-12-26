// "Il mio account": un canale con una grafica e il pulsante "Vedi il mio
// account". La scheda (solo per te) ha tutte le statistiche: livello, stelle,
// messaggi, vocale, inviti, settimana, giornaliero, e la streak in alto a destra.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, OverwriteType, PermissionFlagsBits as P,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { get, loadFile, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { accountCard, verticalCover, verticalInfo, FIRE, COVER_LOOK, drawAll } from './cards.js';
import { findText } from './channels.js';
import { getLevelRow, levelFromXp, rankOf } from './levels.js';
import { fmt, starsRank, wallet, romeDay } from './economy.js';
import { myWeek, PLACES, placeRole } from './weekly.js';
import { effective, getStreak, giorni, milestones, nextMilestone, rewardLabel, streakRole, weekView } from './streak.js';
import { colorsChannel } from './colors.js';
import { e } from './theme.js';
import { looksOf, themeByKey } from './perks.js';
import { hasTier, tierGate } from './shop.js';
import { backgroundOf } from './perkrequests.js';
import { isTester } from './testmode.js';
import { backToTop, findPanel } from './backtotop.js';
import { seasonTag } from './season.js';

const LAYOUT = 'v3'; // verticale, come la guida

const voice = (min) => { const m = Number(min ?? 0); const h = Math.floor(m / 60); return h ? `${fmt(h)}h ${m % 60}m` : `${m}m`; };
function since(ms) {
  if (!ms) return null;
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days >= 365) { const y = Math.floor(days / 365); return `${y} ${y === 1 ? 'anno' : 'anni'}`; }
  if (days >= 30) { const m = Math.floor(days / 30); return `${m} ${m === 1 ? 'mese' : 'mesi'}`; }
  return days <= 1 ? 'oggi' : `${days} giorni`;
}
const clean = (name) => name.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N})]+$/u, '').trim() || name;
const hex = (role) => (role?.color ? `#${role.color.toString(16).padStart(6, '0')}` : null);

// Tre distintivi al massimo: ruoli della settimana, streak, booster, staff, poi il ruolo più alto.
function badges(member, looks = {}) {
  const out = []; const g = member.guild;
  // il distintivo personale (Endless Titanium) viene per primo
  if (looks.badge && hasTier(member, 'titanium')) out.push({ text: looks.badge, color: looks.badge_color ?? '#f4c430' });
  const add = (role, text, color) => { if (out.length < 3 && !out.some((b) => b.text === text)) out.push({ text, color: color ?? hex(role) ?? '#8a90b8' }); };
  for (const place of PLACES) { const r = placeRole(g, place); if (r && member.roles.cache.has(r.id)) add(r, clean(r.name), `#${place.color.toString(16)}`); }
  for (const key of ['legend', 'fire']) { const r = streakRole(g, key); if (r && member.roles.cache.has(r.id)) { add(r, clean(r.name), FIRE[key === 'fire' ? 0 : 1]); break; } }
  if (member.premiumSince) add(null, 'Booster', '#f47fff');
  const staff = member.roles.cache.find((r) => /staffer/i.test(r.name));
  if (staff) add(staff, 'Staff', '#6f7bff');
  const top = member.roles.highest;
  if (top && top.id !== g.id && top.id !== staff?.id && !/level|livello|•/i.test(top.name)) add(top, clean(top.name));
  return out;
}

export async function accountData(member) {
  const id = member.id;
  const [lv, rank, w, sRank, week, row, inv, looks] = await Promise.all([
    getLevelRow(id), rankOf(id), wallet(id), starsRank(id), myWeek(member.guild, id), getStreak(id),
    get('SELECT COUNT(*) AS n FROM invites WHERE inviter_id = ? AND left_at IS NULL AND user_id <> ?', id, id),
    looksOf(id),
  ]);
  // il tema (Endless Premium) cambia i colori della scheda
  const theme = hasTier(member, 'premium') ? themeByKey(looks.theme) : null;
  const { level, into, need } = levelFromXp(Number(lv.xp));
  const today = romeDay();
  const eff = effective(row, today);
  const daily = w.daily_day && (w.daily_day === today || w.daily_day === romeDay(Date.now() - 86_400_000)) ? Number(w.streak) : 0;
  const next = nextMilestone(eff.current);
  const color = theme?.colors[0] ?? (member.displayHexColor && member.displayHexColor !== '#000000' ? member.displayHexColor : '#5865f2');
  return {
    name: member.displayName, username: member.user.username, avatar: member.displayAvatarURL({ extension: 'png', size: 256 }),
    accent: color, theme: theme?.colors ?? null, since: since(member.joinedTimestamp), badges: badges(member, looks),
    level, into, need, xp: Number(lv.xp), rank,
    stars: Number(w.stars), starsRank: sRank, messages: Number(row.messages ?? 0), voice: voice(lv.voice_min),
    invites: Number(inv?.n ?? 0), weekXp: week.xp, weekPos: week.position, daily,
    current: eff.current, best: eff.best, freezes: eff.freezes, atRisk: eff.atRisk, doneToday: eff.doneToday, dmOff: Boolean(row.dm_off),
    week: weekView(row, today), next: next && { days: next.days, label: rewardLabel(next) },
  };
}

// L'immagine della scheda, con lo sfondo scelto da lui (Endless Titanium).
export async function accountImage(member, d = null) {
  const backdrop = tierGate(member, 'titanium', isTester(member)) ? null : await backgroundOf(member.id);
  return accountCard({ ...(d ?? await accountData(member)), backdrop });
}

// La scheda: solo l'immagine grande e i pulsanti, niente riquadro (effimera dal pulsante, pubblica con /account).
export async function accountPayload(member, { own = true, site = null } = {}) {
  const d = await accountData(member);
  const img = await accountImage(member, d);
  const components = [new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://account.png'))];
  if (own) {
    components.push(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('account:me').setLabel('Aggiorna').setStyle(ButtonStyle.Secondary).setEmoji('🔄'),
      new ButtonBuilder().setCustomId('account:dm').setLabel(d.dmOff ? 'Riattiva i messaggi della streak' : 'Disattiva i messaggi della streak').setStyle(ButtonStyle.Secondary).setEmoji(e.campanella),
      ...(site ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Apri sul sito').setEmoji('🌐').setURL(site)] : []),
    ));
  }
  return { flags: MessageFlags.IsComponentsV2, components, files: [new AttachmentBuilder(img, { name: 'account.png' })] };
}

// ─── Il canale ────────────────────────────────────────────────────────────

// Lo cerca, se no lo crea in "Modifica profilo" (sotto i colori): tutti lo
// vedono, nessuno ci scrive.
export async function accountChannel(guild) {
  const id = getSettings('account').channel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return { channel: saved };
  const found = findText(guild, (n) => /il-mio-account$/i.test(n));
  if (found) { updateSettings('account', (v) => { v.channel = found.id; }); return { channel: found }; }
  const colors = colorsChannel(guild) ?? findText(guild, 'colori');
  const parent = colors?.parent ?? guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && /modifica\s*profilo/i.test(c.name)) ?? null;
  const overwrites = parent ? parent.permissionOverwrites.cache.map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield })) : [];
  const everyone = overwrites.find((o) => o.id === guild.id);
  const deny = P.SendMessages | P.AddReactions | P.CreatePublicThreads | P.CreatePrivateThreads | P.SendMessagesInThreads;
  if (everyone) everyone.deny = BigInt(everyone.deny) | deny;
  else overwrites.push({ id: guild.id, type: OverwriteType.Role, deny });
  overwrites.push({ id: guild.client.user.id, type: OverwriteType.Member, allow: P.ViewChannel | P.SendMessages | P.EmbedLinks | P.AttachFiles | P.ReadMessageHistory });
  const channel = await guild.channels.create({
    name: '👤・il-mio-account', type: ChannelType.GuildText, parent: parent?.id ?? null, permissionOverwrites: overwrites,
    topic: 'Premi "Vedi il mio account": livello, stelle, streak e tutte le tue statistiche (le vedi solo tu).', reason: 'Canale "il mio account"',
  });
  if (colors && colors.parentId === channel.parentId) await channel.setPosition(colors.position + 1).catch(() => {});
  updateSettings('account', (v) => { v.channel = channel.id; });
  return { channel, created: true };
}

// Il pannello del canale, come la guida: due immagini verticali grandi e i pulsanti, niente riquadro.
export async function panelPayload(guild, { draw = true } = {}) {
  const c = getSettings('streak');
  const list = milestones();
  const max = list.length ? Math.max(...list.map((m) => m.stars)) : 0;
  const cover = {
    logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Il mio account', icon: 'card', mascot: 'account', look: COVER_LOOK, colors: FIRE,
    lines: ['Livello, stelle, streak e statistiche', 'in una scheda che vedi solo tu'],
  };
  const info = {
    colors: FIRE, heading: 'COSA PUOI FARE',
    rows: [
      { icon: 'card', colors: ['#6f7bff', '#4752e0'], title: 'Vedi il mio account', text: 'Livello, stelle, messaggi, vocale e inviti. La vedi solo tu.' },
      { icon: 'mail', colors: ['#8a90b8', '#3a3f5c'], title: 'Messaggi della streak', text: `Accendi o spegni il promemoria in privato delle ${c.remindHour}:00.` },
    ],
    factsHeading: 'COME FUNZIONA LA STREAK',
    facts: [
      { icon: 'flame', colors: FIRE, text: 'Un messaggio al giorno e la fiamma cresce.' },
      { icon: 'star', colors: ['#ffe08a', '#e09a1f'], text: `Da ${fmt(c.dailyBase)} a ${fmt(c.dailyMax)} stelle al giorno, di più se è lunga.` },
      { icon: 'gift', colors: ['#ff8fb1', '#e0457b'], text: `Traguardi a ${list.map((m) => m.days).join(', ').replace(/, (\d+)$/, ' e $1')} giorni: fino a ${fmt(max)} stelle.` },
      { icon: 'snow', colors: ['#a8e6ff', '#3d8bff'], text: `Dai 7 giorni le protezioni salvano un giorno saltato, dai ${c.fireDays} hai il ruolo Streak di Fuoco.` },
    ],
  };
  const version = createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify({ cover: { ...cover, logo: null }, info })).digest('hex');
  const [a, b] = await drawAll(draw, () => [verticalCover(cover), verticalInfo(info)]);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  return {
    flags: MessageFlags.IsComponentsV2,
    components: [
      gallery('account.png'), gallery('account-info.png'),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('account:me').setLabel('Vedi il mio account').setStyle(ButtonStyle.Primary).setEmoji(e.fiamma),
        new ButtonBuilder().setCustomId('account:dm').setLabel('Messaggi della streak').setStyle(ButtonStyle.Secondary).setEmoji(e.campanella),
      ),
    ],
    files: [new AttachmentBuilder(a, { name: 'account.png' }), new AttachmentBuilder(b, { name: 'account-info.png' })],
    version,
  };
}

export async function publishAccountPanel(guild, { force = false } = {}) {
  const { channel, created } = await accountChannel(guild);
  if (!channel) return { skipped: 'canale non trovato' };
  const { version } = await panelPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/account-panel'))?.toString() ?? 'null');
  const id = getSettings('account').panelMessageId;
  const { message: old } = await findPanel(channel, id, 'account.png');
  if (!force && old && meta?.version === version) { await backToTop('account', channel, [old.id]); return { skipped: 'già aggiornato', channel: channel.name }; }
  const { version: _, ...payload } = await panelPayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  updateSettings('account', (v) => { v.panelMessageId = msg.id; });
  await saveFile('meta/account-panel', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  await backToTop('account', channel, [msg.id]);
  return { published: true, channel: channel.name, created: Boolean(created) };
}
