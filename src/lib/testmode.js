// Modalità test: l'owner del server (e chi aggiunge con /test accesso) può
// provare tutto senza conseguenze: stelle al massimo, salire di livello, e la
// prigione come se fosse bannato (un ban finto, che non toglie nessun ruolo).
import { getSettings } from './settings.js';
import { getJail } from './jail.js';

export const isOwner = (member) => member?.id === member?.guild?.ownerId;
export const isTester = (member) => isOwner(member) || getSettings('test').users.includes(member?.id);

// Ban finto per la prova della prigione: 1 giorno, regola 1.1, iniziato un'ora fa.
const fake = new Map();
export function testJailRow(userId, botId) {
  if (!fake.has(userId)) {
    const now = Date.now();
    fake.set(userId, {
      user_id: userId, roles: '[]', reason: 'Prova della prigione', mod_id: botId, case_id: null, rule: '1.1',
      created_at: now - 3_600_000, expires_at: now + 23 * 3_600_000, appeal_status: null, appeal_at: null, test: true,
    });
  }
  return fake.get(userId);
}
export const isTestJail = (userId) => fake.has(userId);
export const updateTestJail = (userId, patch) => fake.has(userId) && Object.assign(fake.get(userId), patch);
export const clearTestJail = (userId) => fake.delete(userId);

// Il ban vero se c'è; altrimenti, per chi prova, quello finto.
export async function jailRowFor(member) {
  const real = await getJail(member.id);
  if (real) return real;
  return isTester(member) ? testJailRow(member.id, member.client.user.id) : null;
}
