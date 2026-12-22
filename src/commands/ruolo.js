// /ruolo: il tuo ruolo personale, con nome e colore che scegli tu (Endless Titanium).
import { EmbedBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { removeCustomRole, setCustomRole, tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

export default {
  data: new SlashCommandBuilder().setName('ruolo').setDescription('Il tuo ruolo personale (Endless Titanium)')
    .addSubcommand((s) => s.setName('imposta').setDescription('Crea o cambia il tuo ruolo personale')
      .addStringOption((o) => o.setName('nome').setDescription('Il nome del ruolo').setRequired(true).setMaxLength(32))
      .addStringOption((o) => o.setName('colore').setDescription('Il colore, come codice: per esempio #ff66aa').setMaxLength(7)))
    .addSubcommand((s) => s.setName('togli').setDescription('Cancella il tuo ruolo personale')),
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'titanium', isTester(member));
    if (gate) return fail(interaction, gate);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const reply = (text, color = 0x5a63e1) => interaction.editReply({ embeds: [new EmbedBuilder().setColor(color).setDescription(text)] });
    if (interaction.options.getSubcommand() === 'togli') {
      const r = await removeCustomRole(member);
      return reply(r.none ? `${e.info} Non hai un ruolo personale.` : `${e.verificato} Ruolo **${r.removed}** cancellato.`, 0x2b2d31);
    }
    const r = await setCustomRole(member, interaction.options.getString('nome'), interaction.options.getString('colore'));
    if (r.error) return fail(interaction, r.error);
    return reply([
      `${e.verificato} ${r.created ? 'Ecco il tuo ruolo personale' : 'Ruolo aggiornato'}: ${r.role}`,
      r.covering ? `-# Il colore di ${r.covering} sta più in alto e copre questo: toglilo se vuoi vedere il colore del tuo ruolo.` : '',
    ].filter(Boolean).join('\n'), r.role.colors?.primaryColor ?? 0x5a63e1);
  },
};
