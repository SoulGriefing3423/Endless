import {
  ActionRowBuilder, EmbedBuilder, MessageFlags, ModalBuilder, SlashCommandBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { all, get } from '../lib/db.js';
import {
  checkPartners, copyPayload, inspectInvite, inviteCode, isManager, managerStats, publishDescription, publishRequirements,
  removePartner, updateInvite,
} from '../lib/partners.js';
import { fail, fit, ok } from '../lib/commandUtils.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';

const fmt = (n) => Number(n ?? 0).toLocaleString('it-IT');
const day = (ms) => `<t:${Math.floor(ms / 1000)}:d>`;

export default {
  data: new SlashCommandBuilder().setName('partner').setDescription('Partnership tra server')
    .addSubcommand((s) => s.setName('invito').setDescription('Siete partner? Cambiate l\'invito del vostro server')
      .addStringOption((o) => o.setName('link').setDescription('Il nuovo invito (permanente)').setRequired(true).setMaxLength(120)))
    .addSubcommand((s) => s.setName('descrizione').setDescription('La descrizione di Endless, pronta da copiare'))
    .addSubcommand((s) => s.setName('nuova').setDescription('Partnership fatta fuori dai ticket (Partner Manager)')
      .addUserOption((o) => o.setName('referente').setDescription('Chi rappresenta l\'altro server').setRequired(true)))
    .addSubcommand((s) => s.setName('lista').setDescription('Le partnership attive (Partner Manager)'))
    .addSubcommand((s) => s.setName('rimuovi').setDescription('Toglie una partnership e il suo post (Partner Manager)')
      .addStringOption((o) => o.setName('server').setDescription('Quale').setRequired(true).setAutocomplete(true))
      .addStringOption((o) => o.setName('motivo').setDescription('Perché').setRequired(true).setMaxLength(300)))
    .addSubcommand((s) => s.setName('controlla').setDescription('Ricontrolla adesso tutti gli inviti (Partner Manager)'))
    .addSubcommand((s) => s.setName('classifica').setDescription('Partnership fatte da ogni Partner Manager'))
    .addSubcommand((s) => s.setName('pannelli').setDescription('Ripubblica requisiti e descrizione (Partner Manager)')),

  async autocomplete(i) {
    const q = i.options.getFocused().toLowerCase();
    const rows = await all("SELECT id, name, members FROM partners WHERE status = 'active' AND test = 0 ORDER BY name");
    await i.respond(rows.filter((r) => (r.name ?? '').toLowerCase().includes(q)).slice(0, 25)
      .map((r) => ({ name: `${r.name} · ${fmt(r.members)} membri`.slice(0, 100), value: String(r.id) })));
  },

  async execute(i) {
    const sub = i.options.getSubcommand();

    if (sub === 'descrizione') return i.reply(await copyPayload(i.guild));

    if (sub === 'invito') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const link = i.options.getString('link');
      const code = inviteCode(link);
      const info = code ? await inspectInvite(i.client, code) : null;
      if (!info || info.error) return fail(i, 'Quell\'invito non funziona.');
      const row = await get("SELECT * FROM partners WHERE guild_id = ? AND status = 'active' ORDER BY accepted_at DESC LIMIT 1", info.guildId);
      if (!row) return fail(i, `**${info.name}** non è partner di Endless.`);
      if (row.rep_id !== i.user.id && !isManager(i.member)) return fail(i, 'Può cambiarlo solo il referente della partnership.');
      const res = await updateInvite(i.guild, row, link);
      if (res.error) return fail(i, res.error);
      return ok(i, `Invito di **${row.name}** aggiornato, anche nel post delle partnership.`);
    }

    if (!isManager(i.member)) return fail(i, 'Questo comando è per i Partner Manager.');

    if (sub === 'nuova') {
      const rep = i.options.getUser('referente');
      return i.showModal(new ModalBuilder().setCustomId(`partner:manual:${rep.id}`).setTitle('Nuova partnership').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('invito').setLabel('Invito del loro server (permanente)').setStyle(TextInputStyle.Short).setMaxLength(120)),
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('descrizione').setLabel('Loro descrizione (con l\'invito)').setStyle(TextInputStyle.Paragraph).setMaxLength(2000)),
      ));
    }

    if (sub === 'lista') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const rows = await all("SELECT * FROM partners WHERE status = 'active' AND test = 0 ORDER BY members DESC");
      const lines = rows.map((r) => `${r.broken_since ? e.attenzione : r.level === 2 ? e.corona : e.stella} **${r.name}** · ${fmt(r.members)} membri · dal ${day(r.accepted_at)} · <@${r.manager_id}>`);
      return i.editReply({
        allowedMentions: { parse: [] },
        embeds: [tag(new EmbedBuilder(), 'partner').setColor(0x159b74).setDescription([
          `### ${e.partner} ${rows.length} partnership attive`,
          fit(lines, 3800, (n) => `-# …e altre ${n}`) || '-# Nessuna partnership attiva.',
          ...(rows.some((r) => r.broken_since) ? ['', `-# ${e.attenzione} = invito rotto, in attesa di quello nuovo`] : []),
        ].join('\n'))],
      });
    }

    if (sub === 'rimuovi') {
      const row = await get("SELECT * FROM partners WHERE id = ? AND status = 'active'", Number(i.options.getString('server')) || 0);
      if (!row) return fail(i, 'Partnership non trovata: scegli dall\'elenco.');
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await removePartner(i.guild, row, { by: i.user.id, reason: i.options.getString('motivo') });
      return ok(i, `Partnership con **${row.name}** tolta, post compreso.`);
    }

    if (sub === 'controlla') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const r = await checkPartners(i.guild, { force: true });
      return ok(i, `Controllati **${r.checked}** inviti: ${r.broken} non funzionano, ${r.fixed} di nuovo a posto, ${r.removed} partnership tolte.`);
    }

    if (sub === 'classifica') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const s = await managerStats(30);
      const lines = s.managers.slice(0, 10).map((m, n) => `**${n + 1}.** <@${m.id}> · **${m.recent}** nel mese · ${m.week} in settimana · ${m.total} in tutto`);
      return i.editReply({
        allowedMentions: { parse: [] },
        embeds: [tag(new EmbedBuilder(), 'partner').setColor(0x159b74).setDescription([
          `### ${e.trofeo} Partner Manager`,
          `${e.partner} **${s.active}** partnership attive`,
          '',
          ...(lines.length ? lines : ['-# Ancora nessuna partnership fatta col bot.']),
        ].join('\n'))],
      });
    }

    if (sub === 'pannelli') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const a = await publishRequirements(i.guild, { force: true });
      const b = await publishDescription(i.guild, { force: true });
      return ok(i, `Requisiti: ${a.skipped ?? `in #${a.channel}`} · Descrizione: ${b.skipped ?? `in #${b.channel}`}`);
    }
  },
};
