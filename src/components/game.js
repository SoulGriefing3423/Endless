// Pulsanti e moduli dei minigiochi (customId "game:…").
// Dal pannello si apre il tavolo del giocatore (un thread privato) e si gioca lì.
import { MessageFlags } from 'discord.js';
import {
  acceptDuel, betModal, blackjackAction, blackjackTable, busyComponents, checkChannel, chestOpen, claimChest, createDuel, declineDuel,
  betCap, duelBetModal, duelPickPayload, duelSetupPayload, getDuel, sameComponents, parseBet, playCoin, readBet, playDice, playSlot,
  rematch, rpsChoose, startBlackjack, trisMove, who, GameError,
} from '../lib/games.js';
import { addGuest, closeThread, isGameThread, tableThread, threadRow, touchThread } from '../lib/gamethreads.js';
import { getSettings } from '../lib/settings.js';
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

// La partita parte subito, insieme alla risposta a Discord: così l'attesa è
// quella più lunga delle due, non la somma. Un errore viene letto dopo.
function start(i, game, bet, choice) {
  const work = runGame(i, game, bet, choice);
  work.catch(() => {});
  return work;
}

// Dal canale dei giochi il risultato va nel tavolo (thread) del giocatore;
// se si è già al tavolo (o chi prova il bot è altrove) arriva lì dove si è.
const fromGamesChannel = (i) => Boolean(i.guild && i.channelId === getSettings('games').channel);
export async function deliver(i, game, bet, choice) {
  const work = start(i, game, bet, choice);
  if (!fromGamesChannel(i)) {
    await i.deferReply();
    const { payload, table } = await work;
    const msg = await i.editReply({ ...payload, attachments: [] });
    if (table) table.message = msg;
    return;
  }
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const thread = tableThread(i.guild, i.user, i.member).catch((err) => { console.error('Tavolo dei giochi:', err.message); return null; });
  const { payload, table } = await work;
  const t = await thread;
  if (!t) { // niente thread (permessi?): il risultato arriva qui, visibile solo a te
    const msg = await i.editReply({ ...payload, attachments: [] });
    if (table) table.message = msg;
    return;
  }
  const msg = await t.send(payload);
  if (table) table.message = msg;
  await i.editReply({ content: `${e.spunta} Si gioca al tuo tavolo: ${t}` });
}

// Appena premi: pulsanti spenti e "⏳ Sto giocando…" sul pulsante premuto.
// Se poi qualcosa va storto, li rimettiamo com'erano.
async function wait(i, label) {
  i.restore = sameComponents(i.message);
  await i.update({ components: busyComponents(i.message, i.customId, label) });
}

// Nuova sfida: nel thread delle sfide di chi la lancia (o qui, se ci si è già).
async function openDuelSetup(i) {
  const row = isGameThread(i.channel) ? await threadRow(i.channelId) : null;
  const ownDuelThread = row?.kind === 'duel' && row.owner_id === i.user.id;
  const elsewhere = !fromGamesChannel(i) && !isGameThread(i.channel); // chi prova il bot fuori dal canale
  if (ownDuelThread || elsewhere) return i.reply(await duelSetupPayload(i.user, i.member));
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const [thread, p] = await Promise.all([tableThread(i.guild, i.user, i.member, 'duel'), duelSetupPayload(i.user, i.member)]);
  await thread.send(p);
  await i.editReply({ content: `${e.spunta} Prepara la sfida qui: ${thread}` });
}

