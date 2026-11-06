// Public client config. GOOGLE_CLIENT_ID enables "Sign in with Google" (optional).
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 's-maxage=3600');
  res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || '' });
};
