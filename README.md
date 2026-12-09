# Breeze web

The website for **Breeze — Server Manager**, a local-first Minecraft server manager
for Windows, Linux and macOS.

- **Live site:** https://ryoxzdevz-byte.github.io/Breeze-web/
- **App repository:** https://github.com/ryoxzdevz-byte/Breeze-Server-Manager

## What is here

| Path | Purpose |
| --- | --- |
| `index.html` | The single-page site: hero, device availability, features, live network, latest update and licenses. |
| `styles.css` | Graphite editorial theme: hairline grids, mono labels and a blurred background image (`assets/background.jpg`). |
| `app.js` | Fetches the latest GitHub release, polls the anonymous presence topic and powers the reveal/scroll effects. |
| `data/release.json` | Fallback copy of the latest release, refreshed by the deploy workflow. |
| `assets/` | Logo and app screenshots. |
| `.github/workflows/pages.yml` | Deploys the site to GitHub Pages on every push, once a day and on demand. |

## Live data

**Latest update.** `app.js` first calls the GitHub Releases API for the app
repository. If that is rate-limited or blocked, it falls back to the bundled
`data/release.json`, which the Pages workflow refreshes at deploy time.

**Online servers.** The Breeze desktop app publishes a small anonymous heartbeat
to a public [ntfy.sh](https://ntfy.sh) topic while it runs:

```json
{ "id": "<random install id>", "event": "presence", "servers": 2, "players": 5, "v": "0.4" }
```

The site polls the topic, keeps the newest heartbeat for each install from the
last 15 minutes, and sums the running servers and players. There is no account,
no personal data, no server files and no world names in the heartbeat.

## Local preview

The site is plain HTML, CSS and JavaScript:

```sh
python -m http.server 8000
```

Then open <http://localhost:8000>.

## Licenses

- The Breeze app is licensed under **CC BY-NC-SA 4.0**. See the app repository's
  `LICENSE` and `NOTICE.md`.
- The CraftIP protocol modules are **AGPL-3.0-only**.
- Breeze was inspired by **Minecraft Server Creator** by ddavidel and adds
  online-host-style features on top of that idea. The original project is
  credited in the site's licenses section.
