// Regolamento di Endless: ogni regola ha le sue sanzioni, che salgono a ogni
// recidiva (1ª volta, 2ª volta…). Le recidive contano per RECIDIVA_GIORNI giorni;
// oltre l'ultima sanzione si ripete l'ultima.
import { get } from './db.js';

export const RECIDIVA_GIORNI = 90;

const M = 60_000;
const H = 60 * M;
const G = 24 * H;
const warn = { type: 'warn' };
const mute = (ms) => ({ type: 'mute', ms });
const ban = (ms) => ({ type: 'ban', ms });
const PERMA = ban(0);

export const CATEGORIES = [
  {
    name: 'Rispetto',
    emoji: '🤝',
    rules: [
      { code: '1.1', title: 'Insulti e offese', text: 'Niente insulti o prese in giro pesanti verso altri utenti, nemmeno "per scherzo" se l\'altro non è d\'accordo.', steps: [mute(1 * H), mute(6 * H), ban(1 * G), ban(7 * G)] },
      { code: '1.2', title: 'Discriminazione', text: 'Vietati razzismo, omofobia, transfobia, sessismo e offese per religione, origine o disabilità.', steps: [ban(3 * G), ban(14 * G), PERMA] },
      { code: '1.3', title: 'Molestie e minacce', text: 'Non perseguitare, minacciare o mettere a disagio nessuno, né in chat né in privato.', steps: [ban(7 * G), PERMA] },
      { code: '1.4', title: 'Flame e provocazioni', text: 'Non creare litigi apposta e non provocare per far reagire gli altri.', steps: [warn, mute(2 * H), mute(12 * H), ban(1 * G)] },
      { code: '1.5', title: 'Rispetto verso lo staff', text: 'Puoi non essere d\'accordo con lo staff, ma sempre con educazione.', steps: [warn, mute(3 * H), ban(1 * G)] },
      { code: '1.6', title: 'Istigazione all\'autolesionismo', text: 'Vietato augurare la morte o spingere qualcuno a farsi del male.', steps: [ban(7 * G), PERMA] },
    ],
  },
  {
    name: 'Chat e contenuti',
    emoji: '💬',
    rules: [
      { code: '2.1', title: 'Spam e flood', text: 'Niente messaggi ripetuti, muri di testo, caps lock o emoji a raffica.', steps: [warn, mute(30 * M), mute(3 * H), ban(1 * G)] },
      { code: '2.2', title: 'Menzioni inutili', text: 'Non taggare a vuoto utenti, ruoli o lo staff.', steps: [warn, mute(1 * H), mute(6 * H)] },
      { code: '2.3', title: 'Contenuti NSFW', text: 'Vietati contenuti sessuali o espliciti in qualsiasi forma (testo, immagini, link, avatar).', steps: [ban(3 * G), ban(30 * G), PERMA] },
      { code: '2.4', title: 'Contenuti violenti o shock', text: 'Vietati gore, violenza reale e contenuti fatti per disturbare.', steps: [ban(7 * G), PERMA] },
      { code: '2.5', title: 'Canale sbagliato', text: 'Usa ogni canale per quello a cui serve.', steps: [warn, warn, mute(30 * M)] },
      { code: '2.6', title: 'Bestemmie', text: 'Niente bestemmie, né scritte né in vocale.', steps: [warn, mute(1 * H), mute(6 * H), ban(1 * G)] },
      { code: '2.7', title: 'Attività illegali', text: 'Non parlare di droghe, armi o attività illegali per promuoverle.', steps: [mute(6 * H), ban(3 * G), ban(30 * G)] },
    ],
  },
  {
    name: 'Pubblicità e link',
    emoji: '🔗',
    rules: [
      { code: '3.1', title: 'Pubblicità in chat', text: 'Niente inviti ad altri server fuori dai canali partnership.', steps: [mute(6 * H), ban(3 * G), PERMA] },
      { code: '3.2', title: 'Pubblicità in privato', text: 'Vietato scrivere in privato ai membri per pubblicizzare qualcosa.', steps: [ban(7 * G), PERMA] },
      { code: '3.3', title: 'Truffe e link pericolosi', text: 'Vietati phishing, finti regali Nitro, IP grabber e file pericolosi.', steps: [PERMA] },
      { code: '3.4', title: 'Autopromozione', text: 'Social, canali e video tuoi solo nei canali dedicati.', steps: [warn, mute(1 * H), mute(12 * H)] },
    ],
  },
  {
    name: 'Account e privacy',
    emoji: '🪪',
    rules: [
      { code: '4.1', title: 'Dati personali altrui', text: 'Mai condividere foto, nomi, indirizzi o numeri di altre persone (doxxing).', steps: [PERMA] },
      { code: '4.2', title: 'Account secondari', text: 'Vietato usare altri account per evitare una sanzione o falsare classifiche e votazioni.', steps: [ban(30 * G), PERMA] },
      { code: '4.3', title: 'Impersonare qualcuno', text: 'Non fingerti un membro dello staff, un altro utente o una persona famosa.', steps: [ban(3 * G), PERMA] },
      { code: '4.4', title: 'Profilo inappropriato', text: 'Nickname, foto profilo e stato devono essere adatti a tutti.', steps: [warn, mute(1 * H), ban(1 * G)] },
      { code: '4.5', title: 'Età minima', text: 'Per usare Discord servono almeno 13 anni (Termini di Discord).', steps: [PERMA] },
    ],
  },
  {
    name: 'Vocali',
    emoji: '🎙️',
    rules: [
      { code: '5.1', title: 'Disturbo in vocale', text: 'Niente urla, rumori, soundboard a raffica o modificatori di voce fastidiosi.', steps: [warn, mute(1 * H), mute(6 * H), ban(1 * G)] },
      { code: '5.2', title: 'Registrazioni senza consenso', text: 'Non registrare chi parla in vocale senza il suo permesso.', steps: [ban(3 * G), ban(30 * G), PERMA] },
    ],
  },
  {
    name: 'Server e staff',
    emoji: '🛡️',
    rules: [
      { code: '6.1', title: 'Indicazioni dello staff', text: 'Quando lo staff ti chiede di smettere, smetti.', steps: [warn, mute(2 * H), ban(1 * G)] },
      { code: '6.2', title: 'Abuso di ticket e segnalazioni', text: 'Niente ticket per scherzo o segnalazioni false.', steps: [warn, mute(3 * H), ban(1 * G)] },
      { code: '6.3', title: 'Bug ed exploit', text: 'Se trovi un bug (bot, economia, minigame) segnalalo: sfruttarlo è vietato.', steps: [ban(3 * G), ban(30 * G), PERMA] },
      { code: '6.4', title: 'Raid', text: 'Vietato organizzare o partecipare a raid, qui o verso altri server.', steps: [PERMA] },
      { code: '6.5', title: 'Termini di Discord', text: 'Valgono sempre i Termini di servizio e le Linee guida di Discord.', steps: [ban(7 * G), PERMA] },
    ],
  },
];

