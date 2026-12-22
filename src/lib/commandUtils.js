import { EmbedBuilder, MessageFlags } from 'discord.js';
import { e } from './theme.js';
import { tag } from './banners.js';

export const DURATIONS = [
  { name: '1 minuto', value: 60_000 },
  { name: '5 minuti', value: 300_000 },
  { name: '10 minuti', value: 600_000 },
  { name: '30 minuti', value: 1_800_000 },
  { name: '1 ora', value: 3_600_000 },
  { name: '6 ore', value: 21_600_000 },
  { name: '1 giorno', value: 86_400_000 },
  { name: '3 giorni', value: 259_200_000 },
  { name: '1 settimana', value: 604_800_000 },
  { name: '28 giorni (massimo)', value: 2_419_200_000 },
];

// Un elenco dentro il limite di Discord: tiene le righe che ci stanno e dice quante ne mancano.
export function fit(lines, max = 3800, more = (n) => `*…e altri ${n}*`) {
  const out = [];
  let used = 0;
  for (const [i, line] of lines.entries()) {
    const left = lines.length - i;
    if (used + line.length + 1 > max - (left > 1 ? 40 : 0)) return [...out, more(left)].join('\n');
    out.push(line);
    used += line.length + 1;
  }
  return out.join('\n');
}

export function fail(interaction, text) {
  const payload = {
    embeds: [tag(new EmbedBuilder(), 'errore').setColor(0xe4293e).setDescription(`${e.attenzione} ${text}`)],
    flags: MessageFlags.Ephemeral,
  };
  return interaction.deferred || interaction.replied ? interaction.editReply(payload) : interaction.reply(payload);
}

export function ok(interaction, text, ephemeral = true) {
  const payload = { embeds: [new EmbedBuilder().setColor(0x2b2d31).setDescription(`${e.verificato} ${text}`)] };
  if (ephemeral) payload.flags = MessageFlags.Ephemeral;
  return interaction.deferred || interaction.replied ? interaction.editReply(payload) : interaction.reply(payload);
}
