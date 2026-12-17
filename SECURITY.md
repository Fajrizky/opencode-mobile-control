# Security Policy

## Reporting a vulnerability

Please report security issues privately through GitHub's **Security → Report a vulnerability** (private advisory) on this repository rather than opening a public issue. Include:

- the affected component (plugin `src/index.ts`, panel `web/index.html` + `web/app.js`, or overlay `web/opencode-mobile-overlay.user.js`),
- reproduction steps,
- impact.

You do not need to include any real server password or session data.

## Threat model and notes

- The panel and overlay are control planes for an OpenCode server. Anyone who can reach that server with its password can approve permissions, answer questions, interrupt sessions, or switch models. Expose OpenCode only on trusted networks (LAN, Tailscale, SSH tunnel) and never on the public internet.
- **Credentials**: the panel stores the URL in `localStorage`, the password in `sessionStorage`, and only writes the password to `localStorage` when the user enables "Remember password on this device". The overlay relies on the OpenCode web UI's existing same-origin login and stores no credentials itself.
- **CORS**: OpenCode only allows `localhost`/`127.0.0.1` origins for cross-origin requests by default. If you pass `--cors`, only allow origins you control.
- **XSS**: all server-provided strings (permissions, forms, session titles, model names) are rendered with `textContent`/DOM APIs. The panel loads no inline scripts and runs under `script-src 'self'` (meta tag + header from `scripts/serve-panel.mjs`).
- **Overlay scope**: the userscript only matches localhost/private LAN/`*.local` origins and runs with `@noframes`. It uses the page's own cookies (`credentials: 'include'`) and never sends credentials to other origins.
- **Notifications**: local `showNotification` calls only; no relay, no push service, no third-party endpoints.
- **Service worker**: only caches same-origin app-shell GET requests; cross-origin API calls are never intercepted.
- **Dependency advisories**: `npm audit --omit=dev` currently reports advisories inherited from `@opencode/plugin`'s transitive tree (`@opencode/util`, `glob`, `minimatch`, npm CLI packages). No fix is available upstream yet; they are not in this repository's own code. Keep `@opencode/plugin` updated and re-run `npm audit` periodically (Dependabot also watches `package.json`).

## Supported versions

Only the latest `main` (and latest `v*` release tag) receives security fixes.
