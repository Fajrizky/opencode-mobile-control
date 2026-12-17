/* OpenCode Mobile Control panel */
const $ = (id) => document.getElementById(id);

// URL is kept in localStorage; the password goes to sessionStorage unless the user opts in.
const LS_URL = 'mc_url';
const LS_REMEMBER = 'mc_remember';
const LS_PW = 'mc_pw_remember';
const SS_PW = 'mc_pw';

// Migrate the legacy single-object config (mc_cfg) from earlier versions.
try {
  const legacy = JSON.parse(localStorage.getItem('mc_cfg') || 'null');
  if (legacy) {
    if (legacy.url && !localStorage.getItem(LS_URL)) localStorage.setItem(LS_URL, legacy.url);
    if (legacy.pw) sessionStorage.setItem(SS_PW, legacy.pw);
    localStorage.removeItem('mc_cfg');
  }
} catch (e) { /* ignore corrupt legacy config */ }

const remembered = localStorage.getItem(LS_REMEMBER) === '1';
$('remember').checked = remembered;
$('url').value = localStorage.getItem(LS_URL) || '';
$('pw').value = remembered
  ? (localStorage.getItem(LS_PW) || '')
  : (sessionStorage.getItem(SS_PW) || '');

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function toast(msg, err = false) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.className = 'toast', 2500);
}

function authHeader() {
  // UTF-8 safe (btoa alone throws on characters outside Latin-1).
  const bytes = new TextEncoder().encode('opencode:' + ($('pw').value || ''));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return 'Basic ' + btoa(binary);
}
function base() { return ($('url').value || '').replace(/\/$/, ''); }

async function api(path, opts = {}) {
  const url = base() + path;
  let res;
  try {
    res = await fetch(url, {
      ...opts,
      headers: { 'Authorization': authHeader(), 'Content-Type': 'application/json', ...(opts.headers || {}) },
    });
  } catch (e) {
    throw new Error('Network or CORS error. Start OpenCode with --cors <this page origin> or serve this page from an allowed origin.');
  }
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(res.status + ' ' + txt.slice(0, 200));
  }
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// ---------- Notifications (local; no cloud relay) ----------

function notificationsSupported() {
  return 'Notification' in window;
}
function updateNotifyButton() {
  const btn = $('notifyBtn');
  if (!notificationsSupported()) {
    btn.textContent = 'Notifications unsupported';
    btn.disabled = true;
    return;
  }
  btn.disabled = false;
  btn.textContent =
    Notification.permission === 'granted' ? 'Notifications enabled' :
    Notification.permission === 'denied' ? 'Notifications blocked' :
    'Enable notifications';
}
async function showNotification(title, body, tag) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  const options = { body, icon: 'icon-192.png', tag, renotify: false };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, options);
        return;
      }
    }
    if (document.visibilityState === 'visible') return;
    const n = new Notification(title, options);
    n.onclick = () => { window.focus(); n.close(); };
  } catch (e) { /* notifications are best-effort */ }
}
$('notifyBtn').addEventListener('click', async () => {
  if (!notificationsSupported()) return toast('Notifications are not supported here', true);
  if (Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch (e) { /* ignore */ }
  }
  if (Notification.permission === 'denied') toast('Notifications are blocked in browser settings', true);
  else if (Notification.permission === 'granted') toast('Notifications enabled');
  updateNotifyButton();
});
updateNotifyButton();

// ---------- Connection ----------

async function testConn() {
  try {
    await api('/api/info');
    $('connStatus').textContent = 'Connected';
    toast('Connected');
    return true;
  } catch (e) {
    $('connStatus').textContent = 'Failed: ' + e.message;
    toast('Connection failed', true);
    return false;
  }
}

// ---------- Sessions, agents, models ----------

let activeSessions = new Set();
let prevRunning = false;

function updateSessionStatus() {
  const sid = $('session').value;
  const running = !!sid && activeSessions.has(sid);
  const wrap = $('sessionStatus');
  wrap.className = 'statusline' + (running ? ' running' : '');
  $('sessionStatusText').textContent = !sid ? 'No session selected' : running ? 'Running' : 'Idle';
  if (prevRunning && !running && document.visibilityState === 'hidden') {
    showNotification('OpenCode session idle', 'The running session has finished.', 'mc-idle');
  }
  prevRunning = running;
}

