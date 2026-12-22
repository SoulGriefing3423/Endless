import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { get } from '../lib/db.js';
import { checkHierarchy, quarantine, quarantineRole, unquarantine } from '../lib/security.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder()
    .setName('quarantena')
    .setDescription('Isola un utente: gli toglie i ruoli e gli dà ❌・Quarantine')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((s) =>
      s.setName('aggiungi').setDescription('Metti un utente in quarantena')
        .addUserOption((o) => o.setName('utente').setDescription('Chi').setRequired(true))
        .addStringOption((o) => o.setName('motivo').setDescription('Perché').setMaxLength(400)),
    )
    .addSubcommand((s) =>
      s.setName('rimuovi').setDescription('Togli la quarantena e restituisci i ruoli')
        .addUserOption((o) => o.setName('utente').setDescription('Chi').setRequired(true)),
    ),
  async execute(interaction) {
    const member = interaction.options.getMember('utente');
    if (!member) return fail(interaction, 'Questo utente non è nel server.');
    const problem = checkHierarchy(interaction.guild, interaction.member, member);
    if (problem) return fail(interaction, problem);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (interaction.options.getSubcommand() === 'aggiungi') {
      const reason = interaction.options.getString('motivo') ?? 'Nessun motivo indicato';
      try {
        const caseId = await quarantine(member, reason, interaction.user);
        return ok(interaction, `${member} è in quarantena (caso **#${caseId}**). I suoi ruoli sono salvati.`);
      } catch (err) {
        return fail(interaction, err.message);
      }
    }
    const saved = await get('SELECT 1 FROM quarantine WHERE user_id = ?', member.id);
    if (!saved && !member.roles.cache.has(quarantineRole(interaction.guild)?.id)) return fail(interaction, 'Questa persona non è in quarantena.');
    await unquarantine(member, interaction.user, 'Quarantena rimossa dallo staff');
    return ok(interaction, `${member} è uscito dalla quarantena${saved ? ' e ha riavuto i suoi ruoli' : ''}.`);
  },
};
