// /chat: gestione avanzata della chat per lo staff.
// slowmode (anche a tempo), blocco del canale, pulizia con filtri, calore di un
// utente (come Wick) e filtro parole.
import { ChannelType, MessageFlags, PermissionFlagsBits as P, SlashCommandBuilder } from 'discord.js';
import { getSettings, updateSettings } from '../lib/settings.js';
import { heatOf, lockChannel, normalize, resetHeat, setSlowmode, strikesOf, unlockChannel } from '../lib/chatguard.js';
import { checkHierarchy, sendLog } from '../lib/security.js';
import { get } from '../lib/db.js';
import { fail, fit, ok } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

const TEXT = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const on = (v) => (v ? '🟢' : '🔴');
const LINK = /https?:\/\/\S+/i;
const INVITE = /(?:discord(?:app)?\.com\/invite|discord\.gg)\/[\w-]+/i;
const KINDS = {
  bot: (m) => m.author.bot,
  umani: (m) => !m.author.bot,
  link: (m) => LINK.test(m.content),
  inviti: (m) => INVITE.test(m.content),
  immagini: (m) => m.attachments.size > 0 || m.embeds.some((x) => x.image || x.thumbnail),
  menzioni: (m) => m.mentions.users.size + m.mentions.roles.size > 0 || m.mentions.everyone,
};

