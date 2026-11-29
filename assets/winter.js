/* RUNAK MUSIC · Winter Update ❄️
   Winter mode (frost glow, string lights, richer snowfall, icy accent) · catchable golden snowflakes ·
   17 winter achievements with ranks · winter music vibes.
   Self-contained: loads after index.html, never throws into the main app.
   Progress is stored only on this device (key "rm_winter", per account) and is included in Backup/Restore. */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var reduced = false;
  try { reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches); } catch (e) {}

  /* ---------- storage helpers ---------- */
  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : v; } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function pre() { try { return typeof ns === 'function' ? ns() : ''; } catch (e) { return ''; } }
  function dkey(t) { var x = t || new Date(); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function say(m) { try { if (typeof toast === 'function') toast(m); } catch (e) {} }

  /* ---------- season / mode ---------- */
  function seasonId() { var n = new Date(); return n.getMonth() <= 1 ? n.getFullYear() - 1 : n.getFullYear(); }
  function inSeason() { var n = new Date(), m = n.getMonth(); return (m === 10 && n.getDate() >= 20) || m === 11 || m === 0 || m === 1; }
  function mode() { var m = lsGet('rm_wmode', 'auto'); return m === 'on' || m === 'off' ? m : 'auto'; }
  function winterOn() { var m = mode(); return m === 'on' || (m === 'auto' && inSeason()); }
  function opt(name) { return lsGet('rm_w' + name, '1') !== '0'; } // lights, frost, gold

  /* ---------- achievements ---------- */
  var DEFS = [
    ['first_flake', '❄️', 'First Snowfall', 'Step into Winter Mode', 'opens', 1],
    ['cozy_start', '☕', 'Cozy Start', 'Play your first song this winter', 'plays', 1],
    ['carol', '🎄', 'Carol Collector', 'Play 10 songs', 'plays', 10],
    ['snow_dj', '🎧', 'Snow DJ', 'Play 50 songs', 'plays', 50],
    ['fireside', '🔥', 'Fireside Listener', 'Listen for 30 minutes', 'sec', 1800],
    ['blizzard', '🌨️', 'Blizzard Marathon', 'Listen for 3 hours', 'sec', 10800],
    ['night_owl', '🌙', 'Polar Night Owl', 'Listen 20 min between 10 PM and 4 AM', 'night', 1200],
    ['catcher', '🧤', 'Flake Catcher', 'Catch 5 golden snowflakes', 'caught', 5],
    ['snowman', '☃️', 'Snowman Builder', 'Catch 25 golden snowflakes', 'caught', 25],
    ['warm_heart', '💝', 'Warm Heart', 'Like 5 different songs', 'likes', 5],
    ['explorer', '🧊', 'Ice Explorer', 'Search 10 times', 'searches', 10],
    ['lantern', '🏮', 'Lyric Lantern', 'Open synced lyrics', 'lyrics', 1],
    ['streak', '🕯️', 'Winter Streak', 'Listen 7 days in a row', 'streak', 7],
    ['eve', '🎁', 'Christmas Eve', 'Play a song on 24 December', 'eve', 1],
    ['xmas', '🎅', 'Merry Christmas', 'Play a song on 25 December', 'xmas', 1],
    ['newyear', '🎆', 'New Year Countdown', 'Play a song on 31 Dec or 1 Jan', 'ny', 1],
    ['legend', '👑', 'Winter Legend', 'Unlock every other achievement', 'legend', 16]
  ].map(function (a) { return { id: a[0], ic: a[1], name: a[2], desc: a[3], k: a[4], goal: a[5] }; });
  var RANKS = [[0, '❄️ Snowflake'], [3, '🧣 Frostling'], [6, '⛷️ Snow Ranger'], [10, '🛡️ Ice Warden'], [16, '👑 Winter Legend']];

  var cache = null;
  function blank() { return { u: {}, c: { opens: 0, plays: 0, sec: 0, night: 0, caught: 0, searches: 0, lyrics: 0, eve: 0, xmas: 0, ny: 0, days: {}, likedIds: {} } }; }
  function S() {
    var k = pre() + 'rm_winter';
    if (cache && cache.k === k) return cache.s;
    var s = null;
    try { s = JSON.parse(lsGet(k, 'null')); } catch (e) {}
    if (!s || typeof s !== 'object' || !s.c || !s.u) s = blank();
    var b = blank(); for (var x in b.c) if (s.c[x] === undefined) s.c[x] = b.c[x];
    cache = { k: k, s: s };
    return s;
  }
  function save() {
    var s = S(), ds = Object.keys(s.c.days).sort();
    while (ds.length > 120) delete s.c.days[ds.shift()];
    var ids = Object.keys(s.c.likedIds); if (ids.length > 200) ids.slice(0, ids.length - 200).forEach(function (i) { delete s.c.likedIds[i]; });
    lsSet(cache.k, JSON.stringify(s));
  }
  function streak(s) {
    var n = 0, t = Date.now();
    for (var i = 0; i < 120; i++) {
      if ((s.c.days[dkey(new Date(t - i * 864e5))] || 0) >= 30) n++; else if (i > 0) break;
    }
    return n;
  }
  function unlocked(s) { var n = 0; DEFS.forEach(function (a) { if (a.id !== 'legend' && s.u[a.id]) n++; }); return n; }
  function val(a, s) {
    if (a.k === 'streak') return streak(s);
    if (a.k === 'likes') return Object.keys(s.c.likedIds).length;
    if (a.k === 'legend') return unlocked(s);
    return s.c[a.k] || 0;
  }
  function rank(s) { var n = unlocked(s), r = RANKS[0][1]; RANKS.forEach(function (x) { if (n >= x[0]) r = x[1]; }); return r; }

  function evaluate() {
    var s = S(), fresh = [];
    DEFS.forEach(function (a) { if (!s.u[a.id] && val(a, s) >= a.goal) { s.u[a.id] = Date.now(); fresh.push(a); } });
    if (fresh.length) { save(); fresh.forEach(showUnlock); refreshUI(); }
  }
  function track(kind, n) {
    if (!winterOn()) return;
    try { var s = S(); s.c[kind] = (s.c[kind] || 0) + (n == null ? 1 : n); save(); evaluate(); } catch (e) {}
  }

  /* ---------- styles ---------- */
  var css = '' +
    '#wFrost{position:fixed;inset:0;pointer-events:none;z-index:6;display:none;box-shadow:inset 0 0 90px rgba(170,225,255,.14),inset 0 0 240px rgba(90,170,255,.08);overflow:hidden}' +
    '#wFrost i{position:absolute;top:-22%;left:-10%;width:60%;height:55%;border-radius:50%;filter:blur(40px);will-change:transform;opacity:.24;background:#38bdf8;animation:wAur 15s ease-in-out infinite alternate}' +
    '#wFrost i:nth-child(2){left:42%;background:#7c5cff;animation-duration:20s;animation-delay:-6s}' +
    '#wFrost i:nth-child(3){left:18%;width:42%;background:#4ade80;opacity:.12;animation-duration:24s;animation-delay:-11s}' +
    '@keyframes wAur{to{transform:translate(18%,10%) scale(1.15)}}' +
    '.w-on.w-frost #wFrost{display:block}' +
    '#wLights{position:fixed;top:0;left:0;right:0;height:30px;pointer-events:none;z-index:9;display:none;overflow:hidden}' +
    '.w-on.w-lights #wLights{display:block}' +
    '#wLights svg{position:absolute;left:0;top:0;width:100%;height:100%}' +
    '#wLights b{position:absolute;width:7px;height:10px;border-radius:50% 50% 55% 55%;transform:translate(-50%,0);background:currentColor;box-shadow:0 0 8px 2px currentColor;animation:wTw 2.6s ease-in-out infinite}' +
    '@keyframes wTw{50%{opacity:.35;transform:translate(-50%,0) scale(.85)}}' +
    '.w-on .brand-icon::after{content:"❄";font-size:.7em;margin-left:3px;color:#bfe9ff}' +
    '#wGold{position:fixed;inset:0;pointer-events:none;z-index:8;overflow:hidden}' +
    '.w-gf{position:absolute;top:-50px;font-size:28px;line-height:1;padding:10px;margin:-10px;pointer-events:auto;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;' +
    'filter:drop-shadow(0 0 8px #ffd166) drop-shadow(0 0 16px #ffb703);animation:wFall linear forwards}' +
    '@keyframes wFall{to{transform:translate(var(--dx,0),calc(100vh + 90px)) rotate(360deg)}}' +
    '.w-gf.rm{animation:wPop .45s ease-out forwards!important}' +
    '@keyframes wPop{to{transform:scale(1.9);opacity:0}}' +
    '@keyframes wFade{0%,100%{opacity:0}12%,85%{opacity:1}}' +
    '@media (prefers-reduced-motion:reduce){.w-gf{top:var(--ty,40%);animation:wFade 12s linear forwards}#wLights b{animation:none}#wFrost i{animation:none}}' +
    '.w-plus{position:fixed;z-index:130;pointer-events:none;font-weight:800;color:#fff;text-shadow:0 0 10px #38bdf8;animation:wPlus .9s ease-out forwards}' +
    '@keyframes wPlus{to{transform:translateY(-46px);opacity:0}}' +
    /* modal */
    '#wModal{position:fixed;inset:0;background:#000a;display:none;align-items:center;justify-content:center;z-index:85;padding:14px;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}' +
    '#wModal.open{display:flex}' +
    '#wCard{width:min(540px,100%);max-height:90vh;overflow:auto;background:linear-gradient(170deg,#0e2036,#0a1224 55%,#0b0a1f);border:1px solid #7dd3fc55;border-radius:22px;padding:16px;box-shadow:0 20px 70px #000c,0 0 44px #38bdf822;color:#e6f4ff;font-family:inherit}' +
    '#wHead{display:flex;align-items:center;justify-content:space-between;gap:10px}' +
    '#wHead b{font-size:17px}#wX{background:#ffffff14;border:0;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:14px}' +
    '.w-rank{margin:10px 0 4px;display:flex;align-items:center;justify-content:space-between;font-size:13px;color:#bfe3ff}.w-rank b{color:#fff;font-size:15px}' +
    '.w-bar{height:7px;border-radius:9px;background:#ffffff1a;overflow:hidden}.w-bar i{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#38bdf8,#e0f4ff)}' +
    '.w-tabs{display:flex;gap:6px;margin:12px 0}.w-tabs button{flex:1;padding:8px 4px;border-radius:12px;border:1px solid #7dd3fc33;background:#ffffff0d;color:#cfe9ff;font-size:12.5px;font-weight:700;cursor:pointer}' +
    '.w-tabs button.on{background:linear-gradient(135deg,#38bdf8,#7c9cff);color:#04101f;border-color:transparent}' +
    '.w-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}' +
    '.w-a{border-radius:16px;padding:12px 10px;text-align:center;background:#7dd3fc12;border:1px solid #7dd3fc30}' +
    '.w-a .em{font-size:32px;line-height:1.2}.w-a b{display:block;font-size:12.5px;margin-top:5px;color:#fff}.w-a small{display:block;font-size:11px;margin-top:3px;color:#a9cbe8;min-height:28px}' +
    '.w-a .w-bar{margin-top:8px;height:5px}.w-a em{display:block;font-style:normal;font-size:10.5px;color:#8fb8dc;margin-top:4px}' +
    '.w-a.ok{background:linear-gradient(160deg,#16456e,#0f2a4a);border-color:#ffd166aa;box-shadow:0 0 18px #ffd16622}.w-a.ok em{color:#ffd166}' +
    '.w-a.lock .em{filter:grayscale(1);opacity:.45}' +
    '.w-pin{margin-top:8px;padding:5px 9px;border-radius:10px;border:1px solid #ffd16699;background:#ffd16614;color:#ffe9a8;font-size:11px;font-weight:700;cursor:pointer}' +
    '.w-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 4px;border-bottom:1px solid #ffffff12;font-size:13.5px}' +
    '.w-row small{display:block;color:#8fb8dc;font-size:11px;margin-top:2px}' +
    '.w-seg{display:flex;gap:5px}.w-seg button,.w-btn{padding:7px 11px;border-radius:11px;border:1px solid #7dd3fc40;background:#ffffff0d;color:#e6f4ff;font-size:12px;font-weight:700;cursor:pointer}' +
    '.w-seg button.on{background:#38bdf8;color:#04101f;border-color:transparent}' +
    '.w-btn{margin-top:10px;background:linear-gradient(135deg,#38bdf8,#7c9cff);color:#04101f;border:0}' +
    '.w-chips{display:flex;flex-wrap:wrap;gap:8px}.w-chips button{padding:10px 13px;border-radius:14px;border:1px solid #7dd3fc40;background:#ffffff0d;color:#e6f4ff;font-size:13px;font-weight:600;cursor:pointer}' +
    '.w-news li{margin:7px 0;font-size:13.5px;line-height:1.45;color:#d6ebff}.w-news{padding-left:18px;margin:8px 0}' +
    '.pb-badge.wb{background:linear-gradient(160deg,#10365a,#0a1a30);border-color:#7dd3fc66}.pb-badge.wb.lock{background:#ffffff0d;border-color:#ffffff1f}' +
    /* unlock card */
    '#wUnlock{position:fixed;top:14px;left:50%;z-index:140;width:min(340px,calc(100% - 24px));transform:translate(-50%,-140%);transition:transform .5s cubic-bezier(.2,1.2,.3,1);display:flex;gap:12px;align-items:center;padding:12px 14px;border-radius:18px;background:linear-gradient(135deg,#123a63,#0a1a30);border:1px solid #ffd166aa;box-shadow:0 10px 40px #000a,0 0 30px #38bdf844;color:#fff;cursor:pointer}' +
    '#wUnlock.show{transform:translate(-50%,0)}#wUnlock .em{font-size:34px}#wUnlock small{display:block;color:#ffd166;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;font-weight:800}' +
    '#wUnlock b{display:block;font-size:15px}#wUnlock span{font-size:12px;color:#bfe3ff}' +
    '.w-spark{position:fixed;z-index:139;pointer-events:none;font-size:16px;animation:wSpark 1.1s ease-out forwards}' +
    '@keyframes wSpark{to{transform:translate(var(--x),var(--y)) rotate(200deg);opacity:0}}';
  var st = d.createElement('style'); st.id = 'wStyle'; st.textContent = css; d.head.appendChild(st);

  /* ---------- decorations ---------- */
  var frost = d.createElement('div'); frost.id = 'wFrost'; frost.setAttribute('aria-hidden', 'true'); frost.innerHTML = '<i></i><i></i><i></i>'; d.body.appendChild(frost);
  var lights = d.createElement('div'); lights.id = 'wLights'; lights.setAttribute('aria-hidden', 'true'); d.body.appendChild(lights);
  var gold = d.createElement('div'); gold.id = 'wGold'; d.body.appendChild(gold);
  var COL = ['#ff5d73', '#ffd166', '#4cc9f0', '#80ed99', '#c77dff'];
  function buildLights() {
    var W = Math.max(320, innerWidth), seg = 92, n = Math.ceil(W / seg), p = 'M0 2', h = '', i, c = 0;
    for (i = 0; i < n; i++) {
      var x = i * seg; p += ' Q' + (x + 46) + ' 18 ' + (x + seg) + ' 2';
      [[.25, 8], [.5, 10], [.75, 8]].forEach(function (b) {
        h += '<b style="left:' + (x + seg * b[0]).toFixed(0) + 'px;top:' + (b[1] - 1) + 'px;color:' + COL[c % COL.length] + ';animation-delay:-' + ((c * 0.53) % 2.6).toFixed(2) + 's"></b>'; c++;
      });
    }
    lights.innerHTML = '<svg viewBox="0 0 ' + (n * seg) + ' 30" preserveAspectRatio="none"><path d="' + p + '" fill="none" stroke="#1d3a55" stroke-width="1.6"/></svg>' + h;
  }
  var rsz = 0; addEventListener('resize', function () { clearTimeout(rsz); rsz = setTimeout(function () { if (root.classList.contains('w-on')) buildLights(); }, 250); });

  /* ---------- golden snowflakes ---------- */
  var goldT = 0;
  function spawnGold() {
    if (!winterOn() || !opt('gold') || d.hidden) return;
    var el = d.createElement('span'); el.className = 'w-gf'; el.textContent = '❄️'; el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Golden snowflake — tap to catch');
    var x = 6 + Math.random() * 84, dur = 9 + Math.random() * 5;
    el.style.left = x + '%'; el.style.setProperty('--dx', (Math.random() * 120 - 60).toFixed(0) + 'px'); el.style.setProperty('--ty', (15 + Math.random() * 60).toFixed(0) + '%');
    if (!reduced) el.style.animationDuration = dur + 's';
    el.style.color = '#ffd166';
    var gone = function () { if (el.parentNode) el.parentNode.removeChild(el); };
    el.addEventListener('animationend', function (e) { if (e.animationName !== 'wPop') gone(); });
    el.addEventListener('click', function (e) {
      e.stopPropagation(); if (el.classList.contains('rm')) return;
      el.classList.add('rm'); setTimeout(gone, 450);
      var r = el.getBoundingClientRect(), p = d.createElement('div'); p.className = 'w-plus'; p.textContent = '+1 ❄️'; p.style.left = r.left + 'px'; p.style.top = r.top + 'px'; d.body.appendChild(p); setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 950);
      track('caught', 1);
      var n = S().c.caught; if (n === 1 || n % 5 === 0) say('❄️ Golden snowflakes caught: ' + n);
    });
    gold.appendChild(el);
    if (gold.children.length > 4) gold.removeChild(gold.firstChild);
  }
  function scheduleGold(first) {
    clearTimeout(goldT);
    if (!winterOn()) return;
    goldT = setTimeout(function () { spawnGold(); scheduleGold(false); }, first ? 9000 : 20000 + Math.random() * 20000);
  }

  /* ---------- apply winter mode ---------- */
  function apply(userTurnedOn) {
    var on = winterOn();
    root.classList.toggle('w-on', on);
    root.classList.toggle('w-lights', on && opt('lights'));
    root.classList.toggle('w-frost', on && opt('frost'));
    if (on) {
      buildLights();
      var sid = 'rm_wseason_' + seasonId(), firstOfSeason = lsGet(sid, '') !== '1';
      if (userTurnedOn || firstOfSeason) {
        lsSet(sid, '1');
        try { var acc = lsGet('rm_accent', 'purple'); if (acc !== 'winter') { lsSet('rm_wprevacc', acc); if (window.applyAccent) window.applyAccent('winter'); } } catch (e) {}
        try { if (window.snowSet && !(window.snowOn && snowOn())) snowSet(true); } catch (e) {}
      }
      scheduleGold(true);
    } else {
      clearTimeout(goldT); gold.innerHTML = '';
      if (userTurnedOn === false) { try { if (lsGet('rm_accent', '') === 'winter') { var pv = lsGet('rm_wprevacc', 'purple'); if (window.applyAccent) window.applyAccent(pv === 'winter' ? 'purple' : pv); } } catch (e) {} }
    }
    refreshUI();
  }
  function setMode(m) {
    var was = winterOn(); lsSet('rm_wmode', m); var now = winterOn();
    apply(now && !was ? true : (!now && was ? false : undefined));
    if (now && !was) track('opens', 1);
  }

  /* ---------- unlock popup ---------- */
  var uq = [], uBusy = false;
  var uEl = d.createElement('div'); uEl.id = 'wUnlock'; uEl.setAttribute('role', 'status'); d.body.appendChild(uEl);
  uEl.onclick = function () { uEl.classList.remove('show'); openModal('ach'); };
  function showUnlock(a) { uq.push(a); if (!uBusy) nextUnlock(); }
  function nextUnlock() {
    var a = uq.shift(); if (!a) { uBusy = false; return; }
    uBusy = true;
    uEl.innerHTML = '<div class="em">' + a.ic + '</div><div><small>Winter achievement unlocked</small><b>' + esc(a.name) + '</b><span>' + esc(a.desc) + '</span></div>';
    uEl.classList.add('show');
    if (!reduced) {
      var r = uEl.getBoundingClientRect(), cx = r.left + 40, cy = r.top + r.height / 2;
      for (var i = 0; i < 14; i++) {
        var sp = d.createElement('span'), ang = Math.random() * 6.28, dist = 50 + Math.random() * 90;
        sp.className = 'w-spark'; sp.textContent = ['❄️', '✨', '❅'][i % 3]; sp.style.left = cx + 'px'; sp.style.top = cy + 'px';
        sp.style.setProperty('--x', Math.cos(ang) * dist + 'px'); sp.style.setProperty('--y', Math.sin(ang) * dist + 'px');
        d.body.appendChild(sp); (function (n) { setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 1200); })(sp);
      }
    }
    setTimeout(function () { uEl.classList.remove('show'); setTimeout(nextUnlock, 600); }, 4600);
  }

  /* ---------- panel ---------- */
  var modal = d.createElement('div'); modal.id = 'wModal';
  modal.innerHTML = '<div id="wCard" role="dialog" aria-label="Winter"><div id="wHead"><b>❄️ Winter Update</b><button id="wX" type="button" aria-label="Close">✕</button></div><div id="wBody"></div></div>';
  d.body.appendChild(modal);
  var tab = 'ach';
  function closeModal() { modal.classList.remove('open'); }
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  d.getElementById('wX').onclick = closeModal;
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('open')) closeModal(); });

  function achCard(a, s) {
    var v = val(a, s), ok = !!s.u[a.id], pct = Math.min(100, Math.round(v / a.goal * 100));
    var when = ok ? 'Unlocked ' + new Date(s.u[a.id]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : (a.k === 'sec' || a.k === 'night' ? Math.floor(Math.min(v, a.goal) / 60) + ' / ' + Math.round(a.goal / 60) + ' min' : Math.min(v, a.goal) + ' / ' + a.goal);
    return '<div class="w-a ' + (ok ? 'ok' : 'lock') + '"><div class="em">' + a.ic + '</div><b>' + esc(a.name) + '</b><small>' + esc(a.desc) + '</small>' +
      '<div class="w-bar"><i style="width:' + (ok ? 100 : pct) + '%"></i></div><em>' + (ok ? '✔ ' : '') + when + '</em>' +
      (ok && window.rmProfile ? '<button type="button" class="w-pin" data-wpin="' + a.id + '">' + (window.rmProfile.isPinned(a.id) ? '📌 Pinned' : '📍 Pin to profile') + '</button>' : '') + '</div>';
  }
  function tabAch() {
    var s = S(), n = unlocked(s), tot = DEFS.length - 1;
    var h = '<div class="w-rank"><span>Rank <b>' + rank(s) + '</b></span><span>' + (s.u.legend ? tot + 1 : n) + ' / ' + DEFS.length + '</span></div><div class="w-bar"><i style="width:' + Math.round((n + (s.u.legend ? 1 : 0)) / DEFS.length * 100) + '%"></i></div>';
    if (!winterOn()) h += '<p style="font-size:12.5px;color:#ffd166;margin:12px 0 0">Winter Mode is off, so progress is paused. Turn it on in the <b>Winter mode</b> tab to keep earning.</p>';
    h += '<p style="font-size:12px;color:#8fb8dc;margin:10px 0 12px">Listen, search, like songs and tap the golden ❄️ snowflakes that drift across the screen.</p>';
    h += '<div class="w-grid">' + DEFS.map(function (a) { return achCard(a, s); }).join('') + '</div>';
    return h + '<p style="font-size:11px;color:#6f93b5;margin:12px 0 0">Progress stays on this device and is included in Backup / Restore.</p>';
  }
  function seg(name, cur, items) {
    return '<div class="w-seg">' + items.map(function (i) { return '<button type="button" data-ws="' + name + '" data-v="' + i[0] + '" class="' + (cur === i[0] ? 'on' : '') + '">' + i[1] + '</button>'; }).join('') + '</div>';
  }
  function tabMode() {
    var onoff = function (n) { return seg(n, opt(n) ? '1' : '0', [['1', 'On'], ['0', 'Off']]); };
    var snow = false; try { snow = !!(window.snowOn && snowOn()); } catch (e) {}
    return '<div class="w-row"><div>Winter mode<small>Icy accent, frost glow, lights, golden snowflakes. Auto turns on 20 Nov – end of Feb.</small></div>' + seg('mode', mode(), [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']]) + '</div>' +
      '<div class="w-row"><div>Snowfall<small>Falling snow over the player</small></div>' + seg('snow', snow ? '1' : '0', [['1', 'On'], ['0', 'Off']]) + '</div>' +
      '<div class="w-row"><div>String lights<small>Twinkling garland at the top</small></div>' + onoff('lights') + '</div>' +
      '<div class="w-row"><div>Frost glow<small>Icy edges and a soft aurora</small></div>' + onoff('frost') + '</div>' +
      '<div class="w-row"><div>Golden snowflakes<small>Tap them to earn achievements</small></div>' + onoff('gold') + '</div>';
  }
  var VIBES = [['❄️ Lofi snow', 'lofi snow chill beats'], ['🎄 Christmas hits', 'christmas songs'], ['☕ Cozy acoustic', 'cozy acoustic winter'], ['🌨️ Winter piano', 'winter piano instrumental'], ['🔥 Fireplace jazz', 'fireplace jazz'], ['💕 Bollywood winter love', 'bollywood romantic winter songs'], ['🎿 Chill winter mix', 'chill winter playlist'], ['🎆 New Year party', 'new year party songs']];
  function tabVibes() {
    return '<p style="font-size:12.5px;color:#a9cbe8;margin:0 0 12px">Tap a vibe to search and start playing.</p><div class="w-chips">' + VIBES.map(function (v, i) { return '<button type="button" data-wv="' + i + '">' + esc(v[0]) + '</button>'; }).join('') + '</div>';
  }
  function tabNew() {
    return '<p style="margin:4px 0 0;font-size:14px">The <b>Winter Update</b> is here ❄️</p><ul class="w-news">' +
      '<li>🏆 <b>17 winter achievements</b> and ranks from Snowflake to Winter Legend</li>' +
      '<li>✨ <b>Golden snowflakes</b> drift down now and then. Tap one to catch it.</li>' +
      '<li>🎄 <b>Winter Mode</b>: icy accent, frost glow, twinkling string lights, richer snowfall</li>' +
      '<li>🎧 <b>Winter vibes</b> one-tap searches for cozy, Christmas and New Year music</li>' +
      '<li>🛠️ Bug fixes: accent colours, snow setting, special characters in titles, offline cache</li></ul>' +
      '<button class="w-btn" type="button" data-wtab="ach">See my achievements</button>';
  }
  function render() {
    var body = d.getElementById('wBody'); if (!body) return;
    var tabs = [['ach', '🏆 Achievements'], ['mode', '🎄 Winter mode'], ['vibe', '🎧 Vibes']];
    if (tab === 'new') tabs.unshift(['new', '✨ New']);
    body.innerHTML = '<div class="w-tabs">' + tabs.map(function (t) { return '<button type="button" data-wtab="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      (tab === 'ach' ? tabAch() : tab === 'mode' ? tabMode() : tab === 'vibe' ? tabVibes() : tabNew());
  }
  function openModal(t) { tab = t || 'ach'; render(); modal.classList.add('open'); var c = d.getElementById('wCard'); if (c) c.scrollTop = 0; }
  function refreshUI() { if (modal.classList.contains('open')) { var c = d.getElementById('wCard'), y = c ? c.scrollTop : 0; render(); if (c) c.scrollTop = y; } }

  modal.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var pn = t.closest('[data-wpin]'); if (pn && window.rmProfile) { window.rmProfile.togglePin(pn.dataset.wpin); render(); return; }
    var b = t.closest('[data-wtab]'); if (b) { tab = b.dataset.wtab; render(); return; }
    var s = t.closest('[data-ws]');
    if (s) {
      var k = s.dataset.ws, v = s.dataset.v;
      if (k === 'mode') setMode(v);
      else if (k === 'snow') { try { if (window.snowSet) snowSet(v === '1'); if (window.syncPanelState) syncPanelState(); } catch (x) {} }
      else { lsSet('rm_w' + k, v); apply(); }
      render(); return;
    }
    var vb = t.closest('[data-wv]');
    if (vb) {
      var q = VIBES[+vb.dataset.wv][1]; closeModal();
      try { var inp = d.getElementById('search'); if (inp) inp.value = q; if (typeof handleInput === 'function') handleInput(q); } catch (x) {}
    }
  });
  d.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('[data-w-open]')) { openModal('ach'); return; }
    if (t.closest('#fxWinter')) { var o = d.getElementById('slidePanelOverlay'); if (o) o.click(); openModal('ach'); }
  });

  /* section inside the profile / Premium panel */
  function sectionHTML() {
    try {
      var s = S(), n = unlocked(s) + (s.u.legend ? 1 : 0);
      var items = DEFS.slice(0, 8).map(function (a) {
        var ok = !!s.u[a.id], v = Math.min(val(a, s), a.goal);
        return '<div class="pb-badge wb' + (ok ? '' : ' lock') + '"><div class="em">' + a.ic + '</div><b>' + esc(a.name) + '</b><small>' + (ok ? 'Earned ✔' : (a.k === 'sec' || a.k === 'night' ? Math.floor(v / 60) + ' / ' + Math.round(a.goal / 60) + ' min' : v + ' / ' + a.goal)) + '</small></div>';
      }).join('');
      return '<button class="pb-h open" data-pbsec type="button">❄️ Winter achievements <i>⌄</i></button>' +
        '<div class="pb-sec open"><div class="pb-sub">Rank: ' + rank(s) + ' · ' + n + ' / ' + DEFS.length + ' unlocked. Tap the golden snowflakes and keep listening.</div><div class="pb-badges">' + items + '</div>' +
        '<button class="w-btn" type="button" data-w-open style="margin:4px 0 0">View all winter achievements</button></div>';
    } catch (e) { return ''; }
  }

  /* ---------- hooks into the player ---------- */
  function playingNow() {
    try {
      var s = cur(); if (!s || s.type === 'embed') return false;
      if (isYT(s)) return !!(ytReady && ytp && ytp.getPlayerState && ytp.getPlayerState() === 1);
      return !audio.paused && !!audio.src;
    } catch (e) { return false; }
  }
  var lastPlay = { id: '', t: 0 };
  function onPlay() {
    if (!winterOn()) return;
    var s = cur(); if (!s) return;
    var id = sid(s), now = Date.now();
    if (lastPlay.id === id && now - lastPlay.t < 2500) return;
    lastPlay = { id: id, t: now };
    var n = new Date(), m = n.getMonth(), dd = n.getDate(), c = S().c;
    if (m === 11 && dd === 24) c.eve = 1;
    if (m === 11 && dd === 25) c.xmas = 1;
    if ((m === 11 && dd === 31) || (m === 0 && dd === 1)) c.ny = 1;
    track('plays', 1);
  }
  if (typeof window.play === 'function') { var _p = window.play; window.play = function () { var r = _p.apply(this, arguments); try { onPlay(); } catch (e) {} return r; }; }
  if (typeof window.doSearch === 'function') { var _s = window.doSearch; window.doSearch = function (q) { try { if (q && String(q).length > 1) track('searches', 1); } catch (e) {} return _s.apply(this, arguments); }; }
  var heart = d.getElementById('heart');
  if (heart) heart.addEventListener('click', function () {
    setTimeout(function () { try { var s = cur(); if (s && liked.has(sid(s)) && winterOn()) { var c = S().c, id = sid(s); if (!c.likedIds[id]) { c.likedIds[id] = 1; save(); evaluate(); } } } catch (e) {} }, 80);
  }, true);
  var lb = d.getElementById('lyrBox');
  if (lb && window.MutationObserver) {
    var wasOpen = false;
    new MutationObserver(function () { var o = lb.classList.contains('open'); if (o && !wasOpen) track('lyrics', 1); wasOpen = o; }).observe(lb, { attributes: true, attributeFilter: ['class'] });
  }
  setInterval(function () {
    if (!winterOn() || !playingNow()) return;
    try {
      var s = S(), k = dkey(), h = new Date().getHours();
      s.c.sec += 5; s.c.days[k] = (s.c.days[k] || 0) + 5; if (h >= 22 || h < 4) s.c.night += 5;
      save(); evaluate();
    } catch (e) {}
  }, 5000);

  /* ---------- start ---------- */
  window.rmWinter = { all: function () { var s = S(); return DEFS.map(function (a) { return { id: a.id, ic: a.ic, name: a.name, desc: a.desc, done: !!s.u[a.id], when: s.u[a.id] || 0, val: Math.min(val(a, s), a.goal), goal: a.goal }; }); }, open: openModal, track: track, winterOn: winterOn, sectionHTML: sectionHTML, state: function () { return S(); } };
  apply();
  if (winterOn()) track('opens', 1);

  /* one-time announcement, shown only when nothing else is on screen */
  (function announce() {
    var key = 'rm_wseen_' + seasonId();
    if (lsGet(key, '') === '1' || !winterOn()) return;
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      var busy = false;
      ['login', 'upg', 'pm', 'sbox'].forEach(function (id) { var e = d.getElementById(id); if (e && getComputedStyle(e).display !== 'none') busy = true; });
      if (!busy) { clearInterval(t); lsSet(key, '1'); openModal('new'); }
      else if (tries > 20) clearInterval(t);
    }, 2500);
  })();
})();
