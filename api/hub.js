// ONE serverless function that serves many small endpoints (Vercel Hobby allows only 12 functions).
// vercel.json rewrites /api/<name> to /api/hub?fn=<name>. The handlers live in api/ as _name.js files (files starting with _ are not deployed as functions).
const H = {
  jamendo: require('./_jamendo'), yt: require('./_yt'), search: require('./_search'), embed: require('./_embed'),
  status: require('./_status'), config: require('./_config'), keygen: require('./_keygen'), mykey: require('./_mykey'),
  orders: require('./_orders'), cleanup: require('./_cleanup'), ai: require('./_ai'), rooms: require('./_rooms')
};
module.exports = (req, res) => {
  const f = Object.prototype.hasOwnProperty.call(H, String(req.query.fn || '')) && H[req.query.fn];
  if (!f) return res.status(404).json({ error: 'Not found' });
  return f(req, res);
};
