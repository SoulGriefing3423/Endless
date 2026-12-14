# Endless Bot

Bot Discord **all-in-one** per il server Endless: prende lo stile del server e sostituisce, uno alla volta, tutti i bot esterni.

## Fase 1: crea il bot e scansiona il server

### 1. Crea l'applicazione
1. Vai su <https://discord.com/developers/applications> → **New Application** → dagli il nome del bot.
2. **General Information**: copia l'**Application ID**.
3. **Bot**:
   - **Reset Token** → copia il token (non condividerlo con nessuno, nemmeno in chat).
   - In **Privileged Gateway Intents** attiva tutte e tre: **Presence**, **Server Members** e **Message Content**.
   - Se vuoi che solo tu possa invitarlo, disattiva **Public Bot**.

### Su Windows (il modo più semplice)
1. Installa **Node.js LTS** da <https://nodejs.org> e **Git** da <https://git-scm.com/download/win> (tutto avanti/avanti).
2. Apri il **Prompt dei comandi** e scrivi:
   ```
   git clone -b claude/wonderful-pascal-7cvxmh https://github.com/SoulGriefing3423/Endless.git %USERPROFILE%\Documents\EndlessBot
   ```
3. Apri la cartella `Documenti\EndlessBot` e fai doppio clic su **avvia.bat**: la prima volta chiede i 3 codici e ti dà il link d'invito.
4. **scansiona.bat** fa la scansione del server e apre il report.

Ogni volta che riapri `avvia.bat` scarica da solo l'ultima versione.

### 2a. Su GitHub Codespaces (consigliato, gratis)
1. Sulla pagina del repo: **Code → Codespaces → Create codespace**.
2. GitHub ti chiede `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`: inseriscili (restano privati, salvati nel tuo account).
3. Nel terminale in basso usa i comandi dei passi 3–5 (le dipendenze sono già installate).

### 2b. Su Replit (richiede un piano a pagamento)
1. Replit → **Create Repl** → **Import from GitHub** → incolla l'URL di questo repo.
2. Nel pannello **Secrets** (icona 🔒) aggiungi `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`.
3. Apri la **Shell** e usa i comandi dei passi 3–5 qui sotto (`npm install` la prima volta).
4. Il pulsante **Run** avvia il bot (`npm start`).

### 2c. Sul tuo computer (serve Node.js 20 o superiore)
```bash
git clone <questo repo> && cd Endless
npm install
cp .env.example .env
```
Compila `.env` con `DISCORD_TOKEN`, `CLIENT_ID` e `GUILD_ID`.
Per avere l'ID del server: Discord → Impostazioni → Avanzate → **Modalità sviluppatore**, poi tasto destro sul server → **Copia ID server**.

### 3. Invita il bot
```bash
npm run invite
```
Apri il link e scegli il server. Poi, in **Impostazioni server → Ruoli**, trascina il ruolo del bot **in cima** (sotto al tuo): così vede e gestisce tutto.

### 4. Scansiona il server
```bash
npm run scan
```
Crea `snapshot/REPORT.md` (leggibile) e `snapshot/server.json` (completo).
Il report contiene: stile (colori, decorazioni dei canali, emoji), struttura di canali e ruoli, e per ogni bot esterno dove scrive, colori degli embed, bottoni, reaction role e comandi usati.
Contiene solo dati sui **bot**: nessun dato dei membri.

### 5. Avvia il bot (facoltativo)
Gli slash command si registrano da soli all'avvio.
```bash
npm start
```
In Discord, `/ping` verifica che sia online e `/scan` (solo per gli admin) rifà la scansione e ti manda i file.

## Aggiornamento automatico
`npm start` avvia il bot e ogni minuto controlla GitHub: se ci sono novità scarica il codice,
installa eventuali dipendenze e riavvia il bot da solo. Se il bot va in crash viene riavviato.
Su Codespaces parte da solo all'apertura. `npm run bot` avvia il bot senza aggiornamenti.

## Hosting 24/7 gratis (consigliato): Render + Supabase + UptimeRobot
Guida passo passo in [docs/HOSTING.md](docs/HOSTING.md). Il bot usa Supabase se c'è `DATABASE_URL`,
altrimenti il file locale `data/endless.db` (Codespaces, PC). `npm run migra` copia i dati dal file a Supabase.

## Hosting 24/7 gratis (Oracle Cloud Free, alternativa)
1. Registrati su <https://www.oracle.com/cloud/free/> (chiede una carta solo per verifica, l'Always Free non costa nulla).
2. **Compute → Instances → Create instance**:
   - Image: **Ubuntu 24.04**
   - Shape: **Ampere (VM.Standard.A1.Flex)**, 1 OCPU e 6 GB bastano (Always Free)
   - Scarica la chiave SSH che ti propone.
   - Se dice "out of capacity", riprova più tardi o cambia Availability Domain.
