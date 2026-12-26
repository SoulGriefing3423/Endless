// Pagamento dei gradi con PayPal (una volta sola, niente abbonamenti).
// Si comprano solo i gradi: le stelle non si vendono mai per soldi veri.
//
// Come funziona:
// 1. "Paga con PayPal" crea un ordine con il prezzo del grado (o la differenza)
//    e ti dà il link di PayPal.
// 2. Paghi su PayPal, che ti rimanda a <sito del bot>/paypal/ok.
// 3. Il bot incassa l'ordine, controlla importo e valuta e solo allora ti dà il grado.
// Le chiavi stanno su Render (PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET e
// PAYPAL_MODE = live oppure sandbox per le prove): non vanno mai mandate a nessuno.
import { randomBytes } from 'node:crypto';
import { all, get, run } from './db.js';
import { announceGift, grantTier, itemOf, payOn, priceFor, tierRolesUpTo } from './shop.js';

export const paypalReady = payOn;
const live = () => String(process.env.PAYPAL_MODE ?? '').toLowerCase() === 'live';
const API = () => (live() ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');

let token = null; // { value, expires }
async function accessToken() {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const basic = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const res = await fetch(`${API()}/v1/oauth2/token`, {
    method: 'POST', headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials', signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`PayPal: accesso rifiutato (${res.status}), controlla le chiavi su Render`);
  const j = await res.json();
  token = { value: j.access_token, expires: Date.now() + Number(j.expires_in ?? 300) * 1000 };
  return token.value;
}
async function call(path, { method = 'GET', body, requestId } = {}) {
  const res = await fetch(`${API()}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json', ...(requestId ? { 'PayPal-Request-Id': requestId } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  const j = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body: j, issue: j?.details?.[0]?.issue ?? j?.name ?? null };
}

// 1. L'ordine: ritorna il link di PayPal. Con `to` è un regalo: paga `member`, il grado va a `to`.
export async function createOrder(member, key, { to = null } = {}) {
  if (!paypalReady()) return { error: 'Il pagamento con PayPal non è ancora attivo.' };
  const p = priceFor(to ?? member, key, 'eur', Boolean(to));
  if (p.error) return p;
  const check = tierRolesUpTo(member.guild, key);
  if (check.error) return check;
  const { dashboardUrl } = await import('../dashboard/server.js');
  const base = dashboardUrl();
  const r = await call('/v2/checkout/orders', {
    method: 'POST', requestId: `endless-${randomBytes(12).toString('hex')}`,
    body: {
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: key, custom_id: `${member.id}:${key}`,
        description: `${p.item.name}${to ? ' (regalo)' : ''} · server Discord Endless${p.from ? ` (da ${p.from.name})` : ''}`.slice(0, 127),
        amount: { currency_code: 'EUR', value: p.eur },
      }],
      payment_source: { paypal: { experience_context: {
        brand_name: 'Endless', locale: 'it-IT', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW',
        return_url: `${base}/paypal/ok`, cancel_url: `${base}/paypal/annullato`,
      } } },
    },
  });
  if (!r.ok || !r.body?.id) return { error: `PayPal non ha creato il pagamento (${r.issue ?? r.status}). Riprova tra poco.` };
  const url = r.body.links?.find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
  if (!url) return { error: 'PayPal non ha dato il link per pagare. Riprova tra poco.' };
  await run('INSERT INTO paypal_orders (id, user_id, item, amount, currency, created_at, gift_to) VALUES (?, ?, ?, ?, ?, ?, ?)', r.body.id, member.id, key, p.eur, 'EUR', Date.now(), to?.id ?? null);
  return { id: r.body.id, url, eur: p.eur, item: p.item, from: p.from };
}

// Controlla che quello che PayPal ha incassato sia esattamente l'ordine nostro.
function verify(order, row) {
  const unit = order?.purchase_units?.[0];
  const cap = unit?.payments?.captures?.[0];
  if (!cap) return { error: 'nessun incasso nell\'ordine' };
  if (unit.custom_id && unit.custom_id !== `${row.user_id}:${row.item}`) return { error: 'ordine di un\'altra persona' };
  if (cap.amount?.currency_code !== row.currency || cap.amount?.value !== row.amount) return { error: `importo diverso (${cap.amount?.value} ${cap.amount?.currency_code})` };
  if (cap.status === 'PENDING') return { pending: true, capture: cap.id };
  if (cap.status !== 'COMPLETED') return { error: `incasso ${cap.status}` };
  return { capture: cap.id };
}

// 2-3. Il ritorno da PayPal: incassa e dà il grado (una volta sola).
export async function captureOrder(client, guildId, orderId) {
  const row = orderId ? await get('SELECT * FROM paypal_orders WHERE id = ?', orderId) : null;
  if (!row) return { state: 'unknown' };
  const t = itemOf(row.item);
  if (row.status === 'done') return { state: 'done', item: t };
  // chi arriva per primo lo prende: niente doppi incassi aprendo la pagina due volte
  const claimed = await run("UPDATE paypal_orders SET status = 'capturing' WHERE id = ? AND status = 'created' RETURNING id", orderId);
  if (!claimed) return { state: row.status === 'capturing' ? 'working' : row.status, item: t };
  let r;
  try {
    r = await call(`/v2/checkout/orders/${orderId}/capture`, { method: 'POST', requestId: `capture-${orderId}`, body: {} });
    if (!r.ok && r.issue === 'ORDER_ALREADY_CAPTURED') r = await call(`/v2/checkout/orders/${orderId}`);
  } catch (err) {
    // PayPal non ha risposto: l'ordine si riapre e ricaricando la pagina si riprova.
    // Non si paga due volte: la richiesta ha sempre lo stesso numero (capture-…).
    await run("UPDATE paypal_orders SET status = 'created', error = ? WHERE id = ?", err.message, orderId);
    console.error(`PayPal ${orderId}: ${err.message}`);
    return { state: 'working', item: t };
  }
  if (!r.ok) {
    // non approvato o carta rifiutata: si può riprovare con lo stesso link
    await run("UPDATE paypal_orders SET status = 'created', error = ? WHERE id = ?", String(r.issue ?? r.status), orderId);
    return { state: 'not_paid', issue: r.issue, item: t };
  }
  const v = verify(r.body, row);
  if (v.error) {
    await run("UPDATE paypal_orders SET status = 'check', error = ? WHERE id = ?", v.error, orderId);
    console.error(`PayPal ${orderId}: ${v.error}`);
    return { state: 'check', item: t };
  }
  if (v.pending) {
    await run("UPDATE paypal_orders SET status = 'pending', capture_id = ? WHERE id = ?", v.capture, orderId);
    return { state: 'pending', item: t };
  }
  // pagato: ora il grado
  const guild = client.guilds.cache.get(guildId);
  const owner = row.gift_to ?? row.user_id; // se è un regalo il grado va all'altra persona
  const member = guild ? await guild.members.fetch(owner).catch(() => null) : null;
  let g = member ? await grantTier(member, row.item, `Shop: ${t?.name} ${row.gift_to ? 'regalato' : 'pagato'} con PayPal (${row.amount} €)`).catch((err) => ({ error: err.message })) : { error: 'non è nel server' };
  if (g.error) {
    await run("UPDATE paypal_orders SET status = 'paid', capture_id = ?, error = ?, done_at = ? WHERE id = ?", v.capture, g.error, Date.now(), orderId);
    console.error(`PayPal ${orderId}: pagato ma grado non dato (${g.error})`);
    return { state: 'paid', item: t };
  }
  await run("UPDATE paypal_orders SET status = 'done', capture_id = ?, error = NULL, done_at = ? WHERE id = ?", v.capture, Date.now(), orderId);
  await run('INSERT INTO shop_purchases (user_id, item, price, created_at, gift_from) VALUES (?, ?, ?, ?, ?)', owner, row.item, 0, Date.now(), row.gift_to ? row.user_id : null);
  if (row.gift_to) {
    const giver = await guild.members.fetch(row.user_id).catch(() => null);
    await giver?.send(`✅ Pagamento ricevuto: hai regalato **${t?.name}** a **${member.displayName}** su Endless. Grazie!`).catch(() => {});
    if (giver) await announceGift(guild, giver, member, t).catch((err) => console.error('Regalo (annuncio):', err.message));
  } else await member.send(`✅ Pagamento ricevuto: ora sei **${t?.name}** su Endless. Grazie!`).catch(() => {});
  return { state: 'done', item: t, gift: g.gift };
}

// All'avvio: pagamenti rimasti a metà perché il bot si è riavviato proprio in quel
// momento. Si aspetta un minuto (la copia di prima potrebbe finirli) e si completano.
export function resumeOrders(client, guildId) {
  if (!paypalReady()) return;
  setTimeout(async () => {
    for (const o of await all("SELECT id FROM paypal_orders WHERE status = 'capturing'")) {
      await run("UPDATE paypal_orders SET status = 'created' WHERE id = ? AND status = 'capturing'", o.id);
      const r = await captureOrder(client, guildId, o.id);
      console.log(`PayPal ${o.id}: ripreso dopo il riavvio (${r.state})`);
    }
  }, 60_000).unref?.();
}

export async function cancelOrder(orderId) {
  if (orderId) await run("UPDATE paypal_orders SET status = 'cancelled' WHERE id = ? AND status = 'created'", orderId);
}

// Pagati ma non ancora dati (per /shop acquisti e per riprovare a mano).
export const paypalOrders = (limit = 20) => all("SELECT * FROM paypal_orders WHERE status NOT IN ('created', 'cancelled') ORDER BY created_at DESC LIMIT ?", limit);
