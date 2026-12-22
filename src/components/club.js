// Pulsanti dei club privati: "Crea il tuo club" e "Gestisci il tuo club".
// La gestione è una sola scheda che vedi solo tu: ogni pulsante la aggiorna
// sul posto (immagine del club + pulsanti), senza messaggi in più.
import { ActionRowBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';
import {
  clubName, clubOf, createClub, deleteClub, deleteConfirm, doneText, eligibility, guests, invite, invitePicker,
  isHidden, managePayload, notEligibleText, removeGuests, removePicker, setHidden,
} from '../lib/clubs.js';
import { e } from '../lib/theme.js';

const say = (i, content) => (i.deferred || i.replied
  ? i.followUp({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } })
  : i.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } }));
// Discord permette 2 cambi di nome ogni 10 minuti: non restiamo appesi ad aspettare.
const within = (p, ms) => Promise.race([p.then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]);

export default {
  prefix: 'club',
  async execute(i, [action]) {
    const guild = i.guild;
    if (!guild) return;
    const member = i.member ?? await guild.members.fetch(i.user.id).catch(() => null);

    // Dal pannello nella chat: rispondono con la scheda nuova (solo per te).
    if (action === 'create') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const r = await createClub(member);
      if (r.error) return i.editReply({ content: r.error, allowedMentions: { parse: [] } });
      const note = r.existed ? 'Hai già un club: eccolo.' : 'Club creato! Ora invita chi vuoi.';
      return i.editReply({ ...await managePayload(r.channel, i.user.id, note), flags: MessageFlags.IsComponentsV2 });
    }
    if (action === 'manage') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const channel = await clubOf(guild, i.user.id);
      if (!channel) {
        const { ok, level } = await eligibility(member);
        return i.editReply({ content: ok ? `${e.info} Non hai ancora un club: premi **Crea il tuo club**.` : notEligibleText(level), allowedMentions: { parse: [] } });
      }
      return i.editReply({ ...await managePayload(channel, i.user.id), flags: MessageFlags.IsComponentsV2 });
    }

    // Dalla scheda: si lavora sempre sul club di chi preme.
    const channel = await clubOf(guild, i.user.id);
    if (!channel) {
      if (i.isModalSubmit?.() && !i.isFromMessage?.()) return say(i, `${e.attenzione} Il tuo club non esiste più.`);
      return i.update(doneText(`${e.attenzione} Il tuo club non esiste più. Puoi crearne uno nuovo dalla chat dei club.`));
    }
    const refresh = async (note) => i.editReply({ ...await managePayload(channel, i.user.id, note) });

    if (action === 'back') { await i.deferUpdate(); return refresh(); }
    if (action === 'invite') return i.update(invitePicker());
    if (action === 'remove') {
      if (!guests(channel, i.user.id).length) { await i.deferUpdate(); return refresh('Non hai ancora invitato nessuno.'); }
      return i.update(removePicker(channel, i.user.id));
    }
    if (action === 'delete') return i.update(deleteConfirm());
    if (action === 'name') {
      return i.showModal(new ModalBuilder().setCustomId('club:nameform').setTitle('Nome del club').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Nuovo nome').setStyle(TextInputStyle.Short)
          .setMinLength(2).setMaxLength(80).setValue(channel.name.replace(/^▸\s*/, '')).setRequired(true))));
    }
    if (action === 'limit') {
      return i.showModal(new ModalBuilder().setCustomId('club:limitform').setTitle('Limite di persone').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('limit').setLabel('Quante persone al massimo (0 = nessun limite)')
          .setStyle(TextInputStyle.Short).setMaxLength(2).setValue(String(channel.userLimit ?? 0)).setRequired(true))));
    }

    await i.deferUpdate();
    if (action === 'nameform') {
      const name = clubName(i.fields.getTextInputValue('name'));
      if (name.replace(/^▸\s*/, '').length < 2) return refresh('Scegli un nome di almeno 2 lettere.');
      const done = await within(channel.setName(name, `Nome scelto da ${i.user.username}`), 4000).catch(() => false);
      return refresh(done ? 'Nome cambiato.' : 'Discord permette 2 cambi di nome ogni 10 minuti: cambierà appena possibile.');
    }
    if (action === 'limitform') {
      const n = Number(i.fields.getTextInputValue('limit'));
      if (!Number.isInteger(n) || n < 0 || n > 99) return refresh('Il limite deve essere un numero da 0 a 99.');
      await channel.setUserLimit(n, `Limite scelto da ${i.user.username}`);
      return refresh(n ? `Limite: ${n} persone alla volta.` : 'Nessun limite.');
    }
    if (action === 'invitepick') {
      const { added, full } = await invite(channel, i.user.id, [...i.users.values()]);
      const who = added.map((u) => i.guild.members.cache.get(u.id)?.displayName ?? u.username).join(', ');
      return refresh(added.length ? `Invitati: ${who}.${full ? ' Il club è pieno.' : ''}` : full ? 'Il club è pieno: togli qualcuno prima.' : 'Nessun nuovo invito: erano già invitati, oppure ora non si possono invitare.');
    }
    if (action === 'removepick') {
      const out = await removeGuests(channel, i.user.id, i.values);
      return refresh(out.length ? `Tolti dal club: ${out.length}.` : 'Nessuno da togliere.');
    }
    if (action === 'hide') {
      const hidden = !isHidden(channel);
      await setHidden(channel, hidden);
      return refresh(hidden ? 'Ora il club è nascosto.' : 'Ora il club si vede nella lista.');
    }
    if (action === 'deleteyes') {
      await deleteClub(guild, i.user.id);
      return i.editReply({ ...doneText(`${e.spunta} Club eliminato. Se vuoi puoi crearne uno nuovo quando vuoi.`) });
    }
  },
};
