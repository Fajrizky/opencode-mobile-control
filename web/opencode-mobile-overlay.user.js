// ==UserScript==
// @name         OpenCode Mobile Control Overlay
// @namespace    opencode-mobile-control
// @version      0.2.2
// @description  Floating quick-action bar for OpenCode web UI on mobile
// @license      MIT
// @homepageURL  https://github.com/Fajrizky/opencode-mobile-control
// @supportURL   https://github.com/Fajrizky/opencode-mobile-control/issues
// @downloadURL  https://raw.githubusercontent.com/Fajrizky/opencode-mobile-control/main/web/opencode-mobile-overlay.user.js
// @updateURL    https://raw.githubusercontent.com/Fajrizky/opencode-mobile-control/main/web/opencode-mobile-overlay.user.js
// @match        http://localhost:*/*
// @match        http://127.0.0.1:*/*
// @match        http://[::1]:*/*
// @include      /^https?:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|[a-z0-9-]+\.local)(:\d+)?(\/|$)/
// @noframes
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function () {
  'use strict';
  // Only activate on OpenCode web UI (has /api/info)
  fetch('/api/info', { credentials: 'include' }).then(r => {
    if (!r.ok) return;
    init();
  }).catch(() => {});

  function init() {
    if (document.getElementById('mc-fab')) return;
    const style = document.createElement('style');
    style.textContent = `
      #mc-fab { position: fixed; right: 12px; bottom: 12px; z-index: 99999; width: 56px; height: 56px; border-radius: 50%; background: #2f6feb; color: #fff; font-size: 22px; border: none; box-shadow: 0 4px 12px rgba(0,0,0,.4); }
      #mc-panel { position: fixed; right: 12px; bottom: 76px; z-index: 99999; width: 300px; max-width: calc(100vw - 24px); background: #151821; color: #e6e8ee; border: 1px solid #232734; border-radius: 12px; padding: 12px; display: none; box-shadow: 0 8px 24px rgba(0,0,0,.5); font-family: -apple-system, sans-serif; }
      #mc-panel.show { display: block; }
      #mc-panel h3 { margin: 0 0 8px; font-size: 15px; }
      #mc-panel select, #mc-panel button { width: 100%; padding: 10px; margin: 4px 0; border-radius: 8px; border: 1px solid #2a2f3d; background: #1b1f2a; color: #e6e8ee; font-size: 14px; }
      #mc-panel button { border: none; background: #2f6feb; font-weight: 600; }
      #mc-panel button.danger { background: #d64545; }
      #mc-panel button.secondary { background: #2a2f3d; }
      #mc-panel .row { display: flex; gap: 6px; }
      #mc-panel .row button { flex: 1; }
      #mc-panel .perm { background: #1b1f2a; border-radius: 8px; padding: 8px; margin: 6px 0; }
      #mc-panel .perm .act { color: #f0b429; font-weight: 600; font-size: 13px; }
      #mc-panel .perm .msg { font-size: 12px; color: #e6e8ee; margin-top: 4px; white-space: pre-wrap; word-break: break-word; }
      #mc-panel .perm .res { font-size: 11px; color: #9aa3b2; word-break: break-all; white-space: pre-wrap; margin-top: 4px; }
      #mc-panel .perm pre.meta { margin: 4px 0 0; font-size: 10px; color: #9aa3b2; background: #12151c; border-radius: 6px; padding: 6px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
      #mc-panel .perm details { margin-top: 4px; font-size: 11px; color: #9aa3b2; }
      #mc-panel .perm details summary { cursor: pointer; }
      #mc-toast { position: fixed; bottom: 80px; left: 50%; transform: translateX(-50%); background: #2f6feb; color: #fff; padding: 8px 14px; border-radius: 8px; font-size: 13px; display: none; z-index: 100000; }
      #mc-toast.show { display: block; }
      #mc-toast.err { background: #d64545; }
    `;
    document.head.appendChild(style);

    const fab = document.createElement('button');
    fab.id = 'mc-fab';
    fab.textContent = '⚡';
    document.body.appendChild(fab);

    const panel = document.createElement('div');
    panel.id = 'mc-panel';
    panel.innerHTML = `
      <h3>Mobile Control</h3>
      <select id="mc-session"></select>
      <div class="row">
        <button id="mc-interrupt" class="danger">Interrupt</button>
        <button id="mc-compact" class="secondary">Compact</button>
      </div>
      <div id="mc-perms"></div>
      <select id="mc-agent"></select>
      <button id="mc-switch-agent" class="secondary">Switch Agent</button>
      <select id="mc-model"></select>
      <button id="mc-switch-model" class="secondary">Switch Model</button>
    `;
    document.body.appendChild(panel);

    const toast = document.createElement('div');
    toast.id = 'mc-toast';
    document.body.appendChild(toast);

    function showToast(msg, err) {
      toast.textContent = msg;
      toast.className = 'show' + (err ? ' err' : '');
      clearTimeout(showToast._t);
      showToast._t = setTimeout(() => toast.className = '', 2200);
    }

    async function api(path, opts) {
      let r;
      try {
        r = await fetch(path, Object.assign({ credentials: 'include', headers: { 'Content-Type': 'application/json' } }, opts || {}));
      } catch (e) {
        throw new Error('Network error');
      }
      if (!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0, 120));
      if (r.status === 204) return null;
      return r.json();
    }

    async function loadSessions() {
      const r = await api('/api/session?limit=50');
      const data = r.data || [];
      const sel = document.getElementById('mc-session');
      const prev = sel.value;
      sel.innerHTML = '';
      data.forEach(s => {
        const o = document.createElement('option');
        o.value = s.id; o.textContent = (s.title || s.id).slice(0, 36);
        sel.appendChild(o);
      });
      if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
    }
    async function loadAgents() {
      const r = await api('/api/agent');
      const data = r.data || [];
      const sel = document.getElementById('mc-agent');
      sel.innerHTML = '';
      data.filter(a => a.mode !== 'subagent').forEach(a => {
        const o = document.createElement('option');
        o.value = a.id; o.textContent = a.name || a.id;
        sel.appendChild(o);
      });
    }
    async function loadModels() {
      const r = await api('/api/model');
      const data = r.data || [];
      const sel = document.getElementById('mc-model');
      sel.innerHTML = '';
      const seen = new Map();
      // Keep every model the server returns, regardless of status (enabled, beta, etc.).
      data.forEach(m => {
        const id = m.id || m.modelID;
        const key = m.providerID + '/' + id;
        if (!seen.has(key)) seen.set(key, m);
      });
      [...seen.values()]
        .sort((a, b) => String((a.name || a.id || a.modelID) + a.providerID).localeCompare(String((b.name || b.id || b.modelID) + b.providerID)))
        .forEach(m => {
          const o = document.createElement('option');
          o.value = JSON.stringify({ providerID: m.providerID, id: m.id || m.modelID });
          const status = m.status && m.status !== 'active' ? ' [' + m.status + ']' : '';
          o.textContent = (m.name || m.id || m.modelID) + ' (' + m.providerID + ')' + status;
          sel.appendChild(o);
        });
    }
    function setPermsStatus(text) {
      const c = document.getElementById('mc-perms');
      c.replaceChildren();
      const el = document.createElement('div');
      el.style.fontSize = '12px';
      el.style.color = '#9aa3b2';
      el.style.margin = '6px 0';
      el.textContent = text;
      c.appendChild(el);
    }
    async function loadPerms() {
      const sid = document.getElementById('mc-session').value;
      if (!sid) return;
      try {
        const r = await api('/api/session/' + encodeURIComponent(sid) + '/permission');
        const data = r.data || [];
        const c = document.getElementById('mc-perms');
        c.replaceChildren();
        if (!data.length) { setPermsStatus('No pending permissions.'); return; }
        data.forEach(p => {
          const d = document.createElement('div');
          d.className = 'perm';

          const act = document.createElement('div');
          act.className = 'act';
          act.textContent = String(p.action ?? '');
          d.appendChild(act);

          if (p.message) {
            const msg = document.createElement('div');
            msg.className = 'msg';
            msg.textContent = String(p.message);
            d.appendChild(msg);
          }

          const resources = Array.isArray(p.resources) ? p.resources : [];
          if (resources.length > 0) {
            const res = document.createElement('div');
            res.className = 'res';
            res.textContent = resources.join('\n');
            d.appendChild(res);
          }

          if (p.metadata && typeof p.metadata === 'object' && Object.keys(p.metadata).length > 0) {
            const details = document.createElement('details');
            const summary = document.createElement('summary');
            summary.textContent = 'Details';
            const meta = document.createElement('pre');
            meta.className = 'meta';
            meta.textContent = JSON.stringify(p.metadata, null, 2);
            details.append(summary, meta);
            d.appendChild(details);
          }

          const row = document.createElement('div');
          row.className = 'row';
          row.style.marginTop = '6px';
          // Quick actions only approve once or reject; "Always allow" stays out of the mobile UI.
          [['Approve', 'once', 'background:#2ea043'], ['Reject', 'reject', 'background:#d64545']].forEach(([label, decision, bg]) => {
            const b = document.createElement('button');
            b.textContent = label;
            b.style.cssText = bg;
            b.addEventListener('click', async () => {
              try {
                await api('/api/session/' + encodeURIComponent(sid) + '/permission/' + encodeURIComponent(p.id) + '/reply', {
                  method: 'POST', body: JSON.stringify({ decision })
                });
                showToast('Permission ' + decision);
                loadPerms();
              } catch (e) { showToast(e.message, true); }
            });
            row.appendChild(b);
          });

          d.appendChild(row);
          c.appendChild(d);
        });
      } catch (e) {}
    }

    async function refreshAll() {
      try { await Promise.all([loadSessions(), loadAgents(), loadModels()]); await loadPerms(); showToast('Refreshed'); }
      catch (e) { showToast(e.message, true); }
    }

    fab.addEventListener('click', () => {
      panel.classList.toggle('show');
      if (panel.classList.contains('show')) refreshAll();
    });

    document.getElementById('mc-interrupt').addEventListener('click', async () => {
      const sid = document.getElementById('mc-session').value;
      if (!sid) return showToast('Select session', true);
      try { await api('/api/session/' + encodeURIComponent(sid) + '/interrupt?resume=false', { method: 'POST' }); showToast('Interrupted'); }
      catch (e) { showToast(e.message, true); }
    });
    document.getElementById('mc-compact').addEventListener('click', async () => {
      const sid = document.getElementById('mc-session').value;
      if (!sid) return showToast('Select session', true);
      try { await api('/api/session/' + encodeURIComponent(sid) + '/compact', { method: 'POST' }); showToast('Compacted'); }
      catch (e) { showToast(e.message, true); }
    });
    document.getElementById('mc-switch-agent').addEventListener('click', async () => {
      const sid = document.getElementById('mc-session').value;
      const agent = document.getElementById('mc-agent').value;
      if (!sid || !agent) return showToast('Select session & agent', true);
      try { await api('/api/session/' + encodeURIComponent(sid) + '/agent', { method: 'POST', body: JSON.stringify({ agent }) }); showToast('Agent -> ' + agent); }
      catch (e) { showToast(e.message, true); }
    });
    document.getElementById('mc-switch-model').addEventListener('click', async () => {
      const sid = document.getElementById('mc-session').value;
      if (!sid) return showToast('Select session', true);
      try {
        const m = JSON.parse(document.getElementById('mc-model').value);
        await api('/api/session/' + encodeURIComponent(sid) + '/model', { method: 'POST', body: JSON.stringify({ model: m }) });
        showToast('Model switched');
      } catch (e) { showToast(e.message, true); }
    });
    document.getElementById('mc-session').addEventListener('change', loadPerms);

    setInterval(() => {
      if (panel.classList.contains('show') && document.visibilityState === 'visible') loadPerms();
    }, 5000);
  }
})();
