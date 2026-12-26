import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, UserSelectMenuBuilder } from 'discord.js';
import { announceGift, buy, fmt, itemOf, priceFor } from '../lib/shop.js';
import { createOrder, paypalReady } from '../lib/paypal.js';
import { getStars } from '../lib/economy.js';
import { isConfined } from '../lib/joinroles.js';
import { isTester } from '../lib/testmode.js';
import { memberOrGone } from '../lib/roles.js';
import { fail } from '../lib/commandUtils.js';
import { e } from '../lib/theme.js';

const card = (color, text) => new EmbedBuilder().setColor(color).setDescription(text);
const euro = (v) => `${String(v).replace('.', ',')} €`;
const RED = 0xe4293e;

// Il prezzo e i pulsanti per pagare. Con `to` è un regalo: il prezzo è quello di chi lo riceve.
async function payCard(i, t, to = null) {
  const target = to ?? i.member;
  const p = priceFor(target, t.key, 'stelle', Boolean(to));
  if (p.error) return { error: p.error };
  const pp = paypalReady() ? priceFor(target, t.key, 'eur', Boolean(to)) : null;
  const balance = await getStars(i.user.id);
  const enough = balance >= p.price || isTester(i.member);
  const owned = p.from ? ` (${to ? 'ha' : 'hai'} già ${p.from.name}: paghi solo la differenza)` : '';
  if (!enough && !pp?.eur) {
    return { error: `**${t.name}** costa **${fmt(p.price)}** stelle${owned}, tu ne hai **${fmt(balance)}**: te ne mancano **${fmt(p.price - balance)}**.\n-# Le stelle si guadagnano con /giornaliero, chattando, in vocale, salendo di livello e con i giochi.` };
  }
  const tail = to ? `:${to.id}` : '';
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`shop:ok:${t.key}:${p.price}${tail}`).setLabel(`Paga ${fmt(p.price)} stelle`).setStyle(ButtonStyle.Success).setEmoji('⭐').setDisabled(!enough));
  if (pp?.eur) row.addComponents(new ButtonBuilder().setCustomId(`shop:pp:${t.key}:${pp.cents}${tail}`).setLabel(`Paga ${euro(pp.eur)} con PayPal`).setStyle(ButtonStyle.Primary).setEmoji('💳'));
  row.addComponents(new ButtonBuilder().setCustomId('shop:no').setLabel('Annulla').setStyle(ButtonStyle.Secondary));
  return {
    embeds: [card(0x5a63e1, [
      `### ${to ? '🎁' : e.stella} ${t.name}${to ? ` per ${to}` : ''}`,
      `Costa **${fmt(p.price)}** stelle${pp?.eur ? ` oppure **${euro(pp.eur)}** con PayPal` : ''}${owned}.`,
      enough ? `${e.portafoglio} Hai **${fmt(balance)}** stelle: dopo te ne restano **${fmt(Math.max(0, balance - p.price))}**.`
        : `${e.portafoglio} Hai **${fmt(balance)}** stelle: te ne mancano **${fmt(p.price - balance)}**, ma puoi pagare con PayPal.`,
      to ? '-# Il regalo arriva subito e lo annuncio in general. I vantaggi sono per sempre, niente abbonamenti.'
        : '-# I vantaggi sono per sempre e comprendono quelli dei gradi più bassi. Pagamento una volta sola, niente abbonamenti.',
    ].join('\n'))],
    components: [row],
  };
}

