import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags,
  ModalBuilder, TextDisplayBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { run } from '../lib/db.js';
import { getSettings } from '../lib/settings.js';
import { appealWebhook, canJudge, getJail, jailCard, release } from '../lib/jail.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';
import { fmtMs, getRule } from '../lib/rules.js';
import { tag } from '../lib/banners.js';
import { isTestJail, jailRowFor, updateTestJail } from '../lib/testmode.js';

const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;
const input = (id, label, style, { required = true, min, max, placeholder } = {}) => {
  const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required);
  if (min) t.setMinLength(min);
  if (max) t.setMaxLength(max);
  if (placeholder) t.setPlaceholder(placeholder);
  return new ActionRowBuilder().addComponents(t);
};

const quote = (text) => text.trim().split('\n').map((l) => `> ${l}`).join('\n');

// La scheda dell'appello che arriva allo staff: chi è, il suo ban e cosa scrive.
function appealEmbed(user, row, why, extra) {
  const rule = getRule(row.rule);
  const length = row.expires_at ? `Ban di **${fmtMs(row.expires_at - row.created_at)}**` : '**Ban permanente**';
  const end = row.expires_at ? ` · finisce ${ts(row.expires_at)}` : '';
  return tag(new EmbedBuilder(), 'appelli')
    .setColor(0x5865f2)
    .setAuthor({ name: `${row.test ? '[PROVA] ' : ''}Appello di ${user.displayName ?? user.username}`, iconURL: user.displayAvatarURL() })
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .setDescription([
      `${user} chiede di togliere il ban.`,
      `-# ID ${user.id}`,
      '',
      `### ${e.ban} Il ban`,
      rule ? `${e.regole} Regola **${rule.code} · ${rule.title}**` : `${e.regole} ${row.reason ?? 'Nessun motivo indicato'}`,
      ...(rule && row.reason && row.reason !== rule.title ? [`-# Nota dello staff: ${row.reason}`] : []),
      `${e.timer} ${length}${end}`,
      `${e.scudo} Dato da <@${row.mod_id}> ${ts(row.created_at)}${row.case_id ? ` · caso #${row.case_id}` : ''}`,
      '',
      `### ${e.busta} Il suo messaggio`,
      quote(why),
      ...(extra ? ['', `### ${e.appunti} Altro`, quote(extra)] : []),
    ].join('\n'))
    .setFooter({ text: 'Endless · Appelli' })
    .setTimestamp();
}

// Esito dell'appello: cambia colore, aggiunge chi ha deciso e toglie i pulsanti.
function closeAppeal(message, { accepted, judge, note }) {
  const embed = EmbedBuilder.from(message.embeds[0])
    .setColor(accepted ? 0x23a55a : 0xf23f43)
    .addFields({
      name: `${accepted ? e.verificato : e.croce} Appello ${accepted ? 'accettato' : 'rifiutato'}`,
      value: `Deciso da ${judge} · ${ts(Date.now())}${note ? `\n${quote(note).slice(0, 900)}` : ''}`,
    });
  return { embeds: [embed], components: [] };
}

const nextAppeal = (row) => Number(row.appeal_at ?? 0) + getSettings('jail').appealCooldownHours * 3_600_000;

