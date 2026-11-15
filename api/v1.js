// RUNAK MUSIC public API for Telegram bots / third-party apps. Auth: header x-api-key (or ?key=).
// /v1/search?q=..&source=audius|jamendo|deezer|itunes|youtube|all&limit=10   /v1/track?id=au:123   /v1/sources   /v1/health
const fetch = require('./_fetch'), { check } = require('./_auth');
// upstream calls: 6 s timeout and one retry on timeouts / server errors (stability)
const J = async u => { for (let t = 0; ; t++) { try { const r = await Promise.race([fetch(u), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 6000))]); if (r.ok) return r.json(); if (r.status < 500 || t) throw new Error('HTTP ' + r.status); } catch (e) { if (t || /HTTP 4/.test(e.message)) throw e; } } };
const E = encodeURIComponent, AU = 'https://api.audius.co/v1/tracks/';
const QL = { audius: { format: 'mp3', kbps: 320, hd: true }, jamendo: { format: 'mp3 VBR', kbps: 192, hd: true, lossless: 'add quality=max to the stream link for FLAC' }, deezer: { format: 'mp3', kbps: 128, hd: false, note: '30 s preview' }, itunes: { format: 'm4a', kbps: 256, hd: false, note: '30 s preview' } };
const au = t => ({ id: 'au:' + t.id, source: 'audius', quality: QL.audius, title: t.title, artist: t.user && t.user.name, duration: t.duration, thumbnail: t.artwork && t.artwork['480x480'], playable: 'full', stream_url: AU + t.id + '/stream?app_name=RunakMusic', page_url: 'https://audius.co' + t.permalink });
const jm = t => ({ id: 'jm:' + t.id, source: 'jamendo', quality: QL.jamendo, title: t.name, artist: t.artist_name, duration: t.duration, thumbnail: t.image, playable: 'full', stream_url: t.audio, download_url: t.audiodownload, page_url: t.shareurl });
const jmKey = () => { const k = process.env.JAMENDO_CLIENT_ID; if (!k) throw new Error('JAMENDO_CLIENT_ID not set'); return k; };
const when = ms => ms ? new Date(ms).toLocaleDateString('en-IN') : 'Never (Lifetime)';
const card = (key, i, base) => ['🔑 ➻ ʏσυʀ ᴧᴘɪ ᴋєʏ ➜', '', '🔐 ➻ ᴧᴄᴛɪᴠє ᴧᴘɪ ᴋєʏ ➜', key, '(Tap the box above to copy)', '• ᴛɪєʀ: ' + i.tier, '• sᴛᴧᴛυs: 🟢 ACTIVE', '', '📊 ➻ ǫυσᴛᴧ & υsᴧɢє ➜', '• ʀєǫυєsᴛs ᴛσᴅᴧʏ: ' + i.usedToday, '• ᴛσᴛᴧʟ ʀєǫυєsᴛs: ' + i.total, '• ᴅᴧɪʟʏ ʟɪᴍɪᴛ: ' + i.dailyLimit + ' Requests / Day', '• єxᴘɪʀᴧᴛɪσɴ: ' + when(i.expires), '', '🔗 ➻ sᴛʀєᴧᴍ єɴᴅᴘσɪɴᴛs ➜', '• Stream Gateway:', base + '/stream/{TRACK_ID}?key=' + key].join('\n');
const SRC = {
  async audius(q, n) { return ((await J(AU + 'search?app_name=RunakMusic&limit=' + n + '&query=' + E(q))).data || []).map(au); },
  async jamendo(q, n) { return ((await J('https://api.jamendo.com/v3.0/tracks/?format=json&audioformat=mp32&audiodownload_allowed=true&imagesize=300&client_id=' + jmKey() + '&limit=' + n + '&search=' + E(q))).results || []).map(jm); },
  async deezer(q, n) { return ((await J('https://api.deezer.com/search?limit=' + n + '&q=' + E(q))).data || []).map(t => ({ id: 'dz:' + t.id, source: 'deezer', quality: QL.deezer, title: t.title, artist: t.artist.name, duration: t.duration, thumbnail: t.album && t.album.cover_medium, playable: 'preview', preview_url: t.preview, page_url: t.link })); },
  async itunes(q, n) { return ((await J('https://itunes.apple.com/search?media=music&entity=song&limit=' + n + '&term=' + E(q))).results || []).map(t => ({ id: 'it:' + t.trackId, source: 'itunes', quality: QL.itunes, title: t.trackName, artist: t.artistName, duration: Math.round((t.trackTimeMillis || 0) / 1000), thumbnail: t.artworkUrl100, playable: 'preview', preview_url: t.previewUrl, page_url: t.trackViewUrl })); },
  async youtube(q, n) {
    const k = process.env.YOUTUBE_API_KEY; if (!k) throw new Error('YOUTUBE_API_KEY not set');
    return ((await J('https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=' + n + '&q=' + E(q) + '&key=' + k)).items || []).map(t => ({ id: 'yt:' + t.id.videoId, source: 'youtube', title: t.snippet.title, artist: t.snippet.channelTitle, thumbnail: t.snippet.thumbnails && t.snippet.thumbnails.medium && t.snippet.thumbnails.medium.url, playable: 'link', page_url: 'https://www.youtube.com/watch?v=' + t.id.videoId }));
  },
};
const memo = new Map(); // 5-minute in-memory cache for faster repeat searches (checked after the key, so it is safe)
const cached = async (s, q, n) => { const k = s + '|' + q.toLowerCase() + '|' + n, h = memo.get(k); if (h && Date.now() - h.t < 3e5) return h.v; let v; try { v = await SRC[s](q, n); } catch (e) { if (h) return h.v; throw e; } if (memo.size > 200) memo.clear(); memo.set(k, { t: Date.now(), v }); return v; };
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'x-api-key'); res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const a = String(req.query.action || '');
  const conf = { audius: true, jamendo: !!process.env.JAMENDO_CLIENT_ID, deezer: true, itunes: true, youtube: !!process.env.YOUTUBE_API_KEY };
  if (a === 'health' && req.query.deep !== '1') return res.json({ ok: true, name: 'RUNAK MUSIC API', version: 1, db: !!process.env.FIREBASE_SERVICE_ACCOUNT, time: Date.now() });
  const k = await check(req, /^(play|prefetch|queue)$/.test(a) ? 'play' : /^(search|autoplay|video)$/.test(a) ? 'search' : ''); if (!k.ok) return res.status(k.status).json({ ok: false, error: k.error });
  try {
    if (a === 'health') { // /v1/health?deep=1 (needs a key): checks every source and reports its speed
      const t0 = Date.now(), out = {}, ping = (n, f) => f().then(() => { out[n] = { ok: true, ms: Date.now() - t0 }; }, e => { out[n] = { ok: false, error: e.message }; });
      await Promise.all(Object.keys(SRC).filter(s => conf[s] && s !== 'youtube').map(s => ping(s, () => SRC[s]('music', 1))));
      return res.json({ ok: Object.keys(out).some(s => out[s].ok), name: 'RUNAK MUSIC API', version: 1, sources: out });
    }
    if (a === 'play') { // fastest way to start a song: one call returns the best playable match, ready links and backups
      const q = String(req.query.q || '').trim().slice(0, 100); if (!q) return res.status(400).json({ ok: false, error: 'Missing q' });
      const t0 = Date.now(), order = ['audius', 'jamendo', 'deezer', 'itunes'].filter(s => conf[s]);
      const lists = await new Promise(done => { // fast start: answer as soon as a full-quality source replies (+0.35 s grace for a higher-priority one), not after the slowest
        const got = {}; let left = order.length, timer = null; const fin = () => { clearTimeout(timer); done(order.map(s => got[s] || [])); };
        if (!left) return fin(); setTimeout(fin, 5000);
        order.forEach(s => cached(s, q, 6).catch(() => []).then(v => { got[s] = v; if (!--left) return fin(); if (!timer && v.some(x => x.playable === 'full')) timer = setTimeout(fin, 350); }));
      }), all = [].concat.apply([], lists);
      const ql = ['std', 'hd', 'max'].includes(req.query.quality) ? req.query.quality : 'hd', ok = all.filter(x => x.playable === 'full').concat(req.query.hd === '1' ? [] : all.filter(x => x.playable === 'preview')), base = 'https://' + req.headers.host, key = String(req.headers['x-api-key'] || req.query.key || '');
      const gw = x => /^(au|jm):/.test(x.id) ? base + '/stream/' + x.id + '?key=' + key + '&quality=' + ql : /^dz:/.test(x.id) ? base + '/stream/deezer/' + x.id.slice(3) + '?key=' + key : x.preview_url;
      if (!ok.length) return res.status(404).json({ ok: false, error: 'No playable result for that search' });
      return res.json({ ok: true, quality: ql, took_ms: Date.now() - t0, smooth: { crossfade_ms: 3000, preload_next_after_ms: 2500 }, track: ok[0], play_url: gw(ok[0]), alternatives: ok.slice(1, 4).map(x => Object.assign({ play_url: gw(x) }, x)) });
    }
    if (a === 'autoplay') { // what to play next: more tracks by the same artist, from the same source first
      const n = Math.min(Math.max(parseInt(req.query.limit, 10) || 5, 1), 20), id = String(req.query.id || '');
      const m = id.match(/^(au|jm):([A-Za-z0-9]+)$/); let seed = null;
      if (m) { try { if (m[1] === 'au') seed = au((await J(AU + m[2] + '?app_name=RunakMusic')).data); else { const t = (await J('https://api.jamendo.com/v3.0/tracks/?format=json&client_id=' + jmKey() + '&id=' + m[2])).results[0]; seed = t ? jm(t) : null; } } catch (e) {} }
      const artist = String(req.query.artist || (seed && seed.artist) || '').trim().slice(0, 100);
      if (!artist) return res.status(400).json({ ok: false, error: 'Give id=au:ID / jm:ID, or artist=NAME' });
      const first = seed && SRC[seed.source] ? seed.source : 'audius', seen = {}, out = [];
      seen[id] = 1;
      for (const s of [first, 'audius', 'jamendo', 'deezer']) {
        if (out.length >= n || !conf[s] || seen['src:' + s]) continue; seen['src:' + s] = 1;
        try { (await cached(s, artist, n + 4)).forEach(x => { if (out.length < n && !seen[x.id] && !(seed && x.title === seed.title)) { seen[x.id] = 1; out.push(x); } }); } catch (e) {}
      }
      return res.json({ ok: true, seed, artist, count: out.length, results: out });
    }
    if (a === 'video') { // video as embeddable player links (YouTube needs YOUTUBE_API_KEY, Dailymotion needs no key)
      const q = String(req.query.q || '').trim().slice(0, 100), n = Math.min(Math.max(parseInt(req.query.limit, 10) || 5, 1), 15), errors = {};
      if (!q) return res.status(400).json({ ok: false, error: 'Missing q' });
      const yk = process.env.YOUTUBE_API_KEY, jobs = [];
      if (yk) jobs.push(J('https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=' + n + '&q=' + E(q) + '&key=' + yk).then(j => (j.items || []).map(v => ({ id: 'yt:' + v.id.videoId, source: 'youtube', title: v.snippet.title, channel: v.snippet.channelTitle, thumbnail: v.snippet.thumbnails && v.snippet.thumbnails.medium && v.snippet.thumbnails.medium.url, playable: 'embed', watch_url: 'https://www.youtube.com/watch?v=' + v.id.videoId, embed_url: 'https://www.youtube.com/embed/' + v.id.videoId + '?autoplay=1' }))).catch(e => { errors.youtube = e.message; return []; }));
      jobs.push(J('https://api.dailymotion.com/videos?fields=id,title,thumbnail_240_url,duration,embed_url,url&sort=relevance&limit=' + n + '&search=' + E(q)).then(j => (j.list || []).map(v => ({ id: 'dm:' + v.id, source: 'dailymotion', title: v.title, duration: v.duration, thumbnail: v.thumbnail_240_url, playable: 'embed', watch_url: v.url, embed_url: v.embed_url }))).catch(e => { errors.dailymotion = e.message; return []; }));
      const results = [].concat.apply([], await Promise.all(jobs)); return res.json({ ok: true, count: results.length, results, errors });
    }
    if (a === 'me') {
      if (!k.info) return res.status(400).json({ ok: false, error: 'Usage tracking needs Firestore (FIREBASE_SERVICE_ACCOUNT)' });
      const key = String(req.headers['x-api-key'] || req.query.key || '').trim(), base = 'https://' + req.headers.host;
      if (req.query.format === 'text') { res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end(card(key, k.info, base)); }
      return res.json({ ok: true, tier: k.info.tier, status: 'active', name: k.info.name, usage: { today: k.info.usedToday, total: k.info.total, daily_limit: k.info.dailyLimit }, expires: k.info.expires || null, stream_endpoint: base + '/stream/{TRACK_ID}?key=' + key });
    }
    if (a === 'sources') return res.json({ ok: true, sources: conf });
    if (a === 'search') { res.setHeader('Cache-Control', 'private, max-age=30');
      const q = String(req.query.q || '').trim().slice(0, 100), src = String(req.query.source || 'auto'), n = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 20);
      if (!q) return res.status(400).json({ ok: false, error: 'Missing q' });
      if (src === 'auto') { // first source that has results (fixes "song not found")
        const names = ['audius', 'jamendo', 'deezer', 'itunes'].filter(s => conf[s]), rs = await Promise.all(names.map(s => cached(s, q, n).catch(() => []))); // all sources at once, best-priority hit wins
        for (let i = 0; i < names.length; i++) if (rs[i].length) return res.json({ ok: true, count: rs[i].length, source: names[i], results: rs[i] });
        return res.json({ ok: true, count: 0, results: [] });
      }
      if (src === 'all') {
        const errors = {}, lists = await Promise.all(Object.keys(SRC).filter(s => conf[s]).map(s => SRC[s](q, n).catch(e => { errors[s] = e.message; return []; })));
        return res.json({ ok: true, count: lists.reduce((x, l) => x + l.length, 0), results: [].concat.apply([], lists), errors });
      }
      if (!SRC[src]) return res.status(400).json({ ok: false, error: 'Unknown source. Use: ' + Object.keys(SRC).join(', ') + ', auto, all' });
      const results = await cached(src, q, n); return res.json({ ok: true, count: results.length, results });
    }
    if (a === 'prefetch') { // warm up + resolve direct links for the next songs, so the player can start them instantly:  /v1/prefetch?ids=au:1,jm:2,dz:3
      const ids = String(req.query.ids || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 10);
      if (!ids.length) return res.status(400).json({ ok: false, error: 'Give ids=au:ID,jm:ID,dz:ID (max 10)' });
      const base = 'https://' + req.headers.host, t0 = Date.now(), R = require('./stream').resolve;
      const items = await Promise.all(ids.map(id => /^(au|jm|dz):[A-Za-z0-9]+$/.test(id) ? R(id, null, req.query.quality).then(u => ({ id, ok: !!u, url: u || null, gateway: base + '/stream/' + (id.startsWith('dz:') ? 'deezer/' + id.slice(3) : id) }), e => ({ id, ok: false, error: e.message })) : { id, ok: false, error: 'Bad id' }));
      return res.json({ ok: true, took_ms: Date.now() - t0, items });
    }
    if (a === 'queue') { // smooth, continuous playback: one call = the next N songs with direct HD links ready to play + crossfade hints.  /v1/queue?q=lofi&limit=5&quality=hd   (or ids=au:1,jm:2)
      const n = Math.min(Math.max(parseInt(req.query.limit, 10) || 5, 1), 10), t0 = Date.now(), R = require('./stream').resolve, ql = ['std', 'hd', 'max'].includes(req.query.quality) ? req.query.quality : 'hd';
      let list = []; const ids = String(req.query.ids || '').split(',').map(x => x.trim()).filter(x => /^(au|jm|dz):[A-Za-z0-9]+$/.test(x)).slice(0, n);
      if (ids.length) list = ids.map(id => ({ id }));
      else { const q = String(req.query.q || '').trim().slice(0, 100); if (!q) return res.status(400).json({ ok: false, error: 'Give q=SONG or ids=au:ID,jm:ID' });
        const names = ['audius', 'jamendo'].filter(s => conf[s]), rs = await Promise.all(names.map(s => cached(s, q, n + 2).catch(() => []))); list = [].concat.apply([], rs).filter(x => x.playable === 'full').slice(0, n); }
      const items = (await Promise.all(list.map(x => R(x.id, null, ql).then(u => u ? Object.assign({}, x, { url: u }) : null, () => null)))).filter(Boolean);
      return res.json({ ok: true, quality: ql, took_ms: Date.now() - t0, count: items.length, smooth: { crossfade_ms: 3000, preload_next_after_ms: 2500, tip: 'Start item 2 playing silently ~3 s before item 1 ends and fade between them' }, items });
    }
    if (a === 'trending') { // what is popular right now (Audius trending + Deezer chart)
      const n = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 30), src = String(req.query.source || 'audius'), r = {};
      res.setHeader('Cache-Control', 'private, max-age=300');
      if (src === 'deezer') return res.json({ ok: true, results: ((await J('https://api.deezer.com/chart/0/tracks?limit=' + n)).data || []).map(t => ({ id: 'dz:' + t.id, source: 'deezer', quality: QL.deezer, title: t.title, artist: t.artist.name, duration: t.duration, thumbnail: t.album && t.album.cover_medium, playable: 'preview', preview_url: t.preview, page_url: t.link })) });
      return res.json({ ok: true, results: ((await J(AU + 'trending?app_name=RunakMusic&limit=' + n)).data || []).map(au) });
    }
    if (a === 'track') {
      const id = String(req.query.id || ''), m = id.match(/^(au|jm):([A-Za-z0-9]+)$/);
      if (!m) return res.status(400).json({ ok: false, error: 'id must look like au:123 or jm:123 (take it from a search result)' });
      if (m[1] === 'au') return res.json({ ok: true, track: au((await J(AU + m[2] + '?app_name=RunakMusic')).data) });
      const t = (await J('https://api.jamendo.com/v3.0/tracks/?format=json&client_id=' + jmKey() + '&id=' + m[2])).results[0];
      return t ? res.json({ ok: true, track: jm(t) }) : res.status(404).json({ ok: false, error: 'Track not found' });
    }
    res.status(404).json({ ok: false, error: 'Unknown action. Use: search, play, queue, prefetch, trending, autoplay, video, track, me, sources, health' });
  } catch (e) { res.status(502).json({ ok: false, error: e.message || 'Upstream error' }); }
};
