// Regolamento dello staff, in 📰・regolamento-staff: stessa grafica del
// regolamento del server (intestazione, banner per ogni blocco, riquadri).
// La prima volta il canale viene clonato e il vecchio va in archivio con i
// messaggi di prima; poi il bot aggiorna i messaggi quando cambia il testo.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, SeparatorBuilder, SeparatorSpacingSize, TextDisplayBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { rulesBanner, rulesHeader } from './cards.js';
import { getSettings, updateSettings } from './settings.js';
import { loadFile, saveFile } from './db.js';
import { findText } from './channels.js';
import { freshChannel } from './relocate.js';
import { e } from './theme.js';
import { backToTop } from './backtotop.js';
import { seasonTag } from './season.js';

const LAYOUT = 'v1';
const COLORS = [0x5865f2, 0x1fbf8f, 0xf29b30, 0xf0507a, 0x8b5cf6, 0x3a3f5c];
const ORDINALS = ['1ª', '2ª', '3ª', '4ª', '5ª'];
export const RICHIAMI_GIORNI = 60;

// Le conseguenze per lo staff, dalla più leggera.
const RICHIAMO = 'Richiamo';
const FORMALE = 'Richiamo formale';
const SOSP = (g) => `Sospensione ${g} giorni`;
const DEPEX = 'Depex';
const FUORI = 'Rimozione dallo staff';

