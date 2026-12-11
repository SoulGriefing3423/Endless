import { EmbedBuilder } from 'discord.js';

// Stile del bot. Per ora valori neutri: li sostituiremo con colori, emoji e
// separatori presi dalla scansione del server (snapshot/REPORT.md).
export const theme = {
  colors: {
    primary: 0x5865f2,
    success: 0x57f287,
    warning: 0xfee75c,
    danger: 0xed4245,
  },
  footer: 'Endless',
};

export function embed(color = 'primary') {
  return new EmbedBuilder()
    .setColor(theme.colors[color] ?? theme.colors.primary)
    .setFooter({ text: theme.footer })
    .setTimestamp();
}
