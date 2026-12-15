// "Il mio account": un canale con una grafica e il pulsante "Vedi il mio
// account". La scheda (solo per te) ha tutte le statistiche: livello, stelle,
// messaggi, vocale, inviti, settimana, giornaliero, e la streak in alto a destra.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, OverwriteType, PermissionFlagsBits as P, SeparatorBuilder, SeparatorSpacingSize, TextDisplayBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { get, loadFile, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { accountCard, panelCover, FIRE } from './cards.js';
import { bannerFile } from './banners.js';
import { findText } from './channels.js';
import { getLevelRow, levelFromXp, rankOf } from './levels.js';
import { fmt, starsRank, wallet, romeDay } from './economy.js';
import { myWeek, PLACES, placeRole } from './weekly.js';
import { effective, getStreak, giorni, milestones, nextMilestone, rewardLabel, streakRole, weekView } from './streak.js';
import { colorsChannel } from './colors.js';
import { e } from './theme.js';

const LAYOUT = 'v1';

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
function badges(member) {
  const out = []; const g = member.guild;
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
  const [lv, rank, w, sRank, week, row, inv] = await Promise.all([
    getLevelRow(id), rankOf(id), wallet(id), starsRank(id), myWeek(member.guild, id), getStreak(id),
    get('SELECT COUNT(*) AS n FROM invites WHERE inviter_id = ? AND left_at IS NULL AND user_id <> ?', id, id),
  ]);
  const { level, into, need } = levelFromXp(Number(lv.xp));
  const today = romeDay();
  const eff = effective(row, today);
  const daily = w.daily_day && (w.daily_day === today || w.daily_day === romeDay(Date.now() - 86_400_000)) ? Number(w.streak) : 0;
  const next = nextMilestone(eff.current);
  const color = member.displayHexColor && member.displayHexColor !== '#000000' ? member.displayHexColor : '#5865f2';
  return {
    name: member.displayName, username: member.user.username, avatar: member.displayAvatarURL({ extension: 'png', size: 256 }),
    accent: color, since: since(member.joinedTimestamp), badges: badges(member),
    level, into, need, xp: Number(lv.xp), rank,
    stars: Number(w.stars), starsRank: sRank, messages: Number(row.messages ?? 0), voice: voice(lv.voice_min),
    invites: Number(inv?.n ?? 0), weekXp: week.xp, weekPos: week.position, daily,
    current: eff.current, best: eff.best, freezes: eff.freezes, atRisk: eff.atRisk, doneToday: eff.doneToday, dmOff: Boolean(row.dm_off),
    week: weekView(row, today), next: next && { days: next.days, label: rewardLabel(next) },
  };
}

// La scheda: { payload } da mandare (effimera dal pulsante, pubblica con /account).
export async function accountPayload(member, { own = true, site = null } = {}) {
  const d = await accountData(member);
  const img = await accountCard(d);
  const status = !d.current ? `${e.fiamma} Nessuna streak attiva: scrivi un messaggio in chat per accenderla.`
    : d.doneToday ? `${e.fiamma} Streak di **${giorni(d.current)}**: oggi è già segnata.`
      : `${e.fiamma} Streak di **${giorni(d.current)}**: oggi non hai ancora scritto, si spegne a mezzanotte.`;
  const container = new ContainerBuilder().setAccentColor(parseInt(d.accent.slice(1), 16) || 0x5865f2)
    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://account.png')));
  if (own) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`${status}\n-# I messaggi privati della streak sono ${d.dmOff ? '**disattivati**' : '**attivi**'}.`))
      .addActionRowComponents(new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('account:me').setLabel('Aggiorna').setStyle(ButtonStyle.Secondary).setEmoji('🔄'),
        new ButtonBuilder().setCustomId('account:dm').setLabel(d.dmOff ? 'Riattiva i messaggi della streak' : 'Disattiva i messaggi della streak').setStyle(ButtonStyle.Secondary),
        ...(site ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Apri sul sito').setEmoji('🌐').setURL(site)] : []),
      ));
  }
  return { flags: MessageFlags.IsComponentsV2, components: [container], files: [new AttachmentBuilder(img, { name: 'account.png' })] };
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

