# RUNAK MUSIC
Anime-inspired web music player: local files + YouTube.

## Features
- **YouTube playback** via the official IFrame Player API (video panel toggles with the ⛶ button)
- **Paste a YouTube link** (video, youtu.be, shorts) in the search bar + Enter to add and play
- **YouTube search and playlist import**: click ⚙ and paste a YouTube Data API v3 key (stored only in your browser)
- Local audio upload, shuffle, repeat, seek, volume
- **Jamendo source** (Creative Commons music): tap the YouTube/Jamendo button next to ⚙ to switch; add a free client ID via ⚙. Tracks stream and have a ⇩ download button
- **Link import from 20+ sites** via official embeds: Spotify, SoundCloud, Apple Music, Deezer, Tidal, Mixcloud, Audiomack, Bandcamp*, Vimeo, Dailymotion, Twitch, Kick, Rumble*, VK, TikTok, X, Instagram, Facebook, Reddit, Threads, Pinterest (*paste the site's embed URL). Embedded tracks use their own player controls
- Liked songs, recently played, persistent YouTube library, live "Up Next" queue
- Media keys / lock-screen controls; shortcuts: Space play/pause, ←/→ seek 5s, Shift+←/→ prev/next, / focus search

## Run / Deploy
Static site, no build step. Serve over http(s) (e.g. Vercel or `python3 -m http.server`); YouTube embeds don't work from `file://`.

## YouTube API key
Create one in Google Cloud Console (enable YouTube Data API v3) and restrict it to your site's domain (HTTP referrer).

## Note
Audio is played through YouTube's own embedded player; nothing is downloaded or re-hosted.
