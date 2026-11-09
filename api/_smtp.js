// Minimal SMTP-over-TLS sender (no packages). Used for Gmail: smtp.gmail.com:465 with an App Password.
const tls = require('tls');
module.exports = o => new Promise((ok, no) => {
  const s = tls.connect({ host: o.host || 'smtp.gmail.com', port: o.port || 465, rejectUnauthorized: !o.insecure });
  const b64 = x => Buffer.from(x).toString('base64'), clean = x => String(x).replace(/[\r\n<>]/g, '');
  const to = clean(o.to), user = clean(o.user);
  const body = ['From: ' + clean(o.fromName || 'RUNAK MUSIC') + ' <' + user + '>', 'To: ' + to, 'Subject: =?UTF-8?B?' + b64(o.subject) + '?=', 'MIME-Version: 1.0', 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', (b64(o.html).match(/.{1,76}/g) || []).join('\r\n')].join('\r\n');
  const w = l => s.write(l + '\r\n');
  let buf = '', step = 0, done = false;
  const fin = e => { if (done) return; done = true; try { s.end(); } catch (x) {} e ? no(e) : ok(); };
  const flow = [['220', () => w('EHLO runak')], ['250', () => w('AUTH LOGIN')], ['334', () => w(b64(user))], ['334', () => w(b64(o.pass))], ['235', () => w('MAIL FROM:<' + user + '>')], ['250', () => w('RCPT TO:<' + to + '>')], ['250', () => w('DATA')], ['354', () => w(body.replace(/^\./gm, '..') + '\r\n.')], ['250', () => { w('QUIT'); fin(); }]];
  s.setTimeout(15000, () => fin(new Error('Email server timed out')));
  s.on('error', fin);
  s.on('data', d => {
    buf += d.toString(); let i;
    while ((i = buf.indexOf('\r\n')) > -1) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (/^\d{3}-/.test(line) || done) continue; // part of a multi-line reply
      const f = flow[step]; if (!f || line.slice(0, 3) !== f[0]) return fin(new Error('Email server said: ' + line.slice(0, 80)));
      step++; f[1]();
    }
  });
});
