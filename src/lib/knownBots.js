// Funzioni tipiche dei bot più diffusi: servono solo a suggerire cosa
// sostituire. La verità la dice la scansione (dove scrivono e cosa).
export const KNOWN_BOTS = [
  { match: 'mee6', features: ['livelli/XP', 'benvenuto', 'moderazione', 'reaction role', 'comandi custom', 'annunci social'] },
  { match: 'dyno', features: ['moderazione', 'automod', 'log', 'autoruoli', 'comandi custom', 'reaction role'] },
  { match: 'carl', features: ['reaction role', 'log', 'automod', 'tag/comandi custom', 'starboard'] },
  { match: 'ticket', features: ['ticket', 'trascrizioni'] },
  { match: 'arcane', features: ['livelli/XP', 'classifiche', 'ruoli premio'] },
  { match: 'probot', features: ['benvenuto con immagine', 'livelli', 'moderazione', 'log', 'autoruoli'] },
  { match: 'wick', features: ['anti-raid', 'anti-nuke', 'verifica'] },
  { match: 'disboard', features: ['bump / promozione server'] },
  { match: 'giveaway', features: ['giveaway'] },
  { match: 'statbot', features: ['statistiche', 'contatori canali'] },
  { match: 'sapphire', features: ['moderazione', 'benvenuto', 'reaction role', 'log'] },
  { match: 'xenon', features: ['backup del server'] },
  { match: 'yagpdb', features: ['automod', 'log', 'comandi custom', 'ruoli', 'feed'] },
  { match: 'tatsu', features: ['livelli/XP', 'economia', 'profili'] },
  { match: 'dank memer', features: ['economia', 'minigiochi'] },
  { match: 'owo', features: ['economia', 'minigiochi'] },
  { match: 'mudae', features: ['gioco collezionabili'] },
  { match: 'invite', features: ['tracciamento inviti'] },
  { match: 'jockie', features: ['musica'] },
  { match: 'music', features: ['musica'] },
  { match: 'counting', features: ['canale conteggio'] },
  { match: 'zira', features: ['reaction role'] },
  { match: 'server stats', features: ['contatori canali'] },
  { match: 'appy', features: ['candidature/form'] },
  { match: 'birthday', features: ['compleanni'] },
];

export function guessFeatures(name) {
  const n = name.toLowerCase();
  return [...new Set(KNOWN_BOTS.filter((b) => n.includes(b.match)).flatMap((b) => b.features))];
}
