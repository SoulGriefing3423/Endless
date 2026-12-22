import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { caseEmbed, checkHierarchy, recordAction } from '../lib/security.js';
import { DURATIONS, fail } from '../lib/commandUtils.js';
import { getRule, searchRules } from '../lib/rules.js';

export default {
  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Muta un utente per un po\' (timeout di Discord)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand((s) =>
      s.setName('aggiungi').setDescription('Muta un utente')
        .addUserOption((o) => o.setName('utente').setDescription('Chi mutare').setRequired(true))
        .addIntegerOption((o) => o.setName('durata').setDescription('Per quanto').setRequired(true).addChoices(...DURATIONS))
        .addStringOption((o) => o.setName('regola').setDescription('Regola infranta').setAutocomplete(true))
        .addStringOption((o) => o.setName('motivo').setDescription('Perché').setMaxLength(400)),
    )
    .addSubcommand((s) =>
      s.setName('rimuovi').setDescription('Togli il mute a un utente')
        .addUserOption((o) => o.setName('utente').setDescription('A chi').setRequired(true))
        .addStringOption((o) => o.setName('motivo').setDescription('Perché').setMaxLength(400)),
    ),

  async autocomplete(interaction) {
    return interaction.respond(searchRules(interaction.options.getFocused()));
  },
  async execute(interaction) {
    const member = interaction.options.getMember('utente');
    if (!member) return fail(interaction, 'Questo utente non è nel server.');
    const problem = checkHierarchy(interaction.guild, interaction.member, member);
    if (problem) return fail(interaction, problem);
    if (interaction.options.getSubcommand() === 'aggiungi' && !member.moderatable) return fail(interaction, 'Non posso mutare questa persona: ha un ruolo da amministratore o più alto del mio.');
    const rule = interaction.options.getSubcommand() === 'aggiungi' ? getRule(interaction.options.getString('regola') ?? '') : null;
    const reason = interaction.options.getString('motivo') ?? rule?.title ?? 'Nessun motivo indicato';
    const sub = interaction.options.getSubcommand();

    await interaction.deferReply();
    if (sub === 'aggiungi') {
      const duration = interaction.options.getInteger('durata', true);
      await member.timeout(duration, `${interaction.user.tag}: ${reason}`);
      const caseId = await recordAction(interaction.guild, { type: 'timeout', user: member.user, mod: interaction.user, reason, duration, rule });
      return interaction.editReply({ embeds: [caseEmbed({ type: 'timeout', user: member.user, mod: interaction.user, reason, duration, caseId, rule })] });
    }
    if (!member.isCommunicationDisabled()) return fail(interaction, 'Questo utente non è mutato.');
    await member.timeout(null, `${interaction.user.tag}: ${reason}`);
    const caseId = await recordAction(interaction.guild, { type: 'untimeout', user: member.user, mod: interaction.user, reason });
    return interaction.editReply({ embeds: [caseEmbed({ type: 'untimeout', user: member.user, mod: interaction.user, reason, caseId })] });
  },
};
