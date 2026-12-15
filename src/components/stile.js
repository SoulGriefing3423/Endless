import { AttachmentBuilder } from 'discord.js';
import { applyRestyle, latestBackup, restoreBackup } from '../lib/restyle.js';
import { takePending } from '../lib/restylePending.js';
import { renameFile } from '../lib/db.js';
import { isTrusted } from '../lib/ownerOnly.js';
import { logChannel } from '../lib/security.js';
import { fail } from '../lib/commandUtils.js';
import { embed, e } from '../lib/theme.js';

const result = (title, { done, total, errors }) => embed(errors.length ? 'warning' : 'success').setDescription([
  `# ${e.verificato} **${title}**`,
  `${e.reply} Fatto: **${done}${total ? `/${total}` : ''}**`,
  ...(errors.length ? ['', `${e.attenzione} ${errors.length} errori:`, ...[...new Set(errors)].slice(0, 5).map((x) => `・ ${x}`)] : []),
].join('\n'));

export default {
  prefix: 'stile',
  async execute(interaction, [action]) {
    if (!isTrusted(interaction)) return fail(interaction, 'Solo il proprietario può farlo.');

    if (action === 'cancel') {
      takePending(interaction.user.id);
      return interaction.update({ embeds: [embed().setDescription(`${e.reply} Annullato, non ho cambiato niente.`)], components: [], files: [] });
    }

    if (action === 'apply') {
      const pending = takePending(interaction.user.id);
      if (!pending) return interaction.update({ embeds: [embed('warning').setDescription(`${e.calendario} L'anteprima è scaduta: rifai \`/stile anteprima\`.`)], components: [], files: [] });
      await interaction.update({ embeds: [embed().setDescription(`${e.loading} Sto applicando lo stile... può volerci qualche minuto.`)], components: [], files: [] });
      const res = await applyRestyle(interaction.guild, pending.plan, {
        parts: pending.parts,
        onProgress: (done, total) => interaction.editReply({ embeds: [embed().setDescription(`${e.loading} Sto applicando lo stile... **${done}/${total}**`)] }).catch(() => {}),
      });
      await interaction.editReply({ embeds: [result('Stile applicato!', res).addFields({ name: 'Tornare indietro', value: 'Usa `/stile ripristina`' })] });
      // Copia del backup anche nei log, per sicurezza.
      await logChannel(interaction.guild)?.send({
        embeds: [embed().setDescription(`${e.scintille} **/stile applicato** da ${interaction.user} ・ ${res.done} modifiche`)],
        files: [new AttachmentBuilder(Buffer.from(res.json), { name: 'backup-stile.json' })],
      }).catch(() => {});
      return;
    }

    if (action === 'restore') {
      const backup = await latestBackup();
      if (!backup) return interaction.update({ embeds: [embed().setDescription('Nessun backup trovato.')], components: [] });
      await interaction.update({ embeds: [embed().setDescription(`${e.loading} Ripristino in corso...`)], components: [] });
      const res = await restoreBackup(interaction.guild, backup.data);
      await renameFile(backup.file, backup.file.replace('backup/stile-', 'backup/ripristinato-'));
      return interaction.editReply({ embeds: [result('Ripristinato!', res)] });
    }
  },
};
