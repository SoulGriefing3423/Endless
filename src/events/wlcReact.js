import { Events } from 'discord.js';
import { getSettings } from '../lib/settings.js';
import { findText } from '../lib/channels.js';

// In "📖・general": chi scrive "wlc" (anche "wlcc", "Wlc!") riceve tre reazioni.
// Le emoji si cercano per nome tra quelle del server; se una manca, c'è quella normale.
const WLC = /(^|[^a-z])wl+c+m?([^a-z]|$)/i;
const generalChannel = (guild) => {
  const id = getSettings('wlc').channel;
  return (id && guild.channels.cache.get(id)) || findText(guild, (n) => /・general$/i.test(n));
};

export default {
  name: Events.MessageCreate,
  async execute(message) {
    const s = getSettings('wlc');
    if (!s.enabled || !message.guild || message.author.bot || message.webhookId) return;
    if (!WLC.test(message.content ?? '')) return;
    if (message.channelId !== generalChannel(message.guild)?.id) return;
    for (const { name, fallback } of s.emojis) {
      const emoji = message.guild.emojis.cache.find((x) => x.name === name);
      await message.react(emoji ?? fallback).catch(() => {});
    }
  },
};
