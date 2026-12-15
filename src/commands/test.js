import { EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { MAX_STARS, fmt, setStars, setStreak } from '../lib/economy.js';
import { addXp, getLevelRow, levelFromXp, setXp, xpForLevel } from '../lib/levels.js';
import { jailPanel } from '../lib/jail.js';
import { publishColors } from '../lib/colors.js';
import { saveFile } from '../lib/db.js';
import { updateSettings, getSettings } from '../lib/settings.js';
import { clearTestJail, isOwner, isTester, testJailRow } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';
import { runWeekly } from '../lib/weekly.js';

const reply = (i, text) => {
  const payload = { embeds: [tag(new EmbedBuilder(), 'test').setColor(0x8a90b8).setDescription(text)], flags: MessageFlags.Ephemeral };
  return i.deferred || i.replied ? i.editReply(payload) : i.reply(payload);
};

// Modalità test: solo per l'owner del server e per chi aggiunge lui.
export default {
  data: new SlashCommandBuilder().setName('test').setDescription('Modalità test (solo owner): prova livelli, stelle e prigione')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s.setName('stelle').setDescription('Ti mette le stelle (di base al massimo)')
      .addIntegerOption((o) => o.setName('quante').setDescription('Quante stelle (vuoto = massimo)').setMinValue(0).setMaxValue(MAX_STARS)))
    .addSubcommand((s) => s.setName('livello').setDescription('Ti porta a un livello (ruoli e messaggio di level up compresi)')
      .addIntegerOption((o) => o.setName('livello').setDescription('Livello').setRequired(true).setMinValue(0).setMaxValue(150)))
    .addSubcommand((s) => s.setName('xp').setDescription('Ti aggiunge esperienza, come se chattassi')
      .addIntegerOption((o) => o.setName('quanta').setDescription('XP da aggiungere').setRequired(true).setMinValue(1).setMaxValue(10_000_000)))
    .addSubcommand((s) => s.setName('giornaliero').setDescription('Rimette il giornaliero disponibile, con la serie che vuoi')
      .addIntegerOption((o) => o.setName('serie').setDescription('Giorni di fila già fatti').setRequired(true).setMinValue(0).setMaxValue(365)))
    .addSubcommand((s) => s.setName('prigione').setDescription('Il pannello della prigione: puoi premere tutto con un ban finto'))
    .addSubcommand((s) => s.setName('colori').setDescription('Ripubblica il pannello del canale colori'))
    .addSubcommand((s) => s.setName('classifica').setDescription('La classifica settimanale: anteprima solo per te, o pubblicala adesso')
      .addBooleanOption((o) => o.setName('pubblica').setDescription('Pubblica davvero: ruoli, stelle e XP della settimana azzerati (di base no)')))
    .addSubcommand((s) => s.setName('reset').setDescription('Ti rimette a zero: livello, stelle, giornaliero e ban finto'))
    .addSubcommand((s) => s.setName('accesso').setDescription('Dai o togli la modalità test a qualcuno (solo owner)')
      .addUserOption((o) => o.setName('utente').setDescription('Chi').setRequired(true))
      .addBooleanOption((o) => o.setName('attiva').setDescription('Sì = può usare /test').setRequired(true))),

  async execute(i) {
    if (!isTester(i.member)) return fail(i, 'La modalità test è solo per l\'owner del server.');
    const sub = i.options.getSubcommand();
    const me = i.member;

    if (sub === 'stelle') {
      const n = i.options.getInteger('quante') ?? MAX_STARS;
      await setStars(me.id, n);
      return reply(i, `${e.moneta} Ora hai **${fmt(n)}** stelle.`);
    }
    if (sub === 'livello') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const level = i.options.getInteger('livello');
      const r = await setXp(me, xpForLevel(level), { channel: i.channel });
      return reply(i, `${e.classifica} Livello **${r.before} → ${level}**. ${level > r.before ? 'Il messaggio di level up è qui nel canale.' : 'Ruoli dei livelli sistemati.'}`);
    }
    if (sub === 'xp') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const r = await addXp(me, i.options.getInteger('quanta'), { channel: i.channel });
      const p = levelFromXp(r.xp);
      return reply(i, `${e.fulmine} Ora hai **${fmt(r.xp)}** XP · livello **${r.level}** (${fmt(p.into)}/${fmt(p.need)} per il prossimo).`);
    }
    if (sub === 'giornaliero') {
      const n = i.options.getInteger('serie');
      await setStreak(me.id, n);
      return reply(i, `${e.calendario} Giornaliero di nuovo disponibile: col prossimo /giornaliero la serie sarà di **${n + 1}** giorni.`);
    }
    if (sub === 'prigione') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      clearTestJail(me.id);
      testJailRow(me.id, i.client.user.id);
      const panel = await jailPanel(i.guild);
      await i.editReply({ ...panel, flags: MessageFlags.IsComponentsV2 });
      return i.followUp({ embeds: [tag(new EmbedBuilder(), 'test').setColor(0x8a90b8).setDescription(
        `${e.info} Hai un **ban finto** di 1 giorno (regola 1.1): premi i pulsanti qui sopra come farebbe un bannato.\n${e.reply} L'appello arriva davvero allo staff, con scritto **[PROVA]**. Accettarlo o rifiutarlo non tocca i tuoi ruoli.`)], flags: MessageFlags.Ephemeral });
    }
    if (sub === 'colori') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await saveFile('meta/colori', Buffer.from('null'));
      const r = await publishColors(i.guild);
      return reply(i, r.skipped ? `${e.attenzione} ${r.skipped}` : `${e.spunta} Pannello colori pubblicato in **#${r.channel}** (${r.published} messaggi).`);
    }
    if (sub === 'classifica') {
      if (i.options.getBoolean('pubblica') && !isOwner(i.member)) return reply(i, `${e.croce} Pubblicarla davvero può farlo solo l'owner.`);
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      if (!i.options.getBoolean('pubblica')) {
        const r = await runWeekly(i.guild, { preview: true });
        if (r.empty) return reply(i, `${e.info} Nessuno ha ancora XP questa settimana: l'anteprima è vuota.`);
        const { flags, ...rest } = r.payload;
        return i.editReply({ ...rest, flags, allowedMentions: { parse: [] } });
      }
      const r = await runWeekly(i.guild);
      return reply(i, r.empty ? `${e.info} Nessuno aveva XP questa settimana: niente post, si riparte da adesso.`
        : `${e.spunta} Classifica ${r.posted ? `pubblicata in **#${r.channel}**` : '**non pubblicata** (canale classifica non trovato)'}: ${r.top.join(', ')}. XP della settimana azzerati.`);
    }
    if (sub === 'reset') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await setXp(me, 0, { announce: false });
      await setStars(me.id, 0);
      await setStreak(me.id, 0);
      clearTestJail(me.id);
      return reply(i, `${e.spunta} Tutto a zero: livello 0, nessuna stella, serie azzerata, ban finto tolto.`);
    }
    if (sub === 'accesso') {
      if (!isOwner(me)) return fail(i, 'Solo l\'owner del server può dare la modalità test.');
      const user = i.options.getUser('utente');
      const on = i.options.getBoolean('attiva');
      updateSettings('test', (v) => { v.users = on ? [...new Set([...v.users, user.id])] : v.users.filter((id) => id !== user.id); });
      return reply(i, `${on ? e.spunta : e.croce} ${user} ${on ? 'ora può' : 'non può più'} usare **/test**.\n-# Con la modalità test: ${getSettings('test').users.map((id) => `<@${id}>`).join(', ') || 'solo tu'}`);
    }
  },
};
