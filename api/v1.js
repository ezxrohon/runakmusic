// RUNAK MUSIC public API for Telegram bots / third-party apps. Auth: header x-api-key (or ?key=).
// /v1/search?q=..&source=audius|jamendo|deezer|itunes|youtube|all&limit=10   /v1/track?id=au:123   /v1/sources   /v1/health
const fetch = require('./_fetch'), { check } = require('./_auth');
const J = async u => { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
const E = encodeURIComponent, AU = 'https://api.audius.co/v1/tracks/';
const au = t => ({ id: 'au:' + t.id, source: 'audius', title: t.title, artist: t.user && t.user.name, duration: t.duration, thumbnail: t.artwork && t.artwork['480x480'], playable: 'full', stream_url: AU + t.id + '/stream?app_name=RunakMusic', page_url: 'https://audius.co' + t.permalink });
const jm = t => ({ id: 'jm:' + t.id, source: 'jamendo', title: t.name, artist: t.artist_name, duration: t.duration, thumbnail: t.image, playable: 'full', stream_url: t.audio, download_url: t.audiodownload, page_url: t.shareurl });
const jmKey = () => { const k = process.env.JAMENDO_CLIENT_ID; if (!k) throw new Error('JAMENDO_CLIENT_ID not set'); return k; };
const SRC = {
  async audius(q, n) { return ((await J(AU + 'search?app_name=RunakMusic&limit=' + n + '&query=' + E(q))).data || []).map(au); },
  async jamendo(q, n) { return ((await J('https://api.jamendo.com/v3.0/tracks/?format=json&audiodownload_allowed=true&imagesize=300&client_id=' + jmKey() + '&limit=' + n + '&search=' + E(q))).results || []).map(jm); },
  async deezer(q, n) { return ((await J('https://api.deezer.com/search?limit=' + n + '&q=' + E(q))).data || []).map(t => ({ id: 'dz:' + t.id, source: 'deezer', title: t.title, artist: t.artist.name, duration: t.duration, thumbnail: t.album && t.album.cover_medium, playable: 'preview', preview_url: t.preview, page_url: t.link })); },
  async itunes(q, n) { return ((await J('https://itunes.apple.com/search?media=music&entity=song&limit=' + n + '&term=' + E(q))).results || []).map(t => ({ id: 'it:' + t.trackId, source: 'itunes', title: t.trackName, artist: t.artistName, duration: Math.round((t.trackTimeMillis || 0) / 1000), thumbnail: t.artworkUrl100, playable: 'preview', preview_url: t.previewUrl, page_url: t.trackViewUrl })); },
  async youtube(q, n) {
    const k = process.env.YOUTUBE_API_KEY; if (!k) throw new Error('YOUTUBE_API_KEY not set');
    return ((await J('https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=' + n + '&q=' + E(q) + '&key=' + k)).items || []).map(t => ({ id: 'yt:' + t.id.videoId, source: 'youtube', title: t.snippet.title, artist: t.snippet.channelTitle, thumbnail: t.snippet.thumbnails && t.snippet.thumbnails.medium && t.snippet.thumbnails.medium.url, playable: 'link', page_url: 'https://www.youtube.com/watch?v=' + t.id.videoId }));
  },
};
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'x-api-key'); res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const a = String(req.query.action || '');
  const conf = { audius: true, jamendo: !!process.env.JAMENDO_CLIENT_ID, deezer: true, itunes: true, youtube: !!process.env.YOUTUBE_API_KEY };
  if (a === 'health') return res.json({ ok: true, name: 'RUNAK MUSIC API', version: 1 });
  const k = await check(req); if (!k.ok) return res.status(k.status).json({ ok: false, error: k.error });
  try {
    if (a === 'sources') return res.json({ ok: true, sources: conf });
    if (a === 'search') {
      const q = String(req.query.q || '').trim().slice(0, 100), src = String(req.query.source || 'audius'), n = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 20);
      if (!q) return res.status(400).json({ ok: false, error: 'Missing q' });
      if (src === 'all') {
        const errors = {}, lists = await Promise.all(Object.keys(SRC).filter(s => conf[s]).map(s => SRC[s](q, n).catch(e => { errors[s] = e.message; return []; })));
        return res.json({ ok: true, count: lists.reduce((x, l) => x + l.length, 0), results: [].concat.apply([], lists), errors });
      }
      if (!SRC[src]) return res.status(400).json({ ok: false, error: 'Unknown source. Use: ' + Object.keys(SRC).join(', ') + ', all' });
      const results = await SRC[src](q, n); return res.json({ ok: true, count: results.length, results });
    }
    if (a === 'track') {
      const id = String(req.query.id || ''), m = id.match(/^(au|jm):(\d+)$/);
      if (!m) return res.status(400).json({ ok: false, error: 'id must look like au:123 or jm:123 (take it from a search result)' });
      if (m[1] === 'au') return res.json({ ok: true, track: au((await J(AU + m[2] + '?app_name=RunakMusic')).data) });
      const t = (await J('https://api.jamendo.com/v3.0/tracks/?format=json&client_id=' + jmKey() + '&id=' + m[2])).results[0];
      return t ? res.json({ ok: true, track: jm(t) }) : res.status(404).json({ ok: false, error: 'Track not found' });
    }
    res.status(404).json({ ok: false, error: 'Unknown action. Use: search, track, sources, health' });
  } catch (e) { res.status(502).json({ ok: false, error: e.message || 'Upstream error' }); }
};
