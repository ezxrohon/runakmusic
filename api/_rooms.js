// RUNAK Rooms (Listen Together): synced music, voice-chat signalling, room chat and admin controls. NO WebSockets and no extra server:
// the site polls POST /api/rooms?a=sync every ~2.5 s (1 s while voice chat connects). Each room is ONE Firestore document (rooms/<CODE>),
// updated with compare-and-set so simultaneous writers never overwrite each other. Needs FIREBASE_SERVICE_ACCOUNT.
const crypto = require('crypto'), db = require('./_db');
const now = () => Date.now(), rid = () => crypto.randomBytes(5).toString('hex');
const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const STALE = 45000, TOUCH = 12000;

const fresh = id => ({ id, v: 1, n: 0, created: now(), host: null, members: {}, queue: [], now: null, chat: [], settings: { chat: true, cooldown: 0, memberAdd: true, locked: false }, kicked: [], rtc: [], closed: 0 });
const pos = r => !r.now ? 0 : (r.now.playing ? r.now.pos + (now() - r.now.at) / 1000 : r.now.pos);
const isAdmin = m => m.role === 'host' || m.role === 'admin';
const list = r => Object.keys(r.members).map(k => r.members[k]).sort((a, b) => a.joined - b.joined);
const touch = r => { r.v++; }; // state changed -> every client fetches a fresh snapshot on its next poll
const sys = (r, text) => { r.chat.push({ id: rid(), n: ++r.n, sys: true, text, at: now() }); r.chat = r.chat.slice(-60); };
const startItem = (r, item, p0) => { r.now = item ? { item, playing: true, pos: p0 || 0, at: now() } : null; };
const advance = r => { startItem(r, r.queue.shift() || null, 0); };
function snapshot(r) {
  return { id: r.id, host: r.host, settings: r.settings,
    members: list(r).map(m => ({ id: m.id, name: m.name, avatar: m.avatar, role: m.role, vc: !!m.vc, muted: !!m.muted })),
    queue: r.queue, now: r.now ? { item: r.now.item, playing: r.now.playing, pos: r.now.pos, at: r.now.at } : null };
}
function cleanTrack(t) {
  if (!t || typeof t !== 'object') return null;
  const type = t.type === 'yt' ? 'yt' : t.type === 'jm' ? 'jm' : null; if (!type) return null;
  const o = { type, name: clip(t.name, 140) || 'Untitled', artist: clip(t.artist, 100) };
  if (t.thumb && /^https:\/\//.test(t.thumb)) o.thumb = String(t.thumb).slice(0, 400);
  if (type === 'yt') { if (!/^[\w-]{6,20}$/.test(String(t.vid || ''))) return null; o.vid = t.vid; }
  else { if (!/^https:\/\//.test(String(t.url || ''))) return null; o.url = String(t.url).slice(0, 1000); o.id = clip(t.id, 80); if (t.dl && /^https:\/\//.test(t.dl)) o.dl = String(t.dl).slice(0, 1000); }
  return o;
}
function leave(r, m, why) {
  if (!r.members[m.id]) return;
  delete r.members[m.id];
  const rest = list(r);
  if (!rest.length) { if (r.now) r.now = { ...r.now, pos: pos(r), playing: false, at: now() }; r.host = null; touch(r); return; }
  if (r.host === m.id) { const nh = rest.find(x => x.role === 'admin') || rest[0]; nh.role = 'host'; r.host = nh.id; sys(r, nh.name + ' is now the host'); }
  sys(r, m.name + (why === 'kick' ? ' was removed' : ' left')); touch(r);
}
const ADMIN_ONLY = new Set(['ctl', 'qremove', 'qclear', 'admin']);
function handle(m, r, d, out) { // one client action. Returns nothing; pushes {t:'err'} events into `out` for the sender
  const t = d && d.t; if (!t) return;
  const err = msg => out.push({ t: 'err', msg });
  if (ADMIN_ONLY.has(t) && !isAdmin(m)) return err('Only the host or admins can do that');
  switch (t) {
    case 'ctl': {
      const a = d.a;
      if (a === 'next') advance(r);
      else if (a === 'prev') { if (r.now) { r.now.pos = 0; r.now.at = now(); r.now.playing = true; } }
      else if (a === 'jump') { const i = r.queue.findIndex(x => x.id === d.id); if (i >= 0) { const [it] = r.queue.splice(i, 1); startItem(r, it, 0); } }
      else if (!r.now) return;
      else if (a === 'play') { if (!r.now.playing) { r.now.playing = true; r.now.at = now(); } }
      else if (a === 'pause') { if (r.now.playing) { r.now.pos = pos(r); r.now.playing = false; r.now.at = now(); } }
      else if (a === 'seek') { r.now.pos = Math.max(0, Math.min(86400, +d.pos || 0)); r.now.at = now(); }
      return touch(r);
    }
    case 'ended': { if (isAdmin(m) && r.now && r.now.item.id === d.id) { advance(r); touch(r); } return; }
    case 'qadd': {
      if (!isAdmin(m) && !r.settings.memberAdd) return err('Song requests are off in this room');
      const tr = cleanTrack(d.track); if (!tr) return err('That song cannot be shared in a room');
      if (r.queue.length >= 60) return err('The queue is full');
      const item = { id: rid(), track: tr, by: m.name, byId: m.id };
      if (!r.now) startItem(r, item, 0); else r.queue.push(item);
      return touch(r);
    }
    case 'qremove': { r.queue = r.queue.filter(x => x.id !== d.id); return touch(r); }
    case 'qclear': { r.queue = []; return touch(r); }
    case 'chat': {
      if (!r.settings.chat && !isAdmin(m)) return err('Chat is turned off');
      const text = clip(d.text, 500); if (!text) return;
      const wait = r.settings.cooldown * 1000 - (now() - (m.lastChat || 0));
      if (!isAdmin(m) && wait > 0) return err('Slow mode: wait ' + Math.ceil(wait / 1000) + 's');
      m.lastChat = now(); r.chat.push({ id: rid(), n: ++r.n, from: m.id, name: m.name, avatar: m.avatar, role: m.role, text, at: now() }); r.chat = r.chat.slice(-60); return;
    }
    case 'vc': { if (d.a === 'join') { m.vc = true; m.muted = false; } else if (d.a === 'leave') { m.vc = false; } else if (d.a === 'mute') { m.muted = !!d.v; } return touch(r); }
    case 'rtc': { const to = r.members[String(d.to)]; if (to && m.vc && to.vc && JSON.stringify(d.data || '').length < 6000) r.rtc.push({ n: ++r.n, at: now(), to: to.id, from: m.id, data: d.data }); return; }
    case 'name': { m.name = clip(d.name, 24) || m.name; if (d.avatar && /^https:\/\//.test(d.avatar)) m.avatar = String(d.avatar).slice(0, 300); return touch(r); }
    case 'admin': {
      const a = d.a, tg = r.members[String(d.uid)];
      if (a === 'chat') r.settings.chat = !!d.v;
      else if (a === 'cooldown') r.settings.cooldown = [0, 3, 5, 10, 30].includes(+d.v) ? +d.v : 0;
      else if (a === 'memberAdd') r.settings.memberAdd = !!d.v;
      else if (a === 'lock') r.settings.locked = !!d.v;
      else if (a === 'close') { if (m.role !== 'host') return; r.closed = now(); return touch(r); }
      else if (tg && tg !== m && tg.role !== 'host') {
        if (a === 'kick') { r.kicked.push(tg.id); r.kicked = r.kicked.slice(-100); leave(r, tg, 'kick'); return; }
        if (a === 'promote' && m.role === 'host') { tg.role = 'admin'; sys(r, tg.name + ' is now an admin'); }
        else if (a === 'demote' && m.role === 'host') { tg.role = 'member'; }
        else if (a === 'mute') { tg.muted = true; tg.fm = now(); }
        else return;
      } else return;
      return touch(r);
    }
  }
}

// One request = load room -> (join) -> prune dead members -> apply actions -> save (compare-and-set, retried) -> answer with what the client has not seen yet
async function sync(b) {
  const id = String(b.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12), uid = /^[\w-]{6,40}$/.test(String(b.uid || '')) ? String(b.uid) : '';
  if (id.length < 4 || !uid) return { events: [{ t: 'err', msg: 'Bad room code', fatal: 1 }] };
  const acts = (Array.isArray(b.acts) ? b.acts : []).slice(0, 40), path = 'rooms/' + id;
  for (let attempt = 0; attempt < 5; attempt++) {
    const got = await db.getv(path); let r = null, ut = got.ut, dirty = false, created = false;
    if (got.d && got.d.d) { try { r = JSON.parse(got.d.d); } catch (e) { r = null; } }
    if (!r || (r.closed && now() - r.closed > 30000)) { r = fresh(id); dirty = true; created = !ut; }
    const out = [];
    if (r.closed) return { events: [{ t: 'closed' }], st: now(), v: r.v, cn: r.n, rn: r.n, fm: 0 };
    if ((r.kicked || []).includes(uid)) return { events: [{ t: 'kicked' }], st: now(), v: r.v, cn: r.n, rn: r.n, fm: 0 };
    let m = r.members[uid], joined = false;
    if (b.leave) { if (m) { leave(r, m, 'left'); await save(path, r, ut, created); } return { events: [], st: now(), v: r.v, cn: r.n, rn: r.n, fm: 0 }; }
    if (!m) { // join (or silent re-join after a long sleep)
      if (r.settings.locked && list(r).length) return { events: [{ t: 'err', msg: 'This room is locked', fatal: 1 }] };
      if (list(r).length >= 40) return { events: [{ t: 'err', msg: 'This room is full', fatal: 1 }] };
      const first = !list(r).length;
      m = r.members[uid] = { id: uid, role: first ? 'host' : 'member', vc: false, muted: false, joined: now(), seen: now(), lastChat: 0, name: clip(b.name, 24) || 'Guest', avatar: /^https:\/\//.test(b.avatar || '') ? String(b.avatar).slice(0, 300) : '' };
      if (first) r.host = uid; sys(r, m.name + ' joined'); touch(r); dirty = true; joined = true;
    } else if (now() - m.seen > TOUCH) { m.seen = now(); dirty = true; }
    list(r).forEach(x => { if (x.id !== uid && now() - x.seen > STALE) { leave(r, x, 'gone'); dirty = true; } }); // members whose tab closed or went to sleep
    if (r.host && !r.members[r.host]) { const nh = list(r)[0]; if (nh) { nh.role = 'host'; r.host = nh.id; touch(r); dirty = true; } }
    if (acts.length) { acts.forEach(a => handle(m, r, a, out)); dirty = true; }
    if (dirty) {
      r.rtc = (r.rtc || []).filter(x => now() - x.at < 60000).slice(-150);
      if (!(await save(path, r, ut, created))) continue; // somebody else wrote first: reload and redo
    }
    const ev = out.slice();
    if (joined || b.join || Number(b.v) !== r.v) { // first connection or the shared state changed
      if (joined || b.join) ev.unshift({ t: 'hello', you: uid, st: now(), chat: r.chat.slice(-40) });
      ev.push({ t: 'state', st: now(), room: snapshot(r) });
    }
    if (!(joined || b.join)) r.chat.filter(c => c.n > (+b.cn || 0)).forEach(c => ev.push({ t: 'chat', m: c }));
    (r.rtc || []).filter(x => x.to === uid && x.n > (+b.rn || 0)).forEach(x => ev.push({ t: 'rtc', from: x.from, data: x.data }));
    const me = r.members[uid] || m;
    if (me.fm && me.fm > (+b.fm || 0)) ev.push({ t: 'forcemute' });
    return { events: ev, st: now(), v: r.v, cn: r.n, rn: r.n, fm: me.fm || 0 };
  }
  return { events: [{ t: 'err', msg: 'The room is busy, please try again' }] };
}
const save = (path, r, ut, created) => db.setv(path, { d: JSON.stringify(r), at: now() }, created ? null : ut);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!db.on) return res.status(200).json({ events: [{ t: 'err', msg: 'Rooms need Firestore: the owner must set FIREBASE_SERVICE_ACCOUNT', fatal: 1 }] });
  try { res.json(await sync(req.body || {})); } catch (e) { res.status(502).json({ error: 'Room service error' }); }
};
