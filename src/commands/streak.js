import {
  AttachmentBuilder, ContainerBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, SlashCommandBuilder, TextDisplayBuilder,
} from 'discord.js';
import { effective, getStreak, giorni, milestones, nextMilestone, rewardLabel, streakImage } from '../lib/streak.js';
import { fmt, romeDay } from '../lib/economy.js';
import { getSettings } from '../lib/settings.js';
import { bannerFile } from '../lib/banners.js';
import { e } from '../lib/theme.js';

// La streak (tua o di un altro) e i traguardi.
export default {
  data: new SlashCommandBuilder().setName('streak').setDescription('La tua streak: giorni di fila in cui hai scritto in chat')
    .addUserOption((o) => o.setName('utente').setDescription('Di chi vuoi vedere la streak')),
  async execute(interaction) {
    await interaction.deferReply();
    const user = interaction.options.getUser('utente') ?? interaction.user;
    const row = await getStreak(user.id);
    const today = romeDay();
    const eff = effective(row, today);
    const next = nextMilestone(eff.current);
    const c = getSettings('streak');
    const lines = [
      `### ${e.fiamma} Streak di ${user.displayName}`,
      eff.current ? `**${giorni(eff.current)}** di fila${eff.doneToday ? ' · oggi già segnata' : ' · oggi non ancora: si spegne a mezzanotte'}` : 'Nessuna streak attiva: basta un messaggio in chat per accenderla.',
      `-# Record ${giorni(eff.best)} · ${eff.freezes} ${eff.freezes === 1 ? 'protezione' : 'protezioni'} · ${giorni(Number(row.total_days))} in tutto`,
      '',
      `${e.regalo} **Traguardi**`,
      ...milestones().map((m) => `${eff.current >= m.days ? '✅' : '▫️'} **${giorni(m.days)}** · ${rewardLabel(m)}`),
      `-# Dopo: ogni ${c.everyDays} giorni +${fmt(c.everyStars)} stelle e una protezione. Ogni giorno da ${c.dailyBase} a ${c.dailyMax} stelle.`,
    ];
    if (next && eff.current) lines.push('', `-# Ti mancano **${giorni(next.days - eff.current)}** per il prossimo (${rewardLabel(next)}).`);
    const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
    await interaction.editReply({
      flags: MessageFlags.IsComponentsV2,
      components: [new ContainerBuilder().setAccentColor(0xff3d6e).addMediaGalleryComponents(gallery('streak.png'))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n'))).addMediaGalleryComponents(gallery('banner-streak.png'))],
      files: [new AttachmentBuilder(await streakImage(row, today), { name: 'streak.png' }), bannerFile('streak')],
      allowedMentions: { parse: [] },
    });
  },
};
