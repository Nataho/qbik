# Qbik

Qbik is a fast, self-hosted speedcubing timer. It runs a 3x3 timer, official random-state scrambles, session stats, penalties, accounts, and a session history built to become a 3D solve browser later.

Built for [Homedroid](https://github.com/sudiptacmd/homedroid): one Node process, one SQLite file, no Docker or native modules.

## What it does

- Big timer with hold-to-arm, release-to-start, tap-to-stop
- Space on desktop, press-and-hold on touch screens
- WCA random-state 3x3 scrambles
- Live scrambled-cube net, shown green front / white top
- Solve list with newest at the bottom
- Ao5, Ao12, session average, best and worst
- Selectable +2 and DNF penalties
- Sessions can be paused, continued later, or ended
- Guest use with automatic cleanup after four hours of inactivity
- Username/password accounts
- Guest solves transfer to a new account, or import into an existing account
- Session gallery by event, with a split-pane solve and scramble viewer
- **Find a scramble** page: draw or paste a cube state, get a near-optimal solution and a scramble that recreates it
- **Old Pochmann trainer** page: check edge and corner memos against a scramble, with a labelled net, letter-by-letter feedback, and an optional blind practice timer
- Session setup modal with category icons and spinning 3D cube pickers, fixed per session
- Category and cube tags on every solve, with per-category session stats and all-time personal bests
- 15-second inspection with WCA penalties, plus an optional hidden running timer
- **Phone pads** mode: pair two phones over the network as left/right palm pads for the timer on another screen
- Saved example scrambles with names, private to each account
- SQLite storage, UTC timestamps, and no external services

## Stack

- React 19, TypeScript, Vite
- Hono server
- Node's built-in `node:sqlite`
- `cubing` for WCA random-state scrambles
- `min2phase.js` for near-optimal 3x3 solving in a browser Web Worker
- scrypt password hashing
- Vitest

## Local development

Requires Node 24 or newer.

```bash
npm install
npm run dev
```

The frontend runs at `http://localhost:5173` and proxies `/api` to the server at `http://localhost:3001`.

Useful commands:

```bash
npm run dev        # frontend + API
npm run check      # TypeScript
npm test           # unit and API tests
npm run build      # production bundle
npm start          # serve the built app
```

By default local data lives in `./data/qbik.db`. Copy `.env.example` to `.env` if you want to change the port, data directory, or cookie behavior.

## Accounts and guests

A first visit creates a guest automatically. A guest is an anonymous UUID with a login token, no username or password. Its account, sessions, and solves are deleted after four hours without an API request. The timestamp is stored in SQLite, so server restarts and downtime do not reset the clock.

Creating an account promotes the guest row and keeps everything. Signing into an existing account can move the guest solves into a new history session; the login form asks first.

There is intentionally no email field and no self-service password reset. Reset a password from the server:

```bash
npm run reset-password -- username new-password
```

Passwords are hashed with Node's `scrypt`. Login attempts are rate-limited.

## Sessions

A first visit does not silently start a session. Choose **Start session** to set its category and cube. Sessions have start and end timestamps and one of three states: **Active**, **Paused**, or **Ended**. **New session** pauses the active session if it has solves, then starts another. An empty active session is reused instead of leaving an empty paused session. **Continue** switches back to a paused session, pausing the current one when it has solves. **End session** closes the active session permanently; ended sessions are read-only. An AO5 session also ends automatically once its 5th solve is saved, and an AO12 session once its 12th solve is saved. Ending a session shows its finished summary and solve list in a modal. Selecting any solve in an ended session lets you apply +2 or DNF there; the session stats recalculate. Ended sessions also show a **Cube used** picker: choose a previously used cube name or select **+ New cube…** to type a new one. Closing that modal starts a fresh session with the same category, cube puzzle, and average preset. Stats and the solve list follow whichever session is active.

Every session has a fixed **category**, **cube**, and **average** (AO5 or AO12). The New session control in the Stats panel opens one setup modal with a category icon tile, a spinning 3D cube tile, and an average tile; tapping any tile opens its picker in the same modal. The server assigns every solve the active session's category and cube, and the homepage Stats panel shows the chosen AO5/AO12 for that session.

On the one-time session-lifecycle migration, ended sessions are preserved and any currently unfinished active sessions (including their solves) are deleted, as requested. Existing ended sessions are tagged with the category and cube of their latest solve.

## Categories and puzzles

Every session and solve is tagged with a **category** and a **cube**:

- Categories: `Speedsolve`, `Random`, `One hand`, `Blindfolded`
- Cubes: `3x3`, `2x2`, `4x4`, `5x5`, `6x6`, `7x7`

The default is `Random · 3x3`. Changing the session's cube loads that puzzle's official scramble. 3x3 keeps the cube net; the larger puzzles show the scramble text and a cube-size badge.

For the active session's category + cube, the homepage shows:

- All-time PB (gold only if the active session contains that PB)
- The session's chosen AO5 or AO12
- **Best** single solve in the active session

In the Times list, click a solve to open its detail modal with scramble, date, +2, DNF, and delete controls. The scramble and cube net sit at the bottom of the homepage. While inspection or a solve is underway, the header and all other controls hide; they return when the timer stops.

The Sessions page opens as an event gallery such as `3x3x3`, `3x3x3 Random`, `3x3x3 OH`, `3x3x3 BLD`, and `4x4x4`. Select an event to see its sessions. Selecting a session opens a split view: solve list on the left; selected solve's scramble, time, Ao5, and Ao12 on the right, with session summary at the top. Averages use the same trimmed WCA rules and DNF/+2 handling as the timer.

The `Blindfolded` category records timed BLD solves on the timer. The Old Pochmann trainer stays a practice checker and does not log solves.

### PB colours

When a solve beats your existing all-time PB for its category + cube, the stopped timer digits and glow turn gold until the next attempt starts. The first valid solve only sets the PB and does not trigger the gold state. In the Times list, only the time text is coloured: gold for an all-time PB in the session, green for the session best, with gold taking priority. The Stats panel shows PB in gold only when that PB is in the active session; otherwise it is muted. **Best** is green. `+2` keeps its yellow colour and `+` suffix so it stays distinct from gold.

When a solve beats the previous PB or the session's AO5/AO12 record, a badge shows how much faster it was than that previous record (for example `New PB −0.42`). The badge appears under the stopped timer and in the finished-session modal after an automatic average session end.

## Phone pads

Open **Phone pads** in the Speed panel to create a pairing room. The modal shows left and right QR codes and links, a 6-character code, and an editable server address for phones. Phones on the same LAN (or Tailscale) scan the links or open `/pad` and enter the code + choose Left/Right. If the laptop is on `localhost`, replace the server address with a LAN-reachable URL before scanning.

One or both phones can pair. With **two pads**, hold both to arm, lift both to start, and touch either pad to stop; inspection is skipped. With **one pad**, hold and release to start — if 15s inspection is on, it starts inspection first, then hold and release again to start the solve; touch the pad to stop. After stopping, release all pads before arming again. The laptop/third screen is display-only while paired except Escape cancels an arm/hold. Disconnecting all pads restores normal controls. Pairing rooms live in memory, expire after 30 minutes of inactivity, and carry no account data. If all pads disconnect mid-attempt, the attempt is discarded instead of saving a bogus time.

## Inspection and hidden timer

The timer settings popover (gear in the Stats panel) has per-account options:

- **Animations** — on by default. Controls popup, slide, fade, transition, and 3D cube spin animations across the app.
- **15s inspection** — on by default. Hold/release once to start the 15-second countdown, then hold/release again to start the solve. The countdown keeps running during the second hold. Escape cancels inspection. Starting after 15 seconds adds +2; starting after 17 seconds records a DNF. Blindfolded always skips inspection; the first hold/release starts the solve, and the time includes memo plus solve.
- **Hide timer** — off by default. Hides the running timer digits until you stop. The inspection countdown stays visible, and the final time appears when you stop.

## Find a scramble

The Find page has two ways to enter a cube state:

- **Draw state** — paint the six faces. Centres are locked, and the orientation is always green front / white top.
- **Paste scramble** — enter a face-turn algorithm. Qbik fills the schematic and keeps the exact input sequence.

The solver runs in a browser Web Worker using Kociemba's two-phase algorithm. It returns one near-optimal sequence, usually around 18–22 moves. When the state was drawn, the scramble output is the inverse of that solution and is verified to reproduce the schematic. When the exact scramble was pasted, that original sequence is preserved.

A cube state does not uniquely determine the original scramble. The generated scramble is an equivalent way to reach the same state, not a recovery of the original path.

Solved states can be saved as named examples. They are private to the account (or guest), stored server-side, and can be loaded back into the schematic, copied, or deleted.

## Old Pochmann trainer

The Blind page is a practice checker with an optional timed mode. Choose an official scramble or a saved Find example, then type the targets you would memorise. The labelled net shows the letter scheme on the scrambled cube, with the buffer sticker highlighted. Qbik applies the Old Pochmann shots to the scramble and checks the result:

- **Full solve** checks the edges, the parity button, and the corners.
- **Edges** checks only the edges. **Corners** checks only the corners and ignores parity.
- Each letter is one shot. Spaces and line breaks are only grouping, so `GR DW IN` means six targets.
- Any target order or cycle break that actually solves the selected pieces passes. Qbik is not comparing against one mandatory memo.
- On a miss, Qbik marks the first target that leaves your valid prefix and shows the next targets from that prefix.

Edges use the UR buffer and T-perm. Corners use the ULB buffer and the modified Y-perm. Flipped edges and twisted corners are handled by the extra targets those cases require.

Each account has its own defaults and can change:

- Front and top colours (default green front, white top; same or opposite colours are rejected)
- Edge buffer reading: the top sticker or the side sticker
- Whether the parity button appears in full solve. When it is disabled, full-solve checks account for parity automatically.
- The 24 edge and 24 corner sticker labels. A–X is the default, and every label can be edited. Editing is optional; the default scheme works immediately.

At the bottom of the Blind page is a practice timer that uses the same two-stage hold/release flow as the main timer, with no inspection and no scramble reset on stop. It respects the account's **Hide timer** setting. Stopping only freezes the clock, so the scramble, net, memo inputs, and check result stay in place. The scramble changes only through **New scramble** or picking a saved scramble, which also resets the timer. Nothing is saved to solve history or stats.

Blindfold settings are stored per account or guest. No solve times or history are recorded by this page.

## Deploy on Homedroid

Homedroid's Node deployment flow installs dependencies, runs the build command, runs `.homedroid/pipeline.json` steps, and starts the app with `$PORT`.

1. Push this repository to GitHub.
2. In Homedroid, open **Deployments → New deployment → From Git**.
3. Use these settings:

```text
Name:            Qbik
Port:            3010 (or any free port)
Repository:      https://github.com/Nataho/qbik
Branch:          main
Runtime:         Node.js
Build command:   npm run build
Start command:   npm start
```

4. Add environment variables:

```text
QB_DATA_DIR=/srv/qbik-data
COOKIE_SECURE=auto
```

Homedroid sets `PORT`, `HOST`, and `NODE_ENV=production` itself.

### The one critical deployment detail

**Set `QB_DATA_DIR` outside `/srv/qbik`.** Homedroid redeploys run `git clean -fdx -e node_modules -e .venv` inside the deployment directory. A SQLite file stored in the repo directory would be deleted on the next deploy. `/srv/qbik-data` lives outside that checkout and survives redeploys. The server creates the directory if it is missing.

The default production fallback is also `/srv/qbik-data` when `/srv` exists, but set it explicitly.

### HTTPS and Tailscale

Keep the app on your LAN or tailnet. Homedroid's direct LAN address is HTTP; the Tailscale or reverse-proxy HTTPS address is the one to use for signing in.

Qbik supports being mounted under a Tailscale Serve path while still being usable at the device's own port. For port 3010:

```sh
tailscale serve --bg --set-path=/qbik 3010
```

The app is then available at both:

```text
http://<device>:3010/             # direct LAN / device address
https://<machine>.<tailnet>.ts.net/qbik/   # tailnet HTTPS
```

Tailscale strips `/qbik` before forwarding, so the Node process receives requests at `/`. The browser-side base-path bootstrap and relative Vite assets keep links, the solver worker, and API calls correct at either address.

- No path-specific build command is needed.
- `QB_BASE_PATH` is optional. Set it only if a proxy preserves the prefix instead of stripping it; Tailscale strips it. The server also accepts a preserved prefix when this is set.
- Auth cookies default to `/`, so the same deployment works at both the device port and the `/qbik` path. If you only ever use the path and want a path-scoped cookie, set `QB_COOKIE_PATH=/qbik`; this intentionally breaks root access.
- `COOKIE_SECURE=auto` follows the request protocol and `X-Forwarded-Proto`.
- If you only reach the app over HTTPS and auto-detection gives you trouble, set `COOKIE_SECURE=true`.

### Backups

The database is `/srv/qbik-data/qbik.db` (plus WAL files while running). For a consistent backup, stop the deployment and copy the SQLite files, or use `sqlite3`'s `.backup` command from the Homedroid terminal. Homedroid's Databases page can inspect the schema and rows while the app is stopped.

### Auto-deploy

Homedroid polls `main` every five minutes. The included CI runs TypeScript, tests, and a production build on every push; Homedroid's pipeline runs the tests again before switching traffic to the new build. A failed build or test keeps the previous version running.

## Data model

```text
accounts(id, kind, username, password_hash, created_at, last_seen_at, expires_at)
login_tokens(id, account_id, token_hash, created_at, last_seen_at, expires_at)
solve_sessions(id, account_id, name, category, puzzle, status, average_type, cube_name, started_at, ended_at)
solves(id, session_id, scramble, raw_ms, penalty, category, puzzle, created_at, updated_at)
saved_examples(id, account_id, name, scramble, solution, facelets, created_at)
```

`kind` is `user` or `guest`. Session status is `active`, `paused`, or `ended`; penalty is `none`, `plus2`, or `dnf`. Every solve stores its scramble for the session detail viewer and future 3D replay.

## Roadmap

- 3D solve replay with the stored scramble
- Import/export

## Third-party

- `cubing` — MPL-2.0 / GPL-3.0-or-later — WCA random-state scrambles
- `min2phase.js` — MIT (or GPL-3.0) — Kociemba two-phase solver
- `Hono`, `React`, `Vite`, and the other dependencies keep their own licenses.

Full notices are in [THIRD_PARTY.md](THIRD_PARTY.md).

## License

MIT
