// Pulsanti del pannello dentro le vocali temporanee.
import {
  ActionRowBuilder, MessageFlags, ModalBuilder, PermissionFlagsBits as P, TextInputBuilder, TextInputStyle, UserSelectMenuBuilder,
} from 'discord.js';
import { isHidden, isLocked, refreshPanel, savePrefs, setOwner, tempRow } from '../lib/tempvoice.js';
import { isConfined } from '../lib/joinroles.js';
import { e } from '../lib/theme.js';

const say = (i, text) => {
  const payload = { content: text, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } };
  if (i.isUserSelectMenu?.()) { // l'elenco delle persone sparisce e resta la risposta
    const done = { content: text, components: [], allowedMentions: { parse: [] } };
    return i.deferred || i.replied ? i.editReply(done) : i.update(done);
  }
  return i.deferred || i.replied ? i.editReply(payload) : i.reply(payload);
};
const pick = (id, ch, placeholder, max = 10) => ({
  content: placeholder,
  components: [new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`vc:${id}:${ch}`).setPlaceholder(placeholder).setMinValues(1).setMaxValues(max))],
  flags: MessageFlags.Ephemeral,
});
// Discord permette 2 cambi di nome ogni 10 minuti: non restiamo appesi ad aspettare.
const within = (p, ms) => Promise.race([p.then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]);

