// Reports which environment variables are configured (never returns the values).
let AN = { at: 0, v: null };
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (process.env.FIREBASE_SERVICE_ACCOUNT && Date.now() - AN.at > 30000) { // owner announcement, cached 30 s
    try { const d = await require('./_db').get('settings/announce'); AN = { at: Date.now(), v: d && d.on && d.text ? { text: d.text, kind: d.kind || 'info' } : null }; } catch (e) { AN.at = Date.now() - 20000; }
  }
  res.json({
    announce: AN.v,
    youtube: !!process.env.YOUTUBE_API_KEY,
    jamendo: !!process.env.JAMENDO_CLIENT_ID,
    google: !!process.env.GOOGLE_CLIENT_ID,
    db: !!process.env.FIREBASE_SERVICE_ACCOUNT,
    pay: !!(process.env.UPI_ID && process.env.ACTIVATION_SECRET),
    ai: !!(process.env.ANTHROPIC_API_KEY || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
    spotify: !!(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET),
    freesound: !!process.env.FREESOUND_API_KEY,
    napster: !!process.env.NAPSTER_API_KEY,
  });
};