const handlers = {
  // Scheda personale con motivo, durata e timer.
  async info(i) {
    const row = await jailRowFor(i.member ?? i.user);
    if (!row) return fail(i, 'Non sei in prigione: goditi Endless! 🤍');
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const card = await jailCard(row, i.user, i.client);
    return i.editReply({ ...card, flags: MessageFlags.IsComponentsV2 });
  },

  // 🔄 Aggiorna: ridisegna la scheda con il tempo di adesso.
  async refresh(i) {
    const row = await jailRowFor(i.member ?? i.user);
    if (!row) return i.update({ components: [new TextDisplayBuilder().setContent('### Sei libero/a! 🎉\n-# Il ban è finito: bentornato/a su Endless.')], attachments: [] });
    await i.deferUpdate();
    return i.editReply({ ...(await jailCard(row, i.user, i.client)), attachments: [] });
  },

  async appeal(i) {
    const row = await jailRowFor(i.member ?? i.user);
    if (!row) return fail(i, 'Non sei in prigione, non c\'è niente da appellare.');
    if (row.appeal_status === 'pending') return fail(i, 'Hai già un appello in valutazione: aspetta la risposta dello staff.');
    const next = nextAppeal(row);
    if (row.appeal_status === 'rejected' && next > Date.now()) return fail(i, `Il tuo ultimo appello è stato rifiutato. Potrai riprovare ${ts(next)}.`);
    const modal = new ModalBuilder().setCustomId('jail:appealform').setTitle('Appello ・ Endless').addComponents(
      input('why', 'Perché dovremmo toglierti il ban?', TextInputStyle.Paragraph, { min: 20, max: 1000, placeholder: 'Spiega cosa è successo e perché meriti una seconda possibilità' }),
      input('extra', 'Altro da aggiungere? (facoltativo)', TextInputStyle.Paragraph, { required: false, max: 500 }),
    );
    return i.showModal(modal);
  },

  async appealform(i) {
    const row = await jailRowFor(i.member ?? i.user);
    if (!row || row.appeal_status === 'pending' || (row.appeal_status === 'rejected' && nextAppeal(row) > Date.now())) return fail(i, 'Appello non più valido.');
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const why = i.fields.getTextInputValue('why');
    const extra = i.fields.getTextInputValue('extra');
    const embed = appealEmbed(i.user, row, why, extra);
    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`jail:accept:${i.user.id}`).setLabel('Accetta').setStyle(ButtonStyle.Secondary).setEmoji(e.verificato),
      new ButtonBuilder().setCustomId(`jail:reject:${i.user.id}`).setLabel('Rifiuta').setStyle(ButtonStyle.Secondary).setEmoji(e.croce),
    );
    // prima si segna (così due invii insieme ne mandano uno solo), poi si manda allo staff
    if (row.test) updateTestJail(i.user.id, { appeal_status: 'pending', appeal_at: Date.now() });
    else if (!(await run("UPDATE jail SET appeal_status = 'pending', appeal_at = ? WHERE user_id = ? AND (appeal_status IS NULL OR appeal_status <> 'pending') RETURNING user_id", Date.now(), i.user.id))) {
      return fail(i, 'Appello non più valido.');
    }
    try {
      const hook = await appealWebhook(i.guild);
      await hook.send({ embeds: [embed], components: [buttons], allowedMentions: { parse: [] } });
    } catch (err) { // non è partito: l'appello si può rifare
      const before = { appeal_status: row.appeal_status ?? null, appeal_at: row.appeal_at ?? null };
      if (row.test) updateTestJail(i.user.id, before);
      else await run('UPDATE jail SET appeal_status = ?, appeal_at = ? WHERE user_id = ?', before.appeal_status, before.appeal_at, i.user.id);
      throw err;
    }
    return i.editReply({ embeds: [tag(new EmbedBuilder(), 'appelli').setColor(0x2b2d31).setDescription(`${e.busta} **Appello inviato!**\n${e.reply} Lo staff lo valuterà il prima possibile, riceverai la risposta in privato.`)] });
  },

  async accept(i, [userId]) {
    if (!canJudge(i.member)) return fail(i, 'Solo lo staff può valutare gli appelli.');
    if (isTestJail(userId) && !(await getJail(userId))) {
      updateTestJail(userId, { appeal_status: null });
      const user = await i.client.users.fetch(userId).catch(() => null);
      await user?.send({ embeds: [tag(new EmbedBuilder(), 'appelli').setColor(0x21eb59).setDescription(`${e.verificato} **Appello accettato!** *(prova)*\n${e.reply} Era un ban finto: non tolgo e non rimetto nessun ruolo.`)] }).catch(() => {});
      return i.update(closeAppeal(i.message, { accepted: true, judge: i.user, note: 'Prova: era un ban finto.' }));
    }
    if (!(await getJail(userId))) return i.update(closeAppeal(i.message, { accepted: true, judge: i.user, note: 'Era già uscito/a dalla prigione.' }));
    await i.deferUpdate();
    if (!(await release(i.guild, userId, { mod: i.user, reason: 'Appello accettato' }))) {
      return i.editReply(closeAppeal(i.message, { accepted: true, judge: i.user, note: 'Era già uscito/a dalla prigione.' }));
    }
    const user = await i.client.users.fetch(userId).catch(() => null);
    await user?.send({ embeds: [tag(new EmbedBuilder(), 'appelli').setColor(0x21eb59).setDescription(`${e.verificato} **Appello accettato!**\n${e.reply} Bentornato/a su **${i.guild.name}**, i tuoi ruoli sono stati ripristinati. 🤍`)] }).catch(() => {});
    return i.editReply(closeAppeal(i.message, { accepted: true, judge: i.user }));
  },

  async reject(i, [userId]) {
    if (!canJudge(i.member)) return fail(i, 'Solo lo staff può valutare gli appelli.');
    const modal = new ModalBuilder().setCustomId(`jail:rejectform:${userId}`).setTitle('Rifiuta appello').addComponents(
      input('note', 'Motivo (lo vedrà l\'utente, facoltativo)', TextInputStyle.Paragraph, { required: false, max: 500 }),
    );
    return i.showModal(modal);
  },

  async rejectform(i, [userId]) {
    if (!canJudge(i.member)) return fail(i, 'Solo lo staff può valutare gli appelli.');
    await i.deferUpdate();
    const note = i.fields.getTextInputValue('note') || null;
    const done = await run("UPDATE jail SET appeal_status = 'rejected', appeal_at = ? WHERE user_id = ? AND appeal_status = 'pending' RETURNING user_id", Date.now(), userId);
    if (!done && !isTestJail(userId)) {
      await i.editReply({ components: [] });
      return i.followUp({ content: `${e.info} Questo appello era già stato deciso, oppure la persona è già uscita.`, flags: MessageFlags.Ephemeral });
    }
    if (isTestJail(userId)) updateTestJail(userId, { appeal_status: 'rejected', appeal_at: Date.now() });
    const hours = getSettings('jail').appealCooldownHours;
    const user = await i.client.users.fetch(userId).catch(() => null);
    await user?.send({ embeds: [tag(new EmbedBuilder(), 'appelli').setColor(0xe4293e).setDescription([
      `${e.croce} **Appello rifiutato** su **${i.guild.name}**`,
      ...(note ? [`${e.reply} Motivo: ${note}`] : []),
      `${e.calendario} Potrai riprovare ${ts(Date.now() + hours * 3_600_000)}.`,
    ].join('\n'))] }).catch(() => {});
    return i.editReply(closeAppeal(i.message, { accepted: false, judge: i.user, note }));
  },
};

export default {
  prefix: 'jail',
  async execute(interaction, args) {
    const [action, ...rest] = args;
    return handlers[action]?.(interaction, rest);
  },
};
