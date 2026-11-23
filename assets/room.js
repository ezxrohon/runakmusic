/* RUNAK MUSIC · Listen Together rooms
 * Synced playback + voice chat + room chat + admin controls. No WebSockets: HTTP polling against /api/rooms (Vercel + Firestore).
 * Loaded after the main app script; uses its globals: songs, index, play, audio, ytp, ytReady, cur, isYT, stopAll, save, render, toast, user, jmS, ytS, xS, ordr.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var lsGet = function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
  var fmt = function (t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); };
  var tgToast = function (m) { try { toast(m); } catch (e) { /* ignore */ } };

  /* ---------- state ---------- */
  var cfg = { tgApp: '' }, X = { v: 0, cn: 0, rn: 0, fm: 0, out: [], busy: false, timer: null, fast: 0, joined: false, gen: 0 }, wantRoom = '', inRoom = false, connected = false, retry = 0, retryT = null, closing = false;
  var uid = lsGet('rm_uid', ''); if (!/^[\w-]{6,40}$/.test(uid)) { uid = 'u' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); lsSet('rm_uid', uid); }
  var R = null, chat = [], clockOff = 0, bestRtt = 1e9, curItemId = null, lastSeekAt = 0, loadAt = 0, savedRepeat = null, tab = 'player', unread = 0, dragging = false;
  var tg = null, profile = { name: lsGet('rm_rname', ''), avatar: '' };

  var me = function () { if (!R) return null; for (var i = 0; i < R.members.length; i++) if (R.members[i].id === uid) return R.members[i]; return null; };
  var isAdmin = function () { var m = me(); return !!m && (m.role === 'host' || m.role === 'admin'); };
  var srvNow = function () { return Date.now() + clockOff; };
  var expected = function () { var n = R && R.now; if (!n) return 0; return n.playing ? n.pos + (srvNow() - n.at) / 1000 : n.pos; };

  /* ---------- config + Telegram ---------- */
  var qs = new URLSearchParams(location.search);
  fetch('/api/config').then(function (r) { return r.json(); }).then(function (c) { cfg.tgApp = c.tgApp || ''; }).catch(function () { });
  function initTelegram() {
    try {
      tg = window.Telegram && window.Telegram.WebApp; if (!tg) return;
      tg.ready(); tg.expand && tg.expand();
      var u = tg.initDataUnsafe && tg.initDataUnsafe.user;
      if (u) { if (!profile.name) profile.name = [u.first_name, u.last_name].filter(Boolean).join(' '); if (u.photo_url) profile.avatar = u.photo_url; }
      var sp = tg.initDataUnsafe && tg.initDataUnsafe.start_param;
      if (sp && /^[A-Za-z0-9]{4,12}$/.test(sp)) setTimeout(function () { openJoin(sp.toUpperCase()); }, 600);
    } catch (e) { /* ignore */ }
  }
  if (/Telegram/i.test(navigator.userAgent) || /tgWebApp/.test(location.hash)) {
    var sc = document.createElement('script'); sc.src = 'https://telegram.org/js/telegram-web-app.js'; sc.onload = initTelegram; document.head.appendChild(sc);
  }
  var gUser = function () { try { return typeof user !== 'undefined' && user ? user : null; } catch (e) { return null; } };

  /* ---------- styles ---------- */
  var css = document.createElement('style');
  css.textContent = [
    '.rr,.rr *{box-sizing:border-box}',
    '.rr{position:fixed;inset:0;z-index:99990;background:radial-gradient(120% 80% at 50% 0%,#1d0b36 0%,#0a0414 55%,#06020d 100%);color:#fff;display:none;font-family:Poppins,Inter,system-ui,sans-serif;justify-content:center}',
    '.rr.on{display:flex}',
    '.rr-in{width:100%;max-width:520px;height:100%;display:flex;flex-direction:column;position:relative;padding-top:env(safe-area-inset-top)}',
    '.rr button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}',
    '.rr-top{display:flex;align-items:center;gap:8px;padding:10px 12px}',
    '.rr-chip{background:#ffffff14;border:1px solid #ffffff1c;border-radius:16px;padding:7px 12px;font-size:12px;font-weight:600}',
    '.rr-pill{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:8px;background:#ffffff0d;border:1px solid #ffffff18;border-radius:18px;padding:6px 12px}',
    '.rr-pill b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rr-pill small{display:block;font-size:10px;color:#b9a6d6}',
    '.rr-vc{font-size:11px;font-weight:700;color:#7fe0a0;background:#10301d;border:1px solid #2a6a45;border-radius:12px;padding:3px 9px;white-space:nowrap}',
    '.rr-body{flex:1;min-height:0;overflow-y:auto;padding:4px 16px 12px;scrollbar-width:none}.rr-body::-webkit-scrollbar{display:none}',
    '.rr-p{display:none}.rr-p.on{display:block}',
    '.rr-ring{position:relative;width:min(74vw,300px);aspect-ratio:1;margin:8px auto 14px}',
    '.rr-ring svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}',
    '.rr-ring circle{fill:none;stroke-width:5;stroke-linecap:round}.rr-ring .bg{stroke:#ffffff14}.rr-ring .fg{stroke:#a46bff;filter:drop-shadow(0 0 6px #a46bffaa);transition:stroke-dashoffset .35s linear}',
    '.rr-art{position:absolute;inset:7%;border-radius:50%;overflow:hidden;background:#2a1352;display:flex;align-items:center;justify-content:center;font-size:56px;animation:rrspin 24s linear infinite;animation-play-state:paused;box-shadow:0 10px 40px #000a}',
    '.rr-art.go{animation-play-state:running}.rr-art img{width:100%;height:100%;object-fit:cover}',
    '@keyframes rrspin{to{transform:rotate(360deg)}}',
    '.rr-t{font-size:16px;font-weight:700;line-height:1.3;margin:2px 0}.rr-a{font-size:13px;color:#d0b8ef}.rr-by{font-size:11px;color:#9d88bd;margin-top:2px}',
    '.rr-seek{width:100%;margin:12px 0 0;accent-color:#a46bff}.rr-times{display:flex;justify-content:space-between;font-size:11px;color:#b9a6d6}',
    '.rr-ctl{display:flex;justify-content:center;align-items:center;gap:22px;margin:10px 0}',
    '.rr-ctl button{width:46px;height:46px;border-radius:50%;background:#ffffff10;border:1px solid #ffffff18;font-size:18px;display:flex;align-items:center;justify-content:center}',
    '.rr-ctl button.big{width:64px;height:64px;background:#fff;color:#111;font-size:24px;box-shadow:0 0 22px #ffffff55}',
    '.rr-ctl button.dis{opacity:.35}',
    '.rr-vol{display:flex;align-items:center;gap:10px;background:#ffffff0d;border:1px solid #ffffff14;border-radius:16px;padding:8px 14px;margin:8px 0}.rr-vol input{flex:1;accent-color:#a46bff}',
    '.rr-card{background:#ffffff0a;border:1px solid #ffffff14;border-radius:18px;padding:12px 14px;margin:10px 0}',
    '.rr-vcrow{display:flex;align-items:center;gap:10px}.rr-vcrow>div{flex:1;min-width:0;font-size:13px;font-weight:600}.rr-vcrow small{display:block;font-size:11px;color:#b9a6d6;font-weight:400}',
    '.rr-btn{border-radius:14px;padding:8px 14px;font-size:12px;font-weight:700;background:#ffffff14;border:1px solid #ffffff22!important}.rr-btn.pri{background:#fff;color:#111;border:0!important}.rr-btn.red{background:#3a1620;color:#ff9aa8;border-color:#ff9aa855!important}.rr-btn.on{background:#7fe0a022;color:#7fe0a0}',
    '.rr-list .it{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #ffffff0d}.rr-list .it:last-child{border:0}',
    '.rr-list img,.rr-av{width:42px;height:42px;border-radius:10px;object-fit:cover;background:#2a1352;flex:none}.rr-av{border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;overflow:hidden}.rr-av img{width:100%;height:100%;border-radius:0}',
    '.rr-list .tx{flex:1;min-width:0}.rr-list .tx b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rr-list .tx small{font-size:11px;color:#b9a6d6;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.rr-list .rr-btn{padding:6px 10px;font-size:11px;border-radius:12px}',
    '.rr-badge{font-size:9px;font-weight:700;padding:2px 7px;border-radius:9px;background:#8500f733;color:#e9b8ff;margin-left:6px;text-transform:uppercase}.rr-badge.h{background:#ffcc4433;color:#ffd979}',
    '.rr-in-row{display:flex;gap:8px;margin:6px 0}.rr-in-row input,.rr-in-row select,.rr-name{flex:1;min-width:0;background:#ffffff0d;border:1px solid #ffffff22;border-radius:14px;padding:11px 13px;color:#fff;font:inherit;font-size:14px;outline:0}.rr-in-row select{flex:0 0 auto}',
    '.rr-chat{display:flex;flex-direction:column;height:100%}.rr-msgs{flex:1;overflow-y:auto;padding:6px 0;scrollbar-width:none}.rr-msgs::-webkit-scrollbar{display:none}',
    '.rr-m{display:flex;gap:8px;margin:7px 0;align-items:flex-end}.rr-m .bub{background:#ffffff12;border:1px solid #ffffff14;border-radius:16px;padding:7px 11px;max-width:78%;font-size:13px;word-break:break-word}.rr-m .bub small{display:block;font-size:10px;color:#ff9aa8;font-weight:700}.rr-m .bub small.a{color:#7fe0a0}.rr-m .bub time{display:block;font-size:9px;color:#9d88bd;text-align:right;margin-top:2px}',
    '.rr-m.me{flex-direction:row-reverse}.rr-m.me .bub{background:#4b2fa8;border-color:#6f55d6}',
    '.rr-sys{text-align:center;font-size:11px;color:#9d88bd;margin:8px 0}',
    '.rr-cnt{font-size:10px;color:#9d88bd;text-align:right}',
    '.rr-nav{display:flex;justify-content:space-around;padding:8px 8px calc(8px + env(safe-area-inset-bottom));background:#0c0618f2;border-top:1px solid #ffffff12}',
    '.rr-nav button{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10px;color:#9d88bd;padding:6px 0;border-radius:14px;position:relative}.rr-nav button i{font-style:normal;font-size:18px}.rr-nav button.on{color:#fff;background:#8500f726}',
    '.rr-nav .nb{position:absolute;top:2px;right:22%;min-width:16px;height:16px;border-radius:8px;background:#7b5cff;color:#fff;font-size:9px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 4px}',
    '.rr-h{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#9d88bd;margin:16px 2px 6px}',
    '.rr-kv{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #ffffff0d;font-size:13px}.rr-kv small{color:#b9a6d6}.rr-kv:last-child{border:0}',
    '.rr-tg{width:44px;height:26px;border-radius:13px;background:#ffffff26;position:relative;flex:none}.rr-tg::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:.2s}.rr-tg.on{background:#7b5cff}.rr-tg.on::after{left:21px}',
    '.rr-empty{text-align:center;color:#9d88bd;font-size:13px;padding:26px 8px}',
    '.rr-tap{display:none;margin:8px 0;text-align:center}.rr-tap.on{display:block}',
    '.rr-join{position:fixed;inset:0;z-index:99995;background:#000c;display:none;align-items:center;justify-content:center;padding:18px;font-family:Poppins,Inter,system-ui,sans-serif}.rr-join.on{display:flex}',
    '.rr-join>div{width:100%;max-width:380px;background:linear-gradient(160deg,#1d0b36,#0a0414);border:1px solid #b14aff55;border-radius:24px;padding:22px;color:#fff;box-shadow:0 20px 60px #000}',
    '.rr-join h3{margin:0 0 4px;font-size:20px}.rr-join p{margin:0 0 14px;color:#c5b2db;font-size:13px}.rr-join .rr-btn{width:100%;padding:13px;font-size:14px;border-radius:30px}',
    '.rr-hero h2{font-size:22px;margin:0 0 6px}.rr-hero ul{margin:8px 0 0;padding-left:18px;color:#d0b8ef;font-size:12.5px;line-height:1.7}',
    '@media (prefers-reduced-motion:reduce){.rr-art{animation:none}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---------- DOM ---------- */
  var root = document.createElement('div'); root.className = 'rr'; root.id = 'rr';
  root.innerHTML =
    '<div class="rr-in">' +
    '<div class="rr-top"><button class="rr-chip" id="rrClose">✕ Close</button><div class="rr-pill"><div style="min-width:0"><b id="rrTitle">Room</b><small id="rrSub">Connecting…</small></div><span class="rr-vc" id="rrVcChip" style="display:none"></span></div><button class="rr-chip" id="rrCopy" title="Copy invite link">🔗</button></div>' +
    '<div class="rr-body">' +
    '<section class="rr-p on" data-p="player">' +
    '<div class="rr-ring"><svg viewBox="0 0 200 200"><circle class="bg" cx="100" cy="100" r="96"/><circle class="fg" id="rrFg" cx="100" cy="100" r="96" stroke-dasharray="603.2" stroke-dashoffset="603.2"/></svg><div class="rr-art" id="rrArt">🎵</div></div>' +
    '<div class="rr-t" id="rrT">Nothing playing</div><div class="rr-a" id="rrA">Request a song from the Search tab</div><div class="rr-by" id="rrBy"></div>' +
    '<input class="rr-seek" id="rrSeek" type="range" min="0" max="1000" value="0"><div class="rr-times"><span id="rrEl">0:00</span><span id="rrTo">0:00</span></div>' +
    '<div class="rr-ctl"><button id="rrPrev" title="Restart">⏮</button><button class="big" id="rrPP">▶</button><button id="rrNext" title="Next">⏭</button></div>' +
    '<div class="rr-tap" id="rrTap"><button class="rr-btn pri" id="rrTapB">🔊 Tap to hear the room</button></div>' +
    '<div class="rr-vol">🔈<input id="rrVol" type="range" min="0" max="100" value="80">🔊</div>' +
    '<div class="rr-card"><div class="rr-vcrow"><span style="font-size:22px">🎙</span><div>Voice Chat<small id="rrVcSub">Talk while you listen</small></div><button class="rr-btn" id="rrMute" style="display:none">🎤 Mute</button><button class="rr-btn pri" id="rrVcBtn">Join</button></div></div>' +
    '</section>' +
    '<section class="rr-p" data-p="queue"><div class="rr-h">Now playing</div><div class="rr-list" id="rrQNow"></div><div class="rr-h" style="display:flex;justify-content:space-between;align-items:center">Up next <button class="rr-btn red" id="rrQClear" style="display:none">Clear</button></div><div class="rr-list" id="rrQ"></div></section>' +
    '<section class="rr-p" data-p="search"><div class="rr-in-row"><input id="rrQ1" placeholder="Search a song to request…" autocomplete="off"><select id="rrSrc"><option value="auto">Auto</option><option value="jg">JioSaavn</option><option value="au">Audius</option><option value="yt">YouTube</option><option value="jm">Jamendo</option></select></div><div class="rr-in-row"><button class="rr-btn pri" id="rrGo" style="flex:1">Search</button><button class="rr-btn" id="rrMine" style="flex:1">＋ Add my current song</button></div><div class="rr-list" id="rrRes"><div class="rr-empty">Search and tap ＋ to add a song to the room queue</div></div></section>' +
    '<section class="rr-p" data-p="chat"><div class="rr-chat" style="height:calc(100vh - 210px);min-height:300px"><div class="rr-msgs" id="rrMsgs"></div><div class="rr-cnt" id="rrCnt">0 / 500</div><div class="rr-in-row"><input id="rrIn" maxlength="500" placeholder="Type a message…" autocomplete="off"><button class="rr-btn pri" id="rrSend">Send</button></div></div></section>' +
    '<section class="rr-p" data-p="room"><div class="rr-card" id="rrInfo"></div><div class="rr-h">Your name</div><div class="rr-in-row"><input class="rr-name" id="rrName" maxlength="24"><button class="rr-btn" id="rrNameSave">Save</button></div><div class="rr-h">Listeners</div><div class="rr-card rr-list" id="rrMem"></div><div class="rr-h" id="rrAdminH">Room controls</div><div class="rr-card" id="rrAdm"></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0"><button class="rr-btn" id="rrShareTg">✈ Share on Telegram</button><button class="rr-btn red" id="rrLeave">Leave room</button></div></section>' +
    '</div>' +
    '<nav class="rr-nav"><button data-n="player" class="on"><i>♫</i>Player</button><button data-n="queue"><i>☰</i>Queue<span class="nb" id="rrQb" style="display:none">0</span></button><button data-n="search"><i>⌕</i>Search</button><button data-n="chat"><i>💬</i>Chat<span class="nb" id="rrCb" style="display:none">0</span></button><button data-n="room"><i>👥</i>Room</button></nav>' +
    '</div><div id="rrAudios" style="display:none"></div>';
  document.body.appendChild(root);

  var join = document.createElement('div'); join.className = 'rr-join'; join.id = 'rrJoin';
  join.innerHTML = '<div><h3 id="rjT">Join the room</h3><p id="rjS">Everyone hears the same song at the same time.</p><div class="rr-in-row"><input class="rr-name" id="rjName" maxlength="24" placeholder="Your name"></div><div style="display:flex;gap:8px;margin-top:12px"><button class="rr-btn" id="rjCancel" style="width:auto;padding:13px 20px">Cancel</button><button class="rr-btn pri" id="rjGo">Join the rhythm →</button></div><p id="rjMsg" style="color:#ff9aa8;margin:10px 0 0"></p></div>';
  document.body.appendChild(join);

  /* ---------- Listen Together page (replaces the old same-browser version) ---------- */
  function upgradeSection() {
    var sec = $('togetherSection'); if (!sec) return;
    sec.innerHTML = '<div class="section-head"><h2>👥 Listen Together</h2></div>' +
      '<div class="rr-hero" style="background:linear-gradient(145deg,#1a0b2e,#0d0520);border:1px solid #b14aff44;border-radius:20px;padding:20px;color:#fff">' +
      '<h2>More than music.</h2><div style="color:#e9b8ff;font-weight:600;font-size:14px">Listen together. Talk together.</div>' +
      '<p style="font-size:13px;color:#d0b8ef;line-height:1.6;margin:10px 0">Music, voice chat and room chat in one shared room, so everyone can listen, speak and interact in real time.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button id="ltCreateRoom" style="background:linear-gradient(90deg,#8500f7,#d000ff);border:0;border-radius:22px;padding:11px 20px;color:#fff;font-size:13px;font-weight:700;cursor:pointer">🎵 Create a room</button><button id="ltJoinRoom" style="background:#1c0b30;border:1px solid #b14aff88;border-radius:22px;padding:11px 20px;color:#fff;font-size:13px;cursor:pointer">🔗 Join with a code</button><button id="ltBack" style="display:none;background:#10301d;border:1px solid #2a6a45;border-radius:22px;padding:11px 20px;color:#7fe0a0;font-size:13px;cursor:pointer">↩ Back to my room</button></div>' +
      '<div style="margin-top:16px;font-size:12px;color:#c5b2db;font-weight:700">What’s new</div><ul><li>Shared synchronized music playback</li><li>Voice chat while listening</li><li>Room chat</li><li>Admin &amp; room controls</li><li>Live synchronization, no app install</li><li>Web-based experience built for Telegram</li></ul></div>';
    $('ltCreateRoom').onclick = function () { openJoin(newCode()); };
    $('ltJoinRoom').onclick = function () { var c = prompt('Enter the room code (e.g. ABC123):'); if (!c) return; c = c.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length < 4) return tgToast('That code looks wrong'); openJoin(c); };
    $('ltBack').onclick = function () { root.classList.add('on'); };
    syncBack();
  }
  function syncBack() { var b = $('ltBack'); if (b) b.style.display = inRoom ? '' : 'none'; }
  var newCode = function () { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = ''; for (var i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
  var _pc = null;
  function openJoin(code) {
    if (inRoom && wantRoom === code) { root.classList.add('on'); return; }
    _pc = code; var u = gUser();
    $('rjT').textContent = 'Room ' + code; $('rjS').textContent = 'Everyone in the room hears the same song at the same time.';
    $('rjName').value = profile.name || (u && u.name) || ''; $('rjMsg').textContent = '';
    join.classList.add('on'); setTimeout(function () { $('rjName').focus(); }, 50);
  }
  $('rjCancel').onclick = function () { join.classList.remove('on'); };
  $('rjName').onkeydown = function (e) { if (e.key === 'Enter') $('rjGo').click(); };
  $('rjGo').onclick = function () {
    var n = $('rjName').value.trim().slice(0, 24); if (!n) { $('rjMsg').textContent = 'Please enter a name'; return; }
    var u = gUser(); profile.name = n; lsSet('rm_rname', n); if (!profile.avatar && u && u.picture && /^https:/.test(u.picture)) profile.avatar = u.picture;
    if (inRoom) leaveRoom(true);
    join.classList.remove('on'); enterRoom(_pc);
  };

  /* ---------- connection ---------- */
  function enterRoom(code) {
    wantRoom = code; inRoom = true; closing = false; chat = []; R = null; curItemId = null; unread = 0; retry = 0; clearTimeout(X.timer);
    if (savedRepeat === null) { try { savedRepeat = repeat; repeat = true; } catch (e) { savedRepeat = false; } }
    root.classList.add('on'); setTab('player'); history.replaceState(null, '', '?room=' + code); syncBack();
    $('rrTitle').textContent = 'Room ' + code; $('rrSub').textContent = 'Connecting…'; $('rrName').value = profile.name; renderAll(); startSync();
  }
  /* ---------- transport: HTTP polling (no WebSockets) ---------- */
  function startSync() { X = { v: 0, cn: 0, rn: 0, fm: 0, out: [], busy: false, timer: null, fast: 0, joined: false, gen: X.gen + 1 }; bestRtt = 1e9; connected = false; schedule(0); }
  function post(body, keep) { return fetch('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: !!keep }).then(function (r) { return r.json(); }); }
  function schedule(ms) { clearTimeout(X.timer); X.timer = setTimeout(tick, ms); }
  function gap() { return document.hidden ? 6000 : (Date.now() < X.fast ? 1000 : 2500); }
  function send(o) { if (!inRoom) return; if (o.t === 'rtc' || o.t === 'vc') X.fast = Date.now() + 20000; X.out.push(o); if (!X.busy) schedule(o.t === 'rtc' ? 250 : 40); }
  function tick() {
    if (!inRoom || X.busy) return; var g = X.gen, acts = X.out, c = Date.now(); X.out = []; X.busy = true;
    post({ room: wantRoom, uid: uid, name: profile.name, avatar: profile.avatar, v: X.v, cn: X.cn, rn: X.rn, fm: X.fm, join: !X.joined, acts: acts, c: c }).then(function (j) {
      if (g !== X.gen || !inRoom) return;
      if (!j || !j.events) throw new Error('bad reply');
      var wasVc = R ? R.members.filter(function (m) { return m.vc; }).length : 0;
      connected = true; retry = 0; X.busy = false;
      if (j.st) { var rtt = Date.now() - c; if (rtt < bestRtt + 150) { bestRtt = Math.min(bestRtt, rtt); clockOff = j.st - (c + rtt / 2); } }
      if (j.v != null) { X.v = j.v; X.cn = j.cn; X.rn = j.rn; X.fm = j.fm || 0; }
      if (j.events.some(function (e) { return e.t === 'hello' || e.t === 'state'; })) X.joined = true;
      j.events.forEach(function (e) { if (g === X.gen) onMsg(e); });
      if (R && vcOn && R.members.filter(function (m) { return m.vc; }).length !== wasVc) X.fast = Date.now() + 20000; // someone joined/left voice: speed up while calls connect
      renderConn(); if (g === X.gen && inRoom) schedule(X.out.length ? 40 : gap());
    }).catch(function () {
      if (g !== X.gen || !inRoom) return;
      X.busy = false; connected = false; retry++; X.out = acts.filter(function (a) { return a.t !== 'rtc'; }).concat(X.out); peersClear(true); renderConn(); schedule(Math.min(8000, 1000 * retry));
    });
  }
  document.addEventListener('visibilitychange', function () { if (inRoom && !document.hidden && !X.busy) schedule(0); });
  window.addEventListener('pagehide', function () { if (inRoom && X.joined) { try { post({ room: wantRoom, uid: uid, leave: true }, true); } catch (e) { /* ignore */ } } });

  function onMsg(d) {
    switch (d.t) {
      case 'hello': chat = d.chat || []; renderChat(); renderConn(); break;
      case 'state': R = d.room; onState(); break;
      case 'chat': chat.push(d.m); chat = chat.slice(-80); renderChat(); if (tab !== 'chat' && !d.m.sys && d.m.from !== uid) { unread++; renderBadges(); } break;
      case 'rtc': onRtc(d.from, d.data); break;
      case 'forcemute': setMuted(true); tgToast('An admin muted your mic'); break;
      case 'err': tgToast(d.msg || 'Something went wrong'); if (d.fatal) leaveRoom(true); break;
      case 'kicked': tgToast('You were removed from the room'); leaveRoom(true); break;
      case 'closed': tgToast('The host closed the room'); leaveRoom(true); break;
    }
  }

  /* ---------- playback sync ---------- */
  function trackToSong(t) { var s = {}; Object.keys(t).forEach(function (k) { s[k] = t[k]; }); s._rm = 1; if (t.type === 'jm') s.type = 'local'; return s; }
  function onState() {
    renderAll(); vcReconcile();
    var n = R.now;
    if (!n) { if (curItemId) { curItemId = null; try { stopAll(); } catch (e) { /* ignore */ } } return; }
    if (n.item.id !== curItemId) {
      curItemId = n.item.id; loadAt = Date.now(); lastSeekAt = 0;
      try {
        var s = trackToSong(n.item.track); songs.push(s); play(songs.length - 1);
        if (s.type !== 'yt') audio.currentTime = 0;
      } catch (e) { tgToast('Could not load this song'); }
    }
    syncTick();
  }
  function curPos() { try { var s = cur(); if (!s) return 0; if (isYT(s) && ytReady && ytp.getCurrentTime) return ytp.getCurrentTime(); return audio.currentTime || 0; } catch (e) { return 0; } }
  function curDur() { try { var s = cur(); if (!s) return 0; if (isYT(s) && ytReady && ytp.getDuration) return ytp.getDuration() || 0; return isFinite(audio.duration) ? audio.duration : 0; } catch (e) { return 0; } }
  function localPlaying() { try { var s = cur(); if (!s) return false; if (isYT(s)) return ytReady && ytp.getPlayerState && ytp.getPlayerState() === 1; return !audio.paused; } catch (e) { return false; } }
  function doSeek(sec) { try { var s = cur(); if (isYT(s) && ytReady) ytp.seekTo(sec, true); else audio.currentTime = sec; } catch (e) { /* ignore */ } }
  function syncTick() {
    if (!inRoom || !R || !R.now) return;
    var s; try { s = cur(); } catch (e) { return; } if (!s || !s._rm) return;
    var n = R.now, want = expected(), have = curPos(), yt = isYT(s);
    if (n.playing) {
      if (!localPlaying()) {
        if (yt) { if (ytReady) try { ytp.playVideo(); } catch (e) { /* ignore */ } }
        else { var p = audio.play(); if (p && p.catch) p.catch(function () { $('rrTap').classList.add('on'); }); }
      } else $('rrTap').classList.remove('on');
      var drift = Math.abs(have - want), ready = yt ? ytReady : audio.readyState >= 1;
      if (ready && drift > (Date.now() - loadAt < 8000 ? 0.6 : 1.4) && Date.now() - lastSeekAt > 2500) { var dur = curDur(); if (!dur || want < dur - 1) { lastSeekAt = Date.now(); doSeek(want + 0.15); } }
    } else {
      if (localPlaying()) { try { yt ? ytp.pauseVideo() : audio.pause(); } catch (e) { /* ignore */ } }
      if (Math.abs(have - n.pos) > 1.2 && (yt ? ytReady : audio.readyState >= 1) && Date.now() - lastSeekAt > 1500) { lastSeekAt = Date.now(); doSeek(n.pos); }
    }
  }
  setInterval(syncTick, 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { syncTick(); } });
  // song ended: the host/admin tells the server, the server moves everyone to the next song
  audio.addEventListener('ended', function () { songEnded(); });
  var ytHooked = false;
  setInterval(function () { if (!ytHooked && ytReady && ytp && ytp.addEventListener) { ytHooked = true; ytp.addEventListener('onStateChange', function (e) { if (e.data === 0) songEnded(); }); } }, 1500);
  function songEnded() {
    if (!inRoom || !R || !R.now) return; var s; try { s = cur(); } catch (e) { return; } if (!s || !s._rm) return;
    try { isYT(s) ? ytp.pauseVideo() : audio.pause(); } catch (e) { /* ignore */ }
    if (isAdmin()) send({ t: 'ended', id: R.now.item.id });
  }
  window.addEventListener('keydown', function (e) { if (root.classList.contains('on') && e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test((e.target.tagName || ''))) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  /* ---------- UI helpers ---------- */
  var COLORS = ['#7b5cff', '#e44cff', '#ff7a7a', '#37d67a', '#ffb84d', '#4cc3ff'];
  function avHtml(m, size) {
    var nm = m.name || '?', c = COLORS[(nm.charCodeAt(0) + nm.length) % COLORS.length];
    return '<div class="rr-av" style="background:' + c + (size ? ';width:' + size + 'px;height:' + size + 'px' : '') + '">' + (m.avatar && /^https:/.test(m.avatar) ? '<img src="' + esc(m.avatar) + '" alt="" referrerpolicy="no-referrer">' : esc(nm.slice(0, 1).toUpperCase())) + '</div>';
  }
  function badge(m) { return m.role === 'host' ? '<span class="rr-badge h">host</span>' : m.role === 'admin' ? '<span class="rr-badge">admin</span>' : ''; }
  function setTab(t) {
    tab = t; document.querySelectorAll('.rr-p').forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-p') === t); });
    document.querySelectorAll('.rr-nav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-n') === t); });
    if (t === 'chat') { unread = 0; renderBadges(); var m = $('rrMsgs'); m.scrollTop = m.scrollHeight; }
  }
  document.querySelector('.rr-nav').onclick = function (e) { var b = e.target.closest('button'); if (b) setTab(b.getAttribute('data-n')); };
  function renderConn() { var s = $('rrSub'); if (!s) return; s.textContent = !R ? (connected ? 'Joining…' : retry ? 'Reconnecting…' : 'Connecting…') : (connected ? R.members.length + ' listening' : 'Reconnecting…'); }
  function renderBadges() { var q = $('rrQb'), c = $('rrCb'); var n = R ? R.queue.length : 0; q.style.display = n ? '' : 'none'; q.textContent = n; c.style.display = unread ? '' : 'none'; c.textContent = unread > 9 ? '9+' : unread; }
  var toggleHtml = function (id, on, label, sub) { return '<div class="rr-kv" style="align-items:center"><div>' + esc(label) + (sub ? '<br><small>' + esc(sub) + '</small>' : '') + '</div><button class="rr-tg' + (on ? ' on' : '') + '" id="' + id + '"></button></div>'; };

  function renderAll() { if (!R) { renderConn(); return; } renderConn(); renderNow(); renderQueue(); renderMembers(); renderAdmin(); renderChatState(); renderBadges(); renderVc(); }
  function renderNow() {
    var n = R.now, adm = isAdmin();
    $('rrT').textContent = n ? n.item.track.name : 'Nothing playing';
    $('rrA').textContent = n ? n.item.track.artist : 'Request a song from the Search tab';
    $('rrBy').textContent = n ? 'Requested by ' + n.item.by : '';
    var art = $('rrArt'), th = n && n.item.track.thumb;
    art.innerHTML = th ? '<img src="' + esc(th) + '" alt="" referrerpolicy="no-referrer">' : '🎵';
    art.classList.toggle('go', !!(n && n.playing));
    $('rrPP').textContent = n && n.playing ? '⏸' : '▶';
    ['rrPrev', 'rrPP', 'rrNext'].forEach(function (id) { $(id).classList.toggle('dis', !adm); });
    $('rrSeek').disabled = !adm;
    if (n && 'mediaSession' in navigator) { /* app already sets the lock-screen metadata via play() */ }
  }
  function renderQueue() {
    var n = R.now, q = R.queue, adm = isAdmin();
    $('rrQNow').innerHTML = n ? '<div class="it"><img src="' + esc(n.item.track.thumb || '') + '" alt="" onerror="this.style.visibility=\'hidden\'"><div class="tx"><b>' + esc(n.item.track.name) + '</b><small>' + esc(n.item.track.artist) + ' · by ' + esc(n.item.by) + '</small></div><span>' + (n.playing ? '▶' : '⏸') + '</span></div>' : '<div class="rr-empty">Nothing playing yet</div>';
    $('rrQ').innerHTML = q.length ? q.map(function (it) {
      return '<div class="it"><img src="' + esc(it.track.thumb || '') + '" alt="" onerror="this.style.visibility=\'hidden\'"><div class="tx"><b>' + esc(it.track.name) + '</b><small>' + esc(it.track.artist) + ' · by ' + esc(it.by) + '</small></div>' +
        (adm ? '<button class="rr-btn" data-j="' + esc(it.id) + '">▶</button>' : '') + ((adm || it.byId === uid) && adm ? '<button class="rr-btn red" data-r="' + esc(it.id) + '">✕</button>' : '') + '</div>';
    }).join('') : '<div class="rr-empty">The queue is empty. Add songs from the Search tab.</div>';
    $('rrQClear').style.display = adm && q.length ? '' : 'none';
  }
  $('rrQ').onclick = function (e) { var j = e.target.closest('[data-j]'), r = e.target.closest('[data-r]'); if (j) send({ t: 'ctl', a: 'jump', id: j.getAttribute('data-j') }); if (r) send({ t: 'qremove', id: r.getAttribute('data-r') }); };
  $('rrQClear').onclick = function () { send({ t: 'qclear' }); };

  function inviteLink() { var base = cfg.tgApp ? cfg.tgApp + (cfg.tgApp.indexOf('?') < 0 ? '?startapp=' : '&startapp=') + wantRoom : location.origin + '/?room=' + wantRoom; return base; }
  function renderMembers() {
    var adm = isAdmin(), meM = me();
    $('rrMem').innerHTML = R.members.map(function (m) {
      var acts = '';
      if (adm && m.id !== uid && m.role !== 'host') {
        acts = (meM.role === 'host' ? (m.role === 'admin' ? '<button class="rr-btn" data-a="demote" data-u="' + esc(m.id) + '">Demote</button>' : '<button class="rr-btn" data-a="promote" data-u="' + esc(m.id) + '">Admin</button>') : '') +
          (m.vc && !m.muted ? '<button class="rr-btn" data-a="mute" data-u="' + esc(m.id) + '">🔇</button>' : '') + '<button class="rr-btn red" data-a="kick" data-u="' + esc(m.id) + '">Kick</button>';
      }
      return '<div class="it">' + avHtml(m) + '<div class="tx"><b>' + esc(m.name) + (m.id === uid ? ' (you)' : '') + badge(m) + '</b><small>' + (m.vc ? (m.muted ? '🔇 in voice chat (muted)' : '🎙 in voice chat') : 'listening') + '</small></div><div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">' + acts + '</div></div>';
    }).join('');
    $('rrInfo').innerHTML = '<div class="rr-kv"><span>Room ID</span><b>' + esc(R.id) + '</b></div><div class="rr-kv"><span>Permission</span><b>' + (meM ? (meM.role === 'host' ? 'Host (full control)' : meM.role === 'admin' ? 'Admin (full control)' : 'Member') : '—') + '</b></div><div class="rr-kv"><span>Connection</span><b>' + (connected ? 'Connected' : 'Reconnecting…') + '</b></div><div class="rr-kv"><span>Listeners</span><b>' + R.members.length + ' currently in room</b></div>';
  }
  $('rrMem').onclick = function (e) { var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a'), u = b.getAttribute('data-u'); if (a === 'kick' && !confirm('Remove this person from the room?')) return; send({ t: 'admin', a: a, uid: u }); };
  function renderAdmin() {
    var adm = isAdmin(), host = me() && me().role === 'host', st = R.settings;
    $('rrAdminH').style.display = adm ? '' : 'none'; $('rrAdm').style.display = adm ? '' : 'none'; if (!adm) return;
    $('rrAdm').innerHTML = toggleHtml('rsChat', st.chat, 'Enable chat', 'Allow temporary live messages in the room') +
      '<div class="rr-kv" style="align-items:center"><div>Chat cooldown<br><small>Slow mode for members</small></div><select id="rsCd" class="rr-name" style="flex:0 0 150px;padding:9px 10px;font-size:13px">' + [[0, 'Off (no delay)'], [3, '3 seconds'], [5, '5 seconds'], [10, '10 seconds'], [30, '30 seconds']].map(function (o) { return '<option value="' + o[0] + '"' + (st.cooldown === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      toggleHtml('rsAdd', st.memberAdd, 'Members can request songs', 'Off = only admins add songs') + toggleHtml('rsLock', st.locked, 'Lock room', 'Nobody new can join') +
      (host ? '<div style="margin-top:10px"><button class="rr-btn red" id="rsClose">Close room for everyone</button></div>' : '');
    $('rsChat').onclick = function () { send({ t: 'admin', a: 'chat', v: !R.settings.chat }); };
    $('rsCd').onchange = function () { send({ t: 'admin', a: 'cooldown', v: +this.value }); };
    $('rsAdd').onclick = function () { send({ t: 'admin', a: 'memberAdd', v: !R.settings.memberAdd }); };
    $('rsLock').onclick = function () { send({ t: 'admin', a: 'lock', v: !R.settings.locked }); };
    if ($('rsClose')) $('rsClose').onclick = function () { if (confirm('Close this room for everyone?')) send({ t: 'admin', a: 'close' }); };
  }
  function renderChatState() { var off = !R.settings.chat && !isAdmin(); $('rrIn').disabled = off; $('rrIn').placeholder = off ? 'Chat is turned off' : 'Type a message…'; $('rrSend').disabled = off; }
  function renderChat() {
    var box = $('rrMsgs'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = chat.length ? chat.map(function (m) {
      if (m.sys) return '<div class="rr-sys">' + esc(m.text) + '</div>';
      var mine = m.from === uid, t = new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      return '<div class="rr-m' + (mine ? ' me' : '') + '">' + avHtml(m, 30) + '<div class="bub">' + (mine ? '' : '<small class="' + (m.role !== 'member' ? 'a' : '') + '">' + esc(m.name) + (m.role !== 'member' ? ' · ' + esc(m.role) : '') + '</small>') + esc(m.text) + '<time>' + esc(t) + '</time></div></div>';
    }).join('') : '<div class="rr-empty">No messages yet. Say hi 👋</div>';
    if (atEnd || tab === 'chat') box.scrollTop = box.scrollHeight;
  }
  $('rrIn').oninput = function () { $('rrCnt').textContent = this.value.length + ' / 500'; };
  function sendChat() { var v = $('rrIn').value.trim(); if (!v) return; send({ t: 'chat', text: v }); $('rrIn').value = ''; $('rrCnt').textContent = '0 / 500'; }
  $('rrSend').onclick = sendChat; $('rrIn').onkeydown = function (e) { if (e.key === 'Enter') sendChat(); };

  /* ---------- player controls ---------- */
  function adminOnly() { if (!isAdmin()) { tgToast('Only the host and admins control playback'); return false; } return true; }
  $('rrPP').onclick = function () { if (!R || !R.now) return tgToast('Add a song first'); if (!adminOnly()) return; send({ t: 'ctl', a: R.now.playing ? 'pause' : 'play' }); };
  $('rrNext').onclick = function () { if (adminOnly()) send({ t: 'ctl', a: 'next' }); };
  $('rrPrev').onclick = function () { if (adminOnly()) send({ t: 'ctl', a: 'prev' }); };
  $('rrSeek').oninput = function () { dragging = true; };
  $('rrSeek').onchange = function () { dragging = false; if (!isAdmin() || !R || !R.now) return; var d = curDur(); if (d) send({ t: 'ctl', a: 'seek', pos: this.value / 1000 * d }); };
  $('rrVol').oninput = function () { var v = this.value / 100; try { vol = v; audio.volume = v; if (ytReady) ytp.setVolume(v * 100); } catch (e) { /* ignore */ } };
  $('rrTapB').onclick = function () { $('rrTap').classList.remove('on'); try { audio.play(); } catch (e) { /* ignore */ } syncTick(); };
  setInterval(function () {
    if (!inRoom || !root.classList.contains('on')) return;
    var d = curDur(), p = R && R.now ? curPos() : 0, f = d ? Math.min(1, p / d) : 0;
    $('rrFg').style.strokeDashoffset = String(603.2 * (1 - f)); $('rrEl').textContent = fmt(p); $('rrTo').textContent = fmt(d);
    if (!dragging) $('rrSeek').value = String(Math.round(f * 1000));
  }, 400);

  /* ---------- search / request ---------- */
  function cleanForRoom(s) { if (!s) return null; var o = { type: s.type === 'local' ? 'jm' : s.type, name: s.name, artist: s.artist, thumb: s.thumb, id: s.id == null ? '' : String(s.id) }; if (o.type === 'yt') o.vid = s.vid; else { o.url = s.url; if (s.dl) o.dl = s.dl; } return o; }
  function request(s) { var t = cleanForRoom(s); if (!t || (t.type !== 'yt' && t.type !== 'jm')) return tgToast('This song type cannot be shared in a room'); send({ t: 'qadd', track: t }); tgToast('Requested: ' + s.name); }
  var found = [];
  function doRoomSearch() {
    var q = $('rrQ1').value.trim(); if (!q) return; var box = $('rrRes'), pref = $('rrSrc').value;
    box.innerHTML = '<div class="rr-empty">Searching…</div>';
    var order = pref === 'auto' ? ['jg', 'ji', 'au', 'jm', 'yt', 'ov', 'ia'] : [pref];
    try { if (typeof SRC_OFF !== 'undefined') order = order.filter(function (k) { return !SRC_OFF[k]; }); } catch (e) { /* ignore */ }
    (function next(i) {
      if (i >= order.length) { box.innerHTML = '<div class="rr-empty">No results. Try another source or search.</div>'; return; }
      var k = order[i], p;
      try { p = k === 'yt' ? ytS(q) : k === 'jm' ? jmS(q) : xS(k, q); } catch (e) { return next(i + 1); }
      Promise.resolve(p).then(function (r) {
        r = (r || []).filter(function (x) { return x.type === 'jm' || x.type === 'yt'; });
        if (!r.length) return next(i + 1);
        found = r; box.innerHTML = r.map(function (s, n) { return '<div class="it"><img src="' + esc(s.thumb || '') + '" alt="" onerror="this.style.visibility=\'hidden\'"><div class="tx"><b>' + esc(s.name) + '</b><small>' + esc(s.artist) + '</small></div><button class="rr-btn pri" data-n="' + n + '">＋</button></div>'; }).join('');
      }).catch(function () { next(i + 1); });
    })(0);
  }
  $('rrGo').onclick = doRoomSearch; $('rrQ1').onkeydown = function (e) { if (e.key === 'Enter') doRoomSearch(); };
  $('rrRes').onclick = function (e) { var b = e.target.closest('[data-n]'); if (b) request(found[+b.getAttribute('data-n')]); };
  $('rrMine').onclick = function () { var s = null; try { s = cur(); } catch (e) { /* ignore */ } if (!s || s._rm) return tgToast('Play a song in the main player first'); request(s); };

  /* ---------- room tab actions ---------- */
  $('rrNameSave').onclick = function () { var n = $('rrName').value.trim().slice(0, 24); if (!n) return; profile.name = n; lsSet('rm_rname', n); send({ t: 'name', name: n }); tgToast('Name updated'); };
  $('rrCopy').onclick = function () { var u = inviteLink(); try { navigator.clipboard.writeText(u); tgToast('🔗 Invite link copied'); } catch (e) { prompt('Copy this invite link:', u); } };
  $('rrShareTg').onclick = function () { window.open('https://t.me/share/url?url=' + encodeURIComponent(inviteLink()) + '&text=' + encodeURIComponent('Join my RUNAK MUSIC room ' + wantRoom + ' 🎧'), '_blank'); };
  $('rrLeave').onclick = function () { if (confirm('Leave this room?')) leaveRoom(false); };
  $('rrClose').onclick = function () { root.classList.remove('on'); };

  function leaveRoom(silent) {
    vcStop(); var wasIn = inRoom && X.joined, rc = wantRoom; closing = true; inRoom = false; clearTimeout(retryT); clearTimeout(X.timer); X.gen++; X.out = []; peersClear(true);
    if (wasIn) { try { post({ room: rc, uid: uid, leave: true }, true); } catch (e) { /* ignore */ } } connected = false; R = null; curItemId = null;
    try { songs = songs.filter(function (s) { return !s._rm; }); index = -1; stopAll(); if (savedRepeat !== null) { repeat = savedRepeat; savedRepeat = null; } try { save(); } catch (e) { /* ignore */ } try { render(); } catch (e) { /* ignore */ } var tgl = document.getElementById('toggle'); if (tgl) tgl.textContent = '▶'; } catch (e) { /* ignore */ }
    root.classList.remove('on'); join.classList.remove('on'); syncBack(); history.replaceState(null, '', location.pathname);
    if (!silent) tgToast('You left the room');
  }

  /* ---------- voice chat (WebRTC mesh, signalling over the room socket) ---------- */
  var ICE = window.RM_ICE || [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  var localStream = null, vcOn = false, muted = false, peers = {};
  function vcStop() { vcOn = false; if (localStream) { localStream.getTracks().forEach(function (t) { t.stop(); }); localStream = null; } peersClear(false); if (connected) send({ t: 'vc', a: 'leave' }); }
  function peersClear(keepVc) { Object.keys(peers).forEach(function (id) { closePeer(id); }); if (!keepVc) { /* nothing */ } }
  function closePeer(id) { var p = peers[id]; if (!p) return; try { p.pc.close(); } catch (e) { /* ignore */ } if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el); delete peers[id]; }
  function mkPeer(id, initiator) {
    var pc = new RTCPeerConnection({ iceServers: ICE }), el = document.createElement('audio'); el.autoplay = true; el.setAttribute('playsinline', ''); $('rrAudios').appendChild(el);
    var p = { pc: pc, el: el, q: [], ready: false }; peers[id] = p;
    if (localStream) localStream.getTracks().forEach(function (t) { pc.addTrack(t, localStream); });
    pc.ontrack = function (e) { el.srcObject = e.streams[0]; var pr = el.play(); if (pr && pr.catch) pr.catch(function () { }); };
    pc.onicecandidate = function (e) { if (e.candidate) send({ t: 'rtc', to: id, data: { cand: e.candidate } }); };
    pc.onconnectionstatechange = function () { if (pc.connectionState === 'failed') { closePeer(id); setTimeout(vcReconcile, 1500); } };
    if (initiator) pc.createOffer().then(function (o) { return pc.setLocalDescription(o).then(function () { send({ t: 'rtc', to: id, data: { sdp: pc.localDescription } }); }); }).catch(function () { });
    return p;
  }
  function onRtc(from, d) {
    if (!vcOn || !d) return; var p = peers[from];
    if (d.sdp) {
      if (d.sdp.type === 'offer') { if (p) closePeer(from); p = mkPeer(from, false); p.pc.setRemoteDescription(d.sdp).then(function () { p.ready = true; p.q.forEach(function (c) { p.pc.addIceCandidate(c).catch(function () { }); }); p.q = []; return p.pc.createAnswer(); }).then(function (a) { return p.pc.setLocalDescription(a).then(function () { send({ t: 'rtc', to: from, data: { sdp: p.pc.localDescription } }); }); }).catch(function () { }); }
      else if (p) p.pc.setRemoteDescription(d.sdp).then(function () { p.ready = true; p.q.forEach(function (c) { p.pc.addIceCandidate(c).catch(function () { }); }); p.q = []; }).catch(function () { });
    } else if (d.cand && p) { if (p.ready) p.pc.addIceCandidate(d.cand).catch(function () { }); else p.q.push(d.cand); }
  }
  function vcReconcile() { // make sure we are connected to everyone in voice chat (the member with the smaller id starts each call)
    if (!vcOn || !R || !localStream) return;
    var inVc = {}; R.members.forEach(function (m) { if (m.vc && m.id !== uid) inVc[m.id] = 1; });
    Object.keys(peers).forEach(function (id) { if (!inVc[id]) closePeer(id); });
    var mine = me(); if (!mine || !mine.vc) return;
    Object.keys(inVc).forEach(function (id) { if (!peers[id] && uid < id) mkPeer(id, true); });
  }
  function setMuted(v) { muted = v; if (localStream) localStream.getAudioTracks().forEach(function (t) { t.enabled = !v; }); if (vcOn) send({ t: 'vc', a: 'mute', v: v }); renderVc(); }
  function renderVc() {
    if (!R) return; var n = R.members.filter(function (m) { return m.vc; }).length;
    var chip = $('rrVcChip'); chip.style.display = n ? '' : 'none'; chip.textContent = '🎙 VC (' + n + ')';
    $('rrVcSub').textContent = n ? n + ' connected' : 'Talk while you listen';
    $('rrVcBtn').textContent = vcOn ? 'Leave' : 'Join'; $('rrVcBtn').className = 'rr-btn ' + (vcOn ? 'red' : 'pri');
    var mb = $('rrMute'); mb.style.display = vcOn ? '' : 'none'; mb.textContent = muted ? '🔇 Unmute' : '🎤 Mute'; mb.className = 'rr-btn' + (muted ? ' red' : ' on');
  }
  $('rrVcBtn').onclick = function () {
    if (vcOn) { vcStop(); renderVc(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) return tgToast('Voice chat is not supported in this browser');
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }).then(function (s) {
      localStream = s; vcOn = true; muted = false; send({ t: 'vc', a: 'join' }); renderVc(); tgToast('🎙 You joined voice chat');
    }).catch(function () { tgToast('Microphone permission is needed for voice chat'); });
  };
  $('rrMute').onclick = function () { setMuted(!muted); };

  /* ---------- boot ---------- */
  function boot() {
    upgradeSection();
    var c = qs.get('room'); if (c && /^[A-Za-z0-9]{4,12}$/.test(c) && !inRoom) setTimeout(function () { openJoin(c.toUpperCase()); }, 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.RunakRoom = { open: openJoin, request: request, leave: leaveRoom, _state: function () { return { R: R, uid: uid, connected: connected, cfg: cfg }; } };
})();
