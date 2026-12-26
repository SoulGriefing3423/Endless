// Pulsanti, menu e moduli del gioco delle astronavi (customId "nave:…").
// Una sola immagine che cambia: nave → mappa → mercato → stazione, senza messaggi in più.
import { MessageFlags } from 'discord.js';
import { busyComponents, sameComponents } from '../lib/games.js';
import { collect, depart, donate, fmt, MODULES, paint, pendingOf, rename, sell, shipOf, STATION, testShip, testStation, upgrade } from '../lib/ships.js';
import { checkPlace, checkPlayer, giveModal, nameModal, refreshStation, tellLevel, view } from '../lib/shipviews.js';
import { isTester } from '../lib/testmode.js';
import { e } from '../lib/theme.js';

const oops = (text) => { throw Object.assign(new Error(text), { userMessage: text }); };
const say = (i, text) => {
  const p = { content: `${e.attenzione} ${text}`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } };
  return i.deferred || i.replied ? i.followUp(p) : i.reply(p);
};
// Appena premi i pulsanti si spengono e quello premuto dice cosa sta succedendo.
async function wait(i, label) { i.restore = sameComponents(i.message); await i.update({ components: busyComponents(i.message, i.customId, label) }); }
const show = async (i, kind, opts) => i.editReply({ ...(await view(kind, i.member, opts)), attachments: [] });

// "250", "1.500", "1,5k", "metà", "tutto"
export function parseAmount(raw, have) {
  const s = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (['tutto', 'tutti', 'all', 'max'].includes(s)) return have;
  if (['metà', 'meta', 'metá', 'half'].includes(s)) return Math.floor(have / 2);
  const m = s.replace(/\.(?=\d{3}(\D|$))/g, '').match(/^(\d+(?:[.,]\d+)?)(k)?$/);
  const n = m ? Math.floor(Number(m[1].replace(',', '.')) * (m[2] ? 1000 : 1)) : 0;
  return n > 0 ? n : oops('Scrivi quanti cristalli: un numero, «metà» o «tutto».');
}

async function give(i, amount) {
  const { ship, given, ups } = await donate(i.member, amount);
  const top = ups.at(-1)?.level;
  await show(i, 'stazione', { ship, celebrate: Boolean(top), note: top ? (top >= STATION.length ? 'La Stazione è completa!' : `La Stazione è al livello ${top}!`) : `Hai donato ${fmt(given)} cristalli!` });
  refreshStation(i.guild);
  if (top) await tellLevel(i.guild, ups).catch((err) => console.error('Stazione (annuncio):', err.message));
}

const DO = {
  // cambia vista
  v: async (i, [kind]) => { await wait(i, 'Un attimo…'); return show(i, kind); },
  raccogli: async (i) => { const job = collect(i.member); job.catch(() => {}); await wait(i, 'Raccolgo…'); const r = await job; return show(i, 'nave', { ship: r.ship, note: `Raccolti ${fmt(r.got)} cristalli!` }); },
  up: async (i, [key, from]) => {
    const job = upgrade(i.member, key, from); job.catch(() => {}); await wait(i, 'Monto…'); const r = await job;
    return show(i, 'nave', { ship: r.ship, stars: r.stars, note: `${MODULES[key].name} al livello ${r.level}!` });
  },
  parti: async (i, [to]) => { const job = depart(i.member, Number(to)); job.catch(() => {}); await wait(i, 'Decollo!'); const r = await job; return show(i, 'nave', { ship: r.ship }); },
  vendi: async (i, [stars]) => { const job = sell(i.member, Number(stars)); job.catch(() => {}); await wait(i, 'Vendo…'); const r = await job; return show(i, 'mercato', { ship: r.ship, note: `Venduto! +${fmt(r.stars)} ${r.stars === 1 ? 'stella' : 'stelle'}` }); },
  dona: async (i, [amount]) => { await wait(i, 'Dono…'); return give(i, amount === 'tutto' ? Infinity : Number(amount)); },
  quanto: (i) => i.showModal(giveModal(i.user.id)),
  quanto2: async (i) => {
    await i.deferUpdate();
    const ship = await shipOf(i.user.id), have = ship ? ship.crystals + pendingOf(ship, i.member).amount : 0; // conta anche la stiva
    return give(i, parseAmount(i.fields.getTextInputValue('quanti'), have));
  },
  colore: async (i) => { await i.deferUpdate(); return show(i, 'stile', { ship: await paint(i.member, i.values[0], isTester(i.member)), note: 'Verniciata!' }); },
  nome: (i) => i.showModal(nameModal(i.user.id)),
  nome2: async (i) => { await i.deferUpdate(); return show(i, 'stile', { ship: await rename(i.member, i.fields.getTextInputValue('nome')), note: 'Nome salvato!' }); },
  // strumenti di prova (spenti quando il gioco è aperto a tutti)
  prova: async (i, [tool]) => {
    await wait(i, 'Un attimo…');
    if (tool === 'quasi' || tool === 'vuota') { await testStation(tool === 'vuota' ? 'zero' : tool); refreshStation(i.guild); return show(i, 'stazione', { note: tool === 'quasi' ? 'Mancano 100 cristalli: donali tu!' : 'Stazione da capo' }); }
    return show(i, 'nave', { ship: await testShip(i.user.id, tool) });
  },
};

export default {
  prefix: 'nave',
  async execute(i, [act, owner, ...args]) {
    try {
      await checkPlace(i);
      // Dal pannello, dal diario e dagli annunci: si apre un messaggio che vede solo chi preme.
      if (act === 'apri') {
        await i.deferReply({ flags: MessageFlags.Ephemeral });
        await checkPlayer(i.member);
        return await show(i, owner);
      }
      if (owner !== i.user.id) return await say(i, 'Questa è la nave di qualcun altro: apri la tua con `/astronave`.');
      return await DO[act]?.(i, args);
    } catch (err) {
      if (!err.userMessage) throw err;
      if (i.restore) await i.editReply({ components: i.restore }).catch(() => {});
      return say(i, err.userMessage);
    }
  },
};
