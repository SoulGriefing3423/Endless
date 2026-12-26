import { Events } from 'discord.js';
import { registerCommands } from '../lib/registerCommands.js';
import { setupJail, startJailTimer } from '../lib/jail.js';
import { fixTruncatedChangelog, publishChangelog } from '../lib/changelog.js';
import { cacheInvites, captureTemplate, welcomeChannel } from '../lib/welcome.js';
import { getSettings } from '../lib/settings.js';
import { loadFile } from '../lib/db.js';
import { config } from '../config.js';
import { syncProfile } from '../lib/profile.js';
import { setBannerLogo } from '../lib/banners.js';
import { syncEmojis } from '../lib/emojis.js';
import { resetOldLevels, setupMedia, startVoiceXp } from '../lib/levels.js';
import { publishColors } from '../lib/colors.js';
import { publishRules } from '../lib/rulebook.js';
import { publishStaffRules } from '../lib/staffrules.js';
import { loadOpenTickets, publishTicketPanel, startTicketTimer } from '../lib/tickets.js';
import { descriptionChannel, publishDescription, publishDescriptionText, publishRequirements, refreshTicketDescriptions, startPartnerTimer } from '../lib/partners.js';
import { startWeeklyTimer } from '../lib/weekly.js';
import { startBumpTimer } from '../lib/bump.js';
import { backfillBaseRoles } from '../lib/joinroles.js';
import { copyEmojisToApp, deleteChosenEmojis, loadEmojiMap } from '../lib/emojimove.js';
import { startStreakTimer } from '../lib/streak.js';
import { startTempVoice } from '../lib/tempvoice.js';
import { publishAccountPanel } from '../lib/account.js';
import { publishClubs, startClubTimer } from '../lib/clubs.js';
import { publishPex, startStaffActivity } from '../lib/stafflevels.js';
import { startChatTimers } from '../lib/chatguard.js';
import { resumeLockdown } from '../lib/security.js';
import { startGift, syncPreview } from '../lib/gift.js';
import { startBirthdays } from '../lib/birthday.js';
import { cleanMissions } from '../lib/missions.js';
import { startEvents } from '../lib/serverevents.js';
import { loadQuestion } from '../lib/question.js';
import { setupCounting } from '../lib/counting.js';
import { publishPerksGuide, sweepFreePerks } from '../lib/freeperks.js';
import { publishAnnouncement } from '../lib/announce.js';
import { publishCommandsGuide } from '../lib/commandsguide.js';
import { publishPings } from '../lib/pings.js';
import { ensureBotRole } from '../lib/botrole.js';
import { scheduleMemberCount } from '../lib/membercount.js';
import { publishDesk } from '../lib/partnerdesk.js';
import { ensureYtDlp } from '../lib/music.js';
import { loadAfk, loadReactions, startReminders } from '../lib/perks.js';
import { startGiveaways } from '../lib/giveaway.js';
import { resumeOrders } from '../lib/paypal.js';
import { publishGamesPanel, refundOpenGames } from '../lib/games.js';
import { startThreadSweeper } from '../lib/gamethreads.js';
import { publishShips, startShips } from '../lib/shipviews.js';
import { publishApplicationsPanel } from '../lib/applications.js';
import { ensureTierPerks, publishShop, setShopGuild } from '../lib/shop.js';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`✅ Online come ${client.user.tag}`);
    // le emoji copiate sul bot sostituiscono quelle del server nei testi del bot
    await loadEmojiMap().then((n) => n && console.log(`😀 Emoji del bot in uso: ${n}`)).catch((err) => console.error('Emoji (mappa):', err.message));
    startJailTimer(client);
    startVoiceXp(client, config.guildId);
    startTicketTimer(client, config.guildId);
    startPartnerTimer(client, config.guildId);
    startWeeklyTimer(client, config.guildId);
    startBumpTimer(client, config.guildId); // promemoria del bump ogni 2 ore
    startStreakTimer(client, config.guildId);
    const vcGuild = client.guilds.cache.get(config.guildId);
    if (vcGuild) await startTempVoice(vcGuild).then((r) => console.log(`🔊 Vocali temporanee: ${r.hubs} canali "crea", ${r.active} attive${r.created ? `, ${r.created} create adesso` : ''}`)).catch((err) => console.error('Vocali temporanee:', err.message));
    // Partite di blackjack e sfide rimaste a metà quando il bot si è spento: puntate restituite.
    await refundOpenGames().then((n) => n && console.log(`🎰 Puntate restituite di partite interrotte: ${n}`)).catch((err) => console.error('Giochi:', err.message));
    await loadOpenTickets().then((n) => n && console.log(`🎫 Ticket aperti: ${n}`)).catch((err) => console.error('Ticket:', err.message));
    // Tutto quello che ha un orario parte subito, prima dei pannelli (che possono metterci un po').
    // AFK salvati, promemoria, giveaway, slowmode e blocchi a tempo continuano dopo un riavvio.
    await loadAfk().then((n) => n && console.log(`💤 ${n} AFK`)).catch((err) => console.error('AFK:', err.message));
    await loadReactions().then((n) => n && console.log(`😀 ${n} emoji personali`)).catch((err) => console.error('Emoji personali:', err.message));
    startReminders(client, config.guildId);
    startGiveaways(client, config.guildId);
    startChatTimers(client, config.guildId);
    if (vcGuild) await resumeLockdown(vcGuild).then((on) => on && console.log('🔒 Lockdown a tempo in corso: si riapre da solo')).catch((err) => console.error('Lockdown:', err.message));
    if (vcGuild) startBirthdays(vcGuild); // auguri, ruolo di un giorno e stelle
    if (vcGuild) startEvents(vcGuild); // eventi dello staff: inizio, presenze e stelle
    await loadQuestion().catch((err) => console.error('Domanda del giorno:', err.message));
    cleanMissions().catch((err) => console.error('Missioni:', err.message));
    // Regalo di Natale: l'anteprima nel canale di prova; in news esce solo con l'ok dell'owner.
    if (vcGuild) {
      startGift(vcGuild);
      await syncPreview(vcGuild).then((r) => console.log(`🎁 Regalo di Natale: ${r.skipped ? `anteprima ${r.skipped}` : `anteprima in #${r.channel}`}`)).catch((err) => console.error('Regalo (anteprima):', err.message));
    }
    startStaffActivity(client, config.guildId); // livelli dello staff: conta chat e vocale
    startThreadSweeper(client); // tavoli fermi da 2 giorni: via
    resumeOrders(client, config.guildId); // pagamenti rimasti a metà
    const guild = client.guilds.cache.get(config.guildId);
    await registerCommands(client).catch((err) => console.error('Registrazione comandi fallita:', err.message));
    if (!guild) return;
    await ensureBotRole(guild)
      .then((r) => console.log(r.skipped ? `🤖 Ruolo Bot ufficiale: ${r.skipped}` : `🤖 Ruolo Bot ufficiale${r.created ? ' creato' : ''}${r.moved ? ', spostato in alto' : ''}${r.onTop ? ' · è in cima' : ' · per metterlo in cima a tutti trascinalo su in Impostazioni › Ruoli'}`))
      .catch((err) => console.error('Ruolo Bot ufficiale:', err.message));
    await backfillBaseRoles(guild)
      .then((r) => !r.skipped && console.log(`🎐 Ruoli base (${r.roles.join(', ')}) dati a ${r.fixed} membri che non li avevano`))
      .catch((err) => console.error('Ruoli base:', err.message));
    scheduleMemberCount(guild); // vocale "Membri N" sempre col numero giusto
    setShopGuild(guild); // i vantaggi dei gradi (puntate dei giochi) leggono da qui
    await cacheInvites(guild).catch(() => {});
    if (getSettings('emojiMove').copy) {
      await copyEmojisToApp(client, guild)
        .then((r) => console.log(`😀 Emoji copiate sul bot: ${r.copied} nuove, ${r.onBot}/${r.total} in tutto${r.failed ? `, ${r.failed} non riuscite` : ''}`))
        .catch((err) => console.error('Emoji (copia):', err.message));
      await deleteChosenEmojis(guild)
        .then((r) => r.deleted && console.log(`😀 Emoji tolte dal server: ${r.deleted} · messaggi del bot aggiornati: ${r.messages}${r.missing?.length ? ` (senza copia, lasciate: ${r.missing.join(', ')})` : ''}`))
        .catch((err) => console.error('Emoji (pulizia):', err.message));
    }
    await syncProfile(client, guild).catch((err) => console.error('Profilo:', err.message));
    await setBannerLogo(guild.iconURL({ extension: 'png', size: 256 })).catch(() => {});
    await syncEmojis(client)
      .then((r) => console.log(`😀 Emoji del bot: ${r.total} (${r.created} nuove, ${r.updated} aggiornate)`))
      .catch((err) => console.error('Emoji:', err.message));
    await resetOldLevels(guild)
      .then((n) => n !== null && console.log(`📈 Livelli da zero: tolti ${n} ruoli dei livelli vecchi`))
      .catch((err) => console.error('Reset livelli:', err.message));
    await setupMedia(guild)
      .then((r) => console.log(r.skipped ? `📷 Media: ${r.skipped}` : `📷 Media dal ruolo ${r.role}: ${r.changed} canali aggiornati`))
      .catch((err) => console.error('Media:', err.message));

    // Partnership e ticket: la prima volta i canali vengono clonati e i
    // vecchi vanno in archivio (privati). Prima i requisiti, che citano il
    // canale dei ticket, poi il pannello dei ticket, che cita i requisiti.
    const moved = (r) => (r.cloned ? ` · canale clonato, il vecchio è in archivio` : '') + (r.note ? ` · ${r.note}` : '');
    await publishRequirements(guild)
      .then((r) => console.log(r.skipped ? `🤝 Requisiti partnership: ${r.skipped}` : `🤝 Requisiti partnership pubblicati in #${r.channel}${moved(r)}`))
      .catch((err) => console.error('Requisiti partnership:', err.message));
    await publishTicketPanel(guild)
      .then((r) => console.log(r.skipped ? `🎫 Pannello ticket: ${r.skipped}` : `🎫 Pannello ticket pubblicato in #${r.channel}${moved(r)}`))
      .catch((err) => console.error('Pannello ticket:', err.message));
    // Candidature staff: la prima volta il canale viene clonato e il vecchio va in archivio.
    await publishApplicationsPanel(guild)
      .then((r) => console.log(r.skipped ? `📜 Candidature: ${r.skipped}` : `📜 Candidature pubblicate in #${r.channel}${moved(r)}`))
      .catch((err) => console.error('Candidature:', err.message));
    // Shop: la prima volta ricopia le immagini originali, clona il canale e il vecchio va in archivio.
    await publishShop(guild)
      .then((r) => console.log(r.skipped ? `⭐ Shop: ${r.skipped}` : `⭐ Shop pubblicato in #${r.channel} (${r.published} messaggi)${moved(r)}`))
      .catch((err) => console.error('Shop:', err.message));
    // Vantaggi dei gradi che vivono nel server: permessi, colori esclusivi, salotto Titanium.
    await ensureTierPerks(guild)
      .then((done) => done.length && console.log(`💎 Gradi: ${done.join(', ')}`))
      .catch((err) => console.error('Vantaggi gradi:', err.message));
    // Immagini della descrizione partnership: un messaggio nuovo, una volta sola.
    await import('../lib/partnerart.js').then(({ publishPartnerArt }) => publishPartnerArt(guild, descriptionChannel(guild)))
      .then((r) => console.log(r.skipped ? `🖼️ Immagini descrizione: ${r.skipped}` : `🖼️ Immagini descrizione pubblicate in #${r.channel}`))
      .catch((err) => console.error('Immagini descrizione:', err.message));
    await publishDescription(guild)
      .then((r) => console.log(r.skipped ? `📃 Descrizione partnership: ${r.skipped}` : `📃 Descrizione partnership pubblicata in #${r.channel}`))
      .catch((err) => console.error('Descrizione partnership:', err.message));
    await publishDescriptionText(guild)
      .then((r) => console.log(r.skipped ? `📃 Testo descrizione: ${r.skipped}` : `📃 Testo descrizione ${r.edited ? 'aggiornato' : 'mandato'} in #${r.channel}`))
      .catch((err) => console.error('Testo descrizione:', err.message));
    await publishDesk(guild)
      .then((r) => console.log(r.skipped ? `📨 Invia partner: ${r.skipped}` : `📨 Invia partner pubblicato in #${r.channel}${r.created ? ' (canale creato)' : ''}`))
      .catch((err) => console.error('Invia partner:', err.message));
    await import('../lib/atterra.js').then(({ publishAtterra }) => publishAtterra(guild))
      .then((r) => console.log(r.skipped ? `🛸 Atterra: ${r.skipped}` : `🛸 Atterra pubblicato in #${r.channel}${r.preview ? ' (anteprima)' : ''}${r.cleared ? ` · ${r.cleared.saved} vecchi salvati, ${r.cleared.removed} tolti` : ''}`))
      .catch((err) => console.error('Atterra:', err.message));
    await refreshTicketDescriptions(guild)
      .then((n) => n && console.log(`📃 Descrizione aggiornata in ${n} ticket partnership aperti`))
      .catch((err) => console.error('Descrizione nei ticket:', err.message));

    // Benvenuto: copiamo quello che c'è già in ・general (se manca, se mancano
    // le immagini o se era stato preso da un'altra chat).
    const template = getSettings('welcome').template;
    const missing = template && (await Promise.all(template.files.map((f) => loadFile(`welcome/${f}`)))).some((f) => !f);
    const elsewhere = template && welcomeChannel(guild) && template.source.channelId !== welcomeChannel(guild).id;
    const old = template && (template.version ?? 1) < 3; // copiato con una versione vecchia
    if (!template || missing || elsewhere || old) {
      const t = await captureTemplate(guild).catch((err) => console.error('Copia benvenuto:', err.message));
      console.log(t ? `👋 Benvenuto copiato dal messaggio di ${t.source.author} in #${guild.channels.cache.get(t.source.channelId)?.name}` : '⚠️ Benvenuto esistente non trovato: usa /benvenuto copia');
    }
    console.log(`👋 I benvenuti arrivano in #${welcomeChannel(guild)?.name ?? '(canale non trovato)'}`);

    // Prigione: pannello nel canale e permessi sistemati (tocca solo ciò che manca).
    await setupJail(guild)
      .then((r) => console.log(`🔨 Prigione pronta in #${r.channel.name} (${r.changed} canali sistemati). Un bannato vede: ${r.visible.join(', ')}`))
      .catch((err) => console.error('Prigione:', err.message));

    // Regolamento nel suo thread (solo se è cambiato).
    await publishRules(guild)
      .then((r) => console.log(r.skipped ? `📜 Regolamento: ${r.skipped}` : `📜 Regolamento pubblicato (${r.published} messaggi, pulsante indietro: ${r.back ? `${r.back.url} (da ${r.backFrom})` : 'non trovato'})${r.notes.length ? ` ・ ${r.notes.join(' ・ ')}` : ''}`))
      .catch((err) => console.error('Regolamento:', err.message));

    // Regolamento dello staff (la prima volta: canale clonato, il vecchio in archivio).
    await publishStaffRules(guild)
      .then((r) => console.log(r.skipped ? `📰 Regolamento staff: ${r.skipped}` : `📰 Regolamento staff pubblicato in #${r.channel} (${r.published} messaggi)${r.cloned ? ' · canale clonato, il vecchio è in archivio' : ''}${r.note ? ` · ${r.note}` : ''}`))
      .catch((err) => console.error('Regolamento staff:', err.message));

    // Colori dopo il regolamento: il "torna alla Guida" usa lo stesso link.
    await publishColors(guild)
      .then((r) => console.log(r.skipped ? `🎨 Colori: ${r.skipped}` : `🎨 Colori pubblicati in #${r.channel} (${r.published} messaggi)${r.moved ? ` · spostati qui${r.from ? ` da #${r.from}` : ''}, ${r.cleared} messaggi vecchi tolti` : ''}`))
      .catch((err) => console.error('Colori:', err.message));

    // "Il mio account": la prima volta crea il canale sotto i colori.
    await publishAccountPanel(guild)
      .then((r) => console.log(r.skipped ? `👤 Il mio account: ${r.skipped}` : `👤 Il mio account pubblicato in #${r.channel}${r.created ? ' (canale creato)' : ''}`))
      .catch((err) => console.error('Il mio account:', err.message));

    // Minigiochi: la prima volta crea "🎰・giochi" vicino a ・bots.
    await publishGamesPanel(guild)
      .then((r) => console.log(r.skipped ? `🎰 Giochi: ${r.skipped}` : `🎰 Giochi pubblicati in #${r.channel}`))
      .catch((err) => console.error('Giochi:', err.message));
    // Astronavi: in prova nella sezione test (solo amministratori), poi in "🚀・astronavi" per tutti.
    await publishShips(guild)
      .then((r) => console.log(`🚀 Astronavi ${r.live ? 'aperte a tutti' : 'in prova'} in #${r.channel}: ${r.ships} navi${r.changed ? ', pannello aggiornato' : ''}${r.launched ? ' · prove cancellate, si parte da zero' : ''}`))
      .catch((err) => console.error('Astronavi:', err.message));
    startShips(guild); // chi è arrivato atterra: premio, titolo e diario di bordo
    // Musica: scarica yt-dlp in sottofondo, così il primo /play è veloce.
    ensureYtDlp().then((bin) => console.log(`🎵 Musica pronta (${bin})`)).catch((err) => console.error('Musica (yt-dlp):', err.message));
    // Club privati: la prima volta crea "🔐・club-privati" nella categoria.
    await publishClubs(guild)
      .then((r) => console.log(r.skipped ? `🔐 Club privati: ${r.skipped}` : `🔐 Club privati pubblicati in #${r.channel}${r.created ? ' (canale creato)' : ''}`))
      .catch((err) => console.error('Club privati:', err.message));
    startClubTimer(guild); // club di chi è uscito dal server: via dopo 7 giorni
    // Livelli dello staff: la prima volta crea "📈・richiesta-pex" in Endless Staff.
    await publishPex(guild)
      .then((r) => console.log(r.skipped ? `📈 Richiesta pex: ${r.skipped}` : `📈 Richiesta pex pubblicata in #${r.channel}${r.created ? ' (canale creato)' : ''}`))
      .catch((err) => console.error('Richiesta pex:', err.message));
    await publishPings(guild)
      .then((r) => console.log(r.skipped ? `🔔 Ping: ${r.skipped}` : `🔔 Scelta dei ping pubblicata in #${r.channel}${r.created ? ' (canale creato)' : ''}`))
      .catch((err) => console.error('Ping:', err.message));
    await publishCommandsGuide(guild)
      .then((r) => console.log(r.skipped ? `📋 Comandi: ${r.skipped}` : `📋 Guida ai comandi pubblicata in #${r.channel}${r.created ? ' (canale creato)' : ''}`))
      .catch((err) => console.error('Guida comandi:', err.message));
    await publishPerksGuide(guild)
      .then((r) => console.log(r.skipped ? `🧼 Guida perks: ${r.skipped}` : `🧼 Guida perks pubblicata in #${r.channel}${r.removed ? ` (tolti ${r.removed} messaggi di prima)` : ''}`))
      .catch((err) => console.error('Guida perks:', err.message));
    await sweepFreePerks(guild)
      .then((r) => console.log(`💠 Vantaggio gratis: ${r.ready ? `attivo con discord.gg/${r.code}` : !r.hasVanity ? 'in attesa dell\'invito personalizzato (livello 3 di boost)' : 'serve il Presence Intent nel Developer Portal'} · supporter cambiati ${r.supporters}, booster cambiati ${r.boosters}`))
      .catch((err) => console.error('Vantaggio gratis:', err.message));
    await setupCounting(guild)
      .then((r) => console.log(`💯 Counting in #${r.channel}: siamo a ${r.current}${r.created ? ' (canale creato)' : ''}${r.resumed ? ` (ripreso dal vecchio bot a ${r.resumed})` : ''}${r.published ? ' · pannello pubblicato' : ''}${r.oldBot ? ' · ⚠️ il vecchio bot counting è ancora nel server: va tolto' : ''}`))
      .catch((err) => console.error('Counting:', err.message));

    // Annuncio del grande aggiornamento (prima in anteprima nel canale di prova).
    await publishAnnouncement(guild)
      .then((r) => console.log(r.skipped ? `📣 Annuncio: ${r.skipped}` : `📣 Annuncio ${r.edited ? 'aggiornato' : 'mandato'} in #${r.channel}`))
      .catch((err) => console.error('Annuncio:', err.message));

    // Changelog: le novità di questo aggiornamento (solo quelle non ancora pubblicate).
    await fixTruncatedChangelog(guild)
      .then((r) => !r.skipped && console.log(`📝 Changelog: ${r.fixed} novità rifatte con il testo intero`))
      .catch((err) => console.error('Changelog (testo intero):', err.message));
    await publishChangelog(guild)
      .then((r) => console.log(r.skipped ? `📝 Changelog: ${r.skipped}` : `📝 Changelog: ${r.published} novità pubblicate in #${r.channel}`))
      .catch((err) => console.error('Changelog:', err.message));
  },
};
