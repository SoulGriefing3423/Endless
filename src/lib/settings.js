import { all, run } from './db.js';

// Impostazioni salvate nel database, con valori predefiniti.
// Più avanti il sito le modificherà direttamente.
export const DEFAULTS = {
  security: {
    logChannel: null, // se vuoto: primo canale che contiene "modlogs"
    quarantineRole: null, // se vuoto: primo ruolo che contiene "quarantine"
    whitelistUsers: [], // mai puniti dai sistemi automatici
    whitelistRoles: [],
    // Durante il passaggio dagli altri bot li ignoriamo, altrimenti verrebbero
    // puniti per il loro lavoro (es. Wick che banna). Da spegnere a fine migrazione.
    ignoreBots: true,

    antinuke: {
      enabled: true,
      windowSeconds: 15,
      // Quante azioni dello stesso tipo nella finestra fanno scattare la quarantena.
      limits: {
        channelDelete: 2,
        channelCreate: 4,
        roleDelete: 2,
        roleCreate: 4,
        ban: 3,
        kick: 3,
        webhookCreate: 2,
        emojiDelete: 3,
      },
      blockBotAdd: true, // bot aggiunto da chi non è in whitelist → espulso
      blockDangerousPerms: true, // permessi pericolosi dati a un ruolo → annullati
    },

    antiraid: {
      enabled: true,
      joins: 10, // ingressi…
      seconds: 15, // …in questi secondi = raid
      lockdownMinutes: 15,
      minAccountAgeDays: 3, // account più giovani → quarantena (0 = spento)
    },

    antispam: {
      enabled: true,
      messages: 6, // messaggi…
      seconds: 5, // …in questi secondi = flood
      maxMentions: 5,
      maxLines: 20, // "muro di testo"
      maxLength: 1800,
      blockInvites: true, // inviti ad altri server
      timeoutMinutes: 2,
      ignoredChannels: [],
    },

    // Calore (come Wick): ogni messaggio scalda, il calore scende da solo col tempo.
    // A "max" scatta il mute, sempre più lungo se succede di nuovo entro windowHours.
    heat: {
      max: 100,
      decay: 6, // punti persi ogni secondo (chi scrive un messaggio ogni 2 secondi resta fermo)
      warnAt: 70, // avviso "rallenta"
      add: {
        message: 12, line: 1, mention: 10, everyone: 30, emoji: 2, attachment: 8, sticker: 6, link: 10,
        caps: 15, duplicate: 20, similar: 10, zalgo: 40, long: 15, wall: 40,
      },
      timeouts: [5, 15, 60, 360, 1440], // minuti: 1°, 2°, 3°… mute
      windowHours: 6,
    },

    chat: {
      wordFilter: true, // bestemmie e parole discriminatorie (+ quelle aggiunte dallo staff)
      words: [], // parole aggiunte con /chat filtro
      scam: true, // link truffa (finto Nitro, finti Discord/Steam): mute di un giorno
      // Tanti mute nello stesso canale in poco tempo → slowmode d'emergenza.
      panic: { enabled: true, strikes: 3, seconds: 60, slowmode: 10, minutes: 5 },
      // Chat troppo veloce → slowmode per qualche minuto.
      autoSlowmode: { enabled: true, messages: 30, seconds: 10, slowmode: 5, minutes: 3 },
    },

    logs: {
      messageDelete: true,
      messageEdit: true,
      dmOff: true, // chi disattiva i messaggi privati della streak
    },
  },

  // Prigione: il "ban" di Endless.
  jail: {
    role: null, // se vuoto: ruolo che contiene "bannato"
    channel: null, // se vuoto: canale di testo che contiene "bannato"
    appealChannel: null, // se vuoto: canale che contiene "appelli", altrimenti "staff-chat"
    appealCooldownHours: 24, // dopo un appello rifiutato
    panelMessageId: null,
  },

  // Benvenuti e uscite.
  rules: {
    thread: '1205202446104928267', // thread del regolamento (Guida Turistica)
    messages: [], // messaggi del regolamento pubblicati dal bot
  },
  // Vocali temporanee: entri in "🔊・Crea una Max N" e ti crea una vocale in "Temp vc".
  tempVoice: {
    enabled: true,
    category: null, // se vuoto: la categoria "Temp vc"
    hubs: [], // se vuoto: le vocali "Crea una…" in "Joina per Creare"
  },

  // Regolamento dello staff in "📰・regolamento-staff" (la prima volta il canale viene clonato).
  staffRules: {
    channel: null,
    messages: [],
  },
  // Livelli: i ruoli sono quelli già nel server ("level 5+", "level 10+"…).
  levels: {
    enabled: true,
    announceChannel: '1021470128963067934', // dove arriva l'annuncio del nuovo livello (se non lo trova: nel canale dove si sale)
    xpMin: 15,
    xpMax: 25,
    cooldownSeconds: 60, // un messaggio che dà XP al minuto
    voiceXp: 10, // al minuto, in vocale con almeno un'altra persona
    mediaLevel: 5, // da questo livello si mandano immagini, GIF, file e link
    mediaHint: { enabled: true, after: 5, seconds: 20 }, // dopo 5 messaggi, a chi non può ancora mandare media: quanto manca (si cancella da solo)
    ignoredChannels: [],
  },

  // Stelle: la moneta di Endless.
  economy: {
    dailyMin: 100,
    dailyMax: 150,
    streakDays: 7, // dopo 7 giorni di fila il giornaliero vale il doppio
    perMessage: [1, 3], // con ogni messaggio che dà XP
    perVoiceMinute: 1,
    levelUpBonus: 25, // × il livello raggiunto
    payDailyLimit: 5000, // quante stelle si possono regalare al giorno
  },

  // Minigiochi: si gioca con le stelle nel canale dei giochi; il forziere compare in chat.
  games: {
    channel: null, // se vuoto: "・giochi" (se non c'è lo crea il bot vicino a ・bots)
    panelMessageId: null,
    minBet: 10,
    maxBet: 5000,
    threadIdleHours: 48, // un tavolo (thread) senza messaggi da così tanto si cancella da solo
    drop: {
      enabled: true,
      channel: null, // se vuoto: "・general"
      minMinutes: 45, // tra un forziere e l'altro: almeno…
      maxMinutes: 120, // …e al massimo (a caso nel mezzo)
      minMessages: 15, // messaggi in chat dall'ultimo forziere
      min: 50, // stelle nel forziere
      max: 300,
      lifetimeMinutes: 10, // dopo quanto sparisce se nessuno lo apre
    },
  },

  // Canale colori: pannello con le grafiche e i menu.
  colors: {
    channel: null, // se vuoto: il canale "colori" creato per ultimo (la copia)
    messages: [],
  },

  // Ticket: pannello con i pulsanti, un canale privato per ticket.
  tickets: {
    panelChannel: null, // se vuoto: "・ticket" (la prima volta viene clonato e il vecchio va in archivio)
    panelMessageId: null,
    logChannel: null, // se vuoto: "ticket-transcripts", poi i log di sicurezza
    staffRoles: [], // se vuoti: "Endless Staffer" (e "Partner Manager" per le partnership)
    counter: 172, // numero dell'ultimo ticket (si continua da quelli di prima)
    pingOnOpen: true, // menziona lo staff giusto quando si apre un ticket
    callStaffMinutes: 15, // dopo quanto senza risposta si può chiamare lo staff
    remindHours: 24, // lo staff ha scritto e l'utente non risponde: promemoria…
    closeHours: 48, // …e dopo questo il ticket si chiude da solo
  },

  // Partnership: verifica automatica dell'invito, pubblicazione e controlli.
  partners: {
    channel: null, // se vuoto: "・partnership"
    requirementsChannel: null, // se vuoto: "・requisiti" (clonato come i ticket)
    requirementsMessageId: null,
    descriptionChannel: null, // se vuoto: "・descrizione"
    descriptionMessageId: null,
    deskChannel: null, // se vuoto: "📨・invia-partner" (lo crea il bot, solo per i Partner Manager)
    logChannel: null, // se vuoto: "registro-partner", poi i log di sicurezza
    managerRoles: [], // se vuoti: "Partner Manager"
    pingRole: null, // se vuoto: "ping partnership"
    level2Members: 500, // da quanti membri una partnership è di livello 2 (con ping)
    minMembers: 0,
    checkHours: 6, // ogni quanto si ricontrollano gli inviti
    graceHours: 48, // invito rotto: tempo per mandarne uno nuovo
    blacklist: [], // server con cui non si fa partnership
  },

  // Shop: i gradi si comprano con le stelle (immagini originali del canale ⭐・shop).
  shop: {
    channel: null, // se vuoto: "・shop" (la prima volta viene clonato e il vecchio va in archivio)
    messages: [],
    threads: {}, // grado → thread dei vantaggi
    upgradeDiscount: true, // chi ha già un grado paga solo la differenza
    // I gradi si sommano: chi ha Titanium ha anche Premium e Plus+ (e i loro vantaggi).
    // role: come si riconosce il ruolo · xp e daily: % in più di XP e di stelle dal giornaliero
    // maxBet: puntata massima nei giochi · freezes: protezioni della streak in più (regalate e tenibili)
    // chest: moltiplicatore del forziere · tickets: biglietti nei giveaway · eur: prezzo con PayPal (0 = solo stelle)
    items: [
      { key: 'plus', name: 'Endless Plus+', role: 'endless\\s*plus', price: 15000, eur: 2.99, xp: 10, daily: 10, maxBet: 10000, freezes: 1, chest: 1 },
      { key: 'premium', name: 'Endless Premium', role: 'endless\\s*premium', price: 35000, eur: 5.99, xp: 25, daily: 25, maxBet: 25000, freezes: 2, chest: 2, tickets: 2 },
      { key: 'titanium', name: 'Endless Titanium', role: 'endless\\s*titanium', price: 60000, eur: 9.99, xp: 50, daily: 50, maxBet: 50000, freezes: 3, chest: 2, tickets: 3 },
    ],
    // Colori esclusivi (da Premium in su, con /colore)
    colors: [
      { key: 'oro', name: '💎 Oro', color: '#f4c430' },
      { key: 'aurora', name: '💎 Aurora', color: '#3fe0c5' },
      { key: 'rubino', name: '💎 Rubino', color: '#e0115f' },
    ],
    lounge: { text: null, voice: null }, // il salotto Titanium (creato da solo)
    paypal: true, // il pulsante PayPal compare solo se su Render ci sono le chiavi
  },

  // Candidature staff: pannello in "📜・candidatura", risposte allo staff in "🗂・candidature".
  applications: {
    panelChannel: null, // se vuoto: "・candidatura" (la prima volta viene clonato e il vecchio va in archivio)
    panelMessageId: null,
    reviewChannel: null, // se vuoto: "・candidature", poi i log di sicurezza
    closed: [], // ruoli per cui le candidature sono chiuse (helper, moderatore, ...)
    minDays: 7, // da quanti giorni bisogna essere nel server
    retryDays: 14, // dopo un rifiuto, quanto aspettare per riprovare
    pingOnNew: true, // menziona lo Staff Manager quando arriva una candidatura
  },

  // Streak: scrivi almeno un messaggio al giorno (giorno italiano) e la fiamma cresce.
  streak: {
    enabled: true,
    dm: true, // messaggio in privato ogni giorno che la streak sale
    remind: true, // promemoria la sera se oggi non hai ancora scritto
    remindHour: 21,
    remindFrom: 3, // promemoria solo da 3 giorni di streak in su
    dailyBase: 10, // stelle ogni giorno: 10, poi +3 per giorno di streak, fino a 100
    dailyStep: 3,
    dailyMax: 100,
    freezeMax: 3, // protezioni (salvano un giorno saltato) che puoi tenere
    rewards: { 3: 150, 7: 400, 14: 800, 30: 2000, 60: 4000, 100: 7500, 200: 12000, 365: 25000 }, // giorni: stelle
    everyDays: 50, // dopo l'ultimo traguardo: ogni 50 giorni...
    everyStars: 5000, // ...altre 5000 stelle e una protezione
    fireDays: 30, // ruolo "Streak di Fuoco" da 30 giorni
    legendDays: 100, // ruolo "Streak Leggendaria" da 100 giorni
    fireRole: null,
    legendRole: null,
  },

  // Canale "il mio account": grafica e pulsante per vedere le proprie statistiche.
  account: {
    channel: null,
    panelMessageId: null,
  },

  // Club privati: una vocale privata tutta tua in "Club privati" (Titanium o livello alto).
  clubs: {
    channel: null,
    panelMessageId: null,
    minLevel: 30, // da questo livello in su (oppure con Endless Titanium)
    maxMembers: 25, // persone invitate al massimo
    leaveDays: 7, // se il proprietario esce dal server, il club si elimina dopo questi giorni
  },

  // Livelli dello staff: punti per quello che si fa per il server, per salire di grado.
  // Chi ha il livello del grado dopo lo chiede in "📈・richiesta-pex" (Endless Staff).
  staffLevels: {
    channel: null,
    panelMessageId: null,
    retryDays: 7, // dopo un rifiuto, quanto aspettare per richiedere
    // la scala dei gradi: find = come si riconosce il ruolo, level = livello staff per chiederlo
    ladder: [
      { key: 'trial', name: 'Trial Staff', find: '・\\s*trial\\s*staff', level: 0 },
      { key: 'helper', name: 'Helper', find: '・\\s*helper', level: 3 },
      { key: 'moderatore', name: 'Moderatore', find: '・\\s*moderatore', level: 6 },
      { key: 'staffplus', name: 'Staff +', find: '・\\s*staff\\s*\\+', level: 10 },
      { key: 'admin', name: 'Admin', find: '・\\s*admin\\b', level: 15 },
    ],
    // punti: ticket chiuso preso in carico, voto 4-5 stelle, partnership approvata,
    // sanzione (max al giorno), candidatura decisa, giorno di presenza (almeno 5 messaggi),
    // ogni 10 messaggi (max al giorno), ogni 15 minuti in vocale con altri (max al giorno)
    points: { ticket: 20, goodRating: 5, partner: 25, sanction: 5, sanctionsPerDay: 10, application: 10, presence: 5, per10Messages: 1, messagesPerDay: 10, per15Voice: 1, voicePerDay: 16 },
  },

  // Canale "📋・comandi": la guida ai comandi per i membri (creato sotto la guida).
  // Canale dove ognuno sceglie i ping (ruoli "ping news", "ping eventi"…).
  memberCount: { channel: null }, // vocale "›› Membri N" (se vuoto: quella col nome "Membri" e un numero)

  botRole: { id: null }, // ruolo "Bot ufficiale" (creato dal bot all'avvio)

  // Ruoli a chi entra (per nome, senza spazi invisibili) e ruoli ridati a chi rientra.
  joinRoles: {
    enabled: true,
    names: ['Colors', 'Ruolo Custom', 'Special', 'Server', 'Profile', 'Member'],
    restore: true, // chi esce e rientra ritrova i suoi ruoli (non quelli con permessi da staff)
  },

  // Emoji del server copiate sul bot; `delete`: i nomi da togliere dal server (scelti dall'owner).
  // (dopo la pulizia la lista salvata torna vuota, così non si ripete)
  emojiMove: {
    copy: true,
    delete: ['ES__Ricerca', 'ES_Developer', 'ES_discordgiveaway', 'ES_Freccia', 'ES_Guida', 'ES_Regole', 'ES_Martello', 'ES_mute', 'ES_Timer',
      'ES_Unban', 'ES_verify', 'OH_WhiteLoading', 'ES_New1', 'ES_New2', 'ES_reply', 'ES_male', 'ES_female'],
  },

  // "wlc" in general: tre reazioni al messaggio (emoji del server, cercate per nome).
  wlc: {
    enabled: true,
    channel: null, // se vuoto: "📖・general"
    emojis: [
      { name: 'ES_WhiteSparkle', fallback: '✨' },
      { name: 'ES_WhiteButterfly', fallback: '🦋' },
      { name: 'ES_PurpleButterfly', fallback: '💜' },
    ],
  },

  // Promemoria del bump con DISBOARD (al posto di Fibo).
  bump: {
    enabled: true,
    channel: null, // se vuoto: "🪄・bump"
    role: '1020013469799546940', // 🎀・ping bump
    disboardId: '302050872383242240', // il bot DISBOARD
    cooldownMinutes: 120,
    reward: 50, // stelle a chi fa il bump
  },

  pings: {
    channel: null,
    roles: { news: '1094965149993009162' }, // se manca: il ruolo col nome giusto
  },

  commandsGuide: {
    channel: null,
    messageId: null,
  },

  // "🛸・atterra" (porta i ruoli dal vecchio server): anteprima in haru-nero-lol finché live è false.
  // tema delle feste sulle grafiche: 'auto' (1 dicembre – 6 gennaio), 'natale' sempre, 'off' mai
  season: { mode: 'auto' },
  atterra: {
    live: true, // true: esce in ・atterra, dopo aver salvato e tolto i vecchi messaggi
    channel: '1140037489290133614', // 🛸・atterra
  },

  // Annuncio del grande aggiornamento: anteprima in "haru-nero-lol", poi in 📣・news.
  announce: {
    enabled: true,
    id: 'grande-aggiornamento', // cambiandolo si manda un annuncio nuovo
    channel: '1021465431199993906', // 📣・news (se vuoto: il canale di prova "haru-nero-lol")
    ping: true, // @everyone sopra l'annuncio
  },

  // Vantaggi gratis e guida ai perks.
  freePerks: {
    statusEnabled: true, // 💠・supporter a chi ha l'invito di Endless nello stato (serve l'invito personalizzato)
    vanity: 'EndlessIT', // l'invito da mettere nello stato (si usa quello vero del server, se c'è)
    supporterRole: null, // se vuoto: il ruolo "supporter"
    boosterRole: null, // se vuoto: il ruolo "Server Booster" (non quello automatico di Discord)
    boosterRoleSync: true, // il ruolo dei booster segue il boost vero
    supporter: { xp: 10, daily: 10 }, // % in più
    booster: { xp: 20, daily: 20 },
    guideChannel: null,
    guideMessageId: null,
    threads: {}, // boost/livelli/gratis → thread (se vuoto: quelli di sempre)
    threadPosts: {},
  },

  // Counting: si conta insieme in "💯・counting", un numero a testa.
  counting: {
    channel: null,
    panelMessageId: null,
    saveEvery: 100, // ogni quanti numeri il server guadagna un salvataggio
    maxSaves: 3,
    milestone: 100, // ogni 100 numeri: stelle a chi scrive il numero tondo
    milestoneStars: 50,
    recordStars: 25, // a chi supera il record del server
  },

  // Classifica settimanale: domenica alle 12 (ora italiana) in "・classifica".
  weekly: {
    enabled: true,
    channel: '1021465609592119326', // 🏅・classifica
    day: 0, // 0 = domenica
    hour: 12,
    firstRole: null, // se vuoto: "Member Of The Week"
    secondRole: null, // se vuoto: "Argento della Settimana" (creato dal bot)
    thirdRole: null, // se vuoto: "Bronzo della Settimana" (creato dal bot)
    prize1: 2500, // stelle
    prize2: 1500,
    prize3: 1000,
    boost1: 50, // % di XP in più per la settimana
    boost2: 25,
    boost3: 10,
  },

  // Modalità test: l'owner del server e chi aggiunge con /test accesso.
  // Regalo di Natale: anteprima nel canale di prova, poi (solo con l'ok dell'owner) in 📣・news.
  gift: {
    enabled: true,
    id: 'natale-2026', // un pacco a testa per ogni id: per un regalo nuovo si cambia
    channel: '1021465431199993906', // 📣・news
    preview: '990982861588938832', // haru-nero-lol (lo vedono solo gli amministratori)
    from: '2026-12-25T11:00:00+01:00', // quando esce
    to: '2026-12-27T00:00:00+01:00', // quando i pacchi si chiudono
    approved: true, // l'owner ha detto sì (il 24 dicembre, in chat); per un regalo nuovo si riparte da false
  },
  // Compleanni: auguri in general (se vuoto) alle 9, ruolo di un giorno e stelle una volta l'anno.
  birthday: { enabled: true, hour: 9, stars: 1000, channel: null, role: null, waitDays: 7 },
  // Missioni: stelle per la facile, la media e la difficile, più il premio se le fai tutte.
  missions: { enabled: true, stars: [75, 125, 200], bonus: 100 },
  // Eventi dello staff (/evento): dove va l'annuncio (se vuoto: 📣・news).
  events: { channel: null },
  // Domanda del giorno (/domanda): dove (se vuoto: general), stelle di base e quanto aspettare tra una e l'altra.
  question: { channel: null, stars: 50, everyHours: 12 },
  // Emoji e sfondi proposti da chi ha Titanium: dove li guarda lo staff (se vuoto: staff-chat).
  perkRequests: { channel: null },
  // Il gioco delle astronavi. In prova (live: false) sta solo in "🧪・sezione-test", con stelle finte.
  // Con live: true (solo dopo l'ok dell'owner) si cancellano le prove e il gioco apre a tutti.
  // (canali e messaggi il bot li ricorda in meta/astronavi-…, così qui comanda sempre `live`)
  ships: { live: false },
  test: { users: [] },

  welcome: {
    enabled: true,
    channel: null, // se vuoto: "・general" (non quello in archivio)
    ping: true, // menziona il nuovo membro sopra il messaggio
    dm: false, // manda il benvenuto anche in privato
    log: true, // entrate/uscite con inviti in "join-leave"
    logChannel: null,
    autoRoles: [], // ruoli dati a chi entra
    template: null, // copia del benvenuto esistente (/benvenuto copia)
  },
};

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
function merge(base, extra) {
  if (!isObject(base) || !isObject(extra)) return extra ?? base;
  const out = { ...base };
  for (const [k, v] of Object.entries(extra)) out[k] = merge(base[k], v);
  return out;
}

const cache = new Map();
const stored = new Map(); // valori letti dal database all'avvio

// Da chiamare una volta all'avvio, prima di usare le impostazioni.
export async function loadSettings() {
  for (const row of await all('SELECT key, value FROM settings')) stored.set(row.key, JSON.parse(row.value));
  cache.clear();
}

export function getSettings(key) {
  if (cache.has(key)) return cache.get(key);
  const value = merge(structuredClone(DEFAULTS[key] ?? {}), stored.get(key) ?? {});
  cache.set(key, value);
  return value;
}

const writes = new Map();

// Cambia subito in memoria e salva nel database in sottofondo.
export function updateSettings(key, mutate) {
  const value = structuredClone(getSettings(key));
  mutate(value);
  cache.set(key, value);
  stored.set(key, value);
  // i salvataggi della stessa chiave vanno in fila: l'ultimo è sempre quello che resta
  const json = JSON.stringify(value);
  const job = (writes.get(key) ?? Promise.resolve())
    .then(() => run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, json))
    .catch((err) => console.error(`Impostazioni "${key}" non salvate:`, err.message));
  writes.set(key, job);
  job.then(() => { if (writes.get(key) === job) writes.delete(key); });
  return value;
}
