// One API key per account. POST /api/mykey  (header Authorization: Bearer <session token>)  ?a=create makes the key if the account has none.
const { verifyToken } = require('../auth'), db = require('../_db'), { make, keyFor, TIERS, today } = require('../_auth');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!db.on) return res.status(503).json({ error: 'API keys need Firestore on the server' });
  const uid = verifyToken(String(req.headers.authorization || '').replace(/^Bearer /, '')); if (!uid) return res.status(401).json({ error: 'Please sign in again' });
  try {
    const u = await db.get('users/' + uid); if (!u || !u.verified) return res.status(403).json({ error: 'Verify your email first' });
    let o = await db.get('keyowners/' + uid), k = o && await db.get('apikeys/' + o.keyId);
    if (req.query.a === 'create' && !k) { // one key per account (the claim is atomic)
      const n = make();
      try { if (o) await db.set('keyowners/' + uid, { keyId: n.id }); else await db.create('keyowners/' + uid, { keyId: n.id }); }
      catch (e) { if (e.conflict) return res.status(409).json({ error: 'You already have a key. Reload this page.' }); throw e; }
      k = { name: u.name, tier: 'free', revoked: false, uses: 0, usedToday: 0, day: '', plays: 0, searches: 0, owner: uid, expires: Date.now() + TIERS.free.days * 864e5, createdAt: Date.now() };
      await db.set('apikeys/' + n.id, k); o = { keyId: n.id };
    }
    if (!k) return res.json({ ok: true, hasKey: false });
    const tier = TIERS[k.tier] ? k.tier : 'free';
    res.json({ ok: true, hasKey: true, key: keyFor(o.keyId), tier: tier.toUpperCase(), status: k.revoked ? 'revoked' : (k.expires && k.expires < Date.now() ? 'expired' : 'active'), requestsToday: k.day === today() ? (k.usedToday || 0) : 0, dailyLimit: k.dailyLimit || TIERS[tier].day, total: k.uses || 0, plays: k.plays || 0, searches: k.searches || 0, expires: k.expires || 0, lastUsed: k.lastUsed || 0 });
  } catch (e) { res.status(502).json({ error: 'Could not load your key, try again' }); }
};
