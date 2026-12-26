# Per chi lavora al bot

Guida per chi aggiunge o cambia qualcosa a **Sputnik | Endless**, a mano o con il proprio Claude.
Vale insieme a `CLAUDE.md` (regole base) e `docs/STILE.md` (come devono essere le grafiche).
Qui ci sono il modo di lavorare e le decisioni già prese con l'owner: **non vanno cambiate senza chiederglielo**.

## Lingua

- Con l'owner si parla **sempre in italiano**, semplice, senza termini da programmatori.
- Tutto quello che vedono gli utenti è in italiano: messaggi, grafiche, changelog.

## Dove gira e come va online

- Il bot gira su **Render** (piano gratuito); i dati stanno su **Supabase** (Postgres). Vedi `docs/HOSTING.md`.
- Render pubblica da solo ogni modifica che arriva sul ramo **`claude/wonderful-pascal-7cvxmh`**: quel ramo è "il server vero".
- Per vedere quale versione è online: <https://endless-bot-xb27.onrender.com/version> risponde `<commit> · online`.

## Come si lavora in due

- **Ognuno lavora su un ramo suo** (le sessioni di Claude ne creano uno tipo `claude/...`). Niente modifiche dirette sul ramo di Render.
- Quando una cosa è pronta e provata: **pull request verso `claude/wonderful-pascal-7cvxmh`**. La unisce l'owner (o chi lui decide).
- Prima di iniziare una cosa grossa, dirlo all'owner: così non si lavora in due sugli stessi file.
- Mai riscrivere la storia del ramo di Render (niente `push --force`).

## Chiavi e dati privati

- Token del bot, indirizzo del database, client secret di Discord, chiavi PayPal e cookie di YouTube stanno **solo su Render**
  (Environment / Secret Files). **Non si mettono nel codice, non si scrivono in chat, non si mandano a nessuno, nemmeno all'owner.**
