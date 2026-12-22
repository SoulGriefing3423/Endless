import { MessageFlags, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { all, get, run } from '../lib/db.js';
import { caseEmbed, checkHierarchy, recordAction } from '../lib/security.js';
import { fail, fit, ok } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';
import { getRule, searchRules } from '../lib/rules.js';
import { tag } from '../lib/banners.js';

export default {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Avvertimenti agli utenti')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand((s) =>
      s.setName('aggiungi').setDescription('Dai un avvertimento')
        .addUserOption((o) => o.setName('utente').setDescription('A chi').setRequired(true))
        .addStringOption((o) => o.setName('regola').setDescription('Regola infranta').setAutocomplete(true))
        .addStringOption((o) => o.setName('motivo').setDescription('Perché').setMaxLength(400)),
    )
    .addSubcommand((s) =>
      s.setName('lista').setDescription('Vedi gli avvertimenti e la fedina di un utente')
        .addUserOption((o) => o.setName('utente').setDescription('Di chi').setRequired(true)),
    )
    .addSubcommand((s) =>
      s.setName('rimuovi').setDescription('Annulla un avvertimento')
        .addIntegerOption((o) => o.setName('caso').setDescription('Numero del caso (lo trovi in /warn lista)').setRequired(true)),
    ),

  async autocomplete(interaction) {
    return interaction.respond(searchRules(interaction.options.getFocused()));
  },
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'aggiungi') {
      const member = interaction.options.getMember('utente');
      if (!member) return fail(interaction, 'Questo utente non è nel server.');
      const problem = checkHierarchy(interaction.guild, interaction.member, member);
      if (problem) return fail(interaction, problem);
      const rule = getRule(interaction.options.getString('regola') ?? '');
      const reason = interaction.options.getString('motivo') ?? rule?.title;
      if (!reason) return fail(interaction, 'Scegli una regola o scrivi un motivo.');
      await interaction.deferReply();
      const caseId = await recordAction(interaction.guild, { type: 'warn', user: member.user, mod: interaction.user, reason, rule });
      const total = Number((await get("SELECT COUNT(*) AS n FROM cases WHERE user_id = ? AND type = 'warn' AND active = 1", member.id)).n);
      return interaction.editReply({
        embeds: [caseEmbed({ type: 'warn', user: member.user, mod: interaction.user, reason, caseId, rule, extra: [`${e.attenzione} Avvertimenti attivi: **${total}**`] })],
      });
    }

    if (sub === 'lista') {
      const user = interaction.options.getUser('utente', true);
      const rows = await all('SELECT * FROM cases WHERE user_id = ? ORDER BY id DESC LIMIT 15', user.id);
      const warns = rows.filter((r) => r.type === 'warn' && r.active).length;
      const lines = [`${e.appunti} **Fedina di ${user.username}**`, '', `${e.attenzione} Avvertimenti attivi: **${warns}**`, ''];
      if (!rows.length) lines.push(`${e.verificato} Nessun precedente, utente pulito!`);
      const cases = rows.map((r) => {
        const when = `<t:${Math.floor(r.created_at / 1000)}:d>`;
        const off = r.type === 'warn' && !r.active ? ' ~~annullato~~' : '';
        return `\`#${r.id}\` **${r.type}**${off} ・ ${when} ・ <@${r.mod_id}>\n${e.reply} ${r.reason ?? '—'}`;
      });
      lines.push(fit(cases));
      return interaction.reply({ embeds: [tag(new EmbedBuilder(), 'warn').setColor(0x2b2d31).setThumbnail(user.displayAvatarURL()).setDescription(lines.join('\n'))], flags: MessageFlags.Ephemeral });
    }

    const id = interaction.options.getInteger('caso', true);
    const row = await get("SELECT * FROM cases WHERE id = ? AND type = 'warn'", id);
    if (!row) return fail(interaction, `Non esiste un avvertimento con il numero #${id}.`);
    if (row.user_id === interaction.user.id) return fail(interaction, 'Non puoi annullare un avvertimento dato a te: chiedi a un altro moderatore.');
    if (!row.active) return fail(interaction, `L'avvertimento #${id} era già annullato.`);
    await run('UPDATE cases SET active = 0 WHERE id = ?', id);
    return ok(interaction, `Avvertimento **#${id}** a <@${row.user_id}> annullato.`);
  },
};
