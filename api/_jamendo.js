const fetch = require('./_fetch');
// Vercel serverless proxy for Jamendo. Client ID comes from env: JAMENDO_CLIENT_ID
const PASS = ['search', 'limit', 'audiodownload_allowed', 'imagesize', 'order', 'tags', 'audioformat'];
module.exports = async (req, res) => {
  try {
    if ((await require('./_off')()).has('jm')) return res.status(403).json({ error: 'Source switched off by the owner', off: true });
    const id = process.env.JAMENDO_CLIENT_ID;
    if (!id) return res.status(500).json({ error: 'JAMENDO_CLIENT_ID is not set in the environment' });
    const q = { client_id: id, format: 'json', audioformat: 'mp32' }; // HD (192k VBR) by default
    for (const k of PASS) if (req.query[k] != null) q[k] = req.query[k];
    const r = await fetch('https://api.jamendo.com/v3.0/tracks/?' + new URLSearchParams(q));
    const data = await r.json();
    if (r.ok) res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(r.ok ? 200 : r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: 'Jamendo request failed' });
  }
};
