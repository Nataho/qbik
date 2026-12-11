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
- Reset session archives the session and starts a new one
- Guest use with automatic cleanup after four hours of inactivity
- Username/password accounts
- Guest solves transfer to a new account, or import into an existing account
- Session history page, ready for the later 3D replay work
- SQLite storage, UTC timestamps, and no external services

## Stack

- React 19, TypeScript, Vite
- Hono server
- Node's built-in `node:sqlite`
- `cubing` for WCA random-state scrambles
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

A reset does not delete solves. It closes the current session and creates the next one. Stats and the timer list start fresh, and the old session stays on the History page. Session and solve timestamps are stored in UTC.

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

- `COOKIE_SECURE=auto` follows the request protocol and `X-Forwarded-Proto`.
- If you only reach the app over HTTPS and auto-detection gives you trouble, set `COOKIE_SECURE=true`.
- Do not put Qbik behind a subpath. The SPA expects to be served at `/` of its own host or port.

### Backups

The database is `/srv/qbik-data/qbik.db` (plus WAL files while running). For a consistent backup, stop the deployment and copy the SQLite files, or use `sqlite3`'s `.backup` command from the Homedroid terminal. Homedroid's Databases page can inspect the schema and rows while the app is stopped.

### Auto-deploy

Homedroid polls `main` every five minutes. The included CI runs TypeScript, tests, and a production build on every push; Homedroid's pipeline runs the tests again before switching traffic to the new build. A failed build or test keeps the previous version running.

## Data model

```text
accounts(id, kind, username, password_hash, created_at, last_seen_at, expires_at)
login_tokens(id, account_id, token_hash, created_at, last_seen_at, expires_at)
solve_sessions(id, account_id, name, started_at, ended_at)
solves(id, session_id, scramble, raw_ms, penalty, created_at, updated_at)
```

`kind` is `user` or `guest`. Penalty is `none`, `plus2`, or `dnf`. Every solve stores its scramble, so the future 3D history view will not need a migration.

## Roadmap

- 3D solve replay with the stored scramble
- Per-solve detail and session management
- Optional inspection time
- Import/export

## License

MIT
