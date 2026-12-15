import { EmbedBuilder, Events } from 'discord.js';
import { getSettings } from '../lib/settings.js';
import { logChannel } from '../lib/security.js';
import { e } from '../lib/theme.js';
import { tag } from '../lib/banners.js';

const cut = (text, n = 500) => (text.length > n ? text.slice(0, n) + '…' : text);

export default {
  name: Events.MessageUpdate,
  async execute(before, after) {
    if (!after.inGuild() || after.author?.bot) return;
    if (!getSettings('security').logs.messageEdit) return;
    if (before.partial || before.content === after.content) return;
    const channel = logChannel(after.guild);
    if (!channel || channel.id === after.channelId) return;
    const lines = [
      `${e.matita} **Messaggio modificato** in ${after.channel} ・ [vai](${after.url})`,
      '',
      `${e.stella} Autore: ${after.author}`,
      `${e.reply} **Prima:** ${cut(before.content || '*vuoto*')}`,
      `${e.reply} **Dopo:** ${cut(after.content || '*vuoto*')}`,
    ];
    await channel
      .send({ embeds: [tag(new EmbedBuilder(), 'log').setColor(0x2b2d31).setDescription(lines.join('\n')).setTimestamp()], allowedMentions: { parse: [] } })
      .catch(() => {});
  },
};
