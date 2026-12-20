// Profilo del bot: è Sputnik, la mascotte di Endless.
// Foto e banner (anche animati) vengono dal vecchio bot "Sputnik Ticket", il nome è
// "Sputnik | Endless", la descrizione ("Info") è qui sotto. Ogni cosa si applica una
// volta sola e di nuovo solo se cambia: Discord limita i cambi di foto e di nome.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadFile, saveFile } from './db.js';
import { dashboardUrl } from '../dashboard/server.js';
import { remap } from './emojimove.js';

export const PROFILE_NAME = 'Sputnik | Endless';
const SOURCE_BOT = '1252531374406238320'; // Sputnik Ticket#6974, la mascotte

// Banner animato di Sputnik, rimpicciolito (600 px, 12,5 fotogrammi al secondo):
// l'originale pesa 22 MB e Discord accetta al massimo 10 MB.
const BANNER_FILE = fileURLToPath(new URL('../../assets/sputnik/banner.gif', import.meta.url));

// Come quella di Sputnik Ticket: righe corte, emoji del server, parole in grassetto.
// owner = il tag dell'owner del server (es. "@nome"), letto da Discord a ogni avvio.
const description = (owner) => remap([
  '<:ES_Endless:1065062748569993317> **Sputnik | Endless**',
  '<:ES_Verified:1205275977828012103> **Official Endless Bot**',
  ...(owner ? [`<a:ES_Developer:1206029813446484039> **${owner}**`] : []),
  '',
  '🛡️ **Sicurezza** · 🎫 **Ticket** · 🤝 **Partnership**',
  '⭐ **Livelli e stelle** · 🎰 **Giochi** · 🔊 **Vocali**',
  '',
  `🌐 ${dashboardUrl()}`,
].join('\n'));

const readJson = async (key) => JSON.parse((await loadFile(key))?.toString() ?? 'null');
const download = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  return { buffer: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') ?? 'image/png' };
};
const dataUri = ({ buffer, type }) => `data:${type};base64,${buffer.toString('base64')}`;

// Informazioni pubbliche dell'applicazione di Sputnik (nome e descrizione).
async function appInfo(id) {
  const res = await fetch(`https://discord.com/api/v10/applications/${id}/rpc`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return res?.ok ? res.json() : null;
}

// Prende da Sputnik Ticket foto, banner e descrizione, e ne tiene una copia
// (serve anche per guardarli dal sito: /sputnik).
async function fetchSputnik(client) {
  const source = await client.users.fetch(SOURCE_BOT, { force: true }).catch(() => null);
  if (!source) return null;
  const [info, avatar, banner] = await Promise.all([
    appInfo(SOURCE_BOT),
    source.avatar ? download(source.displayAvatarURL({ extension: 'png', forceStatic: false, size: 1024 })).catch(() => null) : null,
    source.banner ? download(source.bannerURL({ extension: 'png', forceStatic: false, size: 1024 })).catch(() => null) : null,
  ]);
  if (avatar) await saveFile('profilo/sputnik-avatar', avatar.buffer);
  if (banner) await saveFile('profilo/sputnik-banner', banner.buffer);
  await saveFile('meta/sputnik', Buffer.from(JSON.stringify({
    name: source.username, globalName: source.globalName, avatar: source.avatar, banner: source.banner, accentColor: source.accentColor,
    appName: info?.name ?? null, description: info?.description ?? null, avatarType: avatar?.type ?? null, bannerType: banner?.type ?? null,
  })));
  return { source, avatar, banner };
}

export async function syncProfile(client, guild) {
  const done = (await readJson('meta/profile-v2')) ?? {};
  const notes = [];
  const sp = await fetchSputnik(client).catch((err) => { notes.push(`Sputnik non letto (${err.message})`); return null; });
  const me = client.user;

  if (sp?.avatar && done.avatar !== sp.source.avatar) {
    await me.edit({ avatar: dataUri(sp.avatar) })
      .then(() => { done.avatar = sp.source.avatar; notes.push('foto'); })
      .catch((err) => notes.push(`foto non cambiata (${err.message})`));
  }
  // Banner: quello rimpicciolito nel progetto (se manca, quello di Sputnik così com'è).
  const local = await readFile(BANNER_FILE).catch(() => null);
  const banner = local ? { buffer: local, type: 'image/gif' } : sp?.banner;
  const bannerId = banner && createHash('sha1').update(banner.buffer).digest('hex');
  if (banner && done.banner !== bannerId) {
    await me.edit({ banner: dataUri(banner) })
      .then(() => { done.banner = bannerId; notes.push('banner'); })
      .catch((err) => notes.push(`banner non cambiato (${err.message})`));
  }
  if (me.username !== PROFILE_NAME) {
    await me.edit({ username: PROFILE_NAME })
      .then(() => notes.push('nome'))
      .catch((err) => notes.push(`nome non cambiato (${err.message})`));
  }
  // Nel server conta il soprannome: se ce n'è uno diverso lo allineiamo.
  const member = guild.members.me;
  if (member?.nickname && member.nickname !== PROFILE_NAME) {
    await member.setNickname(PROFILE_NAME, 'Il bot è Sputnik').then(() => notes.push('soprannome')).catch(() => {});
  }
  const owner = await guild.fetchOwner().then((m) => `@${m.user.username}`).catch(() => null);
  const text = description(owner);
  if (owner && done.text !== text) { // senza owner (Discord non risponde) la lasciamo com'è
    await client.application.edit({ description: text })
      .then(() => { done.text = text; notes.push('descrizione'); })
      .catch((err) => notes.push(`descrizione non cambiata (${err.message})`));
  }
  await saveFile('meta/profile-v2', Buffer.from(JSON.stringify(done)));
  if (notes.length) console.log(`🛰️ Profilo del bot: ${notes.join(', ')}`);
  done.notes = notes;
  await saveFile('meta/profile-log', Buffer.from(JSON.stringify({ at: new Date().toISOString(), notes, descrizione: done.text ?? null })));
}

// Per il sito (/sputnik): cosa abbiamo preso da Sputnik Ticket. Sono informazioni
// pubbliche del suo profilo, più l'esito dell'ultimo aggiornamento del nostro.
export async function sputnikReport() {
  const [sputnik, log] = await Promise.all([readJson('meta/sputnik'), readJson('meta/profile-log')]);
  return { sputnik, ultimoAggiornamento: log };
}
export const sputnikImage = (kind) => loadFile(`profilo/sputnik-${kind}`);
