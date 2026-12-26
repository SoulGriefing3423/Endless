// Cose personali di chi ha Endless Titanium che vedono tutti: prima le guarda lo staff.
// - /emoji: una tua emoji nel server (una a testa)
// - /sfondo: la tua immagine dietro la scheda account
// La proposta arriva nella chat dello staff con l'immagine e due pulsanti.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, TextDisplayBuilder,
} from 'discord.js';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { get, loadFile, run, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { VH, VW } from './cards.js';
import { oneAtATime } from './lock.js';
import { e } from './theme.js';

const EMOJI_KB = 256; // il massimo di Discord
const oops = (text) => { throw Object.assign(new Error(text), { userMessage: text }); };
const KINDS = { emoji: 'Emoji nel server', sfondo: 'Sfondo della scheda' };

export function requestsChannel(guild) {
  const id = getSettings('perkRequests').channel;
  return (id && guild.channels.cache.get(id)) || findText(guild, 'staff-chat');
}

// ─── L'immagine ───────────────────────────────────────────────────────────

async function download(att, { mb, gif }) {
  const type = String(att.contentType ?? '').split(';')[0];
  if (!['image/png', 'image/jpeg', 'image/webp', ...(gif ? ['image/gif'] : [])].includes(type)) oops(`Serve un'immagine PNG, JPG${gif ? ', WebP o GIF' : ' o WebP'}.`);
  if (att.size > mb * 1024 * 1024) oops(`L'immagine può pesare al massimo ${mb} MB.`);
  if ((att.width ?? 0) * (att.height ?? 0) > 40_000_000) oops('L\'immagine è troppo grande: rimpiccioliscila un po\' e riprova.');
  const res = await fetch(att.url, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res?.ok) oops('Non riesco a scaricare l\'immagine: riprova tra poco.');
  return { type, data: Buffer.from(await res.arrayBuffer()) };
}
const decode = (data) => loadImage(data).catch(() => oops('Non riesco ad aprire questa immagine: prova a salvarla in PNG o JPG.'));

// Emoji: le GIF restano come sono; le altre diventano 128×128 senza deformarsi.
async function emojiImage(att) {
  const { type, data } = await download(att, { mb: 8, gif: true });
  if (type === 'image/gif') {
    if (data.length > EMOJI_KB * 1024) oops(`Una GIF per fare l'emoji può pesare al massimo ${EMOJI_KB} KB.`);
    return { data, ext: 'gif' };
  }
  const img = await decode(data), c = createCanvas(128, 128), k = Math.min(128 / img.width, 128 / img.height);
  c.getContext('2d').drawImage(img, (128 - img.width * k) / 2, (128 - img.height * k) / 2, img.width * k, img.height * k);
  return { data: c.toBuffer('image/png'), ext: 'png' };
}
// Sfondo: ritagliato al centro nella misura della scheda.
async function backgroundImage(att) {
  const { data } = await download(att, { mb: 8, gif: false });
  const img = await decode(data);
  if (Math.min(img.width, img.height) < 400) oops('L\'immagine è troppo piccola: serve almeno 400 pixel per lato.');
  const c = createCanvas(VW, VH), k = Math.max(VW / img.width, VH / img.height);
  c.getContext('2d').drawImage(img, (VW - img.width * k) / 2, (VH - img.height * k) / 2, img.width * k, img.height * k);
  return { data: await c.encode('webp', 82), ext: 'webp' };
}

export function emojiName(raw) {
  const name = String(raw ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().replace(/[\s-]+/g, '_').replace(/\W/g, '');
  if (name.length < 2 || name.length > 32) oops('Il nome dell\'emoji deve avere da 2 a 32 lettere o numeri.');
  return name;
}

// ─── La proposta ──────────────────────────────────────────────────────────

const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
function staffPayload(row, status, file = null) {
  const components = [
    new TextDisplayBuilder().setContent([
      `### ${row.kind === 'emoji' ? '😀' : '🖼️'} ${KINDS[row.kind]} · <@${row.user_id}>`,
      ...(row.kind === 'emoji' ? [`Nome: \`:${row.name}:\``] : ['Va dietro la sua scheda account, scurito per far leggere le scritte.']),
      ...(status ? [status] : ['-# Vantaggio di Endless Titanium: controllate che vada bene per tutti (niente volgarità, volti di altri o loghi altrui).']),
    ].join('\n')),
    gallery(`proposta.${row.file.split('.').pop()}`),
  ];
  if (!status) {
    components.push(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`preq:yes:${row.id}`).setLabel('Va bene').setStyle(ButtonStyle.Success).setEmoji('✅'),
      new ButtonBuilder().setCustomId(`preq:no:${row.id}`).setLabel('No').setStyle(ButtonStyle.Secondary).setEmoji('✖️')));
  }
  return {
    flags: MessageFlags.IsComponentsV2, components, allowedMentions: { parse: [] },
    ...(file ? { files: [new AttachmentBuilder(file, { name: `proposta.${row.file.split('.').pop()}` })], attachments: [] } : {}),
  };
}

