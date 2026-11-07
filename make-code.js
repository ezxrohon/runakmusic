// Usage: ACTIVATION_SECRET=yoursecret node make-code.js   -> prints one activation code to send to a buyer
const c = require('crypto'), s = process.env.ACTIVATION_SECRET;
if (!s) { console.log('Set ACTIVATION_SECRET first (same value as in Vercel).'); process.exit(1); }
const id = c.randomBytes(3).toString('hex').toUpperCase();
console.log('RM-' + id + '-' + c.createHmac('sha256', s).update(id).digest('hex').slice(0, 8).toUpperCase());
