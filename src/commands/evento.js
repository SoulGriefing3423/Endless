// /evento: lo staff organizza un evento in vocale (annuncio, "Ci sono", stelle a chi partecipa).
import { ChannelType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { cancelEvent, canHost, createEvent, endEvent, openEvents, parseWhen } from '../lib/serverevents.js';
import { fail, ok } from '../lib/commandUtils.js';

const pick = (o) => o.setName('evento').setDescription('Quale').setRequired(true).setAutocomplete(true);
export default {
  data: new SlashCommandBuilder().setName('evento').setDescription('Organizza un evento in vocale (staff)')
    .addSubcommand((s) => s.setName('crea').setDescription('Crea l\'evento e l\'annuncio in news')
      .addStringOption((o) => o.setName('titolo').setDescription('Es. Serata giochi').setRequired(true).setMinLength(3).setMaxLength(60))
      .addStringOption((o) => o.setName('quando').setDescription('Es. 27/12 21:30, domani 21, sabato 21:30, tra 2 ore').setRequired(true).setMaxLength(40))
      .addStringOption((o) => o.setName('descrizione').setDescription('Cosa si fa').setMaxLength(160))
      .addIntegerOption((o) => o.setName('stelle').setDescription('Stelle a chi partecipa (0-1000, di base 300)').setMinValue(0).setMaxValue(1000))
      .addIntegerOption((o) => o.setName('durata').setDescription('Minuti (di base 90)').setMinValue(15).setMaxValue(360))
      .addChannelOption((o) => o.setName('canale').setDescription('La vocale (di base quella degli eventi)').addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)))
    .addSubcommand((s) => s.setName('chiudi').setDescription('Finisce adesso e dà le stelle a chi c\'era').addStringOption(pick))
    .addSubcommand((s) => s.setName('annulla').setDescription('Annulla un evento che non è ancora iniziato').addStringOption(pick)),

  async autocomplete(i) {
    const q = i.options.getFocused().toLowerCase();
    const list = canHost(i.member) ? await openEvents() : [];
    await i.respond(list.filter((x) => x.title.toLowerCase().includes(q)).slice(0, 25).map((x) => ({ name: `${x.title}${x.status === 'live' ? ' · in corso' : ''}`.slice(0, 100), value: String(x.id) })));
  },

  async execute(i) {
    if (!canHost(i.member)) return fail(i, 'Gli eventi li organizzano gli Event Manager e lo staff più alto.');
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const sub = i.options.getSubcommand();
    if (sub === 'crea') {
      const ev = await createEvent(i.member, {
        title: i.options.getString('titolo', true).trim(), about: i.options.getString('descrizione')?.trim() || null, startsAt: parseWhen(i.options.getString('quando', true)),
        minutes: i.options.getInteger('durata') ?? 90, voice: i.options.getChannel('canale'), stars: i.options.getInteger('stelle') ?? 300,
      });
      return ok(i, `Evento creato: **${ev.title}**, <t:${Math.floor(Number(ev.starts_at) / 1000)}:F>.\nL'annuncio è in <#${ev.channel_id}>. Quando inizia taggo chi ha premuto **Ci sono**, e alla fine do le stelle da solo.`);
    }
    const id = Number(i.options.getString('evento', true)) || 0;
    if (sub === 'chiudi') {
      const r = await endEvent(i.guild, id);
      return r ? ok(i, `Evento finito: stelle a **${r.rewarded}** ${r.rewarded === 1 ? 'persona' : 'persone'}.`) : fail(i, 'Questo evento non è in corso: scegli dall\'elenco.');
    }
    const ev = await cancelEvent(i.guild, id);
    return ev ? ok(i, `**${ev.title}** annullato: ho avvisato chi aveva detto di esserci.`) : fail(i, 'Si annulla solo un evento non ancora iniziato: scegli dall\'elenco.');
  },
};
