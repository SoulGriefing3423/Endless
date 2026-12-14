import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MessageFlags, PermissionFlagsBits,
  SectionBuilder, SlashCommandBuilder, TextDisplayBuilder, ThumbnailBuilder,
} from 'discord.js';
import { createLoginLink } from '../dashboard/server.js';

export default {
  data: new SlashCommandBuilder()
    .setName('dashboard')
    .setDescription('Apri il pannello web per gestire le impostazioni del bot')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  async execute(interaction) {
    const link = createLoginLink(interaction.user.id);
    const text = new TextDisplayBuilder().setContent([
      '### La tua dashboard',
      'Sicurezza, prigione, benvenuti e casi in un unico posto.',
      '-# Il link è solo tuo e vale 10 minuti. Dopo resti dentro per 7 giorni.',
    ].join('\n'));
    const icon = interaction.guild.iconURL({ size: 256 });
    const top = icon
      ? new SectionBuilder().addTextDisplayComponents(text).setThumbnailAccessory(new ThumbnailBuilder().setURL(icon))
      : text;
    const box = new ContainerBuilder().setAccentColor(0x5865f2);
    if (icon) box.addSectionComponents(top);
    else box.addTextDisplayComponents(top);
    box.addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Apri la dashboard').setURL(link),
    ));
    return interaction.reply({ components: [box], flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
  },
};