export default {
  prefix: 'shop',
  async execute(i, [action, key, price, toId]) {
    if (action === 'no') return i.update({ content: '', embeds: [card(0x2b2d31, `${e.info} Acquisto annullato.`)], components: [] });
    const t = itemOf(key);
    if (!t) return fail(i, 'Questo grado non è più nello shop.');

    // 1. "Acquista ora!": prezzo in stelle (e in euro), poi scegli come pagare
    if (action === 'buy') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const c = await payCard(i, t);
      return c.error ? fail(i, c.error) : i.editReply(c);
    }
    // 1b. "Regala": prima scegli a chi
    if (action === 'gift') {
      return i.reply({
        flags: MessageFlags.Ephemeral, content: `🎁 A chi vuoi regalare **${t.name}**?`,
        components: [new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`shop:giftpick:${key}`).setPlaceholder('Scegli una persona').setMinValues(1).setMaxValues(1))],
      });
    }
    const bad = (text) => i.editReply({ content: '', embeds: [card(RED, `${e.attenzione} ${text}`)], components: [] });
    if (action === 'giftpick') {
      await i.deferUpdate();
      const to = await giftTarget(i, i.values[0]);
      if (to.error) return bad(to.error);
      const c = await payCard(i, t, to.member);
      return c.error ? bad(c.error) : i.editReply({ content: '', ...c });
    }

    // 2a. Conferma con le stelle: se nel frattempo il prezzo è cambiato, si richiede
    if (action === 'ok') {
      await i.deferUpdate(); // l'acquisto può metterci qualche secondo
      const gift = toId ? await giftTarget(i, toId) : null;
      if (gift?.error) return bad(gift.error);
      const to = gift?.member ?? null;
      const p = priceFor(to ?? i.member, key, 'stelle', Boolean(to));
      if (p.error) return bad(p.error);
      if (String(p.price) !== price) return bad(`Il prezzo è cambiato: premi di nuovo "${to ? 'Regala' : 'Acquista ora!'}".`);
      const r = await buy(i.member, key, { test: isTester(i.member), to });
      if (r.error) return bad(r.error);
      if (to && !r.test) await announceGift(i.guild, i.member, to, t).catch((err) => console.error('Regalo (annuncio):', err.message));
      return i.editReply({
        content: '',
        embeds: [card(0x21b35a, [
          to ? `### 🎁 ${to} ora è ${t.name}!` : `### ${e.verificato} Ora sei ${t.name}!`,
          r.test ? '-# Modalità test: nessuna stella tolta e nessun ruolo dato.' : to ? `Che bel regalo! Ti restano **${fmt(r.balance)}** stelle.` : `Il ruolo è già nel tuo profilo. Ti restano **${fmt(r.balance)}** stelle.`,
          r.gift ? `❄️ ${to ? 'Compresa nel regalo' : 'In regalo'}: **${r.gift}** ${r.gift === 1 ? 'protezione' : 'protezioni'} della streak.` : '',
          `-# Tutti i vantaggi sono nel thread "Vantaggi" sotto la card del grado.`,
        ].filter(Boolean).join('\n'))],
        components: [],
      });
    }

    // 2b. PayPal: crea il pagamento e dà il link (il grado arriva da solo dopo)
    if (action === 'pp') {
      await i.update({ content: '', embeds: [card(0x5a63e1, `⏳ Preparo il pagamento con PayPal…`)], components: [] });
      const gift = toId ? await giftTarget(i, toId) : null;
      if (gift?.error) return bad(gift.error);
      const to = gift?.member ?? null;
      const p = priceFor(to ?? i.member, key, 'eur', Boolean(to));
      if (p.error) return bad(p.error);
      if (String(p.cents) !== price) return bad(`Il prezzo è cambiato: premi di nuovo "${to ? 'Regala' : 'Acquista ora!'}".`);
      const o = await createOrder(i.member, key, { to }).catch((err) => ({ error: err.message }));
      if (o.error) return bad(o.error);
      return i.editReply({
        embeds: [card(0x5a63e1, [
          `### 💳 ${t.name}${to ? ` per ${to}` : ''} · ${euro(o.eur)}`,
          `Premi il pulsante e paga su PayPal: appena il pagamento è confermato il ruolo ${to ? 'gli arriva' : 'arriva'} da solo.`,
          '-# Il link è solo tuo e vale per questo acquisto. Paghi una volta sola, niente abbonamenti.',
        ].join('\n'))],
        components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(o.url).setLabel('Paga con PayPal').setEmoji('💳'))],
      });
    }
    return fail(i, 'Azione sconosciuta.');
  },
};

// A chi va il regalo: una persona del server, non un bot né se stessi.
async function giftTarget(i, id) {
  if (id === i.user.id) return { error: 'Per te c\'è **Acquista ora!**: il regalo è per un\'altra persona.' };
  const member = await memberOrGone(i.guild, id);
  if (!member) return { error: 'Questa persona non è nel server.' };
  if (member.user.bot) return { error: 'I bot non hanno gradi.' };
  // in prigione o in quarantena un ruolo in più potrebbe scavalcare il blocco
  if (await isConfined(id)) return { error: 'Questa persona in questo momento non può ricevere regali.' };
  return { member };
}
