// Lucchetti in memoria, per le cose che non devono succedere due volte insieme.

// Uno alla volta: se è già in corso torna subito quello che dice `busy` (niente fila).
const running = new Set();
export async function oneAtATime(key, fn, busy = () => null) {
  if (running.has(key)) return busy();
  running.add(key);
  try { return await fn(); } finally { running.delete(key); }
}

// In fila: chi arriva dopo aspetta il suo turno (es. i ruoli di chi è appena entrato).
const lines = new Map();
export function inLine(key, fn) {
  const turn = (lines.get(key) ?? Promise.resolve()).then(fn);
  const quiet = turn.then(() => {}, () => {}).finally(() => { if (lines.get(key) === quiet) lines.delete(key); });
  lines.set(key, quiet);
  return turn;
}