export const RULES = CATEGORIES.flatMap((c) => c.rules.map((r) => ({ ...r, category: c.name })));
export const getRule = (code) => RULES.find((r) => r.code === code) ?? null;
export const ruleLabel = (r) => `Regola ${r.code} · ${r.title}`;

// "1 ora", "3 giorni", "Permanente"
export function fmtMs(ms) {
  if (!ms) return 'Permanente';
  const units = [[30 * G, 'mes', 'e', 'i'], [7 * G, 'settiman', 'a', 'e'], [G, 'giorn', 'o', 'i'], [H, 'or', 'a', 'e'], [M, 'minut', 'o', 'i']];
  for (const [size, base, one, many] of units) {
    if (ms >= size && ms % size === 0) { const n = ms / size; return `${n} ${base}${n === 1 ? one : many}`; }
  }
  return `${Math.round(ms / M)} minuti`;
}

export function stepText(step) {
  if (step.type === 'warn') return 'Avvertimento';
  if (step.type === 'mute') return `Mute ${fmtMs(step.ms)}`;
  return step.ms ? `Ban ${fmtMs(step.ms)}` : 'Ban permanente';
}

// Quante volte l'utente ha già infranto questa regola negli ultimi RECIDIVA_GIORNI.
export async function priorOffenses(userId, code) {
  const since = Date.now() - RECIDIVA_GIORNI * G;
  const row = await get('SELECT COUNT(*) AS n FROM cases WHERE user_id = ? AND rule = ? AND active = 1 AND created_at > ?', userId, code, since);
  return Number(row?.n ?? 0);
}

// La sanzione giusta per la prossima infrazione.
export async function nextSanction(userId, rule) {
  const before = await priorOffenses(userId, rule.code);
  const step = rule.steps[Math.min(before, rule.steps.length - 1)];
  return { step, offense: before + 1 };
}

// Per l'autocompletamento dei comandi: cerca per numero o parola.
export function searchRules(query) {
  const q = (query ?? '').toLowerCase().trim();
  return RULES.filter((r) => !q || r.code.startsWith(q) || r.title.toLowerCase().includes(q) || r.category.toLowerCase().includes(q))
    .slice(0, 25)
    .map((r) => ({ name: `${r.code} · ${r.title} — ${r.steps.map(stepText).join(' → ')}`.slice(0, 100), value: r.code }));
}
