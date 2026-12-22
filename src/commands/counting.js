// /counting: statistiche, classifica e (per chi gestisce il server) il conto a mano.
import { AttachmentBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { boardCard, countingChannel, countingState, setCount, statsCard } from '../lib/counting.js';
import { getSettings } from '../lib/settings.js';
import { fail } from '../lib/commandUtils.js';

const fmt = (n) => Number(n).toLocaleString('it-IT');

export default {
  data: new SlashCommandBuilder().setName('counting').setDescription('Il gioco del conto insieme')
    .addSubcommand((s) => s.setName('statistiche').setDescription('Numeri giusti, errori e record')
      .addUserOption((o) => o.setName('utente').setDescription('Di chi (lascia vuoto per te)')))
    .addSubcommand((s) => s.setName('classifica').setDescription('Chi ha contato di più'))
    .addSubcommand((s) => s.setName('imposta').setDescription('Rimetti il conto a mano (chi gestisce il server)')
      .addIntegerOption((o) => o.setName('numero').setDescription('L\'ultimo numero giusto (il prossimo sarà questo +1)').setRequired(true).setMinValue(0).setMaxValue(1_000_000_000))
      .addIntegerOption((o) => o.setName('salvataggi').setDescription('Quanti salvataggi ha il server').setMinValue(0).setMaxValue(10))),
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'statistiche') {
      const target = interaction.options.getMember('utente') ?? interaction.member;
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      return interaction.editReply({ files: [new AttachmentBuilder(await statsCard(target), { name: 'counting-me.png' })] });
    }
    if (sub === 'classifica') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      return interaction.editReply({ files: [new AttachmentBuilder(await boardCard(interaction.guild), { name: 'counting-top.png' })] });
    }
    if (sub === 'imposta') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) return fail(interaction, 'Solo chi gestisce il server può cambiare il conto.');
      const n = interaction.options.getInteger('numero');
      const saves = interaction.options.getInteger('salvataggi');
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await setCount(n, saves);
      const st = await countingState();
      const channel = countingChannel(interaction.guild);
      await channel?.send({ content: `🔧 ${interaction.member} ha rimesso il conto: il prossimo numero è **${fmt(st.current + 1)}**.`, allowedMentions: { parse: [] } }).catch(() => {});
      return interaction.editReply({
        content: `✅ Fatto: il prossimo numero è **${fmt(st.current + 1)}** · salvataggi **${st.saves}/${getSettings('counting').maxSaves}**.`,
      });
    }
    return null;
  },
};
