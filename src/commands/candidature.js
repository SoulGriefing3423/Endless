import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import {
  ROLES, canDecide, guildRole, openRoles, pendingApplications, publishApplicationsPanel,
} from '../lib/applications.js';
import { updateSettings } from '../lib/settings.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('candidature').setDescription('Candidature per lo staff (Staff Manager)')
    .addSubcommand((s) => s.setName('ruolo').setDescription('Apre o chiude le candidature per un ruolo')
      .addStringOption((o) => o.setName('ruolo').setDescription('Quale ruolo').setRequired(true)
        .addChoices(...Object.entries(ROLES).map(([value, r]) => ({ name: r.name, value }))))
      .addBooleanOption((o) => o.setName('aperte').setDescription('Sì = si può candidare, No = chiuse').setRequired(true)))
    .addSubcommand((s) => s.setName('attesa').setDescription('Le candidature che aspettano una risposta')),

  async execute(i) {
    if (!canDecide(i.member)) return fail(i, 'Questo comando è per lo Staff Manager e i gradi più alti.');
    const sub = i.options.getSubcommand();

    if (sub === 'attesa') {
      const rows = await pendingApplications();
      const lines = rows.slice(0, 25).map((r) => `${ROLES[r.role]?.emoji ?? '📝'} **#${r.id}** · <@${r.user_id}> · ${ROLES[r.role]?.name ?? r.role} · <t:${Math.floor(r.created_at / 1000)}:R>${r.message_id ? ` · https://discord.com/channels/${i.guildId}/${r.channel_id}/${r.message_id}` : ''}`);
      return i.reply({ flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] }, content: lines.length ? lines.join('\n') : 'Nessuna candidatura in attesa.' });
    }

    const key = i.options.getString('ruolo');
    const open = i.options.getBoolean('aperte');
    if (open && !guildRole(i.guild, key)) return fail(i, `Nel server non c'è il ruolo ${ROLES[key].name}: crealo prima.`);
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    updateSettings('applications', (v) => { v.closed = open ? v.closed.filter((k) => k !== key) : [...new Set([...v.closed, key])]; });
    const res = await publishApplicationsPanel(i.guild).catch((err) => ({ skipped: err.message }));
    const now = openRoles(i.guild).map((k) => ROLES[k].name).join(', ') || 'nessuno';
    return ok(i, `Candidature per **${ROLES[key].name}** ${open ? 'aperte' : 'chiuse'}. Ora aperte: ${now}.${res.published ? ' Il pannello è aggiornato.' : ''}`);
  },
};
