const fetch = require('./_fetch');
// Vercel serverless proxy for the YouTube Data API. Key comes from env: YOUTUBE_API_KEY
const ALLOWED = ['search', 'playlistItems'];
const PARAMS = ['part', 'type', 'videoCategoryId', 'maxResults', 'q', 'playlistId', 'pageToken', 'regionCode', 'relevanceLanguageCode'];
module.exports = async (req, res) => {
  try {
    const { path, ...q } = req.query;
    if (!ALLOWED.includes(path)) return res.status(400).json({ error: 'Unsupported endpoint' });
    const key = process.env.YOUTUBE_API_KEY;
    if (!key) return res.status(500).json({ error: 'YOUTUBE_API_KEY is not set in the environment' });
    const r = await fetch('https://www.googleapis.com/youtube/v3/' + path + '?' + new URLSearchParams({ ...Object.fromEntries(Object.entries(q).filter(([k]) => PARAMS.includes(k)).map(([k, v]) => [k, String(Array.isArray(v) ? v[0] : v).slice(0, 200)])), key }));
    const data = await r.json();
    if (r.ok) res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: 'YouTube request failed' });
  }
};
