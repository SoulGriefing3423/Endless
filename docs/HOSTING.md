# Bot online 24/7 gratis: Render + Supabase + UptimeRobot

```
GitHub (codice) ──aggiornamento automatico──► Render (bot + dashboard)
                                                 │            ▲
                                                 ▼            │ "sei sveglio?" ogni 5 min
                                     Supabase (dati)     UptimeRobot
```

- **Render** fa girare il bot. Ogni volta che il codice cambia su GitHub, si aggiorna da solo.
- **Supabase** conserva i dati: casi, prigione, impostazioni e inviti. Render cancella i file a ogni riavvio, Supabase no.
- **UptimeRobot** visita il bot ogni 5 minuti, così Render non lo mette in pausa.

Si configura una volta sola, in circa 20 minuti, anche da iPad. Dopo non devi più toccare niente.

---

## 1. Supabase (il database)

1. Vai su **supabase.com** → **Start your project** → entra con **GitHub**.
2. **New project**:
   - **Name:** `endless`
   - **Database Password:** premi **Generate a password** e poi **Copy**. Salvala in Note: serve tra poco.
   - **Region:** **Central EU (Frankfurt)**
   - Premi **Create new project** e aspetta un paio di minuti.
3. In alto premi **Connect**.
4. Nella sezione **Connection string** scegli **Session pooler**. Questo punto è importante: quella "Direct" non funziona da Render.
5. Copia l'indirizzo. È fatto così:
   `postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`
6. Al posto di `[YOUR-PASSWORD]` metti la password del punto 2, senza parentesi quadre. Questo è il tuo **DATABASE_URL**.

> Non mandarlo a nessuno, nemmeno a me: contiene la password del database.

## 2. Render (il bot)

1. Vai su **render.com** → **Get Started** → entra con **GitHub**.
2. Quando chiede l'accesso ai repository, scegli **Only select repositories** → **Endless**.
3. Premi **New +** → **Blueprint** → scegli il repository **Endless**.
   Render legge il file `render.yaml` e propone il servizio **endless-bot** (piano Free).
4. Ti chiede 4 valori:
   - **DISCORD_TOKEN:** il token del bot. Sono gli stessi valori che hai messo nei segreti di Codespaces.
   - **CLIENT_ID:** l'ID dell'applicazione.
   - **GUILD_ID:** l'ID del server.
   - **DATABASE_URL:** l'indirizzo di Supabase del passo 1.
5. Premi **Apply** e aspetta qualche minuto. Nei **Logs** deve comparire `✅ Online come Endless...`.
6. In alto trovi l'indirizzo del bot, tipo `https://endless-bot.onrender.com`. Copialo.

> **Prima del punto 5 spegni il bot nel Codespace** (Ctrl+C nel terminale), altrimenti ci sono due bot uguali che rispondono due volte.

## 3. UptimeRobot (lo tiene sveglio)

1. Vai su **uptimerobot.com** → **Register for FREE**.
2. **+ New monitor**:
   - **Monitor type:** HTTP(s)
   - **URL:** l'indirizzo di Render seguito da `/health`, per esempio `https://endless-bot.onrender.com/health`
   - **Monitoring interval:** 5 minutes
3. Premi **Create monitor**.

Se il bot si spegne, UptimeRobot ti manda anche una mail.

## 4. (Facoltativo) Portare i dati dal Codespace

Se nel Codespace c'era già qualcuno in prigione, o c'erano casi e impostazioni, si copiano con un comando.
Lo scrivi una volta sola nel terminale del Codespace, mettendo il tuo indirizzo di Supabase:

```bash
DATABASE_URL="postgresql://..." npm run migra
```

Poi su Render premi **Manual Deploy** → **Restart service**, così il bot rilegge le impostazioni.

## Fatto!

- Il bot è acceso sempre, anche con iPad e Codespace spenti.
- Ogni aggiornamento che faccio arriva da solo su Render in 2-3 minuti.
- La dashboard è su `https://endless-bot.onrender.com`. Ci entri sempre con `/dashboard` su Discord.

### Se qualcosa non va
- **Il bot è offline:** su Render apri **Logs** e mandami uno screenshot.
- **Nei log c'è un errore con "database" o "password":** controlla che il DATABASE_URL sia quello del **Session pooler** e che dentro ci sia la password giusta.
- **Il piano gratuito di Render** dà 750 ore al mese, abbastanza per un servizio sempre acceso. Non crearne altri gratuiti nello stesso account.
