// Promemoria del bump (al posto di Fibo): quando qualcuno fa /bump con DISBOARD
// il bot lo ringrazia, gli dà qualche stella e dopo 2 ore avvisa il ruolo
// "🎀・ping bump" nel canale "🪄・bump" che si può rifare.
// Lo stato (ultimo bump, promemoria già mandato) sta nel database: i riavvii non lo perdono.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder,
  MessageFlags, TextDisplayBuilder,
} from 'discord.js';
import { claimFile, loadFile, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { verticalCover, COVER_LOOK } from './cards.js';
import { addStars, fmt } from './economy.js';
import { e } from './theme.js';
import { seasonTag } from './season.js';

const cfg = () => getSettings('bump');
const STATE = 'meta/bump';
const COUNTS = 'bump/conteggi.json';
const ORANGE = ['#ffb547', '#e2821b'];
const ts = (ms, s = 't') => `<t:${Math.floor(ms / 1000)}:${s}>`;

export const bumpChannel = (guild) => (cfg().channel && guild.channels.cache.get(cfg().channel)) || findText(guild, (n) => /・bump$/i.test(n)) || findText(guild, 'bump');
export const bumpRole = (guild) => (cfg().role && guild.roles.cache.get(cfg().role)) || guild.roles.cache.find((r) => !r.managed && /ping\s*bump/i.test(r.name)) || null;

const readState = async () => JSON.parse((await loadFile(STATE))?.toString() ?? 'null');
const writeState = (s) => saveFile(STATE, Buffer.from(JSON.stringify(s)));

// DISBOARD risponde a /bump con "Bump done! 👍" (o in italiano "Bump eseguito!").
export function isBumpDone(message) {
  if (message.author?.id !== cfg().disboardId) return false;
  const text = message.embeds.map((x) => `${x.description ?? ''} ${x.title ?? ''}`).join(' ');
  return /bump (done|eseguito|effettuato)|:thumbsup:|👍/i.test(text);
}
const bumperOf = (message) => message.interactionMetadata?.user ?? message.interaction?.user ?? null;

let cover = null; let coverFor = null; // la copertina si rifà quando cambia la stagione
async function reminderPayload(guild) {
  if (coverFor !== seasonTag()) { cover = null; coverFor = seasonTag(); }
  cover ??= await verticalCover({
    kicker: '#Bump', icon: 'clock', mascot: 'telefono', look: COVER_LOOK, colors: ORANGE,
    lines: ['È ora di fare il bump!', 'Scrivi /bump qui sotto'], logo: guild.iconURL({ extension: 'png', size: 256 }),
  });
  const role = bumpRole(guild);
  return {
    flags: MessageFlags.IsComponentsV2,
    components: [
      ...(role ? [new TextDisplayBuilder().setContent(`${role}`)] : []),
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://bump.png')),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`https://disboard.org/server/${guild.id}`).setLabel('Endless su DISBOARD').setEmoji('🪄')),
    ],
    files: [new AttachmentBuilder(cover, { name: 'bump.png' })],
    allowedMentions: { roles: role ? [role.id] : [] },
  };
}

// Qualcuno ha fatto il bump: grazie, stelle, e il promemoria tra 2 ore.
export async function onBump(message) {
  if (!cfg().enabled || !message.guild || !isBumpDone(message)) return null;
  const state = await readState();
  if (state?.message === message.id) return null; // già contato
  const now = message.createdTimestamp || Date.now();
  const user = bumperOf(message);
  const remindAt = now + cfg().cooldownMinutes * 60_000;
  await writeState({ at: now, by: user?.id ?? null, message: message.id, channel: message.channelId, remindAt, reminded: false });
  if (!user) return { remindAt };
  const counts = JSON.parse((await loadFile(COUNTS))?.toString() ?? '{}');
  counts[user.id] = (counts[user.id] ?? 0) + 1;
  await saveFile(COUNTS, Buffer.from(JSON.stringify(counts)));
  const reward = cfg().reward;
  if (reward > 0) await addStars(user.id, reward).catch(() => {});
  const c = new ContainerBuilder().setAccentColor(0xe2821b).addTextDisplayComponents(new TextDisplayBuilder().setContent([
    `## ${e.scintille} Grazie per il bump, ${user}!`,
    `${reward > 0 ? `${e.moneta} **+${fmt(reward)} stelle** · ` : ''}è il tuo **${fmt(counts[user.id])}°** bump.`,
    `-# ${e.campanella} Il prossimo si può fare ${ts(remindAt, 'R')} (alle ${ts(remindAt)}): avviso io chi ha il ping bump.`,
  ].join('\n')));
  await message.channel.send({ flags: MessageFlags.IsComponentsV2, components: [c], allowedMentions: { users: [user.id] } }).catch(() => {});
  return { by: user.id, remindAt };
}

// Ogni 30 secondi: sono passate le 2 ore? Allora il promemoria (una volta sola per bump).
let busy = false;
export async function tickBump(guild, now = Date.now()) {
  if (!cfg().enabled || busy) return null;
  const state = await readState();
  if (!state || state.reminded || now < state.remindAt) return null;
  const channel = bumpChannel(guild);
  if (!channel) return null;
  // durante un aggiornamento girano due copie del bot per pochi secondi: il promemoria lo manda una sola
  if (!(await claimFile(`lock/bump/${state.remindAt}`, Buffer.from(String(now))))) return null;
  busy = true;
  try {
    await writeState({ ...state, reminded: true }); // prima si segna: niente doppioni se il bot riparte
    const msg = await channel.send(await reminderPayload(guild));
    await writeState({ ...state, reminded: true, reminder: msg.id });
    return { reminded: true };
  } finally { busy = false; }
}

// All'avvio, se non si sa niente: cerca l'ultimo bump nel canale (anche quelli fatti con Fibo).
async function recoverState(guild) {
  if (await readState()) return;
  const channel = bumpChannel(guild);
  const page = await channel?.messages.fetch({ limit: 50 }).catch(() => null);
  const last = [...(page?.values() ?? [])].filter(isBumpDone).sort((a, b) => b.createdTimestamp - a.createdTimestamp)[0];
  const at = last?.createdTimestamp ?? 0;
  // niente bump trovato o già scaduto: promemoria subito; se no alla scadenza
  await writeState({ at, by: last ? bumperOf(last)?.id ?? null : null, message: last?.id ?? null, channel: channel?.id ?? null, remindAt: at + cfg().cooldownMinutes * 60_000, reminded: false });
}

export function startBumpTimer(client, guildId) {
  const tick = () => {
    const guild = client.guilds.cache.get(guildId);
    if (guild) tickBump(guild).catch((err) => console.error('Bump:', err.message));
  };
  setTimeout(async () => {
    const guild = client.guilds.cache.get(guildId);
    if (guild && cfg().enabled) await recoverState(guild).catch((err) => console.error('Bump (avvio):', err.message));
    tick();
  }, 20_000);
  return setInterval(tick, 30_000);
}
