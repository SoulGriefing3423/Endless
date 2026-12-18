// AFK (Endless Plus+): chi ti menziona sa che sei via; quando torni a scrivere si toglie da solo.
import { Events } from 'discord.js';
import { afkOf, clearAfk } from '../lib/perks.js';

const told = new Map(); // canale:utente → quando l'abbiamo detto (una volta al minuto)
const ago = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;

export default {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.guild || message.author.bot || message.webhookId) return;
    // sei tornato: via l'AFK, con una 👋 sul tuo messaggio
    if (afkOf(message.author.id) && Date.now() - afkOf(message.author.id).since > 15_000) {
      await clearAfk(message.author.id).catch(() => {});
      await message.react('👋').catch(() => {});
    }
    const ids = new Set(message.mentions.users.keys());
    if (message.reference?.messageId && message.mentions.repliedUser) ids.add(message.mentions.repliedUser.id);
    const lines = [];
    for (const id of ids) {
      const a = id !== message.author.id && afkOf(id);
      if (!a) continue;
      const key = `${message.channelId}:${id}`;
      if (Date.now() - (told.get(key) ?? 0) < 60_000) continue;
      told.set(key, Date.now());
      const name = message.guild.members.cache.get(id)?.displayName ?? 'Questa persona';
      lines.push(`💤 **${name}** è AFK ${ago(a.since)}${a.text ? `: ${a.text}` : '.'}`);
    }
    if (lines.length) await message.reply({ content: lines.slice(0, 3).join('\n'), allowedMentions: { parse: [], repliedUser: false } }).catch(() => {});
    if (told.size > 500) for (const [k, t] of told) if (Date.now() - t > 60_000) told.delete(k);
  },
};
