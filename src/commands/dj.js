// /dj: sistemi la coda da qualsiasi canale (Endless Titanium).
// In più le canzoni di un DJ non le può saltare chi non è DJ o staff.
import { SlashCommandBuilder } from 'discord.js';
import { clearQueue, moveTrack, removeTrack, sessionOf } from '../lib/music.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('dj').setDescription('Sistema la coda della musica da qualsiasi canale (Endless Titanium)')
    .addSubcommand((s) => s.setName('sposta').setDescription('Sposta una canzone nella coda')
      .addIntegerOption((o) => o.setName('da').setDescription('Posizione attuale (1 = la prossima)').setRequired(true).setMinValue(1))
      .addIntegerOption((o) => o.setName('a').setDescription('Nuova posizione (1 = la prossima)').setRequired(true).setMinValue(1)))
    .addSubcommand((s) => s.setName('togli').setDescription('Togli una canzone dalla coda')
      .addIntegerOption((o) => o.setName('posizione').setDescription('Posizione (1 = la prossima)').setRequired(true).setMinValue(1)))
    .addSubcommand((s) => s.setName('svuota').setDescription('Svuota la coda (la canzone di adesso continua)')),
  async execute(interaction) {
    const gate = tierGate(interaction.member, 'titanium', isTester(interaction.member));
    if (gate) return fail(interaction, gate);
    const s = sessionOf(interaction.guildId);
    if (!s || !s.queue.length) return fail(interaction, 'La coda è vuota.');
    const sub = interaction.options.getSubcommand();
    if (sub === 'svuota') return ok(interaction, `Coda svuotata: tolte **${clearQueue(s)}** canzoni.`);
    if (sub === 'togli') {
      const t = removeTrack(s, interaction.options.getInteger('posizione'));
      return t ? ok(interaction, `Tolta dalla coda: **${t.title}**.`) : fail(interaction, `In coda ci sono ${s.queue.length} canzoni.`);
    }
    const t = moveTrack(s, interaction.options.getInteger('da'), interaction.options.getInteger('a'));
    return t ? ok(interaction, `Spostata **${t.title}** in posizione ${Math.min(interaction.options.getInteger('a'), s.queue.length)}.`) : fail(interaction, `In coda ci sono ${s.queue.length} canzoni.`);
  },
};
