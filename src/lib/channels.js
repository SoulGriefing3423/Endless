import { ChannelType } from 'discord.js';

// Trova un canale di testo per nome, ignorando quelli archiviati
// (es. c'è un "🌐・staff-chat" anche dentro "Archivio 📂").
export function findText(guild, test) {
  const match = typeof test === 'function' ? test : (name) => name.includes(test);
  const texts = guild.channels.cache.filter((c) => c.type === ChannelType.GuildText && match(c.name));
  const archived = (c) => /archivio/i.test(c.parent?.name ?? '');
  return texts.find((c) => !archived(c)) ?? texts.first() ?? null;
}

export const channelUrl = (guild, channel) => `https://discord.com/channels/${guild.id}/${channel.id}`;
