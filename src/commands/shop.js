import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { fmt, itemOf, publishShop, purchases } from '../lib/shop.js';
import { fail, ok } from '../lib/commandUtils.js';

export default {
  data: new SlashCommandBuilder().setName('shop').setDescription('Shop di Endless (staff)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) => s.setName('pannello').setDescription('Ripubblica lo shop e dice com\'è andata'))
    .addSubcommand((s) => s.setName('acquisti').setDescription('Gli ultimi acquisti nello shop')),

  async execute(i) {
    if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild)) return fail(i, 'Questo comando è per lo staff.');
    const sub = i.options.getSubcommand();
    if (sub === 'acquisti') {
      const rows = await purchases(20);
      const lines = rows.map((r) => `<@${r.user_id}> · **${itemOf(r.item)?.name ?? r.item}** · ${fmt(r.price)} stelle · <t:${Math.floor(r.created_at / 1000)}:R>`);
      return i.reply({ flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] }, content: lines.length ? lines.join('\n') : 'Nessun acquisto ancora.' });
    }
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await publishShop(i.guild, { force: true }).catch((err) => ({ skipped: err.message }));
    if (r.skipped) return fail(i, `Shop non pubblicato: ${r.skipped}`);
    return ok(i, `Shop pubblicato in **#${r.channel}** (${r.published} messaggi).${r.cloned ? ' Il canale di prima è in archivio.' : ''}`);
  },
};