3. Collegati al server: dalla pagina dell'istanza usa **Cloud Shell** oppure, dal tuo PC, `ssh -i chiave.key ubuntu@IP_DEL_SERVER`.
4. Lancia:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/SoulGriefing3423/Endless/claude/wonderful-pascal-7cvxmh/deploy/setup.sh | bash
   ```
   Ti chiede token, Application ID e ID server, poi accende il bot.

Il bot si riavvia da solo se crasha o se il server si riavvia, e **ogni 5 minuti scarica gli aggiornamenti da GitHub**.
Il bot non riceve connessioni dall'esterno, quindi non serve aprire porte nel firewall.
- Log: `journalctl -u endless-bot -f`
- Riavvio: `sudo systemctl restart endless-bot`

## Struttura
```
src/
  index.js            avvio del bot
  deploy-commands.js  registra gli slash command nel server
  scan.js             scansione da terminale
  invite.js           link di invito
  commands/           un file per comando
  events/             un file per evento
  lib/                tema, scanner, report
```

## Moduli
### 🛡️ Sicurezza (sostituisce Wick, Security, Sapphire e la moderazione di Dyno/Carl-bot/ProBot/ZeroTwo)
- **Anti-nuke**: chi elimina/crea troppi canali o ruoli, banna/espelle in massa, crea webhook,
  aggiunge bot o dà permessi pericolosi finisce in quarantena (i ruoli vengono salvati).
- **Anti-raid**: ondata di ingressi → lockdown e inviti in pausa; account troppo nuovi → quarantena.
- **Anti-spam**: flood, menzioni di massa, muri di testo, inviti ad altri server → timeout.
- **Log** in `📂・modlogs`: azioni, messaggi eliminati e modificati.
- Comandi: `/ban` `/unban` `/kick` `/mute` `/warn` `/clear` `/quarantena` `/lockdown` `/sicurezza`.
- `/sicurezza` è usabile solo dal proprietario e da chi è in whitelist.

### 🔨 Prigione (il bot non banna mai davvero)
- `/ban utente durata motivo` toglie tutti i ruoli (li salva) e dà `・bannato`: l'utente vede solo `🔨・bannato`.
- Nel canale c'è un pannello: **Il mio ban** (motivo, staffer, fine con timer in tempo reale) e **Fai appello**.
- Gli appelli arrivano tramite il webhook "Endless | Appelli" in staff-chat (o nel canale scelto), con **Accetta** / **Rifiuta**.
  Dopo un rifiuto si può riprovare dopo 24 ore (modificabile).
- Allo scadere del timer, o con `/unban`, l'utente riavrà i suoi ruoli. Uscire e rientrare dal server non serve a scappare.
- Prima volta: `/prigione configura` (nasconde i canali al ruolo e pubblica il pannello). `/prigione lista` mostra chi è dentro.

### 👋 Benvenuti (sostituisce Mimu e InviteLogger)
- Il benvenuto è **identico a quello che c'era già**: all'avvio il bot copia l'ultimo messaggio di benvenuto
  di Mimu dalle chat general e lo usa come modello (cambia solo membro, nome, avatar e numero del membro).
  `/benvenuto copia` per ricopiarlo, `/benvenuto prova` per vederlo.
- Log in `📁・join-leave` con lo stesso formato di InviteLogger: chi è entrato, chi l'ha invitato e quanti inviti ha.

### 🎨 Stile del server
- `/stile anteprima` mostra cosa cambierebbe (file allegato) e chiede conferma con un pulsante:
  ruoli in formato `emoji・Nome`, categorie `›› Nome ›━━━━`, niente Amministratore tranne Owner/Co Owner/Admin,
  canali nascosti a quarantena e prigione. Elenca anche cosa valutare a mano (ruoli di prova, canali doppi...).
- Prima di applicare salva un backup: `/stile ripristina` rimette tutto com'era.

## 🌐 Dashboard
- Scrivi `/dashboard` su Discord: ricevi un link personale (vale 10 minuti, poi resti dentro 7 giorni).
- Oppure apri il sito e premi **Continua con Discord**. Per attivarlo: Developer Portal → OAuth2 → copia il
  *Client Secret* e aggiungi `<indirizzo>/auth/callback` tra i *Redirects*; su Render aggiungi la variabile
  `DISCORD_CLIENT_SECRET`. Senza, il pulsante dice di usare `/dashboard`.
- Ci sono Panoramica, Sicurezza, Prigione (detenuti con timer, libera, sistema permessi), Benvenuti e Casi.
- La sicurezza la può cambiare solo il proprietario (o chi è in whitelist); il resto chi ha "Gestire server".
- Su Codespaces l'indirizzo è calcolato da solo; altrove si imposta `DASHBOARD_URL` (porta `DASHBOARD_PORT`, predefinita 3000).

## Roadmap
I moduli si decidono dopo la scansione, in base ai bot da sostituire. Ad esempio: tema, benvenuto, moderazione, automod, log, ticket, livelli, reaction role, giveaway, statistiche.
