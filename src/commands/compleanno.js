// /compleanno: segni il giorno (senza anno) e il bot ti fa gli auguri in general.
import { AttachmentBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { birthdayOf, dateText, MONTHS, removeBirthday, setBirthday, upcoming } from '../lib/birthday.js';
import { getSettings } from '../lib/settings.js';
import { verticalInfo } from '../lib/cards.js';
import { fail, ok } from '../lib/commandUtils.js';

const LOOKS = [['#ff8fb1', '#e0457b'], ['#ffe08a', '#e09a1f'], ['#a77bff', '#7344e0'], ['#5ef0b0', '#1fae74'], ['#7fd0ff', '#3498db'], ['#ff9b6b', '#e0602b']];
const inDays = (n) => (n === 0 ? 'oggi!' : n === 1 ? 'domani' : `tra ${n} giorni`);

export default {
  data: new SlashCommandBuilder().setName('compleanno').setDescription('Il tuo compleanno: auguri, un ruolo per un giorno e stelle')
    .addSubcommand((s) => s.setName('imposta').setDescription('Segna il tuo giorno (senza anno; lo vedono tutti)')
      .addIntegerOption((o) => o.setName('giorno').setDescription('Il giorno').setRequired(true).setMinValue(1).setMaxValue(31))
      .addIntegerOption((o) => o.setName('mese').setDescription('Il mese').setRequired(true).addChoices(...MONTHS.map((name, k) => ({ name, value: k + 1 })))))
    .addSubcommand((s) => s.setName('prossimi').setDescription('I prossimi compleanni del server'))
    .addSubcommand((s) => s.setName('togli').setDescription('Cancella la tua data')),
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'prossimi') {
      await interaction.deferReply();
      const list = await upcoming(interaction.guild);
      if (!list.length) return interaction.editReply('🎂 Nessuno ha ancora segnato il compleanno: comincia tu con `/compleanno imposta`.');
      const img = await verticalInfo({
        colors: ['#ff9ccb', '#e0457b'], heading: 'PROSSIMI COMPLEANNI',
        facts: list.map((b, k) => ({ icon: b.days === 0 ? 'gift' : 'star', colors: LOOKS[k % LOOKS.length], title: b.member.displayName, text: `${dateText(b.day, b.month)} · ${inDays(b.days)}` })),
        footer: 'Segna il tuo con /compleanno imposta',
      });
      return interaction.editReply({ files: [new AttachmentBuilder(img, { name: 'compleanni.png' })] });
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (sub === 'togli') return await removeBirthday(interaction.user.id) ? ok(interaction, 'Data cancellata.') : fail(interaction, 'Non avevi segnato nessuna data.');
    const day = interaction.options.getInteger('giorno', true), month = interaction.options.getInteger('mese', true);
    const r = await setBirthday(interaction.user.id, day, month);
    const { stars, waitDays } = getSettings('birthday');
    if (r.same) { const b = await birthdayOf(interaction.user.id); return ok(interaction, `Era già segnato: **${dateText(Number(b.day), Number(b.month))}**.`); }
    return ok(interaction, `Segnato: **${dateText(day, month)}** 🎂\nQuel giorno ti faccio gli auguri in general, con un ruolo speciale e **${stars.toLocaleString('it-IT')} stelle**.\n-# Le stelle arrivano se la data è segnata da almeno ${waitDays} giorni.`);
  },
};
