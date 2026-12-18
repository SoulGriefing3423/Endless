// Pulsanti della scheda "In riproduzione".
import { AttachmentBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags } from 'discord.js';
import { controlError, cycleLoop, protectedBy, queueCard, sessionOf, shuffle, skip, stop, togglePause } from '../lib/music.js';
import { e } from '../lib/theme.js';

const say = (i, text) => i.reply({ content: text, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

export default {
  prefix: 'music',
  async execute(i, [action]) {
    const s = sessionOf(i.guildId);
    const err = controlError(i.member, s);
    if (err) return say(i, `${e.attenzione} ${err}`);
    const dj = (action === 'skip' || action === 'stop') && protectedBy(i.member, s);
    if (dj) return say(i, `🎧 ${dj}`);
    if (action === 'queue') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const img = await queueCard(s);
      return i.editReply({
        flags: MessageFlags.IsComponentsV2,
        components: [new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://coda.png'))],
        files: [new AttachmentBuilder(img, { name: 'coda.png' })],
      });
    }
    await i.deferUpdate();
    if (action === 'pause') await togglePause(s);
    else if (action === 'skip') skip(s);
    else if (action === 'stop') await stop(s, i.member.displayName);
    else if (action === 'loop') await cycleLoop(s);
    else if (action === 'shuffle') await shuffle(s);
  },
};
