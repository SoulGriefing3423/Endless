import { AttachmentBuilder, AuditLogEvent, ChannelType, PermissionFlagsBits } from 'discord.js';
import path from 'node:path';
import { get, run, saveFile, loadFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { findText } from './channels.js';
import { isConfined } from './joinroles.js';
import { changeRoles, safeRole } from './roles.js';
import { inLine } from './lock.js';

const cfg = () => getSettings('welcome');

export function welcomeChannel(guild) {
  const id = cfg().channel;
  if (id) return guild.channels.cache.get(id) ?? null;
  return findText(guild, (n) => n.endsWith('・general'));
}

export function joinLogChannel(guild) {
  const id = cfg().logChannel;
  if (id) return guild.channels.cache.get(id) ?? null;
  return findText(guild, 'join-leave');
}

// ─── Messaggio di benvenuto ───────────────────────────────────────────────
// Il benvenuto è identico a quello che esiste già sul server: il bot copia
// l'ultimo messaggio di benvenuto (quello di Mimu) e lo usa come modello,
// sostituendo il membro di allora con quello nuovo.

// Le immagini del modello sono salvate nel database (file "welcome/<nome>").

function swapStrings(value, fn) {
  if (typeof value === 'string') return fn(value);
  if (Array.isArray(value)) return value.map((v) => swapStrings(v, fn));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, swapStrings(v, fn)]));
  return value;
}

// Le immagini del benvenuto restano anche in memoria: niente attese dal database.
const fileCache = new Map();
async function welcomeFile(name) {
  if (!fileCache.has(name)) {
    const data = await loadFile(`welcome/${name}`);
    if (!data) return null;
    fileCache.set(name, data);
  }
  return fileCache.get(name);
}

async function download(url, name) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  await saveFile(`welcome/${name}`, data);
  fileCache.set(name, data);
}

const isWelcome = (guild, m) => m.author.bot && m.author.id !== guild.client.user.id
  && !(m.mentions.users.first()?.bot) // il benvenuto dato a un bot ha il nome sbagliato
  && m.embeds.some((em) => /benvenut/i.test(`${em.title ?? ''} ${em.description ?? ''}`));

// ─── Emoji ────────────────────────────────────────────────────────────────
// Le emoji di server in cui il bot non è si vedono come ":nome:". Le copiamo
// tra le emoji dell'applicazione (funzionano ovunque) e cambiamo l'ID.

let appEmojis = null;
async function usableEmoji(guild, id, name, animated) {
  if (guild.emojis.cache.has(id)) return null; // del server: funziona già
  appEmojis ??= await guild.client.application.emojis.fetch().catch(() => null);
  if (!appEmojis) return null;
  if (appEmojis.has(id)) return null;
  const clean = (name.replace(/[^\w]/g, '').slice(0, 32) || 'emoji').padEnd(2, '_');
  const existing = appEmojis.find((e) => e.name === clean);
  if (existing) return existing;
  const created = await guild.client.application.emojis
    .create({ attachment: `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}`, name: clean })
    .catch((err) => { console.error(`Emoji ${name}:`, err.message); return null; });
  if (created) appEmojis.set(created.id, created);
  return created;
}

async function mirrorEmojiText(guild, text) {
  let out = text;
  for (const [token, a, name, id] of text.matchAll(/<(a?):(\w+):(\d+)>/g)) {
    const emoji = await usableEmoji(guild, id, name, a === 'a');
    if (emoji) out = out.split(token).join(`<${a}:${emoji.name}:${emoji.id}>`);
  }
  return out;
}

async function mirrorEmojis(guild, embeds, components) {
  const walk = async (obj) => {
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string') obj[k] = await mirrorEmojiText(guild, v);
      else if (v && typeof v === 'object') {
        if (k === 'emoji' && v.id) {
          const emoji = await usableEmoji(guild, v.id, v.name ?? 'emoji', v.animated);
          if (emoji) obj[k] = { id: emoji.id, name: emoji.name, animated: emoji.animated };
        } else await walk(v);
      }
    }
  };
  for (const em of embeds) await walk(em);
  for (const row of components) await walk(row);
}

// Il benvenuto attuale in un canale (guarda fino a 500 messaggi indietro).
// Se c'è quello di Sapphire usiamo quello, altrimenti il più recente.
async function latestWelcome(guild, channel) {
  let before;
  let newest = null;
  for (let page = 0; page < 5; page++) {
    const messages = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!messages?.size) break;
    for (const m of messages.values()) {
      if (!isWelcome(guild, m)) continue;
      if (/sapphire/i.test(m.author.username)) return m;
      newest ??= m;
    }
    before = messages.last().id;
  }
  return newest;
}

