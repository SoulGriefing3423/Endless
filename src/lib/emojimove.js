// Emoji del server → emoji del bot (application emoji).
// 1) Copia: ogni emoji del server viene salvata nel database (backup/emoji/...)
//    e caricata sul bot, che da lì in poi usa le sue copie: funzionano ovunque,
//    anche se dal server vengono tolte.
// 2) Pulizia: solo le emoji elencate in `emojiMove.delete` (scelte dall'owner)
//    vengono tolte dal server, e solo se la copia sul bot c'è davvero.
import { MessageFlags } from 'discord.js';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { loadFile, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { e } from './theme.js';

const MAP = 'emoji/app.json';
const cfg = () => getSettings('emojiMove');
let map = {}; // id vecchio (server) → { id, name, animated } sul bot

const tag = (x) => `<${x.animated ? 'a' : ''}:${x.name}:${x.id}>`;
const RE = /<(a?):([A-Za-z0-9_]+):(\d{15,21})>/g;

// Una stringa con emoji del server → la stessa con le copie del bot.
export const remap = (text) => String(text).replace(RE, (all, a, name, id) => (map[id] ? tag(map[id]) : all));

function applyToTheme() {
  for (const k of Object.keys(e)) if (typeof e[k] === 'string') e[k] = remap(e[k]);
}

export async function loadEmojiMap() {
  map = JSON.parse((await loadFile(MAP))?.toString() ?? '{}');
  applyToTheme();
  return Object.keys(map).length;
}

const urlOf = (emoji, ext) => `https://cdn.discordapp.com/emojis/${emoji.id}.${ext}?size=128&quality=lossless`;
async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// Copia tutte le emoji del server sul bot (quelle già copiate si saltano).
export async function copyEmojisToApp(client, guild) {
  const app = client.application;
  await app.fetch().catch(() => {});
  const existing = await app.emojis.fetch().catch(() => null);
  const taken = new Set([...(existing?.values() ?? [])].map((x) => x.name));
  let copied = 0, failed = 0;
  for (const emoji of guild.emojis.cache.values()) {
    if (map[emoji.id]) continue;
    try {
      const ext = emoji.animated ? 'gif' : 'png';
      const buf = await download(urlOf(emoji, ext));
      await saveFile(`backup/emoji/${emoji.id}-${emoji.name}.${ext}`, buf);
      // stesso nome se libero, se no _2, _3… (nel server ci sono doppioni come ES_6)
      let name = emoji.name.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 30).padEnd(2, '_');
      const same = existing?.find((x) => x.name === name);
      if (same && taken.has(name) && !Object.values(map).some((m) => m.id === same.id)) {
        // c'è già sul bot con questo nome (copiata prima): si usa quella
        map[emoji.id] = { id: same.id, name: same.name, animated: Boolean(emoji.animated), from: emoji.name };
        continue;
      }
      const base = name.slice(0, 28);
      for (let n = 2; taken.has(name); n++) name = `${base}_${n}`;
      const made = await app.emojis.create({ attachment: buf, name });
      taken.add(made.name);
      map[emoji.id] = { id: made.id, name: made.name, animated: Boolean(emoji.animated), from: emoji.name };
      copied++;
      await saveFile(MAP, Buffer.from(JSON.stringify(map)));
    } catch (err) {
      failed++;
      console.error(`Emoji ${emoji.name}:`, err.message);
    }
  }
  await saveFile(MAP, Buffer.from(JSON.stringify(map)));
  applyToTheme();
  return { copied, failed, total: guild.emojis.cache.size, onBot: Object.keys(map).length };
}

// Le emoji dentro i pulsanti, menu e testi (JSON dei componenti): id e nome della copia del bot.
function remapJson(node, ids, files = new Map()) {
  if (Array.isArray(node)) return node.map((x) => remapJson(x, ids, files));
  if (!node || typeof node !== 'object') return typeof node === 'string' ? (files.get(node.split('?')[0]) ?? remap(node)) : node;
  const out = {};
  for (const [k, v] of Object.entries(node)) out[k] = remapJson(v, ids, files);
  if (out.id && ids.has(out.id) && 'name' in out && map[out.id]) { const m = map[out.id]; out.name = m.name; out.id = m.id; out.animated = m.animated; }
  return out;
}

// A che punto è la pulizia (per /stato/emoji: solo numeri e nomi delle emoji).
export const emojiProgress = { fase: 'ferma', canali: 0, canaliTotali: 0, messaggi: 0, tolte: [], errori: [] };
const note = (what, err) => { if (emojiProgress.errori.length < 30) emojiProgress.errori.push(`${what}: ${err.message ?? err}`); };

