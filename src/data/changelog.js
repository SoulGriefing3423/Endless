// Le novità del bot, dalla più nuova alla più vecchia.
// A ogni modifica si aggiunge una voce in cima: al riavvio il bot la pubblica
// da solo nel canale del changelog (una volta sola, grazie all'id).
//
// { id: unico e mai riusato, date: 'AAAA-MM-GG', title, items: [{ icon, title, text }] (max 6) }
// `after` (facoltativo): il file che deve esistere perché la voce esca (es. il regalo di Natale).
// Icone: alert bars book music card cards chat check chest clock coin dice doc door drop flag
//        bell flame gift hammer heart link lock mail mic micoff radar shield slot snow sparkle star ticket users
export const CHANGELOG = [
  {
    // esce da sola quando il gioco apre a tutti (settings: ships.live)
    id: '2026-12-26-astronavi',
    after: 'meta/astronavi-lancio',
    date: '2026-12-26',
    title: 'La tua astronave',
    items: [
      { icon: 'star', title: 'Una nave a testa', text: 'Nel canale astronavi ognuno ha la sua: la migliori con le stelle e si vede crescere.' },
      { icon: 'hammer', title: 'Lavora da sola', text: 'Scava cristalli anche quando non ci sei. Tu passi a raccoglierli.' },
      { icon: 'flag', title: 'Dieci pianeti', text: 'Dalla Luna al Pianeta Endless: a ogni arrivo un premio, e tre titoli da conquistare.' },
      { icon: 'coin', title: 'Il mercato', text: 'I cristalli si vendono per stelle, fino a un massimo al giorno.' },
      { icon: 'users', title: 'La Stazione Endless', text: 'È l\'obiettivo di tutti: ogni livello dà a tutto il server più XP e più stelle.' },
      { icon: 'chat', title: 'Chi partecipa va più veloce', text: 'Messaggi e vocale danno cristalli alla tua nave.' },
    ],
  },
  {
    id: '2026-12-26-giochi-nello-spazio',
    date: '2026-12-26',
    title: 'I giochi vanno nello spazio',
    items: [
      { icon: 'sparkle', title: 'Grafiche nuove', text: 'Monete, dadi, slot, blackjack, sfide e forziere si giocano sulla superficie di un pianeta.' },
      { icon: 'star', title: 'Si vede se vinci', text: 'Quando vinci tutto diventa verde, con la vincita in grande. Se perdi resta il colore di sempre.' },
      { icon: 'coin', title: 'La nuova moneta', text: 'Testa è il casco dell\'astronauta, croce è il simbolo di Endless.' },
    ],
  },
  {
    id: '2026-12-26-missioni-compleanni-eventi',
    date: '2026-12-26',
    title: 'Missioni, compleanni ed eventi',
    items: [
      { icon: 'check', title: 'Missioni', text: 'Tre cose da fare ogni giorno, uguali per tutti, in cambio di stelle. Le vedi con /missioni.' },
      { icon: 'gift', title: 'Compleanni', text: 'Segna il giorno con /compleanno: auguri in general, un ruolo per un giorno e 1.000 stelle.' },
      { icon: 'flag', title: 'Eventi', text: 'Quando lo staff organizza una serata in vocale premi «Ci sono»: chi partecipa vince stelle.' },
      { icon: 'chat', title: 'Domanda del giorno', text: 'Quando esce in general, rispondi al messaggio e prendi le stelle.' },
    ],
  },
  {
    id: '2026-12-26-vantaggi-dei-gradi',
    date: '2026-12-26',
    title: 'Nuovi vantaggi dei gradi',
    items: [
      { icon: 'heart', title: 'La tua emoji', text: 'Con Plus+ scegli un\'emoji con /reazione: il bot la mette sul messaggio quando ti taggano.' },
      { icon: 'ticket', title: 'Più biglietti', text: 'Nei giveaway chi ha Premium ha 2 biglietti e chi ha Titanium 3: più possibilità di vincere.' },
      { icon: 'sparkle', title: 'Un\'emoji nel server', text: 'Con Titanium proponi un\'immagine con /emoji: se lo staff è d\'accordo la usano tutti.' },
      { icon: 'card', title: 'Il tuo sfondo', text: 'Con Titanium la tua foto va dietro la scheda account: si carica con /sfondo.' },
      { icon: 'gift', title: 'Regala un grado', text: 'Nello shop c\'è il pulsante «Regala»: compri un grado per un amico e lo annuncio in general.' },
    ],
  },
  {
    id: '2026-12-25-regalo-di-natale',
    date: '2026-12-25',
    after: 'meta/regalo-natale-2026-uscito', // esce insieme al regalo
    title: 'Regalo di Natale',
    items: [
      { icon: 'gift', title: 'Un pacco a testa', text: 'Nel canale news c\'è un regalo per te: aprilo entro il 26 dicembre e scopri quante stelle ci sono dentro.' },
      { icon: 'bell', title: 'Avvisami in privato', text: 'Se vuoi, il bot ti scrive quando c\'è un evento importante. Lo accendi e lo spegni tu, quando vuoi.' },
    ],
  },
  {
    id: '2026-12-23-club-di-chi-esce',
    date: '2026-12-23',
    title: 'Club di chi esce',
    items: [
      { icon: 'lock', title: 'Resta 7 giorni', text: 'Se il proprietario di un club privato esce dal server, il club si elimina da solo dopo 7 giorni.' },
      { icon: 'heart', title: 'Se rientri lo ritrovi', text: 'Torni entro 7 giorni? Il club è ancora tuo, con gli stessi invitati.' },
    ],
  },
  {
    id: '2026-12-22-comandi-e-pannelli',
    date: '2026-12-22',
    title: 'Comandi e pulsanti più solidi',
    items: [
      { icon: 'clock', title: 'Risposte che arrivano', text: '/rank, /stelle, /classifica, /giornaliero e molti pulsanti non danno più "non ha risposto in tempo".' },
      { icon: 'ticket', title: 'Ticket più sicuri', text: 'Un ticket si chiude solo se la trascrizione è salvata, e due clic insieme non ne aprono due.' },
      { icon: 'doc', title: 'Candidature e richieste pex', text: 'Se l\'invio non riesce puoi rimandarla subito: non resti più bloccato con una richiesta fantasma.' },
      { icon: 'music', title: 'Musica', text: '/salta funziona anche mentre la canzone si carica, e il bot non esce più se ne hai appena messa una nuova.' },
      { icon: 'shield', title: 'Blocco del server', text: 'Se il server viene bloccato per un raid, si riapre da solo anche se il bot si riavvia nel mezzo.' },
      { icon: 'hammer', title: 'Per lo staff', text: 'Gli elenchi lunghi (avvertimenti, prigione, candidature, partner, acquisti) si aprono sempre.' },
    ],
  },
  {
    id: '2026-12-22-controllo-generale',
    date: '2026-12-22',
    title: 'Bot più veloce e sicuro',
    items: [
      { icon: 'clock', title: 'Più leggero', text: 'Dopo un aggiornamento il bot riparte prima, e ogni messaggio in chat gli costa molto meno lavoro.' },
      { icon: 'coin', title: 'Stelle sempre giuste', text: 'Premi, giornaliero, /paga, giochi e shop contano bene anche se premi due volte o arrivano insieme.' },
      { icon: 'dice', title: 'Partite interrotte', text: 'Se il bot si aggiorna mentre giochi, la puntata torna a chi l\'ha messa, una volta sola.' },
      { icon: 'shield', title: 'Messaggi modificati', text: 'Link truffa, inviti e parole vietate vengono fermati anche se li aggiungi modificando un messaggio.' },
      { icon: 'users', title: 'Ruoli che non si perdono', text: 'Chi esce e rientra dopo un ban finito ritrova i suoi ruoli, senza restare bloccato in prigione.' },
    ],
  },
  {
    id: '2026-12-22-log-messaggi-privati',
    date: '2026-12-22',
    title: 'Messaggi privati della streak',
    items: [
      { icon: 'bell', title: 'Li attivi o li spegni tu', text: 'Quando disattivi o riattivi i messaggi privati della streak, lo staff ora lo vede nei log.' },
    ],
  },
  {
    id: '2026-12-21-tema-natale',
    date: '2026-12-21',
    title: 'Arriva il Natale su Endless',
    items: [
      { icon: 'snow', title: 'Neve dappertutto', text: 'Tutte le grafiche del bot hanno la neve che scende, le lucine di Natale e la neve in fondo.' },
      { icon: 'gift', title: 'Ovunque', text: 'Pannelli, rank, giornaliero, livelli, giochi, shop e classifica: tutto in versione natalizia.' },
      { icon: 'clock', title: 'Fino all\'Epifania', text: 'Il tema resta fino al 6 gennaio, poi le grafiche tornano come prima da sole.' },
    ],
  },
  {
    id: '2026-12-21-comandi-vecchi',
    date: '2026-12-21',
    title: 'Via i comandi che non andavano',
    items: [
      { icon: 'check', title: 'Solo comandi che funzionano', text: 'Spariscono dall\'elenco i vecchi comandi del bot che non rispondevano, come /stats.' },
    ],
  },
  {
    id: '2026-12-20-atterra-grafiche',
    date: '2026-12-20',
    title: 'Atterra: tutto in immagini',
    items: [
      { icon: 'star', title: 'Cosa puoi portare', text: 'Livelli, premi vinti e ruoli custom, fino a 3 ruoli: ora è spiegato in una grafica.' },
      { icon: 'alert', title: 'Le regole', text: 'VIP, donator, staff e colori non si portano, e i ruoli arrivano senza permessi.' },
    ],
  },
  {
    id: '2026-12-20-atterra-nuovo',
    date: '2026-12-20',
    title: 'Atterra con stile rinnovato',
    items: [
      { icon: 'star', title: 'Grafica nuova', text: 'Il canale atterra ha una copertina nuova, la spiegazione resta quella di sempre.' },
      { icon: 'ticket', title: 'Un pulsante e basta', text: 'Per portare i tuoi ruoli dal vecchio server premi Porta i tuoi ruoli: si apre un ticket solo per questo.' },
      { icon: 'clock', title: 'Entro 7 giorni', text: 'Si può fare nei primi 7 giorni dal tuo primo ingresso in Endless.' },
    ],
  },
  {
    id: '2026-12-20-ticket-giusto',
    date: '2026-12-20',
    title: 'Ticket: il bot ti indirizza',
    items: [
      { icon: 'ticket', title: 'Vuoi candidarti?', text: 'Se apri un ticket per candidarti, il bot ti porta subito al pannello delle candidature.' },
      { icon: 'star', title: 'Ruoli dal vecchio server', text: 'Se in un ticket chiedi di portare i tuoi ruoli, il bot ti propone di passare al ticket giusto.' },
      { icon: 'doc', title: 'Candidatura Partner Manager', text: 'Alla domanda su quante partnership faresti basta anche solo un numero.' },
    ],
  },
  {
    id: '2026-12-20-emoji-pulizia',
    date: '2026-12-20',
    title: 'Emoji più in ordine',
    items: [
      { icon: 'sparkle', title: 'Più posto per le emoji', text: 'Le emoji di servizio del bot non occupano più posti nel server: ora le tiene il bot.' },
      { icon: 'check', title: 'Pannelli a posto', text: 'Pulsanti e pannelli del bot continuano a mostrare le stesse icone di prima.' },
    ],
  },
  {
    id: '2026-12-20-ruoli-ingresso',
    date: '2026-12-20',
    title: 'Ruoli all\'ingresso',
    items: [
      { icon: 'users', title: 'Subito i ruoli base', text: 'Chi entra riceve da solo Member e i ruoli Colors, Ruolo Custom, Special, Server e Profile.' },
      { icon: 'door', title: 'Esci e rientri?', text: 'Ritrovi i ruoli che avevi prima di uscire.' },
    ],
  },
  {
    id: '2026-12-20-wlc-reazioni',
    date: '2026-12-20',
    title: 'Benvenuti con stile',
    items: [
      { icon: 'sparkle', title: 'Scrivi wlc', text: 'In general, quando scrivi wlc a chi è appena entrato, il bot aggiunge tre reazioni al tuo messaggio.' },
    ],
  },
  {
    id: '2026-12-20-bump',
    date: '2026-12-20',
    title: 'Promemoria del bump',
    items: [
      { icon: 'clock', title: 'Ogni 2 ore', text: 'Quando si può rifare /bump, il bot avvisa chi ha il ping bump nel canale bump.' },
      { icon: 'coin', title: 'Grazie in stelle', text: 'Chi fa il bump con DISBOARD riceve 50 stelle.' },
      { icon: 'star', title: 'I tuoi bump', text: 'Il bot tiene il conto di quanti bump hai fatto.' },
    ],
  },
  {
    id: '2026-12-20-classifica-ruoli-extra',
    date: '2026-12-20',
    title: 'Classifica settimanale: contano tutti',
    items: [
      { icon: 'flag', title: 'Ruoli extra', text: 'Chi ha ruoli come pic perm o Diary access ora entra in classifica: prima veniva scambiato per staff.' },
    ],
  },
  {
    id: '2026-12-20-classifica-sicura',
    date: '2026-12-20',
    title: 'Classifica settimanale più sicura',
    items: [
      { icon: 'flag', title: 'Esce sempre', text: 'Se il post della domenica non esce, il bot riprova da solo senza ridare stelle o ruoli.' },
    ],
  },
  {
    id: '2026-12-20-changelog-titoli-interi',
    date: '2026-12-20',
    title: 'Changelog: titoli interi',
    items: [
      { icon: 'doc', title: 'Niente più puntini', text: 'I titoli lunghi ora vanno a capo invece di essere tagliati con "…".' },
      { icon: 'check', title: 'Anche i vecchi', text: 'Le novità già pubblicate sono state rifatte con i titoli interi.' },
    ],
  },
  {
    id: '2026-12-20-partner-gestore',
    date: '2026-12-20',
    title: 'Partnership: il gestore',
    items: [
      { icon: 'users', title: 'Il bot chiede chi è', text: 'In invia-partner il bot chiede se il gestore è l\'ultima persona entrata, oppure si sceglie dal menu.' },
      { icon: 'clock', title: 'Non è ancora entrato?', text: 'Scrivi ID, nick o anche solo il nome: la partnership esce da sola appena entra.' },
      { icon: 'door', title: 'Se esce, si toglie', text: 'Se il gestore esce dal server, la sua partnership viene tolta in automatico.' },
    ],
  },
  {
    id: '2026-12-20-partner-ping-solo-se-presente',
    date: '2026-12-20',
    title: 'Partnership: il ping solo se c\'è',
    items: [
      { icon: 'bell', title: 'Niente ping aggiunti', text: 'Se nella descrizione non c\'è @everyone o @here, la partnership esce senza ping, anche dal livello 2.' },
    ],
  },
  {
    id: '2026-12-20-partner-catene',
    date: '2026-12-20',
    title: 'Partnership: ora anche le catene',
    items: [
      { icon: 'link', title: 'Più server in una descrizione', text: 'Si possono mandare catene: una descrizione con gli inviti di più server.' },
      { icon: 'shield', title: 'Controllati tutti', text: 'Il bot controlla ogni server della catena: invito che non scade, niente NSFW, non bloccato.' },
      { icon: 'bell', title: 'Ping dal primo server', text: 'Livello e ping si contano dal primo server della catena.' },
    ],
  },
  {
    id: '2026-12-20-musica-soundcloud',
    date: '2026-12-20',
    title: 'La musica va anche quando YouTube fa i capricci',
    items: [
      { icon: 'music', title: 'Ripiego su SoundCloud', text: 'Se YouTube blocca il bot, la canzone si cerca da sola su SoundCloud e parte lo stesso.' },
      { icon: 'link', title: 'Anche link di SoundCloud', text: 'Con /play ora puoi incollare anche un link di SoundCloud.' },
      { icon: 'clock', title: 'Mai più in attesa', text: '/play risponde sempre: niente più "ci sta lavorando" infinito.' },
    ],
  },
  {
    id: '2026-12-19-vocale-membri',
    date: '2026-12-19',
    title: 'Contatore dei membri automatico',
    items: [
      { icon: 'users', title: 'Membri sempre aggiornati', text: 'La vocale "Membri" cambia numero da sola quando qualcuno entra o esce dal server.' },
    ],
  },
  {
    id: '2026-12-19-changelog-intero',
    date: '2026-12-19',
    title: 'Novità leggibili per intero',
    items: [
      { icon: 'doc', title: 'Niente più testo tagliato', text: 'Nel changelog ogni novità si legge tutta, anche quando è lunga; i titoli lunghi vanno su due righe.' },
      { icon: 'check', title: 'Anche quelle vecchie', text: 'Le novità già pubblicate con il testo tagliato sono state sistemate al loro posto.' },
    ],
  },
  {
    id: '2026-12-19-invia-partner',
    date: '2026-12-19',
    title: 'Partnership in un attimo per i Partner Manager',
    items: [
      { icon: 'mail', title: 'Nuovo canale 📨・invia-partner', text: 'I Partner Manager incollano la descrizione del server e il resto lo fa il bot.' },
      { icon: 'shield', title: 'Controllo automatico', text: 'Invito che non scade, server non già partner, niente NSFW: tutto controllato da solo.' },
      { icon: 'bell', title: 'Il ping giusto', text: 'Il bot sceglie il ping dai membri del server: niente @everyone a caso in partnership.' },
      { icon: 'check', title: 'Subito in partnership', text: 'Se è tutto in regola esce direttamente nel canale partnership.' },
    ],
  },
  {
    id: '2026-12-19-descrizione-ticket',
    date: '2026-12-19',
    title: 'Descrizione nuova anche nei ticket',
    items: [
      { icon: 'ticket', title: 'Ticket partnership', text: 'Nei ticket partnership già aperti la descrizione vecchia è stata sostituita da quella nuova.' },
    ],
  },
  {
    id: '2026-12-19-descrizione-testo',
    date: '2026-12-19',
    title: 'La descrizione nuova è nel canale descrizione',
    items: [
      { icon: 'doc', title: 'Come la vedono i partner', text: 'Nel canale descrizione ora c\'è anche il testo nuovo, con le immagini, proprio come appare negli altri server.' },
    ],
  },
  {
    id: '2026-12-19-ruolo-bot-ufficiale',
    date: '2026-12-19',
    title: 'Nuovo ruolo: Bot ufficiale',
    items: [
      { icon: 'shield', title: 'Bot ufficiale', text: 'Il bot di Endless ora ha il suo ruolo in cima alla lista, così lo riconosci subito.' },
    ],
  },
  {
    id: '2026-12-19-mascotte-rifinita',
    date: '2026-12-19',
    title: 'Astronauti più puliti in tutte le grafiche',
    items: [
      { icon: 'sparkle', title: 'Contorni puliti', text: "Tolti i bordini azzurri rimasti attorno all'astronauta in tutte le immagini." },
      { icon: 'check', title: 'Niente più righe sotto', text: 'Sparita la riga del pavimento sotto il divano, il tavolino e la valigia.' },
      { icon: 'star', title: 'Copertine aggiornate', text: 'Tutti i pannelli del server si aggiornano da soli con la versione nuova.' },
    ],
  },
  {
    id: '2026-12-19-descrizione-link',
    date: '2026-12-19',
    title: 'Descrizione partnership aggiornata ovunque',
    items: [
      { icon: 'link', title: 'Immagini nuove nel testo', text: 'Il testo da copiare e quello che il bot manda nei ticket partnership hanno le immagini nuove.' },
    ],
  },
  {
    id: '2026-12-19-descrizione-ritorno',
    date: '2026-12-19',
    title: 'Descrizione partnership: versione definitiva',
    items: [
      { icon: 'sparkle', title: 'Torna lo stile scuro', text: 'La descrizione torna scura con l\'astronauta col pianeta e "Solo su Endless".' },
      { icon: 'check', title: 'Astronauta più pulito', text: 'Niente più bordi azzurri intorno al pianeta e alla valigia, e niente riga sotto i piedi.' },
    ],
  },
  {
    id: '2026-12-19-descrizione-mix',
    date: '2026-12-19',
    title: 'Descrizione partnership: torna l\'astronauta',
    items: [
      { icon: 'sparkle', title: 'Il meglio delle due', text: 'Titolo da poster con l\'astronauta grande, le cose in più e la scheda "Solo su Endless".' },
    ],
  },
  {
    id: '2026-12-19-descrizione-poster',
    date: '2026-12-19',
    title: 'Descrizione partnership rifatta',
    items: [
      { icon: 'sparkle', title: 'Impaginazione da poster', text: 'Titolo grande con la parola in evidenza, sottotitolo e una scheda che galleggia: "Atterra su Endless" e "Tutto automatico".' },
    ],
  },
  {
    id: '2026-12-19-descrizione-moderna',
    date: '2026-12-19',
    title: 'Nuova descrizione per le partnership',
    items: [
      { icon: 'link', title: 'Stile nuovo', text: 'La descrizione di Endless ora è scura e moderna come le altre schede, con l\'astronauta.' },
      { icon: 'sparkle', title: 'Solo su Endless', text: 'Mette in evidenza la dashboard sul sito, il bot fatto su misura, le streak e i club privati.' },
    ],
  },
  {
    id: '2026-12-19-scegli-ping',
    date: '2026-12-19',
    title: 'Scegli tu i ping',
    items: [
      { icon: 'bell', title: 'Nuovo canale 🔔・ping', text: 'Premi News, Eventi, Partnership o Bump per ricevere solo le notifiche che ti interessano. Ripremi per toglierle.' },
      { icon: 'check', title: 'Tutti o nessuno', text: 'Con un tasto li prendi tutti o li togli tutti, e con "Quali ho?" vedi quelli attivi.' },
    ],
  },
  {
    id: '2026-12-19-giornaliero-livelli-grafica',
    date: '2026-12-19',
    title: 'Giornaliero e livelli con la grafica',
    items: [
      { icon: 'coin', title: '/giornaliero a immagine', text: 'Le stelle di oggi, i giorni di fila e quante ne hai in tutto, con l\'astronauta sulle monete.' },
      { icon: 'bars', title: 'Nuovo livello a immagine', text: 'Quando sali di livello arriva una scheda grande con la tua foto, le stelle vinte, i ruoli nuovi e il prossimo premio.' },
    ],
  },
  {
    id: '2026-12-19-prezzi-gradi',
    date: '2026-12-19',
    title: 'Nuovi prezzi dei gradi',
    items: [
      { icon: 'star', title: 'Gradi in stelle', text: 'I gradi sono per sempre, quindi ora costano un po\' di più: Plus+ 15.000 ⭐, Premium 35.000 ⭐, Titanium 60.000 ⭐.' },
      { icon: 'check', title: 'Chi li ha già li tiene', text: 'Se hai già comprato un grado non cambia niente: resta tuo.' },
      { icon: 'card', title: 'PayPal uguale', text: 'Con PayPal i prezzi restano gli stessi di prima.' },
    ],
  },
  {
    id: '2026-12-19-copertine-pulite',
    date: '2026-12-19',
    title: 'Copertine più pulite',
    items: [
      { icon: 'sparkle', title: 'Logo bianco', text: 'In cima alle copertine ora c\'è solo il simbolo bianco di Endless, senza riquadro.' },
      { icon: 'check', title: 'Astronauti ritagliati meglio', text: 'Niente più alone colorato intorno alla mascotte: i bordi sono puliti.' },
    ],
  },
  {
    id: '2026-12-19-torna-su-pulsante',
    date: '2026-12-19',
    title: 'Torna su, ora con un pulsante',
    items: [
      { icon: 'link', title: 'Funziona anche da telefono', text: 'Sotto le guide lunghe il "Clicca per andare su" adesso è un pulsante: si preme da computer e da telefono.' },
    ],
  },
  {
    id: '2026-12-19-mascotte',
    date: '2026-12-19',
    title: 'Arriva la mascotte',
    items: [
      { icon: 'sparkle', title: 'L\'astronauta di Endless', text: 'Le copertine dei pannelli hanno la nostra mascotte, con una posa diversa per ogni sezione.' },
      { icon: 'star', title: 'Una posa per ogni cosa', text: 'Comandi, ticket, partnership, giochi, club, account, counting, candidature e richiesta pex: ognuno ha il suo astronauta.' },
    ],
  },
  {
    id: '2026-12-19-torna-su',
    date: '2026-12-19',
    title: 'Torna su con un clic',
    items: [
      { icon: 'link', title: 'Clicca per andare su', text: 'Sotto le guide lunghe, fatte di più immagini, ora c\'è un link che ti riporta subito all\'inizio.' },
      { icon: 'check', title: 'Niente doppioni', text: 'La guida dei comandi era arrivata due volte: la copia in più è sparita e non succederà più.' },
    ],
  },
  {
    id: '2026-12-19-livello-per-livello',
    date: '2026-12-19',
    title: 'Livello per livello',
    items: [
      { icon: 'bars', title: 'Cosa dà ogni livello', text: 'Nel thread Livelli della guida ai perks ora c\'è ogni traguardo, dal 5 al 100: le stelle in regalo, il ruolo, la stanza vocale e i vantaggi in più.' },
    ],
  },
  {
    id: '2026-12-19-canale-comandi',
    date: '2026-12-19',
    title: 'Canale comandi',
    items: [
      { icon: 'doc', title: 'Tutti i comandi in un posto', text: 'Nel nuovo canale comandi trovi tutti i comandi del bot che puoi usare, spiegati in breve.' },
      { icon: 'star', title: 'Etichette dei gradi', text: 'I comandi riservati hanno accanto l\'etichetta PLUS+, PREMIUM o TITANIUM.' },
    ],
  },
  {
    id: '2026-12-19-perks-thread',
    date: '2026-12-19',
    title: 'Perks: tornano i thread',
    items: [
      { icon: 'book', title: 'Vantaggi nei thread', text: 'I pulsanti della guida ai perks portano di nuovo ai thread Boost, Livelli e Gratis, con dentro i vantaggi aggiornati.' },
    ],
  },
  {
    id: '2026-12-19-avviso-media',
    date: '2026-12-19',
    title: 'Quando arrivano le immagini',
    items: [
      { icon: 'chat', title: 'Avviso per i nuovi', text: 'Dopo qualche messaggio il bot ti dice quanti XP mancano al livello 5, quando sblocchi immagini, GIF, file e link. Arriva una volta sola e sparisce da solo.' },
    ],
  },
  {
    id: '2026-12-19-perks',
    date: '2026-12-19',
    title: 'Guida ai perks e vantaggi gratis',
    items: [
      { icon: 'book', title: 'Guida ai perks', text: 'Nel canale perks i pulsanti Boost, Livelli e Gratis portano ai thread, con dentro i vantaggi aggiornati.' },
      { icon: 'gift', title: 'Vantaggi boost', text: 'Chi boosta Endless riceve da solo il ruolo booster, +20% XP e +20% stelle dal giornaliero.' },
      { icon: 'link', title: 'Vantaggi gratis', text: 'Presto: metti discord.gg/EndlessIT nel tuo stato e ricevi il ruolo supporter, +10% XP e +10% stelle.' },
    ],
  },
  {
    id: '2026-12-19-colori-casa',
    date: '2026-12-19',
    title: 'I colori tornano a casa',
    items: [
      { icon: 'drop', title: 'Canale colori di sempre', text: 'Il pannello per scegliere il colore ora sta nel canale colori di sempre. I messaggi vecchi sono stati tolti.' },
    ],
  },
  {
    id: '2026-12-19-counting',
    date: '2026-12-19',
    title: 'Counting nuovo',
    items: [
      { icon: 'check', title: 'Contiamo insieme', text: 'Nel canale counting scrivi il numero dopo quello di prima. Un numero a testa: mai due volte di fila.' },
      { icon: 'sparkle', title: 'Anche con i calcoli', text: 'Al posto di 100 puoi scrivere 5*20, (3+2)x20 o 200:2.' },
      { icon: 'shield', title: 'Salvataggi', text: 'Ogni 100 numeri il server guadagna un salvataggio (massimo 3): un errore non fa ripartire da 1.' },
      { icon: 'coin', title: 'Stelle', text: '+50 stelle a chi scrive ogni 100 e +25 a chi batte il record del server.' },
      { icon: 'bars', title: 'Statistiche e classifica', text: 'Con i pulsanti nel canale o con /counting vedi i tuoi numeri, gli errori e chi ha contato di più.' },
      { icon: 'alert', title: 'Niente trucchi', text: 'Se qualcuno cancella o cambia l\'ultimo numero il bot ricorda a tutti quello giusto.' },
    ],
  },
  {
    id: '2026-12-19-descrizione-partner',
    date: '2026-12-19',
    title: 'Nuova descrizione per i partner',
    items: [
      { icon: 'link', title: 'Descrizione aggiornata', text: 'Nei ticket partnership e nel canale descrizione ora c\'è la nuova descrizione di Endless, con le immagini e il nostro invito.' },
    ],
  },
  {
    id: '2026-12-18-partnership-anteprima',
    date: '2026-12-18',
    title: 'Partnership più semplici',
    items: [
      { icon: 'mail', title: 'La nostra descrizione subito', text: 'Appena apri un ticket partnership il bot ti manda la descrizione di Endless, pronta da copiare. Uno dello staff ti risponde al più presto.' },
      { icon: 'radar', title: 'Anteprima', text: 'Lo staff può vedere il vostro messaggio esattamente come uscirà nel canale partnership, prima di pubblicarlo.' },
      { icon: 'check', title: 'Pubblica', text: 'Con un tasto la vostra descrizione va nel canale partnership.' },
      { icon: 'shield', title: 'Niente @everyone', text: 'Gli @everyone e @here nella descrizione diventano il ping partnership se il server è di livello 2, altrimenti vengono tolti.' },
    ],
  },
  {
    id: '2026-12-18-ticket-categoria',
    date: '2026-12-18',
    title: 'Ticket: categoria giusta',
    items: [
      { icon: 'ticket', title: 'Sei nella categoria giusta?', text: 'Se apri un ticket del tipo sbagliato (es. una partnership in Supporto), il bot te lo fa notare e ti chiede se vuoi cambiare.' },
      { icon: 'check', title: 'Cambio con un tasto', text: 'Scegli il tipo giusto e compili il suo modulo: il ticket cambia nome e categoria e arriva alle persone giuste. Non serve aprirne un altro.' },
      { icon: 'cards', title: 'Pulsante "Cambia tipo"', text: 'Lo trovi anche nel messaggio di apertura di ogni ticket, per te e per lo staff.' },
    ],
  },
  {
    id: '2026-12-18-profilo-come-prima',
    date: '2026-12-18',
    title: 'Scheda account',
    items: [
      { icon: 'check', title: 'Torna com\'era', text: 'La scheda del tuo account è tornata come prima, con streak, livello e tutte le statistiche.' },
    ],
  },
  {
    id: '2026-12-18-calore-chat',
    date: '2026-12-18',
    title: 'Sicurezza della chat',
    items: [
      { icon: 'flame', title: 'Calore', text: 'Ogni messaggio scalda: spam, menzioni, emoji, caps e messaggi ripetuti di più. Il calore scende da solo; se arriva al massimo scatta il mute.' },
      { icon: 'clock', title: 'Mute a gradini', text: 'Se ci ricaschi entro poche ore il mute è più lungo: 5 minuti, poi 15, 1 ora, 6 ore, 1 giorno.' },
      { icon: 'alert', title: 'Prima un avviso', text: 'Quando stai per essere mutato il bot ti dice di rallentare.' },
      { icon: 'shield', title: 'Filtri', text: 'Via in automatico bestemmie, parole discriminatorie, inviti ad altri server e link truffa (finto Nitro).' },
      { icon: 'snow', title: 'Slowmode automatico', text: 'Se la chat va troppo veloce o scattano tanti mute insieme, il bot la rallenta per qualche minuto.' },
      { icon: 'lock', title: '/chat per lo staff', text: 'Slowmode e blocco del canale anche a tempo, pulizia con filtri, calore di un utente e parole vietate.' },
    ],
  },
  {
    id: '2026-12-18-livelli-staff',
    date: '2026-12-18',
    title: 'Livelli dello staff',
    items: [
      { icon: 'bars', title: 'Punti per quello che fai', text: 'Lo staff guadagna punti con ticket, partnership, sanzioni, candidature e presenza in chat e in vocale.' },
      { icon: 'star', title: 'Si sale di grado', text: 'Ogni grado ha il suo livello: da Trial Staff fino ad Admin.' },
      { icon: 'flag', title: 'Chat richiesta pex', text: 'Nella nuova chat dello staff vedi il tuo livello e, quando ci arrivi, chiedi il grado dopo con un pulsante.' },
      { icon: 'check', title: 'Risposta veloce', text: 'Owner e Staff Manager accettano con un tasto: il bot cambia i ruoli da solo e ti avvisa in privato.' },
      { icon: 'gift', title: '/staff', text: 'Livello, classifica dello staff e punti bonus per eventi e lavori speciali.' },
    ],
  },
  {
    id: '2026-12-18-candidature-separatore',
    date: '2026-12-18',
    title: 'Candidature staff',
    items: [
      { icon: 'users', title: 'Ruoli dati da soli', text: 'Quando un Owner o uno Staff Manager accetta una candidatura, il bot dà il ruolo richiesto e anche il separatore Staff.' },
    ],
  },
  {
    id: '2026-12-18-classifica-immagini',
    date: '2026-12-18',
    title: 'Classifica settimanale',
    items: [
      { icon: 'bars', title: 'Solo immagini', text: 'La classifica della domenica esce solo con le immagini, e subito sotto vengono menzionati i 3 vincitori.' },
      { icon: 'users', title: 'Senza lo staff', text: 'Lo staff non entra più in classifica: il podio è tutto per i membri.' },
    ],
  },
  {
    id: '2026-12-18-partner-solo-descrizione',
    date: '2026-12-18',
    title: 'Ticket partnership',
    items: [
      { icon: 'doc', title: 'Solo la descrizione', text: 'Per chiedere una partnership basta incollare la descrizione del vostro server: il bot prende l\'invito da lì.' },
    ],
  },
  {
    id: '2026-12-18-comandi-gradi',
    date: '2026-12-18',
    title: 'Nuovi comandi per i gradi',
    items: [
      { icon: 'clock', title: 'Endless Plus+', text: '/afk (chi ti menziona sa che sei via), /promemoria in privato e /playnext per mettere la tua canzone per prima.' },
      { icon: 'sparkle', title: 'Endless Premium', text: '/tema per i colori della scheda account e di /rank, /playlist per salvare la musica e /salvastreak una volta al mese.' },
      { icon: 'gift', title: 'Endless Titanium', text: '/giveaway con le tue stelle, /badge sulla scheda account e /dj per comandare la musica da ovunque.' },
      { icon: 'door', title: 'Club potenziato', text: 'Con Titanium il club privato arriva a 50 invitati e la sua scheda prende i colori del tuo tema.' },
    ],
  },
  {
    id: '2026-12-18-musica',
    date: '2026-12-18',
    title: 'Musica nelle vocali',
    items: [
      { icon: 'music', title: '/play', text: 'Entra in una vocale e scrivi /play con il nome della canzone o un link di YouTube, anche una playlist.' },
      { icon: 'slot', title: 'Pulsanti', text: 'Nella chat della vocale c\'è la scheda con pausa, salta, stop, ripeti, mescola e la coda.' },
      { icon: 'users', title: 'Per chi è in vocale', text: 'I pulsanti funzionano per chi è nella stessa vocale del bot. Ci sono anche /salta e /stop.' },
      { icon: 'clock', title: 'Esce da solo', text: 'Il bot esce dopo 3 minuti senza musica o dopo 1 minuto da solo in vocale.' },
    ],
  },
  {
    id: '2026-12-17-club-privati',
    date: '2026-12-17',
    title: 'Club privati',
    items: [
      { icon: 'lock', title: 'Il tuo club privato', text: 'In 🔐・club-privati premi «Crea il tuo club»: una vocale tutta tua dove entra solo chi inviti tu.' },
      { icon: 'star', title: 'Chi può crearlo', text: 'Chi ha Endless Titanium oppure è almeno al livello 30. Basta una delle due.' },
      { icon: 'card', title: 'Gestisci il tuo club', text: 'Una scheda che vedi solo tu: cambi nome e limite, inviti o togli persone, lo nascondi o lo elimini.' },
    ],
  },
  {
    id: '2026-12-17-shop-gradi-vantaggi',
    date: '2026-12-17',
    title: 'Shop: gradi più forti',
    items: [
      { icon: 'star', title: 'I gradi si sommano', text: 'Titanium ha anche tutto di Premium e di Plus+. Chi sale di grado non perde niente.' },
      { icon: 'users', title: 'Endless Plus+', text: 'Cambi il nickname (anche con /nick), mandi messaggi vocali e punti fino a 10.000 stelle.' },
      { icon: 'drop', title: 'Endless Premium', text: '3 colori esclusivi con /colore, soundboard, forziere doppio e puntate fino a 25.000.' },
      { icon: 'sparkle', title: 'Endless Titanium', text: 'Il tuo ruolo personale con /ruolo, il salotto Titanium (chat e vocale) e puntate fino a 50.000.' },
      { icon: 'snow', title: 'Protezioni della streak', text: 'Ogni grado ti regala protezioni della streak e te ne fa tenere di più.' },
      { icon: 'card', title: 'Presto anche con PayPal', text: 'I gradi si potranno pagare anche con PayPal, una volta sola. Le stelle invece non si vendono.' },
    ],
  },
  {
    id: '2026-12-17-shop-torna-indietro',
    date: '2026-12-17',
    title: 'Shop',
    items: [
      { icon: 'door', title: 'Torna indietro', text: 'Nei thread dei vantaggi c\'è il pulsante che ti riporta alla card del grado nello shop.' },
    ],
  },
  {
    id: '2026-12-17-shop',
    date: '2026-12-17',
    title: 'Shop',
    items: [
      { icon: 'star', title: 'Shop con le stelle', text: 'In ⭐・shop compri Endless Plus+, Premium e Titanium con le stelle: stesse immagini di sempre.' },
      { icon: 'bars', title: 'Vantaggi veri', text: 'Più XP in chat e in vocale e più stelle dal giornaliero: fino a +50% con Titanium.' },
      { icon: 'sparkle', title: 'Paghi la differenza', text: 'Hai già un grado e vuoi quello dopo? Paghi solo la differenza.' },
      { icon: 'book', title: 'Il thread dei vantaggi', text: 'Il pulsante «Vantaggi» apre il thread con tutto quello che sblocchi.' },
    ],
  },
  {
    id: '2026-12-17-candidature-ruoli',
    date: '2026-12-17',
    title: 'Candidature staff',
    items: [
      { icon: 'gift', title: 'Gestore Eventi', text: 'Tra i ruoli disponibili ora c\'è Gestore Eventi; Gestore Classifica non si può più chiedere.' },
    ],
  },
  {
    id: '2026-12-17-candidature-staff',
    date: '2026-12-17',
    title: 'Candidature staff',
    items: [
      { icon: 'users', title: 'Candidati allo staff', text: 'In 📜・candidatura trovi tutti i ruoli disponibili: premi quello che vuoi e rispondi a 5 domande.' },
      { icon: 'chat', title: 'Domande su misura', text: 'Una delle domande cambia in base al ruolo che scegli.' },
      { icon: 'mail', title: 'Risposta in privato', text: 'Accettata o no, il bot ti scrive in privato con l\'esito e cosa fare dopo.' },
    ],
  },
  {
    id: '2026-12-17-descrizione-partner-onda',
    date: '2026-12-17',
    title: 'Descrizione partner',
    items: [
      { icon: 'sparkle', title: 'Ritocchi', text: 'La card torna al centro con l\'astronauta appoggiato sopra, e l\'onda tra le due immagini ora continua senza scalini.' },
    ],
  },
  {
    id: '2026-12-17-descrizione-partner-centrata',
    date: '2026-12-17',
    title: 'Descrizione partner',
    items: [
      { icon: 'sparkle', title: 'Logo al centro', text: 'Il logo di Endless torna al centro e l\'astronauta aspetta accanto alla card.' },
    ],
  },
  {
    id: '2026-12-16-descrizione-partner-astronauta',
    date: '2026-12-16',
    title: 'Descrizione partner',
    items: [
      { icon: 'sparkle', title: 'Un nuovo passeggero', text: 'In alto c\'è un astronauta pronto a partire, e la card invita a salire a bordo.' },
    ],
  },
  {
    id: '2026-12-16-descrizione-partner',
    date: '2026-12-16',
    title: 'Nuova descrizione partner',
    items: [
      { icon: 'link', title: 'Immagini rinnovate', text: 'Nella descrizione per i partner ora si vede cosa trovi su Endless.' },
    ],
  },
  {
    id: '2026-12-16-sputnik',
    date: '2026-12-16',
    title: 'Sputnik è tornato',
    items: [
      { icon: 'sparkle', title: 'La mascotte di Endless', text: 'Il bot ora si chiama Sputnik | Endless, con la foto e il banner di Sputnik.' },
    ],
  },
  {
    id: '2026-12-16-immagini-nitide',
    date: '2026-12-16',
    title: 'Immagini più nitide',
    items: [
      { icon: 'sparkle', title: 'Giochi in alta qualità', text: 'Le immagini dei giochi sono di nuovo nitide, senza perdere velocità.' },
    ],
  },
  {
    id: '2026-12-16-tavoli-thread',
    date: '2026-12-16',
    title: 'Un tavolo tutto tuo',
    items: [
      { icon: 'lock', title: 'Si gioca in privato', text: 'Ogni partita si apre in un thread che vedi solo tu.' },
      { icon: 'users', title: 'Sfide', text: 'Premi «Sfida qualcuno», scegli gioco e avversario: entra nel thread con te.' },
      { icon: 'clock', title: 'Si chiude da solo', text: 'Con il pulsante Chiudi, o dopo 2 giorni senza giocare.' },
      { icon: 'chat', title: 'Canale dei giochi pulito', text: 'Lì resta solo il pannello: non si scrive più.' },
    ],
  },
  {
    id: '2026-12-16-giochi-veloci',
    date: '2026-12-16',
    title: 'Giochi e prigione',
    items: [
      { icon: 'flame', title: 'Risultati più rapidi', text: 'Le immagini dei giochi si creano fino a 9 volte più in fretta e pesano un quinto.' },
      { icon: 'check', title: 'Vinto o perso a colpo d\'occhio', text: 'Il tavolo diventa verde quando vinci e rosso quando perdi.' },
      { icon: 'clock', title: '«Sto giocando…»', text: 'Quando premi Rigioca vedi subito che il bot sta lavorando.' },
      { icon: 'star', title: 'Nuovo livello', text: 'Gli annunci dei livelli arrivano nel loro canale.' },
      { icon: 'hammer', title: 'Prigione', text: 'Il pannello non viene più cancellato e rimandato a ogni riavvio.' },
      { icon: 'doc', title: 'Changelog', text: 'Da oggi ogni novità del bot viene scritta qui.' },
    ],
  },
];