async function loadStatus() {
  try {
    const r = await api('/api/session/active');
    const data = r && r.data ? r.data : (r || {});
    activeSessions = new Set(Object.keys(data));
  } catch (e) { /* keep last known */ }
  updateSessionStatus();
}

async function loadSessions() {
  const r = await api('/api/session?limit=50');
  const data = r.data || r;
  const sel = $('session');
  const prev = sel.value;
  sel.innerHTML = '';
  (Array.isArray(data) ? data : []).forEach(s => {
    const o = el('option');
    o.value = s.id;
    o.textContent = (s.title || s.id).slice(0, 40);
    sel.appendChild(o);
  });
  if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
  updateSessionStatus();
}

async function loadAgents() {
  const r = await api('/api/agent');
  const data = r.data || r;
  const sel = $('agent');
  sel.innerHTML = '';
  // Keep every primary/all agent (including custom and hidden ones); drop only subagents.
  (Array.isArray(data) ? data : []).filter(a => a && a.mode !== 'subagent').forEach(a => {
    const o = el('option');
    o.value = a.id;
    o.textContent = a.name || a.id;
    sel.appendChild(o);
  });
}

let allModels = [];
function renderModels() {
  const sel = $('model');
  sel.innerHTML = '';
  const q = ($('modelFilter').value || '').trim().toLowerCase();
  allModels
    .filter(m => {
      if (!q) return true;
      const label = ((m.name || m.id || m.modelID) + ' ' + m.providerID).toLowerCase();
      return label.includes(q);
    })
    .forEach(m => {
      const o = el('option');
      o.value = JSON.stringify({ providerID: m.providerID, id: m.id || m.modelID });
      const status = m.status && m.status !== 'active' ? ' [' + m.status + ']' : '';
      o.textContent = (m.name || m.id || m.modelID) + ' (' + m.providerID + ')' + status;
      sel.appendChild(o);
    });
}

async function loadModels() {
  const r = await api('/api/model');
  const data = r.data || r;
  const seen = new Map();
  // Keep all models the server returns, regardless of status (enabled, beta, etc.).
  (Array.isArray(data) ? data : []).forEach(m => {
    const id = m.id || m.modelID;
    const key = m.providerID + '/' + id;
    if (!seen.has(key)) seen.set(key, m);
  });
  allModels = [...seen.values()]
    .sort((a, b) => String((a.name || a.id || a.modelID) + a.providerID).localeCompare(String((b.name || b.id || b.modelID) + b.providerID)));
  renderModels();
}

// ---------- Permissions ----------

let seenPerms = null;

function setStatus(container, text) {
  container.replaceChildren();
  container.appendChild(el('div', 'status', text));
}

function notifyNewPermissions(data) {
  const ids = data.map(p => p && p.id).filter(Boolean);
  if (seenPerms === null) { seenPerms = new Set(ids); return; }
  const fresh = data.filter(p => p && p.id && !seenPerms.has(p.id));
  ids.forEach(id => seenPerms.add(id));
  if (fresh.length === 0) return;
  const first = fresh[0];
  const resources = Array.isArray(first.resources) ? first.resources.join(', ') : '';
  showNotification(
    'OpenCode permission needed',
    `${first.action || 'permission'}${resources ? ': ' + resources : ''}` + (fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''),
    'mc-perm-' + first.id
  );
}

async function loadPerms() {
  const sid = $('session').value;
  if (!sid) return;
  try {
    const r = await api('/api/session/' + encodeURIComponent(sid) + '/permission');
    const data = r.data || r || [];
    const list = Array.isArray(data) ? data : [];
    notifyNewPermissions(list);
    const container = $('perms');
    container.replaceChildren();
    if (list.length === 0) {
      setStatus(container, 'No pending permissions.');
      return;
    }
    list.forEach(p => {
      const div = el('div', 'perm');
      const action = el('div', 'action', String(p.action ?? ''));
      div.appendChild(action);

      if (p.message) div.appendChild(el('div', 'msg', String(p.message)));

      const resources = Array.isArray(p.resources) ? p.resources : [];
      if (resources.length > 0) div.appendChild(el('div', 'res', resources.join('\n')));

      if (p.metadata && typeof p.metadata === 'object' && Object.keys(p.metadata).length > 0) {
        const details = el('details');
        details.appendChild(el('summary', null, 'Details'));
        details.appendChild(el('pre', 'meta', JSON.stringify(p.metadata, null, 2)));
        div.appendChild(details);
      }

      const row = el('div', 'row');
      // Quick actions only approve once or reject; "Always allow" stays out of the mobile UI.
      [['Approve', 'once', 'success'], ['Reject', 'reject', 'danger']].forEach(([label, act, cls]) => {
        const b = el('button', cls, label);
        b.addEventListener('click', async () => {
          try {
            await api('/api/session/' + encodeURIComponent(sid) + '/permission/' + encodeURIComponent(p.id) + '/reply', {
              method: 'POST', body: JSON.stringify({ decision: act })
            });
            toast('Permission ' + act);
            loadPerms();
          } catch (e) { toast(e.message, true); }
        });
        row.appendChild(b);
      });

      div.appendChild(row);
      container.appendChild(div);
    });
  } catch (e) {
    setStatus($('perms'), 'Failed to load permissions: ' + e.message);
  }
}

