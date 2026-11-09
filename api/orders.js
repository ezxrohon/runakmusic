// Paid plans: PRO / ULTRA keys exist only after the owner approves a payment. FREE keys are self-service (1 per network per 30 days).
// Public: ?a=create | status | free      Owner (password): ?a=list | approve | reject
const crypto = require('crypto'), A = require('../_auth'), db = require('../_db');
const hits = new Map();
const limited = (ip, max) => { const n = Date.now(), h = hits.get(ip) || { n: 0, t: n }; if (n - h.t > 36e5) { h.n = 0; h.t = n; } h.n++; hits.set(ip, h); return h.n > max; };
const newKey = (tier, name) => { const k = A.make(), d = A.TIERS[tier].days; return db.set('apikeys/' + k.id, { name, tier, revoked: false, uses: 0, usedToday: 0, day: '', expires: d ? Date.now() + d * 864e5 : 0, createdAt: Date.now() }).then(() => k); };
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!db.on) return res.status(400).json({ error: 'Orders need Firestore (FIREBASE_SERVICE_ACCOUNT)' });
  const a = req.query.a, b = req.body || {}, ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  try {
    if (a === 'create') {
      const plan = String(b.plan), contact = String(b.contact || '').trim().slice(0, 40), utr = String(b.utr || '').trim().toUpperCase();
      if (plan !== 'pro' && plan !== 'ultra') return res.status(400).json({ error: 'Choose PRO or ULTRA' });
      if (contact.length < 3) return res.status(400).json({ error: 'Enter your Telegram username so the owner can contact you' });
      if (!/^[A-Z0-9]{8,30}$/.test(utr)) return res.status(400).json({ error: 'Enter the UPI transaction/UTR number from your payment (letters and digits only)' });
      if (limited('o' + ip, 5)) return res.status(429).json({ error: 'Too many requests, try again in an hour' });
      try { await db.create('utr/' + utr, { at: Date.now() }); } catch (e) { if (e.conflict) return res.status(400).json({ error: 'This payment reference was already submitted' }); throw e; }
      const id = crypto.randomBytes(6).toString('hex');
      await db.set('orders/' + id, { plan, price: A.TIERS[plan].price, contact, utr, status: 'pending', createdAt: Date.now(), key: '' });
      return res.json({ ok: true, id });
    }
    if (a === 'status') {
      if (!/^[0-9a-f]{12}$/.test(String(b.id))) return res.status(400).json({ error: 'Order id looks wrong' });
      const o = await db.get('orders/' + b.id); if (!o) return res.status(404).json({ error: 'Order not found' });
      return res.json({ ok: true, status: o.status, plan: o.plan, key: o.status === 'approved' ? o.key : undefined });
    }
    if (a === 'free') {
      if (limited('f' + ip, 3)) return res.status(429).json({ error: 'Too many requests, try again in an hour' });
      const hid = 'n' + crypto.createHash('sha256').update(ip).digest('hex').slice(0, 24), old = await db.get('freeip/' + hid);
      if (old && old.until > Date.now()) return res.status(400).json({ error: 'A free key was already issued to this network. It is valid until ' + new Date(old.until).toLocaleDateString('en-IN') });
      const k = await newKey('free', 'free-' + hid.slice(1, 7));
      await db.set('freeip/' + hid, { until: Date.now() + A.TIERS.free.days * 864e5 });
      return res.json({ ok: true, key: k.key, days: A.TIERS.free.days });
    }
    if (!A.admin(req, res)) return; // owner only from here
    if (a === 'list') return res.json({ ok: true, orders: (await db.list('orders')).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)) });
    if (a === 'approve' || a === 'reject') {
      if (!/^[0-9a-f]{12}$/.test(String(b.id))) return res.status(400).json({ error: 'Bad order id' });
      const o = await db.get('orders/' + b.id); if (!o) return res.status(404).json({ error: 'Order not found' });
      if (o.status !== 'pending') return res.status(400).json({ error: 'Order is already ' + o.status });
      if (a === 'reject') { await db.update('orders/' + b.id, { status: 'rejected' }); return res.json({ ok: true }); }
      const k = await newKey(o.plan, o.contact); await db.update('orders/' + b.id, { status: 'approved', key: k.key });
      return res.json({ ok: true, key: k.key, contact: o.contact, plan: o.plan });
    }
    res.status(400).json({ error: 'Bad request' });
  } catch (e) { res.status(502).json({ error: 'Database error, try again' }); }
};
