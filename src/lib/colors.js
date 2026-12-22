// Canale colori: le grafiche di sempre (una per famiglia, con il "divisore"
// vuoto in mezzo) e sotto ognuna un menu con le 6 tonalità. Ogni tonalità ha
// la sua emoji: un pallino del colore vero del ruolo.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, StringSelectMenuBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { colorDot } from './cards.js';
import { ensureEmojis } from './emojis.js';
import { loadFile, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { findText } from './channels.js';
import { backToTop } from './backtotop.js';
import { decorateImage, seasonTag } from './season.js';
import { changeRoles } from './roles.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/colori');
const LAYOUT = 'v1';

// Le famiglie, nell'ordine del canale. I ruoli si riconoscono dall'emoji
// davanti al nome ("🍣 • • • •"); dentro la famiglia il più basso è il #1.
export const FAMILIES = [
  { key: 'rosso', name: 'Rosso', emoji: '🍣' },
  { key: 'giallo', name: 'Giallo', emoji: '🥞' },
  { key: 'verde', name: 'Verde', emoji: '🍉' },
  { key: 'blu', name: 'Blu', emoji: '🧊' },
  { key: 'viola', name: 'Viola', emoji: '🍧' },
  { key: 'nero', name: 'Nero', emoji: '🧋' },
];

export function familyRoles(guild, family) {
  return guild.roles.cache.filter((r) => r.name.trim().startsWith(family.emoji)).sort((a, b) => a.position - b.position).map((r) => r);
}
export const allColorRoles = (guild) => FAMILIES.flatMap((f) => familyRoles(guild, f));

// Il canale colori di sempre ("🪅・colori"): da dicembre 2026 il pannello sta
// lì e non più nella copia.
export const OLD_COLORS_ID = '990999144661414009';
const colorChannels = (guild) => guild.channels.cache.filter((c) => c.type === ChannelType.GuildText && /colori/i.test(c.name))
  .sort((a, b) => a.createdTimestamp - b.createdTimestamp);

export function colorsChannel(guild) {
  const id = getSettings('colors').channel;
  if (id && guild.channels.cache.has(id)) return guild.channels.cache.get(id);
  return guild.channels.cache.get(OLD_COLORS_ID) ?? colorChannels(guild).first() ?? null;
}

// Una volta sola: via i messaggi vecchi dal canale di sempre (le grafiche dei
// webhook e delle app di prima), così resta solo il pannello del bot.
async function clearOldMessages(channel) {
  let removed = 0;
  let before;
  for (let page = 0; page < 10; page++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) }).catch(() => null);
    if (!batch?.size) break;
    before = batch.last().id;
    for (const m of batch.values()) {
      if (await m.delete().then(() => true, () => false)) removed++;
    }
    if (batch.size < 100) break;
  }
  return removed;
}

const hex = (role) => `#${role.color.toString(16).padStart(6, '0')}`;
const raw = (name) => readFileSync(path.join(DIR, name));
// le immagini delle famiglie con il tema delle feste (il divisore resta com'è)
const themed = new Map();
async function prepareThemed() {
  themed.clear();
  for (const f of FAMILIES) themed.set(`${f.key}.png`, await decorateImage(raw(`${f.key}.png`)).catch(() => raw(`${f.key}.png`)));
}
const file = (name) => themed.get(name) ?? raw(name);

async function colorEmojis(client, guild) {
  const list = [];
  for (const f of FAMILIES) {
    familyRoles(guild, f).forEach((role, i) => list.push({ name: `EC_${f.name}${i + 1}`, buffer: colorDot(hex(role)) }));
  }
  return (await ensureEmojis(client, list)).emojis;
}

// Il "torna alla Guida Turistica": lo stesso link del regolamento, se no il canale della guida.
export async function guideLink(guild) {
  const back = JSON.parse((await loadFile('meta/regolamento'))?.toString() ?? 'null')?.back;
  if (back?.url) return { url: back.url, emoji: back.emoji ?? null };
  const guida = findText(guild, (n) => /・guida$/i.test(n)) ?? findText(guild, 'guida');
  return guida ? { url: `https://discord.com/channels/${guild.id}/${guida.id}`, emoji: null } : null;
}

