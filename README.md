# OpenCode Mobile Control

An [OpenCode](https://opencode.ai) plugin plus mobile-friendly web controls for driving an OpenCode session from an Android (or any) mobile browser: interrupt or compact a running session, answer permission prompts, switch agent, and switch model.

> Community project, not affiliated with or endorsed by the OpenCode team.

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
  - `/approve` — approve the first pending permission (once).
  - `/deny` — reject the first pending permission.
- **`mobile_control` tool** — actions: `list_sessions`, `list_agents`, `list_models`, `list_permissions`, `reply_permission`, `interrupt`, `compact`, `switch_agent`, `switch_model`.

### Overlay userscript

Floating button (`#mc-fab`) on pages that expose `/api/info` (the OpenCode web UI). Opens a panel with session selection, interrupt, compact, agent/model switch, and automatic polling of pending permissions.

### Standalone panel

Open `web/index.html` in a mobile browser (local file or any static host). Enter the OpenCode server URL (for example `http://192.168.0.10:4096`) and server password, then control sessions from the panel.

## Setup

1. Clone this repository and install dependencies:

   ```sh
   npm install
   npm run typecheck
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
   opencode service set hostname 0.0.0.0
   opencode service start
   # or
   opencode serve --hostname 0.0.0.0 --port 4096
   ```

4. Use either:
   - **Userscript**: install `web/opencode-mobile-overlay.user.js` in Tampermonkey or Kiwi Browser and open the OpenCode web UI.
   - **Panel**: open `web/index.html` on the phone and connect with the server URL and password.

## Security notes

- Anyone who can reach the exposed OpenCode server and has the password can control the agent. Expose it only on a trusted network (LAN, Tailscale) and never on the public internet.
- The standalone panel stores the server URL and password in browser `localStorage` (`mc_cfg`). Clear browser data when using a shared device.
- `new Function` is not used and no external scripts are loaded; the panel talks only to the OpenCode server you enter.

## Development

```sh
npm install
npm run typecheck   # tsc --noEmit
```

Source layout: `src/` (plugin), `web/` (static UI). TypeScript targets ES2022 with `strict: true`.

## License

[MIT](LICENSE)
