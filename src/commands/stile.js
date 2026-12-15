import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { latestBackup, planRestyle, planSize, planText } from '../lib/restyle.js';
import { savePending } from '../lib/restylePending.js';
import { isTrusted } from '../lib/ownerOnly.js';
import { fail } from '../lib/commandUtils.js';
import { embed, e } from '../lib/theme.js';

const PARTS = { all: 'nomi e permessi', names: 'solo nomi', perms: 'solo permessi' };

export default {
  data: new SlashCommandBuilder()
    .setName('stile')
    .setDescription('Sistema nomi e permessi di ruoli e canali nello stile di Endless')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s.setName('anteprima').setDescription('Mostra cosa cambierebbe, poi puoi applicare con un pulsante')
      .addStringOption((o) => o.setName('cosa').setDescription('Cosa sistemare (predefinito: tutto)')
        .addChoices(...Object.entries(PARTS).map(([value, name]) => ({ name, value })))))
    .addSubcommand((s) => s.setName('ripristina').setDescription('Annulla l\'ultima modifica fatta con /stile')),

  async execute(interaction) {
    if (!isTrusted(interaction)) return fail(interaction, 'Solo il proprietario (o chi è in whitelist) può usare /stile.');
    const sub = interaction.options.getSubcommand();

    if (sub === 'ripristina') {
      const backup = await latestBackup();
      if (!backup) return fail(interaction, 'Non c\'è nessuna modifica da annullare.');
      const n = backup.data.roles.length + backup.data.channels.length + backup.data.overwrites.length;
      return interaction.reply({
        embeds: [embed().setDescription(`# ${e.archivio} **Ripristino**\n${e.reply} Rimetto com'erano **${n}** elementi modificati <t:${Math.floor(backup.data.createdAt / 1000)}:R>.`)],
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('stile:restore').setLabel('Ripristina').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId('stile:cancel').setLabel('Annulla').setStyle(ButtonStyle.Secondary),
        )],
        flags: MessageFlags.Ephemeral,
      });
    }

    const parts = interaction.options.getString('cosa') ?? 'all';
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const plan = await planRestyle(interaction.guild);
    if (parts === 'names') { plan.roleAdmin = []; plan.overwrites = []; }
    if (parts === 'perms') { plan.roleNames = []; plan.categories = []; }
    savePending(interaction.user.id, plan, parts);

    const total = planSize(plan);
    const desc = [
      `# ${e.scintille} **Anteprima stile**`,
      `${e.reply} Niente è stato ancora modificato. Leggi il file allegato prima di applicare.`,
      '',
      `**__${e.appunti} ・ COSA CAMBIA__**`,
      `・ Ruoli rinominati: **${plan.roleNames.length}**`,
      `・ Ruoli a cui tolgo Amministratore: **${plan.roleAdmin.length}**${plan.roleAdmin.length ? ` (${plan.roleAdmin.map((r) => r.name).join(', ')})` : ''}`,
      `・ Categorie rinominate: **${plan.categories.length}**`,
      `・ Canali nascosti a quarantena/prigione: **${plan.overwrites.length}**`,
      `・ Da valutare a mano: **${plan.notes.length}** (il bot non li tocca)`,
      '',
      `${e.archivio} Prima di applicare salvo un backup: con \`/stile ripristina\` torni indietro.`,
    ].join('\n').slice(0, 4000);

    return interaction.editReply({
      embeds: [embed().setDescription(desc)],
      files: [new AttachmentBuilder(Buffer.from(planText(plan), 'utf8'), { name: 'anteprima-stile.txt' })],
      components: total ? [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('stile:apply').setLabel(`Applica ${total} modifiche`).setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('stile:cancel').setLabel('Annulla').setStyle(ButtonStyle.Secondary),
      )] : [],
    });
  },
};
