// API keys: <prefix>_<12 hex id>_<16 hex signature>. With Firestore on, each key also has tier, daily limit, expiry and usage counters in "apikeys".
const crypto = require('crypto'), db = require('./_db');
const secret = () => process.env.API_KEY_SECRET || process.env.ACTIVATION_SECRET;
const sig = id => crypto.createHmac('sha256', secret()).update('api:' + id).digest('hex').slice(0, 16);
// Key prefix (cosmetic). Env KEY_PREFIX, 2-12 letters/digits, default "rk". Never the admin password: if it matches, "rk" is used.
const prefix = () => { const p = String(process.env.KEY_PREFIX || '').toLowerCase(); return /^[a-z0-9]{2,12}$/.test(p) && p !== String(process.env.ADMIN_PASSWORD || '').toLowerCase() ? p : 'rk'; };
// day = requests per day, min = requests per minute, days = validity (0 = lifetime), price in rupees
const TIERS = { free: { day: 900, min: 60, days: 30, price: 0 }, pro: { day: 6000, min: 300, days: 90, price: 90 }, ultra: { day: 200000, min: 1000, days: 0, price: 160 } };
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10); // day changes at midnight IST
const hits = new Map(), cache = new Map();
exports.TIERS = TIERS; exports.today = today;
exports.keyFor = id => prefix() + '_' + id + '_' + sig(id);
// Owner password check (env ADMIN_PASSWORD). Sends the error response itself and returns false when not allowed. 5 wrong tries = 10 minute lock per IP.
const fails = new Map(), hs = s => crypto.createHash('sha256').update(String(s || '')).digest();
exports.admin = (req, res) => {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) { res.status(500).json({ error: 'ADMIN_PASSWORD is not set on the server' }); return false; }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x', f = fails.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - f.t > 6e5) { f.n = 0; f.t = Date.now(); }
  if (f.n >= 5) { res.status(429).json({ error: 'Too many wrong attempts. Try again in 10 minutes.' }); return false; }
  if (!crypto.timingSafeEqual(hs((req.body || {}).password), hs(pw))) { f.n++; fails.set(ip, f); res.status(401).json({ error: 'Wrong password' }); return false; }
  fails.delete(ip); return true;
};
exports.make = () => { const id = crypto.randomBytes(6).toString('hex'); return { id, key: prefix() + '_' + id + '_' + sig(id) }; };
function flush(id, c) { // write the pending usage to Firestore; local state is updated first
  const n = c.n, d = c.doc || {}, t = today(), nd = { uses: (d.uses || 0) + n, usedToday: (d.day === t ? (d.usedToday || 0) : 0) + n, day: t, lastUsed: Date.now(), plays: (d.plays || 0) + (c.pl || 0), searches: (d.searches || 0) + (c.se || 0) };
  c.doc = Object.assign({}, d, nd); c.n = 0; c.pl = 0; c.se = 0;
  db.bump('stats/' + t, { apiReq: n }).catch(() => {}); // site analytics: API requests per day
  return db.update('apikeys/' + id, nd).catch(() => {});
}
exports.check = async (req, kind) => {
  if (!secret()) return { ok: false, status: 500, error: 'API_KEY_SECRET is not set on the server' };
  let m = String(req.headers['x-api-key'] || (req.query && req.query.key) || '').trim().match(/^([a-z0-9]{2,12})_([0-9a-f]{12})_([0-9a-f]{16})$/);
  if (m && m[1] !== prefix() && m[1] !== 'rk') m = null;
  if (!m || !crypto.timingSafeEqual(Buffer.from(m[3]), Buffer.from(sig(m[2])))) return { ok: false, status: 401, error: 'Invalid or missing API key' };
  const id = m[2], now = Date.now();
  if ((process.env.REVOKED_KEYS || '').split(',').map(s => s.trim()).indexOf(id) > -1) return { ok: false, status: 403, error: 'This API key was revoked' };
  let tier = 'free', info;
  if (db.on) {
    let c = cache.get(id);
    if (!c || now > c.exp) { // refresh from Firestore once a minute per key
      if (c && c.n) await flush(id, c);
      let doc; try { doc = await db.get('apikeys/' + id); } catch (e) { doc = undefined; }
      c = { exp: now + 60000, n: 0, doc: doc || (c && c.doc), bad: doc === undefined ? !!(c && c.bad) : (!doc || doc.revoked === true) };
      cache.set(id, c);
    }
    if (c.bad) return { ok: false, status: 403, error: 'This API key is revoked or unknown' };
    const d = c.doc || {}, t = today(); tier = TIERS[d.tier] ? d.tier : 'free';
    const lim = d.dailyLimit || TIERS[tier].day, used = (d.day === t ? (d.usedToday || 0) : 0) + c.n;
    if (d.expires && now > d.expires) return { ok: false, status: 403, error: 'This API key has expired' };
    if (used >= lim) return { ok: false, status: 429, error: 'Daily limit reached (' + lim + ' requests per day)' };
    c.n++; if (kind === 'play') c.pl = (c.pl || 0) + 1; else if (kind === 'search') c.se = (c.se || 0) + 1; info = { tier: tier.toUpperCase(), name: d.name || '', dailyLimit: lim, usedToday: used + 1, total: (d.uses || 0) + c.n, plays: (d.plays || 0) + (c.pl || 0), searches: (d.searches || 0) + (c.se || 0), expires: d.expires || 0 };
    if (c.n >= 20) flush(id, c);
  }
  const h = hits.get(id) || { n: 0, t: now }, per = TIERS[tier].min;
  if (now - h.t > 60000) { h.n = 0; h.t = now; }
  h.n++; hits.set(id, h);
  if (h.n > per) return { ok: false, status: 429, error: 'Rate limit: ' + per + ' requests per minute' };
  return { ok: true, id, info };
};
