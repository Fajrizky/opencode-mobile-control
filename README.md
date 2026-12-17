# OpenCode Mobile Control

An [OpenCode](https://opencode.ai) plugin plus mobile-friendly web controls for driving an OpenCode session from an Android (or any) mobile browser: interrupt or compact a running session, answer permission prompts, switch agent, and switch model.

> Community project, not affiliated with or endorsed by the OpenCode team.

![OpenCode Mobile Control panel](docs/panel.png)

Tested against `@opencode/plugin` 2.2.7 and the OpenCode 2.6.1 HTTP API (OpenCode CLI 2.5.x).

## Components

| Path | What it is |
| --- | --- |
| `src/index.ts` | OpenCode plugin. Registers quick slash commands `/mc`, `/interrupt`, `/compact`, `/approve`, `/deny`, and the `mobile_control` tool. |
| `web/opencode-mobile-overlay.user.js` | Userscript (Tampermonkey / Kiwi Browser) that injects a floating action bar into the OpenCode web UI. |
| `web/index.html` | Standalone mobile-friendly control panel. Alternative to the userscript. |

### Plugin

- **Slash commands**
  - `/mc` — show Mobile Control help.
  - `/interrupt` — interrupt the current session.
  - `/compact` — compact the current session.
  - `/approve` — approve the first pending permission (once) and report which action/resources it approved.
  - `/deny` — reject the first pending permission and report which action/resources it rejected.
- **`mobile_control` tool** — actions: `list_sessions`, `list_agents`, `list_models`, `list_permissions`, `reply_permission`, `interrupt`, `compact`, `switch_agent`, `switch_model`. List actions return compact summaries.

### Permission UI

The panel and overlay render each pending permission with its full action, message, resources (one per line), and collapsible metadata. Quick buttons only offer **Approve** (once) and **Reject**; "Always allow" is intentionally not offered on mobile. The `/approve` slash command likewise approves once and reports the action/resources it approved.

### Agent and model pickers

Both pickers list everything the server returns: all primary/all agents including custom and hidden ones (subagents are excluded), and every model in `/api/model` regardless of status (enabled, beta, etc.), labeled with its provider and non-active status. The standalone panel also has a model filter box.

### Overlay userscript

Floating button (`#mc-fab`) on pages that expose `/api/info` (the OpenCode web UI). Opens a panel with session selection, interrupt, compact, agent/model switch, and automatic polling of pending permissions while the panel is open and the tab is visible.

By default it matches `localhost`, `127.0.0.1`, `[::1]`, and private LAN addresses (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`, `*.local`). If you reach OpenCode through another hostname (for example a tunnel), add a `@match` line for it.

The script's `@updateURL`/`@downloadURL` point at the `main` branch on GitHub, so Tampermonkey can check for updates automatically.

### Standalone panel

Open `web/index.html` in a mobile browser from an allowed origin (see **CORS** below). Enter the OpenCode server URL (for example `http://192.168.0.10:4096`) and server password, then control sessions from the panel.

The server expects HTTP Basic auth with username `opencode` and your OpenCode server password; the panel handles that for you.

## Setup

1. Clone this repository and install dependencies:

   ```sh
   npm ci
   npm run typecheck
   npm test
   ```

2. Register the plugin in `~/.config/opencode/opencode.jsonc`:

   ```jsonc
   {
     "plugin": [
       "/absolute/path/to/opencode-mobile-control"
     ]
   }
   ```

   OpenCode auto-reloads after the config is saved.

3. Expose the OpenCode server to your phone (same LAN or a private network such as Tailscale):

   ```sh
   opencode serve --hostname 0.0.0.0 --port 4096
   ```

4. Use either:
   - **Userscript**: install `web/opencode-mobile-overlay.user.js` in Tampermonkey or Kiwi Browser and open the OpenCode web UI. The web UI is same-origin, so no CORS setup is needed.
   - **Panel**: serve `web/index.html` from an origin the server allows (simplest: `npm run panel` then open `http://localhost:8080/index.html`), then connect with the server URL and password.

### Quick start with an SSH tunnel

If you reach the computer running OpenCode over SSH (this also covers the native app's missing SSH support), forward the server port and serve the panel on localhost:

```sh
# On the phone/laptop terminal, or in Termius/etc.:
ssh -L 4096:localhost:4096 user@your-server
# On the machine running OpenCode:
npm run panel          # serves http://localhost:8080/index.html
```

Then open `http://localhost:4096` for the OpenCode web UI (the overlay works there without extra setup) or `http://localhost:8080/index.html` for the panel. Both origins are `localhost`, which the OpenCode server allows via CORS without `--cors`.

Use `npm run panel -- 9000` to change the port, or `HOST=0.0.0.0 npm run panel` to listen on the LAN (then start OpenCode with `--cors http://<host>:<port>`).

### CORS (standalone panel only)

The OpenCode server only sends `Access-Control-Allow-Origin` for `http://localhost:*` and `http://127.0.0.1:*` origins by default. A `file://` page sends `Origin: null`, and a page served from another host or port gets no CORS header, so the browser blocks the requests.

Pick one of these:

- Serve the panel from the same machine as OpenCode and open `http://localhost:<port>/index.html` in a browser on that machine (or forward the port to your phone with SSH).
- Or allow the panel's origin explicitly when starting OpenCode:

  ```sh
  opencode serve --hostname 0.0.0.0 --port 4096 --cors http://192.168.0.10:8080
  ```

  where `http://192.168.0.10:8080` is the origin serving `web/index.html` (repeat `--cors` for more origins).

## Security notes

- Anyone who can reach the exposed OpenCode server and has the password can control the agent. Expose it only on a trusted network (LAN, Tailscale) and never on the public internet.
- The panel stores the server URL in `localStorage`. The password goes to `sessionStorage` (cleared when the tab closes) and is written to `localStorage` only when **Remember password on this device** is checked.
- Permission data is rendered with `textContent`; do not replace that with `innerHTML` for server-provided strings.
- The userscript runs only on local/private origins by default and does not run in frames (`@noframes`).

## Development

```sh
npm ci
npm run typecheck   # tsc --noEmit
npm test            # node:test smoke tests
```

CI (`.github/workflows/ci.yml`) runs `npm ci`, `npm run typecheck`, and `npm test` on pushes and pull requests.

Source layout: `src/` (plugin), `web/` (static UI), `scripts/serve-panel.mjs` (local panel server), `test/` (smoke tests). TypeScript targets ES2022 with `strict: true`.

`package.json` exports `./src/index.ts` directly (raw TypeScript). That is what OpenCode loads for a local-path plugin; this package is not published to npm.

## License

[MIT](LICENSE)
