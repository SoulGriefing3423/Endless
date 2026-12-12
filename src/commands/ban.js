import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { caseEmbed, checkHierarchy } from '../lib/security.js';
import { jail } from '../lib/jail.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

const DURATE = [
  ['1 ora', 3_600_000], ['6 ore', 21_600_000], ['1 giorno', 86_400_000], ['3 giorni', 259_200_000],
  ['1 settimana', 604_800_000], ['2 settimane', 1_209_600_000], ['1 mese', 2_592_000_000], ['Permanente', 0],
];

// Nessun ban vero: l'utente finisce in prigione e vede solo quel canale.
export default {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Manda un utente in prigione')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((o) => o.setName('utente').setDescription('Chi mandare in prigione').setRequired(true))
    .addIntegerOption((o) => o.setName('durata').setDescription('Per quanto tempo').setRequired(true)
      .addChoices(...DURATE.map(([name, value]) => ({ name, value }))))
    .addStringOption((o) => o.setName('motivo').setDescription('Perché (lo vedrà nella prigione)').setMaxLength(400)),
  async execute(interaction) {
    const user = interaction.options.getUser('utente', true);
    const duration = interaction.options.getInteger('durata', true) || null;
    const reason = interaction.options.getString('motivo') ?? 'Nessun motivo indicato';
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member) return fail(interaction, 'Questo utente non è nel server.');
    const problem = checkHierarchy(interaction.guild, interaction.member, member);
    if (problem) return fail(interaction, problem);

    await interaction.deferReply();
    try {
      const { caseId, expires } = await jail(member, { reason, duration, mod: interaction.user });
      const end = expires ? `<t:${Math.floor(expires / 1000)}:f> (<t:${Math.floor(expires / 1000)}:R>)` : '**Permanente**';
      await interaction.editReply({ embeds: [caseEmbed({ type: 'ban', user, mod: interaction.user, reason, duration, caseId, extra: [`${e.reply} Fine: ${end}`] })] });
    } catch (err) {
      return fail(interaction, err.message);
    }
  },
};
