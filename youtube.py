"""
youtube.py - RUNAK MUSIC API client for any Telegram bot (Pyrogram, Telethon, aiogram, python-telegram-bot v20+).

Install:   pip install aiohttp
Set:       RUNAK_API_URL  (default https://runakmusic.vercel.app)
           RUNAK_API_KEY  (your key from /developers.html)

What it does: searches songs (source "auto" tries Audius, Jamendo, Deezer, iTunes until one has results),
gets track info, builds stream links, downloads audio files to send from your bot, and shows key usage.
Also: api.play(q) starts a song in one call, api.autoplay(track) says what to play next, api.video(q) gives embeddable video players, and MusicQueue handles a chat's queue (loop, shuffle, autoplay, prefetch).
Note: "youtube" results are metadata and links only; this API does not stream or download YouTube audio.

Pyrogram example:
    from youtube import RunakMusic
    api = RunakMusic()

    @app.on_message(filters.command("play"))
    async def play(_, m):
        q = " ".join(m.command[1:])
        try:
            t, path = await api.find_and_download(q)   # retries dropped downloads, skips songs that fail
        except RunakError as e:
            return await m.reply("Could not play: %s" % e)
        await m.reply_audio(path, title=t["title"], performer=t["artist"], duration=t.get("duration") or 0)
"""
import os
import re
import asyncio
import aiohttp

BASE_URL = os.environ.get("RUNAK_API_URL", "https://runakmusic.vercel.app").rstrip("/")
API_KEY = os.environ.get("RUNAK_API_KEY", "")
MAX_MB = 50  # Telegram bot upload limit


class RunakError(Exception):
    def __init__(self, message, status=0):
        super().__init__(message)
        self.status = status


