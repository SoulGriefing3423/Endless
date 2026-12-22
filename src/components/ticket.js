import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import {
  TYPES, callStaff, callWait, changeType, claim, closeTicket, getTicket, isStaff, openTicket, rate, typeOf,
} from '../lib/tickets.js';
import { verifyRequest, welcomePayloads } from '../lib/partners.js';
import { get } from '../lib/db.js';
import { ATTERRA_DAYS } from '../lib/atterra.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';
import { config } from '../config.js';

const ts = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;
const ephemeral = (content, components = []) => ({ content, components, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
const jump = (guildId, channelId) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`https://discord.com/channels/${guildId}/${channelId}`).setLabel('Vai al ticket'));

function formModal(type, customId = `ticket:form:${type}`, title = `Ticket · ${typeOf(type).name}`) {
  const t = typeOf(type);
  return new ModalBuilder().setCustomId(customId).setTitle(title.slice(0, 45)).addComponents(t.questions.map((q) => {
    const input = new TextInputBuilder().setCustomId(q.id).setLabel(q.label).setStyle(q.style).setRequired(q.required !== false).setMaxLength(q.max);
    if (q.placeholder) input.setPlaceholder(q.placeholder);
    return new ActionRowBuilder().addComponents(input);
  }));
}
// Per cambiare tipo: il modulo del tipo nuovo (es. la descrizione per la partnership).
const switchModal = (row, type) => formModal(type, `ticket:switchform:${row.id}:${type}`, `Passa a ${typeOf(type).name}`);