export const STAFF_CATEGORIES = [
  {
    name: 'Comportamento',
    rules: [
      { code: 'S1.1', title: 'Dare l\'esempio', text: 'Lo staff rispetta per primo il regolamento del server. Una regola infranta da uno staffer pesa di più.', steps: [FORMALE, SOSP(3), DEPEX] },
      { code: 'S1.2', title: 'Educazione sempre', text: 'Toni calmi con tutti, anche con chi provoca. Niente risposte sarcastiche o umilianti davanti agli utenti.', steps: [RICHIAMO, FORMALE, SOSP(3), DEPEX] },
      { code: 'S1.3', title: 'Panni sporchi in casa', text: 'I disaccordi tra staffer si risolvono in 🌐・staff-chat o in privato, mai nelle chat pubbliche.', steps: [RICHIAMO, FORMALE, SOSP(3)] },
      { code: 'S1.4', title: 'Niente favoritismi', text: 'Stesse regole per tutti: amici, partner e altri staffer compresi.', steps: [FORMALE, DEPEX, FUORI] },
      { code: 'S1.5', title: 'Abuso del ruolo', text: 'Il ruolo non si usa per vantaggi personali: classifiche, stelle, giveaway, litigi o vendette.', steps: [DEPEX, FUORI] },
    ],
  },
  {
    name: 'Sanzioni e prigione',
    rules: [
      { code: 'S2.1', title: 'Sempre con la regola giusta', text: 'Ogni sanzione si dà con /sanziona e il numero della regola: il bot sceglie la pena in base alle recidive. Niente sanzioni "a sentimento".', steps: [RICHIAMO, FORMALE, SOSP(3)] },
      { code: 'S2.2', title: 'Prima le prove', text: 'Prima di sanzionare serve una prova: il link al messaggio o uno screenshot. Nei casi gravi va scritta nel motivo.', steps: [RICHIAMO, FORMALE, SOSP(3)] },
      { code: 'S2.3', title: 'Proporzione', text: 'Nel dubbio si parte da un avviso a voce. Ban permanenti solo se la regola lo prevede subito o con l\'ok di un Admin.', steps: [FORMALE, SOSP(7), DEPEX] },
      { code: 'S2.4', title: 'Mai nelle tue discussioni', text: 'Se sei coinvolto in una lite non sanzioni tu: chiami un altro staffer.', steps: [FORMALE, SOSP(7), DEPEX] },
      { code: 'S2.5', title: 'Il lavoro degli altri', text: 'Una sanzione data da un altro staffer si toglie solo dopo averne parlato con lui o con un superiore.', steps: [FORMALE, SOSP(3), DEPEX] },
      { code: 'S2.6', title: 'Appelli', text: 'Gli appelli si valutano con calma e con le prove. Chi ha dato la sanzione non decide da solo il suo appello.', steps: [RICHIAMO, FORMALE, SOSP(3)] },
    ],
  },
  {
    name: 'Ticket e partnership',
    rules: [
      { code: 'S3.1', title: 'Risposte in tempo', text: 'Un ticket riceve una risposta entro 24 ore. Dopo 24 ore il bot ricorda, dopo 48 ore di silenzio lo chiude.', steps: [RICHIAMO, FORMALE, SOSP(3)] },
      { code: 'S3.2', title: 'Prendi in carico', text: 'Prima di rispondere premi "Prendi in carico", così si sa chi se ne occupa. Non si rubano ticket già presi.', steps: [RICHIAMO, FORMALE] },
      { code: 'S3.3', title: 'Chiusura con il motivo', text: 'Si chiude solo a problema risolto, scrivendo il motivo: la trascrizione resta nei log e l\'utente dà un voto.', steps: [RICHIAMO, FORMALE] },
      { code: 'S3.4', title: 'Partnership', text: 'Le partnership le approvano i Partner Manager, solo con tutti i controlli del bot verdi. Niente eccezioni per amici.', steps: [FORMALE, DEPEX, FUORI] },
    ],
  },
  {
    name: 'Riservatezza e sicurezza',
    rules: [
      { code: 'S4.1', title: 'Quello che resta nello staff', text: 'Log, canali dello staff, ticket, trascrizioni e decisioni interne non escono dallo staff, nemmeno come screenshot.', steps: [DEPEX, FUORI] },
      { code: 'S4.2', title: 'Account protetto', text: 'Autenticazione a due fattori attiva. Mai condividere l\'account, i codici o l\'accesso alla dashboard.', steps: [SOSP(7), FUORI] },
      { code: 'S4.3', title: 'Server e bot', text: 'Ruoli, canali, permessi, bot e impostazioni si toccano solo con l\'ok di un Admin. Le azioni a raffica fanno scattare l\'anti-nuke.', steps: [FORMALE, DEPEX, FUORI] },
      { code: 'S4.4', title: 'Dati degli utenti', text: 'Non si salvano né si girano dati degli utenti (foto, nomi, contatti), nemmeno tra staffer.', steps: [FUORI] },
      { code: 'S4.5', title: 'Modalità test', text: 'I comandi /test servono a provare il bot: non si usano per darsi stelle, livelli o ruoli veri.', steps: [FORMALE, DEPEX, FUORI] },
    ],
  },
  {
    name: 'Attività e gradi',
    rules: [
      { code: 'S5.1', title: 'Presenza', text: 'Fatti vedere in chat e in vocale durante la settimana: lo staff serve quando c\'è gente.', steps: [RICHIAMO, FORMALE, DEPEX] },
      { code: 'S5.2', title: 'Assenze', text: 'Se stai via più di 5 giorni avvisa in 🌐・staff-chat. 14 giorni di assenza senza avviso valgono un depex.', steps: [FORMALE, DEPEX, FUORI] },
      { code: 'S5.3', title: 'Periodo di prova', text: 'Chi entra è Trial Staff per 14 giorni. Alla fine lo Staff Manager decide la conferma, annunciata in 📶・annunci-staff.', steps: [FORMALE, FUORI] },
      { code: 'S5.4', title: 'Promozioni', text: 'I gradi (pex) non si chiedono: si guadagnano con l\'attività e il lavoro fatto bene.', steps: [RICHIAMO, FORMALE] },
      { code: 'S5.5', title: 'Uscire dallo staff', text: 'Chi vuole lasciare avvisa uno Staff Manager prima, non sparisce.', steps: [RICHIAMO] },
    ],
  },
  {
    name: 'Gerarchia',
    rules: [
      { code: 'S6.1', title: 'Le decisioni dei superiori', text: 'Le decisioni di un grado più alto si seguono. Se non sei d\'accordo ne parli in privato, dopo.', steps: [RICHIAMO, FORMALE, SOSP(7), DEPEX] },
      { code: 'S6.2', title: 'Richiami e depex', text: `${3} richiami formali in ${RICHIAMI_GIORNI} giorni valgono un depex. Richiami e depex li decide lo Staff Manager con un Admin.`, steps: [DEPEX] },
      { code: 'S6.3', title: 'L\'ultima parola', text: 'Owner e Co Owner hanno l\'ultima parola su tutto, regolamento compreso.', steps: [FORMALE, FUORI] },
    ],
  },
];

