// Accounts with email verification. POST /api/auth?a=signup|verify|resend|login|google   (needs Firestore)
// Env: AUTH_SECRET (or API_KEY_SECRET), RESEND_API_KEY + MAIL_FROM (sends the 6-digit code), GOOGLE_CLIENT_ID (optional Google sign-in)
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
const hashPw = (pw, salt) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const samePw = (pw, stored) => { const s = String(stored || '').split(':'); if (s.length !== 2) return false; const a = Buffer.from(hashPw(pw, s[0])), b = Buffer.from(stored); return a.length === b.length && crypto.timingSafeEqual(a, b); };
async function mail(to, code) {
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) { // no domain needed: send through your own Gmail with an App Password
    try {
      await require('./_smtp')({ user: process.env.GMAIL_USER, pass: String(process.env.GMAIL_APP_PASSWORD).replace(/\s+/g, ''), fromName: 'RUNAK MUSIC', to, subject: 'Your RUNAK MUSIC verification code', html: '<div style="font-family:Arial,sans-serif;padding:20px"><h2 style="color:#a020ff">RUNAK MUSIC</h2><p>Your verification code is</p><p style="font-size:32px;letter-spacing:8px;font-weight:bold">' + code + '</p><p style="color:#666">It expires in 15 minutes. If you did not sign up, ignore this email.</p></div>' });
    } catch (e) { throw new Error('Could not send the verification email'); }
    return;
  }
  const k = process.env.RESEND_API_KEY; if (!k) throw new Error('Email sending is not set up yet (RESEND_API_KEY)');
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.MAIL_FROM || 'RUNAK MUSIC <onboarding@resend.dev>', to: [to], subject: 'Your RUNAK MUSIC verification code', html: '<div style="font-family:Arial,sans-serif;padding:20px"><h2 style="color:#a020ff">RUNAK MUSIC</h2><p>Your verification code:</p><p style="font-size:32px;font-weight:bold;letter-spacing:6px">' + code + '</p><p style="color:#777">It expires in 15 minutes. If you did not sign up, ignore this email.</p></div>' }) });
  if (!r.ok) throw new Error('Could not send the verification email');
}
async function sendCode(path, email) {
  const code = String(100000 + crypto.randomBytes(4).readUInt32BE(0) % 900000);
  await db.update(path, { code: hx(code + email, 32), codeExp: Date.now() + 15 * 60000, tries: 0 }); await mail(email, code);
}
const hits = new Map();
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!db.on || !secret()) return res.status(503).json({ error: 'Accounts need Firestore and AUTH_SECRET (or API_KEY_SECRET) on the server' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x', h = hits.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - h.t > 6e5) { h.n = 0; h.t = Date.now(); } h.n++; hits.set(ip, h);
  if (h.n > 30) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  const b = req.body || {}, a = req.query.a, user = (u, uid, sub) => ({ sub: sub || 'email:' + uid, name: u.name, email: u.email, picture: '' });
  try {
    if (a === 'google') {
      const cid = process.env.GOOGLE_CLIENT_ID, r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(String(b.credential || ''))), p = await r.json();
      if (!cid || !r.ok || p.aud !== cid || !(p.email_verified === true || p.email_verified === 'true')) return res.status(401).json({ error: 'Google sign-in could not be verified' });
      const email = String(p.email).toLowerCase(), uid = hx(email), path = 'users/' + uid; let u = await db.get(path);
      if (!u) { u = { email, name: p.name || email, pass: '', verified: true, createdAt: Date.now() }; await db.set(path, u); } else if (!u.verified) await db.update(path, { verified: true });
      return res.json({ ok: true, token: sign(uid), user: Object.assign(user(u, uid, 'google:' + p.sub), { picture: p.picture || '' }) });
    }
    const email = String(b.email || '').trim().toLowerCase();
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address' });
    const uid = hx(email), path = 'users/' + uid, u = await db.get(path);
    if (a === 'signup') {
      const pw = String(b.password || ''); if (pw.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
      if (u && u.verified) return res.status(409).json({ error: 'This email already has an account. Sign in instead.' });
      await db.set(path, { email, name: String(b.name || '').trim().slice(0, 40) || email.split('@')[0], pass: hashPw(pw, crypto.randomBytes(16).toString('hex')), verified: false, code: '', codeExp: 0, tries: 0, createdAt: Date.now() });
      await sendCode(path, email); return res.json({ ok: true, needVerify: true });
    }
    if (a === 'resend') { if (!u || u.verified) return res.status(400).json({ error: 'Nothing to verify for this email' }); await sendCode(path, email); return res.json({ ok: true }); }
    if (a === 'verify') {
      if (!u || u.verified && !u.code) return res.status(400).json({ error: 'Nothing to verify for this email' });
      if (!u.codeExp || Date.now() > u.codeExp || (u.tries || 0) >= 5) return res.status(400).json({ error: 'The code expired. Request a new one.' });
      if (hx(String(b.code || '').trim() + email, 32) !== u.code) { await db.update(path, { tries: (u.tries || 0) + 1 }); return res.status(400).json({ error: 'Wrong code' }); }
      await db.update(path, { verified: true, code: '', codeExp: 0 }); return res.json({ ok: true, token: sign(uid), user: user(u, uid) });
    }
    if (a === 'login') {
      if (!u || !samePw(String(b.password || ''), u.pass)) return res.status(401).json({ error: 'Wrong email or password' });
      if (!u.verified) { await sendCode(path, email); return res.status(403).json({ needVerify: true, error: 'Verify your email first. We sent a new code.' }); }
      return res.json({ ok: true, token: sign(uid), user: user(u, uid) });
    }
    res.status(400).json({ error: 'Bad request' });
  } catch (e) { res.status(502).json({ error: /email|Email/.test(e.message) ? e.message : 'Something went wrong, try again' }); }
};
module.exports.verifyToken = verifyToken; // used by api/mykey.js
