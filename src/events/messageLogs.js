import { EmbedBuilder, Events } from 'discord.js';
import { getSettings } from '../lib/settings.js';
import { logChannel } from '../lib/security.js';
import { e } from '../lib/theme.js';
import { tag } from '../lib/banners.js';

const cut = (text, n = 1000) => (text.length > n ? text.slice(0, n) + '…' : text);

// Registra i messaggi eliminati. Il gemello per le modifiche è in messageEditLogs.js.
export default {
  name: Events.MessageDelete,
  async execute(message) {
    if (!message.inGuild() || message.author?.bot) return;
    if (!getSettings('security').logs.messageDelete) return;
    const channel = logChannel(message.guild);
    if (!channel || channel.id === message.channelId) return;
    const lines = [
      `${e.croce} **Messaggio eliminato** in ${message.channel}`,
      '',
      `${e.stella} Autore: ${message.author ?? 'sconosciuto'}`,
      message.content ? `${e.reply} ${cut(message.content)}` : `${e.reply} *Contenuto non disponibile (messaggio troppo vecchio)*`,
    ];
    if (message.attachments.size) lines.push(`${e.reply} Allegati: ${message.attachments.map((a) => a.name).join(', ')}`);
    await channel
      .send({ embeds: [tag(new EmbedBuilder(), 'log').setColor(0x2b2d31).setDescription(lines.join('\n')).setTimestamp()], allowedMentions: { parse: [] } })
      .catch(() => {});
  },
};
