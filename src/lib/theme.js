import { EmbedBuilder } from 'discord.js';

// Stile di Endless, preso dalla scansione del server (snapshot/REPORT.md).
// Dettagli completi in docs/STILE.md.
// - Colore identitario: blurple delle grafiche (#5A63E1)
// - Gli embed dei webhook usano la barra #2B2D31, che si fonde con Discord
// - Separatore nei nomi: "・" (es. 📖・general), categorie "›› Nome ›━━━━"
export const theme = {
  colors: {
    primary: 0x5a63e1, // blurple delle grafiche
    embed: 0x2b2d31, // barra "invisibile" usata dai webhook
    light: 0x8188e7, // blurple chiaro
    member: 0xb479fd, // 🎐・Member
    pink: 0xe9a6da, // ruoli ping
    success: 0x21eb59, // ruoli prod
    warning: 0xf9c23c, // 🔰・Trial Staff
    danger: 0xe4293e, // 🌸・Owner
    dark: 0x2b2d31,
  },
  name: 'Endless',
  separator: '・',
  footer: 'Endless',
};

// Emoji custom del server. Se il bot non le vede, Discord mostra solo il nome.
export const e = {
  wel: '<a:ES_Wel:992517713337524235>',
  come: '<a:ES_come:992517795046768711>',
  reply: '<:ES_reply:992518313865388082>',
  endless: '<:ES_Endless:1065062748569993317>',
  verified: '<:ES_Verified:1205275977828012103>',
  mod: '<:ES_Mod:1205275994823462952>',
  hammer: '<:ES_Martello:1021499487199428690>',
  mute: '<:ES_mute:1021499693810847825>',
  timer: '<:ES_Timer:1021499700572078140>',
  unban: '<:ES_Unban:1065063301026951230>',
  giveaway: '<:ES_discordgiveaway:1205192188594753636>',
  guide: '<:ES_Guida:1205198900261289984>',
  rules: '<:ES_Regole:1205203177503461377>',
  transfer: '<:ES_Transfer:1205204438692667433>',
  medal: '<:ES_Medaglia:1205206729663709225>',
  shop: '<:ES_Shop:1205208511970152548>',
  sparkle: '<:ES_sparcle:1205276014410997840>',
  levels: '<:ES_Livelli:1205290166810574958>',
  chat: '<:ES_Chat:1206165484815384597>',
  verify: '<a:ES_verify:1206174774490038292>',
  star: '<:ES_Stella:1206685406087610452>',
  bluebut: '<a:ES_Bluebut:1207244485767995422>',
  arrow: '<a:ES_Freccia:1207244555129327626>',
  loading: '<a:OH_WhiteLoading:1207245498709180436>',
  new: '<:ES_New1:1021503467140956240>',
};

export function embed(color = 'embed') {
  return new EmbedBuilder()
    .setColor(theme.colors[color] ?? theme.colors.primary)
    .setFooter({ text: theme.footer })
    .setTimestamp();
}

// Emoji del bot (assets/emoji, blu e colorate per significato): all'avvio
// emojis.js le carica tra le emoji dell'app e le mette qui al posto di queste
// emoji normali, che servono solo finché il caricamento non è finito.
Object.assign(e, {
  alloro: '🏅', annuncio: '📣', appunti: '📋', archivio: '🗃️', asterisco: '✳️', attenzione: '⚠️', attivita: '📈', audio: '🔊',
  ban: '🔨', bottino: '💰', bussola: '🧭', busta: '✉️', calendario: '📅', campanella: '🔔', carrello: '🛒', cartella: '📁',
  cassaforte: '🔐', cerca: '🔍', cerca2: '🔎', chiave: '🔑', ciak: '🎬', classifica: '📊', corona: '👑', coronaRosa: '👑',
  croce: '✖️', cuffie: '🎧', domanda: '❓', fiamma: '🔥', forziere: '🧰', foto: '🖼️', fulmine: '⚡', gemma: '💎', gemma2: '💎',
  info: 'ℹ️', info2: 'ℹ️', ingranaggio: '⚙️', libro: '📖', libro2: '📖', link: '🔗', lucchetto: '🔒', martello: '🔨',
  matita: '✏️', miPiace: '👍', microfono: '🎙️', moneta: '🪙', musica: '🎵', nonMiPiace: '👎', occhi: '👀', pacco: '📦',
  partner: '🤝', portafoglio: '👛', prezzo: '🏷️', puntina: '📌', pupazzo: '⛄', regalo: '🎁', regalo2: '🎁', regole: '📘',
  salvadanaio: '🐷', scintille: '✨', scintille2: '✨', scudo: '🛡️', scudoOk: '🛡️', segnalibro: '🔖', soldi: '💵',
  spunta: '✔️', stella: '⭐', strumenti: '🔧', supporto: '🛟', ticket: '🎫', trofeo: '🏆', verificato: '✅', verificato2: '✅',
  video: '📹', wumpusCiao: '👋', wumpusRelax: '☕',
});
