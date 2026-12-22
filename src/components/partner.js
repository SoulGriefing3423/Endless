import {
  ActionRowBuilder, ContainerBuilder, MessageFlags, ModalBuilder, PermissionFlagsBits,
  TextDisplayBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import {
  approve, confirmPublished, copyPayload, getPartner, isManager, ourDescription, ourTurnPayload, previewPayloads, publishDescription,
  rawDescription, reject, saveDescription, verificationPayload, verifyRequest,
} from '../lib/partners.js';
import { closeTicket, getTicket } from '../lib/tickets.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
const input = (id, label, style, { value, max, placeholder, required = true } = {}) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required);
  if (max) t.setMaxLength(max);
  if (value) t.setValue(value.slice(0, max ?? 4000));
  if (placeholder) t.setPlaceholder(placeholder);
  return new ActionRowBuilder().addComponents(t);
};

// La scheda di verifica quando è stata decisa: niente più pulsanti.
function decided(color, text) {
  return {
    flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] },
    components: [new ContainerBuilder().setAccentColor(color).addTextDisplayComponents(new TextDisplayBuilder().setContent(text))],
  };
}

const canEdit = (i, row) => row.rep_id === i.user.id || isManager(i.member);

export default {
  prefix: 'partner',
  async execute(i, [action, a]) {
    // ── descrizione di Endless ──
    if (action === 'copy') return i.reply(await copyPayload(i.guild));
    if (action === 'editdesc') {
      if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild)) return fail(i, 'Solo chi gestisce il server può cambiare la descrizione.');
      return i.showModal(new ModalBuilder().setCustomId('partner:descform').setTitle('Descrizione di Endless').addComponents(
        input('testo', 'Testo ({invito} = il nostro link)', TextInputStyle.Paragraph, { value: await rawDescription(), max: 2000 })));
    }
    if (action === 'descform') {
      if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild)) return fail(i, 'Solo chi gestisce il server può cambiare la descrizione.');
      const text = i.fields.getTextInputValue('testo').trim();
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const before = await rawDescription();
      await saveDescription(text);
      const full = await ourDescription(i.guild);
      if (full.length > 2000) {
        await saveDescription(before);
        return fail(i, `Con il link diventa di ${full.length} caratteri: il massimo è 2000.`);
      }
      await publishDescription(i.guild, { force: true });
      return i.editReply(ephemeral(`${e.verificato} Descrizione aggiornata (${full.length}/2000). I prossimi ticket partnership useranno questa.`));
    }

    // ── richiesta fatta dallo staff con /partner nuova ──
    if (action === 'manual') {
      if (!isManager(i.member)) return fail(i, 'Solo i Partner Manager.');
      await i.deferReply();
      const { payload } = await verifyRequest(i.guild, {
        invite: i.fields.getTextInputValue('invito'), description: i.fields.getTextInputValue('descrizione'), repId: a,
      });
      return i.editReply(payload);
    }

    const row = await getPartner(a);
    if (!row) return fail(i, 'Richiesta non trovata.');

    if (action === 'edit') {
      if (!canEdit(i, row)) return fail(i, 'Può cambiarla solo chi ha fatto la richiesta o un Partner Manager.');
      if (row.status !== 'pending') return fail(i, 'Questa richiesta è già stata gestita.');
      return i.showModal(new ModalBuilder().setCustomId(`partner:editform:${row.id}`).setTitle('Richiesta di partnership').addComponents(
        input('descrizione', 'Descrizione del vostro server (con l\'invito)', TextInputStyle.Paragraph, { value: row.description, max: 2000 })));
    }
    if (action === 'editform') {
      if (!canEdit(i, row) || row.status !== 'pending') return fail(i, 'Questa richiesta non si può più cambiare.');
      await i.deferUpdate();
      const { payload } = await verifyRequest(i.guild, {
        rowId: row.id, invite: i.fields.getTextInputValue('descrizione'), description: i.fields.getTextInputValue('descrizione'), test: Boolean(row.test) || (row.rep_id === i.user.id && isTester(i.member)), // una richiesta vera di altri resta vera
      });
      return i.editReply(payload);
    }

    if (action === 'preview') {
      if (!canEdit(i, row)) return fail(i, 'L\'anteprima è per lo staff e per chi ha fatto la richiesta.');
      const [first, ...rest] = previewPayloads(i.guild, row, i.member);
      await i.reply(first);
      for (const p of rest) await i.followUp(p);
      return i.followUp({ content: `-# ${e.info} Anteprima: così uscirà in partnership${row.status === 'pending' ? '' : ' (questa richiesta è già stata gestita)'}.`, flags: MessageFlags.Ephemeral });
    }

    if (action === 'approve') {
      if (!isManager(i.member)) return fail(i, 'Solo un Partner Manager può approvare.');
      await i.deferUpdate();
      const res = await approve(i.guild, row, i.member, i.channel);
      if (res.failed) {
        // nel frattempo qualcosa è cambiato (es. invito scaduto): scheda aggiornata
        await i.editReply(await verificationPayload(i.guild, row, res.result));
        return i.followUp(ephemeral(`${e.attenzione} Il controllo non passa più: guarda la scheda aggiornata.`));
      }
      await i.editReply(decided(0x23a55a, [
        `## ${e.verificato} ${row.test ? '[PROVA] ' : ''}${row.name} · partnership approvata`,
        `Approvata da ${i.member} · livello **${res.row.level}** · [vai al post](${res.url})`,
      ].join('\n')));
      const turn = await ourTurnPayload(i.guild, res.row);
      if (row.rep_id) {
        turn.components.unshift(new TextDisplayBuilder().setContent(`<@${row.rep_id}>`));
        turn.allowedMentions = { users: [row.rep_id] };
      }
      return i.channel.send(turn);
    }

    if (action === 'reject') {
      if (!isManager(i.member)) return fail(i, 'Solo un Partner Manager può rifiutare.');
      if (row.status !== 'pending') return fail(i, 'Questa richiesta è già stata gestita.');
      return i.showModal(new ModalBuilder().setCustomId(`partner:rejectform:${row.id}`).setTitle('Rifiuta la partnership').addComponents(
        input('motivo', 'Motivo (lo legge chi ha chiesto)', TextInputStyle.Paragraph, { max: 500 })));
    }
    if (action === 'rejectform') {
      if (!isManager(i.member) || row.status !== 'pending') return fail(i, 'Questa richiesta è già stata gestita.');
      const reason = i.fields.getTextInputValue('motivo');
      await i.deferUpdate();
      if (!(await reject(i.guild, row, i.member, reason))) return i.followUp(ephemeral(`${e.info} Questa richiesta è già stata gestita da un altro.`));
      await i.editReply(decided(0xf23f43, `## ${e.croce} ${row.name ?? 'Richiesta'} · partnership rifiutata\nDa ${i.member}\n> ${reason.replace(/\n/g, '\n> ')}`));
      return;
    }

    if (action === 'done') {
      if (!canEdit(i, row)) return fail(i, 'Questo pulsante è per chi ha fatto la richiesta.');
      if (row.status !== 'active') return fail(i, 'Questa partnership non è attiva.');
      return i.showModal(new ModalBuilder().setCustomId(`partner:doneform:${row.id}`).setTitle('Dove l\'avete pubblicata?').addComponents(
        input('link', 'Link del messaggio', TextInputStyle.Short, { max: 200, placeholder: 'https://discord.com/channels/…' })));
    }
    if (action === 'doneform') {
      if (!canEdit(i, row) || row.status !== 'active') return fail(i, 'Questa partnership non è attiva.');
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const res = await confirmPublished(i.guild, row, i.fields.getTextInputValue('link'));
      if (res.error) return fail(i, res.error);
      await i.message?.edit(decided(0x5865f2, [
        `## ${e.verificato} Partnership completata`,
        `**${row.name}** ha pubblicato Endless: [vai al messaggio](${res.row.their_link})`,
        `-# ${res.verified ? 'Controllato dal bot: c\'è il nostro invito.' : 'Il bot non è nel vostro server: lo staff darà un\'occhiata al link.'}`,
      ].join('\n'))).catch(() => {});
      await i.editReply(ephemeral(`${e.verificato} Grazie! Tutto fatto${row.ticket_id ? ': il ticket si chiude da solo' : ''}.`));
      const ticket = row.ticket_id ? await getTicket(row.ticket_id) : null;
      if (ticket?.status === 'open') await closeTicket(i.guild, ticket, { reason: `Partnership con ${row.name} completata` });
      return;
    }
    return null;
  },
};
