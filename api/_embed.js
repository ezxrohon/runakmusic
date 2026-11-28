const fetch = require('./_fetch');
// Turns a normal Bandcamp / Rumble link into its official embed URL.
const OK = h => /(^|\.)(bandcamp|rumble)\.com$/.test(h);
const UA = 'Mozilla/5.0 (compatible; RunakMusic/1.0)';
const dec = s => String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
module.exports = async (req, res) => {
  try {
    let u; try { u = new URL(String(req.query.url || '')); } catch (e) { return res.status(400).json({ error: 'Invalid link' }); }
    if (!/^https?:$/.test(u.protocol) || !OK(u.hostname))
      return res.status(400).json({ error: 'Only bandcamp.com and rumble.com links are supported' });
    res.setHeader('Cache-Control', 's-maxage=3600');
    if (/rumble\.com$/.test(u.hostname)) {
      const r = await fetch('https://rumble.com/api/Media/oembed.json?url=' + encodeURIComponent(u.href), { headers: { 'User-Agent': UA } });
      const j = await r.json();
      const m = String(j.html || '').match(/src="([^"]+)"/);
      if (!m || !OK(new URL(m[1]).hostname)) return res.status(404).json({ error: 'No embed found for this Rumble link' });
      return res.json({ p: 'Rumble', src: m[1], h: 180, title: j.title });
    }
    const r = await fetch(u.href, { headers: { 'User-Agent': UA } });
    if (!OK(new URL(r.url).hostname)) return res.status(400).json({ error: 'Unsupported redirect' });
    const html = await r.text();
    const m = html.match(/<meta[^>]+property="og:video"[^>]+content="([^"]+)"/i) || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:video"/i);
    let src = m && dec(m[1]);
    if (!src) {
      const pp = html.match(/name="bc-page-properties"\s+content="([^"]+)"/);
      if (pp) {
        const j = JSON.parse(dec(pp[1]));
        src = 'https://bandcamp.com/EmbedPlayer/' + (j.item_type === 'a' ? 'album' : 'track') + '=' + j.item_id + '/size=large/bgcol=333333/linkcol=ee0000/tracklist=false/transparent=true/';
      }
    }
    if (!src || !OK(new URL(src).hostname)) return res.status(404).json({ error: 'No embed found for this Bandcamp link' });
    const t = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i);
    res.json({ p: 'Bandcamp', src, h: /album=/.test(src) ? 400 : 120, title: t && dec(t[1]) });
  } catch (e) {
    res.status(502).json({ error: 'Could not read that link' });
  }
};
