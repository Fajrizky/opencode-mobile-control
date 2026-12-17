# Contributing

Thanks for helping improve OpenCode Mobile Control.

## Development setup

Requirements: Node.js >= 22.18 (the tests import `src/index.ts` directly via Node's type stripping).

```sh
npm ci
npm run typecheck
npm test
```

Other useful commands:

- `npm run panel` — serve `web/` at `http://localhost:8080/index.html` (also `node scripts/serve-panel.mjs <port>`).
- `node --check web/app.js` / `web/sw.js` / `web/opencode-mobile-overlay.user.js` — quick syntax check for the static UI.

## Guidelines

- Keep changes small and focused; match existing code style (no formatter config yet — 2 spaces, no semicolons in `src/`, single quotes in `web/app.js`/scripts).
- Never inject server-provided strings into `innerHTML`; build DOM nodes and set `textContent`.
- Do not offer an "Always allow" quick action in mobile permission UI (Approve once / Reject only).
- Keep the panel free of inline scripts and inline `<style>` blocks; the CSP is `script-src 'self'` and `serve-panel.mjs` enforces it.
- Update `test/plugin.test.mjs` or `test/panel-server.test.mjs` when you change behaviour that those smoke tests cover.
- For UI changes, verify against a real OpenCode server when possible. The HTTP routes used here were validated against OpenCode 2.6.1 (`/openapi.json`).
- Do not commit secrets, real server passwords, or `.env` files.

## Pull requests

1. Fork/branch from `main`.
2. Make sure `npm run typecheck` and `npm test` pass (CI runs both).
3. Describe the problem, the change, and how you verified it (commands and, for UI changes, screenshots).
4. You own your PR until checks are green and review comments are answered.

## Reporting bugs

Open an issue with your OpenCode version, whether the problem is in the plugin slash commands / `mobile_control` tool, the standalone panel, or the overlay userscript, and the exact error text (never paste your server password).
