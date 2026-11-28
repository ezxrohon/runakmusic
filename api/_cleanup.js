// Daily job (Vercel cron, see vercel.json): deletes API keys 30 days after they were revoked.
// Keys revoked before this feature existed get their 30-day timer started on the first run.
// Env: CRON_SECRET (recommended; Vercel then sends it automatically), FIREBASE_SERVICE_ACCOUNT
const db = require('./_db'), DAYS = 30;
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const s = process.env.CRON_SECRET;
  if (!s) return res.status(500).json({ error: 'CRON_SECRET is not set in the environment' });
  const got = Buffer.from(String(req.headers.authorization || '')), want = Buffer.from('Bearer ' + s);
  if (got.length !== want.length || !require('crypto').timingSafeEqual(got, want)) return res.status(401).json({ error: 'Unauthorized' });
  if (!db.on) return res.status(400).json({ error: 'Firestore is not configured (FIREBASE_SERVICE_ACCOUNT)' });
  try {
    const now = Date.now(), keys = (await db.listAll('apikeys')).filter(k => k.revoked === true);
    let deleted = 0, stamped = 0;
    for (const k of keys) {
      if (!k.revokedAt) { await db.update('apikeys/' + k.id, { revokedAt: now }); stamped++; }
      else if (now - k.revokedAt > DAYS * 864e5) { await db.del('apikeys/' + k.id); deleted++; }
    }
    let rooms = 0; try { for (const r of await db.listAll('rooms')) if (now - (r.at || 0) > 2 * 864e5) { await db.del('rooms/' + r.id); rooms++; } } catch (e) { /* rooms are optional */ } // rooms idle for 2 days
    res.json({ ok: true, revokedKeys: keys.length, deleted, timerStarted: stamped, roomsDeleted: rooms });
  } catch (e) { res.status(502).json({ error: 'Cleanup failed' }); }
};