// I messaggi del bot che usano queste emoji (ultimi 100 per canale) passano alle copie del bot.
async function fixBotMessages(guild, ids) {
  const me = guild.client.user.id;
  const has = (text) => [...ids].some((id) => text.includes(id));
  let fixed = 0;
  const channels = [...guild.channels.cache.values()].filter((c) => c.isTextBased?.() && c.messages && c.viewable);
  const threads = await guild.channels.fetchActiveThreads().then((r) => [...r.threads.values()]).catch(() => []);
  const all = [...channels, ...threads];
  emojiProgress.fase = 'messaggi del bot'; emojiProgress.canaliTotali = all.length;
  for (const channel of all) {
    emojiProgress.canali++;
    const page = await channel.messages.fetch({ limit: 100 }).catch(() => null);
    for (const msg of page?.values() ?? []) {
      if (msg.author.id !== me) continue;
      const components = msg.components.map((c) => c.toJSON());
      const embeds = msg.embeds.map((x) => x.toJSON());
      if (!has(JSON.stringify([msg.content, components, embeds]))) continue;
      // le immagini del messaggio restano le sue (attachment://nome), non link che scadono
      const files = new Map([...msg.attachments.values()].map((a) => [a.url.split('?')[0], `attachment://${a.name}`]));
      const v2 = msg.flags.has(MessageFlags.IsComponentsV2);
      const edit = { components: remapJson(components, ids, files), allowedMentions: { parse: [] } };
      if (v2) edit.flags = MessageFlags.IsComponentsV2;
      else { edit.embeds = remapJson(embeds, ids, files); if (msg.content) edit.content = remap(msg.content); }
      if (await msg.edit(edit).then(() => true, (err) => { console.error('Emoji (messaggio):', err.message); note('messaggio', err); return false; })) { fixed++; emojiProgress.messaggi = fixed; }
    }
  }
  return fixed;
}

// Toglie dal server solo quelle scelte, e solo se la copia sul bot c'è.
export async function deleteChosenEmojis(guild) {
  const names = cfg().delete ?? [];
  if (!names.length) return { deleted: 0 };
  emojiProgress.fase = 'inizio';
  const chosen = [...guild.emojis.cache.values()].filter((x) => names.includes(x.name) && map[x.id]);
  const messages = await fixBotMessages(guild, new Set(chosen.map((x) => x.id))).catch((err) => { console.error('Emoji (messaggi):', err.message); return 0; });
  let deleted = 0;
  const missing = [];
  emojiProgress.fase = 'tolgo le emoji';
  for (const emoji of [...guild.emojis.cache.values()]) {
    if (!names.includes(emoji.name)) continue;
    if (!map[emoji.id] || !(await loadFile(`backup/emoji/${emoji.id}-${emoji.name}.${emoji.animated ? 'gif' : 'png'}`))) { missing.push(emoji.name); continue; }
    if (await emoji.delete('Emoji di utilità: ora stanno sul bot').then(() => true, (err) => { note(emoji.name, err); return false; })) { deleted++; emojiProgress.tolte.push(emoji.name); }
  }
  emojiProgress.fase = 'finita'; emojiProgress.senzaCopia = missing;
  updateSettings('emojiMove', (v) => { v.delete = []; v.lastDeleted = { at: Date.now(), deleted, missing, messages }; });
  return { deleted, missing, messages };
}

// Foglio con tutte le emoji del server (numero, nome, ✓ se copiata sul bot): per scegliere.
export async function emojiSheet(guild) {
  const list = [...guild.emojis.cache.values()].sort((a, b) => a.name.localeCompare(b.name));
  const cols = 6, cw = 200, ch = 170, W = cols * cw, H = Math.ceil(list.length / cols) * ch + 20;
  const c = createCanvas(W, Math.max(H, 200)); const ctx = c.getContext('2d');
  ctx.fillStyle = '#16171c'; ctx.fillRect(0, 0, W, Math.max(H, 200));
  await Promise.all(list.map(async (emoji, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch + 10;
    const img = await download(urlOf(emoji, 'png')).then((b) => loadImage(b)).catch(() => null);
    if (img) { const k = Math.min(96 / img.width, 96 / img.height); ctx.drawImage(img, x + cw / 2 - img.width * k / 2, y + 8 + 48 - img.height * k / 2, img.width * k, img.height * k); }
    ctx.textAlign = 'center'; ctx.fillStyle = map[emoji.id] ? '#5ef0b0' : '#ffffff'; ctx.font = '17px sans-serif';
    ctx.fillText(`${i + 1}. ${emoji.name}${emoji.animated ? ' (a)' : ''}`.slice(0, 26), x + cw / 2, y + 130);
    if (map[emoji.id]) { ctx.font = '14px sans-serif'; ctx.fillText('copiata sul bot', x + cw / 2, y + 150); }
  }));
  return c.toBuffer('image/png');
}
