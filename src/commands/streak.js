import { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { NOTE, effective, getStreak, giorni, milestones, streakImage } from '../lib/streak.js';
import { romeDay } from '../lib/economy.js';
import { e } from '../lib/theme.js';

// La streak (tua o di un altro): solo la scheda grande, come la guida.
export default {
  data: new SlashCommandBuilder().setName('streak').setDescription('La tua streak: giorni di fila in cui hai scritto in chat')
    .addUserOption((o) => o.setName('utente').setDescription('Di chi vuoi vedere la streak')),
  async execute(interaction) {
    await interaction.deferReply();
    const user = interaction.options.getUser('utente') ?? interaction.user;
    const name = interaction.guild?.members.cache.get(user.id)?.displayName ?? user.displayName;
    const row = await getStreak(user.id);
    const today = romeDay();
    const eff = effective(row, today);
    const notes = [
      !eff.current ? { ...NOTE.time, text: 'Basta un messaggio in chat per accenderla' }
        : eff.doneToday ? { ...NOTE.record, text: 'Oggi è già segnata' } : { ...NOTE.time, text: 'Oggi non ancora: si spegne a mezzanotte' },
      { ...NOTE.info, text: `${giorni(Number(row.total_days))} in chat in tutto` },
      { ...NOTE.gift, text: `Traguardi: ${milestones().map((m) => m.days).join(' · ')} giorni` },
    ];
    const img = await streakImage(row, today, { title: `Streak di ${name}`, notes });
    await interaction.editReply({
      flags: MessageFlags.IsComponentsV2,
      components: [
        new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://streak.png').setDescription(`Streak di ${name}: ${giorni(eff.current)}`)),
        new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('account:me').setLabel('Vedi il mio account').setStyle(ButtonStyle.Secondary).setEmoji(e.fiamma)),
      ],
      files: [new AttachmentBuilder(img, { name: 'streak.png' })],
      allowedMentions: { parse: [] },
    });
  },
};
