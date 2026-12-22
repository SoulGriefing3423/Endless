// /staff: livello staff, classifica dello staff e punti bonus (dati o tolti da chi decide).
import { AttachmentBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { addBonus, isStaff, pointsOf, rankOf, staffBoard, staffCard } from '../lib/stafflevels.js';
import { canDecide } from '../lib/applications.js';
import { fail, fit } from '../lib/commandUtils.js';

const fmt = (n) => Number(n).toLocaleString('it-IT');

export default {
  data: new SlashCommandBuilder().setName('staff').setDescription('Livelli dello staff')
    .addSubcommand((s) => s.setName('livello').setDescription('Punti, livello e prossimo grado')
      .addUserOption((o) => o.setName('utente').setDescription('Di chi (lascia vuoto per te)')))
    .addSubcommand((s) => s.setName('classifica').setDescription('Lo staff con più punti'))
    .addSubcommand((s) => s.setName('bonus').setDescription('Dai o togli punti a uno staffer (Owner e Staff Manager)')
      .addUserOption((o) => o.setName('utente').setDescription('Lo staffer').setRequired(true))
      .addIntegerOption((o) => o.setName('punti').setDescription('Da -500 a 500 (negativo per togliere)').setRequired(true).setMinValue(-500).setMaxValue(500))
      .addStringOption((o) => o.setName('motivo').setDescription('Perché').setRequired(true).setMaxLength(200))),
  async execute(interaction) {
    const member = interaction.member;
    const sub = interaction.options.getSubcommand();

    if (sub === 'livello') {
      const target = interaction.options.getMember('utente') ?? member;
      if (!isStaff(member)) return fail(interaction, 'I livelli staff sono solo per lo staff.');
      if (!isStaff(target)) return fail(interaction, `${target} non fa parte dello staff.`);
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      return interaction.editReply({ files: [new AttachmentBuilder(await staffCard(target), { name: 'livello-staff.png' })] });
    }

    if (sub === 'classifica') {
      if (!isStaff(member)) return fail(interaction, 'La classifica dello staff è solo per lo staff.');
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const rows = await staffBoard(interaction.guild, 15);
      if (!rows.length) return interaction.editReply('Ancora nessun punto.');
      const medal = ['🥇', '🥈', '🥉'];
      const lines = rows.map((r, n) => `${medal[n] ?? `**${n + 1}.**`} ${r.member} · livello **${r.level}** · ${fmt(r.total)} punti${rankOf(r.member).current ? ` · ${rankOf(r.member).current.name}` : ''}`);
      return interaction.editReply({ content: `📊 **Classifica staff**\n${fit(lines, 1900)}`, allowedMentions: { parse: [] } });
    }

    if (sub === 'bonus') {
      if (!canDecide(member)) return fail(interaction, 'I punti bonus li danno solo Owner, Co Owner, Supervisor, Admin e Staff Manager.');
      const target = interaction.options.getMember('utente');
      if (!target || !isStaff(target)) return fail(interaction, 'Puoi dare punti solo a chi è nello staff.');
      if (target.id === member.id) return fail(interaction, 'Non puoi darti punti da solo.');
      const points = interaction.options.getInteger('punti');
      if (!points) return fail(interaction, 'Scrivi un numero diverso da 0.');
      const reason = interaction.options.getString('motivo').trim();
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await addBonus(target.id, points, reason, member.id);
      const d = await pointsOf(target.id);
      await target.send(`📊 ${points > 0 ? `Hai ricevuto **+${fmt(points)}**` : `Ti sono stati tolti **${fmt(-points)}**`} punti staff su **${interaction.guild.name}**: ${reason}\nOra sei al livello **${d.level}** (${fmt(d.total)} punti).`).catch(() => {});
      return interaction.editReply({ content: `${points > 0 ? '➕' : '➖'} ${fmt(Math.abs(points))} punti a ${target} (${reason}). Ora è al livello **${d.level}** · ${fmt(d.total)} punti.`, allowedMentions: { parse: [] } });
    }
  },
};
