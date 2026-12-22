import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { isLocked, lockdown, lockedChannels, unlock } from '../lib/security.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder()
    .setName('lockdown')
    .setDescription('Blocca o sblocca la scrittura in tutto il server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) =>
      s.setName('attiva').setDescription('Nessuno potrà scrivere nei canali pubblici')
        .addStringOption((o) => o.setName('motivo').setDescription('Perché').setMaxLength(400))
        .addIntegerOption((o) => o.setName('minuti').setDescription('Sblocca da solo dopo questi minuti').setMinValue(1).setMaxValue(1440)),
    )
    .addSubcommand((s) => s.setName('disattiva').setDescription('Riporta i canali com\'erano prima')),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (interaction.options.getSubcommand() === 'attiva') {
      if (await isLocked()) return fail(interaction, 'Il server è già in lockdown.');
      const reason = interaction.options.getString('motivo') ?? 'Lockdown manuale';
      const n = await lockdown(interaction.guild, reason, interaction.user, interaction.options.getInteger('minuti'));
      return ok(interaction, `Lockdown attivo: **${n}** canali bloccati.`);
    }
    if (!(await lockedChannels())) return fail(interaction, 'Il server non è in lockdown.');
    const n = await unlock(interaction.guild, 'Lockdown terminato dallo staff', interaction.user);
    const left = await lockedChannels();
    return ok(interaction, `Lockdown terminato: **${n}** canali sbloccati.${left ? `\n⚠️ **${left}** non si sono riaperti: controlla i permessi del bot e rifai \`/lockdown disattiva\`.` : ''}`);
  },
};
