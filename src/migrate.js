// Copia i dati dal file locale (data/endless.db) al database online (DATABASE_URL).
// Uso, una volta sola, nel Codespace:  DATABASE_URL="..." npm run migra
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';

if (!process.env.DATABASE_URL) {
  console.error('❌ Manca DATABASE_URL: scrivi DATABASE_URL="postgresql://..." npm run migra');
  process.exit(1);
}
if (!existsSync('data/endless.db')) {
  console.error('❌ Non trovo data/endless.db: non c\'è niente da copiare.');
  process.exit(1);
}

const local = new DatabaseSync('data/endless.db', { readOnly: true });
const { run, get } = await import('./lib/db.js'); // con DATABASE_URL = database online

const TABLES = {
  settings: ['key', 'value'],
  cases: ['id', 'type', 'user_id', 'mod_id', 'reason', 'duration', 'active', 'created_at'],
  quarantine: ['user_id', 'roles', 'reason', 'created_at'],
  invites: ['user_id', 'inviter_id', 'code', 'joined_at', 'left_at'],
  jail: ['user_id', 'roles', 'reason', 'mod_id', 'case_id', 'created_at', 'expires_at', 'appeal_status', 'appeal_at'],
  lockdown: ['channel_id', 'previous'],
  files: ['name', 'data', 'created_at'],
};
const KEYS = { settings: 'key', cases: 'id', quarantine: 'user_id', jail: 'user_id', lockdown: 'channel_id', files: 'name' };

for (const [table, cols] of Object.entries(TABLES)) {
  let rows;
  try {
    rows = local.prepare(`SELECT ${cols.join(', ')} FROM ${table}`).all();
  } catch {
    continue; // tabella non presente nel vecchio file
  }
  const conflict = KEYS[table] ? ` ON CONFLICT (${KEYS[table]}) DO NOTHING` : '';
  for (const row of rows) {
    const values = cols.map((c) => {
      const v = row[c];
      if (v instanceof Uint8Array) return Buffer.from(v);
      return typeof v === 'number' && !Number.isInteger(v) ? Math.round(v) : v;
    });
    await run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})${conflict}`, ...values);
  }
  console.log(`✅ ${table}: ${rows.length} righe copiate`);
}

// I casi copiati mantengono il loro numero: il prossimo continua da lì.
const max = await get('SELECT MAX(id) AS n FROM cases');
if (max?.n) await run(`SELECT setval(pg_get_serial_sequence('cases', 'id'), ${Number(max.n)})`);
console.log('🎉 Fatto! Ora il bot online ha tutti i dati.');
process.exit(0);
