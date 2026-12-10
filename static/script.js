/* ==========================================================================
   CineMatch – script.js
   1 Helpers & poster builder   2 Theme / menu / toasts / ripple / reveal
   3 Auto-complete              4 Tabs
   5 Similar movies (tab 1)     6 For a viewer (tab 2)     7 Build my taste (tab 3)
   8 Browse                     9 How it works (metrics)  10 Hero wall + boot
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- 1. HELPERS & POSTER BUILDER ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = document.documentElement;
  const state = { meta: null, simMovie: null, method: 'hybrid', genre: 'All', sort: 'popular', taste: {}, tastePool: [], charts: {} };

  async function api(url, opts) {
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  const GENRE = {
    Action: [8, 'bi-lightning-charge-fill'], Adventure: [28, 'bi-compass-fill'], Animation: [285, 'bi-emoji-smile-fill'], Biography: [30, 'bi-person-lines-fill'],
    Comedy: [42, 'bi-emoji-laughing-fill'], Crime: [345, 'bi-incognito'], Documentary: [170, 'bi-camera-reels-fill'], Drama: [215, 'bi-mask'],
    Family: [150, 'bi-house-heart-fill'], Fantasy: [268, 'bi-magic'], History: [25, 'bi-hourglass-split'], Horror: [355, 'bi-moon-stars-fill'],
    Music: [320, 'bi-music-note-beamed'], Musical: [320, 'bi-music-note-list'], Mystery: [250, 'bi-search'], Romance: [335, 'bi-heart-fill'],
    'Sci-Fi': [190, 'bi-rocket-takeoff-fill'], Sport: [120, 'bi-trophy-fill'], Thriller: [225, 'bi-eye-fill'], War: [95, 'bi-shield-fill'], Western: [20, 'bi-sun-fill'],
  };
  const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  function art(m) {
    const [hue, icon] = GENRE[(m.genres || [])[0]] || [210, 'bi-film'];
    const h = (hue + (hash(m.title) % 24) - 12 + 360) % 360, ang = 120 + (hash(m.title) % 90);
    return { style: `background: linear-gradient(${ang}deg, hsl(${h} 72% 36%), hsl(${(h + 38) % 360} 70% 14%));`, icon };
  }
  const stars = (v) => '★'.repeat(Math.round(v)) + '☆'.repeat(5 - Math.round(v));

  function poster(m, opts = {}, i = 0) {
    const a = art(m), el = document.createElement('article');
    el.className = 'poster'; el.style.animationDelay = `${Math.min(i, 14) * 45}ms`; el.dataset.id = m.movieId;
    let extra = '';
    if (m.score != null) extra = `<div class="match"><div class="bar"><i data-w="${clamp(m.score, 0, 100)}"></i></div><small>${m.score}% match</small></div>`;
    else if (m.predicted != null) extra = `<div class="p-rating"><i class="bi bi-stars"></i> ${m.predicted.toFixed(1)} <span>predicted</span></div>`;
    else if (m.rating != null) extra = `<div class="p-rating">${stars(m.rating)} <span>${m.rating}</span></div>`;
    else extra = `<div class="p-rating"><i class="bi bi-star-fill"></i> ${m.avg_rating.toFixed(1)} <span>· ${m.n_ratings.toLocaleString()} ratings</span></div>`;
    el.innerHTML = `
      <div class="p-art" style="${a.style}">
        <i class="bi ${a.icon} p-icon"></i><span class="p-year">${m.year || ''}</span>
        <div class="p-title">${esc(m.title)}</div>
        ${opts.rate ? '' : '<div class="p-hover"><div><i class="bi bi-collection-play-fill"></i>More like this</div></div>'}
      </div>
      <div class="p-meta"><h4>${esc(m.title)}</h4><small>${esc((m.genres || []).slice(0, 3).join(' · '))}</small>${extra}
        ${opts.rate ? '<div class="stars">' + [1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-label="${n} stars">★</button>`).join('') + '</div>' : ''}</div>`;
    if (!opts.rate) el.addEventListener('click', () => pickMovie(m));
    return el;
  }
  function fill(grid, list, opts) {
    grid.innerHTML = '';
    list.forEach((m, i) => grid.appendChild(poster(m, opts, i)));
    requestAnimationFrame(() => $$('.bar i[data-w]', grid).forEach((b) => (b.style.width = b.dataset.w + '%')));
  }
  const miniArt = (m) => `style="${art(m).style}"`;

  /* ---------- 2. THEME / MENU / TOASTS / RIPPLE / REVEAL ---------- */
  $('#themeToggle').addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme-cm', next); } catch (e) { /* blocked */ }
    recolourCharts();
  });
  $('#menuBtn').addEventListener('click', () => $('#mobileMenu').classList.toggle('open'));
  $$('#mobileMenu a').forEach((a) => a.addEventListener('click', () => $('#mobileMenu').classList.remove('open')));

  function toast(msg, type = 'info') {
    const ic = { success: 'bi-check-circle-fill', error: 'bi-x-octagon-fill', info: 'bi-info-circle-fill' };
    const el = document.createElement('div'); el.className = `toast-x ${type}`;
    el.innerHTML = `<i class="bi ${ic[type]}"></i><div></div>`; el.lastElementChild.textContent = msg;
    $('#toastStack').appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 3600);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.ripple'); if (!b) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height), w = document.createElement('span'); w.className = 'rw';
    Object.assign(w.style, { width: d + 'px', height: d + 'px', left: e.clientX - r.left - d / 2 + 'px', top: e.clientY - r.top - d / 2 + 'px' });
    b.appendChild(w); setTimeout(() => w.remove(), 650);
  });
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: .08 });
  $$('.reveal').forEach((el) => io.observe(el));
  const secs = $$('main section[id]');
  addEventListener('scroll', () => {
    $('#navbar').classList.toggle('scrolled', scrollY > 10);
    const y = scrollY + 160; let cur = secs[0].id; secs.forEach((s) => { if (s.offsetTop <= y) cur = s.id; });
    $$('#navLinks a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + cur));
  }, { passive: true });
  $('#year').textContent = new Date().getFullYear();
  function countTo(el, target, dur = 1500) {
    const t0 = performance.now();
    const tick = (now) => { const p = clamp((now - t0) / dur, 0, 1); el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString(); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  const busy = (btn, on) => btn.classList.toggle('loading', on);

  /* ---------- 3. AUTO-COMPLETE ---------- */
  function autocomplete(input, list, onPick) {
    let timer, items = [], idx = -1;
    const close = () => { list.hidden = true; idx = -1; };
    const render = () => {
      list.innerHTML = items.length ? '' : '<li class="none">No movies found</li>';
      items.forEach((m, i) => {
        const li = document.createElement('li'); if (i === idx) li.className = 'on';
        li.innerHTML = `<span class="mini" ${miniArt(m)}></span><div><b>${esc(m.title)}</b><small>${m.year} · ${esc(m.genres.slice(0, 3).join(', '))}</small></div>`;
        li.addEventListener('mousedown', (e) => { e.preventDefault(); pick(m); });
        list.appendChild(li);
      });
      list.hidden = false;
    };
    const pick = (m) => { input.value = m.title; close(); onPick(m); };
    input.addEventListener('input', () => {
      clearTimeout(timer); const q = input.value.trim();
      if (!q) return close();
      timer = setTimeout(async () => { try { items = await api('/api/search?q=' + encodeURIComponent(q)); idx = -1; render(); } catch (e) { close(); } }, 180);
    });
    input.addEventListener('keydown', (e) => {
      if (list.hidden) return;
      if (e.key === 'ArrowDown') { idx = Math.min(idx + 1, items.length - 1); render(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { idx = Math.max(idx - 1, 0); render(); e.preventDefault(); }
      else if (e.key === 'Enter' && items.length) { pick(items[Math.max(idx, 0)]); e.preventDefault(); }
      else if (e.key === 'Escape') close();
    });
    input.addEventListener('blur', () => setTimeout(close, 120));
    return { first: async () => { const q = input.value.trim(); if (!q) return null; const r = await api('/api/search?q=' + encodeURIComponent(q)); return r[0] || null; } };
  }

  /* ---------- 4. TABS ---------- */
  function openTab(name) {
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    $$('.panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + name));
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => openTab(t.dataset.tab)));

  /* ---------- 5. SIMILAR MOVIES ---------- */
  const simAC = autocomplete($('#simSearch'), $('#simSuggest'), (m) => pickMovie(m, false));
  const heroAC = autocomplete($('#heroSearch'), $('#heroSuggest'), (m) => pickMovie(m, true));

  function pickMovie(m, scroll = true) {
    state.simMovie = m; openTab('similar'); $('#simSearch').value = m.title;
    if (scroll) $('#recommend').scrollIntoView({ behavior: 'smooth' });
    loadSimilar();
  }
  $$('#methodSeg button').forEach((b) => b.addEventListener('click', () => {
    state.method = b.dataset.method; $$('#methodSeg button').forEach((x) => x.classList.toggle('active', x === b));
    if (state.simMovie) loadSimilar();
  }));
  const METHOD_TEXT = { content: 'Ranked by genre & era similarity (TF-IDF + cosine)', collaborative: 'Ranked by what the same viewers liked (score relative to the best match)', hybrid: 'Blend: 45% content + 55% collaborative' };

  async function loadSimilar() {
    try {
      const d = await api(`/api/similar?movie_id=${state.simMovie.movieId}&method=${state.method}&n=12`);
      const s = $('#simSelected'), m = d.movie; s.hidden = false;
      s.innerHTML = `<span class="mini" ${miniArt(m)}></span><div><small>Because you picked</small><h3>${esc(m.title)} <small>(${m.year})</small></h3><small>${esc(m.genres.join(' · '))}</small></div><div class="lbl">${METHOD_TEXT[d.method]}</div>`;
      $('#simEmpty').hidden = true; $('#simOut').hidden = false;
      fill($('#simGrid'), d.results);
      $('#simMs').textContent = `${d.ms} ms`;
      drawBar('simChart', d.results.slice(0, 8).map((r) => r.title), d.results.slice(0, 8).map((r) => r.score), 'Match %');
    } catch (e) { toast(e.message, 'error'); }
  }
  $('#heroGo').addEventListener('click', async () => {
    const m = await heroAC.first();
    if (m) pickMovie(m, true); else toast('Type a movie name first (e.g. Inception).', 'info');
  });
  $('#heroSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter' && $('#heroSuggest').hidden) $('#heroGo').click(); });
  $$('[data-quick]').forEach((b) => b.addEventListener('click', async () => {
    $('#heroSearch').value = b.dataset.quick; const m = await heroAC.first(); if (m) pickMovie(m, true);
  }));

  /* ---------- 6. FOR A VIEWER ---------- */
  async function loadUser(id) {
    const btn = $('#userGo'); $('#userErr').textContent = '';
    if (!/^\\d+$/.test(String(id))) { $('#userErr').textContent = 'Enter a viewer number, e.g. 42.'; return; }
    busy(btn, true);
    try {
      const d = await api('/api/user/' + id);
      $('#userEmpty').hidden = true; $('#userOut').hidden = false;
      $('#pfName').textContent = 'Viewer #' + d.userId;
      $('#pfSub').textContent = `${d.n_ratings} movies rated · average rating ${d.avg_rating} ★`;
      fill($('#userLiked'), d.liked); fill($('#userGrid'), d.recommendations);
      drawDoughnut('genreChart', d.genre_counts.map((g) => g[0]), d.genre_counts.map((g) => g[1]));
      toast(`Recommendations ready in ${d.ms} ms`, 'success');
    } catch (e) { $('#userErr').textContent = e.message; }
    finally { busy(btn, false); }
  }
  $('#userGo').addEventListener('click', () => loadUser($('#userId').value.trim()));
  $('#userId').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadUser($('#userId').value.trim()); });
  $('#userId').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\\D/g, ''); });
  $('#userRandom').addEventListener('click', async () => { const r = await api('/api/random-user'); $('#userId').value = r.userId; loadUser(r.userId); });

  /* ---------- 7. BUILD MY TASTE ---------- */
  async function loadTastePool() {
    const all = await api('/api/popular?sort=popular&limit=60');
    state.tastePool = all.sort(() => Math.random() - .5);
    showTasteBatch();
  }
  function showTasteBatch() {
    const keep = Object.keys(state.taste).map(Number);
    const rated = state.tastePool.filter((m) => keep.includes(m.movieId));
    const fresh = state.tastePool.filter((m) => !keep.includes(m.movieId)).slice(0, Math.max(12 - rated.length, 0));
    state.tastePool = [...state.tastePool.filter((m) => !fresh.includes(m)), ...fresh];
    const grid = $('#tasteGrid'); grid.innerHTML = '';
    [...rated, ...fresh].forEach((m, i) => {
      const el = poster(m, { rate: true }, i); grid.appendChild(el);
      const set = (n) => { $$('.stars button', el).forEach((b) => b.classList.toggle('on', +b.dataset.n <= n)); el.classList.toggle('rated', n > 0); };
      if (state.taste[m.movieId]) set(state.taste[m.movieId]);
      $$('.stars button', el).forEach((b) => b.addEventListener('click', () => {
        const n = +b.dataset.n; if (state.taste[m.movieId] === n) { delete state.taste[m.movieId]; set(0); } else { state.taste[m.movieId] = n; set(n); }
        updateTasteCount();
      }));
    });
  }
  function updateTasteCount() {
    const n = Object.keys(state.taste).length;
    $('#tasteCount').textContent = `${n} rated`; $('#tasteGo').disabled = n < 3;
  }
  $('#tasteShuffle').addEventListener('click', showTasteBatch);
  $('#tasteGo').addEventListener('click', async () => {
    const btn = $('#tasteGo'); busy(btn, true);
    try {
      const ratings = Object.entries(state.taste).map(([id, r]) => ({ movie_id: +id, rating: r }));
      const d = await api('/api/taste', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ratings }) });
      $('#tasteOut').hidden = false; fill($('#tasteResults'), d.recommendations);
      $('#tasteOut').scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast(`Built your taste profile from ${d.n_rated} ratings`, 'success');
    } catch (e) { toast(e.message, 'error'); } finally { busy(btn, false); }
  });

  /* ---------- 8. BROWSE ---------- */
  async function loadTrending() {
    try { fill($('#trendGrid'), await api(`/api/popular?genre=${encodeURIComponent(state.genre)}&sort=${state.sort}&limit=18`)); } catch (e) { toast(e.message, 'error'); }
  }
  function buildChips(genres) {
    const box = $('#genreChips'); box.innerHTML = '';
    ['All', ...genres].forEach((g) => {
      const b = document.createElement('button'); b.textContent = g; if (g === 'All') b.className = 'active';
      b.addEventListener('click', () => { state.genre = g; $$('button', box).forEach((x) => x.classList.toggle('active', x === b)); loadTrending(); });
      box.appendChild(b);
    });
  }
  $$('#sortSeg button').forEach((b) => b.addEventListener('click', () => { state.sort = b.dataset.sort; $$('#sortSeg button').forEach((x) => x.classList.toggle('active', x === b)); loadTrending(); }));

  /* ---------- 9. CHARTS ---------- */
  const pal = () => { const d = root.getAttribute('data-theme') === 'dark'; return { text: d ? '#a09fb3' : '#66657a', grid: d ? 'rgba(255,255,255,.08)' : 'rgba(20,20,40,.1)', card: d ? '#161622' : '#ffffff' }; };
  function drawBar(id, labels, data, label) {
    const c = pal(); if (state.charts[id]) state.charts[id].destroy();
    state.charts[id] = new Chart($('#' + id), { type: 'bar',
      data: { labels, datasets: [{ label, data, borderRadius: 8, barThickness: 18, backgroundColor: data.map((_, i) => (i % 2 ? '#e11d48' : '#ffb020')) }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, max: 100, ticks: { color: c.text, callback: (v) => v + '%' }, grid: { color: c.grid } }, y: { ticks: { color: c.text }, grid: { display: false } } } } });
  }
  function drawDoughnut(id, labels, data) {
    const c = pal(); if (state.charts[id]) state.charts[id].destroy();
    state.charts[id] = new Chart($('#' + id), { type: 'doughnut',
      data: { labels, datasets: [{ data, backgroundColor: ['#e11d48', '#ffb020', '#8b5cf6', '#22d3ee', '#34d399', '#f472b6'], borderColor: c.card, borderWidth: 3 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'right', labels: { color: c.text, boxWidth: 10, usePointStyle: true, font: { size: 11 } } } } } });
  }
  function drawMetrics(rmse) {
    const c = pal(), names = Object.keys(rmse), vals = Object.values(rmse), best = Math.min(...vals);
    if (state.charts.metricChart) state.charts.metricChart.destroy();
    state.charts.metricChart = new Chart($('#metricChart'), { type: 'bar',
      data: { labels: names, datasets: [{ data: vals, borderRadius: 10, backgroundColor: vals.map((v) => (v === best ? '#ffb020' : '#e11d48')) }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { color: c.text }, grid: { color: c.grid }, title: { display: true, text: 'RMSE (stars)', color: c.text } }, x: { ticks: { color: c.text, font: { size: 10 } }, grid: { display: false } } } } });
    $('#metricBody').innerHTML = names.map((n, i) => `<tr class="${vals[i] === best ? 'best' : ''}"><td>${esc(n)}</td><td class="r">${vals[i].toFixed(3)}</td></tr>`).join('');
  }
  function recolourCharts() {
    const c = pal();
    Object.entries(state.charts).forEach(([id, ch]) => {
      const o = ch.options, sc = o.scales || {};
      Object.values(sc).forEach((s) => { if (s.ticks) s.ticks.color = c.text; if (s.grid && s.grid.display !== false) s.grid.color = c.grid; if (s.title) s.title.color = c.text; });
      if (o.plugins.legend && o.plugins.legend.labels) o.plugins.legend.labels.color = c.text;
      if (id === 'genreChart') ch.data.datasets[0].borderColor = c.card; ch.update();
    });
  }

  /* ---------- 10. HERO WALL + BOOT ---------- */
  async function buildWall() {
    const list = await api('/api/popular?sort=top&limit=45');
    $$('#posterWall .col').forEach((col, k) => {
      const part = list.filter((_, i) => i % 3 === k);
      col.innerHTML = [...part, ...part].map((m) => `<div class="tile" ${miniArt(m)}><span>${esc(m.title)}</span></div>`).join('');
    });
  }
  async function boot() {
    try {
      const meta = state.meta = await api('/api/meta');
      countTo($('#stMovies'), meta.n_movies); countTo($('#stUsers'), meta.n_users); countTo($('#stRatings'), meta.n_ratings);
      const r = meta.metrics.rmse; $('#stRmse').textContent = r['Matrix factorisation (ALS)'].toFixed(2);
      $('#userId').placeholder = `Viewer ID (1 – ${meta.n_users})`;
      buildChips(meta.genres); drawMetrics(r);
      await Promise.all([buildWall(), loadTrending(), loadTastePool()]);
    } catch (e) {
      toast('Could not reach the Flask backend. Run "python app.py" and refresh.', 'error');
    }
  }
  boot();
})();
