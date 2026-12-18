import { EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { MAX_STARS, fmt, romeDay, setStars, setStreak } from '../lib/economy.js';
import { addXp, getLevelRow, levelFromXp, setXp, xpForLevel } from '../lib/levels.js';
import { jailPanel } from '../lib/jail.js';
import { publishColors } from '../lib/colors.js';
import { run, saveFile } from '../lib/db.js';
import { updateSettings, getSettings } from '../lib/settings.js';
import { clearTestJail, isOwner, isTester, testJailRow } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';
import { runWeekly } from '../lib/weekly.js';
import { addDays, expireStreaks, forgetSeen, giorni, syncStreakRoles } from '../lib/streak.js';
import { publishAccountPanel } from '../lib/account.js';
import { publishStaffRules } from '../lib/staffrules.js';
import { dropChannel, publishGamesPanel, spawnChest } from '../lib/games.js';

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
    .addSubcommand((s) => s.setName('streak').setDescription('Ti mette una streak: col prossimo messaggio arriva il DM con i premi')
      .addIntegerOption((o) => o.setName('giorni').setDescription('A quanti giorni arrivi col prossimo messaggio (es. 7 = traguardo)').setMinValue(1).setMaxValue(1000).setRequired(true))
      .addIntegerOption((o) => o.setName('protezioni').setDescription('Quante protezioni hai (di base 0)').setMinValue(0).setMaxValue(10))
      .addBooleanOption((o) => o.setName('perdi').setDescription('Invece: fai finire subito una streak di quei giorni (arriva il DM di fine streak)')))
    .addSubcommand((s) => s.setName('staff').setDescription('Ripubblica il regolamento dello staff'))
    .addSubcommand((s) => s.setName('account').setDescription('Ripubblica il pannello del canale "il mio account"'))
    .addSubcommand((s) => s.setName('giochi').setDescription('Ripubblica il pannello del canale dei giochi'))
    .addSubcommand((s) => s.setName('forziere').setDescription('Fa comparire subito un forziere in chat')
      .addIntegerOption((o) => o.setName('stelle').setDescription('Quante stelle dentro (di base a caso)').setMinValue(1).setMaxValue(100000)))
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
      const { version, ...panel } = await jailPanel(i.guild);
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
        const { flags, ping, ...rest } = r.payload;
        return i.editReply({ ...rest, flags, allowedMentions: { parse: [] } });
      }
      const r = await runWeekly(i.guild);
      return reply(i, r.empty ? `${e.info} Nessuno aveva XP questa settimana: niente post, si riparte da adesso.`
        : `${e.spunta} Classifica ${r.posted ? `pubblicata in **#${r.channel}**` : '**non pubblicata** (canale classifica non trovato)'}: ${r.top.join(', ')}. XP della settimana azzerati.`);
    }
    if (sub === 'streak') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const n = i.options.getInteger('giorni'); const freezes = i.options.getInteger('protezioni') ?? 0;
      const today = romeDay();
      await run('INSERT INTO streaks (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', me.id);
      forgetSeen(me.id);
      if (i.options.getBoolean('perdi')) {
        const last = addDays(today, -3);
        await run('UPDATE streaks SET current = ?, best = CASE WHEN best > ? THEN best ELSE ? END, last_day = ?, days = ?, frozen = ?, freezes = 0, dm_off = 0 WHERE user_id = ?',
          n, n, n, last, JSON.stringify(Array.from({ length: Math.min(n, 40) }, (_, k) => addDays(last, -k)).reverse()), '[]', me.id);
        await syncStreakRoles(me, n);
        const lost = await expireStreaks(i.guild);
        return reply(i, `${e.fiamma} Streak di ${giorni(n)} finita (${lost.length ? 'ti è arrivato il DM di fine streak' : 'niente DM: serve almeno 2 giorni'}). Ruoli della streak tolti. Col prossimo messaggio ne parte una nuova.`);
      }
      const prev = n - 1; const last = addDays(today, -1);
      await run('UPDATE streaks SET current = ?, best = CASE WHEN best > ? THEN best ELSE ? END, last_day = ?, days = ?, frozen = ?, freezes = ?, dm_off = 0, reminded_day = NULL WHERE user_id = ?',
        prev, prev, prev, prev ? last : null, JSON.stringify(Array.from({ length: Math.min(prev, 40) }, (_, k) => addDays(last, -k)).reverse()), '[]', freezes, me.id);
      return reply(i, `${e.fiamma} Fatto: sei a ${giorni(prev)} di streak${freezes ? ` con ${freezes} protezioni` : ''}. **Scrivi un messaggio in chat**: arrivi a ${giorni(n)} e ti arriva il DM con i premi (messaggi privati riattivati).`);
    }
    if (sub === 'staff') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const r = await publishStaffRules(i.guild, { force: true });
      return reply(i, r.skipped ? `${e.attenzione} ${r.skipped}` : `${e.spunta} Regolamento staff pubblicato in **#${r.channel}** (${r.published} messaggi).`);
    }
    if (sub === 'account') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const r = await publishAccountPanel(i.guild, { force: true });
      return reply(i, `${e.spunta} Pannello pubblicato in **#${r.channel}**${r.created ? ' (canale creato adesso)' : ''}.`);
    }
    if (sub === 'giochi') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const r = await publishGamesPanel(i.guild, { force: true });
      return reply(i, r.skipped ? `${e.attenzione} ${r.skipped}` : `${e.spunta} Pannello dei giochi pubblicato in **#${r.channel}**.`);
    }
    if (sub === 'forziere') {
      const channel = dropChannel(i.guild);
      if (!channel) return reply(i, `${e.attenzione} Non trovo la chat dove far comparire il forziere.`);
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await spawnChest(channel, i.options.getInteger('stelle'));
      return reply(i, `${e.spunta} Forziere comparso in ${channel}: il primo che lo apre vince.`);
    }
    if (sub === 'reset') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await setXp(me, 0, { announce: false });
      await setStars(me.id, 0);
      await setStreak(me.id, 0);
      clearTestJail(me.id);
      await run('DELETE FROM streaks WHERE user_id = ?', me.id);
      forgetSeen(me.id);
      await syncStreakRoles(me, 0);
      return reply(i, `${e.spunta} Tutto a zero: livello 0, nessuna stella, serie e streak azzerate, ban finto tolto.`);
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