// Copia il benvenuto che c'è già in ・general (quello attuale). Solo se lì non
// c'è, guarda nelle altre chat general (anche quella in archivio).
export async function captureTemplate(guild) {
  const main = welcomeChannel(guild);
  const archived = (c) => /archivio/i.test(c.parent?.name ?? '');
  const others = [...guild.channels.cache.filter((c) => c.type === ChannelType.GuildText && /general/.test(c.name) && c.id !== main?.id).values()]
    .sort((a, b) => archived(a) - archived(b));
  for (const channel of [main, ...others].filter(Boolean)) {
    const found = await latestWelcome(guild, channel);
    if (!found) continue;

    const target = found.mentions.users.first();
    const memberThen = target ? await guild.members.fetch(target.id).catch(() => null) : null;
    const names = [memberThen?.displayName, target?.globalName, target?.username]
      .filter((n) => n && n.length > 2 && !guild.name.toLowerCase().includes(n.toLowerCase()) && !n.toLowerCase().includes(guild.name.toLowerCase()));
    const avatars = [target?.displayAvatarURL(), memberThen?.displayAvatarURL()].filter(Boolean).map((u) => u.split('?')[0]);
    const generic = (text) => {
      let out = text;
      if (target) out = out.replace(new RegExp(`<@!?${target.id}>`, 'g'), '{user}');
      // Il nome si cambia solo fuori da emoji e menzioni (<:nome:id>, <@id>).
      out = out.split(/(<a?:\w+:\d+>|<[@#&!]+\d+>)/).map((part, i) => (i % 2 ? part : names.reduce((t, n) => t.split(n).join('{name}'), part))).join('');
      for (const a of avatars) if (out.startsWith(a)) out = '{avatar}';
      if (target && /^https?:\/\/\S+$/.test(out) && (out.includes(`/avatars/${target.id}/`) || out.includes(`/users/${target.id}/avatars/`) || out.includes('/embed/avatars/'))) out = '{avatar}';
      // Il numero del membro ("membro numero 287", "287° membro") diventa variabile.
      out = out.replace(/(membr[oi]\s*(?:numero|n[°.º]?|#)?\s*\**)(\d{1,6})/gi, '$1{count}')
        .replace(/(\d{1,6})(\**\s*[°º]\**\s*(?:membro|member))/gi, '{count}$2')
        .replace(/(member\s*#?\s*\**)(\d{1,6})/gi, '$1{count}')
        .replace(/(\d{1,6})(\**\s*(?:membri|members))/gi, '{count}$2'); // "Siamo a 288 membri!"
      return out;
    };

    const embeds = found.embeds.map((em) => swapStrings(em.toJSON(), generic));
    // Pulsanti sotto il messaggio (es. "Guida Turistica", "Nitro"): solo quelli con link.
    const components = found.components.map((row) => row.toJSON())
      .map((row) => ({ ...row, components: row.components.filter((c) => c.type === 2 && c.url).map((c) => swapStrings(c, generic)) }))
      .filter((row) => row.components.length);
    // Le immagini caricate su Discord scadono: le salviamo e le rimandiamo come allegati.
    const files = [];
    for (const [i, em] of embeds.entries()) {
      for (const slot of ['image', 'thumbnail']) {
        const url = em[slot]?.url;
        if (!url || url === '{avatar}') continue;
        const name = `${slot}-${i}${path.extname(new URL(url).pathname) || '.png'}`;
        try {
          await download(url, name);
          files.push(name);
          em[slot] = { url: `attachment://${name}` };
        } catch { /* se non si scarica teniamo il link */ }
      }
    }
    await mirrorEmojis(guild, embeds, components);
    const content = found.content ? await mirrorEmojiText(guild, generic(found.content)) : null;
    const template = {
      version: 3,
      content,
      embeds,
      components,
      files,
      source: { channelId: channel.id, messageId: found.id, author: found.author.username, at: found.createdTimestamp },
    };
    updateSettings('welcome', (v) => { v.template = template; });
    return template;
  }
  return null;
}

export async function welcomeMessage(member) {
  const t = cfg().template;
  if (!t) return null;
  const fill = (text) => text
    .replaceAll('{user}', `${member}`)
    .replaceAll('{name}', member.displayName ?? member.user.username)
    .replaceAll('{username}', member.user.username)
    .replaceAll('{count}', String(member.guild.memberCount))
    .replaceAll('{avatar}', member.displayAvatarURL?.() ?? member.user.displayAvatarURL());
  return {
    content: t.content ? fill(t.content) : undefined,
    embeds: swapStrings(t.embeds, fill),
    components: swapStrings(t.components ?? [], fill),
    files: (await Promise.all(t.files.map(async (name) => {
      const data = await welcomeFile(name);
      return data && new AttachmentBuilder(data, { name });
    }))).filter(Boolean),
    allowedMentions: { users: [member.id] },
  };
}

// ─── Inviti ───────────────────────────────────────────────────────────────
// Discord non dice chi ha invitato chi: confrontiamo gli usi degli inviti
// prima e dopo l'ingresso.

const inviteUses = new Map(); // code → { uses, inviterId }
let vanityUses = null;

export async function cacheInvites(guild) {
  if (!guild.members.me?.permissions.has(PermissionFlagsBits.ManageGuild)) return;
  const invites = await guild.invites.fetch().catch(() => null);
  if (invites) {
    inviteUses.clear();
    for (const inv of invites.values()) inviteUses.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviterId });
  }
  if (guild.vanityURLCode) vanityUses = (await guild.fetchVanityData().catch(() => null))?.uses ?? vanityUses;
}

export function rememberInvite(invite) {
  inviteUses.set(invite.code, { uses: invite.uses ?? 0, inviterId: invite.inviterId });
}
export const forgetInvite = (invite) => inviteUses.delete(invite.code);

// Uno alla volta: se due persone entrano insieme, la prima legge gli usi nuovi di
// tutte e due. Quello che avanza resta da parte qualche secondo per la seconda.
let spare = [];
const findInviter = (guild) => inLine('inviti', () => findNow(guild));
async function findNow(guild) {
  const before = new Map(inviteUses);
  const oldVanity = vanityUses;
  await cacheInvites(guild);
  spare = spare.filter((x) => Date.now() - x.at < 10_000);
  for (const [code, now] of inviteUses) {
    const old = before.get(code);
    const more = Math.min(old ? now.uses - old.uses : now.uses ? 1 : 0, 20);
    for (let k = 0; k < more; k++) spare.push({ code, inviterId: now.inviterId, at: Date.now() });
  }
  const hit = spare.shift();
  if (hit) return { code: hit.code, inviterId: hit.inviterId };
  // Inviti a uso singolo spariscono appena usati.
  for (const [code, old] of before) {
    if (!inviteUses.has(code)) return { code, inviterId: old.inviterId, guessed: true };
  }
  if (guild.vanityURLCode && vanityUses !== null && oldVanity !== null && vanityUses > oldVanity) return { code: guild.vanityURLCode, vanity: true };
  return null;
}

export const invitesText = async (inviterId) => {
  const n = await inviteCount(inviterId);
  return `**${n} ${n === 1 ? 'invito' : 'inviti'}**`;
};

export const inviteCount = async (inviterId) =>
  Number((await get('SELECT COUNT(*) AS n FROM invites WHERE inviter_id = ? AND left_at IS NULL', inviterId)).n);

// ─── Entrate e uscite ─────────────────────────────────────────────────────
// Stesso formato che usava InviteLogger in join-leave.

const userName = async (client, id) => (await client.users.fetch(id).catch(() => null))?.username ?? 'sconosciuto';

async function botAdder(guild, botId) {
  const logs = await guild.fetchAuditLogs({ type: AuditLogEvent.BotAdd, limit: 5 }).catch(() => null);
  return logs?.entries.find((x) => x.targetId === botId)?.executor?.username ?? null;
}

export async function onJoin(member, { skipWelcome = false } = {}) {
  const guild = member.guild;
  const s = cfg();
  const source = member.user.bot ? null : await findInviter(guild).catch(() => null);
  await run('INSERT INTO invites (user_id, inviter_id, code, joined_at) VALUES (?, ?, ?, ?)',
    member.id, source?.inviterId ?? null, source?.code ?? null, Date.now());

  const channel = s.log ? joinLogChannel(guild) : null;
  if (channel) {
    let text;
    if (member.user.bot) text = `**${member}** 🤖 è stato appena aggiunto al server da **${(await botAdder(guild, member.id)) ?? 'sconosciuto'}**`;
    else if (source?.vanity) text = `**${member}** è entrato. Invitato con **discord.gg/${source.code}** !`;
    else if (source?.inviterId) text = `**${member}** è entrato. Invitato da **${await userName(guild.client, source.inviterId)}** e ha ${await invitesText(source.inviterId)} !`;
    else text = `**${member}** è entrato, ma non so chi l'ha invitato.`;
    await channel.send({ content: text, allowedMentions: { parse: [] } }).catch(() => {});
  }

  if (member.user.bot || skipWelcome || !s.enabled) return;

  const roles = s.autoRoles.map((id) => guild.roles.cache.get(id)).filter((r) => safeRole(guild, r));
  if (roles.length) await inLine(`entra:${member.id}`, async () => {
    if (!(await isConfined(member.id))) await changeRoles(member, { add: roles }, 'Ruoli automatici di benvenuto');
  }).catch((err) => console.error('Ruoli di benvenuto:', err.message));

  const msg = await welcomeMessage(member);
  if (!msg) return console.warn('Benvenuto non inviato: nessun modello. Usa /benvenuto copia.');
  await welcomeChannel(guild)?.send(msg).catch((err) => console.error('Benvenuto non inviato:', err.message));
  if (s.dm) await member.send({ ...msg, content: undefined }).catch(() => {});
}

export async function onLeave(member) {
  const guild = member.guild;
  const row = await get('SELECT id, inviter_id FROM invites WHERE user_id = ? AND left_at IS NULL ORDER BY joined_at DESC LIMIT 1', member.id);
  if (row) await run('UPDATE invites SET left_at = ? WHERE id = ?', Date.now(), row.id);
  if (!cfg().log || member.user?.bot) return;

  const name = member.user?.username ?? member.id;
  const text = row?.inviter_id
    ? `**${name}** è uscito. Era stato invitato da **${await userName(guild.client, row.inviter_id)}**.`
    : `**${name}** è uscito, ma non so chi l'aveva invitato.`;
  await joinLogChannel(guild)?.send({ content: text, allowedMentions: { parse: [] } }).catch(() => {});
}
