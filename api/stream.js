// Stream gateway: /stream/au:ID, /stream/jm:ID, /stream/deezer/ID  ?key=...  -> redirects to a stream that was just checked to be alive.
// Stability: Audius hosts are health-checked (byte-range probe) with fallback hosts, results are cached briefly, upstream calls have timeouts + retry.
const fetch = require('./_fetch'), { check } = require('./_auth');
const T = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const memo = new Map(), get = k => { const h = memo.get(k); return h && h.e > Date.now() ? h.v : null; };
const put = (k, v, ms) => { if (memo.size > 500) memo.clear(); memo.set(k, { v, e: Date.now() + ms }); return v; };
let hosts = null, hostsAt = 0;
async function audiusHosts() {
  if (hosts && Date.now() - hostsAt < 6e5) return hosts;
  let list = []; try { const j = await T(fetch('https://api.audius.co').then(r => r.json()), 4000); list = (j.data || []).filter(h => /^https:\/\//.test(h)); } catch (e) {}
  hostsAt = Date.now(); return (hosts = ['https://api.audius.co'].concat(list.sort(() => Math.random() - 0.5).slice(0, 3)));
}
async function alive(u) { // does it answer with audio and support byte ranges (needed for resume)?
  try { const r = await T(fetch(u, { headers: { Range: 'bytes=0-1' } }), 4000); try { r.body && r.body.cancel && r.body.cancel(); } catch (e) {} return r.status === 200 || r.status === 206; } catch (e) { return false; }
}
async function audius(id) {
  const k = 'au:' + id, c = get(k); if (c) return c;
  // probe every host at the same time and take the first that answers (was one after another = slow when the first host is down)
  const hs = (await audiusHosts()).map(h => h + '/v1/tracks/' + id + '/stream?app_name=RunakMusic');
  const u = await new Promise(ok => { let n = hs.length; if (!n) return ok(null); hs.forEach(x => alive(x).then(y => y ? ok(x) : --n || ok(null), () => --n || ok(null))); });
  return u ? put(k, u, 6e5) : null;
}
async function viaJson(k, url, pick, ttl, tries) {
  const c = get(k); if (c) return c;
  for (let t = 0; t < tries; t++) { try { const j = await T(fetch(url).then(r => r.json()), 5000), v = pick(j); return v ? put(k, v, ttl) : null; } catch (e) {} }
  throw new Error('upstream');
}
const QF = { std: 'mp31', hd: 'mp32', max: 'flac' }; // Jamendo: 96k mp3 / 192k VBR mp3 / lossless FLAC. Audius already streams its best (up to 320k) copy
async function resolve(id, m, quality) { // shared with /v1/prefetch and /v1/queue
  const qf = QF[quality] || QF.hd; m = m || id.match(/^(au|jm|dz)[:\-]([A-Za-z0-9]+)$/); if (!m) return null;
  if (m[1] === 'au') return audius(m[2]);
  if (m[1] === 'dz') return viaJson(id, 'https://api.deezer.com/track/' + m[2], j => j && j.preview, 6e5, 2); // official 30 s preview
  const cid = process.env.JAMENDO_CLIENT_ID; if (!cid) throw new Error('JAMENDO_CLIENT_ID is not set');
  const u = await viaJson(id + '|' + qf, 'https://api.jamendo.com/v3.0/tracks/?format=json&audioformat=' + qf + '&client_id=' + cid + '&id=' + m[2], j => j.results && j.results[0] && j.results[0].audio, 6e5, 2);
  if (!u && qf !== QF.hd) return resolve(id, m, 'hd'); // lossless not available for this track: fall back to HD mp3
  return u;
}
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Cache-Control', 'no-store');
  const k = await check(req, 'play'); if (!k.ok) return res.status(k.status).json({ ok: false, error: k.error });
  let id = String(req.query.id || ''); if (req.query.src === 'deezer') id = 'dz:' + id;
  const m = id.match(/^(au|jm|dz)[:\-]([A-Za-z0-9]+)$/);
  if (!m) return res.status(400).json({ ok: false, error: 'Use an id from /v1/search (au:ID, jm:ID, dz:ID). YouTube and Spotify audio are not provided by this API.' });
  try {
    const ql = String(req.query.quality || 'hd'), u = await resolve(id, m, ql);
    if (!u) return res.status(404).json({ ok: false, error: 'Track not found or its stream is offline', retryable: false });
    if (req.query.format === 'json') return res.json({ ok: true, id, quality: m[1] === 'jm' ? ql : 'best', url: u }); // ?format=json: get the direct link instead of a redirect
    res.statusCode = 302; res.setHeader('Cache-Control', 'private, max-age=120'); res.setHeader('Location', u); res.end(); // browsers reuse the redirect for 2 min = instant replays
  } catch (e) { res.status(502).json({ ok: false, error: 'Stream source is not answering, try again', retryable: true }); }
};

module.exports.resolve = resolve;