export default {
  data: new SlashCommandBuilder().setName('chat').setDescription('Gestione avanzata della chat (staff)')
    .setDefaultMemberPermissions(P.ModerateMembers)
    .addSubcommand((s) => s.setName('stato').setDescription('Come è impostata la guardia della chat'))
    .addSubcommand((s) => s.setName('slowmode').setDescription('Un messaggio ogni N secondi (0 = tolto)')
      .addIntegerOption((o) => o.setName('secondi').setDescription('Da 0 a 21600').setRequired(true).setMinValue(0).setMaxValue(21600))
      .addIntegerOption((o) => o.setName('minuti').setDescription('Torna com\'era da solo dopo questi minuti').setMinValue(1).setMaxValue(1440))
      .addChannelOption((o) => o.setName('canale').setDescription('Lascia vuoto per questo canale').addChannelTypes(...TEXT)))
    .addSubcommand((s) => s.setName('blocca').setDescription('Nessuno (tranne lo staff) può scrivere nel canale')
      .addStringOption((o) => o.setName('motivo').setDescription('Lo scrivo nel canale').setMaxLength(200))
      .addIntegerOption((o) => o.setName('minuti').setDescription('Si riapre da solo dopo questi minuti').setMinValue(1).setMaxValue(10080))
      .addChannelOption((o) => o.setName('canale').setDescription('Lascia vuoto per questo canale').addChannelTypes(...TEXT)))
    .addSubcommand((s) => s.setName('sblocca').setDescription('Riapri un canale bloccato')
      .addChannelOption((o) => o.setName('canale').setDescription('Lascia vuoto per questo canale').addChannelTypes(...TEXT)))
    .addSubcommand((s) => s.setName('pulisci').setDescription('Elimina messaggi con dei filtri (ultimi 100)')
      .addIntegerOption((o) => o.setName('quanti').setDescription('Da 1 a 100').setRequired(true).setMinValue(1).setMaxValue(100))
      .addUserOption((o) => o.setName('utente').setDescription('Solo di questo utente'))
      .addStringOption((o) => o.setName('tipo').setDescription('Solo questo tipo di messaggi').addChoices(
        { name: 'Bot', value: 'bot' }, { name: 'Persone', value: 'umani' }, { name: 'Con link', value: 'link' },
        { name: 'Con inviti', value: 'inviti' }, { name: 'Con immagini o file', value: 'immagini' }, { name: 'Con menzioni', value: 'menzioni' }))
      .addStringOption((o) => o.setName('contiene').setDescription('Solo quelli che contengono questo testo').setMaxLength(100)))
    .addSubcommand((s) => s.setName('calore').setDescription('Il calore di un utente: quanto manca al mute automatico')
      .addUserOption((o) => o.setName('utente').setDescription('Chi').setRequired(true)))
    .addSubcommand((s) => s.setName('raffredda').setDescription('Azzera il calore di un utente')
      .addUserOption((o) => o.setName('utente').setDescription('Chi').setRequired(true)))
    .addSubcommandGroup((g) => g.setName('filtro').setDescription('Parole vietate (oltre a bestemmie e parole discriminatorie)')
      .addSubcommand((s) => s.setName('aggiungi').setDescription('Vieta una parola o una frase')
        .addStringOption((o) => o.setName('parola').setDescription('Parola o frase').setRequired(true).setMaxLength(60)))
      .addSubcommand((s) => s.setName('togli').setDescription('Togli una parola dal filtro')
        .addStringOption((o) => o.setName('parola').setDescription('Parola o frase').setRequired(true).setAutocomplete(true)))
      .addSubcommand((s) => s.setName('lista').setDescription('Le parole aggiunte dallo staff'))),

  async autocomplete(interaction) {
    const q = interaction.options.getFocused().toLowerCase();
    return interaction.respond(getSettings('security').chat.words.filter((w) => w.toLowerCase().includes(q)).slice(0, 25).map((w) => ({ name: w, value: w })));
  },

  async execute(interaction) {
    const guild = interaction.guild;
    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const channel = interaction.options.getChannel('canale') ?? interaction.channel;
    const s = getSettings('security');

    if (group === 'filtro') {
      if (sub === 'lista') {
        const list = s.chat.words;
        return ok(interaction, list.length ? `🚫 **Parole vietate aggiunte** (${list.length}):\n${fit(list.map((w) => `||${w}||`), 3600).replaceAll('\n', ' · ')}\n-# Bestemmie e parole discriminatorie sono già bloccate.` : 'Nessuna parola aggiunta. Bestemmie e parole discriminatorie sono già bloccate.');
      }
      if (!interaction.member.permissions.has(P.ManageGuild)) return fail(interaction, 'Il filtro lo cambia solo chi può gestire il server.');
      const word = interaction.options.getString('parola', true).trim();
      if (sub === 'aggiungi') {
        if (normalize(word).replace(/ /g, '').length < 3) return fail(interaction, 'Troppo corta: almeno 3 lettere.');
        if (s.chat.words.some((w) => normalize(w) === normalize(word))) return fail(interaction, 'Questa parola c\'è già.');
        if (s.chat.words.length >= 200) return fail(interaction, 'Massimo 200 parole.');
        updateSettings('security', (v) => { v.chat.words = [...v.chat.words, word]; });
        await sendLog(guild, { type: 'info', user: interaction.user, mod: interaction.user, reason: 'Parola aggiunta al filtro', extra: [`${e.reply} ||${word}||`] });
        return ok(interaction, `🚫 ||${word}|| aggiunta al filtro: da ora i messaggi che la contengono vengono tolti (anche scritta con numeri o lettere ripetute).`);
      }
      const left = s.chat.words.filter((w) => normalize(w) !== normalize(word));
      if (left.length === s.chat.words.length) return fail(interaction, 'Questa parola non è nel filtro.');
      updateSettings('security', (v) => { v.chat.words = left; });
      return ok(interaction, `✅ ||${word}|| tolta dal filtro.`);
    }

    if (sub === 'stato') {
      const h = s.heat; const c = s.chat;
      const timers = await get('SELECT COUNT(*) AS n FROM chat_timers');
      return ok(interaction, [
        `## 🛡️ Guardia della chat`,
        `${on(s.antispam.enabled)} **Calore** · ogni messaggio scalda, si raffredda di ${h.decay} punti al secondo`,
        `${e.reply} A **${h.warnAt}** avviso "rallenta", a **${h.max}** mute: ${h.timeouts.map((m) => (m >= 60 ? `${m / 60}h` : `${m}m`)).join(' → ')} (se ci ricasca entro ${h.windowHours} ore)`,
        `${e.reply} Scaldano di più: menzioni, @everyone, emoji, link, allegati, caps, messaggi ripetuti, muri di testo, caratteri strani`,
        `${on(c.wordFilter)} **Filtro parole** · bestemmie, parole discriminatorie e ${c.words.length} aggiunte`,
        `${on(c.scam)} **Anti-truffe** · finto Nitro e finti siti Discord/Steam: mute di un giorno`,
        `${on(s.antispam.blockInvites)} **Inviti** ad altri server bloccati (non nei canali partner)`,
        `${on(c.autoSlowmode.enabled)} **Slowmode automatico** · ${c.autoSlowmode.messages} messaggi in ${c.autoSlowmode.seconds}s → ${c.autoSlowmode.slowmode}s per ${c.autoSlowmode.minutes} min`,
        `${on(c.panic.enabled)} **Emergenza** · ${c.panic.strikes} persone mutate in ${c.panic.seconds}s → ${c.panic.slowmode}s per ${c.panic.minutes} min`,
        `${e.timer} Slowmode o blocchi a tempo in corso: **${timers.n}**`,
        '-# Lo staff, la whitelist e i ticket sono esclusi. Si accende e spegne con /sicurezza sistema.',
      ].join('\n'));
    }

    if (sub === 'slowmode') {
      if (!channel.manageable) return fail(interaction, 'Non posso modificare quel canale.');
      const secs = interaction.options.getInteger('secondi', true);
      const minutes = interaction.options.getInteger('minuti');
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const before = await setSlowmode(channel, secs, secs ? minutes : null, `Slowmode da ${interaction.user.username}`, interaction.user);
      return interaction.editReply(secs
        ? `🐢 ${channel}: un messaggio ogni **${secs} s**${minutes ? `, torna a ${before} s <t:${Math.floor((Date.now() + minutes * 60_000) / 1000)}:R>` : ''}.`
        : `✅ Slowmode tolto in ${channel}.`);
    }

    if (sub === 'blocca' || sub === 'sblocca') {
      if (channel.isThread?.()) return fail(interaction, 'Un thread non si blocca da solo: usa il comando nel canale che lo contiene.');
      if (!channel.manageable) return fail(interaction, 'Non posso modificare quel canale.');
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      if (sub === 'blocca') {
        const minutes = interaction.options.getInteger('minuti');
        await lockChannel(channel, { minutes, reason: interaction.options.getString('motivo') ?? '', mod: interaction.user });
        return interaction.editReply(`🔒 ${channel} bloccato${minutes ? `: si riapre <t:${Math.floor((Date.now() + minutes * 60_000) / 1000)}:R>` : ''}. Lo staff può continuare a scrivere.`);
      }
      const done = await unlockChannel(channel, { mod: interaction.user });
      return interaction.editReply(done ? `🔓 ${channel} riaperto.` : `${channel} non era bloccato con /chat blocca.`);
    }

    if (sub === 'pulisci') {
      if (!interaction.member.permissions.has(P.ManageMessages)) return fail(interaction, 'Serve il permesso di gestire i messaggi.');
      const amount = interaction.options.getInteger('quanti', true);
      const user = interaction.options.getUser('utente');
      const kind = interaction.options.getString('tipo');
      const text = interaction.options.getString('contiene')?.toLowerCase();
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      let list = [...(await interaction.channel.messages.fetch({ limit: 100 })).values()].filter((m) => !m.pinned);
      if (user) list = list.filter((m) => m.author.id === user.id);
      if (kind) list = list.filter(KINDS[kind]);
      if (text) list = list.filter((m) => m.content.toLowerCase().includes(text));
      const deleted = await interaction.channel.bulkDelete(list.slice(0, amount), true).catch(() => null);
      if (!deleted) return interaction.editReply('Non sono riuscito a eliminare i messaggi.');
      await sendLog(guild, { type: 'clear', mod: interaction.user, user: user ?? undefined,
        extra: [`${e.archivio} **${deleted.size}** messaggi eliminati in ${interaction.channel}${kind || text ? ` (filtri: ${[kind, text && `"${text}"`].filter(Boolean).join(', ')})` : ''}`] });
      const old = Math.min(amount, list.length) - deleted.size;
      return interaction.editReply(`🧹 Eliminati **${deleted.size}** messaggi${old > 0 ? ` (${old} più vecchi di 14 giorni non si possono eliminare in blocco)` : ''}.`);
    }

    const member = interaction.options.getMember('utente');
    if (!member) return fail(interaction, 'Questo utente non è nel server.');
    if (sub === 'raffredda') {
      const problem = checkHierarchy(guild, interaction.member, member);
      if (problem) return fail(interaction, problem);
      resetHeat(member.id);
      return ok(interaction, `🧊 Calore di ${member} azzerato.`);
    }
    // calore
    const heat = Math.round(heatOf(member.id));
    const strikes = await strikesOf(member.id);
    const total = Number((await get("SELECT COUNT(*) AS n FROM cases WHERE user_id = ? AND type = 'antispam'", member.id)).n);
    const steps = s.heat.timeouts;
    const next = steps[Math.min(strikes, steps.length - 1)];
    const full = Math.max(0, Math.min(10, Math.round(heat / 10))); // il calore può superare 100
    const bar = '🟥'.repeat(full) + '⬛'.repeat(10 - full);
    return ok(interaction, [
      `## 🌡️ Calore di ${member.displayName}`,
      `${bar} **${heat}/${s.heat.max}**`,
      `${e.reply} Mute automatici nelle ultime ${s.heat.windowHours} ore: **${strikes}** · in tutto: **${total}**`,
      `${e.reply} Il prossimo sarebbe di **${next >= 60 ? `${next / 60} ${next === 60 ? 'ora' : 'ore'}` : `${next} minuti`}**`,
      member.isCommunicationDisabled() ? `${e.timer} Ora è mutato fino a <t:${Math.floor(member.communicationDisabledUntilTimestamp / 1000)}:t>` : null,
    ].filter(Boolean).join('\n'));
  },
};
