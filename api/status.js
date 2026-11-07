// Reports which environment variables are configured (never returns the values).
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    youtube: !!process.env.YOUTUBE_API_KEY,
    jamendo: !!process.env.JAMENDO_CLIENT_ID,
    google: !!process.env.GOOGLE_CLIENT_ID,
    db: !!process.env.FIREBASE_SERVICE_ACCOUNT,
    pay: !!(process.env.UPI_ID && process.env.ACTIVATION_SECRET),
    spotify: !!(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET),
  });
};
