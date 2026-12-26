// /missioni: le tre di oggi, a che punto sei e quante stelle danno.
import { AttachmentBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { missionsImage } from '../lib/missions.js';

export default {
  data: new SlashCommandBuilder().setName('missioni').setDescription('Tre cose da fare oggi in cambio di stelle'),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    return interaction.editReply({ files: [new AttachmentBuilder(await missionsImage(interaction.user.id), { name: 'missioni.png' })] });
  },
};