// ---------- Forms / questions ----------

let seenForms = null;

function notifyNewForms(forms) {
  const ids = forms.map(f => f && f.id).filter(Boolean);
  if (seenForms === null) { seenForms = new Set(ids); return; }
  const fresh = forms.filter(f => f && f.id && !seenForms.has(f.id));
  ids.forEach(id => seenForms.add(id));
  if (fresh.length === 0) return;
  const first = fresh[0];
  showNotification(
    'OpenCode question',
    (first.title || 'A question is waiting') + (fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''),
    'mc-form-' + first.id
  );
}

function fieldOptions(field) {
  return Array.isArray(field.options) ? field.options : [];
}

function buildFormField(field, fieldIndex) {
  if (!field || field.hidden) return null;
  const type = field.type || 'string';
  const title = field.title || field.key || 'Field ' + (fieldIndex + 1);
  const wrap = el('div', 'field');
  const inputId = 'f_' + fieldIndex + '_' + Math.random().toString(36).slice(2, 8);

  if (type === 'external') {
    wrap.appendChild(el('label', null, title));
    if (field.description) wrap.appendChild(el('div', 'field-desc', String(field.description)));
    const url = String(field.url || '');
    const link = el('a', null, url);
    if (/^https?:\/\//i.test(url)) {
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    wrap.appendChild(link);
    return { el: wrap, key: field.key, required: false, getValue: () => undefined };
  }

  if (type === 'boolean') {
    const line = el('label', 'checkline');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = inputId;
    cb.checked = !!field.default;
    line.append(cb, el('span', null, title + (field.required ? ' *' : '')));
    wrap.appendChild(line);
    if (field.description) wrap.appendChild(el('div', 'field-desc', String(field.description)));
    return { el: wrap, key: field.key, required: !!field.required, getValue: () => cb.checked };
  }

  const label = el('label', null, title + (field.required ? ' *' : ''));
  label.htmlFor = inputId;
  wrap.appendChild(label);
  if (field.description) wrap.appendChild(el('div', 'field-desc', String(field.description)));

  if (type === 'multiselect') {
    const boxes = [];
    fieldOptions(field).forEach(opt => {
      const line = el('label', 'checkline');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = String(opt.value);
      cb.checked = Array.isArray(field.default) && field.default.includes(opt.value);
      if (opt.description) cb.title = String(opt.description);
      line.append(cb, el('span', null, String(opt.label ?? opt.value)));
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
    sel.id = inputId;
    // Keep an empty option only when the field is optional so the user can leave the answer out.
    if (!field.required) {
      const empty = el('option', null, '—');
      empty.value = '';
      sel.appendChild(empty);
    }
    options.forEach(opt => {
      const o = el('option', null, String(opt.label ?? opt.value));
      o.value = String(opt.value);
      sel.appendChild(o);
    });
    if (field.default !== undefined && field.default !== null) sel.value = String(field.default);
    wrap.appendChild(sel);
    return {
      el: wrap, key: field.key, required: !!field.required,
      getValue: () => (sel.value === '' ? undefined : sel.value),
    };
  }

  if (type === 'number' || type === 'integer') {
    const input = document.createElement('input');
    input.type = 'number';
    input.id = inputId;
    input.step = type === 'integer' ? '1' : 'any';
    if (typeof field.minimum === 'number') input.min = String(field.minimum);
    if (typeof field.maximum === 'number') input.max = String(field.maximum);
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

  // string (default) and any unknown type fall back to a text input.
  let input;
  if (field.format === 'text' || field.multiline) {
    input = document.createElement('textarea');
  } else {
    input = document.createElement('input');
    input.type = 'text';
  }
  input.id = inputId;
  if (field.placeholder) input.placeholder = String(field.placeholder);
  if (field.default !== undefined && field.default !== null) input.value = String(field.default);
  wrap.appendChild(input);
  return {
    el: wrap, key: field.key, required: !!field.required,
    getValue: () => {
      const v = input.value;
      return v === '' ? undefined : v;
    },
  };
}

function buildForm(form) {
  const card = el('div', 'form');
  card.appendChild(el('div', 'form-title', String(form.title || 'Question')));
  const fields = Array.isArray(form.fields) ? form.fields : [];
  const built = [];
  fields.forEach((field, i) => {
    const item = buildFormField(field, i);
    if (!item) return;
    card.appendChild(item.el);
    built.push(item);
  });
  if (form.metadata && typeof form.metadata === 'object' && Object.keys(form.metadata).length > 0) {
    const details = el('details');
    details.appendChild(el('summary', null, 'Details'));
    details.appendChild(el('pre', 'meta', JSON.stringify(form.metadata, null, 2)));
    card.appendChild(details);
  }

  const submit = el('button', null, 'Submit answer');
  submit.addEventListener('click', async () => {
    const answer = {};
    for (const item of built) {
      if (!item.key) continue;
      const value = item.getValue();
      const missing = value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
      if (item.required && missing) {
        toast('Missing required answer: ' + item.key, true);
        return;
      }
      if (!missing) answer[item.key] = value;
    }
    const sid = $('session').value;
    try {
      await api('/api/session/' + encodeURIComponent(sid) + '/form/' + encodeURIComponent(form.id) + '/reply', {
        method: 'POST', body: JSON.stringify({ answer })
      });
      toast('Answer sent');
      loadForms();
    } catch (e) { toast(e.message, true); }
  });
  card.appendChild(submit);
  return card;
}

async function loadForms() {
  const sid = $('session').value;
  if (!sid) return;
  try {
    const r = await api('/api/session/' + encodeURIComponent(sid) + '/form');
    const raw = r && r.data ? r.data : (r || []);
    const forms = Array.isArray(raw) ? raw : [];
    notifyNewForms(forms);
    const container = $('forms');
    container.replaceChildren();
    if (forms.length === 0) {
      setStatus(container, 'No pending questions.');
      return;
    }
    forms.forEach(form => container.appendChild(buildForm(form)));
  } catch (e) {
    setStatus($('forms'), 'Failed to load questions: ' + e.message);
  }
}

// ---------- Refresh, quick actions, event stream ----------

async function refreshPending() {
  await Promise.all([loadPerms(), loadForms(), loadStatus()]);
}

async function refreshAll() {
  try {
    await Promise.all([loadSessions(), loadAgents(), loadModels()]);
    await refreshPending();
    updateNotifyButton();
    toast('Refreshed');
  } catch (e) { toast(e.message, true); }
}

function resetSessionTracking() {
  seenPerms = null;
  seenForms = null;
  prevRunning = false;
}

$('saveConn').addEventListener('click', async () => {
  const url = $('url').value;
  const pw = $('pw').value;
  localStorage.setItem(LS_URL, url);
  if ($('remember').checked) {
    localStorage.setItem(LS_REMEMBER, '1');
    localStorage.setItem(LS_PW, pw);
    sessionStorage.removeItem(SS_PW);
  } else {
    localStorage.setItem(LS_REMEMBER, '0');
    localStorage.removeItem(LS_PW);
    sessionStorage.setItem(SS_PW, pw);
  }
  resetSessionTracking();
  const ok = await testConn();
  if (ok) {
    await refreshAll();
    startEventStream();
  }
});
$('testConn').addEventListener('click', testConn);
$('refreshAll').addEventListener('click', refreshAll);
$('session').addEventListener('change', () => {
  resetSessionTracking();
  refreshPending();
});
$('modelFilter').addEventListener('input', renderModels);

$('newSession').addEventListener('click', async () => {
  try {
    const r = await api('/api/session', { method: 'POST', body: JSON.stringify({ title: 'Mobile session' }) });
    const s = r.data || r;
    toast('Session created');
    await loadSessions();
    const sel = $('session');
    if (s && s.id) {
      if (![...sel.options].some(o => o.value === s.id)) {
        const o = el('option');
        o.value = s.id;
        o.textContent = (s.title || s.id).slice(0, 40);
        sel.appendChild(o);
      }
      sel.value = s.id;
      resetSessionTracking();
      await refreshPending();
    }
  } catch (e) { toast(e.message, true); }
});

$('interrupt').addEventListener('click', async () => {
  const sid = $('session').value;
  if (!sid) return toast('Select a session', true);
  try {
    await api('/api/session/' + encodeURIComponent(sid) + '/interrupt?resume=false', { method: 'POST' });
    toast('Interrupted');
    loadStatus();
  } catch (e) { toast(e.message, true); }
});

$('compact').addEventListener('click', async () => {
  const sid = $('session').value;
  if (!sid) return toast('Select a session', true);
  try {
    await api('/api/session/' + encodeURIComponent(sid) + '/compact', { method: 'POST' });
    toast('Compacted');
  } catch (e) { toast(e.message, true); }
});

$('switchAgent').addEventListener('click', async () => {
  const sid = $('session').value;
  const agent = $('agent').value;
  if (!sid || !agent) return toast('Select a session and agent', true);
  try {
    await api('/api/session/' + encodeURIComponent(sid) + '/agent', { method: 'POST', body: JSON.stringify({ agent }) });
    toast('Agent -> ' + agent);
  } catch (e) { toast(e.message, true); }
});

$('switchModel').addEventListener('click', async () => {
  const sid = $('session').value;
  if (!sid) return toast('Select a session', true);
  try {
    const m = JSON.parse($('model').value);
    await api('/api/session/' + encodeURIComponent(sid) + '/model', { method: 'POST', body: JSON.stringify({ model: m }) });
    toast('Model switched');
  } catch (e) { toast(e.message, true); }
});

// Server-sent events keep the pending lists and running status fresh; polling is only a fallback.
const EVENT_TYPES = [
  'permission.asked', 'permission.replied', 'session.permissions',
  'form.created', 'form.replied', 'form.cancelled',
  'session.status', 'session.idle',
  'session.execution.started', 'session.execution.succeeded',
  'session.execution.failed', 'session.execution.interrupted',
];

let eventAbort = null;
let sseConnected = false;
let eventReconnectTimer = null;

function handleServerEvent(ev) {
  const type = ev && ev.type;
  if (!type) return;
  if (type === 'permission.asked' || type === 'permission.replied' || type === 'session.permissions') {
    loadPerms();
  } else if (type === 'form.created' || type === 'form.replied' || type === 'form.cancelled') {
    loadForms();
  } else if (type === 'session.status' || type === 'session.idle' ||
    type === 'session.execution.started' || type === 'session.execution.succeeded' ||
    type === 'session.execution.failed' || type === 'session.execution.interrupted') {
    loadStatus();
    if (type !== 'session.status') { loadPerms(); loadForms(); }
  }
}

function scheduleEventReconnect() {
  sseConnected = false;
  clearTimeout(eventReconnectTimer);
  eventReconnectTimer = setTimeout(startEventStream, 3000);
}

async function startEventStream() {
  if (eventAbort) eventAbort.abort();
  const controller = new AbortController();
  eventAbort = controller;
  clearTimeout(eventReconnectTimer);
  const qs = EVENT_TYPES.map(t => 'types=' + encodeURIComponent(t)).join('&');
  try {
    const res = await fetch(base() + '/api/event?' + qs, {
      headers: { 'Authorization': authHeader(), 'Accept': 'text/event-stream' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok || !res.body) throw new Error('Event stream ' + res.status);
    sseConnected = true;
    refreshPending();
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
    scheduleEventReconnect();
  } catch (e) {
    if (controller.signal.aborted) return;
    scheduleEventReconnect();
  }
}

// Fallback poll: every 10s when the stream is down, plus a periodic resync (events are volatile).
let pollTick = 0;
setInterval(() => {
  if (document.visibilityState !== 'visible' || !$('session').value) return;
  pollTick += 1;
  if (!sseConnected || pollTick % 3 === 0) refreshPending();
}, 10000);

// Service worker for installable PWA + notification display on mobile Chrome.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Auto connect on load.
if ($('url').value) {
  testConn().then(ok => { if (ok) { refreshAll(); startEventStream(); } });
}
