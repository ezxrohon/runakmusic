/* RUNAK UPI QR card maker (browser). Draws a styled, scannable UPI QR (rounded modules, rounded finder squares, logo in the middle),
   like the userbot's .upiqr command. Uses the qrcode-generator library from cdnjs.
   Optional artwork: put your card at /assets/upi_qr_template.png (same layout as the userbot template: QR panel around
   (276,430)-(905,1022), QR centre (592,724), Telegram-style logo at (588,720)); without it a default RUNAK card is drawn. */
(function () {
  var LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  var TEMPLATE = '/assets/upi_qr_template.png';
  var T = { clear: [276, 430, 905, 1022], cx: 592, cy: 724, size: 584, logo: [588, 720, 100] }; // template geometry (from the userbot plugin)
  var EYE = [0.6, 0.4, 0.3]; // finder-square corner radius, in modules

  function lib() {
    return new Promise(function (ok) {
      if (window.qrcode) return ok(true);
      var s = document.createElement('script'); s.src = LIB;
      s.onload = function () { ok(!!window.qrcode); }; s.onerror = function () { ok(false); };
      document.head.appendChild(s);
    });
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill(); }
  function template() {
    return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = TEMPLATE; });
  }
  // Draw the QR (matrix q) into square [x,y,size]; logo(ctx,cx,cy,diameter) paints the centre logo.
  function drawQR(c, q, x, y, size, logo) {
    var n = q.getModuleCount(), b = size / n;
    function eye(r, k) { return (r < 8 && k < 8) || (r < 8 && k >= n - 8) || (r >= n - 8 && k < 8); }
    function dark(r, k) { return r >= 0 && k >= 0 && r < n && k < n && !eye(r, k) && q.isDark(r, k); }
    c.fillStyle = '#fff'; c.fillRect(x, y, size, size); c.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) {
      if (!dark(r, k)) continue;
      var px = x + k * b, py = y + r * b;
      rr(c, px, py, b, b, b * 0.38);
      if (dark(r, k + 1)) c.fillRect(px + b * 0.4, py, b * 1.2, b); // join neighbours into soft blobs
      if (dark(r + 1, k)) c.fillRect(px, py + b * 0.4, b, b * 1.2);
    }
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (p) {
      var ex = x + p[1] * b, ey = y + p[0] * b;
      c.fillStyle = '#000'; rr(c, ex, ey, 7 * b, 7 * b, EYE[0] * b);
      c.fillStyle = '#fff'; rr(c, ex + b, ey + b, 5 * b, 5 * b, EYE[1] * b);
      c.fillStyle = '#000'; rr(c, ex + 2 * b, ey + 2 * b, 3 * b, 3 * b, EYE[2] * b);
    });
    var d = size * 0.22; c.fillStyle = '#fff'; c.beginPath(); c.arc(x + size / 2, y + size / 2, d / 2 + b, 0, 6.2832); c.fill();
    logo(c, x + size / 2, y + size / 2, d);
  }
  function defaultLogo(c, cx, cy, d) {
    c.fillStyle = '#0b0a0f'; c.beginPath(); c.arc(cx, cy, d / 2, 0, 6.2832); c.fill();
    c.fillStyle = '#7df9ff'; c.font = 'bold ' + Math.round(d * 0.62) + 'px Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('♫', cx, cy + d * 0.04);
  }
  function uri(o) {
    return 'upi://pay?pa=' + encodeURIComponent(o.upi) + '&pn=' + encodeURIComponent(o.name || 'RUNAK MUSIC') + (o.amount ? '&am=' + encodeURIComponent(o.amount) : '') + '&cu=INR' + (o.note ? '&tn=' + encodeURIComponent(o.note) : '');
  }
  async function build(o) {
    if (!(await lib())) throw new Error('QR library did not load');
    var q = window.qrcode(0, 'H'); q.addData(uri(o)); q.make();
    var tpl = await template(), cv = document.createElement('canvas'), c = cv.getContext('2d');
    if (tpl) { // same recipe as the userbot: keep the template's own logo, wipe the old panel, draw the new QR
      cv.width = tpl.width; cv.height = tpl.height; c.drawImage(tpl, 0, 0);
      var lg = document.createElement('canvas'); lg.width = lg.height = 2 * T.logo[2];
      lg.getContext('2d').drawImage(tpl, T.logo[0] - T.logo[2], T.logo[1] - T.logo[2], lg.width, lg.height, 0, 0, lg.width, lg.height);
      c.fillStyle = '#fff'; c.fillRect(T.clear[0], T.clear[1], T.clear[2] - T.clear[0], T.clear[3] - T.clear[1]);
      drawQR(c, q, T.cx - T.size / 2, T.cy - T.size / 2, T.size, function (cc, cx, cy, d) {
        cc.save(); cc.beginPath(); cc.arc(cx, cy, d / 2, 0, 6.2832); cc.clip(); cc.drawImage(lg, cx - d / 2, cy - d / 2, d, d); cc.restore();
      });
      return cv;
    }
    cv.width = 900; cv.height = 1120;
    var g = c.createLinearGradient(0, 0, 0, 1120); g.addColorStop(0, '#1d1a26'); g.addColorStop(1, '#08080b'); c.fillStyle = g; c.fillRect(0, 0, 900, 1120);
    c.strokeStyle = '#00e5ff'; c.lineWidth = 4; c.strokeRect(22, 22, 856, 1076);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.save(); c.font = 'italic 900 70px Arial,sans-serif'; c.fillStyle = '#f0c7ff'; c.shadowColor = '#d000ff'; c.shadowBlur = 18; c.fillText('♫ RUNAK MUSIC', 450, 130); c.restore();
    c.font = '28px Arial,sans-serif'; c.fillStyle = '#8aa0b8'; c.fillText('Scan & pay with any UPI app', 450, 190);
    c.fillStyle = '#fff'; rr(c, 150, 230, 600, 600, 36);
    drawQR(c, q, 190, 270, 520, defaultLogo);
    c.fillStyle = '#7df9ff'; c.font = 'bold 92px Arial,sans-serif'; if (o.amount) c.fillText('₹' + o.amount, 450, 940);
    c.fillStyle = '#eaf6ff'; c.font = '30px Arial,sans-serif'; c.fillText(o.label || '', 450, 995);
    c.fillStyle = '#8aa0b8'; c.font = '26px Arial,sans-serif'; c.fillText('Pay to: ' + o.upi, 450, 1050);
    return cv;
  }
  // RunakQR.show(element, {upi, amount, label, note, name})
  async function show(el, o) {
    el.textContent = 'Making QR…';
    try {
      var cv = await build(o);
      cv.style.cssText = 'max-width:100%;height:auto;border-radius:14px;display:block;margin:8px auto';
      var a = document.createElement('a'); a.textContent = 'Save QR image'; a.download = 'runak-upi-qr.png'; a.href = cv.toDataURL('image/png');
      a.style.cssText = 'color:#00e5ff;font-size:13px'; el.textContent = ''; el.appendChild(cv); el.appendChild(a);
    } catch (e) { el.textContent = 'Could not make the QR. Use the Pay button or the UPI ID instead.'; }
  }
  window.RunakQR = { show: show, build: build, uri: uri };
})();
