import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { appealChannel, durationText, listJail, setupJail } from '../lib/jail.js';
import { updateSettings } from '../lib/settings.js';
import { fail, ok } from '../lib/commandUtils.js';
import { embed, e } from '../lib/theme.js';
import { tag } from '../lib/banners.js';

export default {
  data: new SlashCommandBuilder()
    .setName('prigione')
    .setDescription('Gestisci la prigione dei bannati')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s.setName('configura').setDescription('Imposta permessi e pannello della prigione')
      .addRoleOption((o) => o.setName('ruolo').setDescription('Ruolo dei bannati (default: ・bannato)'))
      .addChannelOption((o) => o.setName('canale').setDescription('Canale prigione (default: 🔨・bannato)').addChannelTypes(ChannelType.GuildText))
      .addChannelOption((o) => o.setName('appelli').setDescription('Dove arrivano gli appelli (default: staff-chat)').addChannelTypes(ChannelType.GuildText))
      .addIntegerOption((o) => o.setName('attesa_appello').setDescription('Ore di attesa dopo un appello rifiutato').setMinValue(0).setMaxValue(720)))
    .addSubcommand((s) => s.setName('lista').setDescription('Chi è in prigione adesso')),
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'lista') {
      const rows = await listJail();
      const lines = rows.slice(0, 25).map((r) => `・ <@${r.user_id}> ・ ${durationText(r)}\n${e.reply} ${r.reason ?? 'Nessun motivo'}${r.appeal_status === 'pending' ? ` ・ ${e.transfer} appello in attesa` : ''}`);
      return interaction.reply({
        embeds: [tag(embed(), 'prigione').setDescription(`# ${e.hammer} **Prigione**\n${e.reply} ${rows.length} detenut${rows.length === 1 ? 'o/a' : 'i'}\n\n${lines.join('\n') || '*Vuota, tutti bravi!*'}`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    const role = interaction.options.getRole('ruolo');
    const channel = interaction.options.getChannel('canale');
    const appeals = interaction.options.getChannel('appelli');
    const hours = interaction.options.getInteger('attesa_appello');
    updateSettings('jail', (v) => {
      if (role) v.role = role.id;
      if (channel) { v.channel = channel.id; v.panelMessageId = null; }
      if (appeals) v.appealChannel = appeals.id;
      if (hours !== null) v.appealCooldownHours = hours;
    });

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const res = await setupJail(interaction.guild);
      const ap = appealChannel(interaction.guild);
      return ok(interaction, [
        '**Prigione pronta!**',
        `${e.reply} Ruolo: ${res.role} ・ Canale: ${res.channel}`,
        `${e.reply} Appelli: ${ap ?? '⚠️ nessun canale trovato'}`,
        `${e.reply} Sistemati ${res.changed} canali/categorie`,
        `${e.reply} Un bannato vede solo: ${res.visible.map((n) => `**${n}**`).join(', ') || 'nessun canale ⚠️'}`,
        '',
        `${e.timer} Ricorda: ruoli con **Amministratore** vedono tutto lo stesso, ma il bot li toglie quando banna.`,
      ].join('\n'));
    } catch (err) {
      return fail(interaction, err.message);
    }
  },
};