- Non chiedere mai all'owner di incollare una chiave in chat: si mette lui su Render.
- Il repository è **pubblico** (deciso dall'owner il 24 dicembre 2026): quello che c'è dentro lo può leggere chiunque.
  Quindi niente chiavi e niente dati personali degli utenti, né qui né in servizi esterni.
- Per provare il bot sul proprio PC serve **un bot di prova proprio** (Discord Developer Portal) e un server di prova:
  copia `.env.example` in `.env` con le tue chiavi. Senza `DATABASE_URL` il bot usa un database locale (`data/endless.db`).

## Regole che valgono sempre

- **Changelog obbligatorio**: ogni modifica che si vede nel server ha una voce in cima a `src/data/changelog.js`
  (id nuovo e mai riusato, data, titolo, massimo 6 novità con icona). Il bot la pubblica da sola al riavvio.
  Una voce già pubblicata non si ripubblica: per una novità in più si fa **una voce nuova**.
- **Stile**: tutto a immagini verticali grandi (1080×1404), niente embed nei pannelli pubblici, niente testo alternativo.
  I canali si chiamano `emoji・nome`. Dettagli in `docs/STILE.md`.
- **Pannelli**: ogni pannello pubblicato all'avvio ha una versione salvata (`meta/...`). Se non è cambiato non si rimanda;
  se cambia **si modifica sul posto**, non se ne manda uno nuovo.
- **Mai cancellare** messaggi o grafiche vecchie senza averne salvato prima una copia.
- Niente modelli di intelligenza artificiale per la moderazione.
- I vecchi bot di Endless non si toccano (li gestisce l'owner).

## Decisioni già prese

### Stelle e gradi
- Le **stelle non si vendono mai con soldi veri**: si guadagnano solo nel server.
- Gradi nello shop (in stelle): **Plus+ 15.000 · Premium 35.000 · Titanium 60.000**. Con PayPal: 2,99 € · 5,99 € · 9,99 €.
- I gradi si sommano (Titanium ha anche Premium e Plus+). Chi ha già un grado paga solo la differenza.

### Partnership
- **Non si elimina nessun messaggio** nei canali partnership: si aggiunge e basta.
- La descrizione di Endless per i partner è in `src/lib/partners.js` (`DEFAULT_DESCRIPTION`): due immagini su imgur,
  il nostro invito e "ping: @everyone/@here". La modifica l'owner con il pulsante **Modifica** nel canale descrizione.
- Il ping lo decide il bot: sotto 500 membri niente ping, da 500 in su il ruolo ping partnership (mai @everyone vero).
- I Partner Manager mandano le partnership in **📨・invia-partner** (`src/lib/partnerdesk.js`): il bot controlla e pubblica.

### Giochi
- Se **vinci** il tavolo diventa verde; se **perdi** o pareggi resta del colore di sempre (niente rosso).
- Sfondo, pianeti e astronave sono in `src/lib/space.js`, nello stile della mascotte.

### Astronavi (il gioco principale del server)
- **È in prova** finché l'owner non dice ok: sta solo in `🧪・sezione-test` (la vede chi è amministratore), con stelle finte e
  pulsanti per andare avanti nel tempo. `/astronave` è nascosto agli altri. In prova non si danno ruoli, bonus o stelle vere.
- **Per aprirlo a tutti**: `ships.live: true` in `src/lib/settings.js`. Al riavvio il bot fa da solo: cancella le prove (una volta
  sola), crea `🚀・astronavi` sopra i giochi, pubblica il changelog, aggiorna la guida ai comandi e i vantaggi nello shop.
- Regole in `ships.js`, messaggi e canale in `shipviews.js`, disegni in `shipcards.js` e `space.js`, pulsanti in `components/nave.js`.
- Stelle: la nave serve soprattutto a **spenderle**. Se ne guadagnano solo con gli arrivi (una volta per pianeta), il mercato
  (massimo al giorno) e i premi della Stazione. I cristalli non si comprano mai con soldi veri.
- La Stazione è di tutti: +2% di XP e di stelle del giornaliero per livello, 10 livelli. Gli annunci escono solo quando qualcuno
  la fa salire di livello, mai da soli.
- Sfondi: in memoria al massimo 5 (6 MB l'uno, vedi `backdrop`). Immagini sempre in WebP a qualità piena: con meno si vedono i
  quadretti sul cielo scuro.

### Missioni, compleanni, eventi e domande
- **Missioni** (`src/lib/missions.js`): tre al giorno, uguali per tutti, così la gente si ritrova a fare le stesse cose. Stelle automatiche.
- **Compleanni** (`src/lib/birthday.js`): solo giorno e mese, **mai l'anno**. Le stelle arrivano se la data è segnata da almeno 7 giorni.
- **Eventi** (`/evento`, `src/lib/serverevents.js`): Event Manager e staff più alto. Il ping è solo quello di chi ha scelto "Eventi".
- **Domanda del giorno** (`/domanda`): la lancia sempre una persona, mai il bot da solo.
- **Niente premi a chi invita amici**: Discord li vieta.
- **Emoji e sfondi** di chi ha Titanium passano sempre dall'ok dello staff (`src/lib/perkrequests.js`).

### Club privati
- Se il proprietario esce dal server, il club si elimina dopo **7 giorni** (`leaveDays`). Se rientra prima, resta suo.

### Annunci
- Gli annunci grandi vanno in **📣・news** con @everyone.
- **Mai un messaggio privato a tutti i membri**, nemmeno uno solo: Discord lo vieta e può bloccare il bot. In privato si scrive solo a chi
  ha premuto **Avvisami in privato** (`src/lib/alerts.js`, comando `/avviso`, al massimo uno al giorno).
- Niente messaggi automatici fatti solo per tenere attiva la chat (vietati anche questi): gli eventi li lancia una persona.
- Regali delle feste (`src/lib/gift.js`): l'anteprima va in **haru-nero-lol** e in news esce solo se l'owner preme **Pubblica**.
  Le grafiche si rifanno con `node scripts/regalo-natale.mjs`.

### Musica
- La musica viene da YouTube con yt-dlp (`src/lib/music.js`). Da Render YouTube blocca chi non ha un account collegato:
  servono i cookie di un account secondario, messi dall'owner su Render come Secret File `cookies.txt`.
- Il dettaglio tecnico degli errori lo vedono solo l'owner e chi è in modalità test.

### Grafiche
- La mascotte (astronauta) è in `assets/mascotte/`. Se si cambia un PNG, alzare `COVER_LOOK` in `src/lib/cards.js`
  così tutte le copertine si rifanno (e `VERSION` in `src/lib/partnerart.js` per le immagini della descrizione).

## Prima di mandare una modifica

1. Controllare che tutto si carichi (senza collegarsi a Discord):
   `DISCORD_TOKEN=x CLIENT_ID=1 GUILD_ID=g node scripts/check.mjs` deve finire con `ok`. Meglio ancora: provare con il bot di prova.
2. Se hai provato con il database locale, cancellalo: `rm -f data/endless.db*`.
3. Voce nel changelog, se si vede nel server.
4. Pull request verso il ramo di Render, con una spiegazione semplice di cosa cambia per gli utenti.
