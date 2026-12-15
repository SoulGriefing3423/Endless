import { EmbedBuilder, MessageFlags } from 'discord.js';
import { describeColor, setColor } from '../lib/colors.js';
import { tag } from '../lib/banners.js';
import { e } from '../lib/theme.js';

// Menu del canale colori.
export default {
  prefix: 'colori',
  async execute(i, [action]) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      return await this.apply(i, action);
    } catch (err) {
      if (err.code !== 50013) throw err;
      return i.editReply({ embeds: [tag(new EmbedBuilder(), 'errore').setColor(0xe4293e)
        .setDescription(`${e.attenzione} Non riesco a darti il colore: il ruolo del bot deve stare **sopra** i ruoli dei colori. Avvisa lo staff!`)] });
    }
  },
  async apply(i, action) {
    if (action === 'clear') {
      await setColor(i.member, null);
      return i.editReply({ embeds: [tag(new EmbedBuilder(), 'colori').setColor(0x2b2d31).setDescription(`${e.spunta} Colore tolto: ora hai il colore normale.`)] });
    }
    const roleId = i.values[0];
    await setColor(i.member, roleId);
    const c = describeColor(i.guild, roleId);
    return i.editReply({ embeds: [tag(new EmbedBuilder(), 'colori').setColor(c?.role?.color || 0x2b2d31)
      .setDescription(`${e.spunta} Ora il tuo nome è **${c ? `${c.family.name} #${c.n}` : 'colorato'}**.\n-# Puoi cambiarlo quando vuoi dal canale colori.`)] });
  },
};
