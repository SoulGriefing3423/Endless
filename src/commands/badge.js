// /badge: un distintivo personale sulla tua scheda account, visibile a tutti (Endless Titanium).
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { BADGE_COLORS, checkBadge, setPerks } from '../lib/perks.js';
import { accountPayload } from '../lib/account.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('badge').setDescription('Il tuo distintivo personale sulla scheda account (Endless Titanium)')
    .addSubcommand((s) => s.setName('imposta').setDescription('Scegli testo e colore del distintivo')
      .addStringOption((o) => o.setName('testo').setDescription('Da 2 a 20 caratteri').setRequired(true).setMaxLength(20))
      .addStringOption((o) => o.setName('colore').setDescription('Il colore').setRequired(true).addChoices(...BADGE_COLORS.map((c) => ({ name: c.name, value: c.key })))))
    .addSubcommand((s) => s.setName('togli').setDescription('Togli il distintivo')),
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'titanium', isTester(member));
    if (gate) return fail(interaction, gate);
    if (interaction.options.getSubcommand() === 'togli') {
      await setPerks(member.id, { badge: null, badge_color: null });
      return interaction.reply({ flags: MessageFlags.Ephemeral, content: '🏷️ Distintivo tolto.' });
    }
    const check = checkBadge(interaction.options.getString('testo'));
    if (check.error) return fail(interaction, check.error);
    const color = BADGE_COLORS.find((c) => c.key === interaction.options.getString('colore'))?.color ?? '#f4c430';
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await setPerks(member.id, { badge: check.text, badge_color: color });
    const preview = await accountPayload(member, { own: false });
    await interaction.editReply({ flags: MessageFlags.IsComponentsV2, components: preview.components, files: preview.files });
    return interaction.followUp({ flags: MessageFlags.Ephemeral, content: `🏷️ Distintivo **${check.text}** attivo: lo vede chi guarda la tua scheda account.` });
  },
};