export default {
  prefix: 'vc',
  async execute(i, [action, channelId]) {
    const channel = i.guild?.channels.cache.get(channelId);
    const row = tempRow(channelId);
    if (!channel || !row) return say(i, `${e.attenzione} Questa vocale non è più attiva.`);
    const owner = row.owner_id === i.user.id;
    const staff = i.member.permissions.has(P.MoveMembers);

    if (action === 'claim') {
      if (owner) return say(i, `${e.info} La vocale è già tua.`);
      if (channel.members.has(row.owner_id)) return say(i, `${e.attenzione} <@${row.owner_id}> è ancora qui: può passartela con **Passa**.`);
      if (!channel.members.has(i.user.id) && !staff) return say(i, `${e.attenzione} Per rivendicarla devi essere dentro la vocale.`);
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await setOwner(channel, i.user.id);
      return say(i, `${e.spunta} Ora la vocale è tua.`);
    }
    if (!owner && !staff) return say(i, `${e.lucchetto} Solo <@${row.owner_id}> può cambiare questa vocale.`);

    if (action === 'name') {
      return i.showModal(new ModalBuilder().setCustomId(`vc:nameform:${channelId}`).setTitle('Nome della vocale').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Nuovo nome').setStyle(TextInputStyle.Short).setMaxLength(90).setValue(channel.name).setRequired(true))));
    }
    if (action === 'nameform') {
      const name = i.fields.getTextInputValue('name').replace(/[@#`*_~|<>]/g, '').trim().slice(0, 90);
      if (!name) return say(i, `${e.attenzione} Scegli un nome.`);
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const done = await within(channel.setName(name, `Nome scelto da ${i.user.username}`), 4000).catch(() => false);
      if (owner) await savePrefs(i.user.id, { name });
      return say(i, done ? `${e.spunta} Nome cambiato in **${name}**. La prossima vocale avrà lo stesso nome.`
        : `${e.timer} Discord permette di cambiare nome 2 volte ogni 10 minuti: diventerà **${name}** appena possibile.`);
    }
    if (action === 'limit') {
      return i.showModal(new ModalBuilder().setCustomId(`vc:limitform:${channelId}`).setTitle('Limite di persone').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('limit').setLabel('Quante persone al massimo (0 = nessun limite)').setStyle(TextInputStyle.Short).setMaxLength(2).setValue(String(channel.userLimit ?? 0)).setRequired(true))));
    }
    if (action === 'limitform') {
      const n = Number(i.fields.getTextInputValue('limit'));
      if (!Number.isInteger(n) || n < 0 || n > 99) return say(i, `${e.attenzione} Scrivi un numero da 0 a 99.`);
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await channel.setUserLimit(n, `Limite scelto da ${i.user.username}`);
      await refreshPanel(channel);
      return say(i, `${e.spunta} Limite: **${n || 'nessuno'}**.`);
    }
    if (action === 'lock' || action === 'hide') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const key = action === 'lock' ? 'Connect' : 'ViewChannel';
      const on = !(action === 'lock' ? isLocked(channel) : isHidden(channel));
      // chi è già dentro resta dentro e continua a vederla
      if (on) for (const m of channel.members.values()) await channel.permissionOverwrites.edit(m.id, { [key]: true }).catch(() => {});
      await channel.permissionOverwrites.edit(i.guild.id, { [key]: on ? false : true }, { reason: `${action === 'lock' ? 'Blocca' : 'Nascondi'}: ${i.user.username}` });
      // la preferenza è del proprietario: se lo fa lo staff vale solo per questa vocale
      if (owner) await savePrefs(row.owner_id, { [action === 'lock' ? 'locked' : 'hidden']: on ? 1 : 0 });
      await refreshPanel(channel);
      return say(i, action === 'lock' ? (on ? '🔒 Vocale bloccata: entra solo chi è già dentro o chi permetti tu.' : '🔓 Vocale aperta a tutti.')
        : (on ? '🙈 Vocale nascosta: la vede solo chi è dentro o chi permetti tu.' : '👁️ Vocale di nuovo visibile.'));
    }
    if (action === 'permit') return i.reply(pick('permitpick', channelId, 'Chi può entrare anche se è bloccata o nascosta?'));
    if (action === 'kick') return i.reply(pick('kickpick', channelId, 'Chi vuoi cacciare? Non potrà rientrare.'));
    if (action === 'transfer') return i.reply(pick('transferpick', channelId, 'A chi passi la vocale? Deve essere dentro.', 1));

    if (action === 'permitpick') {
      await i.deferUpdate();
      const users = i.users.filter((u) => !u.bot);
      // chi è in prigione o in quarantena non si può far entrare: il permesso personale scavalcherebbe il blocco
      for (const u of [...users.values()]) if (await isConfined(u.id)) users.delete(u.id);
      for (const u of users.values()) await channel.permissionOverwrites.edit(u.id, { ViewChannel: true, Connect: true }).catch(() => {});
      return say(i, `${e.spunta} Possono entrare: ${users.map((u) => `<@${u.id}>`).join(', ') || 'nessuno'}.`);
    }
    if (action === 'kickpick') {
      await i.deferUpdate();
      const out = [];
      for (const u of i.users.values()) {
        if (u.bot || u.id === row.owner_id || u.id === i.user.id) continue;
        const target = await i.guild.members.fetch(u.id).catch(() => null);
        if (target?.permissions.has(P.MoveMembers) && !staff) continue; // lo staff non si caccia
        await channel.permissionOverwrites.edit(u.id, { Connect: false }).catch(() => {});
        if (target?.voice.channelId === channel.id) await target.voice.disconnect('Cacciato dalla vocale temporanea').catch(() => {});
        out.push(`<@${u.id}>`);
      }
      return say(i, out.length ? `👢 Cacciati: ${out.join(', ')}. Non possono rientrare.` : `${e.attenzione} Nessuno da cacciare (non puoi cacciare te stesso, il proprietario o lo staff).`);
    }
    if (action === 'transferpick') {
      const u = i.users.first();
      if (!u || u.bot || !channel.members.has(u.id)) return say(i, `${e.attenzione} Puoi passarla solo a chi è dentro la vocale.`);
      if (u.id === row.owner_id) return say(i, `${e.info} È già sua.`);
      await i.deferUpdate();
      if (await isConfined(u.id)) return say(i, `${e.attenzione} Questa persona ora non può ricevere la vocale.`);
      await setOwner(channel, u.id);
      return say(i, `👑 Ora la vocale è di <@${u.id}>.`);
    }
  },
};
