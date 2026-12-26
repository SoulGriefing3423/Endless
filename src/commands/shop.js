import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { DEFAULTS } from '../lib/settings.js';
import { fmt, grantTier, itemOf, publishShop, purchases } from '../lib/shop.js';
import { paypalOrders, paypalReady } from '../lib/paypal.js';
import { run } from '../lib/db.js';
import { fail, fit, ok } from '../lib/commandUtils.js';

const STATES = { paid: 'pagato ma grado non dato', check: 'da controllare', pending: 'PayPal in attesa', capturing: 'in conferma', done: 'fatto' };

export default {
  data: new SlashCommandBuilder().setName('shop').setDescription('Shop di Endless (staff)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) => s.setName('pannello').setDescription('Ripubblica lo shop e dice com\'è andata'))
    .addSubcommand((s) => s.setName('acquisti').setDescription('Gli ultimi acquisti nello shop (stelle e PayPal)'))
    .addSubcommand((s) => s.setName('dai').setDescription('Dai un grado a mano (per esempio dopo un ticket su un pagamento)')
      .addUserOption((o) => o.setName('utente').setDescription('A chi').setRequired(true))
      .addStringOption((o) => o.setName('grado').setDescription('Quale grado').setRequired(true)
        .addChoices(...DEFAULTS.shop.items.map((t) => ({ name: t.name, value: t.key }))))),

  async execute(i) {
    if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild)) return fail(i, 'Questo comando è per lo staff.');
    const sub = i.options.getSubcommand();
    if (sub === 'acquisti') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const rows = await purchases(15);
      const lines = rows.map((r) => `<@${r.user_id}>${r.gift_from ? ` (regalo di <@${r.gift_from}>)` : ''} · **${itemOf(r.item)?.name ?? r.item}** · ${Number(r.price) ? `${fmt(r.price)} stelle` : 'PayPal'} · <t:${Math.floor(r.created_at / 1000)}:R>`);
      const todo = (await paypalOrders(30)).filter((o) => o.status !== 'done');
      const pay = todo.map((o) => `<@${o.user_id}>${o.gift_to ? ` (regalo per <@${o.gift_to}>)` : ''} · **${itemOf(o.item)?.name ?? o.item}** · ${o.amount} € · ${STATES[o.status] ?? o.status}${o.error ? ` (${o.error})` : ''} · ordine \`${o.id}\``);
      const state = `-# PayPal: ${paypalReady() ? `attivo (${String(process.env.PAYPAL_MODE ?? '').toLowerCase() === 'live' ? 'pagamenti veri' : 'modalità prova'})` : 'non attivo (mancano le chiavi su Render)'}`;
      // i pagamenti da sistemare contano di più: il loro posto viene prima
      const orders = pay.length ? `**PayPal da sistemare**\n${fit(pay, 1100)}` : '';
      const list = rows.length ? fit(lines, 1900 - orders.length - state.length) : orders ? '' : 'Nessun acquisto ancora.';
      return i.editReply({ allowedMentions: { parse: [] }, content: [list, orders, state].filter(Boolean).join('\n\n') });
    }
    if (sub === 'dai') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const member = await i.guild.members.fetch(i.options.getUser('utente').id).catch(() => null);
      if (!member) return fail(i, 'Questa persona non è nel server.');
      const key = i.options.getString('grado');
      const g = await grantTier(member, key, `Shop: grado dato a mano da ${i.user.username}`);
      if (g.error) return fail(i, g.error);
      await run("UPDATE paypal_orders SET status = 'done', error = NULL WHERE COALESCE(gift_to, user_id) = ? AND item = ? AND status = 'paid'", member.id, key);
      return ok(i, `${member} ora ha **${g.item.name}**${g.gift ? ` (e ${g.gift} protezioni della streak)` : ''}.`);
    }
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await publishShop(i.guild, { force: true }).catch((err) => ({ skipped: err.message }));
    if (r.skipped) return fail(i, `Shop non pubblicato: ${r.skipped}`);
    return ok(i, `Shop pubblicato in **#${r.channel}** (${r.published} messaggi).${r.cloned ? ' Il canale di prima è in archivio.' : ''}`);
  },
};
