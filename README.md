# noobplayer discord rpc

Chrome extension that shows noobplayer's current track as Discord Rich Presence.
Extensions can't reach Discord directly, so a small local Python helper does it.

Needs: Python 3.8+, the Discord **desktop** app, and Chrome 116+ (or Edge / Brave / Chromium).

## Setup
1. Put this folder somewhere permanent.
2. At https://discord.com/developers/applications create an application. Its name is what
   Discord shows ("Listening to <name>"), so call it `noobplayer`. Copy the **Application ID**.
3. Run `python host/install.py` (`python3` on macOS / Linux).
4. Open `chrome://extensions`, turn on Developer mode, **Load unpacked**, pick `extension/`.
5. Click the extension icon and paste the Application ID.
6. Reload your noobplayer tab and play something.

In Discord, "Share your activity" must be on (Settings > Activity Privacy).

## Notes
- Works in both standalone and lobby mode. Passwords and participant names are never sent.
- In a public lobby the title, artwork and button link to the lobby instead of the song, so
  anyone who sees your profile can join. Private lobbies keep the song link and send no code.
- Your own profile doesn't show presence buttons; other people see them.
- Updates are spaced 4 seconds apart to stay within Discord's rate limit.
- The content script runs on every http(s) page, but does nothing unless the page is noobplayer.
  To limit it, change `matches` in `extension/manifest.json` to your domain.
- Flatpak / Snap browsers usually can't launch local helpers.
- Uninstall: `python host/install.py --uninstall`, then remove the extension.