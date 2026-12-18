// Pulsanti della chat "📈・richiesta-pex": il mio livello, richiedi pex, accetta/rifiuta.
import { ActionRowBuilder, AttachmentBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import { canAsk, decideRequest, getRequest, isStaff, staffCard, submitRequest } from '../lib/stafflevels.js';
import { channelUrl } from '../lib/channels.js';

const quiet = { allowedMentions: { parse: [] } };
const say = (i, content) => (i.deferred || i.replied
  ? i.editReply({ content, ...quiet })
  : i.reply({ content, flags: MessageFlags.Ephemeral, ...quiet }));

export default {
  prefix: 'pex',
  async execute(i, [action, arg]) {
    const guild = i.guild;
    if (!guild) return;
    const member = i.member ?? await guild.members.fetch(i.user.id).catch(() => null);

    if (action === 'me') {
      if (!isStaff(member)) return say(i, 'I livelli staff sono solo per lo staff.');
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      return i.editReply({ files: [new AttachmentBuilder(await staffCard(member), { name: 'livello-staff.png' })] });
    }

    if (action === 'ask') {
      const check = await canAsk(member);
      if (check.error) return say(i, check.error);
      return i.showModal(new ModalBuilder().setCustomId('pex:askform').setTitle(`Richiesta pex · ${check.next.name}`.slice(0, 45)).addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('nota').setLabel('Vuoi aggiungere qualcosa? (facoltativo)')
          .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)
          .setPlaceholder('Es. cosa hai fatto ultimamente per il server')),
      ));
    }
    if (action === 'askform') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const note = i.fields.getTextInputValue('nota')?.trim() || null;
      const r = await submitRequest(member, note);
      if (r.error) return say(i, r.error);
      return say(i, `📈 Richiesta per **${r.row.to_rank}** inviata: ${channelUrl(guild, r.message.channel)}/${r.message.id}\nTi scrivo in privato quando c'è una risposta.`);
    }

    if (action === 'yes' || action === 'noform') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const row = await getRequest(arg);
      if (!row) return say(i, 'Richiesta non trovata.');
      const reason = action === 'noform' ? (i.fields.getTextInputValue('motivo')?.trim() || null) : null;
      const r = await decideRequest(guild, row, member, { accept: action === 'yes', reason });
      if (r.error) return say(i, r.error);
      return say(i, action === 'yes'
        ? `✅ Fatto: <@${row.user_id}> ora è **${row.to_rank}**.${r.removed.length ? ` Tolti: ${r.removed.map((x) => x.name).join(', ')}.` : ''}`
        : `❌ Richiesta rifiutata. Gliel'ho detto in privato.`);
    }
    if (action === 'no') {
      const row = await getRequest(arg);
      if (!row || row.status !== 'pending') return say(i, 'Questa richiesta ha già una risposta.');
      return i.showModal(new ModalBuilder().setCustomId(`pex:noform:${row.id}`).setTitle('Rifiuta la richiesta pex').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('motivo').setLabel('Perché? (glielo scrivo in privato)')
          .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(400)),
      ));
    }
  },
};
