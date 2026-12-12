// Il piano mostrato nell'anteprima, in attesa di conferma (vale 15 minuti):
// così si applica esattamente quello che si è visto.
const pending = new Map();
export const savePending = (userId, plan, parts) => pending.set(userId, { plan, parts, at: Date.now() });
export function takePending(userId) {
  const p = pending.get(userId);
  pending.delete(userId);
  return p && Date.now() - p.at < 15 * 60_000 ? p : null;
}
