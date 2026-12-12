import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';

// Database locale (file data/endless.db). Usa SQLite integrato in Node:
// niente librerie native da compilare, funziona ovunque giri Node 22.
mkdirSync('data', { recursive: true });
export const db = new DatabaseSync('data/endless.db');

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  -- Ogni azione di moderazione (manuale o automatica) è un "caso" numerato.
  CREATE TABLE IF NOT EXISTS cases (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    type       TEXT NOT NULL,
    user_id    TEXT NOT NULL,
    mod_id     TEXT NOT NULL,
    reason     TEXT,
    duration   INTEGER,
    active     INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS cases_user ON cases(user_id, type);

  -- Ruoli tolti a chi finisce in quarantena, per poterli restituire.
  CREATE TABLE IF NOT EXISTS quarantine (
    user_id    TEXT PRIMARY KEY,
    roles      TEXT NOT NULL,
    reason     TEXT,
    created_at INTEGER NOT NULL
  );

  -- Chi ha invitato chi (per i log di entrata/uscita e la classifica inviti).
  CREATE TABLE IF NOT EXISTS invites (
    user_id TEXT NOT NULL, inviter_id TEXT, code TEXT,
    joined_at INTEGER NOT NULL, left_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS invites_inviter ON invites(inviter_id);
  CREATE INDEX IF NOT EXISTS invites_user ON invites(user_id);

  -- Accessi alla dashboard (durano 7 giorni).
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
  );

  -- Prigione: chi è "bannato" non viene cacciato, ma isolato in un canale.
  CREATE TABLE IF NOT EXISTS jail (
    user_id        TEXT PRIMARY KEY,
    roles          TEXT NOT NULL,
    reason         TEXT,
    mod_id         TEXT NOT NULL,
    case_id        INTEGER,
    created_at     INTEGER NOT NULL,
    expires_at     INTEGER,           -- NULL = permanente
    appeal_status  TEXT,              -- NULL | pending | rejected
    appeal_at      INTEGER
  );

  -- Stato dei canali prima del lockdown, per ripristinarlo.
  CREATE TABLE IF NOT EXISTS lockdown (
    channel_id TEXT PRIMARY KEY,
    previous   TEXT
  );
`);
