/* RUNAK MUSIC · Pro upgrade pack
   Queue Manager · Smart Autoplay · A–B Loop · Command Palette (Ctrl/⌘+K) · Live equalizer bars · Offline banner
   Self-contained: loads after index.html, never throws into the main app. */
(function () {
  'use strict';
  var d = document;
  function $(s, r) { return (r || d).querySelector(s); }
  function g(id) { return d.getElementById(id); }
  function safe(fn) { return function () { try { return fn.apply(this, arguments); } catch (e) { try { console.warn('[pro]', e); } catch (_) {} } }; }
  function E(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pref(k, def) { try { var v = localStorage.getItem('rm_pro_' + k); return v === null ? def : v; } catch (e) { return def; } }
  function setPref(k, v) { try { localStorage.setItem('rm_pro_' + k, v); } catch (e) {} }
  function say(m) { try { toast(m); } catch (e) {} }
  function fmtT(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
  function ready() { return typeof songs !== 'undefined' && typeof play === 'function' && typeof L !== 'undefined'; }
  function curSong() { try { return songs[index] || null; } catch (e) { return null; } }
  function isPlaying() {
    try {
      var s = curSong(); if (!s || s.type === 'embed') return false;
      if (s.type === 'yt') return !!(ytReady && ytp && ytp.getPlayerState && ytp.getPlayerState() === 1);
      return !audio.paused;
    } catch (e) { return false; }
  }
  function curTime() {
    try { var s = curSong(); if (s && s.type === 'yt') return ytReady && ytp.getCurrentTime ? ytp.getCurrentTime() : 0; return audio.currentTime || 0; } catch (e) { return 0; }
  }
  function seekSec(t) {
    try { var s = curSong(); if (s && s.type === 'yt') { if (ytReady) ytp.seekTo(t, true); } else audio.currentTime = t; } catch (e) {}
  }
  function persist() { try { save(); } catch (e) {} try { render(); } catch (e) {} try { queue(); } catch (e) {} }

  /* ---------------- styles ---------------- */
  var css = '' +
    '.pro-ov{position:fixed;inset:0;z-index:99990;background:rgba(5,1,12,.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:none;align-items:flex-end;justify-content:center}' +
    '.pro-ov.on{display:flex}' +
    '.pro-sheet{width:min(560px,100%);max-height:86vh;display:flex;flex-direction:column;background:linear-gradient(180deg,#1b0a35,#0d0419);border:1px solid var(--stroke,#c475ff61);border-radius:22px 22px 0 0;box-shadow:0 -10px 50px rgba(160,32,255,.35);animation:proUp .22s ease-out}' +
    '@media(min-width:700px){.pro-ov{align-items:center}.pro-sheet{border-radius:22px;max-height:78vh}}' +
    '@keyframes proUp{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}' +
    '.pro-h{display:flex;align-items:center;gap:10px;padding:14px 16px 8px}.pro-h b{font-size:16px;flex:1}.pro-x{border:0;background:#ffffff14;width:32px;height:32px;border-radius:50%;font-size:15px}' +
    '.pro-tools{display:flex;gap:7px;flex-wrap:wrap;padding:0 16px 10px}' +
    '.pro-b{border:1px solid #8d39c8aa;background:#2a1450;border-radius:16px;padding:7px 12px;font-size:12px;color:#f2e6ff}.pro-b:active{transform:scale(.96)}.pro-b.on{background:linear-gradient(135deg,#a020ff,#e44cff);border-color:transparent}' +
    '.pro-list{overflow:auto;padding:2px 10px 14px;-webkit-overflow-scrolling:touch}' +
    '.pro-row{display:flex;align-items:center;gap:9px;padding:7px 8px;border-radius:14px}.pro-row:hover{background:#ffffff0d}.pro-row.now{background:linear-gradient(90deg,#a020ff33,#e44cff1a);outline:1px solid #e44cff55}' +
    '.pro-row img{width:42px;height:42px;border-radius:10px;object-fit:cover;flex:none}' +
    '.pro-t{flex:1;min-width:0;cursor:pointer}.pro-t b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pro-t small{display:block;color:var(--muted,#c5b2db);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.pro-ic{border:0;background:#ffffff12;width:30px;height:30px;border-radius:50%;font-size:13px;flex:none;color:#fff}.pro-ic:active{transform:scale(.9)}.pro-ic[disabled]{opacity:.25}' +
    '.pro-foot{padding:8px 16px 14px;font-size:11px;color:var(--muted,#c5b2db);border-top:1px solid #ffffff12}' +
    '.pro-pal{width:min(560px,94vw);margin:12vh auto auto;border-radius:20px;background:linear-gradient(180deg,#1b0a35,#0d0419);border:1px solid var(--stroke,#c475ff61);box-shadow:0 20px 70px rgba(160,32,255,.4);overflow:hidden;animation:proUp .18s ease-out}' +
    '.pro-ov.pal{align-items:flex-start}' +
    '.pro-pal input{width:100%;border:0;outline:0;background:transparent;color:#fff;padding:16px 18px;font-size:16px;border-bottom:1px solid #ffffff1a}' +
    '.pro-res{max-height:52vh;overflow:auto;padding:6px}' +
    '.pro-it{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;cursor:pointer;font-size:13px}.pro-it.sel,.pro-it:hover{background:linear-gradient(90deg,#a020ff44,#e44cff22)}.pro-it i{font-style:normal;width:22px;text-align:center}.pro-it small{margin-left:auto;color:var(--muted,#c5b2db);font-size:11px}' +
    '.pro-sec{padding:8px 12px 2px;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#d65cff}' +
    '#proBars{display:none;align-items:flex-end;gap:2px;height:14px;margin-left:8px}#proBars.show{display:inline-flex}#proBars i{width:3px;border-radius:2px;background:linear-gradient(#e44cff,#a020ff);height:4px}' +
    '#proBars.play i{animation:proBar .9s ease-in-out infinite}#proBars.play i:nth-child(2){animation-delay:.18s}#proBars.play i:nth-child(3){animation-delay:.36s}#proBars.play i:nth-child(4){animation-delay:.09s}' +
    '@keyframes proBar{0%,100%{height:3px}50%{height:14px}}' +
    '@media(prefers-reduced-motion:reduce){#proBars.play i{animation:none;height:9px}}' +
    '#proAB{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 150px);z-index:9000;background:#2a1450ee;border:1px solid #e44cff88;border-radius:18px;padding:6px 12px;font-size:12px;display:none;gap:8px;align-items:center;backdrop-filter:blur(10px)}#proAB.on{display:flex}#proAB button{border:0;background:#ffffff1f;border-radius:50%;width:22px;height:22px;font-size:11px}' +
    '#proOff{position:fixed;top:0;left:0;right:0;z-index:99999;text-align:center;padding:7px 10px;font-size:12px;font-weight:700;background:linear-gradient(90deg,#b3123c,#e44cff);display:none}#proOff.on{display:block}#proOff.back{background:linear-gradient(90deg,#0f9d58,#34d399)}' +
    '#proQBtn{cursor:pointer}';
  var st = d.createElement('style'); st.textContent = css; d.head.appendChild(st);

  /* ---------------- Queue Manager ---------------- */
  var ov = d.createElement('div'); ov.className = 'pro-ov'; ov.id = 'proQ';
  ov.innerHTML = '<div class="pro-sheet" role="dialog" aria-label="Queue manager">' +
    '<div class="pro-h"><b>☰ Queue &amp; Library order</b><button class="pro-x" id="proQX" aria-label="Close">✕</button></div>' +
    '<div class="pro-tools">' +
    '<button class="pro-b" id="proQShuf">⤨ Shuffle upcoming</button>' +
    '<button class="pro-b" id="proQSave">💾 Save as playlist</button>' +
    '<button class="pro-b" id="proQUndo" style="display:none">↶ Undo remove</button>' +
    '<button class="pro-b" id="proQAuto"></button>' +
    '</div><div class="pro-list" id="proQL"></div>' +
    '<div class="pro-foot">Tap a song to play · ▲▼ reorder · ⏭ play next · ✕ remove from library</div></div>';
  var lastRemoved = null;
  function qOpen() { drawQ(); ov.classList.add('on'); var n = $('.pro-row.now', ov); if (n && n.scrollIntoView) try { n.scrollIntoView({ block: 'center' }); } catch (e) {} }
  function qClose() { ov.classList.remove('on'); }
  function coverOf(s, i) { try { return s.thumb || cover(i); } catch (e) { return s.thumb || '/assets/icon-192.png'; } }
  var drawQ = safe(function () {
    var cs = curSong(), h = '';
    if (!songs.length) h = '<div class="pro-row"><div class="pro-t"><b>Your library is empty</b><small>Search a song to add it</small></div></div>';
    songs.forEach(function (s, i) {
      var now = s === cs;
      h += '<div class="pro-row' + (now ? ' now' : '') + '" data-i="' + i + '">' +
        '<img loading="lazy" src="' + E(coverOf(s, i)) + '" alt="">' +
        '<div class="pro-t" data-a="play"><b>' + (now ? '▶ ' : '') + E(s.name) + '</b><small>' + E(s.artist) + '</small></div>' +
        '<button class="pro-ic" data-a="next" title="Play next"' + (now ? ' disabled' : '') + '>⏭</button>' +
        '<button class="pro-ic" data-a="up" title="Move up"' + (i === 0 ? ' disabled' : '') + '>▲</button>' +
        '<button class="pro-ic" data-a="down" title="Move down"' + (i === songs.length - 1 ? ' disabled' : '') + '>▼</button>' +
        '<button class="pro-ic" data-a="del" title="Remove"' + (now ? ' disabled' : '') + '>✕</button></div>';
    });
    $('#proQL', ov).innerHTML = h;
    var a = $('#proQAuto', ov); a.textContent = '♾ Autoplay: ' + (auto ? 'ON' : 'OFF'); a.classList.toggle('on', auto);
    $('#proQUndo', ov).style.display = lastRemoved ? '' : 'none';
  });
  function relocate(cs) { if (cs) { var n = songs.indexOf(cs); if (n >= 0) index = n; } }
  function move(from, to) {
    if (to < 0 || to >= songs.length || from === to) return;
    var cs = curSong(), it = songs.splice(from, 1)[0]; songs.splice(to, 0, it); relocate(cs); persist(); drawQ();
  }
  ov.addEventListener('click', safe(function (e) {
    if (e.target === ov) return qClose();
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var row = b.closest('.pro-row'), i = row ? +row.dataset.i : -1, a = b.dataset.a;
    if (a === 'play') { play(i); qClose(); }
    else if (a === 'up') move(i, i - 1);
    else if (a === 'down') move(i, i + 1);
    else if (a === 'next') { var tgt = index + 1; if (i < index) tgt = index; move(i, Math.min(tgt, songs.length - 1)); say('Will play next'); }
    else if (a === 'del') {
      var cs = curSong(); lastRemoved = { s: songs[i], at: i }; songs.splice(i, 1); relocate(cs); persist(); drawQ(); say('Removed · tap Undo to restore');
    }
  }));
  $('#proQX', ov).onclick = qClose;
  $('#proQUndo', ov).onclick = safe(function () {
    if (!lastRemoved) return; var cs = curSong(); songs.splice(Math.min(lastRemoved.at, songs.length), 0, lastRemoved.s); lastRemoved = null; relocate(cs); persist(); drawQ();
  });
  $('#proQShuf', ov).onclick = safe(function () {
    var start = Math.max(index + 1, 0), tail = songs.slice(start), cs = curSong();
    for (var i = tail.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = tail[i]; tail[i] = tail[j]; tail[j] = t; }
    Array.prototype.splice.apply(songs, [start, tail.length].concat(tail)); relocate(cs); persist(); drawQ(); say('Upcoming songs shuffled');
  });
  $('#proQSave', ov).onclick = safe(function () {
    var n = (prompt('Save the whole queue as a playlist named:', 'My queue') || '').trim(); if (!n) return;
    if (typeof pls === 'undefined') return;
    pls[n] = songs.map(function (s) { return sid(s); }); try { savePL(); drawPL(); } catch (e) {} say('Saved playlist “' + n + '”');
  });
  $('#proQAuto', ov).onclick = function () { setAuto(!auto); drawQ(); };
  d.body.appendChild(ov);

  /* ---------------- Smart Autoplay ---------------- */
  var auto = pref('auto', '1') === '1', fetching = false, lastSeed = '';
  function setAuto(v) { auto = !!v; setPref('auto', auto ? '1' : '0'); say('Autoplay ' + (auto ? 'ON · similar songs keep playing' : 'OFF')); syncBtns(); }
  function cleanSeed(s) { return String((s.artist || '') + ' ' + (s.name || '')).replace(/\(.*?\)|\[.*?\]|official|video|audio|lyrics?|ft\.?.*|feat\.?.*|hd|4k/gi, ' ').replace(/\s+/g, ' ').trim(); }
  var autoFill = safe(function () {
    if (!auto || fetching || !songs.length) return;
    var s = curSong(); if (!s || s.type === 'embed') return;
    if (index < songs.length - 2) return;                      // only when the queue is about to end
    if (typeof repeat !== 'undefined' && repeat) return;
    var seed = cleanSeed(s); if (!seed || seed === lastSeed) return;
    lastSeed = seed; fetching = true;
    var order = []; try { order = ordr().slice(); } catch (e) {}
    var fns = { yt: typeof ytS === 'function' && ytS, jm: typeof jmS === 'function' && jmS };
    (function tryNext(k) {
      if (k >= order.length || k > 3) { fetching = false; return; }
      var m = order[k], fn = fns[m] || (typeof xS === 'function' && function (q) { return xS(m, q); });
      if (!fn) return tryNext(k + 1);
      Promise.resolve().then(function () { return fn(seed); }).then(function (r) {
        r = (r || []).filter(function (x) { return x && x.type !== 'embed'; });
        var added = 0, have = {}; songs.forEach(function (x) { have[sid(x)] = 1; });
        for (var i = 0; i < r.length && added < 8; i++) { var id = sid(r[i]); if (have[id]) continue; have[id] = 1; songs.push(r[i]); added++; }
        if (!added) return tryNext(k + 1);
        try { save(); queue(); } catch (e) {} say('♾ Autoplay added ' + added + ' similar songs'); fetching = false; if (ov.classList.contains('on')) drawQ();
      }).catch(function () { tryNext(k + 1); });
    })(0);
  });

  /* ---------------- A–B loop ---------------- */
  var A = null, B = null, abSong = null;
  var abBox = d.createElement('div'); abBox.id = 'proAB'; abBox.innerHTML = '<span id="proABt"></span><button id="proABx" title="Clear loop">✕</button>';
  d.body.appendChild(abBox);
  abBox.querySelector('#proABx').onclick = function () { abClear(); };
  function abShow() {
    var t = $('#proABt');
    if (A == null) { abBox.classList.remove('on'); return; }
    abBox.classList.add('on'); t.textContent = '🔁 A ' + fmtT(A) + (B != null ? ' → B ' + fmtT(B) + ' · looping' : ' · tap A–B again to set B');
  }
  function abClear() { A = B = null; abSong = null; abShow(); syncBtns(); }
  function abStep() {
    if (!curSong()) return say('Play a song first');
    if (A == null) { A = curTime(); abSong = curSong(); say('Loop start set at ' + fmtT(A)); }
    else if (B == null) { var t = curTime(); if (t <= A + 1) return say('Move further past A, then tap again'); B = t; seekSec(A); say('Looping ' + fmtT(A) + ' → ' + fmtT(B)); }
    else { abClear(); say('Loop cleared'); return; }
    abShow(); syncBtns();
  }
  setInterval(safe(function () {
    if (A == null) return;
    if (curSong() !== abSong) return abClear();
    if (B != null && isPlaying() && curTime() >= B) seekSec(A);
  }), 250);

  /* ---------------- Command palette ---------------- */
  var pal = d.createElement('div'); pal.className = 'pro-ov pal'; pal.id = 'proP';
  pal.innerHTML = '<div class="pro-pal"><input id="proPI" placeholder="Search your songs, run an action, or press Enter to search online…" autocomplete="off" spellcheck="false"><div class="pro-res" id="proPR"></div></div>';
  d.body.appendChild(pal);
  var palSel = 0, palItems = [];
  function click(sel) { var el = $(sel); if (el) el.click(); }
  function actions() {
    return [
      ['▶', 'Play / Pause', 'Space', function () { toggle(); }],
      ['⏭', 'Next song', '', function () { next(); }],
      ['⏮', 'Previous song', '', function () { prev(); }],
      ['♥', 'Like current song', '', function () { click('#heart'); }],
      ['＋', 'Add current song to playlist', '', function () { click('#plus'); }],
      ['☰', 'Open queue manager', 'Q', qOpen],
      ['♾', 'Toggle Autoplay (' + (auto ? 'on' : 'off') + ')', '', function () { setAuto(!auto); }],
      ['🔁', 'A–B loop: set point / clear', '', abStep],
      ['⤨', 'Toggle shuffle', '', function () { click('#shuffle'); }],
      ['↻', 'Toggle repeat', '', function () { click('#repeat'); }],
      ['🎤', 'Show lyrics', 'L', function () { click('#lyr'); }],
      ['🎛️', 'Player settings', '', function () { click('#slideBtn'); }],
      ['⚙', 'Settings', '', function () { click('#sbtn'); }],
      ['⌂', 'Go to Home', '', function () { click('[data-nav="home"]'); }],
      ['▣', 'Go to Library', '', function () { click('[data-nav="library"]'); }],
      ['♡', 'Go to Liked songs', '', function () { click('[data-nav="liked"]'); }],
      ['◷', 'Go to Recently played', '', function () { click('[data-nav="recent"]'); }],
      ['🧭', 'Go to Discover', '', function () { click('[data-nav="discover"]'); }],
      ['🎙️', 'Go to Podcasts', '', function () { click('[data-nav="podcasts"]'); }],
      ['🤖', 'Go to AI Hub', '', function () { click('[data-nav="aihub"]'); }],
      ['👥', 'Go to Listen Together', '', function () { click('[data-nav="together"]'); }],
      ['⌨', 'Keyboard shortcuts', '', function () { click('#fxKeys') || click('#slideBtn'); }]
    ];
  }
  var palDraw = safe(function () {
    var q = $('#proPI', pal).value.trim().toLowerCase(), items = [], h = '';
    var acts = actions().filter(function (a) { return !q || a[1].toLowerCase().indexOf(q) >= 0; }).slice(0, q ? 6 : 8);
    var sg = [];
    if (q) songs.forEach(function (s, i) { if ((s.name + ' ' + s.artist).toLowerCase().indexOf(q) >= 0 && sg.length < 8) sg.push([i, s]); });
    if (acts.length) { h += '<div class="pro-sec">Actions</div>'; acts.forEach(function (a) { items.push({ run: a[3] }); h += '<div class="pro-it" data-n="' + (items.length - 1) + '"><i>' + a[0] + '</i>' + E(a[1]) + '<small>' + E(a[2]) + '</small></div>'; }); }
    if (sg.length) { h += '<div class="pro-sec">Your songs</div>'; sg.forEach(function (p) { items.push({ run: function () { play(p[0]); } }); h += '<div class="pro-it" data-n="' + (items.length - 1) + '"><i>♪</i>' + E(p[1].name) + '<small>' + E(p[1].artist) + '</small></div>'; }); }
    if (q) { items.push({ run: function () { var s = $('#search'); if (s) s.value = $('#proPI', pal).value.trim(); handleInput($('#proPI', pal).value.trim()); } }); h += '<div class="pro-sec">Online</div><div class="pro-it" data-n="' + (items.length - 1) + '"><i>⌕</i>Search online for “' + E($('#proPI', pal).value.trim()) + '”<small>Enter</small></div>'; }
    palItems = items; palSel = Math.min(palSel, Math.max(items.length - 1, 0)); $('#proPR', pal).innerHTML = h; palMark();
  });
  function palMark() { var els = pal.querySelectorAll('.pro-it'); for (var i = 0; i < els.length; i++) els[i].classList.toggle('sel', +els[i].dataset.n === palSel); var s = $('.pro-it.sel', pal); if (s && s.scrollIntoView) try { s.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  function palOpen() { pal.classList.add('on'); var i = $('#proPI', pal); i.value = ''; palSel = 0; palDraw(); setTimeout(function () { i.focus(); }, 30); }
  function palClose() { pal.classList.remove('on'); }
  function palRun(n) { var it = palItems[n]; if (!it) return; palClose(); setTimeout(safe(it.run), 40); }
  $('#proPI', pal).addEventListener('input', function () { palSel = 0; palDraw(); });
  $('#proPI', pal).addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(palSel + 1, palItems.length - 1); palMark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(palSel - 1, 0); palMark(); }
    else if (e.key === 'Enter') { e.preventDefault(); palRun(palSel); }
  });
  pal.addEventListener('click', function (e) { if (e.target === pal) return palClose(); var it = e.target.closest('.pro-it'); if (it) palRun(+it.dataset.n); });

  d.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.classList.contains('on') ? palClose() : palOpen(); return; }
    if (e.key === 'Escape') { palClose(); qClose(); return; }
    if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'q' || e.key === 'Q') { ov.classList.contains('on') ? qClose() : qOpen(); }
  });

  /* ---------------- Live equalizer bars (next to the song title) ---------------- */
  var bars = d.createElement('span'); bars.id = 'proBars'; bars.innerHTML = '<i></i><i></i><i></i><i></i>';
  function mountBars() { var t = g('nowTitle'); if (t && !g('proBars')) { t.parentNode.insertBefore(bars, t.nextSibling); } }
  setInterval(safe(function () {
    mountBars();
    var on = pref('bars', '1') === '1' && !!curSong();
    bars.classList.toggle('show', on); bars.classList.toggle('play', on && isPlaying() && !d.hidden);
  }), 600);

  /* ---------------- Offline / online banner ---------------- */
  var off = d.createElement('div'); off.id = 'proOff'; d.body.appendChild(off);
  var offT;
  function net() {
    clearTimeout(offT);
    if (navigator.onLine === false) { off.className = 'on'; off.textContent = '📡 You are offline · music will resume when the connection returns'; }
    else if (off.classList.contains('on')) { off.className = 'on back'; off.textContent = '✅ Back online'; offT = setTimeout(function () { off.className = ''; }, 2200); }
  }
  window.addEventListener('offline', net); window.addEventListener('online', net); if (navigator.onLine === false) net();

  /* ---------------- Buttons in existing UI ---------------- */
  function syncBtns() {
    var a = g('proBtnAuto'); if (a) a.classList.toggle('on', auto);
    var b = g('proBtnAB'); if (b) { b.classList.toggle('on', A != null); b.textContent = A == null ? '🔁 A–B loop' : (B == null ? '🔁 Set B' : '🔁 Clear loop'); }
    var q = $('#proQAuto', ov); if (q) { q.textContent = '♾ Autoplay: ' + (auto ? 'ON' : 'OFF'); q.classList.toggle('on', auto); }
  }
  function mkBtn(id, txt, fn) { var b = d.createElement('button'); b.className = 'sp-spd-btn'; b.id = id; b.textContent = txt; b.onclick = safe(fn); return b; }
  var mounted = {};
  function mountUI() {
    // Player settings → "More" row
    var row = $('#slidePanel .fx-btnrow');
    if (row && !g('proBtnQ')) {
      row.appendChild(mkBtn('proBtnQ', '☰ Queue', function () { var p = g('slidePanelOverlay'); qOpen(); }));
      row.appendChild(mkBtn('proBtnAuto', '♾ Autoplay', function () { setAuto(!auto); }));
      row.appendChild(mkBtn('proBtnAB', '🔁 A–B loop', abStep));
      row.appendChild(mkBtn('proBtnPal', '⌘ Command bar', palOpen));
      row.appendChild(mkBtn('proBtnBars', '📶 Bars', function () { setPref('bars', pref('bars', '1') === '1' ? '0' : '1'); say('Equalizer bars ' + (pref('bars', '1') === '1' ? 'on' : 'off')); }));
      syncBtns();
    }
    // Desktop player: queue icon next to lyrics
    var vr = $('.volume-right');
    if (vr && !g('proQBtn')) { var s = d.createElement('span'); s.id = 'proQBtn'; s.title = 'Queue manager (Q)'; s.textContent = '☰'; s.onclick = qOpen; vr.insertBefore(s, vr.firstChild); }
    // Full-screen Now Playing actions (mobile)
    var na = g('npActs');
    if (na && !g('proNpQ')) { var nb = d.createElement('button'); nb.id = 'proNpQ'; nb.innerHTML = '☰<small>Queue</small>'; nb.onclick = function () { qOpen(); }; na.appendChild(nb); }
  }
  var tries = 0, mt = setInterval(function () { mountUI(); if (++tries > 40) clearInterval(mt); }, 700);
  new MutationObserver(safe(function () { if (!g('proNpQ') && g('npActs')) mountUI(); })).observe(d.body, { childList: true, subtree: true });

  /* ---------------- Hook song changes ---------------- */
  function hook() {
    if (!ready()) return setTimeout(hook, 300);
    if (window.__proHooked) return; window.__proHooked = true;
    var orig = window.play;
    window.play = function () {
      var r = orig.apply(this, arguments);
      try { setTimeout(autoFill, 600); if (ov.classList.contains('on')) drawQ(); } catch (e) {}
      return r;
    };
  }
  hook();
  // PWA shortcuts: /?go=liked | library | queue
  try {
    var go = new URLSearchParams(location.search).get('go');
    if (go) setTimeout(safe(function () { if (go === 'queue') qOpen(); else click('[data-nav="' + go + '"]'); }), 900);
  } catch (e) {}
  d.addEventListener('visibilitychange', function () { /* bars pause while hidden via d.hidden check */ });

  window.rmPro = { queue: qOpen, palette: palOpen, autoplay: setAuto, abLoop: abStep };
})();
