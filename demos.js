/* =========================================================
   Interactive demos for BW-03
   ========================================================= */
window.Demos = { gen: 0, init() {
  'use strict';
  // Every call to init() starts a new generation. Timers and animation loops from an
  // older generation stop silently, so pressing R (reset) never leaves stale loops running.
  const myGen = ++window.Demos.gen;
  const live = () => myGen === window.Demos.gen;
  // P pauses every demo on every slide. All timers, animation frames and the demo clock below go
  // through one pause switch, and Web Animations / CSS animations are frozen while it is on.
  let paused = false, pausedAt = 0, pausedTotal = 0;
  const clock = () => (paused ? pausedAt : performance.now()) - pausedTotal;
  const timers = new Map(), frames = new Map();
  let nextId = 0, frozen = [];
  function arm(t) { t.at = performance.now(); t.h = window.setTimeout(t.run, t.left); }
  const setTimeout = (cb, ms = 0, ...a) => {
    const id = ++nextId;
    const t = { left: ms, run: () => { timers.delete(id); if (live()) cb(...a); } };
    timers.set(id, t); if (!paused) arm(t); return id;
  };
  const setInterval = (cb, ms, ...a) => {
    const id = ++nextId;
    const t = { left: ms, run: () => { if (!live()) return timers.delete(id); t.left = ms; arm(t); cb(...a); } };
    timers.set(id, t); if (!paused) arm(t); return id;
  };
  const clearTimeout = id => { const t = timers.get(id); if (t) { window.clearTimeout(t.h); timers.delete(id); } };
  const clearInterval = clearTimeout;
  function armFrame(id) { window.requestAnimationFrame(() => { const cb = frames.get(id); if (paused || !cb) return; frames.delete(id); if (live()) cb(clock()); }); }
  const requestAnimationFrame = cb => { const id = ++nextId; frames.set(id, cb); if (!paused) armFrame(id); return id; };
  const cancelAnimationFrame = id => { frames.delete(id); };
  function setPaused(v) {
    if (v === paused || !live()) return;
    paused = v;
    const now = performance.now();
    if (v) {
      pausedAt = now;
      timers.forEach(t => { window.clearTimeout(t.h); t.left = Math.max(0, t.left - (now - t.at)); });
      // CSS animations are held by the body.paused rule; Web Animations are paused here.
      frozen = document.getAnimations().filter(a => !(a instanceof CSSAnimation) && a.playState === 'running');
      frozen.forEach(a => a.pause());
    } else {
      pausedTotal += now - pausedAt;
      timers.forEach(arm);
      frames.forEach((_, id) => armFrame(id));
      frozen.forEach(a => { if (a.playState === 'paused') a.play(); });
      frozen = [];
    }
    document.body.classList.toggle('paused', v);
  }
  document.body.classList.remove('paused');
  document.querySelectorAll('.slide').forEach(s => {
    s.addEventListener('togglepause', () => setPaused(!paused));
    s.addEventListener('leave', () => setPaused(false));
  });
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const { esc } = Deck;
  const hlJSON = o => Deck.linesHtml(Deck.highlight(typeof o === 'string' ? o : JSON.stringify(o, null, 2), 'json'));
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  const onSlide = (id, enter, leave) => { const s = document.getElementById(id); if (!s) return; if (enter) s.addEventListener('enter', enter); if (leave) s.addEventListener('leave', leave); };
  const tabs = (id, attr, fn) => {
    const t = document.getElementById(id); if (!t) return;
    t.addEventListener('click', e => { const b = e.target.closest('.tab'); if (!b) return; $$('.tab', t).forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset[attr]); });
  };
  const hex = n => Array.from({ length: n }, () => '0123456789abcdef'[Math.random() * 16 | 0]).join('');
  const flash = el => { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };

  /* packet flyer: animates labelled dots across an arena */
  function makeFlyer(arena) {
    let gen = 0;
    const anims = new Set();
    // A packet launched while the deck is paused starts frozen and moves on resume.
    const track = a => { anims.add(a); if (paused) { a.pause(); frozen.push(a); } a.finished.then(() => anims.delete(a), () => anims.delete(a)); return a; };
    return {
      get gen() { return gen; },
      reset() { gen++; anims.forEach(a => a.cancel()); anims.clear(); $$('.pkt', arena).forEach(p => p.remove()); },
      fly(x1, x2, y, label, cls = '', dur = 1000) {
        const g = gen;
        const el = document.createElement('div');
        el.className = 'pkt ' + cls;
        el.style.top = y + 'px';
        el.innerHTML = `<span>${esc(label)}</span><i></i>`;
        arena.appendChild(el);
        track(el.animate([{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .88 }, { opacity: 0 }], { duration: dur }));
        const a = track(el.animate([{ transform: `translateX(${x1}px)` }, { transform: `translateX(${x2}px)` }], { duration: dur, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' }));
        return a.finished.then(() => { el.remove(); return g === gen; }, () => { el.remove(); return false; });
      },
    };
  }

  /* ================= HERO CANVAS ================= */
  (() => {
    const cv = $('#hero-canvas'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = 1600, H = 900;
    const N = Array.from({ length: 34 }, () => ({ x: 700 + Math.random() * 880, y: 40 + Math.random() * 820, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25 }));
    const P = [];
    let raf = 0;
    const cols = ['#22d3ee', '#a78bfa', '#fb7185', '#34d399', '#fbbf24'];
    function frame() {
      ctx.clearRect(0, 0, W, H);
      N.forEach(n => { n.x += n.vx; n.y += n.vy; if (n.x < 640 || n.x > 1590) n.vx *= -1; if (n.y < 20 || n.y > 880) n.vy *= -1; });
      const edges = [];
      for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
        const d = Math.hypot(N[i].x - N[j].x, N[i].y - N[j].y);
        if (d < 210) { edges.push([i, j]); ctx.strokeStyle = `rgba(148,163,184,${(1 - d / 210) * .22})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(N[i].x, N[i].y); ctx.lineTo(N[j].x, N[j].y); ctx.stroke(); }
      }
      if (P.length < 14 && edges.length && Math.random() < .08) { const [a, b] = edges[Math.random() * edges.length | 0]; P.push({ a, b, t: 0, c: cols[Math.random() * cols.length | 0] }); }
      for (let k = P.length - 1; k >= 0; k--) {
        const p = P[k]; p.t += .012; if (p.t >= 1) { P.splice(k, 1); continue; }
        const x = N[p.a].x + (N[p.b].x - N[p.a].x) * p.t, y = N[p.a].y + (N[p.b].y - N[p.a].y) * p.t;
        ctx.fillStyle = p.c; ctx.shadowColor = p.c; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      }
      N.forEach(n => { ctx.fillStyle = 'rgba(203,213,225,.55)'; ctx.beginPath(); ctx.arc(n.x, n.y, 2.4, 0, 7); ctx.fill(); });
      raf = requestAnimationFrame(frame);
    }
    onSlide('s-title', () => { cancelAnimationFrame(raf); frame(); }, () => cancelAnimationFrame(raf));
  })();

  /* ================= 01 · COMM SIMULATOR ================= */
  (() => {
    const arena = $('#comm-arena'); if (!arena) return;
    const F = makeFlyer(arena);
    const L = 270, R = 1150, UP = 82, DOWN = 170;
    let mode = 'poll', simTimers = [], pending = [], held = false, holdId = 0, connected = false, st = { req: 0, empty: 0, lat: null };
    const DESC = {
      poll: '<b>Polling:</b> the client asks every few seconds, “anything new?”. Simple and works everywhere, but most answers are empty and updates arrive late.',
      long: '<b>Long polling:</b> the client asks and the server <b>holds the request open</b> until there is news or a timeout. Faster, but every update still costs a new request.',
      sse: '<b>Server-Sent Events:</b> one long-lived HTTP response that the server keeps writing events into. One-way (server → client), reconnects automatically, plain HTTP.',
      ws: '<b>WebSocket:</b> HTTP upgrades to a persistent <b>two-way</b> socket. Either side can send at any time. Try “Client sends”.',
      hook: '<b>Webhook:</b> server-to-server push. The provider calls <b>your</b> public endpoint when something happens. Verify the signature and handle duplicates, because providers retry.',
    };
    // Timers and the latency clock are pause-aware (see setPaused at the top), so P freezes the simulation.
    const now = clock;
    const later = (ms, fn) => { const g = F.gen; simTimers.push(setTimeout(() => { if (g === F.gen) fn(); }, ms)); };
    const clearTimers = () => { simTimers.forEach(clearTimeout); simTimers = []; };
    const toServer = (label, cls) => F.fly(L, R, UP, label, cls);
    const toClient = (label, cls) => F.fly(R, L, DOWN, label, cls + ' below');
    const q = $('#comm-queue');
    function upd() {
      $('#st-req').textContent = st.req;
      $('#st-empty').textContent = st.empty;
      $('#st-lat').textContent = st.lat == null ? '–' : (st.lat / 1000).toFixed(1) + ' s';
      q.textContent = pending.length ? `● ${pending.length} update${pending.length > 1 ? 's' : ''} waiting` : '';
      q.classList.toggle('on', pending.length > 0);
    }
    function deliver(ts) { if (!ts.length) return; st.lat = now() - ts[0]; flash($('.node.left', arena)); upd(); }
    const setWire = c => { $('#comm-wire').className = 'wire ' + (c || ''); };
    const hold = v => $('#comm-hold').classList.toggle('on', v);

    function poll() {
      st.req++; upd();
      toServer('GET /orders/42/status').then(ok => {
        if (!ok) return;
        if (pending.length) { const ts = pending.splice(0); upd(); toClient('200 · shipped! 📦', 'ok').then(ok => ok && deliver(ts)); }
        else { st.empty++; upd(); toClient('204 · nothing new', 'dim'); }
      });
      later(2600, poll);
    }
    function longReq() {
      st.req++; upd();
      toServer('GET /orders/42/wait').then(ok => {
        if (!ok) return;
        held = true; hold(true);
        if (pending.length) return respondLong();
        const id = ++holdId;
        later(7000, () => {
          if (!held || holdId !== id) return;
          held = false; hold(false); st.empty++; upd();
          toClient('204 · timeout, ask again', 'dim').then(ok => ok && longReq());
        });
      });
    }
    function respondLong() {
      held = false; hold(false); holdId++;
      const ts = pending.splice(0); upd();
      toClient('200 · shipped! 📦', 'ok').then(ok => { if (ok) { deliver(ts); longReq(); } });
    }
    function flush() {
      if (!pending.length) return;
      const ts = pending.splice(0); upd();
      toClient(mode === 'ws' ? 'frame ← {"status":"shipped"}' : 'data: {"status":"shipped"}', 'ok').then(ok => ok && deliver(ts));
    }
    const START = {
      poll,
      long: longReq,
      sse() {
        st.req++; upd();
        toServer('GET /events · Accept: text/event-stream').then(ok => ok && toClient('200 · stream stays open', 'dim').then(ok => { if (ok) { connected = true; setWire('on left'); flush(); } }));
      },
      ws() {
        st.req++; upd();
        toServer('GET /ws · Upgrade: websocket').then(ok => ok && toClient('101 Switching Protocols', 'dim').then(ok => { if (ok) { connected = true; setWire('on both'); $('#comm-client').style.display = ''; flush(); } }));
      },
      hook() {},
    };
    function event() {
      pending.push(now()); upd();
      if (mode === 'long' && held) respondLong();
      else if ((mode === 'sse' || mode === 'ws') && connected) flush();
      else if (mode === 'hook') {
        const ts = pending.splice(0); st.req++; upd();
        toClient('POST /webhooks/payments · payment.succeeded', 'ok').then(ok => { if (ok) { deliver(ts); toServer('200 OK', 'dim'); } });
      }
    }
    function setMode(m) {
      mode = m;
      setPaused(false);
      F.reset(); clearTimers();
      pending = []; held = false; connected = false; st = { req: 0, empty: 0, lat: null };
      setWire(''); hold(false);
      const hook = m === 'hook';
      $('#comm-lname').textContent = hook ? 'Your API' : 'Browser';
      $('#comm-lsub').textContent = hook ? 'POST /webhooks/payments' : 'client';
      $('#comm-rname').textContent = hook ? 'Stripe' : 'API server';
      $('#comm-rsub').textContent = hook ? 'payment provider' : 'ASP.NET Core';
      $('#comm-event').textContent = hook ? '⚡ Customer pays' : '⚡ Order ships (server event)';
      $('#comm-client').style.display = 'none';
      $('#comm-desc').innerHTML = DESC[m];
      upd();
      START[m]();
    }
    tabs('comm-tabs', 'm', setMode);
    on('comm-event', 'click', event);
    on('comm-client', 'click', () => { if (connected) toServer('frame → {"type":"typing"}', 'warn'); });
    onSlide('s-commsim', () => setMode(mode), () => { F.reset(); clearTimers(); });
  })();

  /* ================= 01 · QUIZ ================= */
  (() => {
    if (!$('#fit-quiz')) return;
    const QS = [
      { q: 'A dashboard shows a <b>live stock ticker</b>. The browser only listens.', a: 'sse', why: 'One-way, server → browser, over plain HTTP: <b>SSE</b>. (A WebSocket would work too, but you don\'t need the client → server half.)' },
      { q: '<b>Stripe</b> needs to tell your backend that a payment succeeded.', a: 'hook', why: 'Server to server, triggered by the provider: <b>webhook</b>. Verify the signature!' },
      { q: 'A <b>multiplayer whiteboard</b> where everyone draws at the same time.', a: 'ws', why: 'Constant traffic in both directions with low latency: <b>WebSocket</b> (SignalR in .NET).' },
      { q: 'Check whether a <b>nightly report export</b> has finished. It takes about 10 minutes.', a: 'poll', why: 'Rare, non-urgent, one-off: <b>polling</b> every 10–30 s is perfectly fine. Don\'t over-engineer it.' },
      { q: 'Show an <b>AI chatbot answer</b> appearing token by token.', a: 'sse', why: 'This is exactly what OpenAI-style APIs use: <b>SSE</b> streaming over one HTTP response.' },
      { q: '<b>GitHub</b> should start your CI pipeline when someone pushes.', a: 'hook', why: 'GitHub calls your CI\'s URL on push: a <b>webhook</b>.' },
      { q: 'A <b>support chat</b> with “agent is typing…” indicators.', a: 'ws', why: 'Both sides send small messages all the time: <b>WebSocket</b>.' },
    ];
    let i = 0, score = 0, answered = false, tried = 0;
    function show() {
      answered = false;
      $('#fit-q').innerHTML = QS[i].q;
      $('#fit-why').innerHTML = '';
      $$('#fit-opts [data-a]').forEach(b => b.classList.remove('right', 'wrong'));
      $('#fit-score').textContent = `${i + 1} / ${QS.length}` + (tried ? ` · score ${score}/${tried}` : '');
    }
    $('#fit-opts').addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b || answered) return;
      answered = true; tried++;
      const ok = b.dataset.a === QS[i].a; if (ok) score++;
      b.classList.add(ok ? 'right' : 'wrong');
      if (!ok) $(`#fit-opts [data-a="${QS[i].a}"]`).classList.add('right');
      $('#fit-why').innerHTML = (ok ? '✅ ' : '❌ ') + QS[i].why;
      $('#fit-score').textContent = `${i + 1} / ${QS.length} · score ${score}/${tried}`;
    });
    on('fit-next', 'click', () => { i = (i + 1) % QS.length; show(); });
    show();
  })();

  /* ================= 02 · URL ANATOMY ================= */
  (() => {
    const url = $('#url'); if (!url) return;
    const tip = $('#url-tip');
    const act = u => { $$('.u', url).forEach(x => x.classList.toggle('on', x === u)); tip.innerHTML = u.dataset.tip; };
    $$('.u', url).forEach(u => { u.addEventListener('mouseenter', () => act(u)); u.addEventListener('click', () => act(u)); });
  })();

  /* ================= FAKE API (shared) ================= */
  const STATUS = { 200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 429: 'Too Many Requests', 500: 'Internal Server Error' };
  const API = (() => {
    let db, nextId;
    const seed = () => { db = [{ id: 1, name: 'Mechanical Keyboard', price: 89.99, stock: 12 }, { id: 2, name: 'USB-C Hub', price: 39.5, stock: 40 }, { id: 3, name: '4K Monitor', price: 329, stock: 5 }]; nextId = 4; };
    seed();
    const listeners = [];
    const trace = () => `00-${hex(32)}-${hex(16)}-01`;
    const TYPES = { 400: 'https://tools.ietf.org/html/rfc9110#section-15.5.1', 404: 'https://tools.ietf.org/html/rfc9110#section-15.5.5', 405: 'https://tools.ietf.org/html/rfc9110#section-15.5.6' };
    const problem = (status, title, extra = {}, headers = {}) => ({ status, headers: { 'Content-Type': 'application/problem+json', ...headers }, body: { type: TYPES[status], title, status, ...extra, traceId: trace() } });
    const json = (status, body, headers = {}) => ({ status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers }, body });
    const validate = o => {
      const e = {};
      if (typeof o.name !== 'string' || !o.name.trim()) e.Name = ['The Name field is required.'];
      if (typeof o.price !== 'number' || o.price <= 0) e.Price = ['The field Price must be between 0.01 and 100000.'];
      return Object.keys(e).length ? problem(400, 'One or more validation errors occurred.', { errors: e }) : null;
    };
    const parse = txt => { try { const v = JSON.parse(txt || ''); return typeof v === 'object' && v ? { v } : { err: problem(400, 'One or more validation errors occurred.', { errors: { $: ['The request body must be a JSON object.'] } }) }; } catch { return { err: problem(400, 'One or more validation errors occurred.', { errors: { $: ['Invalid JSON: check for a missing comma or quote.'] } }) }; } };
    function handle(method, url, bodyText, auth) {
      const path = (url.split('?')[0].replace(/\/+$/, '')) || '/';
      const m = path.match(/^\/api\/products(?:\/([^/]+))?$/i);
      if (!m) return problem(404, 'Not Found', { detail: `No endpoint matches '${path}'.` });
      if (m[1] !== undefined && !/^\d+$/.test(m[1])) return problem(404, 'Not Found', { detail: `Route constraint {id:int} does not match '${m[1]}'.` });
      const id = m[1] ? +m[1] : null;
      const notFound = () => problem(404, 'Not Found', { detail: `Product ${id} was not found.` });
      let r;
      if (id === null) {
        if (method === 'GET') r = json(200, db);
        else if (method === 'POST') {
          const p = parse(bodyText); if (p.err) return p.err;
          const bad = validate(p.v); if (bad) return bad;
          const item = { id: nextId++, name: p.v.name.trim(), price: p.v.price, stock: Number.isInteger(p.v.stock) ? p.v.stock : 0 };
          db.push(item); r = json(201, item, { Location: `/api/products/${item.id}` }); r.changed = item.id;
        } else r = problem(405, 'Method Not Allowed', {}, { Allow: 'GET, POST' });
      } else {
        const idx = db.findIndex(x => x.id === id);
        if (method === 'GET') r = idx < 0 ? notFound() : json(200, db[idx]);
        else if (method === 'PUT') {
          const p = parse(bodyText); if (p.err) return p.err;
          const bad = validate(p.v); if (bad) return bad;
          if (idx < 0) return notFound();
          db[idx] = { id, name: p.v.name.trim(), price: p.v.price, stock: Number.isInteger(p.v.stock) ? p.v.stock : 0 };
          r = { status: 204, headers: {}, body: null, changed: id };
        } else if (method === 'PATCH') {
          const p = parse(bodyText); if (p.err) return p.err;
          if (idx < 0) return notFound();
          const merged = { ...db[idx] };
          ['name', 'price', 'stock'].forEach(k => { if (k in p.v) merged[k] = p.v[k]; });
          const bad = validate(merged); if (bad) return bad;
          db[idx] = merged; r = json(200, merged); r.changed = id;
        } else if (method === 'DELETE') {
          if (!auth) return { status: 401, headers: { 'WWW-Authenticate': 'Bearer' }, body: null };
          if (auth !== 'admin') return { status: 403, headers: {}, body: null };
          if (idx < 0) return notFound();
          db.splice(idx, 1); r = { status: 204, headers: {}, body: null, changed: -id };
        } else r = problem(405, 'Method Not Allowed', {}, { Allow: 'GET, PUT, PATCH, DELETE' });
      }
      if (r.changed) listeners.forEach(fn => fn(r.changed));
      return r;
    }
    return { handle, get db() { return db; }, reset() { seed(); listeners.forEach(fn => fn(0)); }, onChange: fn => listeners.push(fn) };
  })();

  function curlFor(method, path, body, auth) {
    let s = `curl -i -X ${method} https://localhost:5001${path}`;
    if (auth) s += ` -H "Authorization: Bearer <${auth}-token>"`;
    if (body) s += ` -H "Content-Type: application/json" -d '${body.replace(/\s+/g, ' ')}'`;
    return s;
  }
  function renderResp(r, ms) {
    const fam = String(r.status)[0];
    const status = `<span class="sc sc-${fam}">${r.status}</span> <span>${STATUS[r.status] || ''}</span>` + (ms != null ? `<span class="ms">${ms} ms</span>` : '');
    const headers = Object.entries(r.headers || {}).map(([k, v]) => `<div><b>${esc(k)}</b>: ${esc(v)}</div>`).join('');
    const body = r.body == null ? '<span class="ln dim">(empty body)</span>' : hlJSON(r.body);
    return { status, headers, body };
  }

  /* ================= 02 · REST PLAYGROUND ================= */
  (() => {
    if (!$('#pg-send')) return;
    const verb = $('#pg-verb'), path = $('#pg-path'), auth = $('#pg-auth'), body = $('#pg-body');
    const PRESETS = [
      ['List', 'GET', '/api/products'],
      ['Get one', 'GET', '/api/products/2'],
      ['Missing', 'GET', '/api/products/99'],
      ['Create', 'POST', '/api/products', '{ "name": "Webcam", "price": 59 }'],
      ['Invalid', 'POST', '/api/products', '{ "name": "", "price": -5 }'],
      ['Put (replace)', 'PUT', '/api/products/2', '{ "name": "USB-C Hub Pro", "price": 45, "stock": 30 }'],
      ['Patch price','PATCH', '/api/products/2', '{ "price": 49 }'],
      ['Delete (no token)', 'DELETE', '/api/products/3', null, ''],
      ['Delete (user)', 'DELETE', '/api/products/3', null, 'user'],
      ['Delete (admin)', 'DELETE', '/api/products/3', null, 'admin'],
    ];
    $('#pg-presets').innerHTML = PRESETS.map((p, i) => `<button class="btn" data-i="${i}">${p[0]}</button>`).join('');
    const hasBody = () => ['POST', 'PUT', 'PATCH'].includes(verb.value);
    const FLAGS = { GET: 'safe · idempotent', POST: 'not idempotent', PUT: 'idempotent', PATCH: 'usually not idempotent', DELETE: 'idempotent' };
    function sync() {
      body.style.display = hasBody() ? '' : 'none';
      verb.className = 'mono v-' + verb.value;
      $('#pg-flags').textContent = FLAGS[verb.value];
      $('#pg-curl').textContent = curlFor(verb.value, path.value, hasBody() ? body.value : null, auth.value);
    }
    function renderState(changed) {
      $('#pg-state').innerHTML = '<table><tr><th>id</th><th>name</th><th>price</th><th>stock</th></tr>' +
        API.db.map(p => `<tr class="${p.id === changed ? 'row-hit' : ''}"><td>${p.id}</td><td>${esc(p.name)}</td><td>${p.price}</td><td>${p.stock}</td></tr>`).join('') + '</table>';
      const box = $('#pg-state'), hit = $('tr.row-hit', box);
      if (hit) { const top = hit.offsetTop - box.querySelector('tr').offsetHeight; if (top < box.scrollTop) box.scrollTop = top; else if (hit.offsetTop + hit.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = hit.offsetTop + hit.offsetHeight - box.clientHeight; }
    }
    API.onChange(id => renderState(id));
    function send() {
      $('#pg-status').innerHTML = '<div class="spinner"></div>';
      $('#pg-headers').innerHTML = ''; $('#pg-resp').innerHTML = '';
      const t = 180 + Math.random() * 260 | 0;
      setTimeout(() => {
        const r = API.handle(verb.value, path.value.trim(), hasBody() ? body.value : null, auth.value);
        const o = renderResp(r, t);
        $('#pg-status').innerHTML = o.status; $('#pg-headers').innerHTML = o.headers; $('#pg-resp').innerHTML = o.body;
      }, t);
    }
    $('#pg-presets').addEventListener('click', e => {
      const b = e.target.closest('[data-i]'); if (!b) return;
      const p = PRESETS[+b.dataset.i];
      verb.value = p[1]; path.value = p[2]; if (p[3] != null) body.value = p[3]; if (p[4] !== undefined) auth.value = p[4];
      sync();
      $('#pg-status').innerHTML = '<span class="dim">Press Send…</span>'; $('#pg-headers').innerHTML = ''; $('#pg-resp').innerHTML = '';
    });
    [verb, path, auth, body].forEach(el => el.addEventListener('input', sync));
    path.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
    on('pg-send', 'click', send);
    on('pg-reset', 'click', () => { API.reset(); });
    onSlide('s-rest', () => { sync(); renderState(); });
    sync(); renderState();
  })();

  /* ================= 02 · CONTROLLER STEPPER ================= */
  // Steps are driven by the button only, so the arrow keys still move between slides.
  // Each step highlights its own lines and clears every other code block on the slide.
  (() => {
    const list = $('#ctrl-steps'); if (!list) return;
    const slide = list.closest('.slide');
    const items = $$('li', list);
    const pres = $$('pre.code', slide);
    const nextBtn = $('#ctrl-next'), prevBtn = $('#ctrl-prev'), count = $('#ctrl-count');
    let step = -1;
    function render() {
      list.classList.toggle('stepping', step >= 0);
      items.forEach((li, k) => li.classList.toggle('cur', k === step));
      const li = items[step];
      pres.forEach(p => Deck.setLines(p, li && li.dataset.stepCode === p.id ? li.dataset.stepLines : ''));
      nextBtn.textContent = step < 0 ? 'Step through ▸' : step === items.length - 1 ? 'Start over ↺' : 'Next step ▸';
      prevBtn.disabled = step < 0;
      count.textContent = step < 0 ? '' : `${step + 1} / ${items.length}`;
    }
    nextBtn.addEventListener('click', () => { step = step >= items.length - 1 ? -1 : step + 1; render(); });
    prevBtn.addEventListener('click', () => { if (step >= 0) step--; render(); });
    items.forEach((li, k) => li.addEventListener('click', () => { step = k; render(); }));
    onSlide(slide.id, () => { step = -1; render(); });
    render();
  })();

  /* ================= 02 · STATUS CODES ================= */
  (() => {
    const box = $('#codes'); if (!box) return;
    const C = {
      200: ['OK', 'It worked. The body has what you asked for.', 'Most GETs; a PUT/PATCH that returns the item.', 'Nobody 🎉'],
      201: ['Created', 'A new resource exists. The Location header points to it.', 'POST /products', 'Nobody'],
      204: ['No Content', 'It worked, and there is nothing to send back.', 'DELETE, some PUTs', 'Nobody'],
      400: ['Bad Request', 'The request is malformed or fails validation.', 'Missing fields, broken JSON, wrong types', 'Client · fix the request'],
      401: ['Unauthorized', 'Really means UNAUTHENTICATED: we don\'t know who you are.', 'Missing, expired or invalid token; wrong issuer/audience', 'Client · log in / refresh the token'],
      403: ['Forbidden', 'We know who you are, but you are not allowed to do this.', 'Missing role, scope or policy', 'Ask for permissions (re-login won\'t help)'],
      404: ['Not Found', 'No such resource, or it\'s hidden from you.', 'Wrong id, wrong base path, missing path prefix behind a proxy', 'Client (or routing config)'],
      429: ['Too Many Requests', 'Slow down. Respect the Retry-After header.', 'The rate limiter kicked in', 'Client · back off'],
      500: ['Internal Server Error', 'An unhandled exception on the server.', 'A bug. Find it in the logs with the traceId.', 'Backend team'],
      502: ['Bad Gateway', 'The proxy got a bad (or no) response from the app.', 'App crashed or not listening; wrong port in the ingress', 'DevOps / infra'],
      503: ['Service Unavailable', 'Temporarily can\'t handle requests.', 'Deploying, overloaded, health check failing', 'DevOps / infra'],
      504: ['Gateway Timeout', 'The proxy gave up waiting for the app.', 'A slow query that outlasts the load balancer\'s timeout', 'Infra + backend'],
    };
    const fams = { 2: ['2xx · Success', 'it worked'], 4: ['4xx · Client error', 'fix your request'], 5: ['5xx · Server error', 'not your fault'] };
    box.innerHTML = Object.entries(fams).map(([f, [t, s]]) => `<div class="code-fam fam${f}"><h4><span>${t}</span><span class="dim" style="text-transform:none;letter-spacing:0">${s}</span></h4><div class="chipset">` +
      Object.keys(C).filter(c => c[0] === f).map(c => `<button class="cchip" data-c="${c}">${c}</button>`).join('') + '</div></div>').join('');
    const det = $('#code-detail');
    function show(c) {
      $$('.cchip', box).forEach(b => b.classList.toggle('on', b.dataset.c === c));
      const [n, m, w, who] = C[c]; const col = { 2: 'var(--ok)', 3: 'var(--info)', 4: 'var(--warn)', 5: 'var(--err)' }[c[0]];
      det.innerHTML = `<div class="num" style="color:${col}">${c}</div><div><div class="name">${n}</div><dl><dt>Means</dt><dd>${m}</dd><dt>You'll see it</dt><dd>${w}</dd><dt>Who fixes it</dt><dd><b>${who}</b></dd></dl></div>`;
      det.animate([{ opacity: .3, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 300 });
    }
    box.addEventListener('click', e => { const b = e.target.closest('.cchip'); if (b) show(b.dataset.c); });
    show('401');
  })();

  /* ================= 02 · MODEL BINDING ================= */
  (() => {
    const leg = $('#bind-legend'); if (!leg) return;
    const EX = {
      route: '<b style="color:var(--violet)">Route</b>: values from the URL path template <code class="i">{storeId}</code>, <code class="i">{id}</code>. Converted to <code class="i">int</code> for you.',
      query: '<b style="color:var(--cyan)">Query</b>: <code class="i">?notify=true</code> → <code class="i">bool notify</code>. A missing value uses the default. A wrong type gives an automatic 400.',
      header: '<b style="color:var(--amber)">Header</b>: only read when you ask for it with <code class="i">[FromHeader]</code>. Common for tenant IDs and correlation IDs.',
      body: '<b style="color:var(--green)">Body</b>: JSON is deserialized by System.Text.Json (case-insensitive by default in ASP.NET). Requires <code class="i">Content-Type: application/json</code>, otherwise you get 415.',
    };
    let timer = 0;
    const act = k => { $$('.bsrc').forEach(s => s.classList.toggle('on', s.dataset.b === k)); if (k) $('#bind-explain').innerHTML = EX[k]; };
    $$('.bsrc, .bsrc-l').forEach(s => { s.addEventListener('mouseenter', () => { clearInterval(timer); act(s.dataset.b); }); });
    on('bind-play', 'click', () => {
      clearInterval(timer); const ks = ['route', 'query', 'header', 'body']; let i = 0; act(ks[0]);
      timer = setInterval(() => { i++; if (i >= ks.length) { clearInterval(timer); return; } act(ks[i]); }, 2200);
    });
    let bad = false;
    on('bind-bad', 'click', () => {
      bad = !bad;
      $('#bind-id').textContent = bad ? 'abc' : '42';
      $('#bind-bad').textContent = bad ? 'Send id = 42' : 'Send id = "abc"';
      act(bad ? 'route' : null);
      $('#bind-explain').innerHTML = bad
        ? '<span class="sc sc-4">400</span> <b>Before your code even runs.</b> <code class="i">[ApiController]</code> returns <code class="i">{"errors":{"id":["The value \'abc\' is not valid."]}}</code>. (With a <code class="i">{id:int}</code> constraint it would be 404 instead.)'
        : EX.route;
    });
    onSlide('s-binding', null, () => clearInterval(timer));
  })();

  /* ================= 02 · PAGING ================= */
  (() => {
    if (!$('#pgb-list')) return;
    const names = {
      audio: ['Studio Headphones', 'USB Microphone', 'Bluetooth Speaker', 'Noise-Cancel Earbuds', 'Audio Interface', 'Soundbar', 'DAC Amplifier', 'Podcast Mic Arm', 'Gaming Headset'],
      video: ['4K Webcam', 'Ring Light', 'Capture Card', '4K Monitor', 'Ultrawide Monitor', 'HDMI Switch', 'Portable Projector', 'Monitor Arm'],
      input: ['Mechanical Keyboard', 'Wireless Mouse', 'Trackpad', 'Drawing Tablet', 'Ergonomic Keyboard', 'Stream Deck', 'USB-C Keyboard', 'Vertical Mouse', 'Gamepad', 'Foot Pedal'],
      storage: ['1TB NVMe SSD', 'USB Flash Drive', 'External HDD 4TB', 'Portable SSD', 'SD Card 256GB', 'NAS Enclosure', 'USB-C Dock + SSD', 'microSD 512GB', 'Thunderbolt SSD', 'RAID Box'],
    };
    const all = []; let id = 1;
    Object.entries(names).forEach(([cat, ns]) => ns.forEach((n, i) => all.push({ id: id++, name: n, category: cat, price: Math.round((19 + ((i * 37 + n.length * 13) % 300)) * 100 - 1) / 100 })));
    let page = 1;
    const el = k => $('#pgb-' + k);
    function render() {
      const search = el('search').value.trim(), cat = el('cat').value, sort = el('sort').value, reqSize = +el('size').value;
      const size = Math.min(Math.max(reqSize, 1), 100);
      let q = all.filter(p => (!cat || p.category === cat) && (!search || p.name.toLowerCase().includes(search.toLowerCase())));
      q = q.slice().sort(sort === '-price' ? (a, b) => b.price - a.price : sort === 'price' ? (a, b) => a.price - b.price : (a, b) => a.name.localeCompare(b.name));
      const total = q.length, pages = Math.max(1, Math.ceil(total / size));
      page = Math.min(Math.max(page, 1), pages);
      const items = q.slice((page - 1) * size, page * size);
      const params = [['search', search], ['category', cat], ['sort', sort !== 'name' ? sort : ''], ['page', page], ['pageSize', reqSize]].filter(p => p[1] !== '' && p[1] != null);
      el('url').innerHTML = '<span class="v v-GET">GET</span> /api/products' + (params.length ? '?' : '') + params.map(([k, v]) => `<span class="k">${k}</span><span class="p">=</span>${esc(String(v))}`).join('<span class="p">&amp;</span>');
      el('list').innerHTML = items.map(p => `<div class="pitem"><span class="id">#${p.id}</span><span>${esc(p.name)}</span><span class="cat">${p.category}</span><span class="pr">$${p.price.toFixed(2)}</span></div>`).join('') || '<p class="small dim">No matches.</p>';
      el('info').textContent = `page ${page} / ${pages} · ${total} total`;
      el('prev').disabled = page <= 1; el('next').disabled = page >= pages;
      el('note').innerHTML = reqSize > 100 ? `⚠️ asked for ${reqSize}, server clamped to <b>100</b>` : '';
      el('json').innerHTML = hlJSON({ items: items.slice(0, 2).map(p => ({ id: p.id, name: p.name, price: p.price })).concat(items.length > 2 ? [`… ${items.length - 2} more`] : []), page, pageSize: size, totalCount: total, totalPages: pages });
    }
    ['search', 'cat', 'sort', 'size'].forEach(k => el(k).addEventListener('input', () => { page = 1; render(); }));
    el('prev').onclick = () => { page--; render(); };
    el('next').onclick = () => { page++; render(); };
    render();
  })();

  /* ================= 02 · VERSIONING ================= */
  (() => {
    if (!$('#ver-req')) return;
    const V = {
      url: ['GET /api/v2/products/42 HTTP/1.1\nHost: api.shop.com', 'Most common. Visible, easy to test in a browser, and easy to route at a gateway or ingress.', 'new UrlSegmentApiVersionReader()', '[Route("api/v{version:apiVersion}/products")]'],
      query: ['GET /api/products/42?api-version=2.0 HTTP/1.1\nHost: api.shop.com', 'Keeps the path stable. Easy to forget, so set a default version.', 'new QueryStringApiVersionReader("api-version")', '[Route("api/products")]'],
      header: ['GET /api/products/42 HTTP/1.1\nHost: api.shop.com\nX-Api-Version: 2.0', 'Clean URLs, but you can\'t test it by pasting a link, and caches must vary on the header.', 'new HeaderApiVersionReader("X-Api-Version")', '[Route("api/products")]'],
      media: ['GET /api/products/42 HTTP/1.1\nHost: api.shop.com\nAccept: application/json; v=2.0', 'The most “RESTful”, and the least common. Versions the representation, not the endpoint.', 'new MediaTypeApiVersionReader("v")', '[Route("api/products")]'],
    };
    function show(k) {
      const [req, note, reader, route] = V[k];
      Deck.setCode($('#ver-req'), req, 'http');
      $('#ver-note').innerHTML = note;
      Deck.setCode($('#ver-code'), `// NuGet: Asp.Versioning.Mvc
builder.Services.AddApiVersioning(o =>
{
    o.DefaultApiVersion = new ApiVersion(1, 0);
    o.AssumeDefaultVersionWhenUnspecified = true;
    o.ReportApiVersions = true;   // api-supported-versions header
    o.ApiVersionReader = ${reader};
}).AddMvc();

[ApiVersion("1.0")]
[ApiVersion("2.0")]
${route}
public class ProductsController : ControllerBase { … }`, 'cs', '6,11');
    }
    tabs('ver-tabs', 'v', show);
    show('url');
    const CH = [
      ['Add a new optional field to the response', 'safe', 'SAFE'],
      ['Rename a field: price → unitPrice', 'brk', 'BREAKING'],
      ['Add a brand-new endpoint', 'safe', 'SAFE'],
      ['Make an optional request field required', 'brk', 'BREAKING'],
      ['Change id from int to string (GUID)', 'brk', 'BREAKING'],
      ['Add a new enum value: status = "OnHold"', 'risky', 'RISKY'],
      ['Return 404 instead of 200 + null', 'brk', 'BREAKING'],
      ['Accept a new optional query parameter', 'safe', 'SAFE'],
    ];
    const g = $('#chg-grid');
    g.innerHTML = CH.map(([t, c, v]) => `<div class="chg ${c}"><span>${t}</span><span class="verdict">${v}</span></div>`).join('');
    g.addEventListener('click', e => { const c = e.target.closest('.chg'); if (c) c.classList.toggle('show'); });
    onSlide('s-version', () => $$('.chg', g).forEach(c => c.classList.remove('show')));
  })();

  /* ================= 02 · SWAGGER ================= */
  (() => {
    const sw = $('#sw'); if (!sw) return;
    const OA = {
      scalar: `// Program.cs (.NET 9+)
builder.Services.AddControllers();
builder.Services.AddOpenApi();          // Microsoft.AspNetCore.OpenApi

var app = builder.Build();
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();                   // → /openapi/v1.json
    app.MapScalarApiReference();        // → /scalar  (Scalar.AspNetCore)
}
app.MapControllers();`,
      swash: `// Program.cs (Swashbuckle.AspNetCore)
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();                   // → /swagger/v1/swagger.json
    app.UseSwaggerUI();                 // → /swagger
}
app.MapControllers();`,
    };
    tabs('oa-tabs', 't', k => Deck.setCode($('#oa-code'), OA[k], 'cs'));
    if ($('#oa-code')) Deck.setCode($('#oa-code'), OA.scalar, 'cs');
    let token = '';
    const OPS = [
      ['GET', '/api/products', 'List all products'],
      ['POST', '/api/products', 'Create a product', null, '{ "name": "Desk Lamp", "price": 25 }'],
      ['GET', '/api/products/{id}', 'Get one product', 2],
      ['PUT', '/api/products/{id}', 'Replace a product', 1, '{ "name": "Keyboard v2", "price": 99 }'],
      ['DELETE', '/api/products/{id}', 'Delete a product (Admin)', 3, null, true],
    ];
    sw.innerHTML = `<div class="sw-top"><span class="ttl">Shop API <small>v1 · OAS 3.1</small></span>
      <select id="sw-auth" class="mono" style="font-size:13px;padding:6px 10px"><option value="">🔓 Authorize…</option><option value="user">🔒 user token</option><option value="admin">🔒 admin token</option></select></div>` +
      OPS.map(([v, p, s, id, body, lock], i) => `<div class="op ${v}" data-i="${i}">
        <div class="op-h"><span class="v v-${v}">${v}</span><span class="path">${p}</span><span class="sum">${s}</span>${lock ? '<span class="lock">🔒</span>' : ''}</div>
        <div class="op-b">${id != null ? `<div class="prm"><span>id <span class="dim">(path, integer)</span></span><input type="text" value="${id}" data-f="id"></div>` : ''}
          ${body ? `<textarea data-f="body" spellcheck="false">${body}</textarea>` : ''}
          <div class="row gap"><button class="btn sm primary" data-x="exec">Execute</button><button class="btn sm ghost" data-x="clear">Clear</button></div>
          <div class="out"></div></div></div>`).join('');
    $('#sw-auth').addEventListener('change', e => { token = e.target.value; });
    sw.addEventListener('click', e => {
      const op = e.target.closest('.op'); if (!op) return;
      if (e.target.closest('.op-h')) { op.classList.toggle('open'); return; }
      const x = e.target.closest('[data-x]'); if (!x) return;
      const out = $('.out', op);
      if (x.dataset.x === 'clear') { out.innerHTML = ''; return; }
      const [v, p] = OPS[+op.dataset.i];
      const idIn = $('[data-f=id]', op), bIn = $('[data-f=body]', op);
      const path = p.replace('{id}', idIn ? idIn.value.trim() : '');
      const r = API.handle(v, path, bIn ? bIn.value : null, token);
      const o = renderResp(r);
      out.innerHTML = `<div class="curl">${esc(curlFor(v, path, bIn ? bIn.value : null, token))}</div><div class="resp-status">${o.status}</div>${o.headers ? `<div class="resp-headers">${o.headers}</div>` : ''}<pre class="code xs">${o.body}</pre>`;
    });
    $('.op', sw).classList.add('open');
    function renderDb(changed) {
      const box = $('#sw-state'); if (!box) return;
      box.innerHTML = '<table><tr><th>id</th><th>name</th><th>price</th><th>stock</th></tr>' +
        API.db.map(p => `<tr class="${p.id === changed ? 'row-hit' : ''}"><td>${p.id}</td><td>${esc(p.name)}</td><td>${p.price}</td><td>${p.stock}</td></tr>`).join('') + '</table>';
      const hit = $('tr.row-hit', box);
      if (hit) { const top = hit.offsetTop - box.querySelector('tr').offsetHeight; if (top < box.scrollTop) box.scrollTop = top; else if (hit.offsetTop + hit.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = hit.offsetTop + hit.offsetHeight - box.clientHeight; }
    }
    API.onChange(id => renderDb(id));
    on('sw-reset', 'click', () => API.reset());
    onSlide('s-swagger', () => renderDb());
    renderDb();
  })();

  /* ================= 02 · TS CLIENT ================= */
  (() => {
    if (!$('#ts-pipe')) return;
    const S = [
      ['cs', `public record ProductDto(int Id, string Name, decimal Price);

[HttpGet("{id:int}")]
[ProducesResponseType<ProductDto>(200)]
[ProducesResponseType(404)]
public async Task<ActionResult<ProductDto>> Get(int id) { … }`, 'Your <b>DTOs</b> and attributes like <code class="i">[ProducesResponseType]</code> are the source of truth. Document the error codes too, so they show up in the contract.'],
      ['json', `{
  "openapi": "3.1.1",
  "paths": {
    "/api/products/{id}": {
      "get": {
        "parameters": [{ "name": "id", "in": "path", "required": true,
                         "schema": { "type": "integer" } }],
        "responses": {
          "200": { "content": { "application/json": {
            "schema": { "$ref": "#/components/schemas/ProductDto" } } } },
          "404": { "description": "Not Found" } } } } }
}`, 'ASP.NET Core generates <b>openapi.json</b> at startup (or at build time). It is the contract between teams, and worth committing to git so you can review changes in diffs.'],
      ['bash', `# A) types only + tiny fetch wrapper (lightweight)
npx openapi-typescript http://localhost:5000/openapi/v1.json -o src/api/schema.d.ts

# B) full client + React Query hooks
npx orval --input ./openapi.json --output ./src/api

# C) Microsoft's generator (many languages)
kiota generate -l typescript -d openapi.json -o src/api`, 'Pick a generator that fits the frontend: <b>openapi-typescript</b> (types only), <b>Orval</b> (React Query hooks), <b>NSwag</b> or <b>Kiota</b> (full clients).'],
      ['ts', `import createClient from "openapi-fetch";
import type { paths } from "./api/schema";

const api = createClient<paths>({ baseUrl: "/" });

const { data, error } = await api.GET("/api/products/{id}", {
  params: { path: { id: 42 } },
});
// data: ProductDto ✓   typo in the URL → compile error ✓
// backend renames price → unitPrice → red squiggles ✓`, 'The frontend gets <b>autocomplete and compile-time errors</b> for URLs, parameters and response shapes. No more <code class="i">any</code>, and no more guessing field names.'],
    ];
    const show = k => {
      $$('#ts-pipe .pnode').forEach(n => n.classList.toggle('on', +n.dataset.k === k));
      Deck.setCode($('#ts-code'), S[k][1], S[k][0]);
      $('#ts-note').innerHTML = S[k][2];
    };
    $('#ts-pipe').addEventListener('click', e => { const n = e.target.closest('.pnode'); if (n) show(+n.dataset.k); });
    show(0);
  })();

  /* ================= 03 · SIGNALR ================= */
  (() => {
    const arena = $('#sr-arena'); if (!arena) return;
    const F = makeFlyer(arena);
    const T = ['WebSockets', 'Server-Sent Events', 'Long Polling'];
    const DELAY = [700, 900, 1700];
    let t = 0;
    const tr = () => { $('#sr-transport').innerHTML = `transport:<br>${T[t]}${t ? ' <span style="color:var(--warn)">(fallback)</span>' : ' ⚡'}`; $('#sr-block').textContent = t < 2 ? '🚧 Proxy blocks ' + T[t] : '♻️ Restore WebSockets'; };
    tr();
    on('sr-block', 'click', () => { t = (t + 1) % 3; tr(); });
    const geo = () => { const w = arena.clientWidth; const pad = 16; const col = (w - pad * 2 - 180) / 2; return { a: pad + col / 2, hub: w / 2, b: w - pad - col / 2 }; };
    function add(box, who, text, me) { const d = document.createElement('div'); d.className = 'cmsg' + (me ? ' me' : ''); d.innerHTML = `<small>${who}</small>${esc(text)}`; box.appendChild(d); box.scrollTop = box.scrollHeight; }
    function send(who) {
      const inp = $(who === 'a' ? '#sr-ain' : '#sr-bin');
      const text = inp.value.trim() || (who === 'a' ? 'Hi Bob! 👋' : 'Hey Alice!'); inp.value = '';
      const g = geo(); const from = who === 'a' ? g.a : g.b; const name = who === 'a' ? 'alice' : 'bob';
      const d = DELAY[t];
      F.fly(from, g.hub, 60, 'invoke("Send")', 'warn', d).then(ok => {
        if (!ok) return;
        const core = $('#sr-core'); core.classList.remove('pulse'); void core.offsetWidth; core.classList.add('pulse');
        F.fly(g.hub, g.a, 120, 'ReceiveMessage', 'ok', d).then(ok => ok && add($('#sr-a'), name, text, who === 'a'));
        F.fly(g.hub, g.b, 120, 'ReceiveMessage', 'ok', d).then(ok => ok && add($('#sr-b'), name, text, who === 'b'));
      });
    }
    arena.addEventListener('click', e => { const b = e.target.closest('[data-who]'); if (b) send(b.dataset.who); });
    ['#sr-ain', '#sr-bin'].forEach((s, i) => $(s).addEventListener('keydown', e => { if (e.key === 'Enter') send(i ? 'b' : 'a'); }));
    onSlide('s-signalr', null, () => F.reset());
  })();

  /* ================= 03 · gRPC BYTES ================= */
  (() => {
    if (!$('#gp-id')) return;
    const enc = new TextEncoder();
    const varint = n => { const o = []; n = Math.max(0, Math.floor(n)); while (n > 127) { o.push((n & 127) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
    const COL = { id: '#fda4af', name: '#a5e8b8', price: '#7dd3fc', in_stock: '#fcd34d' };
    function render() {
      const p = { id: +$('#gp-id').value || 0, name: $('#gp-name').value, price: +$('#gp-price').value || 0, inStock: $('#gp-stock').checked };
      const parts = [];
      if (p.id) parts.push(['id', [0x08], varint(p.id)]);
      if (p.name) { const b = [...enc.encode(p.name)]; parts.push(['name', [0x12], [...varint(b.length), ...b]]); }
      if (p.price) { const buf = new ArrayBuffer(8); new DataView(buf).setFloat64(0, p.price, true); parts.push(['price', [0x19], [...new Uint8Array(buf)]]); }
      if (p.inStock) parts.push(['in_stock', [0x20], [1]]);
      const json = JSON.stringify(p);
      const jl = enc.encode(json).length, pl = parts.reduce((s, x) => s + x[1].length + x[2].length, 0);
      const max = Math.max(jl, pl, 1);
      $('#gp-jbar').style.width = (jl / max * 100) + '%';
      $('#gp-pbar').style.width = Math.max(pl / max * 100, 1) + '%';
      $('#gp-jsize').textContent = jl + ' B';
      $('#gp-psize').innerHTML = pl + ' B <span class="dim">(' + Math.round((1 - pl / jl) * 100) + '% smaller)</span>';
      $('#gp-json').innerHTML = Deck.highlight(json, 'json')[0];
      const h = b => b.toString(16).padStart(2, '0');
      $('#gp-hex').innerHTML = parts.map(([f, tag, rest]) =>
        `<span class="tg" style="color:${COL[f]}" title="tag: field ${f}">${tag.map(h).join(' ')}</span>` + rest.map(b => `<span style="color:${COL[f]}">${h(b)}</span>`).join('')).join('') || '<span class="dim">(empty message: all fields are default and nothing is sent)</span>';
    }
    ['gp-id', 'gp-name', 'gp-price', 'gp-stock'].forEach(id => on(id, 'input', render));
    render();
  })();

  /* ================= 03 · gRPC MODES ================= */
  (() => {
    const arena = $('#gm-arena'); if (!arena) return;
    const F = makeFlyer(arena);
    const L = 270, R = 1150, UP = 50, DOWN = 140;
    let mode = 'unary';
    const HL = { unary: '2', server: '3', client: '4', bidi: '5' };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    async function run() {
      F.reset(); const g = F.gen; const alive = () => g === F.gen;
      const up = (l, c = 'warn') => F.fly(L, R, UP, l, c, 1100);
      const dn = (l, c = 'ok') => F.fly(R, L, DOWN, l, c + ' below', 1100);
      if (mode === 'unary') { await up('GetOrder { id: 42 }'); if (alive()) dn('Order { id: 42, total: 129.00 }'); }
      if (mode === 'server') { await up('WatchOrder { id: 42 }'); for (const s of ['Paid', 'Packed', 'Shipped', 'Delivered ✓']) { if (!alive()) return; dn('OrderStatus: ' + s); await sleep(650); } }
      if (mode === 'client') { for (const s of ['Item: keyboard', 'Item: mouse', 'Item: monitor']) { if (!alive()) return; up(s); await sleep(600); } await sleep(700); if (alive()) dn('Summary { count: 3 }'); }
      if (mode === 'bidi') { const seq = [['u', 'Msg: hi'], ['d', 'Msg: hello'], ['u', 'Msg: price?'], ['d', 'Msg: 129.00'], ['u', 'Msg: buy'], ['d', 'Msg: done ✓']]; for (const [d, l] of seq) { if (!alive()) return; d === 'u' ? up(l, 'vio') : dn(l, 'warn'); await sleep(450); } }
    }
    tabs('gm-tabs', 'm', m => { mode = m; Deck.setLines($('#gm-proto'), HL[m]); $('#gm-proto').dataset.base = HL[m]; run(); });
    on('gm-run', 'click', run);
    onSlide('s-grpcmodes', null, () => F.reset());
  })();

  /* ================= 03 · GRAPHQL ================= */
  (() => {
    const tree = $('#gql-tree'); if (!tree) return;
    const DATA = { id: 42, name: 'Mechanical Keyboard', price: 89.99, stock: 12, description: 'Hot-swappable switches, aluminium case, RGB, USB-C, 75% layout…', category: { name: 'Input' }, reviews: [{ rating: 5, comment: 'Clicky!', author: { name: 'Alice', email: 'alice@shop.com' } }, { rating: 4, comment: 'Loud but great', author: { name: 'Bob', email: 'bob@shop.com' } }] };
    const FIELDS = [['id', 1, true], ['name', 1, true], ['price', 1, true], ['stock', 1], ['description', 1], ['category', 1, false, 'obj'], ['category.name', 2], ['reviews', 1, true, 'obj'], ['reviews.rating', 2, true], ['reviews.comment', 2], ['reviews.author', 2, true, 'obj'], ['reviews.author.name', 3, true], ['reviews.author.email', 3]];
    tree.innerHTML = '<h4 style="margin-bottom:8px">Schema: Product</h4>' + FIELDS.map(([f, d, c, o]) => `<label class="ind${d}"><input type="checkbox" data-f="${f}" ${c ? 'checked' : ''}>${f.split('.').pop()}${o ? ' <span class="dim">{…}</span>' : ''}</label>`).join('');
    const sel = () => new Set($$('input:checked', tree).map(i => i.dataset.f));
    function pick(obj, prefix, s) {
      const out = {};
      Object.keys(obj).forEach(k => {
        const path = prefix ? prefix + '.' + k : k;
        if (!s.has(path)) return;
        const v = obj[k];
        if (Array.isArray(v)) out[k] = v.map(x => pick(x, path, s));
        else if (v && typeof v === 'object') out[k] = pick(v, path, s);
        else out[k] = v;
      });
      return out;
    }
    function q(obj, prefix, s, ind) {
      return Object.keys(obj).filter(k => s.has(prefix ? prefix + '.' + k : k)).map(k => {
        const path = prefix ? prefix + '.' + k : k; let v = obj[k]; if (Array.isArray(v)) v = v[0];
        return ' '.repeat(ind) + k + (v && typeof v === 'object' ? ' {\n' + q(v, path, s, ind + 2) + '\n' + ' '.repeat(ind) + '}' : '');
      }).join('\n');
    }
    function render() {
      const s = sel();
      $$('input', tree).forEach(i => { const parent = i.dataset.f.split('.').slice(0, -1).join('.'); if (parent) i.disabled = !s.has(parent); });
      const eff = new Set([...s].filter(f => f.split('.').every((_, i, a) => s.has(a.slice(0, i + 1).join('.')))));
      const body = q(DATA, '', eff, 4);
      Deck.setCode($('#gql-query'), `# POST /graphql\nquery {\n  product(id: 42) {\n${body}\n  }\n}`, 'py');
      const resp = { data: { product: pick(DATA, '', eff) } };
      $('#gql-resp').innerHTML = hlJSON(resp);
    }
    tree.addEventListener('change', render);
    render();
  })();

  /* ================= 04 · AUTH GATES ================= */
  (() => {
    const g = $('#gates'); if (!g) return;
    const chip = $('#tokenchip');
    const gates = ['#gate1', '#gate2', '#gate3'].map(s => $(s));
    const LBL = { none: 'no token', expired: '🎟️ exp: yesterday', user: '🎟️ role: User', admin: '🎟️ role: Admin' };
    let run = 0;
    const move = (pct, d = 700) => chip.animate([{ left: chip.style.left }, { left: pct }], { duration: d, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished.then(() => { chip.style.left = pct; });
    function reset() { gates.forEach(x => { x.classList.remove('pass', 'fail'); $('.verdict', x).textContent = ''; }); chip.getAnimations().forEach(a => a.cancel()); chip.style.left = '8%'; }
    async function go(t) {
      const id = ++run; reset();
      chip.textContent = LBL[t];
      await new Promise(r => setTimeout(r, 120));
      await move('36%'); if (id !== run) return;
      if (t === 'none' || t === 'expired') { gates[0].classList.add('fail'); $('.verdict', gates[0]).textContent = '401 Unauthorized'; return; }
      gates[0].classList.add('pass'); $('.verdict', gates[0]).textContent = '✓ alice / bob';
      await move('66%'); if (id !== run) return;
      if (t === 'user') { gates[1].classList.add('fail'); $('.verdict', gates[1]).textContent = '403 Forbidden'; return; }
      gates[1].classList.add('pass'); $('.verdict', gates[1]).textContent = '✓ Admin';
      await move('90%'); if (id !== run) return;
      gates[2].classList.add('pass'); $('.verdict', gates[2]).textContent = '204 No Content';
    }
    $('#gate-btns').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) go(b.dataset.t); });
    onSlide('s-authnz', () => { run++; reset(); chip.textContent = 'request'; });
  })();

  /* ================= 04 · TOKEN STORAGE ================= */
  (() => {
    const o = $('#store-opts'); if (!o) return;
    const V = {
      ls: '⚠️ <b>localStorage</b>: survives refreshes, but <b>any script on the page can read it</b>. One XSS bug (or a compromised npm package) and the token is gone. Common, but discouraged for sensitive apps.',
      mem: '🙂 <b>In memory</b>: much harder to steal, but it\'s <b>lost on refresh</b>. Pair it with a refresh token in an HttpOnly cookie, or silent re-auth with the IdP.',
      cookie: '✅ <b>HttpOnly cookie</b>: JavaScript can\'t read it, so XSS can\'t exfiltrate it. You now need <b>CSRF protection</b> (SameSite=Lax/Strict plus antiforgery tokens), and the API must be on the same site.',
      bff: '🏆 <b>BFF (backend-for-frontend)</b>: a small server next to the SPA does the OIDC login and keeps the tokens <b>server-side</b>. The browser only holds an HttpOnly session cookie. This is the current recommendation for SPAs (e.g. Duende BFF, YARP).',
    };
    o.addEventListener('click', e => { const x = e.target.closest('.opt'); if (!x) return; $$('.opt', o).forEach(y => y.classList.toggle('on', y === x)); $('#store-verdict').innerHTML = V[x.dataset.k]; });
  })();

  /* ================= 04 · JWT ================= */
  (() => {
    if (!$('#jwt-str')) return;
    const SECRET = 'bw03-demo-secret-key-do-not-use';
    const enc = new TextEncoder();
    const b64u = bytes => { let s = ''; bytes.forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    const b64uStr = s => b64u(enc.encode(s));
    let keyP = null;
    async function sign(data) {
      if (window.crypto && crypto.subtle) {
        keyP = keyP || crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        const sig = await crypto.subtle.sign('HMAC', await keyP, enc.encode(data));
        return b64u(new Uint8Array(sig));
      }
      let h1 = 0x811c9dc5, out = [];
      for (let r = 0; r < 32; r++) { for (const c of SECRET + data + r) { h1 ^= c.charCodeAt(0); h1 = Math.imul(h1, 16777619) >>> 0; } out.push(h1 & 255); }
      return b64u(out);
    }
    const HEADER = { alg: 'HS256', typ: 'JWT' };
    const headB = b64uStr(JSON.stringify(HEADER));
    let payloadTxt = '', payloadB = '', sig = '', valid = true, timer = 0;
    const fresh = () => { const now = Math.floor(Date.now() / 1000); return { sub: 'u_1017', name: 'Alice Rahman', role: 'User', iss: 'https://login.shop.com', aud: 'api://shop', iat: now, exp: now + 15 * 60 }; };
    async function setPayload(obj, resign) {
      payloadTxt = JSON.stringify(obj, null, 2);
      $('#jwt-payload').value = payloadTxt;
      payloadB = b64uStr(JSON.stringify(obj));
      if (resign) sig = await sign(headB + '.' + payloadB);
      await verify();
    }
    async function verify() {
      let obj = null;
      try { obj = JSON.parse($('#jwt-payload').value); $('#jwt-perr').textContent = ''; } catch { $('#jwt-perr').textContent = '⚠️ not valid JSON'; }
      if (obj) payloadB = b64uStr(JSON.stringify(obj));
      valid = (await sign(headB + '.' + payloadB)) === sig;
      $('#jwt-str').innerHTML = `<span class="jwt-h">${headB}</span><span class="jwt-dot">.</span><span class="jwt-p">${payloadB}</span><span class="jwt-dot">.</span><span class="jwt-s ${valid ? '' : 'bad'}">${sig}</span>`;
      render(obj);
    }
    function render(obj) {
      const now = Math.floor(Date.now() / 1000);
      const exp = obj && obj.exp, left = exp - now;
      const expOk = obj && typeof exp === 'number' && left > 0;
      const issOk = obj && obj.iss === 'https://login.shop.com', audOk = obj && obj.aud === 'api://shop';
      const fmt = s => { s = Math.abs(s); return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`; };
      const C = [
        [valid, valid ? 'Signature matches (HS256)' : 'Signature does NOT match the content'],
        [expOk, expOk ? `Not expired · ${fmt(left)} left` : (obj && typeof exp === 'number' ? `Expired ${fmt(left)} ago` : 'No exp claim')],
        [issOk, issOk ? 'Issuer is trusted' : 'Unknown issuer (iss)'],
        [audOk, audOk ? 'Audience is this API' : 'Token is for another API (aud)'],
      ];
      $('#jwt-checks').innerHTML = C.map(([ok, t]) => `<div class="chk ${ok ? 'ok' : 'bad'}"><i>${ok ? '✓' : '✗'}</i>${t}</div>`).join('');
      const pass = C.every(c => c[0]);
      const ans = $('#jwt-ans');
      ans.className = 'api-ans sc-' + (pass ? 2 : 4);
      ans.textContent = pass ? `200 OK · Hello ${obj.name} (${obj.role})` : '401 Unauthorized';
    }
    $('#jwt-head').innerHTML = hlJSON(HEADER);
    $('#jwt-payload').addEventListener('input', verify);
    on('jwt-tamper', 'click', () => { let o; try { o = JSON.parse($('#jwt-payload').value); } catch { o = fresh(); } o.role = 'Admin'; setPayload(o, false); });
    on('jwt-resign', 'click', () => { let o; try { o = JSON.parse($('#jwt-payload').value); } catch { return; } setPayload(o, true); });
    on('jwt-expire', 'click', () => { let o; try { o = JSON.parse($('#jwt-payload').value); } catch { o = fresh(); } o.exp = Math.floor(Date.now() / 1000) - 90; setPayload(o, true); });
    on('jwt-reset', 'click', () => setPayload(fresh(), true));
    onSlide('s-jwt', () => { clearInterval(timer); timer = setInterval(() => { let o = null; try { o = JSON.parse($('#jwt-payload').value); } catch { } render(o); }, 1000); }, () => clearInterval(timer));
    setPayload(fresh(), true);
  })();

  /* ================= 04 · AUTHORIZE SIM ================= */
  (() => {
    const us = $('#az-users'); if (!us) return;
    const U = {
      anon: { n: 'Anonymous', d: 'no token' },
      alice: { n: 'Alice', d: 'role: User', roles: ['User'], claims: {} },
      bob: { n: 'Bob', d: 'role: Admin', roles: ['Admin'], claims: {} },
      carol: { n: 'Carol', d: 'User · dept: Finance', roles: ['User'], claims: { department: 'Finance' } },
      dave: { n: 'Dave', d: 'Admin · token expired', expired: true, roles: ['Admin'], claims: {} },
    };
    const E = [
      ['GET', '/api/products', '[AllowAnonymous]', u => [200, 'open to everyone']],
      ['GET', '/api/orders/mine', '[Authorize]', u => u ? [200, `authenticated as ${u.n}`] : [401, 'no valid identity']],
      ['DELETE', '/api/products/{id}', '[Authorize(Roles = "Admin")]', u => !u ? [401, 'no valid identity'] : u.roles.includes('Admin') ? [204, 'role Admin ✓'] : [403, `role ${u.roles.join(',')} ≠ Admin`]],
      ['GET', '/api/reports/finance', '[Authorize(Policy = "FinanceOnly")]', u => !u ? [401, 'no valid identity'] : u.claims.department === 'Finance' ? [200, 'claim department=Finance ✓'] : [403, 'missing claim department=Finance']],
    ];
    us.innerHTML = Object.entries(U).map(([k, u]) => `<button class="user" data-u="${k}"><b>${u.n}</b><small>${u.d}</small></button>`).join('');
    $('#az-eps').innerHTML = E.map(([v, p, a], i) => `<div class="ep"><span class="v v-${v}">${v}</span><div><span class="p">${p}</span><span class="a">${a}</span><span class="why" id="az-why${i}"></span></div><div class="res"><span class="sc" id="az-res${i}"></span></div></div>`).join('');
    let run = 0;
    function pick(k) {
      const id = ++run;
      $$('.user', us).forEach(b => b.classList.toggle('on', b.dataset.u === k));
      const raw = U[k]; const u = k === 'anon' || raw.expired ? null : raw;
      E.forEach((e, i) => {
        const r = $('#az-res' + i), w = $('#az-why' + i); r.classList.remove('show'); w.textContent = '';
        setTimeout(() => {
          if (id !== run) return;
          const [code, why] = e[3](u);
          r.className = 'sc show sc-' + String(code)[0]; r.textContent = code;
          w.textContent = (raw.expired && code === 401 ? 'token expired → anonymous · ' : '') + why;
        }, 180 + i * 220);
      });
    }
    us.addEventListener('click', e => { const b = e.target.closest('.user'); if (b) pick(b.dataset.u); });
    onSlide('s-authorize', () => pick('anon'));
  })();

  /* ================= 04 · SSO SEQUENCE ================= */
  (() => {
    const rows = $('#seq-rows'); if (!rows) return;
    // lanes 0..3 ; [from, to, label, explanation, dashed]
    const S = [
      [0, 1, 'click “Sign in”', 'The user clicks “Sign in”. <b>Your app has no password box of its own.</b>'],
      [1, 2, 'redirect to the login page', 'The app sends the browser to the identity provider: Google\'s login page (accounts.google.com).', true],
      [0, 2, 'password + 2-step', 'The user logs in <b>at Google</b>. The password never reaches your app.'],
      [2, 1, 'here is a one-time code', 'Google sends the browser back to your app with a short-lived code.', true],
      [1, 2, 'swap code → tokens', 'Your app exchanges the code for tokens. The <b>ID token</b> is a JWT signed by Google that says <b>who the user is</b>.'],
      [1, 3, 'Authorization: Bearer eyJ…', 'The app calls your API with the ID token. The API checks Google\'s signature and that the token was issued for your app, then answers.'],
    ];
    const x = l => (l * 25 + 12.5);
    rows.innerHTML = S.map(([a, b, lbl, , dash], i) => {
      if (a === b) return `<div class="srow"><span class="snum">${i + 1}</span><div class="sself" style="left:${x(a) - 8}%">${esc(lbl)}</div></div>`;
      const l = Math.min(x(a), x(b)), w = Math.abs(x(b) - x(a));
      return `<div class="srow"><span class="snum">${i + 1}</span><div class="sarrow ${b > a ? 'r' : 'l'} ${dash ? 'dash' : ''}" style="left:${l}%;width:${w}%"></div><div class="slabel" style="left:${l + w / 2}%">${esc(lbl)}</div></div>`;
    }).join('');
    let k = 0;
    function show() {
      $$('.srow', rows).forEach((r, i) => { r.classList.toggle('on', i < k); r.classList.toggle('cur', i === k - 1); });
      $('#seq-explain').innerHTML = k ? `<b class="acc">Step ${k}.</b> ${S[k - 1][3]}` : 'Press <b>Next step</b> to walk through the login.';
      $('#seq-next').disabled = k >= S.length; $('#seq-prev').disabled = k <= 0;
    }
    on('seq-next', 'click', () => { k = Math.min(S.length, k + 1); show(); });
    on('seq-prev', 'click', () => { k = Math.max(0, k - 1); show(); });
    on('seq-reset', 'click', () => { k = 0; show(); });
    onSlide('s-sso', () => { k = 0; show(); });
    show();
  })();

  /* ================= 04 · IdP ================= */
  (() => {
    const cards = $('#idp-cards'); if (!cards) return;
    const A = {
      entra: ['https://login.microsoftonline.com/{tenant-id}/v2.0', 'api://shop-api'],
      cognito: ['https://cognito-idp.{region}.amazonaws.com/{user-pool-id}', '{app-client-id}'],
      google: ['https://accounts.google.com', '{oauth-client-id}.apps.googleusercontent.com'],
      okta: ['https://{your-tenant}.auth0.com/', 'https://api.shop.com'],
    };
    function show(k) {
      $$('.idp', cards).forEach(c => c.classList.toggle('on', c.dataset.k === k));
      Deck.setCode($('#idp-code'), `builder.Services.AddAuthentication().AddJwtBearer(o =>
{
    o.Authority = "${A[k][0]}";
    o.Audience  = "${A[k][1]}";
});`, 'cs', '3');
    }
    cards.addEventListener('click', e => { const c = e.target.closest('.idp'); if (c) show(c.dataset.k); });
    show('entra');
  })();

  /* ================= 05 · VALIDATION ================= */
  (() => {
    if (!$('#vf-name')) return;
    const CODE = {
      da: ['cs', `public record CreateUserRequest(
    [Required, StringLength(50, MinimumLength = 2)] string Name,
    [Required, EmailAddress]                       string Email,
    [Range(18, 120)]                               int Age);

// Invalid input → automatic 400 before your code runs`],
      fv: ['cs', `public class CreateUserValidator : AbstractValidator<CreateUserRequest>
{
    public CreateUserValidator()
    {
        RuleFor(x => x.Name).NotEmpty().Length(2, 50);
        RuleFor(x => x.Email).NotEmpty().EmailAddress();
        RuleFor(x => x.Age).InclusiveBetween(18, 120);
    }
}`],
      zod: ['ts', `const CreateUser = z.object({
  name:  z.string().min(2).max(50),
  email: z.string().email(),
  age:   z.number().int().min(18).max(120),
});`],
      py: ['py', `class CreateUser(BaseModel):
    name: str = Field(min_length=2, max_length=50)
    email: EmailStr
    age: int = Field(ge=18, le=120)`],
    };
    tabs('vf-tabs', 't', k => Deck.setCode($('#vf-code'), CODE[k][1], CODE[k][0]));
    Deck.setCode($('#vf-code'), CODE.da[1], 'cs');
    const F = { name: 'Name', email: 'Email', age: 'Age', web: 'Website' };
    function check() {
      const v = k => $('#vf-' + k).value.trim();
      const e = {};
      if (!v('name')) e.Name = ['The Name field is required.'];
      else if (v('name').length < 2 || v('name').length > 50) e.Name = ['The field Name must be between 2 and 50 characters.'];
      if (!v('email')) e.Email = ['The Email field is required.'];
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email'))) e.Email = ['The Email field is not a valid e-mail address.'];
      const age = Number(v('age'));
      if (v('age') === '' || !Number.isInteger(age) || age < 18 || age > 120) e.Age = ['The field Age must be between 18 and 120.'];
      if (v('web') && !/^https?:\/\/[^\s.]+\.[^\s]{2,}$/.test(v('web'))) e.Website = ['The Website field is not a valid fully-qualified http, https, or ftp URL.'];
      Object.entries(F).forEach(([k, n]) => { $('#ve-' + k).textContent = e[n] ? e[n][0] : ''; $('#vf-' + k).classList.toggle('bad', !!e[n]); });
      const out = Object.keys(e).length
        ? `HTTP/1.1 400 Bad Request\nContent-Type: application/problem+json\n\n${JSON.stringify({ type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1', title: 'One or more validation errors occurred.', status: 400, errors: e, traceId: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01' }, null, 2)}`
        : `HTTP/1.1 201 Created\nLocation: /api/users/1018\n\n${JSON.stringify({ id: 1018, name: v('name'), email: v('email'), age, website: v('web') || null }, null, 2)}`;
      $('#vf-resp').innerHTML = Deck.linesHtml(Deck.highlight(out, 'http'));
    }
    ['name', 'email', 'age', 'web'].forEach(k => on('vf-' + k, 'input', check));
    check();
  })();

  /* ================= 05 · RATE LIMIT ================= */
  (() => {
    const viz = $('#rl-viz'); if (!viz) return;
    const DESC = {
      token: '<b>Token bucket</b>: the bucket holds 5 tokens and each request spends one. It refills by 1 token per second. Allows short bursts and a steady average.',
      fixed: '<b>Fixed window</b>: at most 5 requests per 10-second window, and the counter resets at the window boundary. Simple, but allows double bursts around the edge.',
      sliding: '<b>Sliding window</b>: at most 5 requests in <i>any</i> 10-second span. Smoother than a fixed window.',
      conc: '<b>Concurrency</b>: at most 2 requests <i>in progress</i> at once (each takes ~2 s). It limits load, not rate. Good for expensive endpoints.',
    };
    const CODE = {
      token: `o.AddTokenBucketLimiter("api", l =>
{
    l.TokenLimit = 5;
    l.TokensPerPeriod = 1;
    l.ReplenishmentPeriod = TimeSpan.FromSeconds(1);
    l.QueueLimit = 0;
});`,
      fixed: `o.AddFixedWindowLimiter("api", l =>
{
    l.PermitLimit = 5;
    l.Window = TimeSpan.FromSeconds(10);
    l.QueueLimit = 0;
});`,
      sliding: `o.AddSlidingWindowLimiter("api", l =>
{
    l.PermitLimit = 5;
    l.Window = TimeSpan.FromSeconds(10);
    l.SegmentsPerWindow = 5;
    l.QueueLimit = 0;
});`,
      conc: `o.AddConcurrencyLimiter("api", l =>
{
    l.PermitLimit = 2;
    l.QueueLimit = 0;
});`,
    };
    const setCode = a => Deck.setCode($('#rl-code'), `builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
${CODE[a].split('\n').map(l => '    ' + l).join('\n')}
});

app.UseRateLimiter();
app.MapGet("/api/products", GetProducts)
   .RequireRateLimiting("api");
// per user/IP: use AddPolicy with RateLimitPartition`, 'cs', '4-' + (3 + CODE[a].split('\n').length));
    let algo = 'token', tokens = 5, last = clock(), log = [], active = [], ok = 0, rej = 0, auto = 0, loop = 0;
    function reset() { tokens = 5; last = clock(); log = []; active = []; ok = 0; rej = 0; $('#rl-log').innerHTML = ''; }
    function refill(now) { tokens = Math.min(5, tokens + (now - last) / 1000); last = now; }
    function request() {
      const now = clock(); let allowed = false, retry = 0;
      if (algo === 'token') { refill(now); if (tokens >= 1) { tokens -= 1; allowed = true; } else retry = Math.ceil((1 - tokens)); }
      if (algo === 'fixed') { const w = Math.floor(now / 10000); const n = log.filter(t => Math.floor(t / 10000) === w).length; allowed = n < 5; retry = Math.ceil((10000 - now % 10000) / 1000); }
      if (algo === 'sliding') { const n = log.filter(t => now - t < 10000).length; allowed = n < 5; if (!allowed) retry = Math.ceil((10000 - (now - log.filter(t => now - t < 10000)[0])) / 1000); }
      if (algo === 'conc') { active = active.filter(t => now - t < 2000); allowed = active.length < 2; if (allowed) active.push(now); retry = 1; }
      if (allowed) { ok++; if (algo !== 'conc') log.push(now); } else rej++;
      const s = document.createElement('span'); s.className = allowed ? 's200' : 's429'; s.textContent = allowed ? '200' : '429'; s.title = allowed ? '' : `Retry-After: ${retry}`;
      const box = $('#rl-log'); box.appendChild(s); while (box.children.length > 48) box.firstChild.remove();
      draw();
    }
    function draw() {
      const now = clock();
      if (algo === 'token') { refill(now); viz.innerHTML = `<div class="tokens">${Array.from({ length: 5 }, (_, i) => `<div class="tok"><i style="--s:${Math.max(0, Math.min(1, tokens - i))}"></i></div>`).join('')}</div><span class="small dim">${tokens.toFixed(1)} / 5 tokens · +1 every second</span>`; }
      if (algo === 'fixed') { const p = (now % 10000) / 10000; const n = log.filter(t => Math.floor(t / 10000) === Math.floor(now / 10000)).length; viz.innerHTML = `<div class="wbar"><i style="width:${p * 100}%"></i></div><span class="small dim">window resets in ${((1 - p) * 10).toFixed(1)} s · used <b>${n} / 5</b></span>`; }
      if (algo === 'sliding') { const rec = log.filter(t => now - t < 10000); viz.innerHTML = `<div class="ticks">${rec.map(t => `<i style="left:${100 - (now - t) / 100}%;background:var(--accent)"></i>`).join('')}</div><span class="small dim">last 10 s → now · <b>${rec.length} / 5</b> in window</span>`; }
      if (algo === 'conc') { active = active.filter(t => now - t < 2000); viz.innerHTML = `<div class="slots">${[0, 1].map(i => { const t = active[i]; return `<div class="slot">${t ? `<i style="width:${(now - t) / 20}%"></i><span>request in progress…</span>` : '<span>free</span>'}</div>`; }).join('')}</div><span class="small dim"><b>${active.length} / 2</b> slots busy</span>`; }
      $('#rl-count').textContent = `✓ ${ok}   ✗ ${rej}`;
    }
    tabs('rl-tabs', 'a', a => { algo = a; reset(); $('#rl-desc').innerHTML = DESC[a]; setCode(a); draw(); });
    on('rl-one', 'click', request);
    on('rl-burst', 'click', () => { for (let i = 0; i < 10; i++) setTimeout(request, i * 60); });
    on('rl-auto', 'click', () => { if (auto) { clearInterval(auto); auto = 0; } else auto = setInterval(request, 700); $('#rl-auto').textContent = '🔁 Steady traffic: ' + (auto ? 'on' : 'off'); });
    $('#rl-desc').innerHTML = DESC.token; setCode('token');
    onSlide('s-ratelimit', () => { clearInterval(loop); loop = setInterval(draw, 100); draw(); }, () => { clearInterval(loop); clearInterval(auto); auto = 0; $('#rl-auto').textContent = '🔁 Steady traffic: off'; });
  })();

  /* ================= 05 · RETRY SIM ================= */
  (() => {
    const cv = $('#retry-canvas'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height, PAD = { l: 90, r: 30, t: 40, b: 70 };
    const SPAN = 10, BK = 100, DOWN = 2.5, CAP = 25, CLIENTS = 100, MAXA = 6;
    let mode = 'imm', raf = 0;
    function simulate() {
      const q = [];
      for (let c = 0; c < CLIENTS; c++) q.push({ t: Math.random() * .3, c, a: 1 });
      const ok = new Array(BK).fill(0), bad = new Array(BK).fill(0);
      let succeeded = 0, gaveUp = 0, total = 0;
      while (q.length) {
        q.sort((x, y) => x.t - y.t);
        const r = q.shift();
        const b = Math.floor(r.t / (SPAN / BK));
        if (b >= BK) { gaveUp++; continue; }
        total++;
        const fail = r.t < DOWN || ok[b] >= CAP;
        if (!fail) { ok[b]++; succeeded++; continue; }
        bad[b]++;
        if (r.a >= MAXA) { gaveUp++; continue; }
        const base = .5 * Math.pow(2, r.a - 1);
        const d = mode === 'imm' ? .1 : mode === 'exp' ? base : base / 2 + Math.random() * base / 2 + Math.random() * .4;
        q.push({ t: r.t + d, c: r.c, a: r.a + 1 });
      }
      return { ok, bad, succeeded, gaveUp, total, peak: Math.max(...ok.map((v, i) => v + bad[i])) };
    }
    function axes(maxY) {
      ctx.clearRect(0, 0, W, H);
      const pw = W - PAD.l - PAD.r, ph = H - PAD.t - PAD.b;
      ctx.fillStyle = 'rgba(248,113,113,.08)'; ctx.fillRect(PAD.l, PAD.t, pw * DOWN / SPAN, ph);
      ctx.fillStyle = '#f87171'; ctx.font = '600 24px JetBrains Mono, monospace'; ctx.fillText('server down', PAD.l + 16, PAD.t + 34);
      const cy = PAD.t + ph - ph * CAP / maxY;
      ctx.strokeStyle = 'rgba(251,191,36,.7)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(PAD.l, cy); ctx.lineTo(W - PAD.r, cy); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#fbbf24'; ctx.fillText('capacity', W - PAD.r - 140, cy - 10);
      ctx.fillStyle = '#5f6680'; ctx.font = '500 22px JetBrains Mono, monospace';
      for (let s = 0; s <= SPAN; s++) { const x = PAD.l + pw * s / SPAN; ctx.fillText(s + 's', x - 12, H - PAD.b + 36); ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fillRect(x, PAD.t, 1, ph); ctx.fillStyle = '#5f6680'; }
      ctx.save(); ctx.translate(30, PAD.t + ph / 2 + 90); ctx.rotate(-Math.PI / 2); ctx.fillText('requests / 100 ms', 0, 0); ctx.restore();
      return { pw, ph };
    }
    function run() {
      cancelAnimationFrame(raf);
      const r = simulate();
      const maxY = Math.max(r.peak, CAP * 1.6) * 1.1;
      const t0 = clock(), DUR = 2200;
      $('#rt-stats').innerHTML = '';
      const frame = now => {
        const p = Math.min(1, (now - t0) / DUR);
        const { pw, ph } = axes(maxY);
        const bw = pw / BK;
        const upto = Math.floor(p * BK);
        for (let i = 0; i < upto; i++) {
          const x = PAD.l + i * bw;
          const ho = ph * r.ok[i] / maxY, hb = ph * r.bad[i] / maxY;
          ctx.fillStyle = '#34d399'; ctx.fillRect(x + 2, PAD.t + ph - ho, bw - 4, ho);
          ctx.fillStyle = '#f87171'; ctx.fillRect(x + 2, PAD.t + ph - ho - hb, bw - 4, hb);
        }
        if (p < 1) raf = requestAnimationFrame(frame);
        else $('#rt-stats').innerHTML = `<span style="color:var(--ok)">✓ ${r.succeeded}/${CLIENTS} clients succeeded</span> · <span style="color:var(--err)">✗ ${r.gaveUp} gave up</span> · ${r.total} total requests · peak ${r.peak}/100 ms`;
      };
      raf = requestAnimationFrame(frame);
    }
    const NOTES = {
      imm: '<b>Immediate:</b> retries every 0.1 s and runs out of tries before the server is back.',
      exp: '<b>Backoff:</b> waits 0.5 → 1 → 2 s and outlasts the outage, but everyone returns at once and overloads it again.',
      jit: '<b>Jitter:</b> adds a random wait, so retries spread out, stay under capacity and nearly all succeed.',
    };
    const note = () => { $('#rt-note').innerHTML = NOTES[mode]; };
    note();
    tabs('rt-tabs', 'm', m => { mode = m; note(); run(); });
    on('rt-run', 'click', run);
    onSlide('s-retry', () => setTimeout(run, 500), () => cancelAnimationFrame(raf));
  })();

  /* ================= 05 · PROBLEM DETAILS ================= */
  (() => {
    if (!$('#pd-json')) return;
    const tid = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
    const P = {
      400: { type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1', title: 'One or more validation errors occurred.', status: 400, instance: '/api/users', errors: { Email: ['The Email field is not a valid e-mail address.'] }, traceId: tid },
      404: { type: 'https://tools.ietf.org/html/rfc9110#section-15.5.5', title: 'Not Found', status: 404, detail: 'Order 9 was not found.', instance: '/api/orders/9', traceId: tid },
      409: { type: 'https://shop.com/problems/email-taken', title: 'Email already registered', status: 409, detail: 'alice@shop.com already has an account.', instance: '/api/users', traceId: tid },
      500: { type: 'https://tools.ietf.org/html/rfc9110#section-15.6.1', title: 'An error occurred while processing your request.', status: 500, instance: '/api/reports', traceId: tid },
    };
    const show = k => { $('#pd-json').innerHTML = Deck.linesHtml(Deck.highlight(`HTTP/1.1 ${k} ${STATUS[k]}\nContent-Type: application/problem+json\n\n${JSON.stringify(P[k], null, 2)}`, 'http')); };
    tabs('pd-tabs', 'k', show);
    show('400');
  })();

  /* ================= 05 · SECURITY ================= */
  (() => {
    const g = $('#sec-cards'); if (!g) return;
    const C = [
      ['#1', 'Not checking ownership', 'You\'re logged in, so you can read <code class="i">/orders/43</code>… even though it\'s someone else\'s.', 'Always check the item belongs to the caller: <code class="i">o.UserId == me</code>.'],
      ['#2', 'Secrets in the frontend', 'API keys in JS bundles or mobile apps.', 'Anything shipped to the browser is public. Keep secrets on the server.'],
      ['#3', 'CORS set to *', 'Allowing every origin “to make the error go away”.', 'Allow only your real frontend URLs.'],
      ['#4', 'Trusting the request body', 'The user sends <code class="i">"isAdmin": true</code> and it gets saved.', 'Use input DTOs that only contain editable fields.'],
      ['#5', 'Leaking errors', 'Stack traces or SQL in error responses.', 'Return ProblemDetails. Keep the details in the logs.'],
      ['#6', 'No rate limits on login', 'Attackers can guess passwords forever.', 'Rate-limit login and other sensitive endpoints.'],
    ];
    g.innerHTML = C.map(([n, t, p, f]) => `<div class="flip"><div class="flip-in"><div class="flip-f"><em>${n} · MISTAKE</em><b>${t}</b><span>${p}</span></div><div class="flip-b"><em>FIX</em><span>${f}</span></div></div></div>`).join('');
    g.addEventListener('click', e => { const c = e.target.closest('.flip'); if (c) c.classList.toggle('on'); });
    onSlide('s-security', () => $$('.flip', g).forEach(c => c.classList.remove('on')));
  })();

  /* ================= 06 · 401 vs 403 GAME ================= */
  (() => {
    if (!$('#game')) return;
    const Q = [
      ['The request has <b>no Authorization header</b> on a protected endpoint.', '401', 'No identity at all → <b>401</b>. The frontend should redirect to login.'],
      ['The token <b>expired 5 minutes ago</b>.', '401', 'An expired token fails authentication → <b>401</b>. Refresh the token and retry.'],
      ['A valid token with role <code>User</code> calls an endpoint that needs <code>Admin</code>.', '403', 'Known user, not enough permission → <b>403</b>. Logging in again won\'t help.'],
      ['The token was made for a <b>different API</b>.', '401', 'The API rejects a token that isn\'t meant for it → <b>401</b>.'],
      ['Carol is in Finance and tries to open <b>HR\'s salary report</b>.', '403', 'Logged in fine, but the policy says no → <b>403</b>.'],
    ];
    let i = 0, res = [];
    function show() {
      $('#game-q').innerHTML = Q[i][0];
      $('#game-why').innerHTML = '';
      $$('#game [data-a]').forEach(b => b.classList.remove('right', 'wrong'));
      $('#game-dots').innerHTML = Q.map((_, k) => `<i class="${res[k] === true ? 'ok' : res[k] === false ? 'bad' : ''} ${k === i ? 'cur' : ''}"></i>`).join('');
      $('#game-q').animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 350 });
    }
    $('#game').addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b || res[i] !== undefined) return;
      const ok = b.dataset.a === Q[i][1]; res[i] = ok;
      b.classList.add(ok ? 'right' : 'wrong');
      if (!ok) $(`#game [data-a="${Q[i][1]}"]`).classList.add('right');
      $('#game-why').innerHTML = (ok ? '✅ ' : '❌ ') + Q[i][2];
      $('#game-dots').innerHTML = Q.map((_, k) => `<i class="${res[k] === true ? 'ok' : res[k] === false ? 'bad' : ''} ${k === i ? 'cur' : ''}"></i>`).join('');
    });
    on('game-next', 'click', () => { i = (i + 1) % Q.length; if (i === 0) res = []; show(); });
    show();
  })();

  /* ================= 06 · PROXY ================= */
  (() => {
    const arena = $('#px-arena'); if (!arena) return;
    const F = makeFlyer(arena);
    const P = [
      ['WebSocket upgrade not forwarded', 'Connection fails or falls back to slow long polling',
        'The WebSocket handshake needs the <code class="i">Upgrade</code> and <code class="i">Connection</code> headers and HTTP/1.1. Many proxies drop them by default, so SignalR quietly falls back to long polling (slow), or fails.',
        ['GET /hub · Upgrade: websocket', '400 / fallback: long polling'],
        ['nginx', `location /hubs/ {
    proxy_pass         http://api;
    proxy_http_version 1.1;
    proxy_set_header   Upgrade    $http_upgrade;
    proxy_set_header   Connection "upgrade";
}
# AWS ALB / Azure App Gateway: WebSockets supported, but enable & check timeouts`]],
      ['Idle timeout kills quiet connections', 'Disconnects every ~60 s when nobody is chatting',
        'Load balancers close connections that look idle: <b>AWS ALB defaults to 60 s</b>, and nginx <code class="i">proxy_read_timeout</code> is 60 s. Users see “reconnecting…” on a schedule.',
        ['… 60 s of silence …', '✕ connection closed by LB'],
        ['cs', `// ASP.NET Core: ping more often than the LB timeout
builder.Services.AddSignalR(o =>
{
    o.KeepAliveInterval     = TimeSpan.FromSeconds(15);
    o.ClientTimeoutInterval = TimeSpan.FromSeconds(30);
});
// nginx:  proxy_read_timeout 3600s;
// ALB:    idle_timeout.timeout_seconds = 300`]],
      ['Many instances, no sticky sessions', 'Negotiate succeeds, then connect → 404 on the other server',
        'SignalR negotiates on instance A, then the next request hits instance B, which has never heard of the connection. And messages sent on A never reach clients connected to B.',
        ['POST /negotiate → A · connect → B', '404 No Connection with that ID'],
        ['cs', `// 1) Sticky sessions (session affinity) at the load balancer
// 2) A backplane so all instances share messages:
builder.Services.AddSignalR()
    .AddStackExchangeRedis("redis:6379");
// …or offload connections entirely:
builder.Services.AddSignalR().AddAzureSignalR();`]],
    ];
    let k = 0;
    const wires = [$('#px-w1'), $('#px-w2')];
    function select(i) {
      k = i; F.reset();
      $$('.prob', $('#px-probs')).forEach((p, j) => p.classList.toggle('on', j === i));
      $('#px-desc').innerHTML = P[i][2];
      $('#px-mid').className = 'px-mid';
      $('#px-x').classList.remove('on');
      wires.forEach(w => w.style.background = 'var(--line2)');
      Deck.setCode($('#px-code'), '# 🔧 click “Apply the fix” to reveal', 'nginx');
    }
    $('#px-probs').innerHTML = P.map(([t, s], i) => `<div class="prob" data-i="${i}"><b>${i + 1}. ${t}</b><small>${s}</small></div>`).join('');
    $('#px-probs').addEventListener('click', e => { const p = e.target.closest('.prob'); if (p) select(+p.dataset.i); });
    const W = () => arena.clientWidth;
    on('px-break', 'click', () => {
      F.reset(); $('#px-mid').className = 'px-mid'; $('#px-x').classList.remove('on');
      wires.forEach(w => w.style.background = 'var(--line2)');
      F.fly(270, W() / 2 - 140, 40, P[k][3][0], 'warn', 1100).then(ok => {
        if (!ok) return;
        $('#px-mid').className = 'px-mid broken'; $('#px-x').classList.add('on');
        F.fly(W() / 2 - 140, 270, 150, P[k][3][1], 'err below', 1100);
      });
    });
    on('px-fix', 'click', () => {
      F.reset(); $('#px-x').classList.remove('on'); $('#px-mid').className = 'px-mid fixed';
      wires.forEach(w => w.style.background = 'var(--ok)');
      const [lang, code] = P[k][4]; Deck.setCode($('#px-code'), code, lang);
      F.fly(270, W() - 270, 40, 'connected ✓', 'ok', 1400).then(ok => ok && F.fly(W() - 270, 270, 150, 'live events ⇄', 'ok below', 1400));
    });
    select(0);
    onSlide('s-proxy', () => select(k), () => F.reset());
  })();
} };
window.Demos.init();
