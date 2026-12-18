// /stop: ferma la musica, svuota la coda e il bot esce dalla vocale.
import { SlashCommandBuilder } from 'discord.js';
import { controlError, protectedBy, sessionOf, stop } from '../lib/music.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('stop').setDescription('Ferma la musica e fa uscire il bot dalla vocale'),
  async execute(interaction) {
    const s = sessionOf(interaction.guildId);
    const err = controlError(interaction.member, s) ?? protectedBy(interaction.member, s);
    if (err) return fail(interaction, err);
    await interaction.deferReply({ flags: 64 });
    await stop(s, interaction.member.displayName);
    return ok(interaction, 'Musica fermata.');
  },
};
