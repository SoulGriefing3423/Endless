import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } from 'discord.js';
import { buy, fmt, itemOf, priceFor } from '../lib/shop.js';
import { createOrder, paypalReady } from '../lib/paypal.js';
import { getStars } from '../lib/economy.js';
import { isTester } from '../lib/testmode.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

const card = (color, text) => new EmbedBuilder().setColor(color).setDescription(text);
const euro = (v) => `${String(v).replace('.', ',')} €`;

export default {
  prefix: 'shop',
  async execute(i, [action, key, price]) {
    if (action === 'no') return i.update({ embeds: [card(0x2b2d31, `${e.info} Acquisto annullato.`)], components: [] });
    const t = itemOf(key);
    if (!t) return fail(i, 'Questo grado non è più nello shop.');

    // 1. "Acquista ora!": prezzo in stelle (e in euro), poi scegli come pagare
    if (action === 'buy') {
      const p = priceFor(i.member, key);
      if (p.error) return fail(i, p.error);
      const pp = paypalReady() ? priceFor(i.member, key, 'eur') : null;
      const balance = await getStars(i.user.id);
      const enough = balance >= p.price || isTester(i.member);
      if (!enough && !pp?.eur) {
        return fail(i, `**${t.name}** costa **${fmt(p.price)}** stelle${p.from ? ` (hai già ${p.from.name}: paghi solo la differenza)` : ''}, tu ne hai **${fmt(balance)}**: te ne mancano **${fmt(p.price - balance)}**.\n-# Le stelle si guadagnano con /giornaliero, chattando, in vocale, salendo di livello e con i giochi.`);
      }
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`shop:ok:${key}:${p.price}`).setLabel(`Paga ${fmt(p.price)} stelle`).setStyle(ButtonStyle.Success).setEmoji('⭐').setDisabled(!enough));
      if (pp?.eur) row.addComponents(new ButtonBuilder().setCustomId(`shop:pp:${key}:${pp.cents}`).setLabel(`Paga ${euro(pp.eur)} con PayPal`).setStyle(ButtonStyle.Primary).setEmoji('💳'));
      row.addComponents(new ButtonBuilder().setCustomId('shop:no').setLabel('Annulla').setStyle(ButtonStyle.Secondary));
      return i.reply({
        flags: MessageFlags.Ephemeral,
        embeds: [card(0x5a63e1, [
          `### ${e.stella} ${t.name}`,
          `Costa **${fmt(p.price)}** stelle${pp?.eur ? ` oppure **${euro(pp.eur)}** con PayPal` : ''}${p.from ? ` (hai già ${p.from.name}: paghi solo la differenza)` : ''}.`,
          enough ? `${e.portafoglio} Hai **${fmt(balance)}** stelle: dopo te ne restano **${fmt(Math.max(0, balance - p.price))}**.`
            : `${e.portafoglio} Hai **${fmt(balance)}** stelle: te ne mancano **${fmt(p.price - balance)}**, ma puoi pagare con PayPal.`,
          `-# I vantaggi sono per sempre e comprendono quelli dei gradi più bassi. Pagamento una volta sola, niente abbonamenti.`,
        ].join('\n'))],
        components: [row],
      });
    }

    // 2a. Conferma con le stelle: se nel frattempo il prezzo è cambiato, si richiede
    if (action === 'ok') {
      await i.deferUpdate(); // l'acquisto può metterci qualche secondo
      const p = priceFor(i.member, key);
      if (p.error) return i.editReply({ embeds: [card(0xe4293e, `${e.attenzione} ${p.error}`)], components: [] });
      if (String(p.price) !== price) return i.editReply({ embeds: [card(0xe4293e, `${e.attenzione} Il prezzo è cambiato: premi di nuovo "Acquista ora!".`)], components: [] });
      const r = await buy(i.member, key, { test: isTester(i.member) });
      if (r.error) return i.editReply({ embeds: [card(0xe4293e, `${e.attenzione} ${r.error}`)], components: [] });
      return i.editReply({
        embeds: [card(0x21b35a, [
          `### ${e.verificato} Ora sei ${t.name}!`,
          r.test ? '-# Modalità test: nessuna stella tolta e nessun ruolo dato.' : `Il ruolo è già nel tuo profilo. Ti restano **${fmt(r.balance)}** stelle.`,
          r.gift ? `❄️ In regalo: **${r.gift}** ${r.gift === 1 ? 'protezione' : 'protezioni'} della streak.` : '',
          `-# Tutti i vantaggi sono nel thread "Vantaggi" sotto la card del grado.`,
        ].filter(Boolean).join('\n'))],
        components: [],
      });
    }

    // 2b. PayPal: crea il pagamento e dà il link (il grado arriva da solo dopo)
    if (action === 'pp') {
      const p = priceFor(i.member, key, 'eur');
      if (p.error) return i.update({ embeds: [card(0xe4293e, `${e.attenzione} ${p.error}`)], components: [] });
      if (String(p.cents) !== price) return i.update({ embeds: [card(0xe4293e, `${e.attenzione} Il prezzo è cambiato: premi di nuovo "Acquista ora!".`)], components: [] });
      await i.update({ embeds: [card(0x5a63e1, `⏳ Preparo il pagamento con PayPal…`)], components: [] });
      const o = await createOrder(i.member, key).catch((err) => ({ error: err.message }));
      if (o.error) return i.editReply({ embeds: [card(0xe4293e, `${e.attenzione} ${o.error}`)], components: [] });
      return i.editReply({
        embeds: [card(0x5a63e1, [
          `### 💳 ${t.name} · ${euro(o.eur)}`,
          'Premi il pulsante e paga su PayPal: appena il pagamento è confermato il ruolo arriva da solo.',
          '-# Il link è solo tuo e vale per questo acquisto. Paghi una volta sola, niente abbonamenti.',
        ].join('\n'))],
        components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(o.url).setLabel('Paga con PayPal').setEmoji('💳'))],
      });
    }
    return fail(i, 'Azione sconosciuta.');
  },
};
