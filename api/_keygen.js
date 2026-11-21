// Owner key admin (needs ADMIN_PASSWORD). POST ?a=check | create | list | revoke | revokeall | code | update | reveal | announce | announceget | srcget | srcset   body: { password, ... }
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
    if (a === 'srcget') { const d = db.on ? await db.get('settings/sources') : null; return res.json({ ok: true, db: db.on, off: String((d && d.off) || '').split(',').filter(Boolean) }); }
    if (a === 'srcset') { // body: { off: ['sc','ga', ...] }  -> those sources stop working for everyone
      if (!db.on) return res.status(400).json({ error: 'Firestore is not configured (FIREBASE_SERVICE_ACCOUNT)' });
      const off = [...new Set((Array.isArray(b.off) ? b.off : []).map(String).filter(x => /^[a-z]{2,3}$/.test(x)))].slice(0, 200);
      await db.set('settings/sources', { off: off.join(','), at: Date.now() }); return res.json({ ok: true, off });
    }
    if (a === 'announceget') { const d = db.on ? await db.get('settings/announce') : null; return res.json({ ok: true, announce: d }); }
    if (a === 'announce') {
      if (!db.on) return res.status(400).json({ error: 'Firestore is not configured (FIREBASE_SERVICE_ACCOUNT)' });
      const text = String(b.text || '').trim().slice(0, 220), kind = ['info', 'warn', 'ok'].includes(b.kind) ? b.kind : 'info';
      await db.set('settings/announce', { text, kind, on: !!b.on && !!text, at: Date.now() }); return res.json({ ok: true });
    }
    if (a === 'reveal' || a === 'update') {
      if (!/^[0-9a-f]{12}$/.test(String(b.id))) return res.status(400).json({ error: 'Bad key id' });
      if (a === 'reveal') return res.json({ ok: true, key: A.keyFor(b.id) });
      if (!db.on) return res.status(400).json({ error: 'Firestore is not configured (FIREBASE_SERVICE_ACCOUNT)' });
      const cur = await db.get('apikeys/' + b.id); if (!cur) return res.status(404).json({ error: 'Key not found' });
      const f = {};
      if (b.tier !== undefined) { if (!A.TIERS[b.tier]) return res.status(400).json({ error: 'Plan must be free, pro or ultra' }); f.tier = b.tier; }
      if (b.name !== undefined) f.name = String(b.name).slice(0, 40);
      if (b.addDays !== undefined) { const d = Math.max(-3650, Math.min(3650, parseInt(b.addDays, 10) || 0)); if (cur.expires) f.expires = Math.max(cur.expires, Date.now()) + d * 864e5; }
      if (b.revoked === false) { f.revoked = false; f.revokedAt = 0; }
      if (!Object.keys(f).length) return res.json({ ok: true });
      await db.update('apikeys/' + b.id, f); return res.json({ ok: true });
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
