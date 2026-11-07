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
