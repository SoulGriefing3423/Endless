// Pulsanti e moduli dei minigiochi (customId "game:…").
import { MessageFlags } from 'discord.js';
import {
  acceptDuel, betModal, blackjackAction, blackjackTable, checkChannel, claimChest, declineDuel, getDuel,
  parseBet, playCoin, playDice, playSlot, rematch, rpsChoose, startBlackjack, trisMove,
} from '../lib/games.js';
import { getStars } from '../lib/economy.js';
import { e } from '../lib/theme.js';

const say = (i, text) => {
  const p = { content: `${e.attenzione} ${text}`, flags: MessageFlags.Ephemeral, embeds: [], components: [] };
  return i.deferred || i.replied ? i.followUp(p) : i.reply(p);
};
const bankOf = (client) => ({ name: 'Endless', avatar: client.user.displayAvatarURL({ extension: 'png', size: 256 }) });

// Gioca e restituisce il messaggio da mandare; per il blackjack ricorda il messaggio.
export async function runGame(interaction, game, bet, choice) {
  const user = interaction.user;
  if (game === 'moneta') return { payload: await playCoin(user, bet, choice === 'croce' ? 'croce' : 'testa') };
  if (game === 'dadi') return { payload: await playDice(user, bet, interaction.member, bankOf(interaction.client)) };
  if (game === 'slot') return { payload: await playSlot(user, bet) };
  if (game === 'blackjack') return startBlackjack(user, bet);
  return { payload: null };
}

export default {
  prefix: 'game',
  async execute(i, [action, ...args]) {
    try {
      // Pannello: apre il modulo con la puntata.
      if (action === 'bet') {
        await checkChannel(i);
        return i.showModal(betModal(args[0], args[1] ?? ''));
      }

      // Modulo inviato, o "Rigioca"/"Raddoppia" sotto un risultato.
      if (action === 'play' || action === 'again') {
        let game, choice, bet;
        if (action === 'play') {
          [game, choice] = args;
          await checkChannel(i);
          bet = parseBet(i.fields.getTextInputValue('puntata'), await getStars(i.user.id));
          await i.deferReply();
        } else {
          const [owner, g, b, c] = args;
          if (owner !== i.user.id) return say(i, 'Questa è la partita di qualcun altro: gioca con il pannello o con /gioca.');
          game = g; choice = c; bet = parseBet(String(b), await getStars(i.user.id));
          await i.deferUpdate();
        }
        const { payload, table } = await runGame(i, game, bet, choice);
        const msg = await i.editReply({ ...payload, attachments: [] });
        if (table) table.message = msg;
        return;
      }

      if (action === 'bj') {
        const [act, owner] = args;
        if (owner !== i.user.id) return say(i, 'Questa è la partita di qualcun altro.');
        if (!blackjackTable(owner)) return say(i, 'Questa partita è già finita.');
        await i.deferUpdate();
        const table = blackjackTable(owner);
        if (table) table.message = i.message;
        return i.editReply({ ...(await blackjackAction(owner, act)), attachments: [] });
      }

      if (action === 'd') {
        const [act, id, arg] = args;
        if (act === 'rematch') {
          const { duel, payload } = await rematch(id, i.user.id);
          await i.deferReply();
          duel.message = await i.editReply(payload);
          return;
        }
        const d = getDuel(id);
        if (!d) return say(i, 'Questa sfida è finita o scaduta.');
        d.message = i.message;
        if (act === 'rps') {
          // la risposta privata subito; il messaggio si aggiorna solo con lo stato più nuovo
          const mine = (d.rev = (d.rev ?? 0) + 1);
          await i.deferReply({ flags: MessageFlags.Ephemeral });
          let p;
          try { p = await rpsChoose(d, i.user.id, arg); } catch (err) {
            if (err.userMessage) return i.editReply(`${e.attenzione} ${err.userMessage}`);
            throw err;
          }
          await i.editReply(`${e.spunta} Hai scelto **${arg}**. Aspetta l'altra mossa…`);
          if (d.rev !== mine) return;
          return i.message.edit({ ...p, attachments: [] });
        }
        await i.deferUpdate();
        let p;
        if (act === 'accept') p = await acceptDuel(d, i.user.id);
        else if (act === 'decline') p = await declineDuel(d, i.user.id);
        else if (act === 't') p = await trisMove(d, i.user.id, Number(arg));
        if (p) return i.editReply({ ...p, attachments: [] });
        return;
      }

      if (action === 'chest') {
        await i.deferUpdate();
        const p = await claimChest(i.message.id, i.user, i.member);
        return i.editReply({ ...p, attachments: [] });
      }
    } catch (err) {
      if (err.userMessage) return say(i, err.userMessage);
      throw err;
    }
  },
};
