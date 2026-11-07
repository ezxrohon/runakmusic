// API-key helpers. Keys are signed: rk_<12 hex id>_<16 hex signature>. With Firestore on, each key must also exist in "apikeys" and not be revoked.
const crypto = require('crypto'), db = require('./_db');
const secret = () => process.env.API_KEY_SECRET || process.env.ACTIVATION_SECRET;
const sig = id => crypto.createHmac('sha256', secret()).update('api:' + id).digest('hex').slice(0, 16);
// Key prefix (cosmetic). Env KEY_PREFIX, 2-12 letters/digits, default "rk". Never the admin password: if it matches, "rk" is used.
const prefix = () => { const p = String(process.env.KEY_PREFIX || '').toLowerCase(); return /^[a-z0-9]{2,12}$/.test(p) && p !== String(process.env.ADMIN_PASSWORD || '').toLowerCase() ? p : 'rk'; };
const hits = new Map(), cache = new Map(), LIMIT = 60; // 60 requests/minute per key (per server instance)
exports.make = () => { const id = crypto.randomBytes(6).toString('hex'); return { id, key: prefix() + '_' + id + '_' + sig(id) }; };
exports.check = async req => {
  if (!secret()) return { ok: false, status: 500, error: 'API_KEY_SECRET is not set on the server' };
  let m = String(req.headers['x-api-key'] || (req.query && req.query.key) || '').trim().match(/^([a-z0-9]{2,12})_([0-9a-f]{12})_([0-9a-f]{16})$/);
  if (m && m[1] !== prefix() && m[1] !== 'rk') m = null;
  if (!m || !crypto.timingSafeEqual(Buffer.from(m[3]), Buffer.from(sig(m[2])))) return { ok: false, status: 401, error: 'Invalid or missing API key' };
  const id = m[2], now = Date.now();
  if ((process.env.REVOKED_KEYS || '').split(',').map(s => s.trim()).indexOf(id) > -1) return { ok: false, status: 403, error: 'This API key was revoked' };
  if (db.on) {
    let c = cache.get(id);
    if (!c || now > c.exp) { // refresh from Firestore at most once a minute per key, and flush the usage counter
      let doc; try { doc = await db.get('apikeys/' + id); } catch (e) { doc = undefined; }
      if (c && c.n) db.incr('apikeys/' + id, c.n).catch(() => {});
      c = { exp: now + 60000, n: 0, bad: doc === undefined ? !!(c && c.bad) : (!doc || doc.revoked === true) };
      cache.set(id, c);
    }
    if (c.bad) return { ok: false, status: 403, error: 'This API key is revoked or unknown' };
    c.n++;
  }
  const h = hits.get(id) || { n: 0, t: now };
  if (now - h.t > 60000) { h.n = 0; h.t = now; }
  h.n++; hits.set(id, h);
  if (h.n > LIMIT) return { ok: false, status: 429, error: 'Rate limit: ' + LIMIT + ' requests per minute' };
  return { ok: true, id };
};
