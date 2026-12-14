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

    logs: {
      messageDelete: true,
      messageEdit: true,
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

// Cambia subito in memoria e salva nel database in sottofondo.
export function updateSettings(key, mutate) {
  const value = structuredClone(getSettings(key));
  mutate(value);
  cache.set(key, value);
  stored.set(key, value);
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value))
    .catch((err) => console.error(`Impostazioni "${key}" non salvate:`, err.message));
  return value;
}
