// Il regolamento nel suo thread (dentro la Guida Turistica): il bot lo
// pubblica da solo e lo aggiorna quando cambiano le regole in rules.js.
// La prima volta salva una copia dei messaggi che c'erano e copia il
// pulsante per tornare alla Guida Turistica.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, EmbedBuilder,
  MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, SeparatorBuilder, StringSelectMenuBuilder,
  TextDisplayBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { CATEGORIES, RECIDIVA_GIORNI, stepText } from './rules.js';
import { rulesBanner, rulesHeader } from './cards.js';
import { getSettings, updateSettings } from './settings.js';
import { listFiles, loadFile, saveFile } from './db.js';
import { logChannel } from './security.js';
import { tag } from './banners.js';
import { backToTop } from './backtotop.js';
import { seasonTag } from './season.js';

const LAYOUT = 'v4'; // cambiarlo ripubblica tutto
const COLORS = [0x5865f2, 0x1fbf8f, 0xf29b30, 0xf0507a, 0x8b5cf6, 0x3a3f5c];
const ORDINALS = ['1ª', '2ª', '3ª', '4ª', '5ª'];

// image: nome dell'allegato da mettere in cima al riquadro (il banner della
// sezione, che ha già il titolo disegnato). Senza immagine il titolo è scritto.
export function categoryContainer(cat, i, image = null) {
  const box = new ContainerBuilder().setAccentColor(COLORS[i % COLORS.length]);
  if (image) box.addMediaGalleryComponents(gallery(image));
  else box.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${cat.emoji} ${i + 1} · ${cat.name}`));
  for (const [n, r] of cat.rules.entries()) {
    const steps = r.steps.map((s, n) => `${ORDINALS[n] ?? `${n + 1}ª`} ${stepText(s)}`).join('  →  ');
    if (!image || n > 0) box.addSeparatorComponents(new SeparatorBuilder().setDivider(true));
    box.addTextDisplayComponents(new TextDisplayBuilder().setContent(`**${r.code} · ${r.title}**\n${r.text}\n-# ${steps}`));
  }
  return box;
}

const intro = () => new TextDisplayBuilder().setContent([
  '## 📜 Come funziona',
  'Ogni regola qui sotto ha la sua **sanzione**. Se infrangi di nuovo la stessa regola la sanzione **sale** (1ª volta, 2ª volta…).',
  `Le infrazioni contano per **${RECIDIVA_GIORNI} giorni**, poi si azzerano. Lo staff può sempre valutare i casi più gravi.`,
  '-# Entrando nel server accetti il regolamento e i Termini di servizio di Discord.',
].join('\n'));

// Regolamento "tascabile" (solo per chi lo apre): una categoria alla volta.
export function rulesMenu(selected = null) {
  const select = new StringSelectMenuBuilder().setCustomId('rules:pick').setPlaceholder('Scegli una categoria…')
    .addOptions(CATEGORIES.map((c, i) => ({ label: `${i + 1} · ${c.name}`, value: String(i), emoji: c.emoji, description: `${c.rules.length} regole`, default: i === selected })));
  const body = selected === null ? intro() : categoryContainer(CATEGORIES[selected], selected);
  return { components: [body, new ActionRowBuilder().addComponents(select)], flags: MessageFlags.IsComponentsV2 };
}

const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));

function backRow(back) {
  const button = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(back.url).setLabel(back.label ?? 'Torna alla Guida Turistica');
  button.setEmoji(back.emoji ?? '🔙');
  return new ActionRowBuilder().addComponents(button);
}

