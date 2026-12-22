// Il pulsante "La mia posizione" sotto la classifica settimanale.
import { MessageFlags } from 'discord.js';
import { weekBoard } from '../commands/classifica.js';

export default {
  prefix: 'classifica',
  async execute(interaction, [action]) {
    if (action !== 'me') return;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply({ ...(await weekBoard(interaction)), allowedMentions: { parse: [] } });
  },
};