async function panelPayload(guild) {
  const c = getSettings('streak');
  const cover = await panelCover({
    logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: 'Endless  —  Il mio account', title: 'Il mio account.', dot: FIRE[1],
    lines: ['Livello, stelle, streak e statistiche', 'in una scheda che vedi solo tu.'],
    tiles: [
      { name: 'Livello', sub: 'XP, rank e prossimo livello', colors: ['#ffb547', '#e2821b'], icon: 'bars' },
      { name: 'Stelle', sub: 'saldo e posizione', colors: ['#ffdc73', '#e09a1f'], icon: 'star' },
      { name: 'Streak', sub: 'giorni di fila in chat', colors: FIRE, icon: 'flame' },
      { name: 'Statistiche', sub: 'messaggi, vocale, inviti', colors: ['#6f7bff', '#4752e0'], icon: 'chat' },
    ],
  });
  const list = milestones();
  const trag = list.map((m) => `**${m.days}**g +${fmt(m.stars)}${m.role ? ' + ruolo' : ''}`).join(' · ');
  const container = new ContainerBuilder().setAccentColor(0xff3d6e)
    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://account.png')))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent([
      '## Il mio account',
      'Premi il pulsante qui sotto: arriva la tua scheda con livello, stelle, messaggi, vocale, inviti e la tua streak. La vedi solo tu.',
      '',
      `### ${e.fiamma} Streak`,
      'Scrivi almeno un messaggio al giorno in chat e la fiamma cresce. Ogni giorno ti arriva in privato la scheda della streak con le stelle guadagnate.',
      `${e.moneta} Ogni giorno da **${fmt(c.dailyBase)}** a **${fmt(c.dailyMax)}** stelle, di più se la streak è lunga`,
      `${e.regalo} Traguardi: ${trag}`,
      `${e.scudo} **Protezioni** ai traguardi dei 7 giorni in su: se salti un giorno ne usi una e la streak resta (massimo ${c.freezeMax})`,
      `${e.trofeo} Ruoli **🔥・Streak di Fuoco** da ${c.fireDays} giorni e **☄️・Streak Leggendaria** da ${c.legendDays}, finché la streak è viva`,
    ].join('\n')))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Il giorno finisce a mezzanotte (ora italiana). Dalle ${c.remindHour}:00 arriva un promemoria se non hai ancora scritto. I messaggi privati si possono disattivare.`))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('account:me').setLabel('Vedi il mio account').setStyle(ButtonStyle.Primary).setEmoji(e.fiamma),
      new ButtonBuilder().setCustomId('account:dm').setLabel('Messaggi della streak').setStyle(ButtonStyle.Secondary).setEmoji('🔔'),
    ))
    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://banner-account.png')));
  return {
    flags: MessageFlags.IsComponentsV2, components: [container],
    files: [new AttachmentBuilder(cover, { name: 'account.png' }), bannerFile('account')],
    version: createHash('sha1').update(LAYOUT + JSON.stringify(container.toJSON())).digest('hex'),
  };
}

export async function publishAccountPanel(guild, { force = false } = {}) {
  const { channel, created } = await accountChannel(guild);
  if (!channel) return { skipped: 'canale non trovato' };
  const { version, ...payload } = await panelPayload(guild);
  const meta = JSON.parse((await loadFile('meta/account-panel'))?.toString() ?? 'null');
  const id = getSettings('account').panelMessageId;
  const old = id ? await channel.messages.fetch(id).catch(() => null) : null;
  if (!force && old && meta?.version === version) return { skipped: 'già aggiornato', channel: channel.name };
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  updateSettings('account', (v) => { v.panelMessageId = msg.id; });
  await saveFile('meta/account-panel', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  return { published: true, channel: channel.name, created: Boolean(created) };
}
