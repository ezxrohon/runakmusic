// Anonymous site analytics. POST ?a=hit (public, from the site) | ?a=stats (owner password)
const crypto = require('crypto'), A = require('./_auth'), db = require('./_db');
const ist = () => new Date(Date.now() + 19800000), day = () => ist().toISOString().slice(0, 10), hh = () => String(ist().getUTCHours()).padStart(2, '0');
const num = (v, m) => Math.max(0, Math.min(parseInt(v, 10) || 0, m)), hits = new Map();
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } } b = b || {};
  if (req.query.a === 'health') { // owner only: is every music source (and the database) answering, and how fast?
    if (!A.admin(req, res)) return;
    const fetch = require('./_fetch'), out = {}, get = u => fetch(u).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    const ping = (n, p) => { const s = Date.now(); return Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 6000))]).then(() => { out[n] = { ok: true, ms: Date.now() - s }; }, e => { out[n] = { ok: false, ms: Date.now() - s, error: e.message }; }); };
    const jm = process.env.JAMENDO_CLIENT_ID;
    await Promise.all([ping('Openverse', get('https://api.openverse.org/v1/audio/?page_size=1&q=music')), ping('Internet Archive', get('https://archive.org/advancedsearch.php?q=mediatype:audio&rows=1&output=json')), ping('Wikimedia Commons', get('https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=music&srlimit=1&format=json')), ping('SomaFM', get('https://somafm.com/channels.json')), ping('Radio Browser', get('https://de1.api.radio-browser.info/json/stations/search?limit=1&name=jazz')), ping('Radio Garden', get('https://radio.garden/api/search?q=jazz')), ping('hearthis.at', get('https://api-v2.hearthis.at/search?t=music&count=1')), ping('LRCLIB lyrics', get('https://lrclib.net/api/search?q=hello')), ping('ccMixter', get('https://ccmixter.org/api/query?f=json&limit=1')), ping('Audius', get('https://api.audius.co/v1/tracks/search?app_name=RunakMusic&limit=1&query=music')), ping('Deezer', get('https://api.deezer.com/search?limit=1&q=music')), ping('iTunes', get('https://itunes.apple.com/search?media=music&limit=1&term=music'))].concat(jm ? [ping('Jamendo', get('https://api.jamendo.com/v3.0/tracks/?format=json&limit=1&client_id=' + jm))] : [], process.env.FREESOUND_API_KEY ? [ping('Freesound', get('https://freesound.org/apiv2/search/text/?page_size=1&query=music&token=' + process.env.FREESOUND_API_KEY))] : [], db.on ? [ping('Firestore', db.get('stats/' + day()))] : []));
    return res.json({ ok: true, sources: out });
  }
  if (!db.on) return res.status(req.query.a === 'stats' ? 400 : 204).end();
  try {
    if (req.query.a === 'stats') {
      if (!A.admin(req, res)) return;
      const [st, tr, ks, od] = await Promise.all([db.list('stats'), db.list('tracks'), db.list('apikeys'), db.list('orders')]);
      const days = st.sort((x, y) => (x.id < y.id ? 1 : -1)).slice(0, [7, 14, 30].indexOf(num(b.n, 30)) > -1 ? num(b.n, 30) : 14).map(d => { const h = []; for (let i = 0; i < 24; i++) h.push(d['h' + String(i).padStart(2, '0')] || 0); return { id: d.id, views: d.views || 0, plays: d.plays || 0, searches: d.searches || 0, visitors: d.visitors || 0, apiReq: d.apiReq || 0, failed: d.failed || 0, recovered: d.recovered || 0, h }; });
      const by = { free: 0, pro: 0, ultra: 0 }; let active = 0, uses = 0;
      ks.forEach(k => { if (!k.revoked) { active++; by[k.tier] = (by[k.tier] || 0) + 1; } uses += k.uses || 0; });
      const ap = od.filter(o => o.status === 'approved');
      return res.json({ ok: true, today: day(), days, topKeys: ks.filter(k => !k.revoked).sort((x, y) => (y.uses || 0) - (x.uses || 0)).slice(0, 5).map(k => ({ name: k.name || k.id, tier: k.tier || 'free', uses: k.uses || 0, today: k.usedToday || 0 })), top: tr.sort((x, y) => (y.plays || 0) - (x.plays || 0)).slice(0, 10).map(t => ({ title: t.title || 'Unknown', plays: t.plays || 0 })),
        keys: { active, revoked: ks.length - active, byTier: by, uses }, orders: { pending: od.filter(o => o.status === 'pending').length, approved: ap.length, revenue: ap.reduce((s, o) => s + (o.price || 0), 0) } });
    }
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x', n = Date.now(), h = hits.get(ip) || { n: 0, t: n };
    if (n - h.t > 36e5) { h.n = 0; h.t = n; } h.n++; hits.set(ip, h); if (h.n > 120) return res.status(429).json({ ok: false });
    const v = num(b.v, 5), p = num(b.p, 100), s = num(b.s, 100), fl = num(b.f, 50), rc = num(b.r, 50), f = {};
    if (v) { f.views = v; f['h' + hh()] = v; } if (p) f.plays = p; if (s) f.searches = s; if (num(b.nv, 1)) f.visitors = 1; if (fl) f.failed = fl; if (rc) f.recovered = rc;
    if (Object.keys(f).length) await db.bump('stats/' + day(), f);
    for (const t of (Array.isArray(b.t) ? b.t : []).slice(0, 5)) {
      const id = crypto.createHash('md5').update(String(t.id || '')).digest('hex').slice(0, 16);
      await db.bump('tracks/' + id, { plays: num(t.n, 50) || 1 }); await db.update('tracks/' + id, { title: String(t.a || '').slice(0, 100) });
    }
    res.json({ ok: true });
  } catch (e) { res.status(502).json({ ok: false }); }
};