export default {
  prefix: 'game',
  async execute(i, [action, ...args]) {
    if (isGameThread(i.channel)) touchThread(i.channelId);
    try {
      // Pannello: apre il modulo con la puntata.
      if (action === 'bet') {
        await checkChannel(i);
        return i.showModal(betModal(args[0], args[1] ?? '', betCap(i.user.id, i.member)));
      }

      // Modulo inviato dal pannello: si gioca al tavolo.
      if (action === 'play') {
        const [game, choice] = args;
        await checkChannel(i);
        const bet = await readBet(i.fields.getTextInputValue('puntata'), i.user.id);
        return deliver(i, game, bet, choice);
      }

      // "Rigioca"/"Raddoppia" sotto un risultato: si aggiorna lo stesso messaggio.
      if (action === 'again') {
        const [owner, game, b, choice] = args;
        if (owner !== i.user.id) return say(i, 'Questa è la partita di qualcun altro: gioca con il pannello o con /gioca.');
        const bet = parseBet(String(b), null, betCap(i.user.id, i.member));
        const work = start(i, game, bet, choice);
        await wait(i, 'Sto giocando…');
        const { payload, table } = await work;
        const msg = await i.editReply({ ...payload, attachments: [] });
        if (table) table.message = msg;
        return;
      }

      if (action === 'bj') {
        const [act, owner] = args;
        if (owner !== i.user.id) return say(i, 'Questa è la partita di qualcun altro.');
        if (!blackjackTable(owner)) return say(i, 'Questa partita è già finita.');
        const table = blackjackTable(owner);
        table.message = i.message;
        const work = blackjackAction(owner, act);
        work.catch(() => {});
        await wait(i, act === 'hit' ? 'Pesco…' : 'Un attimo…');
        return i.editReply({ ...(await work), attachments: [] });
      }

      // "Sfida qualcuno" (pannello), "Nuova sfida" (dopo una sfida), "Cambia gioco".
      if (action === 'duel') {
        await checkChannel(i);
        if (args[0] === 'back') return i.update({ ...(await duelSetupPayload(i.user, i.member)), attachments: [] });
        return openDuelSetup(i);
      }

      // Preparazione della sfida: gioco → puntata → avversario.
      if (action === 'dset') {
        const [step, owner, game, bet] = args;
        if (owner !== i.user.id) return say(i, 'Questa sfida la sta preparando qualcun altro.');
        if (step === 'g') return i.showModal(duelBetModal(owner, game, betCap(i.user.id, i.member)));
        if (step === 'bet') {
          const raw = i.fields.getTextInputValue('puntata').trim();
          const amount = raw && !/^0+$/.test(raw) ? await readBet(raw, i.user.id) : 0;
          await i.deferUpdate();
          return i.editReply({ ...(await duelPickPayload(i.user, i.member, game, amount)), attachments: [] });
        }
        if (step === 'who') {
          const targetId = i.values[0];
          const target = i.users?.get(targetId) ?? await i.client.users.fetch(targetId);
          if (target.bot) return say(i, 'I bot non giocano: sfida una persona.');
          if (target.id === i.user.id) return say(i, 'Non puoi sfidare te stesso/a.');
          const member = await i.guild.members.fetch(targetId).catch(() => null);
          await i.deferUpdate();
          if (isGameThread(i.channel)) await addGuest(i.channel, member);
          const { duel, payload } = await createDuel(who(i.user, i.member), { ...who(target, member), bot: false }, game, Number(bet) || 0);
          // un messaggio nuovo (non una modifica), così l'avversario riceve la notifica
          duel.message = await i.channel.send(payload);
          await i.message.delete().catch(() => {});
          return;
        }
        return;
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
        // controlli veloci prima di "Un attimo…", così chi non c'entra non vede i pulsanti spegnersi
        if (act === 'accept' && i.user.id !== d.b.id) return say(i, 'Questa sfida non è per te.');
        if (act === 'decline' && ![d.a.id, d.b.id].includes(i.user.id)) return say(i, 'Questa sfida non è per te.');
        if (act === 't' && d.phase === 'play' && i.user.id !== d.marks[d.turn].id) return say(i, [d.a.id, d.b.id].includes(i.user.id) ? 'Non è il tuo turno.' : 'Questa partita non è tua.');
        await wait(i, act === 'accept' ? 'Si parte…' : 'Un attimo…');
        let p;
        if (act === 'accept') p = await acceptDuel(d, i.user.id);
        else if (act === 'decline') p = await declineDuel(d, i.user.id);
        else if (act === 't') p = await trisMove(d, i.user.id, Number(arg));
        if (p) return i.editReply({ ...p, attachments: [] });
        return;
      }

      // "Chiudi": il tavolo (thread) si cancella.
      if (action === 'close') {
        if (!isGameThread(i.channel)) return say(i, 'Qui non c\'è un tavolo da chiudere.');
        const row = await threadRow(i.channelId);
        if (!row || ![row.owner_id, row.guest_id].includes(i.user.id)) return say(i, 'Solo chi gioca a questo tavolo può chiuderlo.');
        await i.deferUpdate();
        return closeThread(i.channel, i.user.id);
      }

      if (action === 'chest') {
        if (!chestOpen(i.message.id)) return say(i, 'Troppo tardi: qualcuno l\'ha già aperto.');
        await wait(i, 'Apro…');
        const p = await claimChest(i.message.id, i.user, i.member);
        return i.editReply({ ...p, attachments: [] });
      }
    } catch (err) {
      if (i.restore) await i.editReply({ components: i.restore }).catch(() => {});
      if (err instanceof GameError || err.userMessage) return say(i, err.userMessage);
      throw err;
    }
  },
};