export const submitPerk = (member, kind, attachment, rawName = null) => oneAtATime(`preq:${member.id}`, async () => {
  const name = kind === 'emoji' ? emojiName(rawName) : null;
  const waiting = await get("SELECT id FROM perk_requests WHERE user_id = ? AND kind = ? AND status = 'pending'", member.id, kind);
  if (waiting) oops('Hai già una proposta in attesa: aspetta la risposta dello staff.');
  const channel = requestsChannel(member.guild);
  if (!channel) oops('Non trovo la chat dello staff: avvisa un amministratore.');
  const { data, ext } = kind === 'emoji' ? await emojiImage(attachment) : await backgroundImage(attachment);
  const file = `richieste/${kind}-${member.id}-${Date.now()}.${ext}`;
  await saveFile(file, data);
  const row = await run('INSERT INTO perk_requests (user_id, kind, name, file, created_at) VALUES (?, ?, ?, ?, ?) RETURNING *', member.id, kind, name, file, Date.now());
  try {
    const msg = await channel.send(staffPayload(row, null, data));
    await run('UPDATE perk_requests SET channel_id = ?, message_id = ? WHERE id = ?', channel.id, msg.id, row.id);
  } catch (err) { // non è arrivata allo staff: si può rimandare
    await run('DELETE FROM perk_requests WHERE id = ?', row.id);
    await run('DELETE FROM files WHERE name = ?', file);
    throw err;
  }
  return row;
}, () => oops('Sto già mandando la tua proposta: aspetta un attimo.'));

// ─── La risposta dello staff ──────────────────────────────────────────────

export const decidePerk = (guild, id, decider, accept) => oneAtATime(`preq-id:${id}`, async () => {
  const row = await get('SELECT * FROM perk_requests WHERE id = ?', id);
  if (!row) oops('Proposta non trovata.');
  if (row.status !== 'pending') oops('Questa proposta ha già una risposta.');
  const data = await loadFile(row.file);
  let emoji = null;
  if (accept) {
    if (!data) oops('L\'immagine non c\'è più: chiedi di rimandarla.');
    if (row.kind === 'emoji') {
      emoji = await guild.emojis.create({ attachment: data, name: row.name, reason: `Emoji di Endless Titanium, approvata da ${decider.username}` }).catch((err) => {
        if (err.code === 30008) oops('Nel server non c\'è più posto per le emoji: toglietene una e riprovate.');
        throw err;
      });
    } else await saveFile(`sfondi/${row.user_id}.webp`, data);
    await dropPerk(guild, row.user_id, row.kind, 'replaced'); // una a testa: quella di prima lascia il posto
  }
  await run('UPDATE perk_requests SET status = ?, emoji_id = ?, decided_by = ?, decided_at = ? WHERE id = ?', accept ? 'approved' : 'rejected', emoji?.id ?? null, decider.id, Date.now(), id);
  backgrounds.delete(row.user_id);
  if (row.kind === 'emoji' || !accept) await run('DELETE FROM files WHERE name = ?', row.file).catch(() => {});
  const user = await guild.client.users.fetch(row.user_id).catch(() => null);
  const what = row.kind === 'emoji' ? `la tua emoji \`:${row.name}:\`` : 'il tuo sfondo';
  await user?.send({ content: accept
    ? `${e.verificato} Lo staff di **${guild.name}** ha approvato ${what}${emoji ? `: ora la possono usare tutti ${emoji}` : ': lo vedi nella tua scheda con `/account`'}.`
    : `${e.croce} Lo staff di **${guild.name}** non ha approvato ${what}. Puoi proporne un'altra versione quando vuoi.` }).catch(() => {});
  return { row, emoji, file: data };
}, () => oops('Qualcuno sta già rispondendo a questa proposta.'));

export const decidedPayload = (row, accept, decider, emoji, file) => staffPayload(row,
  `${accept ? `${e.verificato} Approvata` : `${e.croce} Rifiutata`} da ${decider}${emoji ? ` · ${emoji}` : ''}`, file);

// Toglie quella attiva (emoji dal server, sfondo dalla scheda). false se non c'era.
export async function dropPerk(guild, userId, kind, status = 'removed') {
  const rows = [];
  for (;;) { // di solito è una sola
    const row = await run(`UPDATE perk_requests SET status = ? WHERE id = (SELECT id FROM perk_requests WHERE user_id = ? AND kind = ? AND status = 'approved' LIMIT 1) RETURNING *`, status, userId, kind);
    if (!row) break;
    rows.push(row);
    if (row.emoji_id) await guild.emojis.delete(row.emoji_id, 'Emoji di Endless Titanium tolta o cambiata').catch(() => {});
  }
  if (kind === 'sfondo' && status === 'removed') { await run('DELETE FROM files WHERE name = ?', `sfondi/${userId}.webp`); backgrounds.delete(userId); }
  return rows.length > 0;
}

// ─── Lo sfondo, per la scheda account ─────────────────────────────────────

const backgrounds = new Map(); // utente → immagine (o null): serve a ogni scheda
export async function backgroundOf(userId) {
  if (!backgrounds.has(userId)) {
    const on = await get("SELECT id FROM perk_requests WHERE user_id = ? AND kind = 'sfondo' AND status = 'approved'", userId);
    backgrounds.set(userId, on ? await loadFile(`sfondi/${userId}.webp`) : null);
  }
  return backgrounds.get(userId);
}
