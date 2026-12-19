// Vocale "›› Membri 273": il numero nel nome segue da solo i membri del server.
// Discord lascia rinominare un canale solo 2 volte ogni 10 minuti: il bot
// aspetta almeno 6 minuti tra un cambio e l'altro e cambia solo se il numero è diverso.
import { ChannelType } from 'discord.js';
import { getSettings, updateSettings } from './settings.js';

const GAP = 6 * 60_000;
const RE = /membri\D*\d[\d.,]*/i;
let last = 0;
let timer = null;

export function counterChannel(guild) {
  const id = getSettings('memberCount').channel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return saved;
  const found = guild.channels.cache.find((c) => [ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(c.type) && RE.test(c.name));
  if (found) updateSettings('memberCount', (v) => { v.channel = found.id; });
  return found ?? null;
}

// Il nome con il numero nuovo: si cambia solo il numero, il resto resta com'è.
export const countName = (name, n) => name.replace(/(membri\D*)\d[\d.,]*/i, `$1${n}`);

async function update(guild) {
  timer = null;
  const channel = counterChannel(guild);
  if (!channel) return null;
  const name = countName(channel.name, guild.memberCount);
  if (name === channel.name) return null;
  last = Date.now();
  await channel.setName(name, 'Numero dei membri aggiornato');
  return name;
}

// Da chiamare all'avvio e a ogni entrata/uscita: un cambio solo per finestra.
export function scheduleMemberCount(guild) {
  if (timer) return;
  const wait = Math.max(0, last + GAP - Date.now()) + 3000;
  timer = setTimeout(() => update(guild).catch((err) => console.error('Vocale membri:', err.message)), wait);
  timer.unref?.();
}
