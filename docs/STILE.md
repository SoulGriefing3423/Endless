# Guida di stile di Endless

Ricavata dalla scansione di webhook, messaggi e grafiche del server (dicembre 2026).
Riferimenti visivi: `snapshot/media/` (file citati tra parentesi).

## Identità
- **Logo**: monogramma "E" geometrico bianco, a forma di rombo ruotato (`icona-server.png`).
- **Mascotte**: astronauta cartoon in stile sticker, contorno nero spesso, casco viola scuro.
  Viene mostrato in situazioni diverse: sul razzo con la bandiera Endless, con la valigia
  (trasferimento), mentre innaffia un albero-luna (perks), dentro una scatola "Free",
  in giacca con la valigetta (staff), con la checklist accanto al razzo (guida).
- **Tema narrativo**: lo spazio e il viaggio. "Atterra con stile", "Ben atterrato/a",
  "Viaggiatore", "il nostro astronauta sta riaccendendo i motori", "Endless sta per tornare".
- **Valore dichiarato**: "il primo server in Italia che mette l'esperienza utente al primo posto".

## Palette
| Uso | Colore |
|---|---|
| Blurple principale (sfondi, titoli, icone) | `#5A63E1` |
| Blurple chiaro (sottotitoli nelle card) | `#8188E7` |
| Nuvole su sfondo blurple | `#6875E9` |
| Bianco (card, testo su blurple) | `#FFFFFF` |
| Blu della serie 2022 | `#4C56D3` → `#3D46AC` |
| Notte (banner "Ritorno", "Atterra con stile") | blu notte profondo con nuvole e luna beige |
| Barra degli embed (si fonde con Discord) | `#2B2D31` (prima `#2F3136`) |

Serie banner 2022: ogni sezione ha il suo colore (Info viola, Indice giallo ocra,
Regolamento blu, Ticket arancio, Classifica viola, Colori nella tinta scelta).

## Formati grafici
1. **Card verticale 720×936** (guida, perks, candidatura).
   - Card 1: metà alta blurple con nuvole chiare, logo bianco grande, "Endless" in bianco
     molto pesante e sotto "#Sezione". Onda bianca in basso con l'astronauta.
   - Card 2: pannello bianco arrotondato con ombra morbida su sfondo blurple. Testi blurple
     molto pesanti, icone in cerchio blurple, CTA finale con freccia giù in cerchio blurple.
2. **Banner 1152×576** sopra il messaggio.
   - 2022: forma "blob" colorata a sinistra con il logo, icona 3D in un cerchio, a destra
     "Endless" sottolineato e il nome della sezione con lettere spaziate, "#n" in un angolo.
   - 2026: cielo notturno, astronauta sul razzo, luna in basso a destra, testo bianco pesante.
3. **Striscia footer 1152×144** sotto il testo: sinistra scura, centro bianco,
   astronauta in un cerchio, "Endless" in blu notte e il logo.
4. **Quadrato/verticale 576×720** (classifica, evento, colori).

**Font**: sans-serif molto pesante e arrotondato (simile a Nunito Black/ExtraBold).
Per gli eventi c'è anche un font monospaziato "tech" (`Special EVENT`, orari).

## Regola d'oro (dicembre 2026): tutto a immagini
Indicazione dell'owner: **il server deve basarsi su immagini, come la guida turistica**.
- Formato **verticale 720×936** (il bot le disegna a 1080×1404): bilanciato sia su telefono sia su PC.
- **Immagini grandi, scritte grandi**: niente testo minuscolo dentro le grafiche
  (sotto i 28 px su 1080 di larghezza non si legge dal telefono).
- **Niente riquadro/embed**: il messaggio è solo l'immagine (o le immagini, una sotto l'altra)
  e sotto i pulsanti. Le informazioni stanno dentro l'immagine, non nel testo.
- Per i pannelli dei canali: prima immagine = copertina ("Endless" + "#Sezione"),
  seconda = righe grandi con icona nel cerchio (come "Ben atterrato/a"), poi i pulsanti.
- **Gerarchia** nella seconda immagine (`verticalInfo`):
  1. titolo grande colorato (es. "SCEGLI IL TICKET", "COSA PUOI FARE");
  2. `rows` = riquadri grandi separati: **solo le scelte che hanno un pulsante sotto**, una per pulsante;
  3. `facts` = informazioni: un unico blocco raggruppato con righe più piccole divise da una linea;
  - `tiers` = 2 rettangoli alti affiancati per confrontare due livelli (es. Livello 1 / Livello 2 partnership);
  4. `steps` = 3 passaggi numerati senza riquadro ("Come funziona", "Come si esce"…).
  Un'informazione non va mai in un riquadro grande, sennò sembra un'altra opzione.
- **Niente testo alternativo** sulle immagini (`setDescription` della galleria): Discord
  ci mette sopra il bollino "ALT".
- In `src/lib/cards.js`: `verticalCover`, `verticalInfo`, `streakCard`, `accountCard`.

## Struttura dei messaggi
- **Due embed**: il primo contiene solo il banner, il secondo il testo con la striscia
  footer come immagine. Barra colore `#2B2D31`.
- Il testo fuori dall'embed serve solo per il ping: `@everyone` o `Complimenti @utente`.
- Dal 2026 il bot Endless usa i **Components V2** (container, separatori, media gallery).
- Le guide hanno **pulsanti link** con emoji ES: Trasferisciti, Regole, Perks, Colori,
  Evento Nitro, Torna alla guida.

## Scrittura
- Si dà del **tu**, il tono è amichevole ed entusiasta. Forme inclusive: "Benvenuto/a", "atterrato/a".
- Titolo: `# <emoji> **Titolo**` oppure `<:ES_Verified:…> **Titolo!**`.
- Sottosezioni: `**__<emoji> ・ TITOLO IN MAIUSCOLO__**`.
- Righe con un'emoji ES in testa; il separatore `・` come punto elenco.
- Sottorighe con `<:ES_reply:…>` oppure `╰`.
- Citazioni `>` per i blocchi informativi; corsivo per le note.
- Separatori `━━━━━━━━`. Titoli vecchio stile: `━━━ Endless | Sezione ━━━`.
- Regole numerate con code span: `` ` 1.1 ` `` + testo + simbolo della sanzione (`⋆` mute, `∗` ban).
- Chiusura firmata: *"Grazie e buona permanenza, l'owner. 🤍"*

### Modelli ricorrenti
- Annunci staff: `Complimenti @utente` + embed
  `ES_Verified **Nuova pex!**` / `ES_Mod Staffer: @utente` / `ES_sparcle Pex: @ruolo`.
- Ticket: `ES_Verified **Ticket per … aperto con successo** ES_Bluebut` / `ES_Mod **Manda …**`.
- Benvenuto: `ES_Wel ES_come @utente`, con pulsanti "Clicca per accedere alla Guida Turistica!".

## Nomi
- Canali: `emoji・nome` (es. `📖・general`); vocali `▸ Nome`; categorie `›› Nome ›━━━━`.
- Ruoli: `emoji・Nome` (es. `🛡️・Moderatore`); intestazioni dei ruoli con spazi invisibili.
- Webhook: `Endless | Sezione`.

## Changelog

Ogni modifica al bot va scritta in cima a `src/data/changelog.js`: al riavvio esce nel canale del changelog come immagine (massimo 4 novità per immagine, poi si divide da sola).