// Ogni messaggio è un unico riquadro: l'immagine in cima e sotto il testo.
// Il pulsante per tornare alla Guida sta nel primo e nell'ultimo riquadro,
// così il thread funziona come un menu: entri, leggi, torni indietro.
async function buildMessages(guild, back) {
  const header = await rulesHeader(guild.iconURL({ extension: 'png', size: 256 }),
    CATEGORIES.map((c) => ({ name: c.name, count: c.rules.length, first: c.rules[0].code })), RECIDIVA_GIORNI);
  const top = new ContainerBuilder().setAccentColor(COLORS[0])
    .addMediaGalleryComponents(gallery('regolamento.png'))
    .addTextDisplayComponents(intro());
  const msgs = [{ box: top, files: [new AttachmentBuilder(header, { name: 'regolamento.png' })] }];
  CATEGORIES.forEach((cat, i) => {
    const name = `regole-${i + 1}.png`;
    msgs.push({ box: categoryContainer(cat, i, name), files: [new AttachmentBuilder(rulesBanner(i, cat.name), { name })] });
  });
  if (back) {
    for (const m of [msgs[0], msgs[msgs.length - 1]]) {
      m.box.addSeparatorComponents(new SeparatorBuilder().setDivider(true)).addActionRowComponents(backRow(back));
    }
  }
  return msgs.map(({ box, files }) => ({ components: [box], files, flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } }));
}


