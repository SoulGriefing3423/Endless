import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { caseEmbed } from '../lib/security.js';
import { getJail, release } from '../lib/jail.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Fai uscire un utente dalla prigione')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((o) => o.setName('utente').setDescription('Chi liberare (anche se è uscito dal server)').setRequired(true))
    .addStringOption((o) => o.setName('motivo').setDescription('Perché').setMaxLength(400)),
  async execute(interaction) {
    const user = interaction.options.getUser('utente', true);
    const reason = interaction.options.getString('motivo') ?? 'Nessun motivo indicato';
    await interaction.deferReply();
    if (!(await getJail(user.id))) {
      // Vecchi ban "veri" fatti da altri bot: li togliamo comunque.
      const ban = await interaction.guild.bans.fetch(user.id).catch(() => null);
      if (!ban) return fail(interaction, 'Questo utente non è in prigione.');
      await interaction.guild.members.unban(user.id, `${interaction.user.tag}: ${reason}`);
      return interaction.editReply({ embeds: [caseEmbed({ type: 'unban', user, mod: interaction.user, reason })] });
    }
    await release(interaction.guild, user.id, { mod: interaction.user, reason });
    await interaction.editReply({ embeds: [caseEmbed({ type: 'unban', user, mod: interaction.user, reason })] });
  },
};
