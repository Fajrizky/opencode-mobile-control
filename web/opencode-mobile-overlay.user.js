// ==UserScript==
// @name         OpenCode Mobile Control Overlay
// @namespace    opencode-mobile-control
// @version      0.4.0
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
      #mc-panel { position: fixed; right: 12px; bottom: 76px; z-index: 99999; width: 300px; max-width: calc(100vw - 24px); max-height: calc(100vh - 110px); overflow-y: auto; background: #151821; color: #e6e8ee; border: 1px solid #232734; border-radius: 12px; padding: 12px; display: none; box-shadow: 0 8px 24px rgba(0,0,0,.5); font-family: -apple-system, sans-serif; }
      #mc-panel.show { display: block; }
      #mc-panel h3 { margin: 0 0 8px; font-size: 15px; }
      #mc-panel select, #mc-panel button, #mc-panel input, #mc-panel textarea { width: 100%; padding: 10px; margin: 4px 0; border-radius: 8px; border: 1px solid #2a2f3d; background: #1b1f2a; color: #e6e8ee; font-size: 14px; font-family: inherit; }
      #mc-panel button { border: none; background: #2f6feb; font-weight: 600; }
      #mc-panel button.danger { background: #d64545; }
      #mc-panel button.secondary { background: #2a2f3d; }
      #mc-panel .row { display: flex; gap: 6px; }
      #mc-panel .row button { flex: 1; }
      #mc-panel .statusline { font-size: 12px; color: #9aa3b2; margin: 2px 0 6px; }
      #mc-panel .statusline.running { color: #2ea043; }
      #mc-panel .perm, #mc-panel .form { background: #1b1f2a; border-radius: 8px; padding: 8px; margin: 6px 0; }
      #mc-panel .perm .act, #mc-panel .form-title { color: #f0b429; font-weight: 600; font-size: 13px; }
      #mc-panel .perm .msg { font-size: 12px; color: #e6e8ee; margin-top: 4px; white-space: pre-wrap; word-break: break-word; }
      #mc-panel .perm .res { font-size: 11px; color: #9aa3b2; word-break: break-all; white-space: pre-wrap; margin-top: 4px; }
      #mc-panel .perm pre.meta, #mc-panel .form pre.meta { margin: 4px 0 0; font-size: 10px; color: #9aa3b2; background: #12151c; border-radius: 6px; padding: 6px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
      #mc-panel .perm details, #mc-panel .form details { margin-top: 4px; font-size: 11px; color: #9aa3b2; }
      #mc-panel .perm details summary, #mc-panel .form details summary { cursor: pointer; }
      #mc-panel .field { margin-top: 8px; }
      #mc-panel .field label { display: block; font-size: 12px; color: #9aa3b2; }
      #mc-panel .field .field-desc { font-size: 11px; color: #9aa3b2; margin: 2px 0 4px; white-space: pre-wrap; }
      #mc-panel .checkline { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #e6e8ee; margin-top: 4px; }
      #mc-panel .checkline input { width: auto; margin: 0; }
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
      <div id="mc-status" class="statusline">No session selected</div>
      <div class="row">
        <button id="mc-interrupt" class="danger">Interrupt</button>
        <button id="mc-compact" class="secondary">Compact</button>
      </div>
      <div id="mc-perms"></div>
      <div id="mc-forms"></div>
      <select id="mc-agent"></select>
      <button id="mc-switch-agent" class="secondary">Switch Agent</button>
      <select id="mc-model"></select>
      <button id="mc-switch-model" class="secondary">Switch Model</button>
    `;
    document.body.appendChild(panel);

    const toast = document.createElement('div');
    toast.id = 'mc-toast';
    document.body.appendChild(toast);

    function mk(tag, cls, text) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    }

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
      const text = await r.text();
      return text ? JSON.parse(text) : null;
    }

    let activeSessions = new Set();

    function updateStatus() {
      const sid = document.getElementById('mc-session').value;
      const running = !!sid && activeSessions.has(sid);
      const el = document.getElementById('mc-status');
      el.className = 'statusline' + (running ? ' running' : '');
      el.textContent = !sid ? 'No session selected' : running ? 'Running' : 'Idle';
    }

    async function loadStatus() {
      try {
        const r = await api('/api/session/active');
        const data = r && r.data ? r.data : (r || {});
        activeSessions = new Set(Object.keys(data));
      } catch (e) { /* keep last known */ }
      updateStatus();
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
      updateStatus();
    }
    async function loadAgents() {
      const r = await api('/api/agent');
      const data = r.data || [];
      const sel = document.getElementById('mc-agent');
      sel.innerHTML = '';
      data.filter(a => a && a.mode !== 'subagent').forEach(a => {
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
    function setSectionStatus(id, text) {
      const c = document.getElementById(id);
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
        if (!data.length) { setSectionStatus('mc-perms', 'No pending permissions.'); return; }
        data.forEach(p => {
          const d = mk('div', 'perm');

          const act = mk('div', 'act', String(p.action ?? ''));
          d.appendChild(act);

          if (p.message) d.appendChild(mk('div', 'msg', String(p.message)));

          const resources = Array.isArray(p.resources) ? p.resources : [];
          if (resources.length > 0) d.appendChild(mk('div', 'res', resources.join('\n')));

          if (p.metadata && typeof p.metadata === 'object' && Object.keys(p.metadata).length > 0) {
            const details = mk('details');
            details.appendChild(mk('summary', null, 'Details'));
            details.appendChild(mk('pre', 'meta', JSON.stringify(p.metadata, null, 2)));
            d.appendChild(details);
          }

          const row = mk('div', 'row');
          row.style.marginTop = '6px';
          // Quick actions only approve once or reject; "Always allow" stays out of the mobile UI.
          [['Approve', 'once', 'background:#2ea043'], ['Reject', 'reject', 'background:#d64545']].forEach(([label, decision, bg]) => {
            const b = mk('button', null, label);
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

    // --- Forms / questions ---
    function fieldOptions(field) {
      return Array.isArray(field.options) ? field.options : [];
    }
    function buildField(field, fieldIndex) {
      if (!field || field.hidden) return null;
      const type = field.type || 'string';
      const title = field.title || field.key || 'Field ' + (fieldIndex + 1);
      const wrap = mk('div', 'field');

      if (type === 'external') {
        wrap.appendChild(mk('label', null, title));
        if (field.description) wrap.appendChild(mk('div', 'field-desc', String(field.description)));
        const url = String(field.url || '');
        const link = mk('a', null, url);
        if (/^https?:\/\//i.test(url)) { link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; }
        wrap.appendChild(link);
        return { el: wrap, key: field.key, required: false, getValue: () => undefined };
      }

      if (type === 'boolean') {
        const line = mk('label', 'checkline');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !!field.default;
        line.append(cb, mk('span', null, title + (field.required ? ' *' : '')));
        wrap.appendChild(line);
        if (field.description) wrap.appendChild(mk('div', 'field-desc', String(field.description)));
        return { el: wrap, key: field.key, required: !!field.required, getValue: () => cb.checked };
      }

      wrap.appendChild(mk('label', null, title + (field.required ? ' *' : '')));
      if (field.description) wrap.appendChild(mk('div', 'field-desc', String(field.description)));

      if (type === 'multiselect') {
        const boxes = [];
        fieldOptions(field).forEach(opt => {
          const line = mk('label', 'checkline');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.value = String(opt.value);
          cb.checked = Array.isArray(field.default) && field.default.includes(opt.value);
          line.append(cb, mk('span', null, String(opt.label ?? opt.value)));
          wrap.appendChild(line);
          boxes.push(cb);
        });
        return {
          el: wrap, key: field.key, required: !!field.required,
          getValue: () => {
            const vals = boxes.filter(b => b.checked).map(b => b.value);
            return vals.length > 0 ? vals : undefined;
          },
        };
      }

      const options = fieldOptions(field);
      if (type === 'string' && options.length > 0) {
        const sel = document.createElement('select');
        if (!field.required) {
          const empty = mk('option', null, '—');
          empty.value = '';
          sel.appendChild(empty);
        }
        options.forEach(opt => {
          const o = mk('option', null, String(opt.label ?? opt.value));
          o.value = String(opt.value);
          sel.appendChild(o);
        });
        if (field.default !== undefined && field.default !== null) sel.value = String(field.default);
        wrap.appendChild(sel);
        return { el: wrap, key: field.key, required: !!field.required, getValue: () => (sel.value === '' ? undefined : sel.value) };
      }

      if (type === 'number' || type === 'integer') {
        const input = document.createElement('input');
        input.type = 'number';
        input.step = type === 'integer' ? '1' : 'any';
        if (field.default !== undefined && field.default !== null) input.value = String(field.default);
        wrap.appendChild(input);
        return {
          el: wrap, key: field.key, required: !!field.required,
          getValue: () => {
            if (input.value === '') return undefined;
            const n = Number(input.value);
            return Number.isFinite(n) ? n : undefined;
          },
        };
      }

      const input = document.createElement('input');
      input.type = 'text';
      if (field.placeholder) input.placeholder = String(field.placeholder);
      if (field.default !== undefined && field.default !== null) input.value = String(field.default);
      wrap.appendChild(input);
      return {
        el: wrap, key: field.key, required: !!field.required,
        getValue: () => (input.value === '' ? undefined : input.value),
      };
    }

    function buildForm(form) {
      const card = mk('div', 'form');
      card.appendChild(mk('div', 'form-title', String(form.title || 'Question')));
      const fields = Array.isArray(form.fields) ? form.fields : [];
      const built = [];
      fields.forEach((field, i) => {
        const item = buildField(field, i);
        if (!item) return;
        card.appendChild(item.el);
        built.push(item);
      });
      if (form.metadata && typeof form.metadata === 'object' && Object.keys(form.metadata).length > 0) {
        const details = mk('details');
        details.appendChild(mk('summary', null, 'Details'));
        details.appendChild(mk('pre', 'meta', JSON.stringify(form.metadata, null, 2)));
        card.appendChild(details);
      }
      const submit = mk('button', null, 'Submit answer');
      submit.addEventListener('click', async () => {
        const answer = {};
        for (const item of built) {
          if (!item.key) continue;
          const value = item.getValue();
          const missing = value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
          if (item.required && missing) {
            showToast('Missing required answer: ' + item.key, true);
            return;
          }
          if (!missing) answer[item.key] = value;
        }
        const sid = document.getElementById('mc-session').value;
        try {
          await api('/api/session/' + encodeURIComponent(sid) + '/form/' + encodeURIComponent(form.id) + '/reply', {
            method: 'POST', body: JSON.stringify({ answer })
          });
          showToast('Answer sent');
          loadForms();
        } catch (e) { showToast(e.message, true); }
      });
      card.appendChild(submit);
      return card;
    }

    async function loadForms() {
      const sid = document.getElementById('mc-session').value;
      if (!sid) return;
      try {
        const r = await api('/api/session/' + encodeURIComponent(sid) + '/form');
        const raw = r && r.data ? r.data : (r || []);
        const forms = Array.isArray(raw) ? raw : [];
        const c = document.getElementById('mc-forms');
        c.replaceChildren();
        if (!forms.length) { setSectionStatus('mc-forms', 'No pending questions.'); return; }
        forms.forEach(form => c.appendChild(buildForm(form)));
      } catch (e) {}
    }

    async function refreshPending() {
      await Promise.all([loadPerms(), loadForms(), loadStatus()]);
    }

    async function refreshAll() {
      try { await Promise.all([loadSessions(), loadAgents(), loadModels()]); await refreshPending(); showToast('Refreshed'); }
      catch (e) { showToast(e.message, true); }
    }

    fab.addEventListener('click', () => {
      panel.classList.toggle('show');
      if (panel.classList.contains('show')) refreshAll();
    });

    document.getElementById('mc-interrupt').addEventListener('click', async () => {
      const sid = document.getElementById('mc-session').value;
      if (!sid) return showToast('Select session', true);
      try { await api('/api/session/' + encodeURIComponent(sid) + '/interrupt?resume=false', { method: 'POST' }); showToast('Interrupted'); loadStatus(); }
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
    document.getElementById('mc-session').addEventListener('change', refreshPending);

    // --- Event stream with fallback polling ---
    const EVENT_TYPES = [
      'permission.asked', 'permission.replied', 'session.permissions',
      'form.created', 'form.replied', 'form.cancelled',
      'session.status', 'session.idle',
      'session.execution.started', 'session.execution.succeeded',
      'session.execution.failed', 'session.execution.interrupted',
    ];
    let eventAbort = null;
    let sseConnected = false;
    let reconnectTimer = null;

    function handleServerEvent(ev) {
      const type = ev && ev.type;
      if (!type) return;
      if (type === 'permission.asked' || type === 'permission.replied' || type === 'session.permissions') {
        loadPerms();
      } else if (type === 'form.created' || type === 'form.replied' || type === 'form.cancelled') {
        loadForms();
      } else if (type.indexOf('session.') === 0) {
        loadStatus();
        if (type !== 'session.status') { loadPerms(); loadForms(); }
      }
    }

    function scheduleReconnect() {
      sseConnected = false;
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(startEventStream, 3000);
    }

    async function startEventStream() {
      if (eventAbort) eventAbort.abort();
      const controller = new AbortController();
      eventAbort = controller;
      clearTimeout(reconnectTimer);
      const qs = EVENT_TYPES.map(t => 'types=' + encodeURIComponent(t)).join('&');
      try {
        const res = await fetch('/api/event?' + qs, {
          credentials: 'include',
          headers: { 'Accept': 'text/event-stream' },
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok || !res.body) throw new Error('Event stream ' + res.status);
        sseConnected = true;
        if (panel.classList.contains('show')) refreshPending();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, idx).replace(/\r$/, '');
            buffer = buffer.slice(idx + 1);
            if (!line.startsWith('data:')) continue;
            const raw = line.slice(5).trim();
            if (!raw) continue;
            try { handleServerEvent(JSON.parse(raw)); } catch (e) { /* ignore malformed event */ }
          }
        }
        scheduleReconnect();
      } catch (e) {
        if (controller.signal.aborted) return;
        scheduleReconnect();
      }
    }

    let pollTick = 0;
    setInterval(() => {
      if (!panel.classList.contains('show') || document.visibilityState !== 'visible') return;
      if (!document.getElementById('mc-session').value) return;
      pollTick += 1;
      if (!sseConnected || pollTick % 3 === 0) refreshPending();
    }, 10000);

    startEventStream();
  }
})();