// "Porta i ruoli": entro 7 giorni dal PRIMO ingresso (uscire e rientrare non riapre la finestra).
async function atterraBlock(member) {
  if (!member || isTester(member)) return null;
  const first = await get('SELECT MIN(joined_at) AS at FROM invites WHERE user_id = ?', member.id).catch(() => null);
  const since = Math.min(member.joinedTimestamp ?? Date.now(), Number(first?.at) || Infinity);
  if (Date.now() - since <= ATTERRA_DAYS * 86_400_000) return null;
  return `I ruoli si possono portare solo entro ${ATTERRA_DAYS} giorni dal primo ingresso in Endless (entrato/a <t:${Math.floor(since / 1000)}:R>).`;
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
      if (a === 'atterra') {
        const why = await atterraBlock(i.member);
        if (why) return fail(i, why);
      }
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
        // la nostra descrizione per loro, poi la scheda per lo staff
        for (const p of await welcomePayloads(i.guild, i.user.id)) await channel.send(p);
        const { payload } = await verifyRequest(i.guild, {
          invite: answers.descrizione, description: answers.descrizione, // l'invito è dentro la descrizione
          repId: i.user.id, ticketId: row.id, test: isTester(i.member),
        });
        await channel.send(payload);
      }
      return i.editReply({ content: `${e.verificato} Ticket aperto: ${channel}`, components: [jump(i.guildId, channel.id)] });
    }

    // ── durante ──
    const row = action === 'rate' ? null : await getTicket(a);
    // ── cambiare tipo (chi l'ha aperto o lo staff) ──
    if (action === 'switch') {
      if (!(await ownerOrStaff(i, row))) return;
      if (!TYPES[b] || b === row.type) return fail(i, 'Tipo di ticket non valido.');
      if (b === 'atterra') { const why = await atterraBlock(await i.guild.members.fetch(row.user_id).catch(() => null)); if (why) return fail(i, why); }
      return i.showModal(switchModal(row, b));
    }
    if (action === 'switchpick') {
      if (!(await ownerOrStaff(i, row))) return;
      const options = Object.entries(TYPES).filter(([k]) => k !== row.type).map(([k, t]) => ({ label: t.name, value: k, description: t.sub, emoji: t.unicode }));
      return i.reply(ephemeral(`🔀 In che tipo vuoi cambiare il ticket **#${row.number}**? Ora è ${typeOf(row.type).unicode} **${typeOf(row.type).name}**.`, [
        new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`ticket:switchsel:${row.id}`).setPlaceholder('Scegli il tipo giusto').addOptions(options)),
      ]));
    }
    if (action === 'switchsel') {
      if (!(await ownerOrStaff(i, row))) return;
      const type = i.values?.[0];
      if (!TYPES[type] || type === row.type) return fail(i, 'Tipo di ticket non valido.');
      if (type === 'atterra') { const why = await atterraBlock(await i.guild.members.fetch(row.user_id).catch(() => null)); if (why) return fail(i, why); }
      return i.showModal(switchModal(row, type));
    }
    if (action === 'switchno') {
      if (!(await ownerOrStaff(i, row))) return;
      return i.update({ content: `${e.verificato} Ok, il ticket resta ${typeOf(row.type).unicode} **${typeOf(row.type).name}**.`, components: [], allowedMentions: { parse: [] } });
    }
    if (action === 'switchform') {
      if (!(await ownerOrStaff(i, row))) return;
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const t = typeOf(b);
      const answers = Object.fromEntries(t.questions.map((q) => [q.id, i.fields.getTextInputValue(q.id)?.trim() ?? '']));
      const res = await changeType(i.guild, row, b, answers, i.user.id);
      if (res.error) return i.editReply({ content: res.error, allowedMentions: { parse: [] } });
      // via i pulsanti dalla domanda "sei sicuro…", se c'è
      if (i.message?.components?.length && /categoria giusta/.test(i.message.content ?? '')) await i.message.edit({ components: [] }).catch(() => {});
      if (t.partner) {
        for (const p of await welcomePayloads(i.guild, row.user_id)) await res.channel.send(p);
        const owner = await i.guild.members.fetch(row.user_id).catch(() => null);
        const { payload } = await verifyRequest(i.guild, {
          invite: answers.descrizione, description: answers.descrizione,
          repId: row.user_id, ticketId: row.id, test: owner ? isTester(owner) : false,
        });
        await res.channel.send(payload);
      }
      return i.editReply(`${e.verificato} Fatto: ora è un ticket ${t.unicode} **${t.name}**.`);
    }

    if (action === 'claim') {
      if (!row || row.status !== 'open') return fail(i, 'Questo ticket è già chiuso.');
      if (!isStaff(i.member, row.type)) return fail(i, 'Solo lo staff può prendere in carico un ticket.');
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const now = await claim(row, i.member);
      await i.editReply(ephemeral(now ? `${e.scudo} Il ticket ora è tuo.` : `${e.scudo} Hai lasciato il ticket: ora è di nuovo libero.`));
      if (now) await i.channel.send({ content: `-# ${e.scudo} ${i.member} ha preso in carico il ticket.`, allowedMentions: { parse: [] } });
      return;
    }
    if (action === 'call') {
      if (!(await ownerOrStaff(i, row))) return;
      if (isStaff(i.member, row.type)) return fail(i, 'Questo pulsante serve a chi ha aperto il ticket.');
      const wait = callWait(row);
      if (wait.answered) return i.reply(ephemeral(`${e.chat} Lo staff ti ha già risposto: guarda i messaggi sopra.`));
      if (wait.left > 0) return i.reply(ephemeral(`${e.timer} Lo staff è già stato avvisato. Puoi chiamarlo di nuovo ${ts(Date.now() + wait.left)}.`));
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await callStaff(i.guild, row);
      return i.editReply(ephemeral(`${e.campanella} Fatto: lo staff è stato chiamato.`));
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
      await i.deferUpdate();
      const n = Math.min(5, Math.max(1, Number(b)));
      const t = await getTicket(a);
      if (!t) return i.followUp(ephemeral('Ticket non trovato.'));
      const res = await rate(i.client, config.guildId, t, i.user.id, n);
      if (res === 'not-yours') return i.followUp(ephemeral('Questo voto non è tuo.'));
      if (res === 'already') return i.followUp(ephemeral('Hai già votato questo ticket.'));
      const embed = EmbedBuilder.from(i.message.embeds[0]);
      embed.setDescription(`${embed.data.description.split('\n\n')[0]}\n\n${e.stella} Il tuo voto: **${'⭐'.repeat(n)}** · grazie!`);
      return i.editReply({ embeds: [embed], components: i.message.components.slice(1) });
    }
  },
};
