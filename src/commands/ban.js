import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { caseEmbed, checkHierarchy, recordAction } from '../lib/security.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Banna un utente dal server')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((o) => o.setName('utente').setDescription('Chi bannare').setRequired(true))
    .addStringOption((o) => o.setName('motivo').setDescription('Perché').setMaxLength(400))
    .addIntegerOption((o) =>
      o.setName('elimina_messaggi').setDescription('Elimina i suoi messaggi degli ultimi giorni').setMinValue(0).setMaxValue(7),
    ),
  async execute(interaction) {
    const user = interaction.options.getUser('utente', true);
    const reason = interaction.options.getString('motivo') ?? 'Nessun motivo indicato';
    const days = interaction.options.getInteger('elimina_messaggi') ?? 0;
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    const problem = checkHierarchy(interaction.guild, interaction.member, member);
    if (problem) return fail(interaction, problem);

    await interaction.deferReply();
    // Prima il messaggio privato (dopo il ban non si può più), poi il ban.
    const caseId = await recordAction(interaction.guild, { type: 'ban', user, mod: interaction.user, reason });
    await interaction.guild.members.ban(user.id, { reason: `${interaction.user.tag}: ${reason}`, deleteMessageSeconds: days * 86400 });
    await interaction.editReply({ embeds: [caseEmbed({ type: 'ban', user, mod: interaction.user, reason, caseId })] });
  },
};
