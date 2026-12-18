// /tema: i colori della tua scheda account, di /rank e del tuo club (Endless Premium).
import { AttachmentBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { THEMES, setPerks, themeByKey } from '../lib/perks.js';
import { accountPayload } from '../lib/account.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('tema').setDescription('Cambia i colori della tua scheda account e di /rank (Endless Premium)')
    .addStringOption((o) => o.setName('tema').setDescription('Il tema').setRequired(true)
      .addChoices(...THEMES.map((t) => ({ name: t.name, value: t.key })), { name: 'Nessuno (colori normali)', value: 'nessuno' })),
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'premium', isTester(member));
    if (gate) return fail(interaction, gate);
    const key = interaction.options.getString('tema');
    const theme = themeByKey(key);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await setPerks(member.id, { theme: theme?.key ?? null });
    // anteprima: la tua scheda con il tema nuovo
    const preview = await accountPayload(member, { own: false });
    return interaction.editReply({
      flags: MessageFlags.IsComponentsV2,
      components: preview.components,
      files: preview.files,
    }).then(() => interaction.followUp({ flags: MessageFlags.Ephemeral, content: theme ? `🎨 Tema **${theme.name}** attivo: scheda account, /rank e il tuo club.` : '🎨 Tema tolto: colori normali.' }));
  },
};
