// Premium activation (Rs 129 / 30 days, paid via FamPay/UPI). Env: ACTIVATION_SECRET. With Firestore on, each code works once (bound to the buyer's device id).
const crypto = require('crypto'), db = require('./_db');
const sig = (s, id) => crypto.createHmac('sha256', s).update(id).digest('hex').slice(0, 8).toUpperCase();
const hits = new Map(); // per-IP attempt limiter (best effort, per instance)
const limited = ip => { const n = Date.now(), a = (hits.get(ip) || []).filter(t => n - t < 6e4); a.push(n); hits.set(ip, a); if (hits.size > 5000) hits.clear(); return a.length > 15; };
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const sec = process.env.ACTIVATION_SECRET;
  if (!sec) return res.status(500).json({ error: 'ACTIVATION_SECRET is not set in the environment' });
  if (req.method !== 'POST' || req.query.a !== 'redeem') return res.status(400).json({ error: 'Bad request' });
  if (limited(String((req.headers['x-forwarded-for'] || '').split(',')[0] || (req.socket && req.socket.remoteAddress) || 'x')))
    return res.status(429).json({ ok: false, error: 'Too many attempts, wait a minute' });
  const b = req.body || {}, m = String(b.code || '').trim().toUpperCase().match(/^RM-([0-9A-F]{6})-([0-9A-F]{8})$/);
  if (!m || !same(m[2], sig(sec, m[1]))) return res.status(400).json({ ok: false, error: 'Invalid activation code' });
  if (!db.on) return res.json({ ok: true });
  const uid = String(b.uid || '').slice(0, 60); if (!uid) return res.status(400).json({ ok: false, error: 'Missing device id' });
  const path = 'codes/' + m[1], until = Date.now() + 30 * 864e5;
  try { await db.create(path, { uid, usedAt: Date.now(), until }); return res.json({ ok: true, until }); }
  catch (e) {
    if (!e.conflict) return res.status(502).json({ ok: false, error: 'Database error, try again' });
    try { const d = await db.get(path); if (d && d.uid === uid && d.until > Date.now()) return res.json({ ok: true, until: d.until }); } catch (e2) {}
    return res.status(400).json({ ok: false, error: 'This code was already used' });
  }
};
