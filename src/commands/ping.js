import { SlashCommandBuilder } from 'discord.js';
import { embed } from '../lib/theme.js';

export default {
  data: new SlashCommandBuilder().setName('ping').setDescription('Controlla che il bot sia online'),
  async execute(interaction, client) {
    await interaction.reply({
      embeds: [embed().setDescription(`🏓 Pong! Latenza: **${client.ws.ping} ms**`)],
    });
  },
};
