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
```bash
npm run deploy
npm start
```
In Discord, `/ping` verifica che sia online e `/scan` (solo per gli admin) rifà la scansione e ti manda i file.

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

## Roadmap
I moduli si decidono dopo la scansione, in base ai bot da sostituire. Ad esempio: tema, benvenuto, moderazione, automod, log, ticket, livelli, reaction role, giveaway, statistiche.
