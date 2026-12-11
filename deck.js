/* =========================================================
   Slide engine: navigation, fragments, code highlighting,
   overview, notes, laser pointer.
   ========================================================= */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const SECTIONS = {
    intro:  { label: 'BW-03 · APIs & Communication Protocols', color: 'var(--blue)' },
    comm:   { label: '01 · Ways to communicate', color: 'var(--cyan)' },
    rest:   { label: '02 · REST APIs with ASP.NET Core', color: 'var(--violet)' },
    styles: { label: '03 · Other API styles', color: 'var(--amber)' },
    auth:   { label: '04 · Login & permissions', color: 'var(--rose)' },
    safe:   { label: '05 · Keeping APIs safe & stable', color: 'var(--green)' },
    job:    { label: '06 · How this shows up in your job', color: 'var(--blue)' },
  };

  /* ---------------- syntax highlighter ---------------- */
  const KW = new Set(('public private protected internal class record struct interface enum void var new return async await ' +
    'static readonly const if else for foreach in while using namespace get set init true false null this base override ' +
    'virtual abstract sealed throw try catch finally typeof is not as where let function import export default type extends ' +
    'implements string int bool double decimal long object yield service rpc returns stream message syntax package option ' +
    'repeated location listen proxy_pass server def self None True False from const await nameof').split(' '));
  const RE_SLASH = /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\\n]|\\.)*`)|(\b\d[\d_]*(?:\.\d+)?\b)|([A-Za-z_$@][\w$]*)|(\n)|([ \t]+)|([\s\S])/g;
  const RE_HASH = /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\\n]|\\.)*`)|(\b\d[\d_]*(?:\.\d+)?\b)|([A-Za-z_$@][\w$]*)|(\n)|([ \t]+)|([\s\S])/g;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const span = (c, t) => `<span class="t-${c}">${esc(t)}</span>`;

  function dedent(src) {
    const lines = src.replace(/\t/g, '    ').split('\n');
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    const ind = Math.min(...lines.filter(l => l.trim()).map(l => l.match(/^ */)[0].length));
    return lines.map(l => l.slice(ind)).join('\n');
  }

  function highlightHttp(src) {
    return src.split('\n').map((l, i) => {
      let m;
      if ((m = l.match(/^(GET|POST|PUT|PATCH|DELETE|HTTP\/[\d.]+)(\s+)(.*)$/))) return `<span class="t-verb">${esc(m[1])}</span>${m[2]}${esc(m[3])}`;
      if ((m = l.match(/^([A-Za-z-]+):(\s*)(.*)$/)) && !l.trim().startsWith('{')) return `${span('key', m[1])}:${m[2]}${span('str', m[3])}`;
      return highlight(l, 'json')[0];
    });
  }

  function highlight(src, lang = 'cs') {
    if (lang === 'http') return highlightHttp(src);
    if (lang === 'plain') return src.split('\n').map(esc);
    const re = /^(py|nginx|bash|sh|yaml)$/.test(lang) ? RE_HASH : RE_SLASH;
    re.lastIndex = 0;
    const toks = [];
    let m;
    while ((m = re.exec(src))) toks.push(m);
    const lines = [];
    let line = '', lastSig = '';
    const nextSig = i => { for (let j = i + 1; j < toks.length; j++) { if (!toks[j][6] && !toks[j][5]) return toks[j][0]; } return ''; };
    toks.forEach((t, i) => {
      const [txt, com, str, num, word, nl, sp] = t;
      if (nl) { lines.push(line); line = ''; return; }
      if (sp) { line += txt; return; }
      if (com) line += span('com', txt);
      else if (str) line += span(nextSig(i) === ':' && /^(json|ts|js)$/.test(lang) ? 'key' : 'str', txt);
      else if (num) line += span('num', txt);
      else if (word) {
        if (KW.has(word)) line += span('kw', txt);
        else if (lastSig === '[' && /^[A-Z]/.test(word) && lang === 'cs') line += span('attr', txt);
        else if (nextSig(i) === '(') line += span('fn', txt);
        else if (/^[A-Z]/.test(word) && lang !== 'json') line += span('ty', txt);
        else line += esc(txt);
      } else line += esc(txt);
      lastSig = txt;
    });
    lines.push(line);
    return lines;
  }
  const linesHtml = lines => lines.map(l => `<span class="ln">${l || ' '}</span>`).join('');

  function parseLines(spec) {
    const s = new Set();
    String(spec || '').split(',').forEach(p => {
      const [a, b] = p.split('-').map(Number);
      if (!a) return;
      for (let i = a; i <= (b || a); i++) s.add(i);
    });
    return s;
  }
  function setLines(pre, spec) {
    if (!pre) return;
    const s = parseLines(spec);
    pre.classList.toggle('has-hl', s.size > 0);
    $$('.ln', pre).forEach((l, i) => l.classList.toggle('hi', s.has(i + 1)));
    const first = $$('.ln.hi', pre)[0];
    if (first && pre.scrollHeight > pre.clientHeight) pre.scrollTo({ top: first.offsetTop - 40, behavior: 'smooth' });
  }
  function renderCode(el) {
    const lang = el.dataset.lang || 'cs';
    const pre = document.createElement('pre');
    pre.className = 'code ' + (el.dataset.class || '');
    if (el.id) pre.id = el.id;
    if (el.dataset.title) pre.dataset.title = el.dataset.title;
    if (el.getAttribute('style')) pre.setAttribute('style', el.getAttribute('style'));
    pre.innerHTML = linesHtml(highlight(dedent(el.textContent), lang));
    pre.dataset.base = el.dataset.hl || '';
    el.replaceWith(pre);
    if (pre.dataset.base) setLines(pre, pre.dataset.base);
    return pre;
  }
  function setCode(pre, src, lang = 'cs', hl = '') {
    pre.innerHTML = linesHtml(highlight(dedent(src), lang));
    pre.dataset.base = hl;
    setLines(pre, hl);
  }
  $$('script[type="text/x-code"]').forEach(renderCode);

  window.Deck = { highlight, linesHtml, setLines, setCode, esc, dedent };

  /* ---------------- navigation ---------------- */
  const stage = $('#stage');
  const slides = $$('.slide', stage);
  let cur = -1;
  const total = slides.length;

  slides.forEach(s => $$('.st', s).forEach(c => Array.from(c.children).forEach((ch, k) => ch.style.setProperty('--i', k))));
  // Untouched copy of every slide, taken before demos.js wires anything up. Used by R (reset).
  const pristine = slides.map(s => s.innerHTML);

  function fit() {
    const s = Math.min(innerWidth / 1600, innerHeight / 900);
    window.deckScale = s;
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  }
  addEventListener('resize', fit);
  fit();

  const frags = s => $$('.f', s);
  function applyCodeFrag(slide, codeId) {
    const pre = document.getElementById(codeId);
    if (!pre) return;
    const on = frags(slide).filter(f => f.classList.contains('on') && f.dataset.code === codeId);
    setLines(pre, on.length ? on[on.length - 1].dataset.lines : pre.dataset.base);
  }
  function showFrag(f, slide) {
    f.classList.add('on');
    if (f.dataset.code) applyCodeFrag(slide, f.dataset.code);
    slide.dispatchEvent(new CustomEvent('frag', { detail: { el: f, on: true } }));
  }
  function hideFrag(f, slide) {
    f.classList.remove('on');
    if (f.dataset.code) applyCodeFrag(slide, f.dataset.code);
    slide.dispatchEvent(new CustomEvent('frag', { detail: { el: f, on: false } }));
  }

  function go(i, back = false) {
    i = Math.max(0, Math.min(total - 1, i));
    const changed = i !== cur;
    if (changed && cur >= 0) slides[cur].dispatchEvent(new Event('leave'));
    cur = i;
    slides.forEach((s, k) => {
      s.classList.toggle('active', k === i);
      s.classList.toggle('past', k < i);
      s.inert = k !== i;
    });
    const s = slides[i];
    if (changed) {
      frags(s).forEach(f => f.classList.toggle('on', back));
      $$('pre.code', s).forEach(p => setLines(p, p.dataset.base));
      if (back) new Set(frags(s).map(f => f.dataset.code).filter(Boolean)).forEach(id => applyCodeFrag(s, id));
      s.classList.remove('anim'); void s.offsetWidth; s.classList.add('anim');
    }
    const sec = SECTIONS[s.dataset.s] || SECTIONS.intro;
    document.body.dataset.s = s.dataset.s || 'intro';
    $('#hud-sec').textContent = sec.label;
    $('#count').textContent = `${i + 1} / ${total}`;
    $('#prog').style.width = (i / (total - 1) * 100) + '%';
    $('#notes').innerHTML = ($('.notes', s) || { innerHTML: '<em>No notes for this slide.</em>' }).innerHTML;
    history.replaceState(null, '', '#' + (i + 1));
    $$('.ov-item').forEach(b => b.classList.toggle('cur', +b.dataset.i === i));
    if (changed) s.dispatchEvent(new Event('enter'));
  }
  function next() {
    const s = slides[cur];
    const hidden = frags(s).filter(f => !f.classList.contains('on'));
    if (hidden.length) return showFrag(hidden[0], s);
    if (cur < total - 1) go(cur + 1);
  }
  function prev() {
    const s = slides[cur];
    const shown = frags(s).filter(f => f.classList.contains('on'));
    if (shown.length) return hideFrag(shown[shown.length - 1], s);
    if (cur > 0) go(cur - 1, true);
  }
  // R: put every demo back to its starting state and replay the current slide from its first step.
  let toastT = 0;
  function reset() {
    slides[cur].dispatchEvent(new Event('leave'));
    slides.forEach((s, k) => { s.innerHTML = pristine[k]; });
    window.Demos?.init();
    const i = cur; cur = -1; go(i);
    const t = $('#toast');
    t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1200);
  }
  window.Deck.go = go;
  window.Deck.reset = reset;
  window.Deck.goId = id => { const k = slides.findIndex(s => s.id === id); if (k >= 0) go(k); };
  window.Deck.current = () => slides[cur];

  /* ---------------- overview ---------------- */
  const ov = $('#overview .ov-inner');
  const groups = {};
  slides.forEach((s, k) => { (groups[s.dataset.s || 'intro'] ||= []).push([k, s.dataset.title || s.id]); });
  ov.innerHTML = Object.entries(groups).map(([key, items]) => {
    const sec = SECTIONS[key] || SECTIONS.intro;
    return `<div class="ov-sec" style="--c:${sec.color}"><h4>${esc(sec.label)}</h4>` +
      items.map(([k, t]) => `<button class="ov-item" data-i="${k}"><span>${String(k + 1).padStart(2, '0')}</span>${esc(t)}</button>`).join('') + '</div>';
  }).join('');
  ov.addEventListener('click', e => { const b = e.target.closest('.ov-item'); if (b) { go(+b.dataset.i); toggle('#overview', false); } });

  function toggle(sel, force) { const el = $(sel); el.classList.toggle('on', force); }
  const anyOverlay = () => $$('.overlay.on').length > 0;

  /* ---------------- input ---------------- */
  addEventListener('keydown', e => {
    const t = e.target;
    if (t.closest && t.closest('input, textarea, select, [contenteditable]')) { if (e.key === 'Escape') t.blur(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    let handled = true;
    if (k === 'Escape') { $$('.overlay').forEach(o => o.classList.remove('on')); $('#black').classList.remove('on'); }
    else if (anyOverlay() && k !== 'o' && k !== 'O' && k !== '?') handled = false;
    else if (['ArrowRight', 'PageDown', ' ', 'ArrowDown', 'Enter'].includes(k)) next();
    else if (['ArrowLeft', 'PageUp', 'ArrowUp', 'Backspace'].includes(k)) prev();
    else if (k === 'Home') go(0);
    else if (k === 'End') go(total - 1);
    else if (k === 'o' || k === 'O') toggle('#overview');
    else if (k === '?') toggle('#help');
    else if (k === 'n' || k === 'N') $('#notes').classList.toggle('on');
    else if (k === 'r' || k === 'R') reset();
    else if (k === 'p' || k === 'P') slides[cur].dispatchEvent(new Event('togglepause'));
    else if (k === 'l' || k === 'L') document.body.classList.toggle('laser');
    else if (k === 'b' || k === 'B' || k === '.') $('#black').classList.toggle('on');
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }
    else handled = false;
    if (handled) e.preventDefault();
  });

  document.addEventListener('click', e => {
    const g = e.target.closest('[data-goto]');
    if (g) window.Deck.goId(g.dataset.goto);
    const b = e.target.closest('button');
    if (b && !b.closest('.overlay')) setTimeout(() => b.blur(), 0);
    if (e.target.classList.contains('overlay')) e.target.classList.remove('on');
  });
  $('#nav-prev').onclick = prev;
  $('#nav-next').onclick = next;
  $('#nav-ov').onclick = () => toggle('#overview');
  $('#nav-help').onclick = () => toggle('#help');
  $('#nav-notes').onclick = () => $('#notes').classList.toggle('on');
  $('#black').onclick = () => $('#black').classList.remove('on');

  const laser = $('#laser');
  addEventListener('mousemove', e => { if (document.body.classList.contains('laser')) { laser.style.left = e.clientX + 'px'; laser.style.top = e.clientY + 'px'; } });

  let tx = null;
  addEventListener('touchstart', e => { tx = e.target.closest('input,textarea,select,button,.arena') ? null : e.touches[0].clientX; }, { passive: true });
  addEventListener('touchend', e => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 60) (dx < 0 ? next : prev)(); tx = null; });

  addEventListener('DOMContentLoaded', () => {
    const h = parseInt(location.hash.slice(1), 10);
    go(isNaN(h) ? 0 : h - 1);
  });
})();
