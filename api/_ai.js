// RUNAK AI assistant. POST /api/ai  { messages:[{role,content}], now:"song by artist" }  ->  { reply }
// Uses the first provider that has a key set; with no key at all it falls back to a free keyless service.
// Env (any ONE is enough): ANTHROPIC_API_KEY | GROQ_API_KEY | GEMINI_API_KEY | OPENAI_API_KEY   (AI_MODEL optional)
const SYSTEM = 'You are RUNAK AI, a friendly robot music assistant inside the RUNAK MUSIC app. Help users find songs, recommend music, explain music facts and chat about music. Reply in the user\'s language (Hindi/Hinglish is fine). Keep replies short (2-3 sentences). When the user asks to play/find/search a song or artist, end your reply with a new line exactly like: SEARCH:song name by artist. Only if the user names a specific music source, add one more line after it: SRC:youtube|jamendo|deezer|audius|spotify|apple music|mixcloud|dailymotion|openverse|archive|wikimedia|somafm|ccmixter|freesound|napster|concerts|podcast|hearthis|stations|indian radio|genre radio|netlabels|old records|audiobooks|country radio|language radio|top radio|poetry|old time radio|archive podcasts|community music|world music|spiritual|open audio|radio garden|radio (community music, world music, spiritual (devotional) and open audio = free downloadable Internet Archive collections; the user can also say "download <song>" to find a free downloadable version, indian radio = Indian stations, genre radio = stations by genre, netlabels = free indie/electronic releases, old records = vintage 78rpm, audiobooks = free LibriVox books, concerts = live concert recordings, podcast = podcast episodes, hearthis = DJ mixes, stations = curated radio like NTS/KEXP/Radio Paradise, somafm = curated radio channels, wikimedia = free-licensed recordings, radio = live radio stations, archive = Internet Archive concerts and rare audio, openverse = free Creative Commons music). The player itself understands typed commands such as pause, next, volume 50, sleep 30, shuffle, like, queue, similar, mood names (chill, romantic, party, workout, focus) and "radio lofi"; if the user seems to want one of those, tell them the short command to type. You can also do mood or occasion recommendations by suggesting 3-5 specific songs.';

const clean = (msgs) => {
  const out = [];
  for (const m of Array.isArray(msgs) ? msgs.slice(-10) : []) {
    const role = m && m.role === 'assistant' ? 'assistant' : 'user';
    const content = String((m && m.content) || '').slice(0, 1500).trim();
    if (!content) continue;
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += '\n' + content;
    else out.push({ role, content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
};

const post = async (url, headers, body, ms = 20000) => {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && (j.error.message || j.error)) || ('HTTP ' + r.status));
    return j;
  } finally { clearTimeout(t); }
};

const openaiStyle = async (url, key, model, system, msgs) => {
  const j = await post(url, key ? { Authorization: 'Bearer ' + key } : {}, {
    model, max_tokens: 300, temperature: 0.7,
    messages: [{ role: 'system', content: system }, ...msgs]
  });
  return j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
};

const providers = [
  ['ANTHROPIC_API_KEY', async (k, system, msgs) => {
    const j = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': k, 'anthropic-version': '2023-06-01' },
      { model: process.env.AI_MODEL || 'claude-haiku-5-5', max_tokens: 300, system, messages: msgs });
    return j.content && j.content.map((c) => c.text || '').join('').trim();
  }],
  ['GROQ_API_KEY', (k, system, msgs) => openaiStyle('https://api.groq.com/openai/v1/chat/completions', k, process.env.AI_MODEL || 'llama-3.1-8b-instant', system, msgs)],
  ['GEMINI_API_KEY', async (k, system, msgs) => {
    const j = await post('https://generativelanguage.googleapis.com/v1beta/models/' + (process.env.AI_MODEL || 'gemini-2.0-flash') + ':generateContent?key=' + encodeURIComponent(k), {}, {
      systemInstruction: { parts: [{ text: system }] },
      contents: msgs.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: 300 }
    });
    const p = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    return p && p.map((x) => x.text || '').join('').trim();
  }],
  ['OPENAI_API_KEY', (k, system, msgs) => openaiStyle('https://api.openai.com/v1/chat/completions', k, process.env.AI_MODEL || 'gpt-4o-mini', system, msgs)],
];

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const msgs = clean(body.messages);
  if (!msgs.length) return res.status(400).json({ error: 'No message' });
  const now = String(body.now || '').slice(0, 200);
  const system = SYSTEM + (now ? ' The user is currently playing: ' + now + '.' : ' Nothing is playing right now.');

  let lastErr = 'no provider';
  for (const [env, fn] of providers) {
    const key = process.env[env];
    if (!key) continue;
    try { const reply = await fn(key, system, msgs); if (reply) return res.json({ reply: reply.trim() }); } catch (e) { lastErr = e.message; }
  }
  // Keyless fallback (free community endpoint, no signup)
  try {
    const reply = await openaiStyle('https://text.pollinations.ai/openai', '', 'openai-fast', system, msgs);
    if (reply) return res.json({ reply: reply.trim() });
  } catch (e) { lastErr = e.message; }
  res.status(502).json({ error: 'AI unavailable: ' + lastErr });
};
