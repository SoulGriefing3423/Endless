// /play: cerca su YouTube (nome o link, anche playlist) e suona nella tua vocale.
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Oops, play } from '../lib/music.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';
import { musicClock } from '../lib/cards.js';

export default {
  data: new SlashCommandBuilder().setName('play').setDescription('Suona una canzone da YouTube nella tua vocale')
    .addStringOption((o) => o.setName('canzone').setDescription('Nome della canzone, link di YouTube (anche una playlist) o di SoundCloud').setRequired(true).setMaxLength(300)),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const r = await play(interaction.member, interaction.options.getString('canzone'), interaction.channel);
      const extra = (r.skipped ? `\n-# ${r.skipped} video saltati (dirette, troppo lunghi o coda piena).` : '')
        + (r.first?.source === 'sc' ? `\n-# YouTube in questo momento blocca il bot: l'ho presa da SoundCloud.` : '');
      if (r.added > 1) return ok(interaction, `Ho messo in coda **${r.added} canzoni**${r.playlist ? ` da **${r.playlist}**` : ''}.${extra}`);
      return ok(interaction, `${r.now ? 'Ora suona' : `In coda (n° ${r.position})`}: **${r.first.title}** · ${musicClock(r.first.duration)}${extra}`);
    } catch (err) {
      if (!(err instanceof Oops)) console.error('/play:', err.message);
      return fail(interaction, err instanceof Oops ? err.message + (err.detail && isTester(interaction.member) ? `\n-# Dettaglio tecnico (lo vedi solo tu): \`${err.detail.replace(/`/g, "'")}\`` : '') : 'Qualcosa è andato storto, riprova.');
    }
  },
};
