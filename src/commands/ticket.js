import { EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { TYPES, closeTicket, isStaff, publishTicketPanel, staffStats, ticketByChannel } from '../lib/tickets.js';
import { fail, ok } from '../lib/commandUtils.js';
import { fmtMs } from '../lib/rules.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';

const USER_PERMS = { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true, EmbedLinks: true };

export default {
  data: new SlashCommandBuilder().setName('ticket').setDescription('Gestione dei ticket (staff)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand((s) => s.setName('aggiungi').setDescription('Aggiunge qualcuno a questo ticket')
      .addUserOption((o) => o.setName('utente').setDescription('Chi aggiungere').setRequired(true)))
    .addSubcommand((s) => s.setName('rimuovi').setDescription('Toglie qualcuno da questo ticket')
      .addUserOption((o) => o.setName('utente').setDescription('Chi togliere').setRequired(true)))
    .addSubcommand((s) => s.setName('chiudi').setDescription('Chiude questo ticket')
      .addStringOption((o) => o.setName('motivo').setDescription('Lo legge chi ha aperto il ticket').setMaxLength(500)))
    .addSubcommand((s) => s.setName('statistiche').setDescription('Ticket gestiti, tempi di risposta e voti dello staff')
      .addIntegerOption((o) => o.setName('giorni').setDescription('Ultimi quanti giorni (di base 30)').setMinValue(1).setMaxValue(365)))
    .addSubcommand((s) => s.setName('pannello').setDescription('Ripubblica il pannello dei ticket')),

  async execute(i) {
    const sub = i.options.getSubcommand();

    if (sub === 'statistiche') {
      const days = i.options.getInteger('giorni') ?? 30;
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const s = await staffStats(days);
      const types = s.byType.map(([k, n]) => `${e[TYPES[k].icon]} ${TYPES[k].name} **${n}**`).join(' · ');
      const staff = s.staff.slice(0, 10).map((x, n) => `**${n + 1}.** <@${x.id}> · ${x.handled} ticket${x.firstN ? ` · risponde in ${fmtMs(x.firstSum / x.firstN)}` : ''}${x.rateN ? ` · ${(x.rateSum / x.rateN).toFixed(1)} ⭐` : ''}`);
      return i.editReply({
        embeds: [tag(new EmbedBuilder(), 'ticket').setColor(0xe2821b).setDescription([
          `### ${e.classifica} Ticket degli ultimi ${days} giorni`,
          `${e.ticket} **${s.total}** aperti · **${s.open}** ancora aperti`,
          types,
          `${e.timer} Prima risposta in media: **${s.avgFirst ? fmtMs(s.avgFirst) : '—'}**`,
          `${e.stella} Voto medio: **${s.avgRating ? `${s.avgRating.toFixed(1)} / 5` : '—'}**`,
          '',
          `### ${e.scudo} Staff`,
          ...(staff.length ? staff : ['-# Nessun ticket gestito in questo periodo.']),
        ].join('\n'))],
      });
    }

    if (sub === 'pannello') {
      if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild)) return fail(i, 'Serve il permesso Gestire il server.');
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const r = await publishTicketPanel(i.guild, { force: true });
      return r.skipped ? fail(i, `Pannello non pubblicato: ${r.skipped}`) : ok(i, `Pannello dei ticket pubblicato in #${r.channel}.`);
    }

    const row = await ticketByChannel(i.channelId);
    if (!row) return fail(i, 'Questo comando va usato dentro un ticket.');
    if (!isStaff(i.member, row.type)) return fail(i, 'Solo lo staff.');

    if (sub === 'aggiungi' || sub === 'rimuovi') {
      const user = i.options.getUser('utente');
      if (user.id === row.user_id && sub === 'rimuovi') return fail(i, 'Non puoi togliere chi ha aperto il ticket.');
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      if (sub === 'aggiungi') await i.channel.permissionOverwrites.edit(user.id, USER_PERMS, { reason: `Aggiunto al ticket da ${i.user.username}` });
      else await i.channel.permissionOverwrites.delete(user.id, `Tolto dal ticket da ${i.user.username}`);
      await i.channel.send({ content: `${sub === 'aggiungi' ? e.verificato : e.croce} ${user} ${sub === 'aggiungi' ? 'aggiunto al' : 'tolto dal'} ticket da ${i.member}.`, allowedMentions: { users: sub === 'aggiungi' ? [user.id] : [] } });
      return ok(i, `Fatto: ${user} ${sub === 'aggiungi' ? 'ora vede' : 'non vede più'} questo ticket.`);
    }

    if (sub === 'chiudi') {
      await i.reply({ content: `${e.lucchetto} Chiusura in corso…`, flags: MessageFlags.Ephemeral });
      await closeTicket(i.guild, row, { by: i.user.id, reason: i.options.getString('motivo') });
    }
  },
};