// Il link "torna alla Guida Turistica" dei messaggi di prima: può essere un
// pulsante oppure scritto nel testo, tipo [Torna alla guida](https://discord.com/channels/…).
const CHANNEL_LINK = /https?:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/channels\/\d+\/\d+(?:\/\d+)?/;
function linksIn(snap) {
  const found = [];
  const walk = (v) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (v && typeof v === 'object') {
      if (v.type === 2 && v.url) found.push({ url: v.url, label: v.label ?? null, emoji: v.emoji?.id ? { id: v.emoji.id, name: v.emoji.name, animated: v.emoji.animated } : v.emoji?.name ?? null });
      return Object.values(v).forEach(walk);
    }
    if (typeof v !== 'string') return;
    for (const m of v.matchAll(new RegExp(`\\[([^\\]]+)\\]\\(<?(${CHANNEL_LINK.source})>?\\)`, 'g'))) found.push({ url: m[2], label: m[1].replace(/[*_~`]/g, '').trim(), emoji: null });
    for (const m of v.matchAll(new RegExp(CHANNEL_LINK.source, 'g'))) found.push({ url: m[0], label: null, emoji: null });
  };
  walk({ content: snap.content, embeds: snap.embeds, components: snap.components });
  return found;
}

export function findBackLink(snaps, threadId) {
  const links = snaps.flatMap(linksIn).filter((l) => !threadId || !l.url.match(/\d+/g).includes(threadId));
  const back = links.find((l) => /guida|torna|indietro|back/i.test(l.label ?? '')) ?? links.find((l) => CHANNEL_LINK.test(l.url));
  if (!back) return null;
  // il testo del pulsante: quello di prima, senza emoji in testa (l'emoji va a parte)
  let label = back.label?.replace(/^(?:<a?:\w+:\d+>|\p{Extended_Pictographic}\uFE0F?|\s)+/u, '').trim() || null;
  if (label && label.length > 80) label = label.slice(0, 80);
  if (!label || !/[a-z]/i.test(label)) label = 'Torna alla Guida Turistica';
  return { url: back.url, label, emoji: back.emoji ?? null };
}

// Dove riportare: il link di prima (nei messaggi del thread o nelle copie di
// sicurezza), altrimenti il messaggio da cui è nato il thread nella Guida.
async function resolveBack(guild, thread, messages) {
  const fromThread = findBackLink([...messages.values()].map(snapshot), thread.id);
  if (fromThread) return { ...fromThread, from: 'thread' };
  for (const f of (await listFiles('backup/regolamento-').catch(() => [])).reverse()) {
    try {
      const old = findBackLink(JSON.parse((await loadFile(f.name)).toString()), thread.id);
      if (old) return { ...old, from: 'copia di sicurezza' };
    } catch { /* copia illeggibile: avanti */ }
  }
  const starter = await thread.fetchStarterMessage().catch(() => null);
  if (starter) return { url: starter.url, label: 'Torna alla Guida Turistica', emoji: null, from: 'messaggio della Guida' };
  if (thread.parentId) return { url: `https://discord.com/channels/${guild.id}/${thread.parentId}`, label: 'Torna alla Guida Turistica', emoji: null, from: 'canale della Guida' };
  return null;
}

const versionOf = (back) => createHash('sha1').update(seasonTag()).update(JSON.stringify(CATEGORIES) + RECIDIVA_GIORNI + LAYOUT + JSON.stringify(back ?? null)).digest('hex');

const snapshot = (m) => ({
  id: m.id, author: m.author?.username, webhook: m.webhookId ?? null, at: m.createdTimestamp,
  content: m.content, embeds: m.embeds.map((e) => e.toJSON()), components: m.components.map((c) => c.toJSON()),
  attachments: m.attachments.map((a) => ({ name: a.name, url: a.url })),
});

export async function publishRules(guild) {
  const threadId = getSettings('rules').thread;
  if (!threadId) return { skipped: 'nessun thread impostato' };
  const thread = await guild.channels.fetch(threadId).catch(() => null);
  if (!thread) throw new Error(`thread del regolamento ${threadId} non trovato (il bot lo vede?)`);

  const meta = JSON.parse((await loadFile('meta/regolamento'))?.toString() ?? 'null');
  if (meta && meta.version === versionOf(meta.back)) {
    await backToTop('regolamento', thread, getSettings('rules').messages);
    return { skipped: 'già aggiornato' };
  }

  if (thread.archived) await thread.setArchived(false, 'Aggiornamento regolamento').catch(() => {});
  const messages = await thread.messages.fetch({ limit: 100 });
  const mine = new Set(getSettings('rules').messages);
  const notes = [];
  // Il link per tornare alla Guida si cerca prima di cancellare qualcosa.
  let back = meta?.back ?? null;
  let backFrom = meta?.backFrom ?? null;
  if (!back || /Guida$/.test(backFrom ?? '')) {
    const found = await resolveBack(guild, thread, messages);
    if (found) ({ from: backFrom, ...back } = found);
  }

  // Prima volta: copia di sicurezza e via le regole vecchie.
  if (!meta) {
    const backup = JSON.stringify(messages.map(snapshot), null, 1);
    await saveFile(`backup/regolamento-${Date.now()}.json`, Buffer.from(backup));
    await logChannel(guild)?.send({
      embeds: [tag(new EmbedBuilder(), 'regolamento').setColor(0x5865f2).setDescription(`**Regolamento aggiornato** 📜 in ${thread}\nQui c'è la copia dei messaggi di prima, nel caso servisse.`)],
      files: [new AttachmentBuilder(Buffer.from(backup), { name: 'regolamento-vecchio.json' })],
    }).catch(() => {});
    for (const m of messages.values()) {
      if (m.system) continue;
      if (!m.author.bot && !m.webhookId) { notes.push(`tenuto il messaggio di ${m.author.username}`); continue; }
      await m.delete().catch((err) => notes.push(`non cancellato ${m.id}: ${err.message}`));
    }
  }

  // I nostri messaggi: li modifichiamo se sono quanti servono, altrimenti ripubblichiamo.
  const payloads = await buildMessages(guild, back);
  const existing = [...mine].map((id) => messages.get(id)).filter(Boolean);
  let ids;
  if (meta && existing.length === payloads.length) {
    for (const [i, m] of existing.entries()) await m.edit({ ...payloads[i], attachments: [] });
    ids = existing.map((m) => m.id);
  } else {
    for (const m of existing) await m.delete().catch(() => {});
    ids = [];
    for (const p of payloads) ids.push((await thread.send(p)).id);
  }
  updateSettings('rules', (v) => { v.messages = ids; });
  await saveFile('meta/regolamento', Buffer.from(JSON.stringify({ version: versionOf(back), back, backFrom })));
  await backToTop('regolamento', thread, ids);
  return { published: ids.length, back, backFrom, notes };
}
