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
import { rulesHeader } from './cards.js';
import { getSettings, updateSettings } from './settings.js';
import { loadFile, saveFile } from './db.js';
import { logChannel } from './security.js';

const LAYOUT = 'v1'; // cambiarlo ripubblica tutto
const COLORS = [0x5865f2, 0x1fbf8f, 0xf29b30, 0xf0507a, 0x8b5cf6, 0x3a3f5c];
const ORDINALS = ['1ª', '2ª', '3ª', '4ª', '5ª'];

export function categoryContainer(cat, i) {
  const box = new ContainerBuilder().setAccentColor(COLORS[i % COLORS.length])
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${cat.emoji} ${i + 1} · ${cat.name}`));
  for (const r of cat.rules) {
    const steps = r.steps.map((s, n) => `${ORDINALS[n] ?? `${n + 1}ª`} ${stepText(s)}`).join('  →  ');
    box.addSeparatorComponents(new SeparatorBuilder().setDivider(true));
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

async function buildMessages(guild, back) {
  const header = await rulesHeader(guild.iconURL({ extension: 'png', size: 256 }),
    CATEGORIES.map((c) => ({ name: c.name, count: c.rules.length, first: c.rules[0].code })), RECIDIVA_GIORNI);
  const msgs = [{
    components: [new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://regolamento.png')), intro()],
    files: [new AttachmentBuilder(header, { name: 'regolamento.png' })],
  }];
  CATEGORIES.forEach((cat, i) => msgs.push({ components: [categoryContainer(cat, i)] }));
  if (back) {
    const button = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(back.url).setLabel(back.label ?? 'Torna alla Guida Turistica');
    if (back.emoji) button.setEmoji(back.emoji);
    msgs[msgs.length - 1].components.push(new ActionRowBuilder().addComponents(button));
  }
  return msgs.map((m) => ({ ...m, flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } }));
}

// Il pulsante "torna alla Guida Turistica" dei messaggi di prima.
function findBackButton(messages) {
  const links = [];
  for (const m of messages.values()) {
    const walk = (list) => list?.forEach((c) => {
      const d = c.data ?? c;
      if (d.type === 2 && d.url) links.push({ url: d.url, label: d.label ?? null, emoji: d.emoji?.id ? { id: d.emoji.id, name: d.emoji.name, animated: d.emoji.animated } : d.emoji?.name ?? null });
      walk(c.components);
    });
    walk(m.components);
  }
  return links.find((l) => /guida|torna|indietro|back/i.test(l.label ?? '')) ?? links.find((l) => l.url.includes('discord.com/channels')) ?? null;
}

const versionOf = (back) => createHash('sha1').update(JSON.stringify(CATEGORIES) + RECIDIVA_GIORNI + LAYOUT + JSON.stringify(back ?? null)).digest('hex');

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
  if (meta && meta.version === versionOf(meta.back)) return { skipped: 'già aggiornato' };

  if (thread.archived) await thread.setArchived(false, 'Aggiornamento regolamento').catch(() => {});
  const messages = await thread.messages.fetch({ limit: 100 });
  const mine = new Set(getSettings('rules').messages);
  let back = meta?.back ?? null;
  const notes = [];

  // Prima volta: copia di sicurezza, pulsante "indietro" e via le regole vecchie.
  if (!meta) {
    back = findBackButton(messages);
    const backup = JSON.stringify(messages.map(snapshot), null, 1);
    await saveFile(`backup/regolamento-${Date.now()}.json`, Buffer.from(backup));
    await logChannel(guild)?.send({
      embeds: [new EmbedBuilder().setColor(0x5865f2).setDescription(`📜 **Regolamento aggiornato** in ${thread}\nQui c'è la copia dei messaggi di prima, nel caso servisse.`)],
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
  await saveFile('meta/regolamento', Buffer.from(JSON.stringify({ version: versionOf(back), back })));
  return { published: ids.length, back, notes };
}
