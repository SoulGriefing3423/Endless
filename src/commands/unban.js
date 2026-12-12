import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { caseEmbed, recordAction } from '../lib/security.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Rimuovi il ban a un utente')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((o) => o.setName('id').setDescription('ID dell\'utente bannato').setRequired(true))
    .addStringOption((o) => o.setName('motivo').setDescription('Perché').setMaxLength(400)),
  async execute(interaction) {
    const id = interaction.options.getString('id', true).replace(/\D/g, '');
    const reason = interaction.options.getString('motivo') ?? 'Nessun motivo indicato';
    const ban = await interaction.guild.bans.fetch(id).catch(() => null);
    if (!ban) return fail(interaction, 'Questo utente non risulta bannato.');
    await interaction.deferReply();
    await interaction.guild.members.unban(id, `${interaction.user.tag}: ${reason}`);
    const caseId = await recordAction(interaction.guild, { type: 'unban', user: ban.user, mod: interaction.user, reason, dm: false });
    await interaction.editReply({ embeds: [caseEmbed({ type: 'unban', user: ban.user, mod: interaction.user, reason, caseId })] });
  },
};
