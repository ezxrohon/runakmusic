// Owner key admin (needs ADMIN_PASSWORD). POST ?a=check | create | list | revoke | revokeall | code   body: { password, ... }
const crypto = require('crypto'), A = require('./_auth'), db = require('./_db');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!A.admin(req, res)) return;
  const a = req.query.a || 'create', b = req.body || {};
  try {
    if (a === 'check') return res.json({ ok: true });
    if (a === 'code') { // Premium activation code (Rs 129 plan)
      const s = process.env.ACTIVATION_SECRET; if (!s) return res.status(500).json({ error: 'ACTIVATION_SECRET is not set on the server' });
      const id = crypto.randomBytes(3).toString('hex').toUpperCase();
      return res.json({ ok: true, code: 'RM-' + id + '-' + crypto.createHmac('sha256', s).update(id).digest('hex').slice(0, 8).toUpperCase() });
    }
    if (a === 'list' || a === 'revoke' || a === 'revokeall') {
      if (!db.on) return res.status(400).json({ error: 'Firestore is not configured (FIREBASE_SERVICE_ACCOUNT)' });
      if (a === 'list') return res.json({ ok: true, keys: (await db.list('apikeys')).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)) });
      if (a === 'revoke') { if (!/^[0-9a-f]{12}$/.test(String(b.id))) return res.status(400).json({ error: 'Bad key id' }); await db.update('apikeys/' + b.id, { revoked: true, revokedAt: Date.now() }); return res.json({ ok: true }); }
      const live = (await db.list('apikeys')).filter(k => !k.revoked); // revoke ALL keys (takes effect within a minute)
      for (let i = 0; i < live.length; i += 10) await Promise.all(live.slice(i, i + 10).map(k => db.update('apikeys/' + k.id, { revoked: true, revokedAt: Date.now() })));
      return res.json({ ok: true, revoked: live.length });
    }
    const k = A.make(), name = String(b.name || '').slice(0, 40), tier = A.TIERS[b.tier] ? b.tier : 'free';
    const raw = String(b.days === undefined || b.days === null ? '' : b.days).trim(), days = raw === '' ? A.TIERS[tier].days : Math.min(Math.max(parseInt(raw, 10) || 0, 0), 3650);
    if (db.on) await db.set('apikeys/' + k.id, { name, tier, revoked: false, uses: 0, usedToday: 0, day: '', expires: days ? Date.now() + days * 864e5 : 0, createdAt: Date.now() });
    res.json({ ok: true, key: k.key, id: k.id, name, tier });
  } catch (e) { res.status(500).json({ error: e.message && /Firestore|Firebase/.test(e.message) ? e.message : 'API_KEY_SECRET is not set on the server' }); }
};