function buildMessages(guild, emojis, back) {
  return FAMILIES.map((f, n) => {
    const roles = familyRoles(guild, f);
    const name = `${f.key}.png`;
    const components = [new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`))];
    const files = [new AttachmentBuilder(file(name), { name })];
    if (roles.length) {
      const select = new StringSelectMenuBuilder().setCustomId(`colori:pick:${f.key}`).setPlaceholder(`Scegli la tua tonalità di ${f.name.toLowerCase()}`)
        .addOptions(roles.slice(0, 25).map((role, i) => {
          const em = emojis[`EC_${f.name}${i + 1}`]?.emoji;
          return { label: `${f.name} #${i + 1}`, value: role.id, description: hex(role).toUpperCase(), ...(em ? { emoji: { id: em.id, name: em.name } } : {}) };
        }));
      components.push(new ActionRowBuilder().addComponents(select));
    }
    if (n === FAMILIES.length - 1) {
      components.push(new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('colori:clear').setLabel('Togli il colore').setStyle(ButtonStyle.Secondary).setEmoji('✖️'),
        ...(back ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(back.url).setLabel('Torna alla Guida Turistica').setEmoji(back.emoji ?? '🔙')] : []),
      ));
    } else {
      // il divisore vuoto stacca una famiglia dall'altra, come nel canale di prima
      components.push(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://divisore.png')));
      files.push(new AttachmentBuilder(file('divisore.png'), { name: 'divisore.png' }));
    }
    return { components, files, flags: MessageFlags.IsComponentsV2 };
  });
}

function versionOf(guild, emojis, back) {
  const roles = allColorRoles(guild).map((r) => `${r.id}:${r.color}`).join();
  const imgs = FAMILIES.map((f) => createHash('sha1').update(file(`${f.key}.png`)).digest('hex')).join();
  const ems = Object.values(emojis).map((x) => x.emoji.id).join();
  return createHash('sha1').update(seasonTag()).update(LAYOUT + roles + imgs + ems + (back?.url ?? '')).digest('hex');
}

export async function publishColors(guild) {
  const done = (await loadFile('meta/colori-trasloco'))?.toString();
  const channel = done ? colorsChannel(guild) : guild.channels.cache.get(OLD_COLORS_ID) ?? colorsChannel(guild);
  if (!channel) return { skipped: 'non trovo il canale colori' };
  if (!allColorRoles(guild).length) return { skipped: 'non trovo i ruoli dei colori' };
  // trasloco dalla copia al canale di sempre: prima si pulisce, poi si pubblica,
  // poi si tolgono i messaggi del bot dalla copia
  const moved = Boolean(done); // il trasloco si fa una volta sola
  let cleared = 0;
  let from = null;
  if (!moved) {
    const before = JSON.parse((await loadFile('meta/colori'))?.toString() ?? 'null');
    if (before?.channel && before.channel !== channel.id) from = { channel: guild.channels.cache.get(before.channel) ?? null, ids: [...getSettings('colors').messages] };
    cleared = await clearOldMessages(channel);
    updateSettings('colors', (v) => { v.channel = channel.id; });
  }
  const res = await publishTo(guild, channel);
  if (!moved) {
    if (from?.channel) for (const id of from.ids) await from.channel.messages.delete(id).catch(() => {});
    await saveFile('meta/colori-trasloco', Buffer.from(channel.id));
    return { ...res, moved: true, cleared, from: from?.channel?.name ?? null };
  }
  return res;
}

async function publishTo(guild, channel) {
  const emojis = await colorEmojis(guild.client, guild);
  const back = await guideLink(guild);
  await prepareThemed();
  const version = versionOf(guild, emojis, back);
  const meta = JSON.parse((await loadFile('meta/colori'))?.toString() ?? 'null');
  if (meta?.version === version && meta.channel === channel.id) {
    await backToTop('colori', channel, getSettings('colors').messages);
    return { skipped: 'già aggiornato', channel: channel.name };
  }

  const payloads = buildMessages(guild, emojis, back);
  const ids = getSettings('colors').messages;
  const existing = meta?.channel === channel.id
    ? (await Promise.all(ids.map((id) => channel.messages.fetch(id).catch(() => null)))).filter(Boolean)
    : [];
  let out;
  if (existing.length === payloads.length) {
    for (const [i, m] of existing.entries()) await m.edit({ ...payloads[i], attachments: [] });
    out = existing.map((m) => m.id);
  } else {
    for (const m of existing) await m.delete().catch(() => {});
    out = [];
    for (const p of payloads) out.push((await channel.send(p)).id);
  }
  updateSettings('colors', (v) => { v.messages = out; });
  await saveFile('meta/colori', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  await backToTop('colori', channel, out);
  return { published: out.length, channel: channel.name };
}

// Mette un colore (togliendo gli altri) o li toglie tutti.
export async function setColor(member, roleId = null) {
  const colorIds = new Set(allColorRoles(member.guild).map((r) => r.id));
  if (roleId && !colorIds.has(roleId)) throw new Error('colore sconosciuto');
  const remove = member.roles.cache.filter((r) => colorIds.has(r.id) && r.id !== roleId);
  await changeRoles(member, { remove: [...remove.keys()], add: roleId && !member.roles.cache.has(roleId) ? [roleId] : [] }, 'Colore scelto');
}

export function describeColor(guild, roleId) {
  for (const f of FAMILIES) {
    const i = familyRoles(guild, f).findIndex((r) => r.id === roleId);
    if (i >= 0) return { family: f, n: i + 1, role: guild.roles.cache.get(roleId) };
  }
  return null;
}
