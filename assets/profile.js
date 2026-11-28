/* RUNAK MUSIC · Profile
   Instagram-style profile: avatar, bio, stats, pinned achievements (highlights) and a grid of lyrics videos.
   Videos are saved in this browser (IndexedDB), per account, so they stay on this device.
   Self-contained: loads after index.html, never throws into the main app. */
(function () {
  'use strict';
  var d = document;
  function g(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function say(m) { try { if (typeof toast === 'function') toast(m); } catch (e) {} }
  function pre() { try { return typeof ns === 'function' ? ns() : ''; } catch (e) { return ''; } }
  function acc() { return pre() || 'guest:'; }
  function uname() { try { return (user && user.name) || 'Guest'; } catch (e) { return 'Guest'; } }
  var MAX_MB = 150, MAX_PINS = 3;

  /* ---------- small profile record (bio, pins) in localStorage ---------- */
  function mkey() { return pre() + 'rm_profile'; }
  function meta() {
    var m = null; try { m = JSON.parse(localStorage.getItem(mkey()) || 'null'); } catch (e) {}
    if (!m || typeof m !== 'object') m = {};
    if (!Array.isArray(m.pins)) m.pins = [];
    if (typeof m.bio !== 'string') m.bio = '';
    return m;
  }
  function saveMeta(m) { try { localStorage.setItem(mkey(), JSON.stringify(m)); } catch (e) {} }
  function isPinned(id) { return meta().pins.indexOf(id) > -1; }
  function togglePin(id) {
    var m = meta(), i = m.pins.indexOf(id);
    if (i > -1) { m.pins.splice(i, 1); saveMeta(m); say('Unpinned'); }
    else {
      if (m.pins.length >= MAX_PINS) { say('You can pin up to ' + MAX_PINS + ' achievements. Unpin one first.'); return false; }
      m.pins.push(id); saveMeta(m); say('📌 Pinned to your profile');
    }
    if (modal.classList.contains('open')) render();
    return true;
  }

  /* ---------- IndexedDB for the videos ---------- */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('Storage is not available in this browser')); return; }
      var r = indexedDB.open('runak_profile', 1);
      r.onupgradeneeded = function () { var s = r.result.createObjectStore('videos', { keyPath: 'id' }); s.createIndex('acc', 'acc'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('Could not open storage')); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function run(mode, fn) {
    return db().then(function (x) {
      return new Promise(function (res, rej) {
        var t = x.transaction('videos', mode), req = fn(t.objectStore('videos'));
        t.oncomplete = function () { res(req && req.result); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('Storage error')); };
      });
    });
  }
  function listVideos() { return run('readonly', function (s) { return s.index('acc').getAll(acc()); }).then(function (a) { return (a || []).sort(function (x, y) { return y.created - x.created; }); }); }
  function putVideo(v) { return run('readwrite', function (s) { return s.put(v); }); }
  function delVideo(id) { return run('readwrite', function (s) { return s.delete(id); }); }
  function getVideo(id) { return run('readonly', function (s) { return s.get(id); }); }

  /* ---------- thumbnail + duration from a video blob ---------- */
  function probe(blob) {
    return new Promise(function (res) {
      var url = URL.createObjectURL(blob), v = d.createElement('video'), done = false, out = { thumb: '', dur: 0 };
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
      function fin() { if (done) return; done = true; try { URL.revokeObjectURL(url); } catch (e) {} v.removeAttribute('src'); res(out); }
      function snap() {
        try {
          var w = 180, h = 320, c = d.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d');
          var vw = v.videoWidth || w, vh = v.videoHeight || h, sc = Math.max(w / vw, h / vh), dw = vw * sc, dh = vh * sc;
          x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.drawImage(v, (w - dw) / 2, (h - dh) / 2, dw, dh);
          out.thumb = c.toDataURL('image/jpeg', .7);
        } catch (e) {}
        fin();
      }
      v.onerror = fin;
      v.onloadedmetadata = function () {
        if (isFinite(v.duration)) { out.dur = v.duration; v.currentTime = Math.min(1, v.duration / 2); }
        else { v.ontimeupdate = function () { v.ontimeupdate = null; out.dur = isFinite(v.duration) ? v.duration : 0; v.currentTime = 0.5; }; v.currentTime = 1e7; }
      };
      v.onseeked = function () { if (v.currentTime < 1e6) snap(); };
      setTimeout(fin, 7000);
    });
  }
  function fmtDur(s) { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  function addVideo(blob, info) {
    info = info || {};
    if (!blob || !blob.size) { say('That video is empty'); return Promise.resolve(false); }
    if (blob.size > MAX_MB * 1048576) { say('Video is too large (max ' + MAX_MB + ' MB)'); return Promise.resolve(false); }
    return probe(blob).then(function (p) {
      var v = { id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), acc: acc(), title: String(info.title || 'Lyrics video').slice(0, 80), artist: String(info.artist || '').slice(0, 60), created: Date.now(), size: blob.size, type: blob.type || 'video/webm', blob: blob, thumb: p.thumb, dur: p.dur, liked: false, src: info.src || 'upload' };
      return putVideo(v).then(function () { say('✅ Added to your profile'); if (modal.classList.contains('open')) render(); try { if (window.rmWinter) window.rmWinter.track('posts', 1); } catch (e) {} return true; });
    }).catch(function (e) { say('Could not save: ' + (e && e.message ? e.message : 'storage error')); return false; });
  }

  /* ---------- styles ---------- */
  var css = '' +
    '#pfModal{position:fixed;inset:0;background:#000c;display:none;align-items:flex-start;justify-content:center;z-index:88;padding:0;overflow:auto}' +
    '#pfModal.open{display:flex}' +
    '#pfCard{width:min(560px,100%);min-height:100%;background:linear-gradient(180deg,#14072a,#0b0416 60%);color:#f3e9ff;position:relative;padding:14px 16px 40px;box-sizing:border-box;font-family:inherit}' +
    '#pfBar{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}#pfBar b{font-size:16px}' +
    '#pfBar button{background:#ffffff14;border:0;color:#fff;width:34px;height:34px;border-radius:50%;cursor:pointer;font-size:14px}' +
    '.pf-top{display:flex;align-items:center;gap:18px}' +
    '.pf-av{position:relative;width:86px;height:86px;border-radius:50%;padding:3px;background:linear-gradient(135deg,var(--purple,#a020ff),var(--pink,#e44cff),#ffd166);flex:0 0 auto;cursor:pointer}' +
    '.pf-av>span{display:block;width:100%;height:100%;border-radius:50%;overflow:hidden;background:#1a0b33;border:3px solid #14072a;box-sizing:border-box;font-size:32px;font-weight:800;text-align:center;line-height:74px}' +
    '.pf-av img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.pf-av i{position:absolute;right:-2px;bottom:-2px;width:26px;height:26px;border-radius:50%;background:var(--purple,#a020ff);display:flex;align-items:center;justify-content:center;font-style:normal;font-size:13px;border:2px solid #14072a}' +
    '.pf-stats{display:flex;flex:1;justify-content:space-around;text-align:center}.pf-stats b{display:block;font-size:19px}.pf-stats span{font-size:12px;color:#c5b2db}' +
    '.pf-name{margin:12px 0 2px;font-weight:800;font-size:15px}.pf-rank{font-weight:600;font-size:12px;color:#ffd166;margin-left:6px}' +
    '.pf-bio{font-size:13.5px;line-height:1.45;color:#e5d6f7;white-space:pre-wrap;word-break:break-word;min-height:18px}.pf-bio.empty{color:#8f7ab0}' +
    '.pf-btns{display:flex;gap:8px;margin:12px 0}.pf-btns button{flex:1;padding:9px 6px;border-radius:11px;border:0;background:#ffffff1a;color:#fff;font-weight:700;font-size:13px;cursor:pointer}' +
    '.pf-btns button.main{background:linear-gradient(135deg,var(--purple,#a020ff),var(--pink,#e44cff))}' +
    '.pf-hl{display:flex;gap:16px;overflow-x:auto;padding:4px 2px 12px}' +
    '.pf-h{flex:0 0 72px;text-align:center;cursor:pointer;background:none;border:0;color:#f3e9ff;padding:0;font-family:inherit}' +
    '.pf-h u{display:flex;width:64px;height:64px;margin:0 auto 5px;border-radius:50%;padding:2px;background:linear-gradient(135deg,#ffd166,var(--pink,#e44cff));text-decoration:none;align-items:center;justify-content:center}' +
    '.pf-h u s{display:flex;width:100%;height:100%;border-radius:50%;background:#1a0b33;border:2px solid #14072a;align-items:center;justify-content:center;font-size:28px;text-decoration:none}' +
    '.pf-h small{display:block;font-size:11px;color:#d9c8ee;line-height:1.2;max-height:26px;overflow:hidden}' +
    '.pf-h.add u{background:#ffffff22}.pf-h.add u s{font-size:26px;color:#c5b2db}' +
    '.pf-tabs{display:flex;border-top:1px solid #ffffff1c;margin:4px -16px 0}.pf-tabs button{flex:1;padding:11px 0;background:none;border:0;border-top:2px solid transparent;margin-top:-1px;color:#a68dcc;font-size:13px;font-weight:700;cursor:pointer}' +
    '.pf-tabs button.on{color:#fff;border-top-color:#fff}' +
    '.pf-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;margin:2px -16px 0}' +
    '.pf-v{position:relative;aspect-ratio:9/16;background:#241242 center/cover no-repeat;cursor:pointer;border:0;padding:0;color:#fff}' +
    '.pf-v b{position:absolute;left:6px;bottom:5px;font-size:11.5px;text-shadow:0 1px 4px #000}.pf-v em{position:absolute;right:6px;top:5px;font-style:normal;font-size:12px;text-shadow:0 1px 4px #000}' +
    '.pf-empty{text-align:center;color:#a68dcc;font-size:13px;padding:34px 16px;line-height:1.5}' +
    '.pf-ach{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;padding-top:12px}' +
    '.pf-a{border-radius:15px;padding:11px 8px;text-align:center;background:#ffffff0d;border:1px solid #ffffff1a}.pf-a.ok{border-color:#ffd16688;background:#ffd16612}' +
    '.pf-a .em{font-size:30px}.pf-a.lock .em{filter:grayscale(1);opacity:.4}.pf-a b{display:block;font-size:12.5px;margin-top:4px}.pf-a small{display:block;font-size:11px;color:#bba7d8;margin-top:2px;min-height:26px}' +
    '.pf-a button{margin-top:7px;padding:5px 9px;border-radius:10px;border:1px solid #ffd16699;background:#ffd16614;color:#ffe9a8;font-size:11px;font-weight:700;cursor:pointer}' +
    '.pf-form{background:#ffffff0d;border:1px solid #ffffff1a;border-radius:14px;padding:12px;margin:10px 0}.pf-form label{display:block;font-size:12px;color:#c5b2db;margin:8px 0 4px}' +
    '.pf-form input,.pf-form textarea{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:10px;border:1px solid #ffffff2a;background:#0b0416;color:#fff;font-size:14px;font-family:inherit}' +
    '.pf-form .pf-btns{margin:10px 0 0}' +
    '#pfView{position:fixed;inset:0;z-index:100;background:#000e;display:none;flex-direction:column;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}#pfView.open{display:flex}' +
    '#pfView video{max-width:100%;max-height:68vh;border-radius:14px;background:#000}' +
    '#pfCap{width:min(420px,100%);margin-top:10px;color:#fff}#pfCap b{display:block;font-size:15px}#pfCap small{color:#c5b2db}' +
    '#pfAct{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;justify-content:center}#pfAct button,#pfAct a{padding:9px 13px;border-radius:12px;border:0;background:#ffffff22;color:#fff;font-weight:700;font-size:13px;cursor:pointer;text-decoration:none}' +
    '#pfAct .danger{background:#7a1d2e}';
  var st = d.createElement('style'); st.id = 'pfStyle'; st.textContent = css; d.head.appendChild(st);

  /* ---------- modal shell ---------- */
  var modal = d.createElement('div'); modal.id = 'pfModal';
  modal.innerHTML = '<div id="pfCard" role="dialog" aria-label="My profile"><div id="pfBar"><b>👤 My profile</b><button id="pfX" type="button" aria-label="Close">✕</button></div><div id="pfBody"></div></div>';
  d.body.appendChild(modal);
  var tab = 'videos', editing = false, upload = null, videos = [];
  function close() { modal.classList.remove('open'); }
  g('pfX').onclick = close;
  modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (g('pfView').classList.contains('open')) closeView(); else if (modal.classList.contains('open')) close(); } });

  function achAll() { try { return window.rmWinter && window.rmWinter.all ? window.rmWinter.all() : []; } catch (e) { return []; } }
  function avatar() {
    var h = ''; try { h = typeof avatarHTML === 'function' ? avatarHTML() : ''; } catch (e) {}
    return h || esc(uname().trim().charAt(0).toUpperCase() || '?');
  }
  function rankName() { try { var a = achAll().filter(function (x) { return x.done; }).length; var r = [[0, '❄️ Snowflake'], [3, '🧣 Frostling'], [6, '⛷️ Snow Ranger'], [10, '🛡️ Ice Warden'], [16, '👑 Winter Legend']], o = r[0][1]; r.forEach(function (x) { if (a >= x[0]) o = x[1]; }); return o; } catch (e) { return ''; } }

  function render() {
    var body = g('pfBody'); if (!body) return;
    var m = meta(), all = achAll(), done = all.filter(function (a) { return a.done; });
    listVideos().then(function (vs) { videos = vs; }, function () { videos = []; }).then(function () {
      var likes = videos.filter(function (v) { return v.liked; }).length;
      var pins = m.pins.map(function (id) { return all.filter(function (a) { return a.id === id && a.done; })[0]; }).filter(Boolean);
      var h = '<div class="pf-top"><div class="pf-av" data-pf="avatar" title="Change photo"><span>' + avatar() + '</span><i>📷</i></div>' +
        '<div class="pf-stats"><div><b>' + videos.length + '</b><span>videos</span></div><div><b>' + done.length + '</b><span>achievements</span></div><div><b>' + likes + '</b><span>likes</span></div></div></div>' +
        '<div class="pf-name">' + esc(uname()) + '<span class="pf-rank">' + rankName() + '</span></div>';
      if (editing) {
        h += '<div class="pf-form"><label for="pfBio">Bio</label><textarea id="pfBio" rows="3" maxlength="150" placeholder="Tell people about your music taste…">' + esc(m.bio) + '</textarea>' +
          '<div class="pf-btns"><button type="button" data-pf="cancel">Cancel</button><button type="button" class="main" data-pf="savebio">Save</button></div></div>';
      } else {
        h += '<div class="pf-bio' + (m.bio ? '' : ' empty') + '">' + (m.bio ? esc(m.bio) : 'No bio yet. Tap Edit profile to add one.') + '</div>' +
          '<div class="pf-btns"><button type="button" data-pf="edit">Edit profile</button><button type="button" class="main" data-pf="upload">＋ Upload video</button></div>';
      }
      if (upload) {
        h += '<div class="pf-form"><b style="font-size:13px">New video · ' + esc(upload.file.name) + '</b><label for="pfTitle">Title</label><input id="pfTitle" maxlength="80" value="' + esc(upload.title) + '">' +
          '<label for="pfArt">Song / artist (optional)</label><input id="pfArt" maxlength="60" value="' + esc(upload.artist) + '"><div class="pf-btns"><button type="button" data-pf="upcancel">Cancel</button><button type="button" class="main" data-pf="uppost">Post</button></div></div>';
      }
      h += '<div class="pf-hl">' + pins.map(function (a) { return '<button class="pf-h" type="button" data-pf="pininfo" data-id="' + a.id + '"><u><s>' + a.ic + '</s></u><small>' + esc(a.name) + '</small></button>'; }).join('') +
        (pins.length < MAX_PINS ? '<button class="pf-h add" type="button" data-pf="tabach"><u><s>＋</s></u><small>Pin achievement</small></button>' : '') + '</div>';
      h += '<div class="pf-tabs"><button type="button" data-pf="tabvid" class="' + (tab === 'videos' ? 'on' : '') + '">▦ Videos</button><button type="button" data-pf="tabach" class="' + (tab === 'ach' ? 'on' : '') + '">🏆 Achievements</button></div>';
      if (tab === 'videos') {
        h += videos.length ? '<div class="pf-grid">' + videos.map(function (v) {
          return '<button type="button" class="pf-v" data-pf="open" data-id="' + v.id + '" style="' + (v.thumb ? 'background-image:url(' + v.thumb + ')' : '') + '"><em>' + (v.liked ? '♥' : '') + '</em><b>▶ ' + fmtDur(v.dur) + '</b></button>';
        }).join('') + '</div>' : '<div class="pf-empty">No lyrics videos yet.<br>Create one from the lyrics screen (🎤 → 🎬) and tap <b>Save to my profile</b>, or upload a video from your device.</div>';
      } else if (all.length) {
        h += '<div class="pf-ach">' + all.map(function (a) {
          var pn = m.pins.indexOf(a.id) > -1;
          return '<div class="pf-a ' + (a.done ? 'ok' : 'lock') + '"><div class="em">' + a.ic + '</div><b>' + esc(a.name) + '</b><small>' + (a.done ? esc(a.desc) : a.val + ' / ' + a.goal) + '</small>' +
            (a.done ? '<button type="button" data-pf="pin" data-id="' + a.id + '">' + (pn ? '📌 Pinned' : '📍 Pin') + '</button>' : '') + '</div>';
        }).join('') + '</div>';
      } else h += '<div class="pf-empty">Achievements are loading…</div>';
      if (!(function () { try { return !!user; } catch (e) { return false; } })()) h += '<p class="pf-empty" style="padding:18px 0 0">Sign in to keep this profile with your account on this device.</p>';
      body.innerHTML = h;
    });
  }
  function open(t) { if (t) tab = t; editing = false; modal.classList.add('open'); render(); var c = g('pfModal'); if (c) c.scrollTop = 0; }

  /* ---------- video viewer ---------- */
  var view = d.createElement('div'); view.id = 'pfView';
  view.innerHTML = '<button type="button" id="pfVX" style="position:absolute;top:12px;right:12px;width:36px;height:36px;border-radius:50%;border:0;background:#ffffff22;color:#fff;font-size:15px;cursor:pointer" aria-label="Close">✕</button><video id="pfVid" controls playsinline loop></video><div id="pfCap"></div><div id="pfAct"></div>';
  d.body.appendChild(view);
  var curVid = null, curUrl = '';
  function closeView() { var v = g('pfVid'); try { v.pause(); } catch (e) {} v.removeAttribute('src'); try { v.load(); } catch (e) {} if (curUrl) { try { URL.revokeObjectURL(curUrl); } catch (e) {} curUrl = ''; } view.classList.remove('open'); curVid = null; }
  g('pfVX').onclick = closeView;
  view.addEventListener('click', function (e) { if (e.target === view) closeView(); });
  function openView(id) {
    getVideo(id).then(function (v) {
      if (!v) return; curVid = v; curUrl = URL.createObjectURL(v.blob);
      var el = g('pfVid'); el.src = curUrl; el.play().catch(function () {});
      var ext = (v.type || '').indexOf('mp4') > -1 ? '.mp4' : (v.type || '').indexOf('quicktime') > -1 ? '.mov' : '.webm';
      g('pfCap').innerHTML = '<b>' + esc(v.title) + '</b><small>' + (v.artist ? esc(v.artist) + ' · ' : '') + new Date(v.created).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + ' · ' + Math.round(v.size / 104857.6) / 10 + ' MB</small>';
      g('pfAct').innerHTML = '<button type="button" data-v="like">' + (v.liked ? '♥ Liked' : '♡ Like') + '</button><a href="' + curUrl + '" download="' + esc(String(v.title).replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 40) || 'runak-video') + ext + '">⇩ Download</a><button type="button" data-v="share">📤 Share</button><button type="button" class="danger" data-v="del">🗑 Delete</button>';
      view.classList.add('open');
    }).catch(function () { say('Could not open that video'); });
  }
  g('pfAct').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-v]'); if (!b || !curVid) return;
    var v = curVid, k = b.dataset.v;
    if (k === 'like') { v.liked = !v.liked; putVideo(v).then(function () { b.textContent = v.liked ? '♥ Liked' : '♡ Like'; render(); }); }
    else if (k === 'share') {
      try { var f = new File([v.blob], 'runak-video.' + ((v.type || '').indexOf('mp4') > -1 ? 'mp4' : 'webm'), { type: v.type }); if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: v.title }).catch(function () {}); else say('Sharing is not supported here — use Download'); } catch (x) { say('Sharing is not supported here — use Download'); }
    } else if (k === 'del') {
      if (!confirm('Delete this video from your profile?')) return;
      delVideo(v.id).then(function () { closeView(); render(); say('Deleted'); });
    }
  });

  /* ---------- avatar picker (same storage the rest of the app reads) ---------- */
  function pickAvatar() {
    var f = d.createElement('input'); f.type = 'file'; f.accept = 'image/*';
    f.onchange = function () {
      var file = f.files && f.files[0]; if (!file) return;
      if (!/^image\//.test(file.type)) { say('Please choose an image'); return; }
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var n = 256, c = d.createElement('canvas'); c.width = c.height = n; var side = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, n, n); URL.revokeObjectURL(url);
        try { L.set(ns() + 'rm_avatar', c.toDataURL('image/jpeg', .86)); authUI(); } catch (e) {}
        render(); say('Profile photo updated');
      };
      img.onerror = function () { URL.revokeObjectURL(url); say('Could not read that image'); };
      img.src = url;
    };
    f.click();
  }

  function pickVideo() {
    var f = d.createElement('input'); f.type = 'file'; f.accept = 'video/*';
    f.onchange = function () {
      var file = f.files && f.files[0]; if (!file) return;
      if (!/^video\//.test(file.type) && !/\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)) { say('Please choose a video file'); return; }
      if (file.size > MAX_MB * 1048576) { say('Video is too large (max ' + MAX_MB + ' MB)'); return; }
      var cs = null; try { cs = cur(); } catch (e) {}
      upload = { file: file, title: file.name.replace(/\.[^.]+$/, '').slice(0, 80), artist: cs ? ((cs.name || '') + (cs.artist ? ' · ' + cs.artist : '')).slice(0, 60) : '' };
      tab = 'videos'; render();
    };
    f.click();
  }

  modal.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pf]'); if (!b) return;
    var k = b.dataset.pf;
    if (k === 'avatar') pickAvatar();
    else if (k === 'edit') { editing = true; render(); }
    else if (k === 'cancel') { editing = false; render(); }
    else if (k === 'savebio') { var m = meta(); m.bio = (g('pfBio').value || '').slice(0, 150); saveMeta(m); editing = false; render(); say('Profile updated'); }
    else if (k === 'upload') pickVideo();
    else if (k === 'upcancel') { upload = null; render(); }
    else if (k === 'uppost') {
      var u = upload; if (!u) return; u.title = (g('pfTitle').value || '').trim() || 'My video'; u.artist = (g('pfArt').value || '').trim();
      b.disabled = true; b.textContent = 'Saving…';
      addVideo(u.file, { title: u.title, artist: u.artist, src: 'upload' }).then(function (ok) { if (ok) upload = null; render(); });
    }
    else if (k === 'tabvid') { tab = 'videos'; render(); }
    else if (k === 'tabach') { tab = 'ach'; render(); }
    else if (k === 'open') openView(b.dataset.id);
    else if (k === 'pin') togglePin(b.dataset.id);
    else if (k === 'pininfo') { var a = achAll().filter(function (x) { return x.id === b.dataset.id; })[0]; if (a) say(a.ic + ' ' + a.name + ' — ' + a.desc); }
  });
  d.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('[data-pf-open]')) { var o = g('slidePanelOverlay'); if (o && g('slidePanel') && g('slidePanel').classList.contains('open')) o.click(); var pm = g('pm'); if (pm && pm.style.display !== 'none' && t.closest('#pm')) pm.style.display = 'none'; open('videos'); }
  });

  window.rmProfile = { open: open, addVideo: addVideo, isPinned: isPinned, togglePin: togglePin, list: listVideos };
})();
