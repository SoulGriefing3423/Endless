import {
  ActionRowBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import {
  blockedReason, canDecide, decide, getApplication, questionsFor, roleOf, submitApplication,
} from '../lib/applications.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';

function formModal(key) {
  const r = roleOf(key);
  return new ModalBuilder().setCustomId(`cand:form:${key}`).setTitle(`Candidatura · ${r.name}`.slice(0, 45)).addComponents(questionsFor(key).map((q) => {
    const input = new TextInputBuilder().setCustomId(q.id).setLabel(q.label).setStyle(q.style).setRequired(true).setMaxLength(q.max);
    if (q.placeholder) input.setPlaceholder(q.placeholder.slice(0, 100));
    // risposte lunghe: almeno 10 caratteri, salvo dove basta un numero
    if (q.style === TextInputStyle.Paragraph) input.setMinLength(q.min ?? 10);
    return new ActionRowBuilder().addComponents(input);
  }));
}

export default {
  prefix: 'cand',
  async execute(i, [action, a]) {
    // ── chi si candida ──
    if (action === 'role') {
      const why = await blockedReason(i.member, a, { test: isTester(i.member) });
      if (why) return fail(i, why);
      return i.showModal(formModal(a));
    }
    if (action === 'form') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const test = isTester(i.member);
      const why = await blockedReason(i.member, a, { test });
      if (why) return fail(i, why);
      const answers = Object.fromEntries(questionsFor(a).map((q) => [q.id, i.fields.getTextInputValue(q.id)?.trim() ?? '']));
      await submitApplication(i.member, a, answers, { test });
      return ok(i, `Candidatura come **${roleOf(a).name}** inviata! Lo staff la legge e ti risponde in privato: tieni aperti i messaggi diretti del server.${test ? '\n-# Modalità test: è una prova, nessun ruolo verrà dato.' : ''}`);
    }

    // ── chi decide ──
    const row = await getApplication(Number(a));
    if (!row) return fail(i, 'Candidatura non trovata.');
    if (!canDecide(i.member)) return fail(i, 'Le candidature le decidono lo Staff Manager e i gradi più alti.');
    if (row.status !== 'pending') return fail(i, 'Questa candidatura ha già una risposta.');

    if (action === 'yes') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const res = await decide(i.guild, row, i.member, { accept: true });
      if (res.error) return fail(i, res.error);
      const roles = res.given.length ? ` Ruoli dati: ${res.given.map((r) => `<@&${r.id}>`).join(', ')}.` : row.test ? ' Era una prova: nessun ruolo dato.' : '';
      return ok(i, `Candidatura #${row.id} accettata.${roles}${res.dm ? '' : ' Non ho potuto avvisarlo in privato.'}`);
    }
    if (action === 'no') {
      return i.showModal(new ModalBuilder().setCustomId(`cand:noform:${row.id}`).setTitle('Rifiuta la candidatura').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('motivo').setLabel('Motivo (lo legge in privato)').setStyle(TextInputStyle.Paragraph)
          .setRequired(false).setMaxLength(300).setPlaceholder('Es. risposte troppo brevi, riprova tra qualche settimana')),
      ));
    }
    if (action === 'noform') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const reason = i.fields.getTextInputValue('motivo')?.trim() || null;
      const res = await decide(i.guild, row, i.member, { accept: false, reason });
      if (res.error) return fail(i, res.error);
      return ok(i, `Candidatura #${row.id} rifiutata.${res.dm ? '' : ' Non ho potuto avvisarlo in privato.'}`);
    }
    return fail(i, 'Azione sconosciuta.');
  },
};