def format_duration(seconds):
    seconds = int(seconds or 0)
    return "%d:%02d" % (seconds // 60, seconds % 60)


def _safe(name):
    return re.sub(r"[^\w\-. ]+", "", name or "track").strip()[:80] or "track"


class RunakMusic:
    def __init__(self, base_url=BASE_URL, api_key=API_KEY, timeout=20, download_dir="downloads"):
        if not api_key:
            raise RunakError("Set RUNAK_API_KEY or pass api_key=")
        self.base, self.key, self.timeout, self.dir = base_url.rstrip("/"), api_key, timeout, download_dir
        self._s = None

    async def _session(self):
        if self._s is None or self._s.closed:
            self._s = aiohttp.ClientSession(headers={"x-api-key": self.key}, timeout=aiohttp.ClientTimeout(total=self.timeout))
        return self._s

    async def _get(self, path, **params):
        s = await self._session()
        err = None
        for attempt in range(3):  # retry timeouts / network errors / 5xx, never 4xx
            try:
                async with s.get(self.base + path, params=params) as r:
                    data = await r.json(content_type=None)
                    if r.status != 200 or not data.get("ok", True):
                        raise RunakError(data.get("error", "API error"), r.status)
                    return data
            except RunakError as e:
                if e.status and e.status < 500:
                    raise
                err = e
            except asyncio.TimeoutError:
                err = RunakError("API timed out")
            except aiohttp.ClientError as e:
                err = RunakError("Network error: %s" % e)
            await asyncio.sleep(0.6 * (attempt + 1))
        raise err

    async def search(self, query, source="auto", limit=10):
        """List of tracks: id, source, title, artist, duration, thumbnail, playable (full/preview/link), stream_url/preview_url, page_url."""
        return (await self._get("/v1/search", q=query, source=source, limit=limit))["results"]

    async def play(self, query):
        """Fastest start: one call returns {track, play_url, alternatives} (best playable match first)."""
        return await self._get("/v1/play", q=query)

    async def autoplay(self, track, limit=5):
        """What to play after this track (more by the same artist). Accepts a track dict or an id."""
        params = {"limit": limit}
        if isinstance(track, dict):
            params["id"] = track.get("id", "")
            if track.get("artist"):
                params["artist"] = track["artist"]
        else:
            params["id"] = track
        return (await self._get("/v1/autoplay", **params))["results"]

    async def video(self, query, limit=5):
        """Video results as embeddable players: id, title, thumbnail, watch_url, embed_url (YouTube / Dailymotion)."""
        return (await self._get("/v1/video", q=query, limit=limit))["results"]

    async def track(self, track_id):
        """One track by id (au:ID or jm:ID from a search result)."""
        return (await self._get("/v1/track", id=track_id))["track"]

    async def me(self):
        """Your key's tier, usage today/total, daily limit and expiry (needs Firestore on the server)."""
        return await self._get("/v1/me")

    async def me_text(self):
        """Ready-made message about your key, formatted for Telegram."""
        s = await self._session()
        async with s.get(self.base + "/v1/me", params={"format": "text"}) as r:
            text = await r.text()
            if r.status != 200:
                raise RunakError(text[:200], r.status)
            return text

    def stream_link(self, track):
        """Link your bot can pass to a player. Works for au:/jm: ids (full) and dz: ids (30 s preview)."""
        tid = track["id"] if isinstance(track, dict) else track
        if tid.startswith("dz:"):
            return "%s/stream/deezer/%s?key=%s" % (self.base, tid[3:], self.key)
        return "%s/stream/%s?key=%s" % (self.base, tid, self.key)

    async def _fetch_file(self, url, part, limit):
        """One download attempt. Resumes a partial file with a Range request, and checks the file is complete."""
        s = await self._session()
        have = os.path.getsize(part) if os.path.exists(part) else 0
        async with s.get(url, headers={"Range": "bytes=%d-" % have} if have else {}, allow_redirects=True,
                         timeout=aiohttp.ClientTimeout(total=180, sock_read=25)) as r:
            if r.status not in (200, 206):
                try:
                    msg = (await r.json(content_type=None)).get("error", "Download failed")
                except Exception:
                    msg = "Download failed"
                raise RunakError(msg, r.status)
            ctype = r.headers.get("Content-Type", "")
            if ctype.startswith("text/") or "json" in ctype:
                raise RunakError("The server sent an error page instead of audio", 502)
            resumed = r.status == 206 and have > 0
            got = have if resumed else 0
            cl = r.headers.get("Content-Length")
            total = (got + int(cl)) if cl and cl.isdigit() else None
            with open(part, "ab" if resumed else "wb") as f:
                async for chunk in r.content.iter_chunked(64 * 1024):
                    got += len(chunk)
                    if got > limit:
                        raise RunakError("File is larger than %d MB" % (limit // 1048576))
                    f.write(chunk)
        if total and got < total:  # connection dropped early: this is the "half song" case
            raise RunakError("Incomplete download (%d of %d bytes)" % (got, total), 599)
        return got

    async def download(self, track, path=None, max_mb=MAX_MB, retries=3):
        """Download the audio to a file and return its path. Retries and resumes dropped downloads so songs are never cut in half."""
        if isinstance(track, dict) and track.get("playable") == "link":
            raise RunakError("This result is a link only (no audio). Use track['page_url'].")
        os.makedirs(self.dir, exist_ok=True)
        t = track if isinstance(track, dict) else {"id": track}
        path = path or os.path.join(self.dir, "%s - %s.mp3" % (_safe(t.get("title")), _safe(t.get("id"))))
        part, url, last = path + ".part", self.stream_link(t), None
        if os.path.exists(part):
            os.remove(part)
        for attempt in range(retries):
            try:
                got = await self._fetch_file(url, part, max_mb * 1048576)
                dur = int(t.get("duration") or 0)
                if t.get("playable") == "full" and dur > 60 and got < dur * 5600:  # far smaller than any real song of this length
                    os.remove(part)
                    raise RunakError("Downloaded file is too short, the stream was cut off", 599)
                os.replace(part, path)
                return path
            except RunakError as e:
                last = e
                if e.status in (400, 401, 403, 404, 413, 429) or "larger than" in str(e):
                    break  # retrying cannot fix these
            except asyncio.TimeoutError:
                last = RunakError("Download timed out", 599)
            except aiohttp.ClientError as e:
                last = RunakError("Download error: %s" % e, 599)
            await asyncio.sleep(0.8 * (attempt + 1))
        if os.path.exists(part):
            os.remove(part)
        raise last

    async def find_and_download(self, query, source="auto", tries=4):
        """Search and download the first result that works; if a song fails it moves on to the next one. Returns (track, path)."""
        last = RunakError("Song not found", 404)
        for t in await self.search(query, source=source, limit=tries + 2):
            if t.get("playable") == "link":
                continue
            try:
                return t, await self.download(t)
            except RunakError as e:
                last = e
                if e.status in (401, 403, 429):
                    raise
        raise last

    async def close(self):
        if self._s and not self._s.closed:
            await self._s.close()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        await self.close()


class MusicQueue:
    """Queue for one chat/group: add, skip, shuffle, loop, autoplay, and the next song downloads while the current one plays.

        q = MusicQueue(api)                  # autoplay on by default
        q.add(track)
        item = await q.next()                # -> (track, path) or None when nothing is left
    """

    def __init__(self, api, autoplay=True, loop=False):
        self.api, self.autoplay, self.loop = api, autoplay, loop
        self.items, self.current, self.history, self._pre = [], None, set(), {}

    def add(self, track, front=False):
        if track.get("playable") == "link":
            raise RunakError("This result has no audio, only a link")
        self.items.insert(0, track) if front else self.items.append(track)
        return len(self.items)

    def clear(self):
        self.items.clear()
        for task in self._pre.values():
            task.cancel()
        self._pre.clear()

    def shuffle(self):
        import random
        random.shuffle(self.items)

    async def _refill(self):
        if not (self.autoplay and self.current):
            return
        try:
            for t in await self.api.autoplay(self.current, 5):
                if t["id"] not in self.history and t.get("playable") != "link":
                    self.items.append(t)
        except RunakError:
            pass

    def _prefetch(self, t):
        if t and t["id"] not in self._pre:
            self._pre[t["id"]] = asyncio.ensure_future(self.api.download(t))

    async def next(self):
        """Song to play now as (track, path). Skips songs that fail; returns None when the queue and autoplay are empty."""
        if self.loop and self.current:
            self.items.insert(0, self.current)
        if not self.items:
            await self._refill()
        while self.items:
            t = self.items.pop(0)
            try:
                path = await (self._pre.pop(t["id"], None) or self.api.download(t))
            except RunakError:
                continue
            self.current = t
            self.history.add(t["id"])
            self._prefetch(self.items[0] if self.items else None)
            return t, path
        self.current = None
        return None


if __name__ == "__main__":  # quick test: python youtube.py "song name"
    import sys

    async def main():
        async with RunakMusic() as api:
            for t in await api.search(" ".join(sys.argv[1:]) or "lofi", limit=5):
                print(t["id"], "|", t["title"], "-", t["artist"], "|", format_duration(t.get("duration")), "|", t["playable"])
    asyncio.run(main())
