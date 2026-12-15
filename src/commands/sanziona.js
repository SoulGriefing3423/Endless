import { EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { checkHierarchy } from '../lib/security.js';
import { getRule, searchRules, stepText, RECIDIVA_GIORNI } from '../lib/rules.js';
import { sanction } from '../lib/sanction.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';
import { tag } from '../lib/banners.js';

const COLORS = { warn: 0xf9c23c, mute: 0xf28b2c, ban: 0xe4293e };

export default {
  data: new SlashCommandBuilder()
    .setName('sanziona')
    .setDescription('Punisci secondo il regolamento: la sanzione la decide il bot (con le recidive)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('utente').setDescription('Chi ha infranto la regola').setRequired(true))
    .addStringOption((o) => o.setName('regola').setDescription('Quale regola (scrivi il numero o una parola)').setRequired(true).setAutocomplete(true))
    .addStringOption((o) => o.setName('nota').setDescription('Dettagli (es. cosa ha scritto)').setMaxLength(300)),

  async autocomplete(interaction) {
    return interaction.respond(searchRules(interaction.options.getFocused()));
  },

  async execute(interaction) {
    const rule = getRule(interaction.options.getString('regola', true));
    if (!rule) return fail(interaction, 'Regola non trovata: scegline una dalla lista.');
    const member = interaction.options.getMember('utente');
    if (!member) return fail(interaction, 'Questo utente non è nel server.');
    const problem = checkHierarchy(interaction.guild, interaction.member, member);
    if (problem) return fail(interaction, problem);

    await interaction.deferReply();
    const { step, offense, caseId, expires } = await sanction({
      guild: interaction.guild, member, rule, mod: interaction.user, modMember: interaction.member,
      note: interaction.options.getString('nota'),
    });
    const next = rule.steps[Math.min(offense, rule.steps.length - 1)];
    const lines = [
      `${e[{ ban: 'ban', mute: 'mute', warn: 'attenzione' }[step.type]]} **${stepText(step)}** a ${member}`,
      '',
      `${e.regole} Regola **${rule.code} · ${rule.title}**`,
      `${e.reply} ${offense}ª infrazione negli ultimi ${RECIDIVA_GIORNI} giorni`,
    ];
    if (interaction.options.getString('nota')) lines.push(`${e.reply} Nota: ${interaction.options.getString('nota')}`);
    if (expires) lines.push(`${e.calendario} Fine: <t:${Math.floor(expires / 1000)}:R>`);
    lines.push(`${e.arrow} La prossima volta: **${stepText(next)}**`);
    return interaction.editReply({
      embeds: [tag(new EmbedBuilder(), step.type).setColor(COLORS[step.type]).setDescription(lines.join('\n')).setFooter({ text: `Endless ・ Caso #${caseId}` }).setTimestamp()],
      allowedMentions: { parse: [] },
    });
  },
};
