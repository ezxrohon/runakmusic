// Public client config: optional Google sign-in, and the UPI/FamPay payment details shown in the Premium window.
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 's-maxage=3600');
  res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || '', upiId: process.env.UPI_ID || '', contact: process.env.PAY_CONTACT || '' });
};
