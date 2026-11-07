// Premium activation (Rs 129 / 30 days, paid via FamPay/UPI). Env: ACTIVATION_SECRET
// Owner creates a code with `node make-code.js` after seeing the payment; the buyer enters it in the app.
const crypto = require('crypto');
const sig = (s, id) => crypto.createHmac('sha256', s).update(id).digest('hex').slice(0, 8).toUpperCase();
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const sec = process.env.ACTIVATION_SECRET;
  if (!sec) return res.status(500).json({ error: 'ACTIVATION_SECRET is not set in the environment' });
  if (req.method !== 'POST' || req.query.a !== 'redeem') return res.status(400).json({ error: 'Bad request' });
  const m = String((req.body && req.body.code) || '').trim().toUpperCase().match(/^RM-([0-9A-F]{6})-([0-9A-F]{8})$/);
  const ok = !!m && m[2] === sig(sec, m[1]);
  res.status(ok ? 200 : 400).json(ok ? { ok: true } : { ok: false, error: 'Invalid activation code' });
};
