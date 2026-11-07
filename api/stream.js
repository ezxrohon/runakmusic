// Stream gateway: /stream/au:TRACK_ID?key=...  or  /stream/jm:TRACK_ID?key=...  -> redirects to the licensed audio stream (Audius / Jamendo).
const fetch = require('./_fetch'), { check } = require('./_auth');
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Cache-Control', 'no-store');
  const k = await check(req); if (!k.ok) return res.status(k.status).json({ ok: false, error: k.error });
  let id = String(req.query.id || ''); if (req.query.src === 'deezer') id = 'dz:' + id;
  const m = id.match(/^(au|jm|dz)[:\-]([A-Za-z0-9]+)$/);
  if (!m) return res.status(400).json({ ok: false, error: 'Use an id from /v1/search (au:ID, jm:ID, dz:ID). YouTube and Spotify audio are not provided by this API.' });
  const go = u => { res.statusCode = 302; res.setHeader('Location', u); res.end(); };
  if (m[1] === 'au') return go('https://api.audius.co/v1/tracks/' + m[2] + '/stream?app_name=RunakMusic');
  if (m[1] === 'dz') { // Deezer gives an official 30-second preview only
    try { const t = await (await fetch('https://api.deezer.com/track/' + m[2])).json(); return t && t.preview ? go(t.preview) : res.status(404).json({ ok: false, error: 'Track not found' }); }
    catch (e) { return res.status(502).json({ ok: false, error: 'Upstream error' }); }
  }
  try {
    const cid = process.env.JAMENDO_CLIENT_ID; if (!cid) return res.status(500).json({ ok: false, error: 'JAMENDO_CLIENT_ID is not set' });
    const r = await fetch('https://api.jamendo.com/v3.0/tracks/?format=json&client_id=' + cid + '&id=' + m[2]), j = await r.json(), t = j.results && j.results[0];
    return t && t.audio ? go(t.audio) : res.status(404).json({ ok: false, error: 'Track not found' });
  } catch (e) { res.status(502).json({ ok: false, error: 'Upstream error' }); }
};
