import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } from 'discord.js';
import { buy, fmt, itemOf, priceFor } from '../lib/shop.js';
import { getStars } from '../lib/economy.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

const card = (color, text) => new EmbedBuilder().setColor(color).setDescription(text);

export default {
  prefix: 'shop',
  async execute(i, [action, key, price]) {
    if (action === 'no') return i.update({ embeds: [card(0x2b2d31, `${e.info} Acquisto annullato.`)], components: [] });
    const t = itemOf(key);
    if (!t) return fail(i, 'Questo grado non è più nello shop.');

    // 1. "Acquista ora!": quanto costa e quante stelle hai, poi conferma
    if (action === 'buy') {
      const p = priceFor(i.member, key);
      if (p.error) return fail(i, p.error);
      const balance = await getStars(i.user.id);
      const cost = p.from ? `**${fmt(p.price)}** stelle (hai già ${p.from.name}: paghi solo la differenza)` : `**${fmt(p.price)}** stelle`;
      if (balance < p.price && !isTester(i.member)) {
        return fail(i, `**${t.name}** costa ${cost}, tu ne hai **${fmt(balance)}**: te ne mancano **${fmt(p.price - balance)}**.\n-# Le stelle si guadagnano con /giornaliero, chattando, in vocale, salendo di livello e con i giochi.`);
      }
      return i.reply({
        flags: MessageFlags.Ephemeral,
        embeds: [card(0x5a63e1, [
          `### ${e.stella} ${t.name}`,
          `Costa ${cost}.`,
          `${e.portafoglio} Hai **${fmt(balance)}** stelle: dopo te ne restano **${fmt(Math.max(0, balance - p.price))}**.`,
          `-# Vantaggi: +${t.xp}% di XP e +${t.daily}% di stelle dal giornaliero, per sempre.`,
        ].join('\n'))],
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`shop:ok:${key}:${p.price}`).setLabel('Conferma').setStyle(ButtonStyle.Success).setEmoji('✅'),
          new ButtonBuilder().setCustomId('shop:no').setLabel('Annulla').setStyle(ButtonStyle.Secondary),
        )],
      });
    }

    // 2. Conferma: se nel frattempo il prezzo è cambiato, si richiede
    if (action === 'ok') {
      const p = priceFor(i.member, key);
      if (p.error) return i.update({ embeds: [card(0xe4293e, `${e.attenzione} ${p.error}`)], components: [] });
      if (String(p.price) !== price) return i.update({ embeds: [card(0xe4293e, `${e.attenzione} Il prezzo è cambiato: premi di nuovo "Acquista ora!".`)], components: [] });
      const r = await buy(i.member, key, { test: isTester(i.member) });
      if (r.error) return i.update({ embeds: [card(0xe4293e, `${e.attenzione} ${r.error}`)], components: [] });
      return i.update({
        embeds: [card(0x21b35a, [
          `### ${e.verificato} Ora sei ${t.name}!`,
          r.test ? '-# Modalità test: nessuna stella tolta e nessun ruolo dato.' : `Il ruolo è già nel tuo profilo. Ti restano **${fmt(r.balance)}** stelle.`,
          `-# Da adesso: +${t.xp}% di XP in chat e in vocale, +${t.daily}% di stelle dal giornaliero.`,
        ].join('\n'))],
        components: [],
      });
    }
    return fail(i, 'Azione sconosciuta.');
  },
};
