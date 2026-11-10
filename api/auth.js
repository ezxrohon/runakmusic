// Accounts: Continue with Google ONLY. POST /api/auth?a=google  { credential }   (needs Firestore)
// Env: GOOGLE_CLIENT_ID, AUTH_SECRET (or API_KEY_SECRET), FIREBASE_SERVICE_ACCOUNT
const crypto = require('crypto'), db = require('./_db'), fetch = require('./_fetch');
const secret = () => process.env.AUTH_SECRET || process.env.API_KEY_SECRET;
const hx = (s, n) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, n || 24);
const b64 = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const mac = body => crypto.createHmac('sha256', secret()).update(body).digest('hex').slice(0, 32);
const sign = uid => { const body = b64(JSON.stringify({ uid, exp: Date.now() + 30 * 864e5 })); return 'rmt.' + body + '.' + mac(body); };
const verifyToken = tok => { // session token -> account id, or null
  const m = String(tok || '').match(/^rmt\.([\w-]+)\.([0-9a-f]{32})$/); if (!m || !secret() || !crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(mac(m[1])))) return null;
  try { const p = JSON.parse(Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()); return p.exp > Date.now() ? p.uid : null; } catch (e) { return null; }
};
const hits = new Map();
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!db.on || !secret()) return res.status(503).json({ error: 'Accounts need Firestore and AUTH_SECRET (or API_KEY_SECRET) on the server' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x', h = hits.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - h.t > 6e5) { h.n = 0; h.t = Date.now(); } h.n++; hits.set(ip, h);
  if (h.n > 30) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  if (req.query.a !== 'google') return res.status(400).json({ error: 'Only Continue with Google is available' });
  try {
    const b = req.body || {}, cid = process.env.GOOGLE_CLIENT_ID;
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(String(b.credential || ''))), p = await r.json();
    if (!cid || !r.ok || p.aud !== cid || !(p.email_verified === true || p.email_verified === 'true')) return res.status(401).json({ error: 'Google sign-in could not be verified' });
    const email = String(p.email).toLowerCase(), uid = hx(email), path = 'users/' + uid; let u = await db.get(path);
    if (!u) { u = { email, name: p.name || email, pass: '', verified: true, createdAt: Date.now() }; await db.set(path, u); } else if (!u.verified) await db.update(path, { verified: true });
    res.json({ ok: true, token: sign(uid), user: { sub: 'google:' + p.sub, name: u.name, email: u.email, picture: p.picture || '' } });
  } catch (e) { res.status(502).json({ error: 'Something went wrong, try again' }); }
};
module.exports.verifyToken = verifyToken; // used by api/mykey.js
