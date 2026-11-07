// API key admin. POST { password, name } creates a key; ?a=list lists keys; ?a=revoke { id } revokes one (list/revoke need Firestore).
const crypto = require('crypto'), { make, TIERS } = require('./_auth'), db = require('./_db');
const h = s => crypto.createHash('sha256').update(String(s || '')).digest();
const fails = new Map();
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return res.status(500).json({ error: 'ADMIN_PASSWORD is not set on the server' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x', f = fails.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - f.t > 6e5) { f.n = 0; f.t = Date.now(); }
  if (f.n >= 5) return res.status(429).json({ error: 'Too many wrong attempts. Try again in 10 minutes.' });
  const b = req.body || {};
  if (!crypto.timingSafeEqual(h(b.password), h(pw))) { f.n++; fails.set(ip, f); return res.status(401).json({ error: 'Wrong password' }); }
  fails.delete(ip);
  try {
    if (req.query.a === 'list' || req.query.a === 'revoke') {
      if (!db.on) return res.status(400).json({ error: 'Firestore is not configured (FIREBASE_SERVICE_ACCOUNT)' });
      if (req.query.a === 'list') return res.json({ ok: true, keys: (await db.list('apikeys')).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)) });
      if (!/^[0-9a-f]{12}$/.test(String(b.id))) return res.status(400).json({ error: 'Bad key id' });
      await db.update('apikeys/' + b.id, { revoked: true }); return res.json({ ok: true });
    }
    const k = make(), name = String(b.name || '').slice(0, 40), tier = TIERS[b.tier] ? b.tier : 'free', raw = String(b.days === undefined || b.days === null ? '' : b.days).trim(), days = raw === '' ? TIERS[tier].days : Math.min(Math.max(parseInt(raw, 10) || 0, 0), 3650); // empty = the plan's own validity; 0 = lifetime
    if (db.on) await db.set('apikeys/' + k.id, { name, tier, revoked: false, uses: 0, usedToday: 0, day: '', expires: days ? Date.now() + days * 864e5 : 0, createdAt: Date.now() });
    res.json({ ok: true, key: k.key, id: k.id, name, tier });
  } catch (e) { res.status(500).json({ error: e.message && /Firestore|Firebase/.test(e.message) ? e.message : 'API_KEY_SECRET is not set on the server' }); }
};