// I ruoli dello staff, dal più alto. Il nome serve se il ruolo non c'è.
export const STAFF_ROLES = [
  { find: /・\s*owner\b/i, name: '🌸・Owner', duty: 'Ultima parola su tutto: server, bot, dashboard e sicurezza.' },
  { find: /co\s*owner/i, name: '💫・Co Owner', duty: 'Affianca l\'owner e lo sostituisce quando non c\'è.' },
  { find: /supervisor/i, name: '🔎・Supervisor', duty: 'Controlla il lavoro dello staff e segue gli appelli più delicati.' },
  { find: /・\s*admin\b/i, name: '👮‍♂️・Admin', duty: 'Gestisce il server, conferma ban permanenti, depex e rimozioni.' },
  { find: /staff\s*manager/i, name: '📊・Staff Manager', duty: 'Candidature, periodo di prova, promozioni e richiami.' },
  { find: /・\s*moderatore/i, name: '🛡️・Moderatore', duty: 'Modera chat e vocali, sanziona, segue prigione e segnalazioni.' },
  { find: /・\s*staff\s*\+/i, name: '🔧・Staff +', duty: 'Staffer esperto: aiuta i moderatori e i nuovi arrivati.' },
  { find: /developer/i, name: '💎・Developer', duty: 'Bot, sito e strumenti tecnici.' },
  { find: /event\s*manager/i, name: '🌐・Event Manager', duty: 'Eventi, giveaway e serate in vocale.' },
  { find: /partner\s*manager/i, name: '📡・Partner Manager', duty: 'Richieste di partnership e server partner.' },
  { find: /gestore\s*classifica/i, name: '🥈・Gestore Classifica', duty: 'Classifiche, livelli e premi della settimana.' },
  { find: /・\s*helper/i, name: '📨・Helper', duty: 'Risponde ai membri e segue i ticket di supporto.' },
  { find: /・\s*trial\s*staff/i, name: '🔰・Trial Staff', duty: 'In prova per 14 giorni: impara affiancando gli altri.' },
  { find: /endless\s*staffer/i, name: '‹⚜️・Endless Staffer ›', duty: 'Lo hanno tutti gli staffer: apre i canali dello staff.' },
];

const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
const count = () => STAFF_CATEGORIES.reduce((n, c) => n + c.rules.length, 0);

function intro() {
  return new TextDisplayBuilder().setContent([
    `## ${e.regole} Regolamento dello staff`,
    `Le regole di chi fa parte dello staff di **Endless**: ${count()} regole in ${STAFF_CATEGORIES.length} blocchi. Valgono insieme al regolamento del server, che lo staff conosce e rispetta per primo.`,
    '',
    `${e.attenzione} **Come funziona**`,
    'Ogni regola ha la sua conseguenza, che sale se si ripete:',
    `**${RICHIAMO}** a voce → **${FORMALE}** scritto, conta per ${RICHIAMI_GIORNI} giorni → **Sospensione**, qualche giorno senza permessi → **${DEPEX}**, si scende di grado → **${FUORI}**.`,
    `-# 3 richiami formali in ${RICHIAMI_GIORNI} giorni valgono un depex. Le cose gravi (fuga di log, abuso del ruolo) possono portare subito alla rimozione.`,
  ].join('\n'));
}

function rolesText(guild) {
  const lines = STAFF_ROLES.map((r) => {
    const role = guild.roles.cache.find((x) => r.find.test(x.name));
    return `${role ? `<@&${role.id}>` : `**${r.name}**`} · ${r.duty}`;
  });
  return [`## ${e.mod} I ruoli dello staff`, 'Dal grado più alto. Ognuno fa il suo e chiede aiuto al grado sopra.', '', ...lines].join('\n');
}

