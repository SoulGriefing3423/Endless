import { AttachmentBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { scanGuild } from '../lib/scanner.js';
import { buildReport } from '../lib/report.js';
import { embed } from '../lib/theme.js';

export default {
  data: new SlashCommandBuilder()
    .setName('scan')
    .setDescription('Analizza il server: stile, struttura e bot da sostituire')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const snapshot = await scanGuild(interaction.guild);
    const report = buildReport(snapshot);
    await interaction.editReply({
      embeds: [embed().setTitle('🔍 Scansione completata').setDescription(
        `**${snapshot.bots.length}** bot esterni: ${snapshot.bots.map((b) => b.name).join(', ') || 'nessuno'}\n` +
        `**${snapshot.roles.length}** ruoli · **${snapshot.structure.reduce((n, g) => n + g.channels.length, 0)}** canali · **${snapshot.emojis.length}** emoji`,
      )],
      files: [
        new AttachmentBuilder(Buffer.from(report), { name: 'REPORT.md' }),
        new AttachmentBuilder(Buffer.from(JSON.stringify(snapshot, null, 2)), { name: 'server.json' }),
      ],
    });
  },
};
