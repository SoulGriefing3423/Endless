// /salvastreak: recuperi la streak persa, una volta al mese (Endless Premium).
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { SAVE_DAYS, saveStreak, streakSaveInfo } from '../lib/perks.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('salvastreak').setDescription('Recupera la streak persa, una volta al mese (Endless Premium)'),
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'premium', isTester(member));
    if (gate) return fail(interaction, gate);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const info = await streakSaveInfo(member.id);
    if (!info.can && !info.used) return fail(interaction, `Non hai una streak persa da recuperare.\n-# Funziona entro ${SAVE_DAYS} giorni da quando la perdi, una volta al mese.`);
    const r = await saveStreak(member);
    if (r.error) return fail(interaction, r.error);
    return interaction.editReply({
      content: `🔥 Streak recuperata: **${r.current} giorni**!${r.writeToday ? '\n-# Scrivi in chat oggi per allungarla.' : ''}\n-# Il prossimo recupero è dal 1° del mese prossimo.`,
    });
  },
};
