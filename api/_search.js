const fetch = require('./_fetch');
// Multi-source search proxy (official public APIs). Normalizes results for the player.
const J = async (u, o) => { const r = await fetch(u, o); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
const emb = (p, id, src, h, name, artist, thumb) => ({ type: 'embed', p, id, src, h, name, artist, thumb });
const iaSearch = async (q, extra) => { // Internet Archive audio search. Plays the real MP3 (works in the background); falls back to the archive.org embed
    const j = await J('https://archive.org/advancedsearch.php?' + new URLSearchParams({ q: '(' + q + ') AND mediatype:audio' + extra, rows: '10', output: 'json', sort: 'downloads desc' }) + '&fl[]=identifier&fl[]=title&fl[]=creator');
    const docs = (j.response && j.response.docs) || [];
    const out = await Promise.all(docs.map(async t => {
      const art = (Array.isArray(t.creator) ? t.creator[0] : t.creator) || 'Internet Archive', thumb = 'https://archive.org/services/img/' + encodeURIComponent(t.identifier), name = t.title || t.identifier;
      try {
        const m = await J('https://archive.org/metadata/' + encodeURIComponent(t.identifier));
        const f = (m.files || []).find(x => /\.mp3$/i.test(x.name || '') && !/sample/i.test(x.format || ''));
        if (f) return { type: 'jm', id: 'ia:' + t.identifier, name, artist: art, thumb, url: 'https://archive.org/download/' + encodeURIComponent(t.identifier) + '/' + String(f.name).split('/').map(encodeURIComponent).join('/') };
      } catch (e) { /* fall through to the embed */ }
      return emb('Internet Archive', 'ia:' + t.identifier, 'https://archive.org/embed/' + encodeURIComponent(t.identifier), 180, name, art, thumb);
    }));
    return out;
};
const CR = [
  ['Radio Paradise', 'eclectic rock indie mix', 'https://stream.radioparadise.com/mp3-128'],
  ['Radio Paradise Mellow', 'mellow chill relax acoustic', 'https://stream.radioparadise.com/mellow-128'],
  ['KEXP Seattle', 'indie alternative discovery', 'https://kexp.streamguys1.com/kexp128.mp3'],
  ['NTS Radio 1', 'underground electronic experimental', 'https://stream-relay-geo.ntslive.net/stream'],
  ['NTS Radio 2', 'underground jazz soul eclectic', 'https://stream-relay-geo.ntslive.net/stream2'],
  ['FIP Paris', 'eclectic jazz world french', 'https://icecast.radiofrance.fr/fip-midfi.mp3'],
  ['FluxFM Chillhop', 'chillhop lofi study focus chill', 'https://streams.fluxfm.de/Chillhop/mp3-320/audio/'],
  ['Radio Swiss Pop', 'pop hits', 'https://stream.srg-ssr.ch/m/rsp/mp3_128'],
  ['Radio Swiss Jazz', 'jazz smooth', 'https://stream.srg-ssr.ch/m/rsj/mp3_128'],
  ['Radio Swiss Classic', 'classical piano orchestra relax', 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128'],
];
const rbSearch = async (params) => { // Radio Browser: live radio stations from all over the world (HTTPS streams only)
  let last;
  for (const h of ['de1', 'nl1', 'at1']) {
    try {
      const j = await J('https://' + h + '.api.radio-browser.info/json/stations/search?' + new URLSearchParams({ ...params, limit: '30', hidebroken: 'true', order: 'clickcount', reverse: 'true' }));
      return j.filter(t => /^https:/.test(t.url_resolved || '')).slice(0, 15).map(t => ({ type: 'jm', id: 'rd:' + t.stationuuid, name: String(t.name || 'Radio').trim(), artist: '📻 Live radio' + (t.country ? ' · ' + t.country : ''), thumb: /^https:/.test(t.favicon || '') ? t.favicon : undefined, url: t.url_resolved }));
    } catch (e) { last = e; }
  }
  throw last || new Error('Radio Browser unavailable');
};
const SRC = {
  async dz(q) { // Deezer: no key
    const j = await J('https://api.deezer.com/search?limit=15&q=' + encodeURIComponent(q));
    return (j.data || []).map(t => emb('Deezer', 'dz:' + t.id, 'https://widget.deezer.com/widget/dark/track/' + t.id, 220, t.title, t.artist.name, t.album && t.album.cover_medium));
  },
  async au(q) { // Audius: no key, full-track streaming
    const j = await J('https://api.audius.co/v1/tracks/search?limit=15&app_name=RunakMusic&query=' + encodeURIComponent(q));
    return (j.data || []).map(t => ({ type: 'jm', id: 'au:' + t.id, name: t.title, artist: t.user.name, thumb: t.artwork && t.artwork['480x480'], url: 'https://api.audius.co/v1/tracks/' + t.id + '/stream?app_name=RunakMusic' }));
  },
  async it(q) { // Apple iTunes Search API: no key, plays through the official Apple Music embed
    const j = await J('https://itunes.apple.com/search?media=music&entity=song&limit=15&term=' + encodeURIComponent(q));
    return (j.results || []).filter(t => t.trackViewUrl).map(t => { const u = new URL(t.trackViewUrl); return emb('Apple Music', 'it:' + t.trackId, 'https://embed.music.apple.com' + u.pathname + u.search, 175, t.trackName, t.artistName, t.artworkUrl100); });
  },
  async mc(q) { // Mixcloud: no key
    const j = await J('https://api.mixcloud.com/search/?type=cloudcast&q=' + encodeURIComponent(q));
    return (j.data || []).slice(0, 15).map(t => emb('Mixcloud', 'mc:' + t.key, 'https://www.mixcloud.com/widget/iframe/?hide_cover=1&autoplay=1&feed=' + encodeURIComponent(t.key), 120, t.name, t.user && t.user.name, t.pictures && t.pictures.medium));
  },
  async dm(q) { // Dailymotion: no key
    const j = await J('https://api.dailymotion.com/videos?limit=12&fields=id,title,owner.screenname,thumbnail_240_url&search=' + encodeURIComponent(q));
    return (j.list || []).map(t => emb('Dailymotion', 'dm:' + t.id, 'https://www.dailymotion.com/embed/video/' + t.id + '?autoplay=1', 180, t.title, t['owner.screenname'], t.thumbnail_240_url));
  },
  async ov(q) { // Openverse: no key, Creative Commons audio from many catalogues (plays through the normal audio player)
    const j = await J('https://api.openverse.org/v1/audio/?page_size=20&q=' + encodeURIComponent(q));
    return (j.results || []).filter(t => /^https:/.test(t.url || '')).slice(0, 15).map(t => ({ type: 'jm', id: 'ov:' + t.id, name: t.title || 'Untitled', artist: t.creator || 'Openverse', thumb: /^https:/.test(t.thumbnail || '') ? t.thumbnail : undefined, url: t.url }));
  },
  ia(q) { return iaSearch(q, ''); },
  lm(q) { return iaSearch(q, ' AND collection:etree'); }, // Live Music Archive (Internet Archive "etree"): free taper-approved live concert recordings
  async wc(q) { // Wikimedia Commons: no key, free-licensed recordings (classical, folk, instruments, nature). Plays through the normal audio player
    const j = await J('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: 'filetype:audio ' + q, gsrnamespace: '6', gsrlimit: '15', prop: 'imageinfo', iiprop: 'url|mime|extmetadata' }));
    const pages = Object.values((j.query && j.query.pages) || {}).sort((x, y) => (x.index || 0) - (y.index || 0));
    return pages.map(p => ({ p, i: p.imageinfo && p.imageinfo[0] })).filter(x => x.i && /^audio\//.test(x.i.mime || '') && /^https:/.test(x.i.url || '')).map(x => {
      const ar = x.i.extmetadata && x.i.extmetadata.Artist && x.i.extmetadata.Artist.value;
      return { type: 'jm', id: 'wc:' + x.p.pageid, name: x.p.title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' '), artist: (ar ? String(ar).replace(/<[^>]*>/g, '').trim().slice(0, 60) : '') || 'Wikimedia Commons', url: x.i.url };
    });
  },
  async sm(q) { // SomaFM: no key, 30+ hand-made listener-supported radio channels (ambient, lofi, indie, jazz...)
    const j = await J('https://somafm.com/channels.json');
    const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 1);
    return (j.channels || []).filter(c => { const h = (c.title + ' ' + c.description + ' ' + c.genre).toLowerCase(); return !words.length || words.some(w => h.includes(w)); })
      .slice(0, 15).map(c => ({ type: 'jm', id: 'sm:' + c.id, name: 'SomaFM · ' + c.title, artist: '📻 ' + String(c.genre || 'Radio').split('|').join(', ').slice(0, 40), thumb: c.image, url: 'https://ice1.somafm.com/' + c.id + '-128-mp3' }));
  },
  rd(q) { return rbSearch({ name: q }); }, // Radio Browser: no key, live radio stations from all over the world
  async ri(q) { // Indian radio stations (Radio Browser, country IN): by name, then by genre/language tag
    const r = await rbSearch({ name: q, countrycode: 'IN' });
    return r.length ? r : rbSearch({ tag: q.toLowerCase().replace(/\s+/g, ''), countrycode: 'IN' });
  },
  rt(q) { return rbSearch({ tag: q.toLowerCase().replace(/\s+/g, ''), tagExact: 'false' }); }, // Radio by genre / mood tag (jazz, lofi, bollywood, rock...)
  cm(q) { return iaSearch(q, ' AND collection:audio_music'); }, // Community Music: independent artists' free uploads (Internet Archive)
  wm(q) { return iaSearch(q, ' AND collection:audio_foreign'); }, // World music in many languages (Internet Archive)
  rl(q) { return iaSearch(q, ' AND collection:audio_religion'); }, // Spiritual, devotional and religious audio (Internet Archive)
  op(q) { return iaSearch(q, ' AND collection:opensource_audio'); }, // Open Source Audio: music, samples and field recordings (Internet Archive)
  rc(q) { return rbSearch({ country: q, countryExact: 'false' }); }, // Radio by country name (India, Pakistan, Brazil...)
  rn(q) { return rbSearch({ language: q.toLowerCase(), languageExact: 'false' }); }, // Radio by language (hindi, punjabi, spanish...)
  rx(q) { return rbSearch(/^(top|popular|best|trending|all)?$/i.test(q.trim()) ? {} : { tag: q.toLowerCase().replace(/\s+/g, '') }); }, // Most-listened radio stations right now
  ps(q) { return iaSearch(q, ' AND collection:audio_bookspoetry'); }, // Poetry, spoken word and readings (Internet Archive)
  ot(q) { return iaSearch(q, ' AND (collection:oldtimeradio OR collection:radioprograms)'); }, // Old-time radio shows and radio programmes (Internet Archive)
  ip(q) { return iaSearch(q, ' AND collection:audio_podcast'); }, // Podcasts hosted on the Internet Archive
  nl(q) { return iaSearch(q, ' AND collection:netlabels'); }, // Netlabels: free-to-download indie and electronic releases (Internet Archive)
  ol(q) { return iaSearch(q, ' AND (collection:78rpm OR collection:georgeblood)'); }, // Old and vintage records (78 rpm, Internet Archive)
  ab(q) { return iaSearch(q, ' AND collection:librivoxaudio'); }, // Free audiobooks (LibriVox on Internet Archive)
  async rg(q) { // Radio Garden: no key (unofficial API), stations around the globe
    const j = await J('https://radio.garden/api/search?q=' + encodeURIComponent(q));
    return (((j.hits && j.hits.hits) || []).map(h => h._source).filter(x => x && x.type === 'channel' && x.url)).slice(0, 15).map(x => { const id = String(x.url).split('/').pop(); return { type: 'jm', id: 'rg:' + id, name: x.title || 'Station', artist: '📻 ' + (x.subtitle || 'Radio Garden'), url: 'https://radio.garden/api/ara/content/listen/' + id + '/channel.mp3' }; });
  },
  async cc(q) { // ccMixter: no key, remixes and tracks released under Creative Commons licences
    const j = await J('https://ccmixter.org/api/query?' + new URLSearchParams({ f: 'json', limit: '15', sort: 'rank', search: q }));
    return (Array.isArray(j) ? j : []).map(t => {
      const f = (t.files || []).find(x => /\.mp3$/i.test(x.download_url || ''));
      return f ? { type: 'jm', id: 'cc:' + t.upload_id, name: t.upload_name || 'Untitled', artist: t.user_real_name || t.user_name || 'ccMixter', url: String(f.download_url).replace(/^http:/, 'https:') } : null;
    }).filter(Boolean);
  },
  async fs(q) { // Freesound (free key): FREESOUND_API_KEY. Full-length Creative Commons recordings, loops and ambience
    const k = process.env.FREESOUND_API_KEY;
    if (!k) throw new Error('FREESOUND_API_KEY not set');
    const j = await J('https://freesound.org/apiv2/search/text/?' + new URLSearchParams({ query: q, page_size: '15', filter: 'duration:[30 TO *]', fields: 'id,name,username,previews,images', token: k }));
    return (j.results || []).filter(t => t.previews && /^https:/.test(t.previews['preview-hq-mp3'] || '')).map(t => ({ type: 'jm', id: 'fs:' + t.id, name: String(t.name || 'Sound').replace(/\.[a-z0-9]{2,4}$/i, ''), artist: t.username || 'Freesound', thumb: t.images && t.images.spectral_m, url: t.previews['preview-hq-mp3'] }));
  },
  async np(q) { // Napster (free key): NAPSTER_API_KEY. Mainstream catalogue, 30-second previews
    const k = process.env.NAPSTER_API_KEY;
    if (!k) throw new Error('NAPSTER_API_KEY not set');
    const j = await J('https://api.napster.com/v2.2/search?' + new URLSearchParams({ apikey: k, query: q, type: 'track', per_type_limit: '15' }));
    return ((j.search && j.search.data && j.search.data.tracks) || []).filter(t => /^https:/.test(t.previewURL || '')).map(t => ({ type: 'jm', id: 'np:' + t.id, name: t.name, artist: t.artistName + ' (preview)', thumb: t.albumId ? 'https://api.napster.com/imageserver/v2/albums/' + t.albumId + '/images/300x300.jpg' : undefined, url: t.previewURL }));
  },
  async pc(q) { // Podcasts: no key, iTunes podcast episodes (direct audio, HTTPS only)
    const j = await J('https://itunes.apple.com/search?media=podcast&entity=podcastEpisode&limit=25&term=' + encodeURIComponent(q));
    return (j.results || []).map(t => ({ t, u: String(t.episodeUrl || '').replace(/^http:/, 'https:') })).filter(x => /^https:/.test(x.u)).slice(0, 15).map(x => ({ type: 'jm', id: 'pc:' + x.t.trackId, name: x.t.trackName || 'Episode', artist: '🎙 ' + (x.t.collectionName || 'Podcast'), thumb: x.t.artworkUrl160 || x.t.artworkUrl600, url: x.u }));
  },
  async ht(q) { // hearthis.at: no key, DJ sets, mixes and producer tracks with MP3 streams
    const j = await J('https://api-v2.hearthis.at/search?' + new URLSearchParams({ t: q, count: '15', page: '1' }));
    return (Array.isArray(j) ? j : []).filter(t => /^https?:/.test(t.stream_url || '')).map(t => ({ type: 'jm', id: 'ht:' + t.id, name: t.title || 'Untitled', artist: (t.user && t.user.username) || 'hearthis.at', thumb: /^https:/.test(t.thumb || '') ? t.thumb : undefined, url: String(t.stream_url).replace(/^http:/, 'https:') }));
  },
  async cr(q) { // Curated stable radio stations (HTTPS Icecast/Shoutcast), matched by name, genre or mood
    const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 1);
    return CR.filter(c => !words.length || words.some(w => (c[0] + ' ' + c[1]).toLowerCase().includes(w))).map(c => ({ type: 'jm', id: 'cr:' + c[0].toLowerCase().replace(/\W+/g, '-'), name: c[0], artist: '📻 ' + c[1], url: c[2] }));
  },
  async ym(q) { // YouTube Music: searches YouTube restricted to music category (videoCategoryId=10), returns embeds
    // Uses the same YouTube Data API key as the main player (YOUTUBE_API_KEY)
    const k = process.env.YOUTUBE_API_KEY;
    if (!k) throw new Error('YOUTUBE_API_KEY not set');
    const j = await J('https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({ part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: '15', key: k, q }));
    return (j.items || []).map(it => ({ type: 'yt', vid: it.id.videoId, name: String(it.snippet.title).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'"), artist: it.snippet.channelTitle, thumb: 'https://i.ytimg.com/vi/' + it.id.videoId + '/mqdefault.jpg' }));
  },
  async sc(q) { // SoundCloud: no key needed, uses public widget search API
    const j = await J('https://api-widget.soundcloud.com/search?q=' + encodeURIComponent(q) + '&limit=15&client_id=YCABpS7autjM6cTuaEMFMg3fIpQMjqG5');
    return (j.collection || []).filter(t => t.kind === 'track' && t.streamable).slice(0,15).map(t => emb('SoundCloud', 'sc:' + t.id, 'https://w.soundcloud.com/player/?auto_play=true&hide_related=true&show_comments=false&show_user=true&show_reposts=false&visual=true&url=' + encodeURIComponent(t.permalink_url), 166, t.title, t.user && t.user.username, t.artwork_url ? t.artwork_url.replace('-large','-t300x300') : undefined));
  },
  async ji(q) { // JioSaavn: unofficial API (saavn.dev), free, no key needed, full songs
    const j = await J('https://saavn.dev/api/search/songs?limit=15&query=' + encodeURIComponent(q));
    return ((j.data && j.data.results) || []).filter(t => t.downloadUrl && t.downloadUrl.length).map(t => {
      const url = (t.downloadUrl.find(d => d.quality === '320kbps') || t.downloadUrl[t.downloadUrl.length - 1] || {}).link;
      const thumb = t.image && t.image.find(x => x.quality === '500x500');
      return url ? { type: 'jm', id: 'ji:' + t.id, name: t.name || 'Untitled', artist: (t.artists && t.artists.primary && t.artists.primary.map(a => a.name).join(', ')) || 'JioSaavn', thumb: thumb ? thumb.link : undefined, url, dl: url } : null;
    }).filter(Boolean);
  },
  async ga(q) { // Gaana: unofficial public search API (no key), 30s previews
    const j = await J('https://gaana.com/apiv2?type=search&keyword=' + encodeURIComponent(q) + '&limit=15&platform=web');
    return ((j.tracks && j.tracks.count) ? (j.tracks.track || []) : []).filter(t => t.stream_url || t.atw).map(t => {
      const url = t.stream_url || ('https://gaana.com/song/' + (t.seokey || t.title));
      const thumb = (t.atw || '').replace('{fn}','500').replace('{size}','500');
      return emb('Gaana', 'ga:' + (t.track_id || t.seokey), 'https://gaana.com/embed/song/' + (t.seokey || ''), 180, t.title || 'Track', t.artist || 'Gaana', thumb || undefined);
    }).filter(Boolean);
  },
  async bc(q) { // Bandcamp: free streaming previews, no key — uses Bandcamp search API
    const html = await (await fetch('https://bandcamp.com/search?q=' + encodeURIComponent(q) + '&item_type=t')).text();
    const matches = [...html.matchAll(/<li[^>]*class="[^"]*searchresult track[^"]*"[^>]*>([\s\S]*?)<\/li>/g)];
    const items = [];
    for (const m of matches.slice(0, 15)) {
      const block = m[1];
      const url = (block.match(/href="(https:\/\/[^"]+\.bandcamp\.com\/track\/[^"]+)"/) || [])[1];
      const name = (block.match(/<div class="heading">[\s\S]*?<a[^>]*>([^<]+)<\/a>/) || [])[1];
      const artist = (block.match(/<div class="subhead">[\s\S]*?by ([^<\n]+)/) || [])[1];
      const thumb = (block.match(/src="(https:\/\/f4\.bcbits\.com\/img\/[^"]+)"/) || [])[1];
      if (url && name) items.push(emb('Bandcamp', 'bc:' + encodeURIComponent(url), 'https://bandcamp.com/EmbeddedPlayer/track=' + url.split('/').pop() + '/size=small/bgcol=333333/linkcol=ffffff/minimal=true/transparent=true/', 100, name.trim(), (artist || '').trim(), thumb));
    }
    return items;
  },
  async ti(q) { // Tidal: no key needed — uses public oEmbed + search embed
    const j = await J('https://listen.tidal.com/v1/search?limit=15&query=' + encodeURIComponent(q) + '&types=TRACKS&countryCode=US&token=CzET4vdadNUFhnOMCCsJ');
    return ((j.tracks && j.tracks.items) || []).filter(t => t.id).slice(0, 15).map(t => emb('Tidal', 'ti:' + t.id, 'https://embed.tidal.com/tracks/' + t.id + '?layout=gridify', 96, t.title, t.artists && t.artists.map(a => a.name).join(', '), t.album && t.album.cover ? 'https://resources.tidal.com/images/' + t.album.cover.replace(/-/g, '/') + '/640x640.jpg' : undefined));
  },
  async vk(q) { // VK Music: no key needed, embeds via VK video player
    const j = await J('https://api.vk.com/method/audio.search?q=' + encodeURIComponent(q) + '&count=15&v=5.131&access_token=');
    return ((j.response && j.response.items) || []).filter(t => t.url).slice(0, 15).map(t => ({ type: 'jm', id: 'vk:' + t.id, name: t.title || 'Track', artist: t.artist || 'VK Music', url: t.url }));
  },
  async sp(q) { // Spotify Web API: SPOTIFY_CLIENT_ID + SPOTIFY_CLIENT_SECRET
    const id = process.env.SPOTIFY_CLIENT_ID, sec = process.env.SPOTIFY_CLIENT_SECRET;
    if (!id || !sec) throw new Error('SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET not set');
    const tk = await J('https://accounts.spotify.com/api/token', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(id + ':' + sec).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' });
    const j = await J('https://api.spotify.com/v1/search?type=track&limit=15&q=' + encodeURIComponent(q), { headers: { Authorization: 'Bearer ' + tk.access_token } });
    return j.tracks.items.map(t => emb('Spotify', 'sp:' + t.id, 'https://open.spotify.com/embed/track/' + t.id, 152, t.name, t.artists.map(a => a.name).join(', '), t.album.images[1] && t.album.images[1].url));
  },
};
const DLOK = new Set(['ia', 'lm', 'nl', 'ol', 'ab', 'cm', 'wm', 'rl', 'op', 'ps', 'ot', 'ip', 'ov', 'wc', 'cc', 'fs', 'ht', 'pc', 'ji']); // sources whose files are free to download (radio streams are not)
module.exports = async (req, res) => {
  const { src, q } = req.query;
  if (!SRC[src] || !q) return res.status(400).json({ error: 'Bad request' });
  try {
    const items = await SRC[src](String(q).slice(0, 100));
    if (DLOK.has(src)) items.forEach(t => { if (t.type === 'jm' && !t.dl) t.dl = t.url; }); // free / Creative Commons files the user may save
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=900'); // edge cache + instant stale answer while it refreshes
    res.json(items);
  } catch (e) {
    res.status(502).json({ error: e.message || 'Source failed' });
  }
};
