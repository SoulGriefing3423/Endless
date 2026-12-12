import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { createLoginLink } from '../dashboard/server.js';
import { e } from '../lib/theme.js';

export default {
  data: new SlashCommandBuilder()
    .setName('dashboard')
    .setDescription('Apri il pannello web per gestire le impostazioni del bot')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  async execute(interaction) {
    const link = createLoginLink(interaction.user.id);
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x5a63e1).setDescription([
        `# ${e.endless} **Dashboard di Endless**`,
        `${e.reply} Il link è **solo tuo**, vale 10 minuti e si usa una volta.`,
        `${e.reply} Dopo resti dentro per 7 giorni. Non condividerlo con nessuno.`,
      ].join('\n'))],
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Apri la dashboard').setURL(link))],
      flags: MessageFlags.Ephemeral,
    });
  },
};