function categoryBox(cat, i, image) {
  const box = new ContainerBuilder().setAccentColor(COLORS[i % COLORS.length]).addMediaGalleryComponents(gallery(image));
  for (const [n, r] of cat.rules.entries()) {
    if (n > 0) box.addSeparatorComponents(new SeparatorBuilder().setDivider(true));
    const steps = r.steps.map((s, k) => `${ORDINALS[k] ?? `${k + 1}ª`} ${s}`).join('  →  ');
    box.addTextDisplayComponents(new TextDisplayBuilder().setContent(`**${r.code} · ${r.title}**\n${r.text}\n-# ${steps}`));
  }
  return box;
}

export function staffRulesChannelFind(guild) {
  return findText(guild, (n) => /regolamento-staff$/i.test(n));
}

async function buildMessages(guild) {
  const header = await rulesHeader(guild.iconURL({ extension: 'png', size: 256 }),
    STAFF_CATEGORIES.map((c) => ({ name: c.name, count: c.rules.length, first: c.rules[0].code })), RICHIAMI_GIORNI, {
      kicker: 'Endless  —  Staff', title: 'Regolamento staff.',
      lines: ['Le regole di chi modera, aiuta e gestisce Endless.', `I richiami formali contano per ${RICHIAMI_GIORNI} giorni.`],
    });
  const top = new ContainerBuilder().setAccentColor(COLORS[0]).addMediaGalleryComponents(gallery('regolamento-staff.png'))
    .addTextDisplayComponents(intro())
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(rolesText(guild)));
  const msgs = [{ box: top, files: [new AttachmentBuilder(header, { name: 'regolamento-staff.png' })] }];
  STAFF_CATEGORIES.forEach((cat, i) => {
    const name = `staff-${i + 1}.png`;
    msgs.push({ box: categoryBox(cat, i, name), files: [new AttachmentBuilder(rulesBanner(i, cat.name), { name })] });
  });
  // in fondo: il regolamento del server, che lo staff deve far rispettare
  const thread = getSettings('rules').thread;
  const last = msgs.at(-1).box.addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent('-# Il regolamento può cambiare: quando succede il bot aggiorna questi messaggi da solo. Far parte dello staff vuol dire averlo letto.'));
  if (thread) {
    last.addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`https://discord.com/channels/${guild.id}/${thread}`).setLabel('Regolamento del server').setEmoji(e.regole),
    ));
  }
  return msgs.map(({ box, files }) => ({ components: [box], files, flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } }));
}

const versionOf = (guild) => createHash('sha1').update(seasonTag())
  .update(LAYOUT + JSON.stringify(STAFF_CATEGORIES) + rolesText(guild) + (getSettings('rules').thread ?? '')).digest('hex');

export async function publishStaffRules(guild, { force = false } = {}) {
  const s = getSettings('staffRules');
  const found = s.channel ? { channel: guild.channels.cache.get(s.channel) ?? null } : await freshChannel(guild, 'regolamento-staff', staffRulesChannelFind);
  const { channel, cloned, note } = found;
  if (!channel) return { skipped: note ?? 'canale 📰・regolamento-staff non trovato' };
  const version = versionOf(guild);
  const meta = JSON.parse((await loadFile('meta/regolamento-staff'))?.toString() ?? 'null');
  const existing = meta?.channel === channel.id
    ? (await Promise.all(s.messages.map((id) => channel.messages.fetch(id).catch(() => null)))).filter(Boolean)
    : [];
  if (!force && meta?.version === version && existing.length === s.messages.length && existing.length) {
    await backToTop('regolamento-staff', channel, s.messages);
    return { skipped: 'già aggiornato', channel: channel.name };
  }

  const payloads = await buildMessages(guild);
  let ids;
  if (existing.length === payloads.length) {
    for (const [i, m] of existing.entries()) await m.edit({ ...payloads[i], attachments: [] });
    ids = existing.map((m) => m.id);
  } else {
    for (const m of existing) await m.delete().catch(() => {});
    ids = [];
    for (const p of payloads) ids.push((await channel.send(p)).id);
  }
  updateSettings('staffRules', (v) => { v.messages = ids; });
  await saveFile('meta/regolamento-staff', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  await backToTop('regolamento-staff', channel, ids);
  return { published: ids.length, channel: channel.name, cloned, note };
}
