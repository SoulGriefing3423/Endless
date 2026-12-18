import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import {
  TYPES, callStaff, callWait, claim, closeTicket, getTicket, isStaff, openTicket, rate, typeOf,
} from '../lib/tickets.js';
import { verifyRequest } from '../lib/partners.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';
import { config } from '../config.js';

const ts = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;
const ephemeral = (content, components = []) => ({ content, components, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
const jump = (guildId, channelId) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`https://discord.com/channels/${guildId}/${channelId}`).setLabel('Vai al ticket'));

function formModal(type) {
  const t = typeOf(type);
  return new ModalBuilder().setCustomId(`ticket:form:${type}`).setTitle(`Ticket · ${t.name}`).addComponents(t.questions.map((q) => {
    const input = new TextInputBuilder().setCustomId(q.id).setLabel(q.label).setStyle(q.style).setRequired(q.required !== false).setMaxLength(q.max);
    if (q.placeholder) input.setPlaceholder(q.placeholder);
    return new ActionRowBuilder().addComponents(input);
  }));
}

async function ownerOrStaff(i, row) {
  if (!row || row.status !== 'open') { await fail(i, 'Questo ticket è già chiuso.'); return false; }
  if (row.user_id === i.user.id || isStaff(i.member, row.type)) return true;
  await fail(i, 'Questo pulsante è per chi ha aperto il ticket e per lo staff.');
  return false;
}

export default {
  prefix: 'ticket',
  async execute(i, [action, a, b]) {
    // ── aprire ──
    if (action === 'open') {
      if (!TYPES[a]) return fail(i, 'Tipo di ticket sconosciuto.');
      return i.showModal(formModal(a));
    }
    if (action === 'form') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const t = typeOf(a);
      const answers = Object.fromEntries(t.questions.map((q) => [q.id, i.fields.getTextInputValue(q.id)?.trim() ?? '']));
      let opened;
      try {
        opened = await openTicket(i.member, a, answers);
      } catch (err) {
        if (err.channelId) return i.editReply({ content: `${e.info} Hai già un ticket **${t.name}** aperto: <#${err.channelId}>`, components: [jump(i.guildId, err.channelId)] });
        throw err;
      }
      const { channel, row } = opened;
      if (t.partner) {
        // la verifica automatica arriva subito sotto il messaggio di apertura
        const { payload } = await verifyRequest(i.guild, {
          invite: answers.descrizione, description: answers.descrizione, // l'invito è dentro la descrizione repId: i.user.id, ticketId: row.id, test: isTester(i.member),
        });
        await channel.send(payload);
      }
      return i.editReply({ content: `${e.verificato} Ticket aperto: ${channel}`, components: [jump(i.guildId, channel.id)] });
    }

    // ── durante ──
    const row = action === 'rate' ? null : await getTicket(a);
    if (action === 'claim') {
      if (!row || row.status !== 'open') return fail(i, 'Questo ticket è già chiuso.');
      if (!isStaff(i.member, row.type)) return fail(i, 'Solo lo staff può prendere in carico un ticket.');
      const now = await claim(row, i.member);
      await i.reply(ephemeral(now ? `${e.scudo} Il ticket ora è tuo.` : `${e.scudo} Hai lasciato il ticket: ora è di nuovo libero.`));
      if (now) await i.channel.send({ content: `-# ${e.scudo} ${i.member} ha preso in carico il ticket.`, allowedMentions: { parse: [] } });
      return;
    }
    if (action === 'call') {
      if (!(await ownerOrStaff(i, row))) return;
      if (isStaff(i.member, row.type)) return fail(i, 'Questo pulsante serve a chi ha aperto il ticket.');
      const wait = callWait(row);
      if (wait.answered) return i.reply(ephemeral(`${e.chat} Lo staff ti ha già risposto: guarda i messaggi sopra.`));
      if (wait.left > 0) return i.reply(ephemeral(`${e.timer} Lo staff è già stato avvisato. Puoi chiamarlo di nuovo ${ts(Date.now() + wait.left)}.`));
      await callStaff(i.guild, row);
      return i.reply(ephemeral(`${e.campanella} Fatto: lo staff è stato chiamato.`));
    }
    if (action === 'close') {
      if (!(await ownerOrStaff(i, row))) return;
      return i.reply(ephemeral(`${e.lucchetto} Vuoi chiudere il ticket **#${row.number}**? Ricevi la trascrizione in privato.`, [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`ticket:confirm:${row.id}`).setLabel('Chiudi').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`ticket:reason:${row.id}`).setLabel('Chiudi con motivo').setStyle(ButtonStyle.Secondary),
      )]));
    }
    if (action === 'confirm') {
      if (!(await ownerOrStaff(i, row))) return;
      await i.update({ content: `${e.lucchetto} Chiusura in corso…`, components: [] });
      await closeTicket(i.guild, row, { by: i.user.id });
      return;
    }
    if (action === 'reason') {
      if (!(await ownerOrStaff(i, row))) return;
      return i.showModal(new ModalBuilder().setCustomId(`ticket:reasonform:${row.id}`).setTitle(`Chiudi il ticket #${row.number}`).addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('motivo').setLabel('Motivo').setStyle(TextInputStyle.Paragraph).setMaxLength(500))));
    }
    if (action === 'reasonform') {
      if (!(await ownerOrStaff(i, row))) return;
      await i.reply(ephemeral(`${e.lucchetto} Chiusura in corso…`));
      await closeTicket(i.guild, row, { by: i.user.id, reason: i.fields.getTextInputValue('motivo') });
      return;
    }

    // ── voto, in privato ──
    if (action === 'rate') {
      const n = Math.min(5, Math.max(1, Number(b)));
      const t = await getTicket(a);
      if (!t) return i.reply(ephemeral('Ticket non trovato.'));
      const res = await rate(i.client, config.guildId, t, i.user.id, n);
      if (res === 'not-yours') return i.reply(ephemeral('Questo voto non è tuo.'));
      if (res === 'already') return i.reply(ephemeral(`Hai già votato questo ticket: ${'⭐'.repeat(t.rating)}`));
      const embed = EmbedBuilder.from(i.message.embeds[0]);
      embed.setDescription(`${embed.data.description.split('\n\n')[0]}\n\n${e.stella} Il tuo voto: **${'⭐'.repeat(n)}** · grazie!`);
      return i.update({ embeds: [embed], components: i.message.components.slice(1) });
    }
  },
};
