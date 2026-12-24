// "Avvisami in privato": ognuno lo accende e lo spegne; l'owner manda l'avviso con /avviso.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } from 'discord.js';
import { alertPayload, countAlerts, sendAlert, turnOff, turnOn, wantsAlerts } from '../lib/alerts.js';
import { sendLog } from '../lib/security.js';
import { isTrusted } from '../lib/ownerOnly.js';
import { fail, ok } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

const drafts = new Map(); // chi scrive → testo, finché non lo manda (il testo è troppo lungo per stare nel pulsante)
const confirm = () => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('alert:send').setLabel('Manda').setStyle(ButtonStyle.Success).setEmoji('📨'),
  new ButtonBuilder().setCustomId('alert:drop').setLabel('Annulla').setStyle(ButtonStyle.Secondary));

export default {
  prefix: 'alert',
  async execute(i, [action]) {
    if (action === 'toggle') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      if (await wantsAlerts(i.user.id)) {
        await turnOff(i.user.id);
        return i.editReply({ content: '🔕 Avvisi in privato **spenti**: il bot non ti scrive più per gli eventi. Premi di nuovo per riaccenderli.' });
      }
      const r = await turnOn(i.user, i.guild);
      if (r.closed) return i.editReply({ content: `${e.attenzione} Hai i messaggi privati chiusi, quindi non posso scriverti. Aprili in **Impostazioni privacy** del server (tieni premuto o tasto destro sul nome del server) e premi di nuovo.` });
      return i.editReply({ content: `${e.campanella} Fatto! Ti ho scritto in privato: riceverai solo gli avvisi importanti. Premi di nuovo per spegnerli.` });
    }
    // dal messaggio privato
    if (action === 'off') {
      await i.deferUpdate();
      await turnOff(i.user.id);
      await i.editReply({ components: [] });
      return i.followUp({ content: '🔕 Fatto: non ti scrivo più per gli eventi. Per riaccendere gli avvisi usa il pulsante **Avvisami in privato** nel server.' });
    }

    // ── per l'owner: scrivere e mandare l'avviso ──
    if (!isTrusted(i)) return fail(i, 'Solo il proprietario del server può mandare avvisi in privato.');
    if (action === 'form') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const text = i.fields.getTextInputValue('testo').trim();
      if (!text) return fail(i, 'Scrivi un testo.');
      const n = await countAlerts();
      if (!n) return fail(i, 'Nessuno ha ancora acceso gli avvisi in privato.');
      drafts.set(i.user.id, text);
      const { content } = alertPayload(i.guild, text);
      return i.editReply({ content: `Lo ${n === 1 ? 'riceve **1 persona**' : `ricevono **${n} persone**`}. Ecco come arriva:\n\n${content}`, components: [confirm()], allowedMentions: { parse: [] } });
    }
    if (action === 'drop') { drafts.delete(i.user.id); return i.update({ content: 'Avviso annullato: non ho mandato niente.', components: [] }); }
    if (action === 'send') {
      const text = drafts.get(i.user.id);
      if (!text) return i.update({ content: 'Il bot si è riavviato e il testo è andato perso: riscrivilo con `/avviso`.', components: [] });
      drafts.delete(i.user.id);
      await i.update({ content: '📨 Lo sto mandando, una persona alla volta…', components: [], allowedMentions: { parse: [] } });
      const r = await sendAlert(i.guild, text);
      const lines = [
        `Avviso mandato a **${r.sent}** ${r.sent === 1 ? 'persona' : 'persone'}.`,
        r.closed ? `**${r.closed}** con i messaggi privati chiusi: li ho tolti dall'elenco.` : '',
        r.failed ? `**${r.failed}** non riusciti.` : '',
        r.stopped ? `${e.attenzione} Discord mi ha chiesto di fermarmi: gli altri non l'hanno ricevuto.` : '',
      ].filter(Boolean);
      await sendLog(i.guild, { type: 'alert', mod: i.user, extra: [...lines, '', ...text.slice(0, 1500).split('\n').map((l) => `> ${l}`)] });
      return ok(i, lines.join('\n'));
    }
    return fail(i, 'Azione sconosciuta.');
  },
};
