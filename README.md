# RUNAK MUSIC
Anime-inspired web music player: local files + YouTube.

## Features
- **YouTube playback** via the official IFrame Player API (video panel toggles with the ⛶ button)
- **Paste a YouTube link** (video, youtu.be, shorts) in the search bar + Enter to add and play
- **YouTube search and playlist import**: set `YOUTUBE_API_KEY` in your environment
- Local audio upload, shuffle, repeat, seek, volume
- **Jamendo source** (Creative Commons music): tap the YouTube/Jamendo button next to ⚙ to switch; set `JAMENDO_CLIENT_ID` in your environment. Tracks stream and have a ⇩ download button
- **Link import from 20+ sites** via official embeds: Spotify, SoundCloud, Apple Music, Deezer, Tidal, Mixcloud, Audiomack, Bandcamp*, Vimeo, Dailymotion, Twitch, Kick, Rumble*, VK, TikTok, X, Instagram, Facebook, Reddit, Threads, Pinterest (*paste the site's embed URL). Embedded tracks use their own player controls
- Liked songs, recently played, persistent YouTube library, live "Up Next" queue
- Media keys / lock-screen controls; shortcuts: Space play/pause, ←/→ seek 5s, Shift+←/→ prev/next, / focus search

## Run / Deploy
Static site, no build step. Serve over http(s) (e.g. Vercel or `python3 -m http.server`); YouTube embeds don't work from `file://`.

## API keys (environment variables)
Set these in Vercel → Project → Settings → Environment Variables (or a local `.env`, see `.env.example`, and run `vercel dev`):
- `YOUTUBE_API_KEY` — YouTube Data API v3 (search, playlist import)
- `JAMENDO_CLIENT_ID` — Jamendo (free CC music + downloads)

The `api/` serverless functions add the keys on the server, so they never reach the browser.

## (old) YouTube API key
Create one in Google Cloud Console (enable YouTube Data API v3) and restrict it to your site's domain (HTTP referrer).

## Note
Audio is played through YouTube's own embedded player; nothing is downloaded or re-hosted.

## Sign in / sign out
- `GOOGLE_CLIENT_ID` (optional) enables Google sign-in: Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID → Web application. Add your site URL under Authorized JavaScript origins. Without it, the sign-in box offers a guest name.
- Library, likes, recent and playlists are saved per account **on that device** (browser storage). Syncing across devices needs a database.

## Bandcamp / Rumble
`api/embed.js` converts normal Bandcamp and Rumble links into official embeds.

## Settings, accounts and source switching
- ⚙ opens Settings: account switcher, music source (Auto / YouTube / Jamendo), API status (`api/status.js` only reports whether each variable is set) and links to the official docs for every source.
- **Auto** tries YouTube first and falls back to Jamendo if it errors or returns nothing.
- Sign up = Continue with Google (or guest). Previously used accounts are listed so you can switch between them.

## More sources and full-screen video
- `api/search.js` searches Deezer, Audius, Apple (iTunes Search), Mixcloud and Dailymotion with no key, and Spotify with optional `SPOTIFY_CLIENT_ID` + `SPOTIFY_CLIENT_SECRET`. **Auto** source mode tries them in turn.
- ⤢ in the player bar (or the F key) plays the current video full screen.

## Disclaimer
RUNAK MUSIC is an independent, third-party project. It is not affiliated with, endorsed by, or sponsored by YouTube or Google LLC. All trademarks belong to their respective owners. Use this API in accordance with YouTube's Terms of Service and applicable copyright law.

## Automatic source switching
There is no manual source switch. Every search tries YouTube, Jamendo, Deezer, Audius, Apple Music, Mixcloud, Dailymotion and Spotify in turn and uses the first one that returns results. Sources with a missing key or exhausted quota are skipped for 10 minutes.

## Premium (Rs 129 / 30 days)
Premium unlocks only two things: **Crystal Clear Voice** (vocal-clarity EQ + gentle compression on local files and streams that allow it) and **Ultra Playback** (asks YouTube for the highest quality; free is capped at 480p). Payment is by **FamPay / UPI**: set `UPI_ID` (your FamPay UPI ID, e.g. name@fam), `PAY_CONTACT` (where buyers send the payment screenshot) and `ACTIVATION_SECRET`. The buyer pays Rs 129 to your UPI ID, sends you the screenshot/UTR, you run `ACTIVATION_SECRET=... node make-code.js` and send back the code, and the buyer enters it in the Premium window (`api/pay.js` checks it). Codes are not tied to one device, so send each code to one buyer only. Premium status is stored in the browser, so it is not tamper-proof; for real enforcement use a database.

## Video screen and compatibility
YouTube/Vimeo/Dailymotion/Twitch/Kick/Rumble/VK play in a YouTube-style 16:9 watch screen (▾ Mini for a corner player, ✕ to hide). API functions run on any Node version (`api/_fetch.js` falls back to https when global fetch is missing); the page avoids newer JS syntax so older browsers work.

## Public API for Telegram bots
Open `/runakapi` to read the docs and create keys (needs `ADMIN_PASSWORD`). Endpoints: `/v1/search`, `/v1/track`, `/v1/sources`, `/v1/health` (see `api/v1.js`). Set `API_KEY_SECRET` and `ADMIN_PASSWORD` in Vercel. Keys are signed, so there is no database; to disable a key put its id (the 12 characters after `rk_`) in `REVOKED_KEYS`. Full-length streaming is offered only for Audius and Jamendo; Deezer/iTunes give 30 s previews and YouTube returns a link.

## Firebase Firestore (optional)
Set `FIREBASE_SERVICE_ACCOUNT` (the service-account JSON on one line). Collections: `apikeys` (name, revoked, uses, lastUsed, createdAt) and `codes` (premium activation codes, each usable once). With it on: API keys must exist in `apikeys`, can be listed and revoked from `/runakapi`, and show usage counts; premium codes become single-use. Keep Firestore rules on deny-all; the server uses the service account.

## Key tiers, usage and stream gateway
With Firestore on, each key has a tier (free 900/day, pro 6000/day, ultra 200000/day), daily limit, optional expiry and usage counters. `/v1/me?format=text` returns a ready Telegram message with the key's quota and usage. `/stream/au:ID?key=KEY` and `/stream/jm:ID?key=KEY` redirect to the licensed Audius/Jamendo audio. YouTube audio extraction is not included.

Search now defaults to `source=auto` (tries Audius, Jamendo, Deezer, iTunes until one has results) and caches repeat searches for 5 minutes. `/stream/deezer/ID` redirects to Deezer's 30-second preview.

Plans: FREE 900 requests/day for 30 days (Rs 0), PRO 6000/day for 90 days (Rs 90), ULTRA 200000/day for lifetime (Rs 160). Keys get the plan's validity automatically unless you type a number of days. Edit the table in `api/_auth.js` to change limits, days or prices.

## Payment QR
`upiqr.js` draws a styled, scannable UPI QR card (rounded modules, logo in the middle) in the Premium window and on `/runakapi` (QR button next to Pay). Optional: put your card artwork at `assets/upi_qr_template.png` using the same layout as the userbot's `.upiqr` template and it is used automatically; without it a default RUNAK card is drawn. The QR library loads from cdnjs.

## Owner panel, paid plans, animations
Open the site's Settings, then the Owner tab, and enter the owner password (`ADMIN_PASSWORD`) to reach `/owner.html`: create, list and revoke keys (or revoke all), approve payment orders, and make Premium activation codes. PRO and ULTRA API keys are made only after an order is approved: buyers pay by FamPay/UPI, submit their UTR on `/runakapi`, and the owner approves it. FREE keys are self-service, one per network per 30 days. Needs Firestore.

## Analytics, cleanup and speed
- **Analytics:** the site sends anonymous counts (visitors per day, page views, songs played, searches, top songs, API requests) to `/api/track`. No IP, name or account is stored. Read them in the owner panel, Analytics tab (needs Firestore).
- **Auto cleanup:** revoked keys are deleted 30 days after revoking. `vercel.json` runs `/api/cleanup` daily; set `CRON_SECRET` in Vercel. The owner panel, Tools tab, can run it now.
- **Speed and stability:** `/v1/search` with `source=auto` asks all sources at once, retries once after a timeout or 5xx, and serves a recent saved result if a source is down. The site prefetches the next song, caches searches for 3 minutes and preconnects to the music hosts.
- **Player extras:** playback speed (1x to 2x) and a sleep timer (15/30/60 min) next to the volume.

## Play, autoplay and video
`/v1/play?q=` returns the best playable match with a ready link in one call; `/v1/autoplay?id=au:ID` returns what to play next; `/v1/video?q=` returns embeddable video players (YouTube needs `YOUTUBE_API_KEY`, Dailymotion needs no key). Video is delivered as player links, not downloadable files.

## Telegram bot for API keys (example @ApiiMusicBot)
Note: `api/tgbot.js` is not part of this repository; add it before using the steps below. It is a webhook bot: /getkey (one key per Telegram account), /mykey, /stats (requests, songs played, searches, expiry), /plans, /api, and owner-only /revoke. Setup: create the bot with @BotFather, set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` (and `BOT_OWNER_ID`) in Vercel, redeploy, then open this once in a browser (replace the parts in CAPITALS):
`https://api.telegram.org/botYOUR_TOKEN/setWebhook?url=https://YOUR-SITE/api/tgbot&secret_token=YOUR_WEBHOOK_SECRET`

## Continue with Google
Set `GOOGLE_CLIENT_ID` (Google Cloud Console > APIs & Services > Credentials > Create credentials > OAuth client ID > Web application; add your site address under Authorized JavaScript origins). No client secret is needed. The button appears on the sign-in screen; Google accounts are verified by Google, so they skip the email code, and each gets one API key like any other account.

## ❄️ Winter Update
`assets/winter.js` (loaded by `index.html`) adds:
- **Winter Mode**: icy accent, frost/aurora glow, twinkling string lights, richer snowfall. Auto-on 20 Nov – end of Feb; change it in Settings → ❄️ Winter → Winter mode (Auto / On / Off).
- **Golden snowflakes** that drift across the screen; tap to catch.
- **17 winter achievements** (listening, searching, likes, lyrics, streaks, Christmas Eve/Day, New Year, snowflakes) with ranks Snowflake → Winter Legend. Shown in Settings → ❄️ Winter and in the profile panel. Progress is stored on this device (`rm_winter`) and included in Backup/Restore.
- **Winter vibes**: one-tap searches for cozy, Christmas and New Year music.

Also fixed: `esc()` stripped characters instead of escaping, accent colours gold/cyan/red did nothing, the two snow switches disagreed, `pro.js` was in `api/` (moved to `assets/`), service worker now serves scripts network-first, `/api/pay` rate limit + constant-time compare, `/api/cleanup` requires `CRON_SECRET`, YouTube proxy param whitelist and no error caching, `db.list` follows pages, smaller room signalling payloads.

## 👤 Profile and lyrics videos
- **My Profile** (sidebar, Settings → 👤 Profile, or the profile panel): Instagram-style header with photo, bio and stats, up to **3 pinned achievements** shown as highlights, and a grid of your **lyrics videos**.
- Add videos with **Save to my profile** after exporting a lyric video, or **＋ Upload video** from your device (max 150 MB). Tap a video to play, like, download, share or delete it.
- Pin achievements from the profile's 🏆 tab or from ❄️ Winter → Achievements (📍 Pin to profile).
- Videos are stored in this browser (IndexedDB), per account, so they stay on this device and are not part of Backup/Restore. A public, cross-device profile would need a storage backend.
- **Lyric video download fix:** Chrome's WebM recordings carry no duration, so players showed 0:00 and could not seek. The exporter now writes a proper Duration into the file, offers Share, and frees old downloads.
