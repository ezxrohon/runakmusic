// JioSaavn Direct ("jg"): ported from the Go jiosaavn-api. Talks to jiosaavn.com itself (no saavn.dev middleman), decrypts the media URL, plays 320 kbps.
// Optional env JIOSAAVN_API_URL = your own deployed jiosaavn-api (Go) base URL, e.g. https://my-saavn.onrender.com. It is tried first when set.
const fetch = require('./_fetch'), { decryptEcb } = require('./_des');
const BASE = 'https://www.jiosaavn.com/api.php', KEY = Buffer.from('38346591');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const call = async (name, params) => {
  const u = BASE + '?' + new URLSearchParams({ _format: 'json', _marker: '0', api_version: '4', ctx: 'web6dot0', __call: name, ...params });
  const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' } });
  if (!r.ok) throw new Error('JioSaavn HTTP ' + r.status);
  return JSON.parse((await r.text()).replace(/^﻿/, '').trim());
};
const clean = s => String(s || '').replace(/&quot;/g, '"').replace(/&#039;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
const media = enc => { try { return decryptEcb(Buffer.from(enc, 'base64'), KEY).toString('utf8').replace(/_(12|48|96|160|320)\.(mp4|m4a|mp3)/, '_320.$2'); } catch (e) { return ''; } };
const song = raw => {
  if (!raw || !raw.id) return null;
  const mi = raw.more_info || {}, enc = mi.encrypted_media_url || raw.encrypted_media_url; if (!enc) return null;
  const url = media(enc); if (!/^https?:\/\//.test(url)) return null;
  const pa = (mi.artistMap && mi.artistMap.primary_artists || []).map(a => clean(a.name)).filter(Boolean).join(', ') || clean(raw.primary_artists || raw.subtitle || '').replace(/ [-·] .*$/, '') || 'JioSaavn';
  const img = String(raw.image || '').replace(/(50x50|150x150)\.(jpg|png|jpeg)/, '500x500.$2');
  const u = url.replace(/^http:/, 'https:');
  return { type: 'jm', id: 'jg:' + raw.id, name: clean(raw.title || raw.song) || 'Untitled', artist: pa, thumb: /^https:/.test(img) ? img : undefined, url: u, dl: u };
};
const viaOwnApi = async q => { // your own jiosaavn-api (Go) instance
  const r = await fetch(process.env.JIOSAAVN_API_URL.replace(/\/+$/, '') + '/api/search/songs?limit=15&query=' + encodeURIComponent(q));
  if (!r.ok) throw new Error('JioSaavn API HTTP ' + r.status);
  const j = await r.json(), list = (j.data && (j.data.results || j.data.songs)) || j.results || j.songs || [];
  return list.map(t => { const d = t.downloadUrl || t.download_url || [], url = ((d.find && d.find(x => x.quality === '320kbps')) || d[d.length - 1] || {}).url || ((d.find && d.find(x => x.quality === '320kbps')) || d[d.length - 1] || {}).link; if (!url) return null;
    const im = t.image || [], th = Array.isArray(im) ? (im.find(x => x.quality === '500x500') || im[im.length - 1] || {}) : {}; const a = t.primaryArtists || (t.artists && t.artists.primary && t.artists.primary.map(x => x.name).join(', ')) || 'JioSaavn';
    return { type: 'jm', id: 'jg:' + t.id, name: clean(t.name || t.title) || 'Untitled', artist: clean(a), thumb: th.url || th.link, url, dl: url }; }).filter(Boolean);
};
exports.search = async q => {
  if (process.env.JIOSAAVN_API_URL) { try { const r = await viaOwnApi(q); if (r.length) return r; } catch (e) { /* fall back to direct */ } }
  const [auto, res] = await Promise.all([call('autocomplete.get', { query: q }).catch(() => null), call('search.getResults', { q, p: '1', n: '20' })]);
  const ids = [], top = auto && auto.topquery && auto.topquery.data && auto.topquery.data[0];
  if (top && top.type === 'song' && top.id) ids.push(top.id);
  ((auto && auto.songs && auto.songs.data) || []).forEach(s => { if (s.id && !ids.includes(s.id)) ids.push(s.id); });
  let hits = []; if (ids.length) { try { hits = (await call('song.getDetails', { pids: ids.slice(0, 6).join(',') })).songs || []; } catch (e) { /* ignore */ } }
  const seen = new Set(), out = [];
  for (const raw of [...hits, ...(res.results || [])]) { const s = song(raw); if (s && !seen.has(s.id)) { seen.add(s.id); out.push(s); } }
  return out.slice(0, 15);
};
