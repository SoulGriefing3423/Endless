// /playlist: salva la musica che sta suonando e falla ripartire quando vuoi (Endless Premium).
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { all, get, run } from '../lib/db.js';
import { Oops, playSaved, savable, sessionOf } from '../lib/music.js';
import { tierGate } from '../lib/shop.js';
import { isTester } from '../lib/testmode.js';
import { fail, ok } from '../lib/commandUtils.js';
import { musicClock } from '../lib/cards.js';

const MAX = 10;
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/[@<>`*_~|]/g, '').trim().slice(0, 40);
const mine = (userId) => all('SELECT id, name, tracks FROM playlists WHERE user_id = ? ORDER BY name', userId);
const count = (p) => { try { return JSON.parse(p.tracks).length; } catch { return 0; } };

export default {
  data: new SlashCommandBuilder().setName('playlist').setDescription('Le tue playlist salvate (Endless Premium)')
    .addSubcommand((s) => s.setName('salva').setDescription('Salva la canzone di adesso e la coda in una playlist')
      .addStringOption((o) => o.setName('nome').setDescription('Nome della playlist').setRequired(true).setMaxLength(40)))
    .addSubcommand((s) => s.setName('suona').setDescription('Mette in coda una tua playlist')
      .addStringOption((o) => o.setName('nome').setDescription('Quale playlist').setRequired(true).setAutocomplete(true)))
    .addSubcommand((s) => s.setName('lista').setDescription('Le tue playlist'))
    .addSubcommand((s) => s.setName('elimina').setDescription('Elimina una tua playlist')
      .addStringOption((o) => o.setName('nome').setDescription('Quale playlist').setRequired(true).setAutocomplete(true))),
  async autocomplete(i) {
    const q = i.options.getFocused().toLowerCase();
    const list = (await mine(i.user.id)).filter((p) => p.name.toLowerCase().includes(q)).slice(0, 25);
    return i.respond(list.map((p) => ({ name: `${p.name} · ${count(p)} canzoni`.slice(0, 100), value: p.name })));
  },
  async execute(interaction) {
    const member = interaction.member;
    const gate = tierGate(member, 'premium', isTester(member));
    if (gate) return fail(interaction, gate);
    const sub = interaction.options.getSubcommand();
    const name = clean(interaction.options.getString('nome'));
    if (sub === 'lista') {
      const list = await mine(member.id);
      if (!list.length) return ok(interaction, 'Non hai playlist. Mentre suona qualcosa, salvala con `/playlist salva`.');
      return ok(interaction, `**Le tue playlist** (${list.length}/${MAX})\n${list.map((p) => `🎵 **${p.name}** · ${count(p)} canzoni`).join('\n')}`);
    }
    if (!name) return fail(interaction, 'Scegli un nome.');
    if (sub === 'salva') {
      const s = sessionOf(interaction.guildId);
      const tracks = s ? savable(s) : [];
      if (!tracks.length) return fail(interaction, 'Non sta suonando niente: metti qualche canzone con /play e poi salvala.');
      const exists = await get('SELECT id FROM playlists WHERE user_id = ? AND name = ?', member.id, name);
      if (!exists && (await mine(member.id)).length >= MAX) return fail(interaction, `Hai già ${MAX} playlist: eliminane una con \`/playlist elimina\`.`);
      if (exists) await run('UPDATE playlists SET tracks = ?, created_at = ? WHERE id = ?', JSON.stringify(tracks), Date.now(), exists.id);
      else await run('INSERT INTO playlists (user_id, name, tracks, created_at) VALUES (?, ?, ?, ?)', member.id, name, JSON.stringify(tracks), Date.now());
      const total = tracks.reduce((t, x) => t + (Number(x.duration) || 0), 0);
      return ok(interaction, `${exists ? 'Aggiornata' : 'Salvata'} **${name}**: ${tracks.length} canzoni · ${musicClock(total)}.\n-# La fai ripartire con \`/playlist suona\`.`);
    }
    const p = await get('SELECT * FROM playlists WHERE user_id = ? AND name = ?', member.id, name);
    if (!p) return fail(interaction, `Non hai una playlist che si chiama **${name}**.`);
    if (sub === 'elimina') {
      await run('DELETE FROM playlists WHERE id = ?', p.id);
      return ok(interaction, `Playlist **${name}** eliminata.`);
    }
    // suona
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const r = await playSaved(member, JSON.parse(p.tracks), interaction.channel);
      return ok(interaction, `In coda **${r.added} canzoni** da **${name}**.${r.skipped ? `\n-# ${r.skipped} non ci stavano: la coda è piena.` : ''}`);
    } catch (err) {
      if (!(err instanceof Oops)) console.error('/playlist:', err.message);
      return fail(interaction, err instanceof Oops ? err.message + (err.detail && isTester(interaction.member) ? `\n-# Dettaglio tecnico (lo vedi solo tu): \`${err.detail.replace(/`/g, "'")}\`` : '') : 'Qualcosa è andato storto, riprova.');
    }
  },
};
