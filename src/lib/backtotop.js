import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { loadFile, saveFile } from './db.js';

// "Clicca per andare su": sotto ogni pannello lungo (più immagini, o più
// messaggi di fila) il bot lascia un link che riporta all'inizio.
// Si manda una volta sola e resta lì; se il pannello viene rimandato,
// il vecchio link se ne va e ne arriva uno nuovo sotto al pannello nuovo.
// È un pulsante: il testo con il link dentro su telefono non si poteva cliccare.

const FILE = 'meta/torna-su';
export const TOP_LABEL = 'Clicca per andare su';
export const topPayload = (url) => ({
  content: '',
  components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(url).setLabel(TOP_LABEL).setEmoji('⬆️'))],
  allowedMentions: { parse: [] },
});
const buttonOf = (m) => m.components?.[0]?.components?.[0] ?? null;
const isCurrent = (m, url) => !m.content && buttonOf(m)?.url === url;

let state = null;
let queue = Promise.resolve();
const load = async () => (state ??= JSON.parse((await loadFile(FILE))?.toString() ?? '{}'));
const save = () => saveFile(FILE, Buffer.from(JSON.stringify(state)));
const isTopLink = (m, me) => m.author?.id === me && (m.content?.includes(TOP_LABEL) || buttonOf(m)?.label === TOP_LABEL);

// key: nome fisso del pannello. ids: i messaggi del pannello, dal primo all'ultimo.
export function backToTop(key, channel, ids, { min = 2 } = {}) {
  // il link non deve mai bloccare il pannello: se qualcosa va storto si salta
  const job = queue.then(() => sync(key, channel, (ids ?? []).filter(Boolean), min))
    .catch((err) => { console.error(`Torna su (${key}):`, err.message); return null; });
  queue = job;
  return job;
}

async function sync(key, channel, ids, min) {
  if (!channel?.messages || !ids.length) return null;
  await load();
  const me = (channel.client ?? channel.guild?.client)?.user?.id;
  if (!me) return null;
  const lastId = ids.at(-1);
  const url = `https://discord.com/channels/${channel.guildId}/${channel.id}/${ids[0]}`;
  const prev = state[key];

  // già al suo posto: al massimo si sistema il link
  if (prev?.reply && prev.channel === channel.id && prev.last === lastId) {
    const r = await channel.messages.fetch(prev.reply).catch(() => null);
    if (r) {
      if (!isCurrent(r, url)) await r.edit(topPayload(url));
      return 'ok';
    }
  }
  // un solo messaggio con una sola immagine non è "lungo"
  if (ids.length < 2) {
    const last = await channel.messages.fetch(lastId).catch(() => null);
    if (!last || last.attachments.size < min) return null;
  }
  // il pannello è stato rimandato: via il link vecchio
  if (prev?.reply && (prev.channel !== channel.id || prev.last !== lastId)) {
    const ch = prev.channel === channel.id ? channel : await channel.client.channels.fetch(prev.channel).catch(() => null);
    await ch?.messages?.delete(prev.reply).catch(() => {});
    delete state[key];
  }
  const after = await channel.messages.fetch({ after: lastId, limit: 20 }).catch(() => null);
  if (!after) return null;
  const list = [...after.values()].sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const links = list.filter((m) => isTopLink(m, me));
  // sotto ci ha già scritto qualcun altro: il link finirebbe lontano dal pannello
  if (list.some((m) => !links.includes(m) && !m.system)) { await save(); return 'skip'; }
  let reply = links.shift() ?? null;
  for (const m of links) await m.delete().catch(() => {});
  if (reply && !isCurrent(reply, url)) await reply.edit(topPayload(url));
  if (!reply) {
    if (channel.isThread?.() && channel.archived) await channel.setArchived(false).catch(() => {});
    reply = await channel.send(topPayload(url));
  }
  state[key] = { channel: channel.id, last: lastId, reply: reply.id };
  await save();
  return 'sent';
}

// Trova il pannello del bot nel canale: quello salvato oppure, se manca, il
// più vecchio tra i messaggi del bot con l'immagine `file`. Le copie in più
// (per esempio mandate due volte) vengono cancellate.
export async function findPanel(channel, id, file) {
  const me = (channel.client ?? channel.guild?.client)?.user?.id;
  const page = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  const mine = page
    ? [...page.values()].filter((m) => m.author.id === me && m.attachments.some((a) => a.name === file)).sort((a, b) => a.createdTimestamp - b.createdTimestamp)
    : [];
  let keep = id ? mine.find((m) => m.id === id) ?? await channel.messages.fetch(id).catch(() => null) : null;
  keep ??= mine[0] ?? null;
  let removed = 0;
  for (const m of mine) {
    if (m.id === keep?.id) continue;
    if (await m.delete().then(() => true, () => false)) removed++;
  }
  return { message: keep, removed };
}
