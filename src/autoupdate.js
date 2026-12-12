// Avvia il bot e lo tiene aggiornato da solo:
// ogni minuto controlla GitHub, se ci sono novità scarica il codice e riavvia il bot.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK_EVERY = Number(process.env.ENDLESS_UPDATE_SECONDS || 60) * 1000;
const pidFile = path.join(root, 'data', 'bot.pid');

const log = (msg) => console.log(`\x1b[36m[aggiornamento]\x1b[0m ${msg}`);
const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });

// Un solo bot acceso alla volta, altrimenti risponderebbe due volte a tutto.
function alreadyRunning() {
  if (!existsSync(pidFile)) return false;
  const pid = Number(readFileSync(pidFile, 'utf8'));
  if (!pid || pid === process.pid) return false;
  // Dopo un riavvio del Codespace lo stesso numero può appartenere a un altro
  // programma: controlliamo che sia davvero il bot.
  try {
    process.kill(pid, 0);
    return readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('autoupdate.js');
  } catch {
    return false;
  }
}
if (process.env.ENDLESS_SUPERVISOR_CHILD !== '1' && alreadyRunning()) {
  log('Il bot è già acceso in un altro terminale: non serve avviarlo di nuovo.');
  process.exit(0);
}
mkdirSync(path.dirname(pidFile), { recursive: true });
writeFileSync(pidFile, String(process.pid));

let bot = null;
let stopping = false;
let handedOver = false;

function startBot() {
  bot = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/index.js'], { cwd: root, stdio: 'inherit' });
  bot.on('exit', (code, signal) => {
    bot = null;
    if (stopping || handedOver) return;
    log(`Il bot si è fermato (${signal ?? `codice ${code}`}), lo riavvio tra 5 secondi...`);
    setTimeout(() => { if (!bot && !stopping) startBot(); }, 5000);
  });
}

function stopBot() {
  return new Promise((resolve) => {
    if (!bot) return resolve();
    stopping = true;
    bot.once('exit', () => { stopping = false; resolve(); });
    bot.kill('SIGTERM');
    setTimeout(() => bot?.kill('SIGKILL'), 10_000);
  });
}

function branch() {
  return git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim();
}

async function checkForUpdates() {
  const b = branch();
  if (git('fetch', '--quiet', 'origin', b).status !== 0) return; // senza rete: riproviamo dopo
  const behind = Number(git('rev-list', '--count', 'HEAD..FETCH_HEAD').stdout.trim() || 0);
  if (!behind) return;

  const before = git('rev-parse', 'HEAD').stdout.trim();
  const merge = git('merge', '--no-edit', 'FETCH_HEAD');
  if (merge.status !== 0) {
    git('merge', '--abort');
    log('Non riesco ad aggiornare da solo (modifiche locali in conflitto). Il bot resta com\'è.');
    return;
  }
  const changed = git('diff', '--name-only', before, 'HEAD').stdout.split('\n').filter(Boolean);
  const subject = git('log', '-1', '--format=%s').stdout.trim();
  log(`Novità scaricate: "${subject}"`);

  if (changed.some((f) => f.startsWith('package'))) {
    log('Installo le nuove dipendenze...');
    spawnSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
  }

  await stopBot();
  if (changed.includes('src/autoupdate.js')) {
    // È cambiato anche questo file: riparto da capo con la versione nuova.
    log('Riavvio il sistema di aggiornamento...');
    const next = spawn(process.execPath, [fileURLToPath(import.meta.url)], {
      cwd: root, stdio: 'inherit', env: { ...process.env, ENDLESS_SUPERVISOR_CHILD: '1' },
    });
    handedOver = true;
    clearInterval(timer);
    next.on('exit', (code) => process.exit(code ?? 0));
    return;
  }
  log('Riavvio il bot con il codice nuovo...');
  startBot();
}

function shutdown() {
  stopping = true;
  bot?.kill('SIGTERM');
  if (Number(readFileSync(pidFile, 'utf8')) === process.pid) rmSync(pidFile, { force: true });
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

let busy = false;
const timer = setInterval(async () => {
  if (busy) return;
  busy = true;
  try { await checkForUpdates(); } catch (err) { log(`Errore: ${err.message}`); } finally { busy = false; }
}, CHECK_EVERY);

log('Aggiornamento automatico attivo: controllo GitHub ogni minuto.');
await checkForUpdates().catch(() => {});
if (!bot && !handedOver) startBot();
