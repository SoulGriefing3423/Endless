import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { caseEmbed, checkHierarchy, recordAction } from '../lib/security.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Espelli un utente dal server')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((o) => o.setName('utente').setDescription('Chi espellere').setRequired(true))
    .addStringOption((o) => o.setName('motivo').setDescription('Perché').setMaxLength(400)),
  async execute(interaction) {
    const member = interaction.options.getMember('utente');
    if (!member) return fail(interaction, 'Questo utente non è nel server.');
    const reason = interaction.options.getString('motivo') ?? 'Nessun motivo indicato';
    const problem = checkHierarchy(interaction.guild, interaction.member, member);
    if (problem) return fail(interaction, problem);

    await interaction.deferReply();
    const caseId = await recordAction(interaction.guild, { type: 'kick', user: member.user, mod: interaction.user, reason });
    await member.kick(`${interaction.user.tag}: ${reason}`);
    await interaction.editReply({ embeds: [caseEmbed({ type: 'kick', user: member.user, mod: interaction.user, reason, caseId })] });
  },
};
