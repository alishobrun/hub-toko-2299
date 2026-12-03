/* Basecamp 2299 — aplikasi web (tanpa framework). */
(function () {
  'use strict';

  var CFG = window.HUB_CONFIG || {};
  var APP = CFG.APP_NAME || ('Basecamp ' + (CFG.STORE || ''));

  // append/replaceChildren bawaan browser menulis null sebagai teks "null"; abaikan null/false
  ['append', 'replaceChildren'].forEach(function (m) {
    var orig = Element.prototype[m];
    Element.prototype[m] = function () {
      var args = [];
      (function flat(a) { for (var i = 0; i < a.length; i++) { var x = a[i]; if (Array.isArray(x)) flat(x); else if (x != null && x !== false) args.push(x); } })(arguments);
      return orig.apply(this, args);
    };
  });
  var S = { notif: null, badges: { admin: 0, request: 0, tukar: 0 }, token: null, user: null, menunggu: 0, mode: 'bruto', fmt: 'penuh', mon: null, jadwal: null, info: null };

  /* ---------- util ---------- */
  var store = {
    get: function (k) { try { return localStorage.getItem('hub2299.' + k); } catch (e) { return null; } },
    set: function (k, v) { try { v == null ? localStorage.removeItem('hub2299.' + k) : localStorage.setItem('hub2299.' + k, v); } catch (e) {} }
  };
  S.token = store.get('token');
  /* tema: auto (ikuti HP) / terang / gelap */
  function terapkanTema() {
    var t = store.get('tema'), gelap = t === 'gelap' || (t !== 'terang' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', gelap ? 'dark' : 'light');
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', gelap ? '#0B1220' : '#E4E8EF');
  }
  terapkanTema();
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', terapkanTema); } catch (e) {}
  try { S.user = JSON.parse(store.get('user') || 'null'); } catch (e) { S.user = null; }
  S.mode = store.get('mode') === 'netto' ? 'netto' : 'bruto';
  S.fmt = store.get('fmt') === 'ringkas' ? 'ringkas' : 'penuh';

  function el(tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v; // hanya untuk ikon SVG statis
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function add(parent, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(parent, x); }); return; }
    parent.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  function $(s, r) { return (r || document).querySelector(s); }

  var nf = new Intl.NumberFormat('id-ID');
  function fNum(v) { return v == null || isNaN(v) ? '—' : nf.format(Math.round(v)); }
  function fRp(v) {
    if (v == null || isNaN(v)) return '—';
    if (S.fmt === 'ringkas') return (v / 1e6).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' jt';
    return nf.format(Math.round(v));
  }
  function fRpShort(v) {
    if (v == null || isNaN(v)) return '—';
    if (S.fmt !== 'ringkas') return 'Rp ' + nf.format(Math.round(v)); // angka rupiah lengkap (bawaan)
    var a = Math.abs(v);
    if (a >= 1e9) return 'Rp ' + (v / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' M';
    if (a >= 1e6) return 'Rp ' + (v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    return 'Rp ' + nf.format(Math.round(v));
  }
  function fPct(v, d) { return v == null || isNaN(v) ? '—' : (v * 100).toLocaleString('id-ID', { minimumFractionDigits: d == null ? 1 : d, maximumFractionDigits: d == null ? 1 : d }) + '%'; }
  function fDec(v) { return v == null || isNaN(v) ? '—' : v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function achClass(v) { return v == null || isNaN(v) ? 'none' : v >= 1 ? 'good' : v >= 0.95 ? 'warn' : 'bad'; }
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var BUL3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  function dParts(iso) { var p = String(iso).split('-'); return { y: +p[0], m: +p[1], d: +p[2] }; }
  function dShort(iso) { var p = dParts(iso); return p.d + ' ' + BUL3[p.m - 1] + ' ' + p.y; }
  function dLong(iso) { var p = dParts(iso); var w = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); return HARI[w] + ', ' + p.d + ' ' + BULAN[p.m - 1] + ' ' + p.y; }
  function dDayName(iso) { var p = dParts(iso); return HARI[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()].slice(0, 3); }
  function todayJkt() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()); }
  function nowJkt() { return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date()); }

  var toastTimer;
  function toast(msg, isErr) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = ''; }, 3500);
  }

  /* ---------- API ---------- */
  function api(action, payload) {
    var body = Object.assign({ action: action, token: S.token }, payload || {});
    return fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' })
      .then(function (r) {
        if (!r.ok) throw new Error('Server tidak merespons (' + r.status + ')');
        return r.json();
      }, function () { throw new Error('Tidak bisa terhubung. Periksa koneksi internet.'); })
      .then(function (res) {
        if (!res.ok) {
          if (res.auth) { setSession(null, null); go('login'); }
          throw new Error(res.error || 'Terjadi kesalahan');
        }
        return res.data;
      });
  }
  /* ---------- Tabel lebar jadi kartu di HP ---------- */
  function kartuTabel(t) {
    if (t.__kartu || t.classList.contains('jd-t') || !t.tHead || t.tHead.rows.length !== 1) return;
    var hs = [].map.call(t.tHead.rows[0].cells, function (c) { return c.textContent.trim(); });
    if (hs.length < 4) return;
    t.__kartu = true; t.classList.add('tc');
    [].forEach.call(t.tBodies, function (b) { [].forEach.call(b.rows, function (r) { [].forEach.call(r.cells, function (c, i) { if (hs[i]) c.setAttribute('data-l', hs[i]); }); }); });
  }
  if (window.MutationObserver) new MutationObserver(function (ms) {
    ms.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) {
      if (n.nodeType !== 1) return;
      if (n.tagName === 'TABLE' && n.classList.contains('t')) kartuTabel(n);
      else if (n.querySelectorAll) [].forEach.call(n.querySelectorAll('table.t'), kartuTabel);
    }); });
  }).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- Tampilkan data terakhir dulu, lalu perbarui (stale-while-revalidate) ---------- */
  var syncN = 0;
  function setSync(k) { syncN = Math.max(0, syncN + k); var b = document.querySelector('.topbar .icon-btn'); if (b) b.classList.toggle('spin', syncN > 0); }
  function swrKey(action, payload) { return 'swr.' + (S.user ? S.user.username : '-') + '.' + action + '.' + JSON.stringify(payload || {}); }
  function swrGet(action, payload) { try { var o = JSON.parse(store.get(swrKey(action, payload)) || 'null'); return o && Date.now() - o.t < 3 * 864e5 ? o.d : null; } catch (e) { return null; } }
  function swrSet(action, payload, d) { store.set(swrKey(action, payload), JSON.stringify({ t: Date.now(), d: d })); }
  function swrClear() { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('hub2299.swr.') === 0) localStorage.removeItem(k); }); } catch (e) {} }
  /** Seperti api(), tapi callback .then bisa dipanggil dua kali: segera dengan data tersimpan, lalu dengan data terbaru (bila berbeda). */
  function apiSwr(action, payload) {
    var cached = swrGet(action, payload), cbs = [], errs = [], fresh = null, failed = null;
    if (cached) setSync(1);
    api(action, payload).then(function (d) {
      fresh = d;
      var same = cached && JSON.stringify(cached) === JSON.stringify(d);
      swrSet(action, payload, d);
      if (!same) cbs.forEach(function (f) { try { f(d, false); } catch (e) { console.error(e); } });
    }, function (e) {
      failed = e;
      if (!cached) errs.forEach(function (g) { g(e); });
    }).then(function () { if (cached) setSync(-1); });
    var o = {
      then: function (f, g) {
        cbs.push(f); if (g) errs.push(g);
        if (cached) { try { f(cached, true); } catch (e) { console.error(e); } }
        else if (fresh) f(fresh, false);
        else if (failed && g) g(failed);
        return o;
      },
      catch: function (g) { errs.push(g); if (failed && !cached) g(failed); return o; }
    };
    return o;
  }

  /** Versi Promise: langsung pakai data tersimpan, ambil yang terbaru di belakang; bila berubah,
   *  onFresh dipanggil lalu halaman yang sedang dibuka digambar ulang sekali. */
  var viewGen = 0, swrMem = {}, refreshedGen = -1;
  function swrPromise(action, payload, onFresh) {
    var key = swrKey(action, payload), m = swrMem[key];
    if (m && Date.now() - m.t < 90000) return Promise.resolve(m.d);
    var cached = swrGet(action, payload), gen = viewGen;
    var fresh = api(action, payload).then(function (d) {
      swrMem[key] = { t: Date.now(), d: d };
      var changed = !cached || JSON.stringify(cached) !== JSON.stringify(d);
      swrSet(action, payload, d);
      if (cached && changed) { if (onFresh) onFresh(d); refreshView(gen); }
      return d;
    });
    if (!cached) return fresh;
    setSync(1);
    fresh.then(function () { setSync(-1); }, function () { setSync(-1); });
    return Promise.resolve(cached);
  }
  function refreshView(gen) {
    if (gen !== viewGen || refreshedGen === gen || !S.curView || !VIEWS[S.curView]) return;
    refreshedGen = gen;
    if (formDirty) { toast('Data terbaru sudah masuk — ketuk tombol muat ulang untuk menampilkan'); return; }
    var v = $('#view'); if (!v) return;
    var y = window.scrollY;
    v.replaceChildren(); VIEWS[S.curView](v);
    setTimeout(function () { window.scrollTo(0, y); }, 60);
  }

  function setSession(token, user) {
    S.token = token; S.user = user;
    store.set('token', token); store.set('user', user ? JSON.stringify(user) : null);
    kirimSesiSW();
    S.mon = null; S.jadwal = null; S.info = null; S.notif = null; bootP = null;
    if (!token) swrClear();
  }

  /* ---------- ikon ---------- */
  var IC = {
    logo: '<svg viewBox="0 0 64 64"><path d="M8 46 26 22l9 12 7-9 14 21z" fill="#fff"/><path d="M8 54h48" stroke="#F26B3A" stroke-width="6" stroke-linecap="round"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
    gauge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14l4-4"/><path d="M3.5 18a9 9 0 1 1 17 0"/><circle cx="12" cy="14" r="1.5"/></svg>',
    trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>',
    award: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5 7 22l5-3 5 3-1.5-8.5"/></svg>',
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 0 0-7.1 7.1L12 21.5l8.8-8.8a5 5 0 0 0 0-7.1z"/></svg>',
    clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 4V2.5h6V4M8.5 11h7M8.5 15h7M8.5 19h4"/></svg>',
    scale: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M5 21h14M6 7h12"/><path d="M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13h5l1.5 3h5L16 13h5"/></svg>',
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1c-1-.4-1.8-1.2-2.2-2.2l1-1-1-2z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>',
    cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17l9-10"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    sunset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 17a5 5 0 0 0-10 0M12 3v6M8.5 6.5 12 3l3.5 3.5M2 21h20M4.2 12.2l1.4 1.4M18.4 13.6l1.4-1.4M2 17h2M20 17h2"/></svg>',
    coffee: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2.5v3M12 2.5v3"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M16 8v8"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M4 19h16"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
    bank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11"/><path d="M16 13.5h.01"/></svg>',
    store: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6"/></svg>'
  };
  function icon(name, cls) { return el('span', { class: 'ic' + (cls ? ' ' + cls : ''), html: IC[name], 'aria-hidden': 'true' }); }

  /* ---------- router & menu ---------- */
  var GROUPS = [
    { id: 'beranda', label: 'Beranda', icon: 'home', color: '#F26B3A', items: [{ icon: 'home', id: 'beranda', label: 'Beranda' }] },
    { id: 'sales', label: 'Sales', icon: 'chart', color: '#4C8DFF', items: [
      { icon: 'gauge', id: 'monitoring', label: 'Monitoring Sales', desc: 'Achievement, UPT & basket' },
      { icon: 'sun', id: 'briefing', label: 'Briefing Pagi', desc: 'Teks briefing WA + fokus otomatis' },
      { icon: 'file', id: 'mingguan', label: 'Laporan Mingguan', desc: 'Ringkasan minggu, Excel/PDF/WA' },
      { icon: 'clip', id: 'pica', label: 'Analisa PICA', desc: 'Problem & corrective action, salin WA' },
      { icon: 'award', id: 'ipm', label: 'IPM & KPI', desc: 'Form IPM bulanan, KPI toko & kartu RA' },
      { icon: 'trend', id: 'trend', label: 'Sales Trend', desc: 'Per jam & per hari' },
      { icon: 'award', id: 'ra', label: 'RA Performance', desc: 'Sales per orang' },
      { icon: 'store', id: 'omni', label: 'OmniChannel', desc: 'EA, Voucher, Tax Invoice, EASAP' },
      { icon: 'tag', id: 'produk', label: 'Produk & Promo', desc: 'Kategori, terlaris & promo' },
      { icon: 'heart', id: 'customer', label: 'Customer & Retur', desc: 'Member & barang kembali' }] },
    { id: 'inventory', label: 'Inventory', icon: 'box', color: '#14B8A6', items: [
      { icon: 'box', id: 'stok', label: 'Monitoring Stok', desc: 'Stok, rasio & display dari SOH' },
      { icon: 'star', id: 'stokart', label: 'Stok Artikel', desc: 'New Arrival, season & collection' },
      { icon: 'eye', id: 'display', label: 'Cek Display', desc: 'Barang belum terdisplay & display double' },
      { icon: 'search', id: 'cari', label: 'Cari Barang', desc: 'Lokasi bin per SKU, scan barcode' },
      { icon: 'tag', id: 'newarrival', label: 'New Arrival & Promo', desc: 'List promo bulanan: tag NEW ARRIVAL, Store Selected, lokasi bin' },
      { icon: 'swap', id: 'buatsto', label: 'Buat STO', desc: 'Scan SKU → bin terbaru → file template STO Enquiry' },
      { icon: 'scan', id: 'blindcount', label: 'Blind Counting', desc: 'Jadwal BC bulanan per RA + file NIK untuk WMS' },
      { icon: 'inbox', id: 'putaway', label: 'Putaway', desc: 'Bin tujuan barang datang + file import CARE' },
      { icon: 'inbox', id: 'saranreq', label: 'Saran Request', desc: 'Laris tapi stok tipis/habis' }] },
    { id: 'kasg', label: 'Kas', icon: 'cash', color: '#22C55E', items: [
      { icon: 'cash', id: 'kas', label: 'BAP Kas', desc: 'Hitung semua pos kas saat closing' },
      { icon: 'bank', id: 'kas-setor', label: 'Setoran Bank', desc: 'Uang belum disetor & riwayat setor' },
      { icon: 'wallet', id: 'kas-petty', label: 'Petty Cash', desc: 'Saldo CARE, pengeluaran & penggantian' },
      { icon: 'scale', id: 'kas-rekap', label: 'Rekap BAP', desc: 'Per bulan, laporan POS & Google Sheet' }] },
    { id: 'data', label: 'Data', icon: 'upload', color: '#A78BFA', items: [
      { icon: 'upload', id: 'unggahdata', label: 'Unggah Data', desc: 'Semua file sekaligus: DSR, By Bin, POS, Petty Cash, Store Safe' },
      { icon: 'upload', id: 'unggah', label: 'Unggah DSR', desc: 'Perbarui data penjualan' },
      { icon: 'box', id: 'unggahbin', label: 'Unggah By Bin', desc: 'Perbarui stok per bin' },
      { icon: 'video', id: 'dokumentasi', label: 'Dokumentasi', desc: 'Video opening & closing' },
      ] },
    { id: 'tim', label: 'Tim', icon: 'users', color: '#FB923C', items: [
      { icon: 'bell', id: 'pengumuman', label: 'Pengumuman', desc: 'Info tim + tanda sudah baca' },
      { icon: 'check', id: 'todo', label: 'To-Do Harian', desc: 'Checklist tugas per shift sesuai jadwal' },
      { icon: 'clip', id: 'handover', label: 'Handover', desc: 'Serah terima shift dari foto buku' },
      { icon: 'star', id: 'apresiasi', label: 'Apresiasi', desc: 'Ucapan terima kasih untuk rekan' },
      { icon: 'heart', id: 'feedback', label: 'Feedback Anonim', desc: 'Saran & apresiasi tanpa nama' },
      { icon: 'cal', id: 'jadwal', label: 'Jadwal', desc: 'Shift tim per periode' },
      { icon: 'inbox', id: 'request', label: 'Request Jadwal', desc: 'Ajukan OFF, cuti atau shift' },
      { icon: 'swap', id: 'tukar', label: 'Tukar Shift', desc: 'Tukar shift dengan rekan' },
      { icon: 'bookmark', id: 'simpanan', label: 'Simpanan OFF', desc: 'OFF yang belum diambil' },
      { icon: 'user', id: 'akun', label: 'Akun', desc: 'Ganti password' }] },
    { id: 'katalogg', label: 'Katalog', icon: 'store', color: '#C0392B', items: [
      { icon: 'spark', id: 'studio', label: 'Studio Promo', desc: 'Poster & story WA/IG dari stok toko' },
      { icon: 'bell', id: 'kabari', label: 'Kabari Pelanggan', desc: 'Pelanggan yang menunggu ukuran datang' },
      { icon: 'store', id: 'katalog', label: 'Atur Katalog', desc: 'Link, QR, statistik, promo, foto & koleksi', admin: true }] },
    { id: 'adm', label: 'Admin', icon: 'shield', color: '#E11D48', items: [
      { icon: 'inbox', id: 'persetujuan', label: 'Persetujuan', desc: 'Pendaftaran, request & tukar shift', admin: true },
      { icon: 'cal', id: 'jadwaldraf', label: 'Susun Jadwal', desc: 'Draf otomatis & terbitkan', admin: true },
      { icon: 'users', id: 'admin', label: 'Akun Tim', desc: 'Akun, nama di jadwal & reset password', admin: true },
      { icon: 'award', id: 'targetadm', label: 'Target', desc: 'Target bulanan, target RA, UPT & basket', admin: true },
      { icon: 'shield', id: 'pengaturan', label: 'Pengaturan', desc: 'Kas, video dokumentasi & mesin upload', admin: true },
      { icon: 'gauge', id: 'kesehatan', label: 'Kesehatan Data', desc: 'Data, otomatisasi, cadangan & versi kode', admin: true },
      { icon: 'list', id: 'aktivitas', label: 'Aktivitas', desc: 'Catatan siapa melakukan apa', admin: true }] }
  ];
  var VIEWS = {};
  function routeOf(id) {
    for (var i = 0; i < GROUPS.length; i++) for (var j = 0; j < GROUPS[i].items.length; j++) if (GROUPS[i].items[j].id === id) return { g: GROUPS[i], r: GROUPS[i].items[j] };
    return null;
  }
  function isAdmin() { return S.user && S.user.role === 'admin'; }
  function current() { return (location.hash.replace(/^#\/?/, '') || 'beranda').split('?')[0]; }
  function go(id) { if (current() === id) render(); else location.hash = '#/' + id; }
  window.addEventListener('hashchange', render);

  function render() {
    var app = $('#app');
    closeMenu();
    if (!CFG.API_URL) { app.replaceChildren(viewSetup()); return; }
    if (!S.token) { app.replaceChildren(viewLogin()); return; }
    var id = current();
    if (id === 'login') { location.hash = '#/beranda'; return; }
    var m = routeOf(id) || routeOf('beranda');
    if (m.r.admin && !isAdmin()) m = routeOf('beranda');
    if (!S.meChecked) { S.meChecked = true; refreshMe(); }
    viewGen++; S.curView = m.r.id; swrMem = {};
    catatKunjungan(m.r.id);
    app.replaceChildren(shell(m));
    loadNotif(false); startNotifPolling(); masterAuto();
    VIEWS[m.r.id]($('#view'));
    window.scrollTo(0, 0);
  }

  var menuEl = null;
  function closeMenu() {
    if (menuEl) { var m = menuEl; menuEl = null; m.classList.add('closing'); setTimeout(function () { m.remove(); }, 180); }
    document.body.classList.remove('no-scroll');
    closeBell();
  }
  document.addEventListener('click', function (e) {
    if (bellEl && !e.target.closest('.bell-pop') && !e.target.closest('.bell-btn')) closeBell();
  });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  function visibleItems(g) { return g.items.filter(function (x) { return !x.admin || isAdmin(); }); }
  function badgeCount(id) { var b = S.badges || {}; return id === 'persetujuan' ? (b.admin || 0) + (isAdmin() ? (b.request || 0) + (b.tukar || 0) : 0) : id === 'admin' ? b.admin : id === 'request' ? b.request : id === 'tukar' ? b.tukar : id === 'pengumuman' ? b.peng : id === 'feedback' ? b.fb : id === 'handover' ? b.ho : id === 'kabari' ? b.kb : 0; }
  function groupCount(g) { return visibleItems(g).reduce(function (n, x) { return n + (badgeCount(x.id) || 0); }, 0); }
  function badgeEl(n, cls) { return el('span', { class: 'nbadge' + (cls ? ' ' + cls : ''), 'data-n': n || 0, text: n > 99 ? '99+' : String(n || '') }); }
  function getFold() { try { return JSON.parse(store.get('fold') || '[]'); } catch (e) { return []; } }

  // Menu bawah di HP
  var BOTTOM = [
    { id: 'beranda', label: 'Beranda', icon: 'home', groups: ['beranda'] },
    { id: 'monitoring', label: 'Sales', icon: 'chart', groups: ['sales'] },
    { id: 'kas', label: 'Kas', icon: 'cash', groups: ['kasg'] },
    { id: 'jadwal', label: 'Jadwal', icon: 'cal', routes: ['jadwal', 'request', 'tukar', 'simpanan'], badge: ['request', 'tukar'] },
    { id: '_menu', label: 'Menu', icon: 'grid', badge: ['admin', 'pengumuman', 'feedback', 'handover', 'kabari'] }
  ];

  // Laptop: menu di atas (mega-menu ala Integrated Hub) atau menu samping. Bawaan: atas.
  function navAtas() { return store.get('navmode') !== 'samping'; }
  function pasangNav() { document.documentElement.classList.toggle('nav-atas', navAtas()); }
  pasangNav();
  var SUBMENU = {
    sales: [['Pantau & laporan', ['monitoring', 'briefing', 'mingguan', 'pica', 'ipm']], ['Analisa penjualan', ['trend', 'ra', 'omni', 'produk', 'customer']]],
    inventory: [['Stok & display', ['stok', 'stokart', 'display', 'cari', 'saranreq']], ['Gudang & STO', ['newarrival', 'buatsto', 'blindcount', 'putaway']]],
    tim: [['Tim harian', ['pengumuman', 'todo', 'handover', 'apresiasi', 'feedback']], ['Jadwal', ['jadwal', 'request', 'tukar', 'simpanan']], ['Akun', ['akun']]],
    adm: [['Tim & jadwal', ['persetujuan', 'jadwaldraf', 'admin', 'targetadm']], ['Sistem', ['pengaturan', 'kesehatan', 'aktivitas']]]
  };
  function tutupMega(kecuali) { document.querySelectorAll('.tnav-g.buka').forEach(function (x) { if (x !== kecuali) { x.classList.remove('buka'); var b = x.querySelector('.tnav-b'); if (b) b.setAttribute('aria-expanded', 'false'); } }); }
  document.addEventListener('click', function (e) { if (!e.target.closest('.tnav-g')) tutupMega(); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') { tutupMega(); var a = document.activeElement; if (a && a.closest && a.closest('.tnav-panel')) a.blur(); } });
  function megaMenu(m) {
    var groups = GROUPS.filter(function (g) { return g.id !== 'beranda' && visibleItems(g).length; });
    function itemEl(x, g) {
      return el('a', { href: '#/' + x.id, class: 'mega-it', 'data-id': x.id, style: '--c:' + g.color, 'aria-current': x.id === m.r.id ? 'page' : null, onclick: function () { tutupMega(); } },
        el('span', { class: 'tile' }, icon(x.icon)),
        el('span', { class: 'mega-tx' }, el('b', null, x.label, badgeEl(badgeCount(x.id))), x.desc ? el('small', { text: x.desc }) : null));
    }
    return el('nav', { class: 'tnav', 'aria-label': 'Menu utama' }, el('div', { class: 'tnav-in' },
      el('a', { href: '#/beranda', class: 'tnav-b tnav-home' + (m.r.id === 'beranda' ? ' on' : ''), 'aria-current': m.r.id === 'beranda' ? 'page' : null }, icon('home'), el('span', { text: 'Beranda' })),
      groups.map(function (g) {
        var items = visibleItems(g), byId = {};
        items.forEach(function (x) { byId[x.id] = x; });
        var cols = (SUBMENU[g.id] || [[g.label, items.map(function (x) { return x.id; })]]).map(function (c) {
          return [c[0], c[1].filter(function (id) { return byId[id]; }).map(function (id) { var x = byId[id]; delete byId[id]; return x; })];
        });
        var sisa = Object.keys(byId).map(function (k) { return byId[k]; });
        if (sisa.length) cols.push(['Lainnya', sisa]);
        cols = cols.filter(function (c) { return c[1].length; });
        // grup kecil (≤5 menu, satu kolom) dipecah 2 kolom supaya panel tidak terlalu tinggi/sempit
        if (cols.length === 1 && cols[0][1].length > 5) { var h = Math.ceil(cols[0][1].length / 2); cols = [[cols[0][0], cols[0][1].slice(0, h)], ['\u00a0', cols[0][1].slice(h)]]; }
        var gEl = el('div', { class: 'tnav-g' + (g === m.g ? ' cur' : ''), 'data-g': g.id, style: '--c:' + g.color });
        var btn = el('button', { type: 'button', class: 'tnav-b', 'aria-expanded': 'false', 'aria-haspopup': 'true', onclick: function () {
          var buka = !gEl.classList.contains('buka'); tutupMega(gEl); gEl.classList.toggle('buka', buka); btn.setAttribute('aria-expanded', String(buka));
        } }, icon(g.icon), el('span', { text: g.label }), badgeEl(groupCount(g), 'grp'), el('span', { class: 'tnav-car' }, icon('chev')));
        var panel = el('div', { class: 'tnav-panel', style: '--n:' + cols.length },
          el('div', { class: 'mega' }, cols.map(function (c) {
            return el('div', { class: 'mega-col' }, el('h4', { text: c[0] }), c[1].map(function (x) { return itemEl(x, g); }));
          })));
        gEl.append(btn, panel);
        return gEl;
      }),
      el('span', { class: 'tnav-sp' }),
      el('button', { type: 'button', class: 'tnav-mode', title: 'Pindahkan menu ke samping kiri', 'aria-label': 'Pindahkan menu ke samping kiri', onclick: function () { store.set('navmode', 'samping'); pasangNav(); render(); } }, icon('grid'), el('span', { text: 'Menu samping' }))));
  }

  // Laptop: menu kiri bisa diciutkan jadi kolom ikon. Belum pernah dipilih → otomatis ciut di layar < 1440px.
  function railOn() { var p = store.get('rail'); return p ? p === '1' : window.innerWidth < 1440; }
  try { window.matchMedia('(min-width: 1200px)').addEventListener('change', function () { if (current() === 'beranda' && $('.shell')) render(); }); } catch (e) { /* browser lama */ }
  function pasangRail() { document.documentElement.classList.toggle('rail', railOn()); }
  pasangRail();
  window.addEventListener('resize', function () { if (!store.get('rail')) pasangRail(); });
  function posFly(grp) {
    if (!document.documentElement.classList.contains('rail')) return;
    var list = grp.querySelector('.snav-items'); if (!list) return;
    var r = grp.getBoundingClientRect();
    list.style.top = Math.max(8, r.top - 6) + 'px';
    requestAnimationFrame(function () {
      var h = list.offsetHeight;
      if (h && r.top - 6 + h > window.innerHeight - 8) list.style.top = Math.max(8, window.innerHeight - 8 - h) + 'px';
    });
  }
  function tutupFly(kecuali) { document.querySelectorAll('.snav-group.buka').forEach(function (x) { if (x !== kecuali) x.classList.remove('buka'); }); }
  document.addEventListener('click', function (e) { if (!e.target.closest('.snav-group')) tutupFly(); });

  function shell(m) {
    var fold = getFold();
    var side = el('nav', { class: 'snav' }, GROUPS.filter(function (g) { return visibleItems(g).length; }).map(function (g) {
      var items = visibleItems(g);
      if (g.id === 'beranda') {
        return el('a', { href: '#/beranda', class: 'snav-home', title: 'Beranda', style: '--c:' + g.color, 'aria-current': m.r.id === 'beranda' ? 'page' : null },
          el('span', { class: 'tile' }, icon(g.icon)), el('span', { class: 'lbl', text: 'Beranda' }));
      }
      var folded = fold.indexOf(g.id) >= 0 && g !== m.g;
      var grp = el('div', { class: 'snav-group' + (folded ? ' folded' : '') + (g === m.g ? ' cur' : ''), style: '--c:' + g.color });
      var head = el('button', { type: 'button', class: 'snav-head', title: g.label, 'aria-expanded': String(!folded), onclick: function () {
        if (document.documentElement.classList.contains('rail')) { tutupFly(grp); posFly(grp); grp.classList.toggle('buka'); return; }
        var f = getFold(), i = f.indexOf(g.id);
        if (grp.classList.toggle('folded')) { if (i < 0) f.push(g.id); } else if (i >= 0) f.splice(i, 1);
        head.setAttribute('aria-expanded', String(!grp.classList.contains('folded')));
        store.set('fold', JSON.stringify(f));
      } }, el('span', { class: 'tile gtile' }, icon(g.icon)), el('span', { class: 'dotc' }), el('span', { class: 'lbl', text: g.label }), badgeEl(groupCount(g), 'grp'), el('span', { class: 'chev' }, icon('chev')));
      grp.addEventListener('mouseenter', function () { posFly(grp); });
      grp.addEventListener('focusin', function () { posFly(grp); });
      var list = el('div', { class: 'snav-items' }, el('div', { class: 'snav-in' }, el('div', { class: 'snav-fly-h', text: g.label }), items.map(function (x) {
        return el('a', { href: '#/' + x.id, class: 'snav-item', title: x.desc || x.label, 'data-id': x.id, 'aria-current': x.id === m.r.id ? 'page' : null },
          el('span', { class: 'tile' }, icon(x.icon)), el('span', { class: 'lbl', text: x.label }), badgeEl(badgeCount(x.id)));
      })));
      grp.append(head, list);
      return grp;
    }));

    var bottom = el('nav', { class: 'bnav', 'aria-label': 'Menu utama' }, BOTTOM.map(function (b) {
      var on = b.id === '_menu' ? !BOTTOM.some(function (x) { return x.id !== '_menu' && bottomOn(x, m); }) : bottomOn(b, m);
      var cnt = (b.badge || []).reduce(function (n, k) { return n + (badgeCount(k) || 0); }, 0);
      var g = b.groups ? GROUPS.filter(function (x) { return x.id === b.groups[0]; })[0] : b.routes ? GROUPS.filter(function (x) { return x.id === 'tim'; })[0] : null;
      var a = el('a', { href: b.id === '_menu' ? '#' : '#/' + b.id, class: 'bnav-a' + (on ? ' on' : ''), 'data-b': b.id, style: '--c:' + (g ? g.color : (on ? m.g.color : '#94A3B8')), 'aria-current': on ? 'page' : null },
        el('span', { class: 'bnav-ic' }, icon(b.icon), badgeEl(cnt, 'dot')), el('span', { class: 'bnav-l', text: b.label }));
      if (b.id === '_menu') a.addEventListener('click', function (e) { e.preventDefault(); openSheet(m); });
      return a;
    }));

    var refreshBtn = el('button', { class: 'icon-btn', title: 'Muat ulang data', 'aria-label': 'Muat ulang data', html: IC.refresh, onclick: function () {
      bootP = null; S.mon = null; S.jadwal = null; S.info = null; S.lap = {}; S.cust = null; S.stok = null; S.tim = null; S.bin = null; S.master = null; loadNotif(true); render(); toast('Data dimuat ulang');
    } });
    var bell = el('button', { class: 'bell-btn', type: 'button', title: 'Notifikasi', 'aria-label': 'Notifikasi', onclick: function (e) { e.stopPropagation(); bellEl ? closeBell() : openBell(); } },
      icon('bell'), badgeEl(S.notif ? S.notif.unread : 0, 'bell-n'));
    var crumb = m.r.id === 'beranda' ? el('span', { class: 'crumb' }, el('b', { text: 'Beranda' }))
      : el('span', { class: 'crumb', style: '--c:' + m.g.color }, el('span', { class: 'crumb-g' }, el('span', { class: 'dotc' }), m.g.label), el('span', { class: 'crumb-sep', text: '›' }), el('b', { text: m.r.label }));
    return el('div', { class: 'shell' },
      el('aside', { class: 'side' },
        el('div', { class: 'brand' }, el('div', { class: 'logo-plate' }, el('img', { src: 'assets/logo.png', alt: 'Eigerindo MPI' })),
          el('div', { class: 'brand-row' }, el('img', { class: 'bc-badge', src: 'assets/basecamp-mini.svg', alt: '' }),
            el('div', { class: 'brand-txt' }, el('b', { text: APP }), el('span', { text: CFG.STORE_NAME })))),
        side,
        el('button', { type: 'button', class: 'rail-btn', title: 'Ciutkan / lebarkan menu', 'aria-label': 'Ciutkan atau lebarkan menu', onclick: function () {
          var on = !document.documentElement.classList.contains('rail');
          store.set('rail', on ? '1' : '0'); pasangRail(); tutupFly();
        } }, el('span', { class: 'rail-ic' }, icon('chev')), el('span', { class: 'lbl', text: 'Ciutkan menu' })),
        el('button', { type: 'button', class: 'rail-btn', title: 'Pindahkan menu ke atas', 'aria-label': 'Pindahkan menu ke atas', onclick: function () { store.set('navmode', 'atas'); pasangNav(); render(); } },
          el('span', { class: 'rail-ic rail-atas' }, icon('grid')), el('span', { class: 'lbl', text: 'Menu di atas' })),
        el('div', { class: 'side-foot' }, el('div', { text: 'Dibuat oleh' }), el('b', { text: 'Ali Muhammad Shobrun' }))),
      el('div', { class: 'main-col' },
        el('header', { class: 'topbar' },
          el('div', { class: 'topbar-in' },
            el('a', { class: 'brand-sm', href: '#/beranda', 'aria-label': 'Beranda' }, el('img', { class: 'bc-mini', src: 'assets/basecamp-mini.svg', alt: '' }), el('span', { class: 'brand-t' }, el('b', { text: 'Basecamp 2299' }), el('small', { text: 'EIGER ' + CFG.STORE_NAME }))),
            el('span', { class: 'page-title' }, crumb),
            el('button', { type: 'button', class: 'cari-cepat', title: 'Cari menu atau barang (Ctrl+K)', onclick: function () { openSheet(m, true); } },
              icon('search'), el('span', { text: 'Cari menu / barang' }), el('kbd', { text: 'Ctrl K' })),
            el('span', { class: 'user-name', text: S.user ? S.user.nama : '' }),
            el('span', { class: 'chip' }, icon('store'), CFG.STORE),
            bell,
            refreshBtn,
            el('button', { class: 'btn-out', text: 'Keluar', onclick: logout })),
          megaMenu(m),
          m.r.id === 'beranda' ? null : el('div', { class: 'm-crumb', style: '--c:' + m.g.color },
            el('span', { class: 'tile' }, icon(m.r.icon)), el('div', null, el('small', { text: m.g.label }), el('b', { text: m.r.label })))),
        el('main', { class: 'view', id: 'view' }),
        el('footer', { class: 'credit' }, APP + ' · Dibuat oleh ', el('b', { text: 'Ali Muhammad Shobrun' }))),
      bottom);
  }
  function bottomOn(b, m) {
    if (b.id === '_menu') return false;
    if (b.routes) return b.routes.indexOf(m.r.id) >= 0;
    return b.groups.indexOf(m.g.id) >= 0;
  }

  function catatKunjungan(id) {
    if (id === 'beranda') return;
    try { var k = JSON.parse(store.get('kunjungan') || '{}'); k[id] = (k[id] || 0) + 1; store.set('kunjungan', JSON.stringify(k)); } catch (e) {}
  }
  function seringDipakai(n) {
    var k = {}; try { k = JSON.parse(store.get('kunjungan') || '{}'); } catch (e) {}
    var all = []; GROUPS.forEach(function (g) { if (g.id !== 'beranda') visibleItems(g).forEach(function (x) { all.push({ x: x, g: g }); }); });
    return all.filter(function (a) { return k[a.x.id]; }).sort(function (a, b) { return k[b.x.id] - k[a.x.id]; }).slice(0, n || 4);
  }
  // Ctrl+K atau "/" (di luar kolom isian): cari menu / barang dari mana saja
  window.addEventListener('keydown', function (e) {
    if (!S.token || !S.user) return;
    var ketik = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
    if (((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) || (e.key === '/' && !ketik && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      if (!$('.shell')) return;
      e.preventDefault();
      if (menuEl && menuEl.classList.contains('palet')) { closeMenu(); return; }
      openSheet(routeOf(current()) || routeOf('beranda'), true);
    }
  });
  function openSheet(m, palet) {
    closeMenu();
    document.body.classList.add('no-scroll');
    var body = el('div', { class: 'sheet-body' });
    var cari = el('input', { type: 'search', class: 'sheet-cari', placeholder: 'Cari menu… (mis. kas, jadwal, stok)', 'aria-label': 'Cari menu' });
    cari.addEventListener('input', function () { isi(cari.value); });
    cari.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var a = body.querySelector('.sheet-hit, .sheet-tile'); if (a) { e.preventDefault(); a.click(); } }
      else if (e.key === 'ArrowDown') { var b = body.querySelector('a, button'); if (b) { e.preventDefault(); b.focus(); } }
    });
    var cariBox = el('div', { class: 'sheet-cari-w' }, icon('search'), cari);
    var panel = el('div', { class: 'sheet', role: 'dialog', 'aria-label': 'Semua menu' },
      el('div', { class: 'sheet-grip' }),
      el('div', { class: 'sheet-head' }, el('b', { text: 'Semua menu' }), el('button', { class: 'sheet-x', 'aria-label': 'Tutup', html: IC.x, onclick: closeMenu })),
      cariBox, body);
    function tileEl(x, g) {
      var n = badgeCount(x.id);
      return el('a', { href: '#/' + x.id, class: 'sheet-tile' + (x.id === m.r.id ? ' on' : ''), style: '--c:' + g.color, 'data-q': (x.label + ' ' + (x.desc || '') + ' ' + g.label).toLowerCase() },
        el('span', { class: 'tile' }, icon(x.icon), n ? badgeEl(n, 'tile-n') : null), el('span', { class: 'lbl', text: x.label }));
    }
    function isi(q) {
      q = String(q || '').trim().toLowerCase();
      if (q) {
        var hasil = [], awal = function (t) { return (' ' + t.toLowerCase().replace(/[^a-z0-9]+/g, ' ')).indexOf(' ' + q) >= 0; };
        GROUPS.forEach(function (g) { if (g.id !== 'beranda') visibleItems(g).forEach(function (x) {
          // cocokkan awal kata; nama menu lebih diutamakan daripada keterangan
          var skor = awal(x.label) ? 2 : awal((x.desc || '') + ' ' + g.label) ? 1 : 0;
          if (skor) hasil.push({ s: skor, e: el('a', { href: '#/' + x.id, class: 'sheet-hit', style: '--c:' + g.color },
            el('span', { class: 'tile' }, icon(x.icon)), el('span', null, el('b', { text: x.label }), el('small', { text: g.label + (x.desc ? ' · ' + x.desc : '') }))) });
        }); });
        hasil = hasil.sort(function (a, b2) { return b2.s - a.s; }).map(function (h) { return h.e; });
        if (q.length >= 2) {
          var qAsli = String(cari.value || '').trim();
          hasil.push(el('a', { href: '#/cari', class: 'sheet-hit sheet-hit-barang', style: '--c:#0EA5E9', onclick: function () { S.cariQ = qAsli; } },
            el('span', { class: 'tile' }, icon('search')), el('span', null, el('b', { text: 'Cari barang "' + qAsli + '"' }), el('small', { text: 'Lokasi bin & stok per SKU / artikel' }))));
        }
        body.replaceChildren(hasil.length ? el('div', { class: 'sheet-hits' }, hasil) : el('p', { class: 'muted', style: 'padding:8px 4px', text: 'Menu "' + q + '" tidak ditemukan.' }));
        return;
      }
      var fav = seringDipakai();
      body.replaceChildren(
        fav.length ? el('section', { class: 'sheet-g sheet-fav', style: '--c:#F26B3A' }, el('h4', null, el('span', { class: 'dotc' }), 'Sering dipakai'),
          el('div', { class: 'sheet-grid' }, fav.map(function (a) { return tileEl(a.x, a.g); }))) : null,
        GROUPS.filter(function (g) { return g.id !== 'beranda' && visibleItems(g).length; }).map(function (g) {
          return el('section', { class: 'sheet-g', style: '--c:' + g.color },
            el('h4', null, el('span', { class: 'dotc' }), g.label),
            el('div', { class: 'sheet-grid' }, visibleItems(g).map(function (x) { return tileEl(x, g); })));
        }));
    }
    isi('');
    menuEl = el('div', { class: 'sheet-wrap' + (palet ? ' palet' : ''), onclick: function (e) { if (e.target === menuEl) closeMenu(); } }, panel);
    document.body.appendChild(menuEl);
    if (palet) { panel.querySelector('.sheet-head b').textContent = 'Cari menu atau barang'; setTimeout(function () { cari.focus(); }, 30); }
  }

  /* ---------- notifikasi (lonceng) ---------- */
  var bellEl = null, notifTimer = null, notifAt = 0;
  function loadNotif(force) {
    if (!S.token) return Promise.resolve(null);
    if (!force && S.notif && Date.now() - notifAt < 60000) { paintBadges(); return Promise.resolve(S.notif); }
    notifAt = Date.now();
    return api('notif').then(function (d) {
      S.notif = d; S.badges = d.badges || S.badges; S.menunggu = (d.badges || {}).admin || 0;
      paintBadges();
      if (bellEl) drawBell();
      return d;
    }).catch(function () { return null; });
  }
  function startNotifPolling() {
    if (notifTimer) return;
    notifTimer = setInterval(function () { if (S.token && document.visibilityState === 'visible') loadNotif(true); }, 180000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && Date.now() - notifAt > 60000) loadNotif(true); });
  }
  function setBadge(node, n) { if (!node) return; node.setAttribute('data-n', n || 0); node.textContent = n ? (n > 99 ? '99+' : String(n)) : ''; }
  function paintBadges() {
    setBadge($('.bell-n'), S.notif ? S.notif.unread : 0);
    try { if (navigator.setAppBadge && S.notif) { if (S.notif.unread) navigator.setAppBadge(S.notif.unread); else navigator.clearAppBadge(); } } catch (e) {}
    document.querySelectorAll('.snav-item').forEach(function (a) { setBadge(a.querySelector('.nbadge'), badgeCount(a.getAttribute('data-id'))); });
    document.querySelectorAll('.snav-group').forEach(function (gEl, i) {
      var g = GROUPS.filter(function (x) { return x.id !== 'beranda' && visibleItems(x).length; })[i];
      if (g) setBadge(gEl.querySelector('.nbadge.grp'), groupCount(g));
    });
    document.querySelectorAll('.mega-it').forEach(function (a) { setBadge(a.querySelector('.nbadge'), badgeCount(a.getAttribute('data-id'))); });
    document.querySelectorAll('.tnav-g').forEach(function (gEl) {
      var g = GROUPS.filter(function (x) { return x.id === gEl.getAttribute('data-g'); })[0];
      if (g) setBadge(gEl.querySelector('.nbadge.grp'), groupCount(g));
    });
    document.querySelectorAll('.bnav-a').forEach(function (a) {
      var b = BOTTOM.filter(function (x) { return x.id === a.getAttribute('data-b'); })[0];
      if (b) setBadge(a.querySelector('.nbadge'), (b.badge || []).reduce(function (n, k) { return n + (badgeCount(k) || 0); }, 0));
    });
  }
  function closeBell() { if (bellEl) { var b = bellEl; bellEl = null; b.classList.add('closing'); setTimeout(function () { b.remove(); }, 160); } }
  function openBell() {
    closeBell();
    bellEl = el('div', { class: 'bell-pop', role: 'dialog', 'aria-label': 'Notifikasi' });
    $('.topbar').appendChild(bellEl);
    drawBell();
    loadNotif(true);
  }
  var NJ = { feedback: 'heart', apresiasi: 'star', bin: 'box', pengumuman: 'bell', handover: 'clip', video: 'video', master: 'box', request: 'inbox', simpanan: 'bookmark', tukar: 'swap', akun: 'user', kas: 'cash', dsr: 'upload', sheet: 'file', batal: 'x', batas: 'alert' };
  function relTime(w) {
    var t = Date.parse(String(w).replace(' ', 'T') + '+07:00');
    if (isNaN(t)) return '';
    var s = (Date.now() - t) / 1000;
    if (s < 60) return 'baru saja';
    if (s < 3600) return Math.floor(s / 60) + ' mnt lalu';
    if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
    if (s < 172800) return 'kemarin';
    return dShort(String(w).slice(0, 10));
  }
  function drawBell() {
    if (!bellEl) return;
    var d = S.notif;
    var head = el('div', { class: 'bell-head' }, el('b', { text: 'Notifikasi' }),
      d && d.items.some(function (x) { return !x.live && !x.dibaca; }) ? el('button', { class: 'link-btn', text: 'Tandai semua dibaca', onclick: function (e) {
        e.stopPropagation();
        d.items.forEach(function (x) { if (!x.live) x.dibaca = true; });
        d.unread = d.items.filter(function (x) { return x.live; }).length;
        paintBadges(); drawBell();
        api('notifRead', { semua: true }).catch(function () {});
      } }) : null);
    if (!d) { bellEl.replaceChildren(head, el('div', { class: 'skel', style: 'margin:12px;height:80px' })); return; }
    var aksi = d.items.filter(function (x) { return x.live && x.level === 'aksi'; });
    var cek = d.items.filter(function (x) { return x.level === 'cek' && (x.live || !x.dibaca); });
    var lain = d.items.filter(function (x) { return aksi.indexOf(x) < 0 && cek.indexOf(x) < 0; }).slice(0, 25);
    function sec(title, arr, cls) {
      if (!arr.length) return null;
      return el('div', { class: 'bell-sec ' + cls }, el('div', { class: 'bell-sec-h' }, title, el('span', { text: arr.length })), arr.map(item));
    }
    function item(x) {
      var unread = x.live || !x.dibaca;
      var row = el('div', { class: 'nitem lv-' + x.level + (unread ? ' unread' : ''), tabindex: '0', role: 'button' },
        el('span', { class: 'nitem-ic' }, icon(NJ[x.jenis] || (x.level === 'ok' ? 'check' : 'info'))),
        el('div', { class: 'nitem-b' },
          el('b', { text: x.judul }),
          x.isi ? el('p', { text: x.isi }) : null,
          el('small', { text: relTime(x.waktu) }),
          x.aksi ? actions(x) : null),
        unread && !x.live ? el('span', { class: 'udot' }) : null);
      var openIt = function (e) {
        if (e.target.closest('button')) return;
        if (!x.live && !x.dibaca) { x.dibaca = true; d.unread = Math.max(0, d.unread - (x.level === 'info' ? 0 : 1)); paintBadges(); api('notifRead', { ids: [x.id] }).catch(function () {}); }
        closeBell();
        if (x.link) { if (location.hash === x.link) render(); else location.hash = x.link; }
      };
      row.addEventListener('click', openIt);
      row.addEventListener('keydown', function (e) { if (e.key === 'Enter') openIt(e); });
      return row;
    }
    function actions(x) {
      var t = x.aksi.tipe;
      var yes = t === 'ajak' ? 'Terima' : 'Setujui';
      var call = function (ok) {
        if (t === 'req') return api('reqDecide', { id: x.aksi.id, keputusan: ok ? 'setuju' : 'tolak' });
        if (t === 'tukar') return api('tukarDecide', { id: x.aksi.id, keputusan: ok ? 'setuju' : 'tolak' });
        if (t === 'akun') return api('setUserStatus', { username: x.aksi.id, status: ok ? 'aktif' : 'nonaktif' });
        if (t === 'ajak') return api('tukarRespond', { id: x.aksi.id, terima: ok });
      };
      var box = el('div', { class: 'nitem-act' });
      var bYes = el('button', { class: 'btn btn-primary btn-sm', text: yes });
      var bNo = el('button', { class: 'btn btn-ghost btn-sm', text: 'Tolak' });
      var armed = false, armT;
      function run(ok) {
        bYes.disabled = bNo.disabled = true;
        (ok ? bYes : bNo).textContent = 'Memproses…';
        call(ok).then(function (r) {
          toast((ok ? (t === 'ajak' ? 'Diterima' : 'Disetujui') : 'Ditolak') + (r && r.info ? ' · ' + r.info : ''));
          S.jadwal = null; S.tim = null;
          loadNotif(true).then(function () { if (/^(request|tukar|admin|jadwal|beranda)$/.test(current())) render(); });
        }).catch(function (err) { toast(err.message, true); bYes.disabled = bNo.disabled = false; bYes.textContent = yes; bNo.textContent = 'Tolak'; });
      }
      bYes.addEventListener('click', function (e) { e.stopPropagation(); run(true); });
      bNo.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!armed) { armed = true; bNo.textContent = 'Yakin tolak?'; bNo.classList.add('danger'); armT = setTimeout(function () { armed = false; bNo.textContent = 'Tolak'; bNo.classList.remove('danger'); }, 3000); return; }
        clearTimeout(armT); run(false);
      });
      box.append(bYes, bNo);
      return box;
    }
    var body = el('div', { class: 'bell-body' },
      sec('Perlu keputusan', aksi, 's-aksi'),
      sec('Perlu dicek', cek, 's-cek'),
      sec('Terbaru', lain, 's-lain'),
      !aksi.length && !cek.length && !lain.length ? el('div', { class: 'bell-empty' }, el('span', { class: 'tile' }, icon('bell')), el('b', { text: 'Semua beres' }), el('p', { text: 'Belum ada notifikasi.' })) : null);
    bellEl.replaceChildren(head, body);
  }

  function logout() {
    var t = S.token;
    try { if (pushSupported()) matikanPush().catch(function () {}); } catch (e) {}
    setSession(null, null); S.notif = null; S.badges = { admin: 0, request: 0, tukar: 0 };
    if (t) api('logout', { token: t }).catch(function () {});
    location.hash = '#/login';
    render();
  }

  /* ---------- tampilan: belum tersambung ---------- */
  function viewSetup() {
    return el('div', { class: 'auth' }, el('div', { class: 'auth-card' },
      brandBlock(),
      el('p', { text: 'Web ini belum tersambung ke Apps Script. Isi API_URL di file assets/config.js dengan alamat Web App setelah deploy.' })));
  }
  function brandBlock() {
    return el('div', { class: 'auth-brand' }, el('img', { class: 'auth-badge', src: 'assets/basecamp.svg', alt: 'Logo Basecamp 2299' }), el('img', { class: 'auth-logo', src: 'assets/logo.png', alt: 'Eigerindo MPI' }),
      el('div', null, el('h1', { text: APP }), el('p', { text: 'EIGER ' + CFG.STORE_NAME })));
  }

  /* ---------- login & daftar ---------- */
  function viewLogin() {
    var tab = 'masuk';
    var box = el('div');
    var segIn = el('button', { type: 'button', 'aria-pressed': 'true', text: 'Masuk', onclick: function () { tab = 'masuk'; draw(); } });
    var segUp = el('button', { type: 'button', 'aria-pressed': 'false', text: 'Daftar akun', onclick: function () { tab = 'daftar'; draw(); } });
    function msg(text, ok) { return el('div', { class: 'form-msg ' + (ok ? 'ok' : 'err'), text: text }); }
    function draw() {
      segIn.setAttribute('aria-pressed', String(tab === 'masuk'));
      segUp.setAttribute('aria-pressed', String(tab === 'daftar'));
      box.replaceChildren(tab === 'masuk' ? formMasuk() : formDaftar());
    }
    function formMasuk() {
      var u = el('input', { id: 'lg-u', autocomplete: 'username', autocapitalize: 'none', placeholder: 'Username', required: true });
      var p = el('input', { id: 'lg-p', type: 'password', autocomplete: 'current-password', required: true });
      var out = el('div');
      var btn = el('button', { class: 'btn btn-primary btn-block', type: 'submit', text: 'Masuk' });
      var f = el('form', { onsubmit: function (e) {
        e.preventDefault(); btn.disabled = true; btn.textContent = 'Memeriksa…'; out.replaceChildren();
        api('login', { username: u.value, password: p.value }).then(function (d) {
          setSession(d.token, d.user); location.hash = '#/beranda'; render();
        }).catch(function (err) { out.replaceChildren(msg(err.message)); btn.disabled = false; btn.textContent = 'Masuk'; });
      } },
        el('div', { class: 'field' }, el('label', { for: 'lg-u', text: 'Username' }), u),
        el('div', { class: 'field' }, el('label', { for: 'lg-p', text: 'Password' }), p),
        btn, out,
        el('div', { class: 'auth-foot' }, 'Belum punya akun? ', el('a', { href: '#', onclick: function (e) { e.preventDefault(); tab = 'daftar'; draw(); }, text: 'Daftar di sini' })));
      return f;
    }
    function formDaftar() {
      var n = el('input', { id: 'rg-n', autocomplete: 'name', placeholder: 'Nama lengkap', required: true });
      var u = el('input', { id: 'rg-u', autocomplete: 'username', autocapitalize: 'none', placeholder: 'contoh: riska', required: true });
      var p = el('input', { id: 'rg-p', type: 'password', autocomplete: 'new-password', required: true, minlength: 6 });
      var p2 = el('input', { id: 'rg-p2', type: 'password', autocomplete: 'new-password', required: true });
      var out = el('div');
      var btn = el('button', { class: 'btn btn-primary btn-block', type: 'submit', text: 'Daftar' });
      return el('form', { onsubmit: function (e) {
        e.preventDefault(); out.replaceChildren();
        if (p.value !== p2.value) { out.replaceChildren(msg('Ulangi password tidak sama')); return; }
        btn.disabled = true; btn.textContent = 'Mendaftarkan…';
        api('register', { nama: n.value, username: u.value, password: p.value }).then(function (d) {
          if (d.status === 'aktif') {
            out.replaceChildren(msg('Akun admin berhasil dibuat. Silakan masuk.', true));
          } else {
            out.replaceChildren(msg('Pendaftaran terkirim. Akun bisa dipakai setelah disetujui admin.', true));
          }
          btn.textContent = 'Terdaftar';
          setTimeout(function () { tab = 'masuk'; draw(); }, 2500);
        }).catch(function (err) { out.replaceChildren(msg(err.message)); btn.disabled = false; btn.textContent = 'Daftar'; });
      } },
        el('div', { class: 'field' }, el('label', { for: 'rg-n', text: 'Nama lengkap' }), n),
        el('div', { class: 'field' }, el('label', { for: 'rg-u', text: 'Username' }), u,
          el('small', { text: '3–20 karakter: huruf kecil, angka, titik atau garis bawah' })),
        el('div', { class: 'field' }, el('label', { for: 'rg-p', text: 'Password' }), p, el('small', { text: 'Minimal 6 karakter' })),
        el('div', { class: 'field' }, el('label', { for: 'rg-p2', text: 'Ulangi password' }), p2),
        btn, out);
    }
    draw();
    return el('div', { class: 'auth' }, el('div', { class: 'auth-card' },
      brandBlock(), el('div', { class: 'seg', role: 'group', 'aria-label': 'Masuk atau daftar' }, segIn, segUp), box,
      el('div', { class: 'auth-foot' }, 'Khusus tim toko ' + CFG.STORE + ' · Dibuat oleh ', el('b', { text: 'Ali Muhammad Shobrun' }))));
  }

  /* ---------- data loader ---------- */
  /* Bootstrap: 1 request untuk data awal (user + notif + jadwal + monitoring).
   * Gagal -> null dan loaders jatuh ke endpoint per-fungsi seperti dulu. */
  var bootP = null;
  var bootRefresh = null; // dipasang Beranda: gambar ulang bagian yang memakai data bootstrap
  function applyBoot(d) {
    S.mon = d.mon; S.jadwal = d.jadwal; S.notif = d.notif;
    S.badges = (d.notif || {}).badges || S.badges;
    S.menunggu = (d.notif || {}).admin || 0;
    paintBadges();
  }
  function loadBootstrap() {
    if (!S.token) return Promise.resolve(null);
    if (bootP) return bootP;
    var cached = swrGet('bootstrap');
    if (cached) setSync(1);
    var fresh = api('bootstrap').then(function (d) {
      var berubah = !cached || JSON.stringify([cached.mon, cached.jadwal]) !== JSON.stringify([d.mon, d.jadwal]);
      applyBoot(d); swrSet('bootstrap', null, d);
      if (cached && berubah && bootRefresh) { try { bootRefresh(); } catch (e) { console.error(e); } }
      return d;
    }).catch(function () { if (!cached) bootP = null; return null; }).then(function (d) { if (cached) setSync(-1); return d; });
    if (cached) { applyBoot(cached); bootP = Promise.resolve(cached); } else bootP = fresh;
    return bootP;
  }
  function loadMon(tanggal) {
    return loadBootstrap().then(function () {
      if (S.mon && (!tanggal || tanggal.slice(0, 7) === S.mon.bulan)) {
        if (tanggal) S.mon.tanggal = tanggal;
        return S.mon;
      }
      return api('monitoring', { tanggal: tanggal || '' }).then(function (d) { S.mon = d; return d; });
    });
  }
  function loadJadwal() {
    return loadBootstrap().then(function () {
      if (S.jadwal) return S.jadwal;
      return api('jadwal').then(function (d) { S.jadwal = d; return d; });
    });
  }
  function loadInfo() {
    return api('info').then(function (d) { S.info = d; return d; });
  }
  function loadInfoSwr() { return apiSwr('info').then(function (d) { S.info = d; }); }
  function refreshMe() {
    api('me').then(function (u) {
      var changed = !S.user || S.user.role !== u.role;
      S.user = { username: u.username, nama: u.nama, role: u.role };
      store.set('user', JSON.stringify(S.user));
      if (changed) render();
    }).catch(function () {});
  }

  function errBox(err) { return el('div', { class: 'err-box', text: err.message || String(err) }); }

  /* ---------- komponen KPI ---------- */
  function kpi(label, sub, value, note, extra) {
    var c = achClass(value);
    var w = value == null || isNaN(value) ? 0 : Math.max(0, Math.min(1, value)) * 100;
    return el('div', { class: 'kpi' },
      el('div', { class: 'k-label' }, label, sub ? el('small', { text: sub }) : null),
      el('div', { class: 'k-val' }, el('b', { class: 'c-' + c, text: fPct(value) }),
        el('i', { class: 'k-bar' }, el('i', { class: 'bg-' + c, style: 'width:' + w.toFixed(1) + '%' })),
        note ? el('span', { text: note }) : null,
        extra ? el('em', { class: 'k-extra c-' + c, text: extra }) : null));
  }
  /** Kartu pencapaian: label menonjol + periode, persen besar, batang progres, Sales & Target. */
  function achCard(tag, ic, periode, A, extra) {
    var c = achClass(A.ach);
    var w = A.ach == null || isNaN(A.ach) ? 0 : Math.max(0, Math.min(1, A.ach)) * 100;
    return el('div', { class: 'ach-card' },
      el('div', { class: 'ach-top' },
        el('div', { class: 'ach-lab' }, el('b', null, icon(ic), tag), el('small', { text: periode })),
        el('div', { class: 'ach-pct c-' + c, text: fPct(A.ach) })),
      el('i', { class: 'ach-bar' }, el('i', { class: 'bg-' + c, style: 'width:' + w.toFixed(1) + '%' })),
      el('div', { class: 'ach-nums' },
        el('span', null, el('small', { text: 'Sales' }), el('b', { text: fRpShort(A.sales) })),
        el('span', { class: 'r' }, el('small', { text: 'Target' }), el('b', { text: fRpShort(A.target) }))),
      extra ? el('div', { class: 'ach-extra t-' + c, text: extra }) : null);
  }
  function achCards(d, sm) {
    var p = dParts(d.tanggal);
    return [achCard('Bulan ini', 'cal', BULAN[p.m - 1] + ' ' + p.y, sm.monthly, butuhPerHari(d, sm)),
      achCard('Kumulatif', 'trend', '1–' + p.d + ' ' + BUL3[p.m - 1], sm.kum),
      achCard('Harian', 'sun', dShort(d.tanggal), sm.daily)];
  }
  /** "Butuh Rp X/hari · N hari lagi" untuk mengejar target bulan. */
  function butuhPerHari(d, sm) {
    var p = dParts(d.tanggal), dim = new Date(Date.UTC(p.y, p.m, 0)).getUTCDate(), sisaHari = dim - p.d;
    var kurang = (sm.monthly.target || 0) - (sm.monthly.sales || 0);
    if (!sm.monthly.target) return null;
    if (kurang <= 0) return 'Target bulan ini sudah tercapai';
    if (sisaHari <= 0) return 'Kurang ' + fRpShort(kurang) + ' · bulan sudah berakhir';
    return 'Butuh ' + fRpShort(kurang / sisaHari) + '/hari · ' + sisaHari + ' hari lagi';
  }

  /* ---------- grafik batang harian ---------- */
  function dailyChart(data, mode) {
    var key = mode === 'netto' ? 'netto' : 'bruto';
    var p = dParts(data.tanggal);
    var nDays = new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
    var byDate = {};
    (data.harian || []).forEach(function (h) { byDate[h.tanggal] = h; });
    var items = [];
    for (var d = 1; d <= nDays; d++) {
      var iso = data.bulan + '-' + (d < 10 ? '0' : '') + d;
      var b = (data.bobot || {})[iso];
      var h = byDate[iso];
      items.push({ iso: iso, d: d, v: h ? h[key] : null, trx: h ? h.trx : null, t: data.target != null && b ? Math.round(data.target * b.harian) : null });
    }
    var wrap = el('div', { class: 'chart' });
    var tip = el('div', { class: 'tip' });
    // gambar setelah elemen tampil, supaya ukuran huruf mengikuti lebar layar
    requestAnimationFrame(function () { draw(Math.max(300, Math.round(wrap.clientWidth || 700))); });
    return wrap;

    function draw(W) {
    var H = W < 520 ? 220 : 260, ml = 40, mr = 6, mt = 12, mb = 24;
    var max = 0;
    items.forEach(function (i) { max = Math.max(max, i.v || 0, i.t || 0); });
    if (!max) max = 1;
    var step = niceStep(max / 4); var top = Math.ceil(max / step) * step;
    var y = function (v) { return mt + (H - mt - mb) * (1 - Math.max(0, v) / top); };
    var bw = (W - ml - mr) / nDays;
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Sales harian dibanding target harian');
    function s(tag, a) { var e = document.createElementNS(NS, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); svg.appendChild(e); return e; }
    for (var g = 0; g <= top + 1; g += step) {
      s('line', { x1: ml, x2: W - mr, y1: y(g), y2: y(g), stroke: '#E4E9F2' });
      var tx = s('text', { x: ml - 6, y: y(g) + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#5E6A85' });
      tx.textContent = g === 0 ? '0' : (g / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    }
    items.forEach(function (i, idx) {
      var x = ml + idx * bw;
      if (i.v != null) {
        var cls = i.t ? achClass(i.v / i.t) : 'none';
        var col = { good: '#12876A', warn: '#C98A00', bad: '#C2392B', none: '#16379A' }[cls];
        var r = s('rect', { x: x + bw * 0.18, y: y(i.v), width: bw * 0.64, height: Math.max(0, y(0) - y(i.v)), rx: Math.min(4, bw * 0.3), fill: col, opacity: i.iso === data.tanggal ? 1 : 0.82 });
        r.style.cursor = 'pointer';
      }
      if (i.t != null) s('line', { x1: x + bw * 0.08, x2: x + bw * 0.92, y1: y(i.t), y2: y(i.t), stroke: '#0A1A4F', 'stroke-width': 2, 'stroke-dasharray': '3 2' });
      if (i.d === 1 || i.d % (bw < 18 ? 5 : 2) === 1 || i.d === nDays) {
        var lt = s('text', { x: x + bw / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 11, fill: i.iso === data.tanggal ? '#0A1A4F' : '#5E6A85', 'font-weight': i.iso === data.tanggal ? 700 : 400 });
        lt.textContent = i.d;
      }
      var hit = s('rect', { x: x, y: mt, width: bw, height: H - mt - mb, fill: 'transparent' });
      hit.addEventListener('mousemove', function (ev) { showTip(ev, i); });
      hit.addEventListener('click', function (ev) { showTip(ev, i); });
      hit.addEventListener('mouseleave', function () { tip.style.display = 'none'; });
    });
    function showTip(ev, i) {
      tip.replaceChildren(el('b', { text: dLong(i.iso) }),
        el('div', { text: 'Sales: ' + (i.v == null ? '—' : fRpShort(i.v)) }),
        el('div', { text: 'Target: ' + (i.t == null ? '—' : fRpShort(i.t)) + (i.v != null && i.t ? ' · ' + fPct(i.v / i.t) : '') }),
        i.trx != null ? el('div', { text: i.trx + ' transaksi' }) : null);
      tip.style.display = 'block';
      var rect = wrap.getBoundingClientRect();
      var x = ev.clientX - rect.left, yy = ev.clientY - rect.top;
      tip.style.left = Math.max(0, Math.min(rect.width - tip.offsetWidth, x - tip.offsetWidth / 2)) + 'px';
      tip.style.top = Math.max(0, yy - tip.offsetHeight - 12) + 'px';
    }
    wrap.replaceChildren(svg, tip);
    }
  }
  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    var n = raw / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }

  /* ---------- Beranda ---------- */
  function viewBeranda(v) {
    var first = (S.user && S.user.nama || '').split(' ')[0];
    v.append(el('section', { class: 'hero' },
      el('div', null, el('h2', { text: 'Halo, ' + first + ' 👋' }), el('p', { text: dLong(todayJkt()) })),
      el('div', { class: 'hero-right', id: 'hero-info', text: nowJkt() })));
    var kpis = el('div', { class: 'grid grid-3' }, el('div', { class: 'skel' }), el('div', { class: 'skel' }), el('div', { class: 'skel' }));
    var admin = isAdmin();
    var fav = window.matchMedia('(min-width: 960px)').matches ? seringDipakai(8) : [];
    fav = fav.slice(0, fav.length >= 8 ? 8 : fav.length >= 4 ? 4 : 0);
    if (fav.length) v.append(el('div', { class: 'sec-lab', text: 'Paling sering dipakai' }), el('div', { class: 'fav-row' }, fav.map(function (a) {
      return el('a', { href: '#/' + a.x.id, class: 'fav-it', style: '--c:' + a.g.color }, el('span', { class: 'tile' }, icon(a.x.icon), badgeCount(a.x.id) ? badgeEl(badgeCount(a.x.id), 'tile-n') : null),
        el('span', null, el('b', { text: a.x.label }), el('small', { text: a.x.desc || a.g.label })));
    })));
    // Laptop lebar: dashboard 2 kolom (kiri = sales & data, kanan = tugas, kas, jadwal). HP: satu kolom seperti biasa.
    var lebar = window.matchMedia('(min-width: 1200px)').matches;
    var kiri = lebar ? el('div', { class: 'bd-kiri' }) : v, kanan = lebar ? el('div', { class: 'bd-kanan' }) : v;
    if (lebar) v.append(el('div', { class: 'beranda-dash' }, kiri, kanan));
    if (admin) kanan.append(adminCard()); else kanan.append(tugasCard());
    kanan.append(pengBanner());
    kanan.append(lipat('kas', 'Kas hari ini', kasCard()));
    if (!admin) { kanan.append(sayaCard()); (lebar ? kiri : v).append(hoBeranda()); }
    kiri.append(el('div', { class: 'sec-lab', text: 'Pencapaian sales' }), kpis);
    if (admin) kiri.append(hoBeranda());
    var row = lebar ? null : el('div', { class: 'grid grid-2 section' });
    var duty = el('a', { class: 'card duty-card', href: '#/jadwal', title: 'Buka jadwal lengkap' }, el('h3', { text: 'Bertugas hari ini' }), el('p', { class: 'sub', text: dLong(todayJkt()) }), el('div', { class: 'skel' }));
    var chartCard = el('div', { class: 'card chart-home' }, el('h3', { text: 'Sales harian bulan ini' }), el('p', { class: 'sub', text: 'Batang = sales, garis putus-putus = target harian' }), el('div', { class: 'skel' }));
    if (lebar) { chartCard.classList.add('section'); duty.classList.add('section'); kiri.append(chartCard); kanan.append(duty); }
    else { row.append(chartCard, duty); v.append(row); }
    var dokCard = el('a', { class: 'card dok-home section', href: '#/dokumentasi' }, el('div', { class: 'card-head' }, el('h3', { text: 'Dokumentasi hari ini' }), el('span', { class: 'duty-link' }, 'Unggah / lihat', icon('arrow'))), el('div', { class: 'skel', style: 'min-height:50px' }));
    apiSwr('dokList').then(function (d) {
      if (!d.siap && !d.items.length) { dokCard.remove(); return; }
      var tugas = ((S.notif && S.notif.items) || []).filter(function (x) { return /^live-dok-/.test(x.id); });
      dokCard.replaceChildren(el('div', { class: 'card-head' }, el('h3', null, 'Dokumentasi hari ini', tugas.length ? el('span', { class: 'tag tag-bad', style: 'margin-left:8px', text: 'Tugas kamu' }) : null), el('span', { class: 'duty-link' }, 'Unggah / lihat', icon('arrow'))), dokStatusEl(d));
      if (tugas.length) dokCard.setAttribute('href', tugas[0].link);
    }).catch(function () { dokCard.remove(); });
    kiri.append(lipat('dok', 'Dokumentasi hari ini', dokCard));
    kiri.append(lipat('ap', 'Apresiasi tim', apBeranda()));
    (lebar ? kiri : v).append(el('div', { class: 'quick section' },
      el('a', { href: '#/briefing' }, icon('sun'), 'Briefing Pagi', el('span', { text: 'Teks WA untuk tim' })),
      el('a', { href: '#/unggahdata' }, icon('upload'), 'Unggah Data', el('span', { text: 'DSR, By Bin, POS, CARE sekaligus' })),
      el('a', { href: '#/monitoring' }, icon('chart'), 'Monitoring', el('span', { text: 'Achievement & UPT' })),
      el('a', { href: '#/kas' }, icon('cash'), 'BAP Kas', el('span', { text: 'Isi saat closing' })),
      el('a', { href: '#/request' }, icon('cal'), 'Request Jadwal', el('span', { text: 'OFF, cuti, tukar shift' }))));

    apiSwr('info').then(function (info) {
      S.info = info;
      var h = $('#hero-info');
      if (!h) return;
      h.replaceChildren();
      if (info.unggahTerakhir) {
        var u = info.unggahTerakhir;
        h.append('Data sampai ', el('b', { text: dShort(info.dataSampai) }), el('br'),
          'Unggahan terakhir ' + fTime(u.waktu) + ' oleh ' + u.nama);
      } else h.append('Belum ada data. ', el('a', { href: '#/unggah', style: 'color:#fff;font-weight:700', text: 'Unggah DSR pertama →' }));
    }).catch(function () {});

    var drawBoot = function () {
    loadMon().then(function (d) {
      var sm = DSR.summarize(d, S.mode);
      var label = S.mode === 'netto' ? 'Netto' : 'Bruto';
      kpis.replaceChildren.apply(kpis, achCards(d, sm));
      chartCard.replaceChildren(el('h3', { text: 'Sales harian ' + BULAN[dParts(d.tanggal).m - 1] }),
        el('p', { class: 'sub', text: label + ' · batang = sales, garis putus-putus = target harian' }),
        d.harian.length ? dailyChart(d, S.mode) : el('div', { class: 'empty', text: 'Belum ada data bulan ini' }));
    }).catch(function (err) { kpis.replaceChildren(errBox(err)); chartCard.lastChild.replaceWith(el('div', { class: 'empty', text: '—' })); });

    loadJadwal().then(function (j) {
      var hi = j.hariIni || todayJkt();
      duty.replaceChildren(
        el('div', { class: 'duty-head' },
          el('div', null, el('h3', { text: 'Bertugas hari ini' }), el('p', { class: 'sub', text: dLong(hi) + (j.tab ? ' · tab ' + j.tab : '') })),
          el('span', { class: 'duty-link' }, 'Jadwal lengkap', icon('arrow'))),
        dutyBlock(j, hi), dutyBesok(j, addDays(hi, 1)));
    }).catch(function (err) { duty.lastChild.replaceWith(errBox(err)); });
    };
    drawBoot();
    bootRefresh = function () { if (!v.isConnected) { bootRefresh = null; return; } drawBoot(); if (v.__tugas) v.__tugas(); };
    v.__tugas = admin ? null : tugasRedraw;
  }

  /** Bungkus kartu Beranda agar bisa dilipat; pilihan diingat per HP. */
  function lipat(id, judul, isi) {
    var tutup = store.get('lipat.' + id) === '1';
    var w = el('div', { class: 'lipat' + (tutup ? ' tutup' : '') });
    var h = el('button', { type: 'button', class: 'lipat-h', 'aria-expanded': String(!tutup), onclick: function () {
      tutup = !tutup; w.classList.toggle('tutup', tutup); h.setAttribute('aria-expanded', String(!tutup)); store.set('lipat.' + id, tutup ? '1' : null);
    } }, el('span', { text: judul }), icon('chev'));
    w.append(h, el('div', { class: 'lipat-b' }, isi));
    return w;
  }

  /* ---------- Beranda: kartu sesuai peran ---------- */
  var JAM_SHIFT = { PD: '08.00–16.00', NS: '08.00–17.00', MC: '11.00–19.00', MD: '12.00–20.00', SC: '13.00–22.00', SB: '14.00–22.00' };
  var tugasRedraw = null;
  function shiftLabel(c) { return c ? (SHIFT_NAME[c] || c) + (JAM_SHIFT[c] ? ' · ' + JAM_SHIFT[c] : '') : 'Belum ada di jadwal'; }
  function tugasCard() {
    var box = el('div', { class: 'card tugas-card' }, el('div', { class: 'skel', style: 'min-height:70px' }));
    function draw() {
      Promise.all([loadJadwal().catch(function () { return null; }), loadBootstrap()]).then(function (r) {
        var j = r[0] || S.jadwal, hi = todayJkt();
        var me = j && j.staf ? j.staf.filter(function (x) { return isMe(x.nama); })[0] : null;
        var i = j ? j.tanggal.indexOf(hi) : -1;
        var sh = me && i >= 0 ? me.shift[i] : '', besok = me && i >= 0 && i + 1 < j.tanggal.length ? me.shift[i + 1] : '';
        var tugas = ((S.notif && S.notif.items) || []).filter(function (x) { return /^live-dok-/.test(x.id); });
        var libur = sh === 'OFF' || sh === 'CT';
        box.replaceChildren(
          el('div', { class: 'card-head' }, el('h3', { text: 'Tugasku hari ini' }), el('a', { class: 'duty-link', href: '#/jadwal' }, 'Jadwal', icon('arrow'))),
          el('div', { class: 'tugas-grid' },
            el('div', { class: 'tugas-sh t-' + shiftTone(sh || 'OFF') }, el('small', { text: 'Hari ini · ' + dDayName(hi) + ' ' + dShort(hi) }), el('b', { text: libur ? (sh === 'CT' ? 'Cuti' : 'Libur') + ' — selamat istirahat' : shiftLabel(sh) })),
            el('div', { class: 'tugas-sh t-' + shiftTone(besok || 'OFF') + ' soft' }, el('small', { text: 'Besok' }), el('b', { text: besok === 'OFF' ? 'Libur' : besok === 'CT' ? 'Cuti' : shiftLabel(besok) }))),
          tugas.length ? el('ul', { class: 'tugas-list' }, tugas.map(function (x) {
            return el('li', null, el('a', { href: x.link || '#/dokumentasi' }, icon('video'), el('span', null, el('b', { text: x.judul }), x.isi ? el('small', { text: x.isi }) : null), icon('arrow')));
          })) : (sh && !libur ? el('p', { class: 'muted', style: 'margin:10px 0 0;font-size:13px', text: '✓ Tidak ada tugas video yang tertunda.' }) : null));
      });
    }
    tugasRedraw = draw;
    draw();
    return box;
  }
  function adminCard() {
    var box = el('div', { class: 'card admin-home' });
    var tPers = el('a', { class: 'adm-tile', href: '#/persetujuan' }), tData = el('a', { class: 'adm-tile', href: '#/kesehatan' }), tJad = el('a', { class: 'adm-tile', href: '#/jadwaldraf' });
    var issues = el('div');
    box.append(el('div', { class: 'card-head' }, el('h3', { text: 'Ringkasan admin' }), el('span', { class: 'tag', text: 'Store Leader' })),
      el('div', { class: 'adm-grid' }, tPers, tData, tJad), issues);
    function tile(t, label, val, sub, tone) { t.className = 'adm-tile t-' + tone; t.replaceChildren(el('small', { text: label }), el('b', { text: val }), el('span', { text: sub })); }
    tile(tPers, 'Persetujuan', '…', 'memuat', 'n'); tile(tData, 'Kesehatan data', '…', 'memuat', 'n'); tile(tJad, 'Jadwal periode depan', '…', 'memuat', 'n');
    function pers() {
      var b = S.badges || {}, n = (b.admin || 0) + (b.request || 0) + (b.tukar || 0);
      tile(tPers, 'Persetujuan', n ? n + ' menunggu' : 'Beres', n ? [b.request ? b.request + ' request' : '', b.tukar ? b.tukar + ' tukar' : '', b.admin ? b.admin + ' akun' : ''].filter(Boolean).join(' · ') : 'tidak ada yang menunggu', n ? 'warn' : 'good');
    }
    loadBootstrap().then(pers);
    apiSwr('kesehatan').then(function (d) {
      var bad = d.cek.filter(function (c) { return c.status === 'bad'; }), warn = d.cek.filter(function (c) { return c.status === 'warn'; });
      tile(tData, 'Kesehatan data', bad.length ? bad.length + ' masalah' : warn.length ? warn.length + ' perlu dicek' : 'Semua baik', d.cek.filter(function (c) { return c.nama === 'DSR sampai tanggal'; }).map(function (c) { return 'DSR sampai ' + c.nilai; })[0] || '', bad.length ? 'bad' : warn.length ? 'warn' : 'good');
      var top = bad.concat(warn).slice(0, 3);
      issues.replaceChildren(top.length ? el('ul', { class: 'adm-issues' }, top.map(function (c) {
        return el('li', { class: 'st-' + c.status }, el('a', { href: c.link || '#/kesehatan' }, el('b', { text: c.nama }), ' — ' + c.nilai + (c.ket ? ' · ' + c.ket : '')));
      })) : null);
      pers();
    }).catch(function () { tile(tData, 'Kesehatan data', '—', 'tidak terbaca', 'n'); });
    apiSwr('jdDraf').then(function (d) {
      var dr = d.draf, pi = d.periode;
      if (!dr) tile(tJad, 'Jadwal ' + pi.label, d.tabAda ? 'Sudah di sheet' : 'Belum ada draf', d.tabAda ? 'dibuat di luar web' : 'ketuk untuk menyusun', d.tabAda ? 'good' : 'warn');
      else {
        var merah = ((dr.data && dr.data.catatan) || []).filter(function (c) { return c.level === 'merah'; }).length;
        tile(tJad, 'Jadwal ' + pi.label, dr.status === 'terbit' ? 'Sudah terbit' : 'Draf, belum terbit', dr.status === 'terbit' ? 'tim sudah bisa melihat' : (merah ? merah + ' catatan merah · ' : '') + 'cek lalu terbitkan', dr.status === 'terbit' ? 'good' : 'warn');
      }
    }).catch(function () { tile(tJad, 'Jadwal periode depan', '—', 'tidak terbaca', 'n'); });
    return box;
  }

  var SHIFT_NAME = { PD: 'Pagi (PD)', NS: 'NS', MC: 'MC', MD: 'Middle (MD)', SC: 'SC', SB: 'Siang (SB)', OFF: 'Libur', CT: 'Cuti' };
  var SHIFT_SHORT = { PD: 'Pagi', SB: 'Siang', MD: 'Middle', OFF: 'Libur', CT: 'Cuti' };
  var SHIFT_ORDER = ['PD', 'NS', 'MC', 'MD', 'SC', 'SB', 'OFF', 'CT'];
  var AV_COLORS = ['#2F6FDB', '#E0703A', '#1E9E74', '#8B5CF6', '#D9467A', '#0E9AA7', '#B7791F', '#4B5BD6'];
  function shiftTone(c) { return c === 'PD' ? 'pagi' : c === 'SB' ? 'siang' : (c === 'MD' || c === 'MC' || c === 'NS' || c === 'SC') ? 'middle' : 'off'; }
  function shiftIcon(c) { var t = shiftTone(c); return t === 'pagi' ? 'sun' : t === 'siang' ? 'sunset' : t === 'middle' ? 'sun' : 'coffee'; }
  function firstName(n) { return shortName(n).split(' ')[0]; }
  function shortName(n) { return titleCase(String(n).replace(/\s+/g, ' ').trim()).split(' ').slice(0, 2).join(' '); }
  function initials(n) { var w = String(n).replace(/[^A-Za-z\s]/g, '').trim().split(/\s+/); return ((w[0] || '')[0] || '').toUpperCase() + ((w[1] || '')[0] || '').toUpperCase(); }
  function avColor(n) { var h = 0; String(n).split('').forEach(function (ch) { h = (h * 31 + ch.charCodeAt(0)) >>> 0; }); return AV_COLORS[h % AV_COLORS.length]; }
  function isMe(n) {
    if (!S.user) return false;
    var a = String(n).toUpperCase().replace(/[^A-Z\s]/g, '').trim().split(/\s+/);
    var b = String(S.user.nama || '').toUpperCase().replace(/[^A-Z\s]/g, '').trim().split(/\s+/);
    if (!a[0] || !b[0] || a[0] !== b[0]) return false;
    return a.length < 2 || b.length < 2 || a[1] === b[1];
  }
  function addDays(d, k) { var p = dParts(d); var x = new Date(Date.UTC(p.y, p.m - 1, p.d + k)); return x.toISOString().slice(0, 10); }
  function groupShift(j, i) {
    var by = {};
    j.staf.forEach(function (s) { var c = String(s.shift[i] || '').trim().toUpperCase() || '—'; (by[c] = by[c] || []).push(s.nama); });
    var codes = Object.keys(by).sort(function (a, b) { return (SHIFT_ORDER.indexOf(a) + 1 || 50) - (SHIFT_ORDER.indexOf(b) + 1 || 50); });
    return { by: by, codes: codes };
  }
  function dutyBlock(j, day) {
    var i = (j.tanggal || []).indexOf(day);
    if (i < 0) return el('div', { class: 'empty', text: 'Tanggal ini tidak ada di tab jadwal terbaru' });
    var g = groupShift(j, i);
    var work = g.codes.filter(function (c) { return shiftTone(c) !== 'off'; });
    var off = g.codes.filter(function (c) { return shiftTone(c) === 'off'; });
    var person = function (n) {
      var me = isMe(n);
      return el('li', { class: me ? 'me' : null },
        el('span', { class: 'av', style: 'background:' + avColor(n), text: initials(n) }),
        el('span', { class: 'nm', text: firstName(n) }),
        me ? el('span', { class: 'me-tag', text: 'Kamu' }) : null);
    };
    return el('div', { class: 'duty-wrap' },
      work.length ? el('div', { class: 'duty' }, work.map(function (c) {
        return el('div', { class: 'duty-col t-' + shiftTone(c) },
          el('div', { class: 'duty-top' },
            el('span', { class: 'duty-ic' }, icon(shiftIcon(c))),
            el('h4', { text: SHIFT_NAME[c] || c }),
            el('span', { class: 'duty-n', text: g.by[c].length + ' orang' })),
          el('ul', null, g.by[c].map(person)));
      })) : el('div', { class: 'empty', text: 'Tidak ada yang bertugas' }),
      off.map(function (c) {
        return el('div', { class: 'duty-off' },
          el('span', { class: 'duty-off-k' }, icon('coffee'), SHIFT_SHORT[c] || SHIFT_NAME[c] || c),
          el('ul', null, g.by[c].map(person)));
      }));
  }
  function dutyBesok(j, day) {
    var i = (j.tanggal || []).indexOf(day);
    var box = el('div', { class: 'duty-next' }, el('div', { class: 'duty-next-h' }, el('b', { text: 'Besok' }), el('span', { text: dLong(day) })));
    if (i < 0) { box.append(el('p', { class: 'muted', text: 'Jadwal besok ada di tab periode berikutnya.' })); return box; }
    var g = groupShift(j, i);
    box.append(el('div', { class: 'duty-next-list' }, g.codes.map(function (c) {
      return el('div', { class: 'dn-row t-' + shiftTone(c) },
        el('span', { class: 'dn-k' }, icon(shiftIcon(c)), SHIFT_SHORT[c] || c),
        el('span', { class: 'dn-v', text: g.by[c].map(function (n) { return shortName(n).split(' ')[0]; }).join(', ') }));
    })));
    return box;
  }
  function titleCase(s) { return String(s).toLowerCase().replace(/(^|\s)\S/g, function (m) { return m.toUpperCase(); }); }

  /* ---------- Monitoring Sales ---------- */
  function viewMonitoring(v) {
    var hero = el('section', { class: 'hero hero-sm' },
      el('div', null, el('h2', { id: 'mon-h', text: CFG.STORE_NAME }), el('p', { id: 'mon-sub', text: 'Memuat…' })));
    var date = el('input', { type: 'date', id: 'mon-date', 'aria-label': 'Tanggal laporan' });
    var dateTxt = el('b', { text: '…' });
    var segMode = segmented([['netto', 'Netto'], ['bruto', 'Bruto']], S.mode, function (m) { S.mode = m; store.set('mode', m); draw(); });
    var body = el('div', null, el('div', { class: 'grid grid-3' }, el('div', { class: 'skel' }), el('div', { class: 'skel' }), el('div', { class: 'skel' })));
    v.append(hero,
      el('div', { class: 'mini-bar' }, el('label', { class: 'mini-date' }, icon('cal'), dateTxt, date), segMode), body);

    date.addEventListener('change', function () {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value)) return;
      body.style.opacity = .5;
      loadMon(date.value).then(function () { body.style.opacity = 1; draw(); }).catch(function (e) { body.style.opacity = 1; toast(e.message, true); });
    });

    function draw() {
      var d = S.mon;
      if (!d) return;
      date.value = d.tanggal; dateTxt.textContent = dShort(d.tanggal);
      date.max = d.dataSampai > todayJkt() ? d.dataSampai : todayJkt();
      var sm = DSR.summarize(d, S.mode);
      var p = dParts(d.tanggal);
      $('#mon-sub').textContent = 'Laporan ' + dLong(d.tanggal) + ' · ' + (S.mode === 'netto' ? 'Netto' : 'Bruto') + ' · data sampai ' + dShort(d.dataSampai);
      var warn = [];
      if (d.target == null) warn.push('Target bulan ini belum tersedia di sheet Target Jateng 01, jadi achievement belum bisa dihitung.' + (isAdmin() ? ' Admin bisa mengisinya manual di Admin → Target.' : ''));
      else if (!sm.bobot) warn.push('Bobot untuk tanggal ini belum ada di sheet Target Jateng 01.');
      if (d.target != null && /^manual/.test(d.targetSumber || '')) warn.push('Target bulan ini diisi manual oleh admin' + (d.targetSumber === 'manual (sementara)' ? ' (sementara, otomatis diganti begitu target Jateng 01 terbit).' : '.'));
      if (d.tanggal > d.dataSampai) warn.push('Data DSR baru tersedia sampai ' + dShort(d.dataSampai) + '. Unggah DSR terbaru supaya angkanya lengkap.');

      body.replaceChildren(
        warn.length ? el('div', { class: 'err-box', style: 'background:#FCF3DC;color:#8A5F00' }, warn.map(function (w) { return el('div', { text: w }); })) : null,
        el('div', { class: 'grid grid-3' },
          achCards(d, sm)),
        el('div', { class: 'card section only-wide', style: 'padding:0;overflow:hidden' }, el('div', { class: 'scroll-x' }, monTable(sm))),
        el('div', { class: 'grid grid-2 section only-narrow' }, monCard('Kumulatif 1–' + p.d + ' ' + BUL3[p.m - 1], sm.kum), monCard('Harian ' + dShort(d.tanggal), sm.daily),
          monCard('Bulan ' + BULAN[p.m - 1], sm.monthly, true)),
        el('div', { class: 'legend' },
          el('span', null, el('i', { class: 'bg-good' }), '≥100%'), el('span', null, el('i', { class: 'bg-warn' }), '95–99,9%'), el('span', null, el('i', { class: 'bg-bad' }), 'di bawah 95%')),
        el('div', { class: 'wa-actions', style: 'margin:12px 0 4px' },
          el('a', { class: 'btn btn-wa', href: '#/pica' }, icon('whatsapp'), 'Laporan WA & Analisa PICA')),
        el('p', { class: 'note', text: (sm.bobot ? 'Bobot kumulatif ' + fPct(sm.bobot.kumulatif) + ' · ' : '') + 'Sales = ' + (S.mode === 'netto' ? 'Net Amount' : 'Gross Amount') + ' barang dagangan EIGER (paper bag, voucher, jasa & packing tidak dihitung; retur mengurangi), sama dengan Monitoring Sales Integrated Hub Jateng 01. UPT = qty ÷ jumlah transaksi. Basket = sales ÷ jumlah transaksi. Target kumulatif = target bulan × bobot kumulatif s/d tanggal laporan. Target harian = target bulan × bobot hari itu.' }),
        el('div', { class: 'card section' }, el('h3', { text: 'Sales harian ' + BULAN[p.m - 1] + ' ' + p.y }),
          el('p', { class: 'sub', text: 'Batang = sales (warna sesuai achievement), garis putus-putus = target harian. Ketuk batang untuk detail.' }),
          d.harian.length ? dailyChart(d, S.mode) : el('div', { class: 'empty', text: 'Belum ada data bulan ini' })),
        el('div', { class: 'card section', style: 'padding:0;overflow:hidden' },
          el('div', { style: 'padding:18px 18px 4px' }, el('h3', { text: 'Rincian per hari' })),
          el('div', { class: 'scroll-x' }, dailyTable(d))));
    }

    loadMon().then(draw).catch(function (err) { body.replaceChildren(errBox(err)); $('#mon-sub').textContent = ''; });
  }

  function segmented(opts, val, onChange) {
    var btns = opts.map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(o[0] === val), text: o[1], onclick: function () {
        btns.forEach(function (b) { b.setAttribute('aria-pressed', String(b === this)); }, this);
        onChange(o[0]);
      } });
    });
    return el('div', { class: 'seg', role: 'group' }, btns);
  }

  function monCard(title, x, monthOnly) {
    var c = achClass(x.ach);
    var kv = function (k, val, cls) { return el('div', { class: 'kv' }, el('span', { text: k }), el('b', { class: 'num ' + (cls || ''), text: val })); };
    return el('div', { class: 'card mon-card' },
      el('div', { class: 'card-head' }, el('h3', { text: title }), el('span', { class: 'tag tag-' + (c === 'none' ? 'x' : c), text: fPct(x.ach, 2) })),
      el('div', { class: 'kvs' },
        kv('Target', fRp(x.target)), kv('Sales', fRp(x.sales)),
        kv('Selisih', x.diff == null ? '—' : (x.diff >= 0 ? '+' : '') + fRp(x.diff), x.diff == null ? '' : x.diff >= 0 ? 'c-good' : 'c-bad'),
        monthOnly ? null : kv('Transaksi', fNum(x.trx)),
        monthOnly ? null : kv('UPT', fDec(x.upt)), monthOnly ? null : kv('Basket', fRp(x.basket))));
  }

  function monTable(sm) {
    var achTd = function (v) { var c = achClass(v); return [el('td', { class: 'bar bg-' + (c === 'none' ? 'x' : c) }), el('td', { class: 'n', text: fPct(v, 2) })]; };
    var diffTd = function (v) { return el('td', { class: 'n ' + (v == null ? '' : v >= 0 ? 'cell-good c-good' : 'cell-bad c-bad'), text: v == null ? '—' : fRp(v) }); };
    function row(cls) {
      return el('tr', { class: cls || null },
        el('td', { class: 'sticky-col', text: cls ? '' : CFG.STORE }),
        el('td', { text: cls ? 'TOTAL' : 'EIGER Store ' + CFG.STORE_NAME, style: 'white-space:normal;min-width:180px;font-weight:600' }),
        el('td', { class: 'n', text: fRp(sm.monthly.target) }), el('td', { class: 'n', text: fPct(sm.monthly.ach, 2) }),
        el('td', { class: 'n', text: fRp(sm.kum.target) }), el('td', { class: 'n', text: fRp(sm.kum.sales) }), achTd(sm.kum.ach), diffTd(sm.kum.diff),
        el('td', { class: 'n', text: fDec(sm.kum.upt) }), el('td', { class: 'n', text: fRp(sm.kum.basket) }),
        el('td', { class: 'n', text: fRp(sm.daily.target) }), el('td', { class: 'n', text: fRp(sm.daily.sales) }), achTd(sm.daily.ach), diffTd(sm.daily.diff),
        el('td', { class: 'n', text: fDec(sm.daily.upt) }), el('td', { class: 'n', text: fRp(sm.daily.basket) }));
    }
    return el('table', { class: 't' },
      el('thead', null,
        el('tr', null, el('th', { rowspan: 2, class: 'sticky-col', text: 'Site' }), el('th', { rowspan: 2, text: 'Store' }),
          el('th', { colspan: 2, class: 'grp', text: 'Monthly Sales' }), el('th', { colspan: 7, class: 'grp', text: 'Kumulatif Sales' }), el('th', { colspan: 7, class: 'grp', text: 'Daily Sales' })),
        el('tr', { class: 'sub-head' },
          ['Target', '%Ach', 'Target', 'Sales', '', '%Ach', 'Diff', 'UPT', 'Basket', 'Target', 'Sales', '', '%Ach', 'Diff', 'UPT', 'Basket'].map(function (t, i) {
            return el('th', { class: t ? 'n' : 'bar', text: t });
          }))),
      el('tbody', null, row(), row('total')));
  }

  function dailyTable(d) {
    var key = S.mode === 'netto' ? 'netto' : 'bruto';
    var p = dParts(d.tanggal);
    var nDays = new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
    var by = {}; d.harian.forEach(function (h) { by[h.tanggal] = h; });
    var rows = [], cum = 0, cumT = 0;
    for (var i = 1; i <= nDays; i++) {
      var iso = d.bulan + '-' + (i < 10 ? '0' : '') + i;
      if (iso > d.tanggal) break;
      var h = by[iso] || { bruto: 0, netto: 0, trx: 0, qty: 0 };
      var b = (d.bobot || {})[iso];
      var t = d.target != null && b ? Math.round(d.target * b.harian) : null;
      cum += h[key]; cumT = d.target != null && b ? Math.round(d.target * b.kumulatif) : null;
      var ach = t ? h[key] / t : null, achC = cumT ? cum / cumT : null;
      rows.push(el('tr', null,
        el('td', { class: 'sticky-col', text: dDayName(iso) + ' ' + i }),
        el('td', { class: 'n', text: fRp(t) }), el('td', { class: 'n', text: fRp(h[key]) }),
        el('td', { class: 'n c-' + achClass(ach), text: fPct(ach) }),
        el('td', { class: 'n', text: fNum(h.trx) }), el('td', { class: 'n', text: fDec(h.trx ? h.qty / h.trx : null) }),
        el('td', { class: 'n', text: fRp(h.trx ? h[key] / h.trx : null) }),
        el('td', { class: 'n', text: fRp(cum) }), el('td', { class: 'n c-' + achClass(achC), text: fPct(achC) })));
    }
    rows.reverse();
    return el('table', { class: 't' },
      el('thead', null, el('tr', null, ['Tanggal', 'Target', 'Sales', '%Ach', 'Trx', 'UPT', 'Basket', 'Kumulatif', '%Ach kum.'].map(function (t, i) {
        return el('th', { class: i ? 'n' : 'sticky-col', text: t });
      }))),
      el('tbody', null, rows));
  }

  /* ---------- Unggah DSR ---------- */
  function statEl(label, val, wide) { return el('div', { class: 'stat' + (wide ? ' wide' : '') }, el('span', { text: label }), el('b', { text: val })); }
  function dsrProses(file, area, onDone) {
    area.replaceChildren(el('div', { class: 'file-row' }, el('span', { class: 'file-ic' }, icon('file')),
      el('div', null, el('b', { text: file.name }), el('span', { text: 'Membaca file…' }))));
    if (!window.XLSX) { area.replaceChildren(errBox(new Error('Pembaca Excel belum termuat. Periksa koneksi lalu muat ulang halaman.'))); return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var wb = XLSX.read(new Uint8Array(reader.result), { type: 'array', cellDates: false });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
        var parsed = DSR.parse(aoa, { SSF: XLSX.SSF });
        if (!parsed.rows.length) throw new Error('Tidak ada baris transaksi di file ini.');
        dsrPreview(file, parsed, area, onDone);
      } catch (err) { area.replaceChildren(errBox(err)); }
    };
    reader.onerror = function () { area.replaceChildren(errBox(new Error('File tidak bisa dibaca'))); };
    reader.readAsArrayBuffer(file);
  }

  function dsrPreview(file, parsed, area, onDone) {
    var rows = parsed.rows;
    var inv = {}; rows.forEach(function (r) { inv[r.invoice] = 1; });
    var dates = rows.map(function (r) { return r.tanggal; }).sort();
    var agg = DSR.aggregateDaily(rows);
    var bruto = agg.reduce(function (s, x) { return s + x.bruto; }, 0), netto = agg.reduce(function (s, x) { return s + x.netto; }, 0);
    var okStore = !parsed.lokasi || parsed.lokasi.indexOf(CFG.STORE) >= 0;
    var btn = el('button', { class: 'btn btn-orange btn-block', disabled: !okStore }, icon('upload'), 'Unggah sekarang');
    var bar = el('div', { class: 'progress hide' }, el('i'));
    var out = el('div');
    area.replaceChildren(
      el('div', { class: 'file-row' }, el('span', { class: 'file-ic ok' }, icon('file')),
        el('div', null, el('b', { text: file.name }), el('span', { text: parsed.lokasi || 'Lokasi tidak tertulis di file' }))),
      !okStore ? errBox(new Error('File ini bukan DSR toko ' + CFG.STORE + '.')) : null,
      el('div', { class: 'stats' },
        statEl('Periode', dShort(dates[0]) + ' – ' + dShort(dates[dates.length - 1]), true),
        statEl('Transaksi', fNum(Object.keys(inv).length) + ' invoice'),
        statEl('Baris item', fNum(rows.length)),
        statEl('Sales bruto', fRpShort(bruto)), statEl('Sales netto', fRpShort(netto))),
      parsed.bad ? el('p', { class: 'muted', text: parsed.bad + ' baris dilewati karena tanggalnya tidak terbaca.' }) : null,
      btn, bar, out);
    btn.addEventListener('click', function () {
      btn.disabled = true; btn.lastChild.textContent = 'Menyiapkan…'; bar.classList.remove('hide');
      prepareRows(rows).then(function (arrs) {
        btn.lastChild.textContent = 'Mengunggah…';
        bar.firstChild.style.width = '35%';
        var slow = setTimeout(function () { bar.firstChild.style.width = '80%'; }, 4000);
        return api('upload', { rows: arrs, lokasi: parsed.lokasi, fileName: file.name }).then(function (res) {
          clearTimeout(slow);
          bar.firstChild.style.width = '100%';
          S.mon = null; S.info = null;
          area.replaceChildren(el('div', { class: 'done' },
            el('span', { class: 'done-ic' }, icon('check')),
            el('h3', { text: 'Data berhasil diperbarui' }),
            el('p', { class: 'muted', text: dShort(res.dari) + ' – ' + dShort(res.sampai) }),
            el('div', { class: 'stats stats-3' }, statEl('Invoice baru', fNum(res.baru)), statEl('Diperbarui', fNum(res.diperbarui)), statEl('Sudah ada', fNum(res.sama))),
            el('a', { class: 'btn btn-primary btn-block', href: '#/monitoring', text: 'Lihat Monitoring Sales' })));
          if (onDone) onDone();
        }, function (err) { clearTimeout(slow); throw err; });
      }).catch(function (err) {
        bar.classList.add('hide'); btn.disabled = false; btn.lastChild.textContent = 'Coba unggah lagi';
        out.replaceChildren(errBox(err));
      });
    });
  }


  function viewUnggah(v) {
    pageHead(v, 'Unggah DSR', 'Perbarui data penjualan dari file Item DSR Report.');

    var input = el('input', { type: 'file', accept: '.xlsx,.xls,.csv', id: 'dsr-file' });
    var drop = el('label', { class: 'drop', for: 'dsr-file' },
      el('span', { class: 'drop-ic' }, icon('upload')),
      el('span', { class: 'drop-txt' }, el('b', { text: 'Pilih file DSR' }), el('span', { text: 'Format .xlsx · ketuk atau seret & lepas ke sini' })),
      input);
    var area = el('div');
    var steps = el('ol', { class: 'steps' },
      el('li', null, el('b', { text: 'Unduh' }), ' Item DSR Report dari sistem (rentang tanggal bebas).'),
      el('li', null, el('b', { text: 'Pilih file' }), ' di sini, lalu cek ringkasannya.'),
      el('li', null, el('b', { text: 'Unggah.' }), ' Invoice yang sudah ada tidak akan dobel.'));
    var hist = el('div', { class: 'card section' }, el('h3', { text: 'Riwayat unggahan' }), el('div', { class: 'skel', style: 'margin-top:12px;min-height:60px' }));
    v.append(el('div', { class: 'grid grid-up' },
      el('div', { class: 'card' }, drop, area),
      el('div', { class: 'card card-soft' }, el('h3', { text: 'Cara unggah' }), steps,
        el('p', { class: 'note', text: 'Nama, nomor HP dan email customer tidak dikirim. Yang disimpan hanya kode customer acak dan nama untuk rekap belanja.' }))),
      hist);

    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]); });
    input.addEventListener('change', function () { if (input.files[0]) handle(input.files[0]); input.value = ''; });

    function handle(file) { dsrProses(file, area, loadHist); }

    function stat(label, val, wide) { return el('div', { class: 'stat' + (wide ? ' wide' : '') }, el('span', { text: label }), el('b', { text: val })); }

    function loadHist() {
      api('uploads').then(function (list) {
        hist.replaceChildren(el('div', { class: 'card-head' }, el('h3', { text: 'Riwayat unggahan' }), el('span', { class: 'muted', style: 'font-size:13px', text: list.length + ' terakhir' })),
          list.length ? el('ul', { class: 'hist' }, list.map(function (u) {
            return el('li', null,
              el('span', { class: 'avatar', text: initials(u.nama) }),
              el('div', { class: 'hist-main' },
                el('div', { class: 'hist-top' }, el('b', { text: u.nama }), el('span', { class: 'muted', text: fTime(u.waktu) })),
                el('div', { class: 'muted', text: 'Data ' + dShort(u.dari) + ' – ' + dShort(u.sampai) }),
                el('div', { class: 'tags' },
                  el('span', { class: 'tag tag-good', text: '+' + fNum(u.baru) + ' baru' }),
                  u.diperbarui ? el('span', { class: 'tag tag-warn', text: fNum(u.diperbarui) + ' diperbarui' }) : null,
                  el('span', { class: 'tag', text: fNum(u.sama) + ' sudah ada' }))));
          })) : el('div', { class: 'empty', text: 'Belum ada unggahan' }));
      }).catch(function (err) { hist.replaceChildren(el('h3', { text: 'Riwayat unggahan' }), errBox(err)); });
    }
    loadHist();
  }

  function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
  function fTime(s) { s = String(s || ''); if (s.length < 16) return s; var p = dParts(s.slice(0, 10)); return p.d + ' ' + BUL3[p.m - 1] + ' ' + s.slice(11, 16); }

  /** Ubah baris jadi array untuk dikirim; data customer diganti kode acak (hash). */
  function prepareRows(rows) {
    var cache = {};
    var subtle = window.crypto && window.crypto.subtle;
    function key(src) {
      if (!src) return Promise.resolve('');
      if (cache[src]) return cache[src];
      cache[src] = subtle ? subtle.digest('SHA-256', new TextEncoder().encode('hub2299|' + src)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf).slice(0, 8), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      }) : Promise.resolve(src.split('').reduce(function (h, c) { return ((h << 5) - h + c.charCodeAt(0)) | 0; }, 0).toString(16));
      return cache[src];
    }
    return Promise.all(rows.map(function (r) {
      return key(DSR.custSource(r)).then(function (k) { var c = Object.assign({}, r, { cust_key: k }); return DSR.toArray(c); });
    }));
  }

  /* ---------- Cek Kas Till ---------- */
  var PECAHAN = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100];
  function parseRp(s) { var n = Number(String(s || '').replace(/[^0-9]/g, '')); return isNaN(n) ? 0 : n; }
  function rpInput(id, value, onChange, placeholder) {
    var inp = el('input', { id: id, inputmode: 'numeric', autocomplete: 'off', placeholder: placeholder || '0', value: value ? nf.format(value) : '' });
    inp.addEventListener('input', function () {
      var n = parseRp(inp.value);
      inp.value = n ? nf.format(n) : '';
      onChange(n);
    });
    return el('div', { class: 'rp-input' }, el('span', { text: 'Rp' }), inp);
  }

  /* ---------- BAP Kas harian (closing) ---------- */
  var BAP_POS = [
    { id: 'floating', label: 'Floating', judul: 'Floating Cash', desc: 'Modal besar (cadangan uang kembalian)', cepat: true },
    { id: 'float_till', label: 'Float to Till', judul: 'Float to Till', desc: 'Modal di laci kasir untuk besok pagi', cepat: true },
    { id: 'cash_till', label: 'Cash at Till', judul: 'Cash at Till', desc: 'Penjualan tunai hari ini (di luar modal), lalu dipindah ke brankas' },
    { id: 'safe', label: 'Store Safe', judul: 'Store Safe', desc: 'Uang di brankas yang belum disetor, tidak termasuk Cash at Till hari ini', cepat: true },
    { id: 'petty', label: 'Petty Cash', judul: 'Petty Cash', desc: 'Kas kecil toko, dicocokkan dengan saldo di CARE', cepat: true }
  ];
  function rpx(n) { return n == null ? '—' : 'Rp ' + nf.format(n); }
  function sumPec(o) { return PECAHAN.reduce(function (s, p) { return s + ((o || {})[p] || 0) * p; }, 0); }
  function qparam(k) { var m = location.hash.match(new RegExp('[?&]' + k + '=([^&]*)')); return m ? decodeURIComponent(m[1]) : ''; }
  function selTag(s, pasText) {
    if (s == null) return el('span', { class: 'tag', text: 'Belum ada pembanding' });
    if (s === 0) return el('span', { class: 'tag tag-good', text: pasText || 'Pas' });
    return el('span', { class: 'tag ' + (s < 0 ? 'tag-bad' : 'tag-warn'), text: (s < 0 ? 'Kurang ' : 'Lebih ') + rpx(Math.abs(s)) });
  }
  function tglBapLabel(t) { return dDayName(t) + ', ' + dLong(t).replace(/^\w+,\s*/, ''); }
  var PEC_BESAR = [100000, 50000];
  var KOMP_STD = { 20000: 8, 10000: 15, 5000: 30, 2000: 50, 1000: 30, 500: 20 };
  function pecBersih(o) { var r = {}; PECAHAN.forEach(function (d) { if ((o || {})[d] > 0) r[d] = o[d]; }); return r; }
  function pecTeks(o) { return PECAHAN.filter(function (d) { return (o || {})[d]; }).map(function (d) { return o[d] + ' × ' + nf.format(d); }).join(', '); }
  /** Cari lembar dari stok yang jumlahnya pas G. naik=true mulai pecahan kecil (enak untuk kembalian), false mulai yang besar (lembar sedikit). */
  function tukarPas(st, G, kecil, naik) {
    if (G <= 0) return G === 0 ? {} : null;
    var ds = PECAHAN.filter(function (d) { return (st[d] || 0) > 0 && (!kecil || PEC_BESAR.indexOf(d) < 0); });
    if (naik) ds.reverse();
    var hasil = null, langkah = 0;
    (function cari(i, sisa, pakai) {
      if (hasil || langkah++ > 5000) return;
      if (sisa === 0) { hasil = Object.assign({}, pakai); return; }
      if (i >= ds.length) return;
      var d = ds[i], mx = Math.min(st[d], Math.floor(sisa / d));
      for (var n = mx; n >= 0 && !hasil; n--) { if (n) pakai[d] = n; else delete pakai[d]; cari(i + 1, sisa - n * d, pakai); }
      delete pakai[d];
    })(0, G, {});
    return hasil;
  }
  /** Saran Float to Till untuk besok, diambil dari uang Cash at Till (L) mengikuti komposisi standar (T).
   *  Pecahan kecil dulu; kalau tidak cukup baru 50rb lalu 100rb, sampai pas dengan total komposisi. */
  function usulFloat(L, T) {
    var sL = Object.assign({}, L), fl = {}, kurang = 0;
    var ambil = function (d, n) { if (n > 0) { sL[d] -= n; fl[d] = (fl[d] || 0) + n; } };
    PECAHAN.slice().reverse().forEach(function (d) {
      var n = T[d] || 0; if (!n) return;
      var a = Math.min(n, sL[d] || 0); ambil(d, a); kurang += (n - a) * d;
    });
    if (kurang > 0) {
      var pk = tukarPas(sL, kurang, true, true);
      for (var i = 0, ds = PECAHAN.slice().reverse(); !pk && i < ds.length; i++) { // lepas 1–3 lembar kecil supaya bisa pas
        var e = ds[i];
        for (var c = 1; !pk && c <= Math.min(3, fl[e] || 0); c++) {
          var st = Object.assign({}, sL); st[e] = 0;
          var x = tukarPas(st, kurang + c * e, true, true);
          if (x) { fl[e] -= c; sL[e] += c; pk = x; }
        }
      }
      if (!pk) pk = tukarPas(sL, kurang, false, true); // pecahan kecil tidak cukup: pakai 50rb / 100rb
      if (pk) { PECAHAN.forEach(function (d) { ambil(d, pk[d] || 0); }); kurang = 0; }
      else PECAHAN.slice().reverse().forEach(function (d) { var n = Math.min(Math.floor(kurang / d), sL[d] || 0); ambil(d, n); kurang -= n * d; });
    }
    return { float: pecBersih(fl), kurang: Math.max(0, kurang) };
  }
  /** Floating sesudah tukar dengan laci (arah = 1) atau sebelum tukar dari yang tersimpan (arah = −1). */
  function floatingTukar(fo, tk, arah) {
    var r = {}; tk = tk || {};
    PECAHAN.forEach(function (d) { var n = (fo[d] || 0) + arah * (((tk.ke || {})[d] || 0) - ((tk.dari || {})[d] || 0) - ((tk.balik || {})[d] || 0)); if (n > 0) r[d] = n; });
    return r;
  }
  /** Cash at Till = isi laci − bagian Float to Till yang dari laci − uang laci yang masuk ke Floating. */
  function bagiLaci(L, fl, tk) {
    var c = {}, minus = [];
    PECAHAN.forEach(function (d) {
      var n = (L[d] || 0) - ((fl[d] || 0) - (tk.dari[d] || 0)) - (tk.ke[d] || 0) + ((tk.balik || {})[d] || 0);
      if (n > 0) c[d] = n; else if (n < 0) minus.push(-n + ' × ' + nf.format(d));
    });
    return { cash: c, minus: minus };
  }

  /** Rincian satu BAP (dipakai di BAP Kas & Rekap). */
  function bapDetail(b, opt) {
    opt = opt || {};
    var rows = [
      ['Floating Cash', b.floating], ['Float to Till', b.floatTill], ['Cash at Till', b.cashTill], ['Store Safe', b.safe], ['Petty Cash', b.petty]
    ];
    var cek = el('ul', { class: 'calc bap-cek' },
      el('li', null, el('span', null, 'Modal kembalian', el('small', { text: 'Floating + Float to Till = ' + rpx(b.floating + b.floatTill) + (b.modalTotal ? ' · standar ' + rpx(b.modalTotal) : '') })), selTag(b.selisihModal)),
      el('li', null, el('span', null, 'Cash at Till vs nota', el('small', { text: b.tunaiNota == null ? 'tidak ada angka nota (BAP lama)' : 'nota ' + rpx(b.tunaiNota) })), b.tunaiNota == null ? el('span', { class: 'tag', text: '—' }) : selTag(b.selisihNota)),
      el('li', null, el('span', null, 'Cash at Till vs laporan POS', el('small', { text: b.tunaiPos == null ? 'laporan POS belum masuk' : 'POS ' + rpx(b.tunaiPos) })), b.tunaiPos == null ? el('span', { class: 'tag', text: 'Menunggu' }) : selTag(b.selisihPos, '✓ Cocok')),
      el('li', null, el('span', null, 'Cash at Till vs brankas CARE', el('small', { text: b.cashCare == null ? 'laporan Store Safe belum mencakup hari ini' : 'masuk brankas saat closing ' + rpx(b.cashCare) })),
        b.cashCare == null ? el('span', { class: 'tag', text: 'Menunggu' }) : Math.abs(b.selisihCare) <= 1000 ? el('span', { class: 'tag tag-good', text: '✓ Cocok' }) : selTag(b.selisihCare)),
      b.safeSeharusnya == null ? null : el('li', null, el('span', null, 'Store Safe', el('small', { text: 'seharusnya ' + rpx(b.safeSeharusnya) + ' (uang belum disetor menurut CARE)' })), selTag(b.selisihSafe)),
      b.petty ? el('li', null, el('span', null, 'Petty Cash vs saldo CARE', el('small', { text: b.pettyCare == null ? 'laporan CARE belum mencakup waktu ini' : 'saldo CARE ' + rpx(b.pettyCare) })),
        b.selisihPetty == null ? el('span', { class: 'tag', text: '—' }) : Math.abs(b.selisihPetty) < 1000 ? el('span', { class: 'tag tag-good', text: '✓ Cocok' }) : selTag(b.selisihPetty)) : null,
      b.sisaSetor == null ? null : el('li', null, el('span', null, 'Setoran uang hari ini', el('small', { text: 'sudah disetor ' + rpx(b.disetor) })), el('span', { class: 'tag ' + (b.sisaSetor ? 'tag-warn' : 'tag-good'), text: b.sisaSetor ? 'Sisa ' + rpx(b.sisaSetor) : '✓ Disetor' })));
    var pec = el('details', { class: 'kas-det' }, el('summary', { text: 'Rincian pecahan' }),
      el('div', { class: 'kas-det-grid' }, BAP_POS.concat((b.pecahan || {}).laci ? [{ id: 'laci', judul: 'Cash at Till (seluruh laci)' }] : []).map(function (p) {
        var o = (b.pecahan || {})[p.id] || {};
        var ks = PECAHAN.filter(function (d) { return o[d]; });
        return el('div', null, el('b', { text: p.judul }), ks.length ? el('ul', null, ks.map(function (d) {
          return el('li', null, el('span', { text: nf.format(d) + ' × ' + o[d] }), el('span', { class: 'num', text: nf.format(d * o[d]) }));
        })) : el('p', { class: 'muted', style: 'margin:4px 0', text: '—' }));
      })),
      (function () {
        var tk = (b.pecahan || {}).tukar;
        return tk && sumPec(tk.dari) ? el('p', { class: 'note', text: 'Tukar dengan Floating: ' + pecTeks(tk.dari) + ' dari Floating ke laci, diganti ' + pecTeks(tk.ke) + ' dari laci' + (sumPec(tk.balik) ? ' (kembalian ' + pecTeks(tk.balik) + ' ikut disetor)' : '') + '.' }) : null;
      })());
    return el('div', { class: 'bap-det' },
      el('div', { class: 'bap-tot' }, rows.map(function (r) { return el('div', null, el('small', { text: r[0] }), el('b', { class: 'num', text: nf.format(r[1]) })); })),
      cek,
      b.tambahTill ? el('p', { class: 'note', text: 'Modal till ' + (b.tambahTill > 0 ? 'ditambah ' : 'dikurangi ') + rpx(Math.abs(b.tambahTill)) + ' dari standar (diambil/dikembalikan ke Floating).' }) : null,
      b.catatan ? el('div', { class: 'hist-note', text: '“' + b.catatan + '”' }) : null,
      b.cek ? el('p', { class: 'note warn', text: '⚠ ' + b.cek }) : null,
      b.cekCare ? el('p', { class: 'note warn', text: '⚠ ' + b.cekCare }) : null,
      (b.koreksi || []).length ? el('details', { class: 'kas-det' }, el('summary', { text: 'Dikoreksi ' + b.koreksi.length + '×' }),
        el('ul', { class: 'calc' }, b.koreksi.map(function (k) {
          return el('li', null, el('span', null, k.waktu.slice(0, 16) + ' · ' + k.oleh, el('small', { text: k.alasan })),
            el('small', { class: 'muted', text: 'sebelumnya: Cash ' + nf.format(k.lama.cash_till) + ' · Float ' + nf.format(k.lama.float_till) + ' · Floating ' + nf.format(k.lama.floating) + (k.lama.tunai_nota != null ? ' · Nota ' + nf.format(k.lama.tunai_nota) : '') }));
        }))) : null,
      opt.noPec ? null : pec);
  }

  /** Unduh satu BAP (format audit: lembar per pecahan per pos + tanda tangan). */
  function unduhBap(b) {
    var pos = ['floating', 'float_till', 'cash_till', 'safe', 'petty'], pec = b.pecahan || {};
    var sel = function (x) { return x == null ? '' : x === 0 ? ' ✓' : ' (' + (x > 0 ? '+' : '−') + nf.format(Math.abs(x)) + ')'; };
    var rows = [['BERITA ACARA PEMERIKSAAN KAS — EIGER Store A. Yani Kertasuro (2299)'], [tglBapLabel(b.tanggal) + (b.nama ? ' · dihitung ' + b.nama + (b.waktu ? ' pukul ' + b.waktu.slice(11, 16) : '') : ' · BAP lama (tab ' + b.ref + ')')], [],
      ['Pecahan', 'Floating Cash', 'Float to Till', 'Cash at Till', 'Store Safe', 'Petty Cash', 'Total lembar', 'Total Rp']];
    PECAHAN.forEach(function (d) {
      var n = 0, r = [d];
      pos.forEach(function (k) { var x = Number((pec[k] || {})[d] || 0); n += x; r.push(x || ''); });
      r.push(n || ''); r.push(n ? n * d : ''); rows.push(r);
    });
    var tot = [b.floating, b.floatTill, b.cashTill, b.safe, b.petty];
    rows.push(['Total Rp'].concat(tot).concat(['', tot.reduce(function (s2, x) { return s2 + x; }, 0)]));
    rows.push([]);
    rows.push(['Modal kembalian', 'Floating + Float to Till ' + nf.format(b.floating + b.floatTill) + (b.modalTotal ? ' / standar ' + nf.format(b.modalTotal) + sel(b.selisihModal) : '')]);
    rows.push(['Cash at Till', [b.tunaiNota != null ? 'nota ' + nf.format(b.tunaiNota) + sel(b.selisihNota) : '', b.tunaiPos != null ? 'laporan POS ' + nf.format(b.tunaiPos) + sel(b.selisihPos) : ''].filter(String).join(' · ')]);
    if (b.safeSeharusnya != null) rows.push(['Store Safe', 'seharusnya ' + nf.format(b.safeSeharusnya) + sel(b.selisihSafe)]);
    if (b.pettyCare != null) rows.push(['Petty Cash', 'saldo CARE ' + nf.format(b.pettyCare) + sel(b.selisihPetty)]);
    if (pec.laci) {
      rows.push([], ['Cash at Till dihitung (seluruh laci)', 'Lembar', 'Rp']);
      PECAHAN.forEach(function (d) { if (pec.laci[d]) rows.push([d, pec.laci[d], d * pec.laci[d]]); });
      rows.push(['Total', '', sumPec(pec.laci)]);
      if (pec.tukar && sumPec(pec.tukar.dari)) rows.push(['Tukar dengan Floating', 'dari Floating: ' + pecTeks(pec.tukar.dari) + ' · ke Floating: ' + pecTeks(pec.tukar.ke) + (sumPec(pec.tukar.balik) ? ' · kembalian disetor: ' + pecTeks(pec.tukar.balik) : '')]);
    }
    if (b.catatan) rows.push(['Catatan', b.catatan]);
    rows.push([], ['Dihitung oleh', '', '', 'Diperiksa oleh'], [], [], ['(' + (b.nama || '..................') + ')', '', '', '(..................)']);
    xlsxDownload('BAP Kas ' + b.tanggal, [{ name: 'BAP ' + b.tanggal, rows: rows }]);
  }

  function viewKas(v) {
    var koreksi = isAdmin() && qparam('koreksi') === '1';
    pageHead(v, koreksi ? 'Koreksi BAP Kas' : 'BAP Kas', koreksi ? 'Ubah BAP yang sudah tersimpan. Angka lama tetap tercatat di jejak koreksi.' : 'Hitung semua pos kas saat closing. Hasilnya dicocokkan otomatis dan masuk ke rekap.');
    var body = el('div', null, skel(3));
    v.append(body);
    api('bapForm', { tanggal: qparam('tgl') }).then(function (F) {
      if (!v.isConnected) return;
      if (F.sudah && !koreksi) bapTersimpan(body, F); else bapFormulir(v, body, F, koreksi && F.sudah ? F.sudah : null);
    }).catch(function (e) { body.replaceChildren(errBox(e)); });
  }
  function tglPilih(F) {
    var t = F.tanggal;
    if (isAdmin()) {
      var inp = el('input', { type: 'date', class: 'sel-sm', value: t, max: F.today, 'aria-label': 'Tanggal BAP' });
      inp.addEventListener('change', function () { if (inp.value) location.hash = '#/kas?tgl=' + inp.value; });
      return inp;
    }
    var kem = addDays(F.today, -1);
    return segmented([[F.today, 'Hari ini'], [kem, 'Kemarin']], t, function (x) { location.hash = '#/kas?tgl=' + x; });
  }
  function bapTersimpan(body, F) {
    var b = F.sudah;
    body.replaceChildren(
      el('div', { class: 'card bap-head' }, el('div', null, el('small', { class: 'muted', text: 'BAP tanggal' }), el('h3', { text: tglBapLabel(b.tanggal) })), tglPilih(F)),
      el('div', { class: 'card section' },
        el('div', { class: 'card-head' }, el('div', null, el('h3', { text: '✓ BAP sudah disimpan' }), el('p', { class: 'sub', text: (b.nama || 'BAP lama') + (b.waktu ? ' · ' + b.waktu.slice(11, 16) : '') + ' · terkunci' })),
          el('div', { class: 'row-btns' }, el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { unduhBap(b); } }, icon('download'), 'Unduh BAP'),
            isAdmin() ? el('a', { class: 'btn btn-ghost btn-sm', href: '#/kas?tgl=' + b.tanggal + '&koreksi=1' }, 'Koreksi') : null)),
        bapDetail(b)),
      el('div', { class: 'quick section' },
        el('a', { href: '#/kas-setor' }, icon('upload'), 'Setoran Bank', el('span', { text: F.belumSetor.length ? 'Belum disetor ' + rpx(F.belumSetor.reduce(function (s, x) { return s + x.sisa; }, 0)) : 'Uang yang belum disetor' })),
        el('a', { href: '#/kas-petty' }, icon('cash'), 'Petty Cash', el('span', { text: F.care && F.care.sampai ? 'Saldo CARE ' + rpx(F.care.saldo) : 'Unggah laporan CARE' })),
        el('a', { href: '#/kas-rekap?bulan=' + b.tanggal.slice(0, 7) }, icon('file'), 'Rekap BAP', el('span', { text: 'Per bulan + Google Sheet' }))));
  }

  function bapFormulir(v, body, F, lama) {
    var t = F.tanggal, set = F.set;
    var key = (lama ? 'bapKor.' : 'bapDraft.') + (S.user ? S.user.username : '') + '.' + t;
    var draft;
    try { draft = JSON.parse(store.get(key) || 'null'); } catch (e) { draft = null; }
    if (!draft || !draft.pecahan) {
      draft = { pecahan: {}, tunai: null, catatan: '', alasan: '', pos: 'floating' };
      if (lama) { draft.pecahan = JSON.parse(JSON.stringify(lama.pecahan || {})); draft.tunai = lama.tunaiNota; draft.catatan = lama.catatan || ''; }
    }
    BAP_POS.forEach(function (p) { draft.pecahan[p.id] = draft.pecahan[p.id] || {}; });
    draft.lihat = draft.lihat || (lama ? { safe: 1, petty: 1 } : {});
    function save() { store.set(key, JSON.stringify(draft)); }
    function tot(id) { return sumPec(draft.pecahan[id]); }
    var komp = set.komposisi && Object.keys(set.komposisi).length ? set.komposisi : KOMP_STD;
    var floatPagi = F.lalu && F.lalu.tanggal === addDays(t, -1) && F.lalu.float_till ? F.lalu.float_till : set.modal_till;
    if (draft.modeLaci == null) {
      var lp = lama ? lama.pecahan || {} : null;
      if (lp) {
        draft.modeLaci = !!lp.laci;
        if (lp.laci) {
          draft.laci = JSON.parse(JSON.stringify(lp.laci));
          draft.tukar = { dari: (lp.tukar || {}).dari || {}, ke: (lp.tukar || {}).ke || {}, balik: (lp.tukar || {}).balik || {} };
          draft.pecahan.floating = floatingTukar(draft.pecahan.floating, draft.tukar, -1); draft.ftManual = true;
        }
      } else draft.modeLaci = !tot('cash_till');
    }
    draft.laci = draft.laci || {}; draft.tukar = draft.tukar || { dari: {}, ke: {}, balik: {} };
    var minus = [], usul = null;
    /** Mode hitung seluruh laci: Cash at Till dihitung semua, Float to Till diambil dari situ (ada tombol saran), sisanya disetor. */
    function sinkron() {
      minus = []; usul = null;
      if (!draft.modeLaci) return;
      if (!sumPec(draft.laci)) { draft.pecahan.cash_till = {}; return; }
      usul = usulFloat(draft.laci, komp);
      draft.tukar = { dari: {}, ke: {}, balik: {} }; // Float to Till hanya diambil dari Cash at Till
      var b = bagiLaci(draft.laci, draft.pecahan.float_till, draft.tukar);
      draft.pecahan.cash_till = b.cash; minus = b.minus;
    }
    function urut() {
      return draft.modeLaci ? ['floating', 'cash_till', 'float_till', 'safe', 'petty'].map(function (id) { return BAP_POS.filter(function (p) { return p.id === id; })[0]; }) : BAP_POS;
    }
    function info(p) {
      if (draft.modeLaci && p.id === 'cash_till') return Object.assign({}, p, { cepat: false,
        desc: 'Hitung semua uang di laci saat closing. Float to Till untuk besok diambil dari uang ini; sisanya disetor ke bank.' });
      if (draft.modeLaci && p.id === 'float_till') return Object.assign({}, p, { cepat: false, desc: 'Diambil dari uang Cash at Till untuk kembalian besok. Tekan "Pakai saran pecahan" lalu ubah kalau perlu.' });
      return p;
    }
    function gantiMode(m) { draft.modeLaci = m; draft.pos = 'cash_till'; save(); sinkron(); drawTabs(); drawPos(); drawCek(); }

    var tabsBox = el('div', { class: 'pos-tabs bap-tabs' });
    var posCard = el('div', { class: 'card' });
    var cekList = el('ul', { class: 'calc bap-cek' });
    var catatan = el('textarea', { id: 'bap-cat', rows: 2, maxlength: 400, placeholder: 'Wajib diisi kalau ada selisih atau modal till ditambah' });
    catatan.value = draft.catatan || '';
    catatan.addEventListener('input', function () { draft.catatan = catatan.value; save(); });
    var alasan = lama ? el('input', { id: 'bap-alasan', maxlength: 300, placeholder: 'Mis. salah hitung lembar 50rb', value: draft.alasan || '' }) : null;
    if (alasan) alasan.addEventListener('input', function () { draft.alasan = alasan.value; save(); });
    var out = el('div');
    var btnSave = el('button', { class: 'btn btn-orange btn-block', type: 'button' }, icon('check'), lama ? 'Simpan koreksi' : 'Simpan BAP');
    var kbM = el('b', { class: 'num' }), kbN = el('b', { class: 'num' });
    var sticky = el('div', { class: 'kas-bar' },
      el('div', null, el('span', { text: 'Modal' }), kbM), el('div', null, el('span', { text: 'Nota' }), kbN),
      el('button', { class: 'btn btn-orange kb-save', type: 'button', onclick: function () { btnSave.click(); setTimeout(function () { if (out.childNodes.length) out.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); } }, icon('check'), 'Simpan'));

    body.replaceChildren(
      el('div', { class: 'card bap-head' }, el('div', null, el('small', { class: 'muted', text: lama ? 'Koreksi BAP tanggal' : 'BAP tanggal' }), el('h3', { text: tglBapLabel(t) })), lama ? null : tglPilih(F)),
      tabsBox,
      el('div', { class: 'kas-grid' },
        el('div', { class: 'kas-left' }, posCard),
        el('div', { class: 'kas-right' }, el('div', { class: 'card card-result' },
          el('h3', { text: 'Hasil pengecekan' }), cekList,
          el('div', { class: 'field' }, el('label', { for: 'bap-cat', text: 'Catatan' }), catatan),
          alasan ? el('div', { class: 'field' }, el('label', { for: 'bap-alasan', text: 'Alasan koreksi (wajib)' }), alasan) : null,
          btnSave, out))),
      sticky);

    function drawTabs() {
      tabsBox.replaceChildren.apply(tabsBox, urut().map(function (p0, i) {
        var p = info(p0), laciTab = draft.modeLaci && p.id === 'cash_till';
        var n = laciTab ? sumPec(draft.laci) : tot(p.id);
        var done = laciTab ? n > 0 && draft.tunai != null : p.id === 'cash_till' ? n > 0 || draft.tunai != null : p.id === 'safe' ? n > 0 || !!draft.lihat.safe : n > 0;
        return el('button', { type: 'button', 'aria-pressed': String(p.id === draft.pos), class: done ? 'done' : '', onclick: function () { draft.pos = p.id; save(); drawTabs(); drawPos(); } },
          el('span', { class: 'bt-no', text: done ? '✓' : String(i + 1) }), el('span', { class: 'bt-l' }, p.label, el('small', { class: 'num', text: n ? nf.format(n) : '—' })));
      }));
    }
    function drawPos() {
      sinkron();
      var L0 = urut();
      var pos = info(L0.filter(function (p) { return p.id === draft.pos; })[0] || L0[0]);
      var isLaci = draft.modeLaci && pos.id === 'cash_till', isFt = draft.modeLaci && pos.id === 'float_till';
      var c = isLaci ? draft.laci : draft.pecahan[pos.id];
      draft.lihat[pos.id] = 1;
      var subEls = {}, totalEl = el('b', { class: 'num' }), usulBox = el('div', { class: 'bap-usul' });
      function upd() {
        PECAHAN.forEach(function (p) { var n = c[p] || 0; subEls[p].textContent = n ? nf.format(n * p) : '—'; subEls[p].classList.toggle('muted', !n); });
        sinkron();
        totalEl.textContent = rpx(sumPec(c));
        save(); drawTabs(); drawCek(); drawUsul();
      }
      function pakaiUsul() {
        if (!usul) { toast('Hitung Cash at Till dulu', true); return; }
        var ft = draft.pecahan.float_till; // ubah di tempat supaya isian di tab ini ikut berubah
        if (sumPec(ft) && pecTeks(ft) !== pecTeks(usul.float) && !confirm('Ganti isian Float to Till dengan saran pecahan?')) return;
        Object.keys(ft).forEach(function (k) { delete ft[k]; }); Object.assign(ft, usul.float);
        save(); drawPos(); drawTabs(); drawCek(); toast('Float to Till diisi sesuai saran — ubah kalau perlu');
      }
      function drawUsul() {
        var kids = [];
        var bMinus = minus.length ? el('p', { class: 'note warn', text: '⚠ Float to Till memakai lembar yang tidak ada di Cash at Till: ' + minus.join(', ') + '. Kurangi di tab Float to Till.' }) : null;
        if (isLaci) {
          var L = sumPec(draft.laci);
          if (!L) { usulBox.replaceChildren(el('p', { class: 'note', text: 'Isi jumlah lembar/keping seluruh uang di laci. Pembagian untuk Float to Till besok dan setoran muncul di sini.' })); return; }
          var harus = draft.tunai == null ? null : floatPagi + draft.tunai;
          kids.push(el('ul', { class: 'calc bap-cek' },
            el('li', null, el('span', null, 'Cash at Till seharusnya', el('small', { text: harus == null ? 'isi penjualan tunai dari nota dulu' : 'Float to Till pagi ' + rpx(floatPagi) + ' + nota ' + rpx(draft.tunai) + ' = ' + rpx(harus) })),
              harus == null ? el('span', { class: 'tag', text: 'Isi nota' }) : selTag(L - harus))));
          var ftIsi = sumPec(draft.pecahan.float_till) > 0;
          var fl = ftIsi ? draft.pecahan.float_till : (usul ? usul.float : {});
          var cs = ftIsi ? draft.pecahan.cash_till : bagiLaci(draft.laci, fl, draft.tukar).cash;
          var ds = PECAHAN.filter(function (d) { return draft.laci[d] || fl[d] || cs[d]; });
          var td = function (n, b) { return el('td', { class: 'num' + (n ? '' : ' muted') + (b ? ' strong' : ''), text: n ? String(n) : '—' }); };
          kids.push(el('h4', { style: 'margin:14px 0 6px', text: ftIsi ? 'Pembagian' : 'Saran pembagian' }),
            el('table', { class: 'bap-usul-t' },
              el('thead', null, el('tr', null, el('th', { text: 'Pecahan' }), el('th', { class: 'num', text: 'Cash at Till' }), el('th', { class: 'num', text: ftIsi ? 'Float to Till' : 'Saran Float' }), el('th', { class: 'num', text: 'Disetor' }))),
              el('tbody', null, ds.map(function (d) {
                return el('tr', { class: PEC_BESAR.indexOf(d) >= 0 ? 'besar' : '' }, el('td', { text: nf.format(d) }), td(draft.laci[d]), td(fl[d], true), td(cs[d]));
              })),
              el('tfoot', null, el('tr', null, el('td', { text: 'Total' }), el('td', { class: 'num', text: nf.format(L) }), el('td', { class: 'num strong', text: nf.format(sumPec(fl)) }), el('td', { class: 'num', text: nf.format(sumPec(cs)) })))));
          if (usul && usul.kurang && !ftIsi) kids.push(el('p', { class: 'note warn', text: '⚠ Pecahan tidak bisa pas: saran Float to Till ' + rpx(sumPec(usul.float)) + ' (kurang ' + rpx(usul.kurang) + '). Sesuaikan di tab Float to Till.' }));
          kids.push(bMinus,
            el('p', { class: 'muted', style: 'margin:10px 0 0;font-size:.85rem', text: 'Saran memakai pecahan kecil dulu; 50rb & 100rb baru dipakai kalau pecahan kecil kurang.' }),
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'margin-top:6px', text: 'Isi penjualan saja (tanpa hitung seluruh laci)', onclick: function () { gantiMode(false); } }));
        } else if (isFt) {
          kids.push(bMinus);
        } else if (pos.id === 'cash_till' && !draft.modeLaci) {
          kids.push(el('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'margin-top:8px', text: 'Hitung seluruh laci (Float to Till diambil dari sini + saran pecahan)', onclick: function () { gantiMode(true); } }));
        }
        usulBox.replaceChildren.apply(usulBox, kids.filter(Boolean));
      }
      var rows = PECAHAN.map(function (p) {
        var inp = el('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, value: c[p] || '', placeholder: '0', 'aria-label': 'Jumlah lembar ' + nf.format(p) });
        var setN = function (n) { n = Math.max(0, Math.floor(n || 0)); if (n) c[p] = n; else delete c[p]; inp.value = n || ''; upd(); };
        inp.addEventListener('input', function () { setN(Number(inp.value)); });
        inp.addEventListener('focus', function () { inp.select(); });
        subEls[p] = el('span', { class: 'den-sub num' });
        return el('div', { class: 'den' + (p < 1000 ? ' coin' : '') },
          el('span', { class: 'den-face', text: p >= 1000 ? nf.format(p / 1000) + 'rb' : nf.format(p) }),
          el('div', { class: 'stepper' },
            el('button', { type: 'button', class: 'st-btn', 'aria-label': 'Kurangi', html: IC.minus, onclick: function () { setN((c[p] || 0) - 1); } }),
            inp,
            el('button', { type: 'button', class: 'st-btn', 'aria-label': 'Tambah', html: IC.plus, onclick: function () { setN((c[p] || 0) + 1); } })),
          subEls[p]);
      });
      var lalu = F.lalu && F.lalu.pecahan && F.lalu.pecahan[pos.id] && Object.keys(F.lalu.pecahan[pos.id]).length ? F.lalu : null;
      var cepat = pos.cepat && lalu && !lama ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () {
        if (tot(pos.id) && !confirm('Ganti isian ' + pos.judul + ' dengan jumlah lembar BAP ' + dShort(lalu.tanggal) + '?')) return;
        draft.pecahan[pos.id] = JSON.parse(JSON.stringify(lalu.pecahan[pos.id])); save(); drawPos(); drawTabs(); drawCek();
        toast('Disalin dari BAP ' + dShort(lalu.tanggal) + ' — ubah yang berbeda saja');
      } }, icon('copy'), 'Isi seperti ' + (lalu.tanggal === addDays(t, -1) ? 'kemarin' : dShort(lalu.tanggal))) : null;
      var kosong = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Kosongkan', onclick: function () {
        if (!sumPec(c) || confirm('Kosongkan isian ' + pos.judul + '?')) { if (isLaci) draft.laci = {}; else if (isFt) Object.keys(c).forEach(function (k) { delete c[k]; }); else draft.pecahan[pos.id] = {}; save(); drawPos(); drawTabs(); drawCek(); }
      } });
      var nota = null;
      if (pos.id === 'cash_till') {
        nota = el('div', { class: 'field bap-nota' }, el('label', { for: 'bap-nota', text: 'Penjualan tunai dari nota' }),
          rpInput('bap-nota', draft.tunai, function (n) { draft.tunai = n; save(); drawTabs(); drawCek(); }, 'isi 0 kalau tidak ada'),
          el('small', { text: 'Angka tunai di nota/struk tutup kasir. Nanti dicocokkan juga dengan laporan POS dari CARE.' }));
        var ni = nota.querySelector('input');
        ni.addEventListener('input', function () { if (ni.value === '') { draft.tunai = null; save(); drawCek(); } });
        if (draft.tunai === 0) ni.value = '0';
      }
      var idx = L0.map(function (p) { return p.id; }).indexOf(pos.id);
      var next = L0[idx + 1] ? info(L0[idx + 1]) : null;
      posCard.replaceChildren(
        el('h3', { text: (idx + 1) + '. ' + pos.judul }), el('p', { class: 'sub', text: pos.desc }),
        isLaci ? nota : null,
        isFt ? el('div', { class: 'ft-saran' },
          el('button', Object.assign({ type: 'button', class: 'btn btn-orange', onclick: pakaiUsul }, usul ? {} : { disabled: true }), icon('check'), 'Pakai saran pecahan'),
          el('small', { text: !usul ? 'Hitung Cash at Till dulu, saran diambil dari uang itu.' : 'Saran: ' + pecTeks(usul.float) + ' = ' + rpx(sumPec(usul.float)) + (usul.kurang ? ' (kurang ' + rpx(usul.kurang) + ', tidak bisa pas)' : '') })) : null,
        el('div', { class: 'row-btns' }, cepat, kosong),
        el('div', { class: 'dens' }, rows),
        el('div', { class: 'den-total' }, el('span', { text: isLaci ? 'Total Cash at Till (seluruh laci)' : 'Total ' + pos.judul }), totalEl),
        isLaci ? null : nota,
        usulBox,
        next ? el('button', { type: 'button', class: 'btn btn-primary btn-block', style: 'margin-top:12px', onclick: function () {
          draft.pos = next.id; save(); drawTabs(); drawPos(); tabsBox.scrollIntoView({ block: 'start', behavior: 'smooth' });
        } }, 'Lanjut: ' + next.judul, icon('arrow')) : el('p', { class: 'note', text: 'Semua pos sudah. Periksa hasil pengecekan lalu simpan.' }));
      upd();
    }
    function hitung() {
      var x = {}; BAP_POS.forEach(function (p) { x[p.id] = tot(p.id); });
      x.modal = x.floating + x.float_till;
      x.sModal = x.floating && x.float_till ? x.modal - set.modal_total : null;
      x.tambah = x.float_till ? x.float_till - set.modal_till : 0;
      x.sNota = draft.tunai == null ? null : x.cash_till - draft.tunai;
      x.sPos = F.pos ? x.cash_till - F.pos.tunai : null;
      x.sSafe = F.safeSeharusnya == null || !draft.lihat.safe ? null : x.safe - F.safeSeharusnya;
      x.sPetty = F.care && F.care.saldo != null && x.petty ? x.petty - F.care.saldo : null;
      return x;
    }
    function drawCek() {
      var x = hitung();
      cekList.replaceChildren(
        el('li', null, el('span', null, 'Modal kembalian', el('small', { text: 'Floating + Float to Till = ' + rpx(x.modal) + ' · standar ' + rpx(set.modal_total) })), x.sModal == null ? el('span', { class: 'tag', text: 'Belum lengkap' }) : selTag(x.sModal)),
        x.tambah && x.float_till ? el('li', { class: 'li-note' }, el('span', { text: 'Float to Till ' + (x.tambah > 0 ? 'ditambah ' : 'dikurangi ') + rpx(Math.abs(x.tambah)) + ' dari ' + rpx(set.modal_till) + '. Tulis keterangannya di catatan.' })) : null,
        el('li', null, el('span', null, 'Cash at Till vs nota', el('small', { text: (draft.modeLaci ? 'disetor (Cash at Till − Float to Till) ' : 'dihitung ') + rpx(x.cash_till) + ' · nota ' + (draft.tunai == null ? 'belum diisi' : rpx(draft.tunai)) })), x.sNota == null ? el('span', { class: 'tag', text: 'Isi nota' }) : draft.modeLaci && !x.float_till ? el('span', { class: 'tag', text: 'Isi Float to Till' }) : selTag(x.sNota)),
        el('li', null, el('span', null, 'Laporan POS', el('small', { text: F.pos ? 'tunai di laporan ' + rpx(F.pos.tunai) : 'belum masuk — dicocokkan otomatis setelah diekspor dari CARE' })), F.pos ? selTag(x.sPos, '✓ Cocok') : el('span', { class: 'tag', text: 'Menunggu' })),
        el('li', null, el('span', null, 'Brankas CARE', el('small', { text: F.cashCare != null ? 'masuk brankas saat closing ' + rpx(F.cashCare) : 'muncul setelah closing di POS — unggah laporan Store Safe di menu Setoran Bank' })),
          F.cashCare == null ? el('span', { class: 'tag', text: 'Menunggu' }) : Math.abs(x.cash_till - F.cashCare) <= 1000 ? el('span', { class: 'tag tag-good', text: '✓ Cocok' }) : selTag(x.cash_till - F.cashCare)),
        el('li', null, el('span', null, 'Store Safe', el('small', { text: F.safeSeharusnya == null ? (F.safeAda ? 'laporan Store Safe CARE belum mencakup jam ini' : 'dicatat (pembanding mulai setelah BAP pertama di Basecamp)') : 'seharusnya ' + rpx(F.safeSeharusnya) + ' = uang belum disetor' + (F.safeAda ? ' (CARE)' : '') })), !draft.lihat.safe ? el('span', { class: 'tag', text: 'Belum dihitung' }) : F.safeSeharusnya == null ? el('span', { class: 'tag', text: rpx(x.safe) }) : selTag(x.sSafe)),
        el('li', null, el('span', null, 'Petty Cash vs saldo CARE', el('small', null, F.care && F.care.saldo != null ? 'saldo CARE ' + rpx(F.care.saldo) + ' (data sampai ' + fTime(F.care.sampai) + ')' : 'laporan petty cash CARE belum diunggah hari ini — ', F.care && F.care.saldo != null ? null : el('a', { href: '#/kas-petty', text: 'unggah' }))),
          !x.petty ? el('span', { class: 'tag', text: 'Belum dihitung' }) : x.sPetty == null ? el('span', { class: 'tag', text: 'Menunggu' }) : Math.abs(x.sPetty) < 1000 ? el('span', { class: 'tag tag-good', text: x.sPetty ? '✓ Cocok (receh ' + nf.format(x.sPetty) + ')' : '✓ Cocok' }) : selTag(x.sPetty)));
      var st = function (b, s) { b.textContent = s == null ? '—' : s === 0 ? 'Pas' : (s > 0 ? '+' : '−') + nf.format(Math.abs(s)); b.className = 'num c-' + (s == null ? 'none' : s === 0 ? 'good' : s < 0 ? 'bad' : 'warn'); };
      st(kbM, x.sModal); st(kbN, x.sNota);
    }
    btnSave.addEventListener('click', function () {
      out.replaceChildren();
      var x = hitung();
      var err = function (m, foc) { out.replaceChildren(errBox(new Error(m))); if (foc) foc(); };
      if (!x.floating) return err('Floating Cash belum dihitung', function () { draft.pos = 'floating'; drawTabs(); drawPos(); });
      if (draft.modeLaci && !sumPec(draft.laci)) return err('Cash at Till belum dihitung', function () { draft.pos = 'cash_till'; drawTabs(); drawPos(); });
      if (!x.float_till) return err('Float to Till belum dihitung', function () { draft.pos = 'float_till'; drawTabs(); drawPos(); });
      if (draft.modeLaci && minus.length) return err('Float to Till memakai lembar yang tidak ada di Cash at Till: ' + minus.join(', '), function () { draft.pos = 'float_till'; drawTabs(); drawPos(); });
      if (!draft.lihat.safe) return err('Store Safe belum dihitung (isi 0 kalau kosong: buka tab Store Safe)', function () { draft.pos = 'safe'; drawTabs(); drawPos(); });
      if (!x.petty) return err('Petty Cash belum dihitung', function () { draft.pos = 'petty'; drawTabs(); drawPos(); });
      if (draft.tunai == null) return err('Isi penjualan tunai dari nota (isi 0 kalau tidak ada penjualan tunai)', function () { draft.pos = 'cash_till'; drawTabs(); drawPos(); });
      if ((x.sModal || x.sNota || x.tambah || x.sSafe) && !String(draft.catatan || '').trim()) return err(x.tambah && !x.sModal && !x.sNota && !x.sSafe ? 'Float to Till bukan ' + rpx(set.modal_till) + ', tulis keterangannya di catatan' : 'Ada selisih, tulis penjelasannya di catatan', function () { catatan.focus(); });
      if (lama && !String(draft.alasan || '').trim()) return err('Tulis alasan koreksi', function () { alasan.focus(); });
      // peringatan salah ketik
      var warn = [];
      BAP_POS.forEach(function (p) { PECAHAN.forEach(function (d) { var n = draft.pecahan[p.id][d] || 0; if ((d >= 1000 && n > 400) || (d < 1000 && n > 600)) warn.push(p.judul + ': ' + n + ' lembar/keping ' + nf.format(d)); }); });
      if (F.rataCash && x.cash_till > Math.max(3 * F.rataCash, 15000000)) warn.push('Cash at Till ' + rpx(x.cash_till) + ' jauh di atas rata-rata (' + rpx(F.rataCash) + ')');
      if (x.sModal && Math.abs(x.sModal) >= 50000) warn.push('Selisih modal kembalian ' + rpx(x.sModal));
      if (x.sNota && Math.abs(x.sNota) >= 50000) warn.push('Selisih Cash at Till vs nota ' + rpx(x.sNota));
      if (x.sPetty != null && Math.abs(x.sPetty) >= 50000) warn.push('Petty Cash beda ' + rpx(x.sPetty) + ' dengan saldo CARE');
      if (warn.length && !confirm('Cek lagi, mungkin salah ketik:\n\n• ' + warn.join('\n• ') + '\n\nTetap simpan?')) return;
      if (!lama && !confirm('Simpan BAP ' + tglBapLabel(t) + '? Setelah disimpan BAP terkunci (hanya admin yang bisa mengoreksi).')) return;
      btnSave.disabled = true; btnSave.lastChild.textContent = 'Menyimpan…';
      var pec = {}; BAP_POS.forEach(function (p) { pec[p.id] = draft.pecahan[p.id]; });
      if (draft.modeLaci) { // Floating disimpan sesudah tukar dengan laci
        pec.floating = floatingTukar(draft.pecahan.floating, draft.tukar, 1); pec.laci = draft.laci; pec.tukar = draft.tukar;
      }
      api(lama ? 'bapKoreksi' : 'bapSave', { tanggal: t, pecahan: pec, tunaiNota: draft.tunai, catatan: draft.catatan, alasan: draft.alasan })
        .then(function () {
          store.set(key, null); swrClear(); toast(lama ? 'Koreksi BAP disimpan' : 'BAP tersimpan');
          if (lama) location.hash = '#/kas-rekap?bulan=' + t.slice(0, 7); else render();
        })
        .catch(function (e) { btnSave.disabled = false; btnSave.lastChild.textContent = lama ? 'Simpan koreksi' : 'Simpan BAP'; out.replaceChildren(errBox(e)); });
    });
    sinkron(); drawTabs(); drawPos();
  }

  /* ---------- Setoran bank ---------- */
  function setorModal(belum, onDone) {
    var total = belum.reduce(function (s, x) { return s + x.sisa; }, 0);
    var dow = new Date().getDay();
    var val = { nominal: total, cara: dow === 0 || dow === 6 ? 'atm' : 'teller', tanggal: todayJkt(), catatan: '' };
    var out = el('div');
    var tgl = el('input', { type: 'date', value: val.tanggal, max: todayJkt(), class: 'inp' });
    tgl.addEventListener('change', function () { val.tanggal = tgl.value; });
    var cat = el('input', { class: 'inp', maxlength: 300, placeholder: 'Opsional, mis. setor ATM sebagian' });
    cat.addEventListener('input', function () { val.catatan = cat.value; });
    var btn = el('button', { class: 'btn btn-orange', type: 'button' }, icon('check'), 'Simpan setoran');
    var back = el('div', { class: 'modal-back', onclick: function (e) { if (e.target === back) back.remove(); } },
      el('div', { class: 'modal setor-modal', role: 'dialog', 'aria-modal': 'true' },
        el('h3', { text: 'Catat setoran' }),
        belum.length ? el('p', { class: 'muted', style: 'margin:0 0 10px', text: 'Uang belum disetor: ' + belum.map(function (b) { return dShort(b.tanggal) + ' ' + rpx(b.sisa); }).join(' · ') }) : el('p', { class: 'muted', text: 'Tidak ada uang yang tercatat belum disetor.' }),
        el('div', { class: 'field' }, el('label', { text: 'Nominal disetor' }), rpInput('setor-nom', total, function (n) { val.nominal = n; })),
        el('div', { class: 'field' }, el('label', { text: 'Cara setor' }), segmented([['teller', 'Teller bank'], ['atm', 'ATM']], val.cara, function (c) { val.cara = c; })),
        el('div', { class: 'field' }, el('label', { text: 'Tanggal setor' }), tgl),
        el('div', { class: 'field' }, el('label', { text: 'Catatan' }), cat),
        el('p', { class: 'note', text: 'Setoran dibagikan ke uang tanggal paling lama dulu. Kalau sebagian (mis. ATM akhir pekan), sisanya tetap tercatat sampai disetor.' }),
        out,
        el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost', type: 'button', text: 'Batal', onclick: function () { back.remove(); } }), btn)));
    btn.addEventListener('click', function () {
      out.replaceChildren();
      if (!val.nominal) { out.replaceChildren(errBox(new Error('Isi nominal setoran'))); return; }
      btn.disabled = true;
      api('setoranSave', val).then(function (r) { back.remove(); toast('Setoran ' + rpx(val.nominal) + ' dicatat'); if (onDone) onDone(r); })
        .catch(function (e) { btn.disabled = false; out.replaceChildren(errBox(e)); });
    });
    document.body.appendChild(back);
  }
  function belumList(belum) {
    return el('ul', { class: 'calc setor-list' }, belum.map(function (b) {
      return el('li', null, el('span', null, 'Uang ' + dDayName(b.tanggal) + ' ' + dShort(b.tanggal), el('small', { text: 'Cash at Till ' + rpx(b.cash) + (b.disetor ? ' · sudah ' + rpx(b.disetor) : '') + ' · batas ' + dShort(b.batas) })),
        el('span', { class: 'tag ' + (b.telat ? 'tag-bad' : 'tag-warn'), text: (b.telat ? 'Terlambat · ' : '') + rpx(b.sisa) }));
    }));
  }
  function prosesSafe(file, onDone) {
    toast('Membaca ' + file.name + '…');
    kirimCare('safe', file).then(function (r) { toast(pesanCare('safe', r)); if (onDone) onDone(); }).catch(function (e) { toast(e.message, true); });
  }

  var CARA_SETOR = { atm: 'ATM', teller: 'Teller', brankas: 'Brankas', internal: 'Internal' };
  function viewKasSetor(v) {
    pageHead(v, 'Setoran Bank', 'Uang Cash at Till masuk brankas lalu disetor besoknya (Sabtu–Minggu lewat ATM, sisanya Senin). Data diambil dari laporan Store Safe CARE.');
    var body = el('div', null, skel(2)), serahBox = el('div');
    var tab = store.get('setorTab') || 'ringkas';
    var seg = segmented([['ringkas', 'Ringkasan'], ['serah', 'Serah Terima']], tab, function (x) { tab = x; store.set('setorTab', x); tampil(); });
    v.append(el('div', { class: 'section-sm' }, seg), body, serahBox);
    function tampil() { body.hidden = tab !== 'ringkas'; serahBox.hidden = tab !== 'serah'; if (tab === 'serah') serahTerima(serahBox); else load(); }
    function load() {
      apiSwr('setoranList').then(function (d) {
        var dz = dropZone({ judul: 'Unggah laporan Store Safe CARE', ket: '…_StoreSafe.xlsx · ketuk atau seret & lepas ke sini', onFiles: function (fs) { prosesSafe(fs[0], load); } });
        var top = el('div', { class: 'card' },
          el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Belum disetor' }),
            el('p', { class: 'sub', text: d.care ? 'Saldo brankas CARE · transaksi terakhir ' + fTime(d.sampai) + ' · diunggah ' + fTime(d.unggah) : d.mulai ? 'Dihitung dari BAP sejak ' + dShort(d.mulai) : 'Unggah laporan Store Safe CARE untuk mulai' })),
            el('b', { class: 'big-num num ' + (d.total ? 'c-warn' : 'c-good'), text: d.total ? rpx(d.total) : '✓ Beres' })),
          d.belum.length ? belumList(d.belum) : el('p', { class: 'muted', text: d.care ? 'Brankas kosong: semua uang penjualan sudah disetor menurut CARE.' : 'Semua uang yang tercatat sudah disetor.' }),
          !d.care && d.belum.length ? el('button', { class: 'btn btn-orange btn-block', type: 'button', style: 'margin-top:12px', onclick: function () { setorModal(d.belum, function () { swrClear(); load(); }); } }, icon('check'), 'Sudah disetor') : null);
        var hist = el('div', { class: 'card section' }, el('div', { class: 'card-head' }, el('h3', { text: 'Riwayat setoran' + (d.care ? ' (CARE)' : '') }),
          d.tautan.rekap ? el('a', { class: 'btn btn-ghost btn-sm', href: d.tautan.rekap, target: '_blank', rel: 'noopener' }, icon('file'), 'Sheet rekap') : null),
          d.list.length ? el('ul', { class: 'calc trx-list' }, d.list.map(function (s) {
            var sub = s.care ? ('penjualan ' + (s.tglJual ? dShort(s.tglJual) : '?') + ' · ' + (s.mesin || '') + (s.catatan ? ' · ' + s.catatan : ''))
              : (s.nama + ' · ' + Object.keys(s.alokasi).map(function (k) { return (k === 'luar' ? 'di luar catatan' : 'uang ' + dShort(k)) + ' ' + nf.format(s.alokasi[k]); }).join(' · ') + (s.catatan ? ' · ' + s.catatan : ''));
            return el('li', null, el('span', null, dShort(s.tanggal) + ' ' + s.waktu.slice(11, 16) + ' · ' + (CARA_SETOR[s.cara] || s.cara), el('small', { text: sub })),
              el('b', { class: 'num', text: nf.format(s.nominal) }),
              !s.care && isAdmin() ? el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Batalkan', onclick: function (e) {
                if (!confirm('Batalkan setoran ' + rpx(s.nominal) + ' tanggal ' + dShort(s.tanggal) + '?')) return;
                e.target.disabled = true; api('setoranBatal', { id: s.id }).then(function () { toast('Setoran dibatalkan'); load(); }).catch(function (er) { e.target.disabled = false; toast(er.message, true); });
              } }) : null);
          })) : el('div', { class: 'empty', text: 'Belum ada setoran' }));
        body.replaceChildren(el('div', { class: 'section-sm' }, dz), top, hist);
      }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    tampil();
  }

  /** Serah terima setoran: satu baris per setoran CARE (PV), setoran RA perlu "Mengetahui (SL)". */
  function serahTerima(box, bulan) {
    box.replaceChildren(el('div', { class: 'card' }, skel(3)));
    api('serahList', { bulan: bulan || '' }).then(function (d) {
      var nunggu = d.rows.filter(function (r) { return r.status === 'menunggu'; });
      var total = d.rows.reduce(function (a, r) { return a + r.nominal; }, 0);
      var tahu = function (kode, batal, btn) {
        if (btn) btn.disabled = true;
        api('serahTahu', { kode: kode, batal: !!batal }).then(function () { toast(batal ? 'Dibatalkan' : 'Tercatat: Mengetahui (SL)'); serahTerima(box, d.bulan); })
          .catch(function (e) { if (btn) btn.disabled = false; toast(e.message, true); });
      };
      var unduh = function () {
        var tg = function (t) { return t ? t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4) : ''; };
        var pendek = function (n) { n = String(n || '').trim(); return /^NIK /.test(n) ? n : n.split(/\s+/)[0].toUpperCase(); };
        xlsxDownload('SERAH TERIMA SETORAN ' + bulanLabel(d.bulan).toUpperCase(), [{ name: bulanLabel(d.bulan).toUpperCase(), rows: [['SERAH TERIMA SETORAN'], [], ['tanggal', 'Pihak', 'Nama', 'penjualan', 'Nominal', 'Tanda Tangan', 'Mengetahui (SL)', 'PV']].concat(d.rows.slice().reverse().map(function (r) {
          return [tg(r.tanggal), r.pihak, r.nama ? pendek(r.nama) : '', r.tglJual ? tg(r.tglJual) + (r.sisa ? ' (sisa)' : '') : '', 'Rp' + nf.format(r.nominal).replace(/\./g, ','), r.ttd ? '✓ ' + pendek(r.nama) + ' ' + r.ttd.slice(11, 16) : '',
            r.status === 'info' ? '— (setor SL)' : r.tahu ? '✓ ' + pendek(r.tahu.nama) + ' ' + tg(r.tahu.waktu.slice(0, 10)) : r.status === 'arsip' ? '' : 'BELUM', r.kode];
        })) }]);
      };
      var head = el('div', { class: 'card' },
        el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Serah terima setoran' }),
          el('p', { class: 'sub', text: 'Baris otomatis dari laporan Store Safe CARE' + (d.sampai ? ' (transaksi terakhir ' + fTime(d.sampai) + ')' : '') + '. Penyetor menekan "Saya yang setor", lalu SL menekan "Mengetahui".' })),
          monthSel(d.bulanAda.length ? d.bulanAda : [d.bulan], d.bulan, function (m) { serahTerima(box, m); })),
        el('div', { class: 'tags' }, el('span', { class: 'tag', text: d.rows.length + ' setoran' }), el('span', { class: 'tag', text: rpx(total) }),
          d.rows.filter(function (r) { return r.status === 'ttd'; }).length ? el('span', { class: 'tag tag-warn', text: d.rows.filter(function (r) { return r.status === 'ttd'; }).length + ' belum ada penyetor' }) : null,
          nunggu.length ? el('span', { class: 'tag tag-warn', text: nunggu.length + ' menunggu SL' }) : null,
          !nunggu.length && !d.rows.some(function (r) { return r.status === 'ttd'; }) ? el('span', { class: 'tag tag-good', text: '✓ semua beres' }) : null,
          (function () { var ini = d.rows.filter(function (r) { return r.status === 'menunggu' || r.status === 'ttd'; }).length; return d.menunggu > ini ? el('span', { class: 'tag tag-warn', text: (d.menunggu - ini) + ' belum lengkap di bulan lain' }) : null; })()),

        el('div', { class: 'row-btns', style: 'margin-top:10px' },
          d.bisaTahu && nunggu.length ? el('button', { type: 'button', class: 'btn btn-orange btn-sm', onclick: function (e) {
            if (confirm('Tandai ' + nunggu.length + ' setoran RA bulan ini "Mengetahui (SL)" atas nama ' + S.user.nama + '?')) tahu(nunggu.map(function (r) { return r.kode; }), false, e.currentTarget);
          } }, icon('check'), 'Mengetahui semua (' + nunggu.length + ')') : null,
          d.sheet ? el('a', { class: 'btn btn-ghost btn-sm', href: d.sheet, target: '_blank', rel: 'noopener' }, icon('file'), 'Lihat di Spreadsheet') : null,
          dlBtn(unduh, 'Unduh Excel')));
      var tg = function (t) { return t ? t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4) : ''; };
      var pendek = function (n) { n = String(n || '').trim(); return /^NIK /.test(n) ? n : n.split(/\s+/)[0].toUpperCase(); };
      var list = d.rows.length ? el('div', { class: 'card section' },
        el('div', { class: 'serah-judul', text: 'SERAH TERIMA SETORAN · ' + bulanLabel(d.bulan).toUpperCase() }),
        el('div', { class: 'serah-wrap' }, el('table', { class: 'serah-t' },
          el('thead', null, el('tr', null, ['tanggal', 'Pihak', 'Nama', 'penjualan', 'Nominal', 'Tanda Tangan', 'Mengetahui (SL)', 'PV'].map(function (h) { return el('th', { text: h }); }))),
          el('tbody', null, d.rows.slice().reverse().map(function (r) {
            var j = r.tglJual && d.jual[r.tglJual];
            var saya = function (un, hapus, btn) {
              if (btn) btn.disabled = true;
              api('serahSaya', { kode: r.kode, username: un || '', hapus: !!hapus }).then(function () { toast(hapus ? 'Penyetor dihapus' : 'Tanda tangan tersimpan'); serahTerima(box, d.bulan); })
                .catch(function (e) { if (btn) btn.disabled = false; toast(e.message, true); });
            };
            var nm = el('td', null, r.nama ? el('b', { text: pendek(r.nama) }) : (r.status === 'arsip' ? el('span', { class: 'muted', text: '—' }) :
              el('button', { type: 'button', class: 'btn btn-orange btn-sm', text: 'Saya yang setor', onclick: function (e) { if (confirm('Tanda tangan: Anda (' + S.user.nama + ') yang menyetor ' + rpx(r.nominal) + ' tanggal ' + tg(r.tanggal) + '?')) saya('', false, e.currentTarget); } })));
            if (d.bisaTahu) {
              var gant = el('select', { class: 'serah-ganti', 'aria-label': 'Pilih penyetor' }, [el('option', { value: '', text: r.nama ? 'ganti…' : 'pilih penyetor…' })].concat(d.users.map(function (u) { return el('option', { value: u.username, text: u.nama }); })).concat(r.nama ? [el('option', { value: '__hapus', text: '(kosongkan)' })] : []));
              gant.addEventListener('change', function () { if (gant.value) saya(gant.value === '__hapus' ? '' : gant.value, gant.value === '__hapus'); });
              nm.append(gant);
            }
            var tahuTd = r.status === 'info' ? el('td', { class: 'muted', text: '— (setor SL)' })
              : r.status === 'ttd' ? el('td', { class: 'muted', text: 'tunggu tanda tangan penyetor' })
              : r.status === 'arsip' ? el('td', { class: 'muted', text: '' })
              : r.status === 'diketahui' ? el('td', { class: 'c-good' }, '✓ ' + pendek(r.tahu.nama) + ' ' + tg(r.tahu.waktu.slice(0, 10)),
                  d.bisaTahu ? el('button', { type: 'button', class: 'link-btn', text: 'batal', onclick: function (e) { if (confirm('Batalkan "Mengetahui" untuk setoran ini?')) tahu(r.kode, true, e.currentTarget); } }) : null)
              : el('td', { class: 'serah-belum' }, d.bisaTahu ? el('button', { type: 'button', class: 'btn btn-primary btn-sm', text: 'Mengetahui', onclick: function (e) { tahu(r.kode, false, e.currentTarget); } }) : 'BELUM');
            return el('tr', { class: r.status },
              el('td', { class: 'c', text: tg(r.tanggal) }), el('td', { class: 'c', text: r.pihak }), nm,
              el('td', { class: 'c', title: j && j.sisa > 0 && j.closing ? 'Penjualan ' + tg(j.tanggal) + ' ' + rpx(j.closing) + ' · disetor ' + rpx(j.setor) + ' · sisa ' + rpx(j.sisa) : '' },
                (r.tglJual ? tg(r.tglJual) : '?') + (r.sisa ? ' (sisa)' : ''), j && j.sisa > 0 && j.closing && r.status !== 'arsip' ? el('small', { class: 'c-warn', text: 'sisa ' + nf.format(j.sisa) + ' belum disetor' }) : null),
              el('td', { class: 'r num', text: 'Rp' + nf.format(r.nominal) }),
              el('td', { class: 'c', text: r.ttd ? '✓ ' + pendek(r.nama) + ' ' + r.ttd.slice(11, 16) : r.nama ? '—' : '' }),
              tahuTd,
              el('td', { class: 'c pv', title: r.bank }, r.kode, el('small', { class: 'muted', text: r.bank + ' · input CARE: ' + r.penginput })));
          }))))) : el('div', { class: 'card section' }, el('div', { class: 'empty', text: 'Belum ada setoran di bulan ini. Unggah laporan Store Safe CARE di tab Ringkasan.' }));
      box.replaceChildren(head, list);
    }).catch(function (e) { box.replaceChildren(errBox(e)); });
  }

  /* ---------- Petty cash (dari laporan CARE) ---------- */
  function bacaXlsx(file) {
    if (!window.XLSX) return Promise.reject(new Error('Pembaca Excel belum termuat, coba lagi'));
    return file.arrayBuffer().then(function (buf) {
      var wb = XLSX.read(buf, { type: 'array' });
      return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }).slice(0, 20000);
    });
  }
  /** Kotak unggah: bisa ketuk untuk memilih file, atau seret & lepas file ke kotak ini. */
  function dropZone(o) {
    var input = el('input', { type: 'file', accept: o.accept || '.xlsx,.xls', multiple: o.multiple ? true : null });
    var drop = el('label', { class: 'drop' + (o.kecil ? ' drop-sm' : '') }, el('span', { class: 'drop-ic' }, icon(o.icon || 'upload')),
      el('span', { class: 'drop-txt' }, el('b', { text: o.judul }), el('span', { text: o.ket || 'Ketuk untuk memilih, atau seret & lepas file ke sini' })), input);
    input.addEventListener('change', function () { var fs = Array.prototype.slice.call(input.files || []); input.value = ''; if (fs.length) o.onFiles(fs); });
    aktifkanDrop(drop, function (fs) { o.onFiles(fs); });
    return drop;
  }
  /** Seret & lepas ke kotak .drop; onFiles(fileList) atau isi input lalu picu 'change'. */
  function aktifkanDrop(drop, target) {
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) {
      var fs = e.dataTransfer && e.dataTransfer.files ? Array.prototype.slice.call(e.dataTransfer.files) : [];
      if (!fs.length) return;
      if (typeof target === 'function') { target(fs); return; }
      try { target.files = e.dataTransfer.files; target.dispatchEvent(new Event('change')); } catch (er) { toast('Browser ini belum mendukung seret & lepas, ketuk untuk memilih file', true); }
    });
  }
  // file yang dilepas di luar kotak unggah jangan sampai membuka file itu di browser
  ['dragover', 'drop'].forEach(function (t) { window.addEventListener(t, function (e) { if (!e.target.closest || !e.target.closest('.drop')) e.preventDefault(); }); });
  /** Kirim hanya transaksi 35 hari sebelum data terakhir yang sudah ada (laporan CARE berisi seluruh riwayat). */
  function saringCare(aoa, jenis) {
    var sampai = store.get('careSampai.' + jenis);
    if (!sampai) return aoa;
    var p = dParts(sampai.slice(0, 10)), batas = new Date(Date.UTC(p.y, p.m - 1, p.d - 35)).toISOString().slice(0, 10);
    return aoa.filter(function (r) {
      for (var i = 0; i < r.length; i++) { var v = String(r[i] == null ? '' : r[i]); if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(v)) return v.slice(0, 10) >= batas; }
      return true;
    });
  }
  function kirimCare(jenis, file) {
    return bacaXlsx(file).then(function (aoa) {
      return api(jenis === 'safe' ? 'safeUpload' : 'pettyUpload', { aoa: saringCare(aoa, jenis), fileName: file.name });
    }).then(function (r) { if (r.sampai) store.set('careSampai.' + jenis, r.sampai); swrClear(); return r; });
  }
  function pesanCare(jenis, r) {
    return (jenis === 'safe' ? 'Store Safe CARE: ' : 'Petty Cash CARE: ') + r.baru + ' transaksi baru' + (r.ubah ? ', ' + r.ubah + ' berubah' : '') +
      ' · saldo ' + (jenis === 'safe' ? 'brankas ' : '') + rpx(r.saldo) + (jenis === 'safe' && r.belum ? ' · belum disetor ' + rpx(r.belum) : '');
  }
  function prosesPetty(file, onDone) {
    toast('Membaca ' + file.name + '…');
    kirimCare('petty', file).then(function (r) { toast(pesanCare('petty', r)); if (onDone) onDone(); }).catch(function (e) { toast(e.message, true); });
  }

  function viewKasPetty(v) {
    pageHead(v, 'Petty Cash', 'Saldo dan pengeluaran dari laporan Petty Cash CARE. Uang fisik di BAP dicocokkan dengan saldo CARE saat closing.');
    var tools = el('div', { class: 'toolbar2' }), body = el('div', null, skel(3));
    v.append(tools, body);
    var cari = '';
    function load(bulan) {
      apiSwr('pettyList', { bulan: bulan || '' }).then(function (p) {
        tools.replaceChildren(p.bulanTersedia.length ? monthSel(p.bulanTersedia, p.bulan, load) : null);
        var dz = dropZone({ judul: 'Unggah laporan Petty Cash CARE', ket: '…_PettyCash.xlsx · ketuk atau seret & lepas ke sini', onFiles: function (fs) { prosesPetty(fs[0], function () { load(p.bulan); }); } });
        if (!p.waktu) {
          body.replaceChildren(el('div', { class: 'card' }, el('h3', { text: 'Belum ada data petty cash' }),
            el('p', { class: 'sub', text: 'Unduh laporan Petty Cash dari CARE (file …_PettyCash.xlsx), lalu unggah di sini. Unggah ulang kapan saja; transaksi yang sama tidak dobel.' }), dz));
          return;
        }
        var cek = p.bap, beda = cek && cek.selisih != null && Math.abs(cek.selisih) >= 1000;
        var top = el('div', { class: 'card' },
          el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Saldo petty cash (CARE)' }), el('p', { class: 'sub', text: 'Transaksi terakhir ' + fTime(p.waktu) + ' · diunggah ' + fTime(p.unggah) })),
            el('b', { class: 'big-num num', text: rpx(p.saldo) })),
          cek ? el('ul', { class: 'calc bap-cek' }, el('li', null, el('span', null, 'Fisik di BAP ' + dShort(cek.tanggal), el('small', { text: rpx(cek.petty) + (cek.care != null ? ' · saldo CARE saat itu ' + rpx(cek.care) : ' · laporan CARE belum mencakup BAP ini') })),
            cek.selisih == null ? el('span', { class: 'tag', text: 'Menunggu' }) : !beda ? el('span', { class: 'tag tag-good', text: '✓ Cocok' }) : selTag(cek.selisih))) : null,
          el('p', { class: 'note', text: 'Unggah laporan CARE sebelum closing supaya petty cash di BAP langsung dicocokkan.' }));
        var maxK = Math.max.apply(null, p.kategori.map(function (k) { return Math.max(k.ini, k.lalu); }).concat([1]));
        var katCard = el('div', { class: 'card section' },
          el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Pengeluaran ' + bulanLabel(p.bulan) }), el('p', { class: 'sub', text: 'Bulan lalu ' + rpx(p.totalLalu) })),
            el('b', { class: 'big-num num', text: rpx(p.totalIni) })),
          p.kategori.length ? el('ul', { class: 'kat-list' }, p.kategori.map(function (k) {
            return el('li', null, el('div', { class: 'kat-top' }, el('span', { text: k.akun.charAt(0) + k.akun.slice(1).toLowerCase() }), el('b', { class: 'num', text: nf.format(Math.round(k.ini)) })),
              bar(Math.max(0, k.ini), maxK), el('small', { class: 'muted', text: k.n + ' transaksi · bulan lalu ' + nf.format(Math.round(k.lalu)) }));
          })) : el('div', { class: 'empty', text: 'Belum ada pengeluaran' }));
        var ganti = el('div', { class: 'card section' }, el('h3', { text: 'Penggantian dari regional' }),
          p.penggantian.length ? el('ul', { class: 'calc setor-list' }, p.penggantian.map(function (g) {
            return el('li', null, el('span', null, dShort(g.waktu.slice(0, 10)) + ' ' + g.waktu.slice(0, 4), el('small', { text: g.ket || 'Kas regional' })), el('span', { class: 'tag tag-good', text: '+ ' + rpx(g.nominal) }));
          })) : el('div', { class: 'empty', text: 'Belum ada' }));
        var listBox = el('div');
        var inp = el('input', { type: 'search', class: 'inp', placeholder: 'Cari transaksi (mis. transport, cetak, galon)', value: cari });
        function drawTrx() {
          var q = cari.trim().toLowerCase();
          var xs = p.trx.filter(function (x) { return !q || (x.akun + ' ' + x.ket + ' ' + x.kode).toLowerCase().indexOf(q) >= 0; });
          listBox.replaceChildren(xs.length ? el('ul', { class: 'calc trx-list' }, xs.map(function (x) {
            var masuk = x.debit > 0;
            return el('li', { class: x.status === 'Reversed' ? 'rev' : '' }, el('span', null, x.ket || x.akun, el('small', { text: x.waktu.slice(8, 10) + '/' + x.waktu.slice(5, 7) + ' ' + x.waktu.slice(11, 16) + ' · ' + x.akun.toLowerCase() + (x.status === 'Reversed' ? ' · dibatalkan' : '') + ' · saldo ' + nf.format(x.saldo) })),
              el('b', { class: 'num ' + (masuk ? 'c-good' : ''), text: (masuk ? '+' : '−') + nf.format(masuk ? x.debit : x.kredit) }));
          })) : el('div', { class: 'empty', text: 'Tidak ada transaksi' }));
        }
        inp.addEventListener('input', function () { cari = inp.value; drawTrx(); });
        var trx = el('div', { class: 'card section' }, el('h3', { text: 'Transaksi ' + bulanLabel(p.bulan) + ' (' + p.trx.length + ')' }), inp, listBox);
        drawTrx();
        body.replaceChildren(el('div', { class: 'section-sm' }, dz), top, katCard, ganti, trx);
      }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    load();
  }

  /* ---------- Rekap BAP ---------- */
  function kirimPos(file) {
    if (!window.XLSX) return Promise.reject(new Error('Pembaca Excel belum termuat, coba lagi'));
    return file.arrayBuffer().then(function (buf) {
      var wb = XLSX.read(buf, { type: 'array' });
      var aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }).slice(0, 3000);
      aoa = aoa.map(function (r) { return r.map(function (c) { return c instanceof Date ? c.toISOString().slice(0, 10) : c; }); });
      return api('posUpload', { aoa: aoa, fileName: file.name });
    }).then(function (r) { swrClear(); return r; });
  }
  function pesanPos(r) { return 'Laporan POS ' + r.hari.map(function (h) { return dShort(h.tanggal) + ' tunai ' + rpx(h.tunai); }).join(' · ') + ' tersimpan'; }
  function prosesPos(file, onDone) {
    toast('Membaca ' + file.name + '…');
    kirimPos(file).then(function (r) { toast(pesanPos(r)); if (onDone) onDone(); }).catch(function (e) { toast(e.message, true); });
  }

  /* ---------- Unggah Data: satu tempat untuk semua file ---------- */
  var JENIS_FILE = { sto: ['Barang datang (STO) → Putaway', 'inbox'], promo: ['List Promo bulanan (New Arrival & Store Selected)', 'tag'], dsr: ['DSR (Item DSR Report)', 'chart'], bin: ['Stok By Bin', 'box'], pos: ['Laporan POS Receivable', 'cash'], petty: ['Petty Cash CARE', 'wallet'], safe: ['Store Safe CARE', 'bank'] };
  function kenaliFile(file) {
    if (!window.XLSX) return Promise.reject(new Error('Pembaca Excel belum termuat. Periksa koneksi lalu muat ulang halaman.'));
    return file.arrayBuffer().then(function (buf) {
      var nm = XLSX.read(buf, { type: 'array', bookSheets: true }).SheetNames || [];
      if (nm.indexOf('TAKE OUT NEW PRODUCT') >= 0 || nm.indexOf('STORE-SELECTED') >= 0) return 'promo';
      var wb = XLSX.read(buf, { type: 'array', sheetRows: 40 });
      var aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
      for (var i = 0; i < aoa.length; i++) {
        var r = (aoa[i] || []).map(function (x) { return String(x).trim().toLowerCase().replace(/\s+/g, ' '); });
        var has = function (k) { return r.indexOf(k) >= 0; };
        if (has('sku code') && (has('requested qty') || has('received qty'))) return 'sto';
        if (has('invoice no') && has('order date')) return 'dsr';
        if (has('sku code') && has('bin code')) return 'bin';
        if (has('site code') && has('description')) return 'pos';
        if (has('id code') && has('deposit type')) return 'safe';
        if (has('id code') && has('balance')) return 'petty';
      }
      return null;
    });
  }
  function viewUnggahData(v) {
    pageHead(v, 'Unggah Data', 'Seret beberapa file sekaligus: DSR, By Bin, laporan POS, Petty Cash, Store Safe, dan List Promo bulanan. Jenis file dikenali otomatis.');
    var list = el('div', { class: 'ud-list' });
    var dz = dropZone({ accept: '.xlsx,.xls,.xlsb,.csv', multiple: true, judul: 'Seret semua file ke sini', ket: 'Bisa beberapa file sekaligus · atau ketuk untuk memilih', onFiles: function (fs) { antre(fs); } });
    v.append(el('div', { class: 'card' }, dz,
      el('div', { class: 'tags', style: 'margin-top:12px' }, Object.keys(JENIS_FILE).map(function (k) { return el('span', { class: 'tag' }, JENIS_FILE[k][0]); }))),
      list,
      el('p', { class: 'note', text: 'DSR dan By Bin tetap menampilkan ringkasan dulu, tekan "Unggah sekarang" untuk menyimpan. Laporan CARE dan POS langsung disimpan (data yang sama tidak dobel).' }));
    var rantai = Promise.resolve();
    function antre(files) { files.forEach(function (f) { var kartu = baris(f); rantai = rantai.then(function () { return proses(f, kartu); }); }); }
    function baris(file) {
      var st = el('span', { class: 'muted', text: 'Menunggu…' }), ic = el('span', { class: 'file-ic' }, icon('file')), area = el('div');
      var k = el('div', { class: 'card ud-item' }, el('div', { class: 'file-row' }, ic, el('div', null, el('b', { text: file.name }), st)), area);
      list.prepend(k);
      return { st: st, ic: ic, area: area, set: function (t, cls) { st.textContent = t; st.className = cls || 'muted'; } };
    }
    function proses(file, k) {
      k.set('Mengenali jenis file…');
      return kenaliFile(file).then(function (j) {
        if (!j) throw new Error('Jenis file tidak dikenali. Pastikan file asli dari CARE / sistem (DSR, By Bin, POS Receivable, Petty Cash, Store Safe).');
        k.ic.replaceChildren(icon(JENIS_FILE[j][1])); k.ic.className = 'file-ic ok';
        k.set(JENIS_FILE[j][0] + ' · memproses…');
        if (j === 'dsr') { k.set(JENIS_FILE[j][0]); dsrProses(file, k.area, null); return; }
        if (j === 'bin') { k.set(JENIS_FILE[j][0]); binProses(file, k.area, null); return; }
        if (j === 'sto') return bacaXlsx(file).then(function (aoa) {
          var it = paBaca(aoa); if (!it.length) throw new Error('Tidak ada SKU di file STO ini');
          S.paMasuk = { items: it, nama: file.name };
          k.set('✓ ' + JENIS_FILE[j][0] + ': ' + it.length + ' SKU · membuka Putaway…', 'c-good');
          setTimeout(function () { location.hash = '#/putaway'; }, 600);
        });
        var p = j === 'pos' ? kirimPos(file) : j === 'promo' ? kirimPromo(file) : kirimCare(j, file);
        return p.then(function (r) { k.set('✓ ' + (j === 'pos' ? pesanPos(r) : j === 'promo' ? pesanPromo(r) : pesanCare(j, r)), 'c-good'); });
      }).catch(function (e) { k.ic.className = 'file-ic'; k.set('✗ ' + (e.message || e), 'c-bad'); });
    }
  }

  function viewKasRekap(v) {
    pageHead(v, 'Rekap BAP Kas', 'Semua BAP per bulan, dicocokkan dengan nota dan laporan POS. Versi Google Sheet terbarui otomatis.');
    var tools = el('div', { class: 'toolbar2' }), body = el('div', null, skel(3));
    v.append(tools, body);
    function load(bulan) {
      apiSwr('bapList', { bulan: bulan || qparam('bulan') }).then(function (d) {
        tools.replaceChildren(monthSel(d.bulanTersedia, d.bulan, function (b) { history.replaceState(null, '', '#/kas-rekap?bulan=' + b); load(b); }),
          d.tautan.rekap ? el('a', { class: 'btn btn-ghost btn-sm', href: d.tautan.rekap, target: '_blank', rel: 'noopener' }, icon('file'), 'Google Sheet rekap') : null,
          d.tautan.arsip ? el('a', { class: 'btn btn-ghost btn-sm', href: d.tautan.arsip, target: '_blank', rel: 'noopener' }, icon('file'), 'BAP lama') : null,

          d.list.length ? dlBtn(function () {
            xlsxDownload('BAP Kas ' + bulanLabel(d.bulan), [{ name: 'BAP', rows: [['Tanggal', 'Penghitung', 'Floating', 'Float to Till', 'Selisih modal', 'Cash at Till', 'Tunai nota', 'Selisih nota', 'Tunai POS', 'Selisih POS', 'Brankas CARE', 'Selisih CARE', 'Store Safe', 'Petty Cash', 'Saldo CARE', 'Selisih petty', 'Catatan']].concat(d.list.slice().reverse().map(function (b) {
              return [b.tanggal, b.nama, b.floating, b.floatTill, b.selisihModal, b.cashTill, b.tunaiNota, b.selisihNota, b.tunaiPos, b.selisihPos, b.cashCare, b.selisihCare, b.safe, b.petty, b.pettyCare, b.selisihPetty, b.catatan];
            })) }]);
          }) : null);
        var dzPos = dropZone({ kecil: true, judul: 'Unggah laporan POS Receivable', ket: 'Biasanya otomatis dari email · bisa juga ketuk atau seret & lepas file ke sini', onFiles: function (fs) { prosesPos(fs[0], function () { load(d.bulan); }); } });
        if (!d.list.length && !d.pos.length) { body.replaceChildren(emptyCard('Belum ada BAP di bulan ini'), el('div', { class: 'section' }, dzPos)); return; }
        var cash = 0, sn = 0, hs = 0;
        d.list.forEach(function (b) { cash += b.cashTill; sn += b.selisihNota || 0; if (b.selisihNota || b.selisihModal || b.selisihPos || b.selisihSafe || Math.abs(b.selisihPetty || 0) >= 1000 || Math.abs(b.selisihCare || 0) > 1000) hs++; });
        var stats = el('div', { class: 'stats' },
          el('div', { class: 'stat' }, el('span', { text: 'Hari ada BAP' }), el('b', { text: String(d.list.length) })),
          el('div', { class: 'stat' }, el('span', { text: 'Total Cash at Till' }), el('b', { class: 'num', text: nf.format(cash) })),
          el('div', { class: 'stat' }, el('span', { text: 'Hari ada selisih' }), el('b', { class: hs ? 'c-warn' : 'c-good', text: String(hs) })),
          el('div', { class: 'stat' }, el('span', { text: 'Belum disetor' }), el('b', { class: 'num ' + (d.totalBelum ? 'c-warn' : 'c-good'), text: d.totalBelum ? nf.format(d.totalBelum) : '✓' })));
        var list = el('div', { class: 'bap-list' }, d.list.map(function (b) {
          var lamaTag = b.sumber === 'impor';
          var gid = lamaTag && d.gid && d.gid[b.ref] != null ? d.gid[b.ref] : null;
          var tags = el('div', { class: 'tags' },
            lamaTag ? el('span', { class: 'tag', text: 'BAP lama' }) : null,
            b.selisihModal == null ? null : b.selisihModal ? el('span', { class: 'tag ' + (b.selisihModal < 0 ? 'tag-bad' : 'tag-warn'), text: 'Modal ' + (b.selisihModal > 0 ? '+' : '−') + nf.format(Math.abs(b.selisihModal)) }) : el('span', { class: 'tag tag-good', text: 'Modal pas' }),
            b.selisihNota == null ? null : b.selisihNota ? el('span', { class: 'tag ' + (b.selisihNota < 0 ? 'tag-bad' : 'tag-warn'), text: 'Nota ' + (b.selisihNota > 0 ? '+' : '−') + nf.format(Math.abs(b.selisihNota)) }) : el('span', { class: 'tag tag-good', text: 'Nota pas' }),
            b.tunaiPos == null ? (lamaTag ? null : el('span', { class: 'tag', text: 'POS menunggu' })) : b.selisihPos ? el('span', { class: 'tag tag-bad', text: '⚠ POS ' + (b.selisihPos > 0 ? '+' : '−') + nf.format(Math.abs(b.selisihPos)) }) : el('span', { class: 'tag tag-good', text: '✅ POS cocok' }),
            b.selisihPetty == null ? null : Math.abs(b.selisihPetty) < 1000 ? el('span', { class: 'tag tag-good', text: 'Petty ✓' }) : el('span', { class: 'tag ' + (b.selisihPetty < 0 ? 'tag-bad' : 'tag-warn'), text: 'Petty ' + (b.selisihPetty > 0 ? '+' : '−') + nf.format(Math.abs(b.selisihPetty)) }),
            b.sisaSetor ? el('span', { class: 'tag tag-warn', text: 'Belum disetor ' + nf.format(b.sisaSetor) }) : null,
            b.cashCare == null ? null : Math.abs(b.selisihCare) <= 1000 ? el('span', { class: 'tag tag-good', text: 'Brankas ✓' }) : el('span', { class: 'tag tag-bad', text: '⚠ Brankas ' + (b.selisihCare > 0 ? '+' : '−') + nf.format(Math.abs(b.selisihCare)) }),
            b.cek || b.cekCare ? el('span', { class: 'tag tag-warn', text: 'Perlu dicek' }) : null,
            b.koreksi.length ? el('span', { class: 'tag', text: 'Dikoreksi' }) : null);
          return el('details', { class: 'card bap-row' },
            el('summary', null,
              el('div', { class: 'bap-date' }, el('b', { text: String(Number(b.tanggal.slice(8))) }), el('span', { text: dDayName(b.tanggal).slice(0, 3) })),
              el('div', { class: 'bap-main' }, el('div', { class: 'hist-top' }, el('b', { text: 'Cash ' + rpx(b.cashTill) }), el('span', { class: 'muted', text: b.nama || (b.ref ? 'tab ' + b.ref : '') })), tags)),
            bapDetail(b),
            el('div', { class: 'row', style: 'margin-top:10px;flex-wrap:wrap;gap:8px' },
              el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { unduhBap(b); } }, icon('download'), 'Unduh BAP'),
              gid != null && d.tautan.arsip ? el('a', { class: 'btn btn-ghost btn-sm', href: d.tautan.arsip.replace(/\/edit$/, '/edit#gid=' + gid), target: '_blank', rel: 'noopener' }, icon('file'), 'Buka tab "' + b.ref + '"') : null,
              isAdmin() ? el('a', { class: 'btn btn-ghost btn-sm', href: '#/kas?tgl=' + b.tanggal + '&koreksi=1' }, 'Koreksi') : null));
        }));
        var posCard = d.pos.length ? el('div', { class: 'card section' }, el('h3', { text: 'Laporan POS (CARE) bulan ini' }),
          el('div', { class: 'tbl-wrap' }, el('table', { class: 't' },
            el('thead', null, el('tr', null, ['Tanggal', 'Tunai', 'Non-tunai', 'Total', 'Bank charge', 'Sumber'].map(function (h) { return el('th', { text: h }); }))),
            el('tbody', null, d.pos.map(function (p) {
              return el('tr', null, el('td', { text: dShort(p.tanggal) }), el('td', { class: 'num', text: nf.format(p.tunai) }), el('td', { class: 'num', text: nf.format(p.nonTunai) }),
                el('td', { class: 'num', text: nf.format(p.total) }), el('td', { class: 'num', text: nf.format(Math.round(p.bankCharge)) }), el('td', { text: p.sumber === 'email' ? 'email' : 'unggah' }));
            }))))) : null;
        body.replaceChildren(stats, list, posCard, el('div', { class: 'section' }, dzPos));
      }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    load();
  }

  /* ---------- Kartu Beranda: Kas hari ini ---------- */
  function kasCard() {
    var box = el('div', { class: 'card kas-home' }, el('div', { class: 'skel', style: 'min-height:60px' }));
    function draw(r) {
      var rows = [];
      rows.push(el('li', null, el('span', { class: 'kh-ic ' + (r.bap ? 'ok' : 'wait') }, icon(r.bap ? 'check' : 'cash')),
        el('div', null, el('b', { text: r.bap ? 'BAP hari ini sudah diisi' : 'BAP hari ini belum diisi' }), el('small', { text: r.bap ? r.bap.nama + ' · ' + r.bap.waktu.slice(11, 16) : 'Isi saat closing · pengingat jam ' + hhmmStr(r.ingat) })),
        r.bap ? null : el('a', { class: 'btn btn-primary btn-sm', href: '#/kas' }, 'Isi BAP')));
      if (r.mulai || r.totalBelum) {
        var telat = r.belum.some(function (b) { return b.telat; });
        rows.push(el('li', null, el('span', { class: 'kh-ic ' + (r.totalBelum ? (telat ? 'bad' : 'wait') : 'ok') }, icon('upload')),
          el('div', null, el('b', { text: r.totalBelum ? 'Belum disetor ' + rpx(r.totalBelum) : 'Semua uang sudah disetor' }),
            el('small', { text: r.totalBelum ? 'Uang ' + r.belum.map(function (b) { return dShort(b.tanggal); }).join(', ') + (telat ? ' · ada yang terlambat' : '') + (r.care ? ' · menurut CARE' : '') : r.care ? 'Menurut laporan Store Safe CARE' : 'Tercatat di Setoran Bank' })),
          r.totalBelum ? (r.care ? el('a', { class: 'btn btn-ghost btn-sm', href: '#/kas-setor' }, 'Lihat') : el('button', { class: 'btn btn-orange btn-sm', type: 'button', text: 'Sudah disetor', onclick: function () { setorModal(r.belum, function (nr) { swrClear(); draw(nr); }); } })) : null));
      }
      var p = r.petty;
      if (p && (p.saldo != null || p.fisik != null)) {
        var beda = p.selisih != null && Math.abs(p.selisih) >= 1000;
        rows.push(el('li', null, el('span', { class: 'kh-ic ' + (beda ? 'bad' : p.selisih == null ? 'wait' : 'ok') }, icon('wallet')),
          el('div', null, el('b', { text: 'Petty cash ' + (p.saldo != null ? 'CARE ' + rpx(p.saldo) : rpx(p.fisik)) }),
            el('small', { text: p.selisih == null ? (p.sampai ? 'Data CARE sampai ' + fTime(p.sampai) : 'Laporan CARE belum diunggah') : 'BAP ' + dShort(p.tanggal) + ' ' + rpx(p.fisik) + (beda ? ' · beda ' + rpx(p.selisih) : ' · cocok') })),
          el('a', { class: 'btn btn-ghost btn-sm', href: '#/kas-petty' }, 'Lihat')));
      }
      box.replaceChildren(el('div', { class: 'card-head' }, el('h3', { text: 'Kas hari ini' }), el('a', { class: 'duty-link', href: '#/kas-rekap' }, 'Rekap', icon('arrow'))),
        el('ul', { class: 'kh-list' }, rows));
    }
    apiSwr('kasStatus').then(draw).catch(function () { box.remove(); });
    return box;
  }
  function hhmmStr(m) { m = Number(m) || 0; return String(Math.floor(m / 60)).padStart(2, '0') + '.' + String(m % 60).padStart(2, '0'); }

  /* =================== TAHAP 2: laporan, stok, jadwal =================== */

  function pageHead(v, title, desc) {
    // HP: judul sudah tampil di atas, cukup keterangannya. Laptop: judul + ikon berwarna sesuai grup menu.
    var m = routeOf(current()) || routeOf('beranda');
    v.append(el('section', { class: 'page-desc', style: '--c:' + m.g.color },
      el('span', { class: 'pd-tile', 'aria-hidden': 'true' }, icon(m.r.icon || m.g.icon)),
      el('div', { class: 'pd-tx' }, el('small', { class: 'pd-grp', text: m.g.label }), el('h2', { class: 'pd-title', text: title }), desc ? el('p', { text: desc }) : null)));
  }
  function bulanLabel(ym) { var p = String(ym).split('-'); return BULAN[Number(p[1]) - 1] + ' ' + p[0]; }
  function monthSel(list, val, onChange) {
    var s = el('select', { class: 'sel', 'aria-label': 'Pilih bulan' });
    (list.indexOf(val) < 0 ? [val].concat(list) : list).forEach(function (m) { var o = el('option', { value: m, text: bulanLabel(m) }); if (m === val) o.selected = true; s.append(o); });
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }
  function modeSeg(onChange) {
    return segmented([['netto', 'Netto'], ['bruto', 'Bruto']], S.mode, function (m) { S.mode = m; store.set('mode', m); onChange(); });
  }
  function bar(value, max, cls) {
    var pct = max > 0 ? Math.max(0, Math.min(100, value / max * 100)) : 0;
    return el('div', { class: 'bar-track' }, el('i', { class: cls || '', style: 'width:' + pct.toFixed(1) + '%' }));
  }
  function loadLap(bulan) {
    S.lap = S.lap || {};
    var k = bulan || '_';
    if (S.lap[k]) return Promise.resolve(S.lap[k]);
    return swrPromise('laporan', { bulan: bulan || '' }, function () { S.lap = {}; }).then(function (d) { S.lap[k] = d; S.lap[d.bulan] = d; return d; });
  }
  function skel(n) { var a = []; for (var i = 0; i < (n || 1); i++) a.push(el('div', { class: 'skel', style: 'margin-bottom:14px' })); return a; }
  function emptyCard(text) { return el('div', { class: 'card' }, el('div', { class: 'empty', text: text })); }
  var HARI_URUT = [1, 2, 3, 4, 5, 6, 0];
  function weekday(iso) { var p = dParts(iso); return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); }
  function key2() { return S.mode === 'bruto' ? 2 : 3; }

  /* ---------- Sales Trend ---------- */
  function viewTrend(v) {
    pageHead(v, 'Sales Trend', 'Jam dan hari paling ramai, dari data DSR.');
    var tools = el('div', { class: 'toolbar2' });
    var body = el('div', null, skel(3));
    v.append(tools, body);
    var bulan = S.trendBulan || '', tanggal = '';
    function load() {
      loadLap(bulan).then(function (d) { bulan = d.bulan; S.trendBulan = bulan; draw(d); }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function draw(d) {
      var K = key2();
      var dates = {}; d.jam.forEach(function (x) { dates[x[0]] = 1; });
      var dl = Object.keys(dates).sort();
      if (!dl.length) { tools.replaceChildren(monthSel(d.bulanTersedia, bulan, function (m) { bulan = m; tanggal = ''; load(); })); body.replaceChildren(emptyCard('Belum ada data bulan ini')); return; }
      if (dl.indexOf(tanggal) < 0) tanggal = dl[dl.length - 1];
      var dsel = el('select', { class: 'sel', 'aria-label': 'Pilih tanggal' });
      dl.slice().reverse().forEach(function (t) { var o = el('option', { value: t, text: dDayName(t) + ', ' + dShort(t) }); if (t === tanggal) o.selected = true; dsel.append(o); });
      dsel.addEventListener('change', function () { tanggal = dsel.value; draw(d); });
      tools.replaceChildren(monthSel(d.bulanTersedia, bulan, function (m) { bulan = m; tanggal = ''; load(); }), dsel, modeSeg(function () { draw(d); }));

      var H = []; for (var h = 8; h <= 22; h++) H.push(h);
      var day = {}, sumH = {}, cnt = dl.length;
      d.jam.forEach(function (x) { if (x[0] === tanggal) day[x[1]] = { v: x[K], t: x[4] }; sumH[x[1]] = (sumH[x[1]] || 0) + x[K]; });
      var items = H.map(function (h) { return { label: String(h), v: day[h] ? day[h].v : 0, t: day[h] ? day[h].t : 0, avg: (sumH[h] || 0) / cnt }; });
      var peak = items.slice().sort(function (a, b) { return b.avg - a.avg; })[0];

      var perDate = {}; d.jam.forEach(function (x) { perDate[x[0]] = (perDate[x[0]] || 0) + x[K]; });
      var wd = {}; Object.keys(perDate).forEach(function (t) { var w = weekday(t); (wd[w] = wd[w] || []).push(perDate[t]); });
      var wdAvg = HARI_URUT.map(function (w) { var a = wd[w] || []; return { w: w, v: a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : 0, n: a.length }; });
      var wdMax = Math.max.apply(null, wdAvg.map(function (x) { return x.v; }).concat([1]));
      var bestDay = wdAvg.slice().sort(function (a, b) { return b.v - a.v; })[0];

      var heat = {}, heatN = {};
      d.jam.forEach(function (x) { var k = weekday(x[0]) + '|' + x[1]; heat[k] = (heat[k] || 0) + x[K]; });
      Object.keys(perDate).forEach(function (t) { var w = weekday(t); heatN[w] = (heatN[w] || 0) + 1; });
      var hmax = 1; Object.keys(heat).forEach(function (k) { var w = k.split('|')[0]; hmax = Math.max(hmax, heat[k] / heatN[w]); });

      body.replaceChildren(
        el('div', { class: 'insights' },
          el('div', { class: 'insight' }, el('span', { text: 'Jam tersibuk ' + BULAN[dParts(bulan + '-01').m - 1] }), el('b', { text: pad2(peak.label) + '.00–' + pad2(Number(peak.label) + 1) + '.00' }), el('small', { text: 'rata-rata ' + fRpShort(peak.avg) + ' per hari' })),
          el('div', { class: 'insight' }, el('span', { text: 'Hari teramai' }), el('b', { text: HARI[bestDay.w] }), el('small', { text: 'rata-rata ' + fRpShort(bestDay.v) })),
          el('div', { class: 'insight' }, el('span', { text: 'Total ' + dShort(tanggal) }), el('b', { text: fRpShort(perDate[tanggal] || 0) }), el('small', { text: (S.mode === 'netto' ? 'Netto' : 'Bruto') }))),
        el('div', { class: 'card section' }, el('h3', { text: 'Per jam · ' + dLong(tanggal) }),
          el('p', { class: 'sub', text: 'Batang = sales jam itu, garis = rata-rata jam yang sama bulan ini. Ketuk batang untuk detail.' }),
          hourChart(items)),
        el('div', { class: 'grid grid-2 section' },
          el('div', { class: 'card' }, el('h3', { text: 'Rata-rata per hari' }), el('p', { class: 'sub', text: 'Sales harian rata-rata per hari dalam seminggu' }),
            el('div', { class: 'hbars' }, wdAvg.map(function (x) {
              return el('div', { class: 'hb-row' }, el('span', { class: 'hb-lbl', text: HARI[x.w] }), bar(x.v, wdMax, x === bestDay ? 'hot' : ''), el('b', { class: 'num', text: fRpShort(x.v) }));
            }))),
          el('div', { class: 'card' }, el('h3', { text: 'Peta jam sibuk' }), el('p', { class: 'sub', text: 'Makin gelap = makin ramai (rata-rata ' + BULAN[dParts(bulan + '-01').m - 1] + ')' }),
            el('div', { class: 'scroll-x' }, el('table', { class: 'heat' },
              el('thead', null, el('tr', null, el('th'), H.map(function (h) { return el('th', { text: h }); }))),
              el('tbody', null, HARI_URUT.map(function (w) {
                return el('tr', null, el('th', { text: HARI[w].slice(0, 3) }), H.map(function (h) {
                  var val = heatN[w] ? (heat[w + '|' + h] || 0) / heatN[w] : 0;
                  var a = val / hmax;
                  return el('td', { title: HARI[w] + ' ' + h + '.00: ' + fRpShort(val), style: 'background:rgba(15,42,122,' + (0.06 + a * 0.9).toFixed(2) + ')' });
                }));
              })))))));
    }
    load();
  }
  function pad2(n) { n = Number(n); return (n < 10 ? '0' : '') + n; }

  function hourChart(items) {
    var wrap = el('div', { class: 'chart' }), tip = el('div', { class: 'tip' });
    requestAnimationFrame(function () {
      var W = Math.max(300, Math.round(wrap.clientWidth || 600)), H = 220, ml = 40, mr = 6, mt = 10, mb = 22;
      var max = 1; items.forEach(function (i) { max = Math.max(max, i.v, i.avg); });
      var stp = niceStep(max / 4), top = Math.ceil(max / stp) * stp;
      var y = function (v) { return mt + (H - mt - mb) * (1 - v / top); };
      var bw = (W - ml - mr) / items.length;
      var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      function s(tag, a, txt) { var e = document.createElementNS(NS, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; }
      for (var g = 0; g <= top + 1; g += stp) {
        s('line', { x1: ml, x2: W - mr, y1: y(g), y2: y(g), stroke: '#E4E9F2' });
        s('text', { x: ml - 6, y: y(g) + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#5E6A85' }, g === 0 ? '0' : (g / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt');
      }
      var pts = [];
      items.forEach(function (it, i) {
        var x = ml + i * bw;
        if (it.v > 0) s('rect', { x: x + bw * 0.16, y: y(it.v), width: bw * 0.68, height: Math.max(0, y(0) - y(it.v)), rx: Math.min(4, bw * 0.3), fill: '#16379A' });
        pts.push((x + bw / 2) + ',' + y(it.avg));
        s('text', { x: x + bw / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 11, fill: '#5E6A85' }, it.label);
        var hit = s('rect', { x: x, y: mt, width: bw, height: H - mt - mb, fill: 'transparent' });
        var show = function (ev) {
          tip.replaceChildren(el('b', { text: pad2(it.label) + '.00–' + pad2(Number(it.label) + 1) + '.00' }), el('div', { text: 'Sales: ' + fRpShort(it.v) + (it.t ? ' · ' + it.t + ' trx' : '') }), el('div', { text: 'Rata-rata: ' + fRpShort(it.avg) }));
          tip.style.display = 'block';
          var rect = wrap.getBoundingClientRect();
          tip.style.left = Math.max(0, Math.min(rect.width - tip.offsetWidth, ev.clientX - rect.left - tip.offsetWidth / 2)) + 'px';
          tip.style.top = Math.max(0, ev.clientY - rect.top - tip.offsetHeight - 12) + 'px';
        };
        hit.addEventListener('mousemove', show); hit.addEventListener('click', show);
        hit.addEventListener('mouseleave', function () { tip.style.display = 'none'; });
      });
      s('polyline', { points: pts.join(' '), fill: 'none', stroke: '#F26B3A', 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      wrap.replaceChildren(svg, tip);
    });
    return wrap;
  }

  /* ---------- RA Performance ---------- */
  function viewRA(v) {
    pageHead(v, 'RA Performance', 'Penjualan, transaksi, UPT dan basket per sales person.');
    var tools = el('div', { class: 'toolbar2' }), body = el('div', null, skel(2));
    v.append(tools, body);
    var bulan = S.raBulan || '', lingkup = 'bulan', tanggal = '', TG = {}, OMT = null;
    function load() {
      loadLap(bulan).then(function (d) {
        bulan = d.bulan; S.raBulan = bulan;
        return swrPromise('raTarget', { bulan: bulan }).then(function (t) {
          TG = {};
          OMT = t.auto ? { a: t.auto.omniAct || 0, t: t.auto.omniToko || 0, n: (t.auto.list || []).length } : null;
          ((t.auto && t.auto.list) || []).forEach(function (x) { TG[x.ra] = x.target; });
          Object.keys(t.targets || {}).forEach(function (k) { if (t.targets[k] > 0) TG[k] = t.targets[k]; });
        }, function () { TG = {}; OMT = null; }).then(function () { draw(d); });
      }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function draw(d) {
      var K = key2();
      var dates = {}; d.ra.forEach(function (x) { dates[x[1]] = 1; });
      var dl = Object.keys(dates).sort();
      if (dl.indexOf(tanggal) < 0) tanggal = dl[dl.length - 1] || '';
      var dsel = el('select', { class: 'sel' + (lingkup === 'hari' ? '' : ' hide'), 'aria-label': 'Pilih tanggal' });
      dl.slice().reverse().forEach(function (t) { var o = el('option', { value: t, text: dShort(t) }); if (t === tanggal) o.selected = true; dsel.append(o); });
      dsel.addEventListener('change', function () { tanggal = dsel.value; draw(d); });
      tools.replaceChildren(monthSel(d.bulanTersedia, bulan, function (m) { bulan = m; load(); }),
        segmented([['bulan', 'Sebulan'], ['hari', 'Per hari']], lingkup, function (x) { lingkup = x; draw(d); }), dsel, modeSeg(function () { draw(d); }));
      var by = {}, HO = lingkup === 'bulan' ? d.raHO : null;
      if (HO) {
        HO.list.forEach(function (x) { by[x.nama] = { nama: x.nama, s: K === 2 ? x.b : x.n, own: K === 2 ? x.ownB : x.ownN, q: x.q, t: x.trx }; });
      } else d.ra.forEach(function (x) {
        if (lingkup === 'hari' && x[1] !== tanggal) return;
        var o = by[x[0]] || (by[x[0]] = { nama: x[0], s: 0, q: 0, t: 0 });
        o.s += x[K]; o.q += x[4]; o.t += x[5];
      });
      var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.s - a.s; });
      var share = HO ? (K === 2 ? HO.share.b : HO.share.n) : 0, dilTot = HO ? (K === 2 ? HO.dilebur.b : HO.dilebur.n) : 0;
      var total = list.reduce(function (s, x) { return s + x.s; }, 0), max = list.length ? list[0].s : 1;
      if (!list.length) { body.replaceChildren(emptyCard('Belum ada data')); return; }
      body.replaceChildren(el('div', { class: 'card' },
        el('div', { class: 'card-head' }, el('h3', { text: lingkup === 'hari' ? dLong(tanggal) : bulanLabel(bulan) }), el('span', { class: 'muted num', text: 'Total ' + fRpShort(total) })),
        HO ? el('div', { class: 'err-box warn-box', style: 'margin:6px 0 8px' },
          el('b', { text: 'Sales dilebur Rp ' + fRp(dilTot) }), ' = Endless Aisle, Tax Invoice (B2B2G), EASAP (Tour & Travel), Wholesale & penjualan bukan atas nama RA toko, dibagi rata ke ' + HO.ras.length + ' RA (Rp ' + fRp(share) + ' per RA), sama dengan perhitungan HO. Paper bag, item non-produk & voucher tidak dihitung. UPT, qty & basket hanya dari transaksi RA sendiri.',
          HO.dilebur.rinci.length ? el('div', { class: 'muted', style: 'margin-top:4px;font-size:12px', text: 'Rincian: ' + HO.dilebur.rinci.map(function (r) { return r[0] + ' ' + fRpShort(K === 2 ? r[1] : r[2]); }).join(' · ') }) : null)
          : el('p', { class: 'note', style: 'margin:4px 0 6px', text: 'Per hari = transaksi Walk In atas nama sendiri. Sales dilebur dibagi per bulan (lihat mode Sebulan).' }),
        lingkup === 'bulan' && OMT && OMT.t ? el('div', { class: 'omni-bersama' }, el('span', { class: 'omni-lbl', text: 'Omnichannel toko · tanggungan bersama' }), el('b', { class: 'num omni-val', text: fRpShort(OMT.a) + ' / ' + fRpShort(OMT.t) }),
          bar(OMT.a, OMT.t, OMT.a >= OMT.t ? 'good' : ''),
          el('small', { class: 'muted', text: fPct(OMT.a / OMT.t) + ' · dilebur & dibagi rata: tiap RA ' + fRpShort(OMT.a / (OMT.n || 1)) + ' dari target ' + fRpShort(OMT.t / (OMT.n || 1)) + ' · EA, Eigerindo Voucher, Tax Invoice & EASAP' })) : null,
        el('div', { style: 'margin-bottom:8px' }, dlBtn(function () {
          xlsxDownload('RA Performance ' + (lingkup === 'hari' ? tanggal : bulanLabel(bulan)), [{ name: 'RA', rows: [['Peringkat', 'Nama', 'Sales (' + (K === 2 ? 'bruto' : 'netto') + ')', 'Walk In sendiri', 'Bagian dilebur', 'Kontribusi %', 'Transaksi', 'Qty', 'UPT', 'Basket']].concat(list.map(function (x, i) {
            var own = x.own != null ? x.own : x.s;
            return [i + 1, x.nama, x.s, own, x.own != null ? share : 0, Math.round((total ? x.s / total : 0) * 1000) / 10, x.t, x.q, x.t ? Math.round(x.q / x.t * 100) / 100 : '', x.t ? Math.round(own / x.t) : ''];
          })) }]);
        })),
        el('ul', { class: 'ra-list' }, list.map(function (x, i) {
          return el('li', null,
            el('span', { class: 'rank' + (i < 3 ? ' top' : ''), text: i + 1 }),
            el('div', { class: 'ra-main' },
              el('div', { class: 'ra-top' }, el('b', { text: titleCase(x.nama) }), el('b', { class: 'num', text: fRpShort(x.s) })),
              bar(x.s, max, i === 0 ? 'hot' : ''),
              el('div', { class: 'tags' },
                lingkup === 'bulan' && TG[x.nama] ? el('span', { class: 'tag ' + (x.s >= TG[x.nama] ? 'tag-good' : 'tag-warn'), text: fPct(x.s / TG[x.nama]) + ' dari target ' + fRpShort(TG[x.nama]) }) : null,
                el('span', { class: 'tag', text: fPct(total ? x.s / total : 0) + ' kontribusi' }),
                el('span', { class: 'tag', text: fNum(x.t) + ' trx' }),
                el('span', { class: 'tag', text: 'UPT ' + fDec(x.t ? x.q / x.t : null) }),
                el('span', { class: 'tag', text: 'Basket ' + fRpShort(x.t ? (x.own != null ? x.own : x.s) / x.t : null) }),
                x.own != null ? el('span', { class: 'tag', text: 'Walk In ' + fRpShort(x.own) + ' + dilebur ' + fRpShort(share) }) : null)));
        }))));
    }
    load();
  }

  /* ---------- Produk & Promo ---------- */
  function viewProduk(v) {
    pageHead(v, 'Produk & Promo', 'Kategori, produk terlaris dan kontribusi promo.');
    var tools = el('div', { class: 'toolbar2' }), body = el('div', null, skel(3));
    v.append(tools, body);
    var bulan = S.prBulan || '', topN = 20, q = '';
    function load() { loadLap(bulan).then(function (d) { bulan = d.bulan; S.prBulan = bulan; draw(d); }).catch(function (e) { body.replaceChildren(errBox(e)); }); }
    function draw(d) {
      var K = key2();
      tools.replaceChildren(monthSel(d.bulanTersedia, bulan, function (m) { bulan = m; load(); }), modeSeg(function () { draw(d); }));
      if (!d.kategori.length) { body.replaceChildren(emptyCard('Belum ada data bulan ini')); return; }
      var k3 = {};
      d.kategori.forEach(function (x) { var o = k3[x[0]] || (k3[x[0]] = { nama: x[0], s: 0, q: 0, sub: [] }); o.s += x[K]; o.q += x[4]; o.sub.push({ nama: x[1], s: x[K], q: x[4] }); });
      var kats = Object.keys(k3).map(function (k) { return k3[k]; }).sort(function (a, b) { return b.s - a.s; });
      var total = kats.reduce(function (s, x) { return s + x.s; }, 0), kmax = kats[0].s;
      var par = d.pareto[S.mode === 'bruto' ? 'bruto' : 'netto'];
      var promos = d.promo.map(function (x) { return { nama: x[0], s: x[K], q: x[3], t: x[4] }; }).sort(function (a, b) { return b.s - a.s; });
      var pmax = promos.length ? Math.max(promos[0].s, 1) : 1;
      var prodList = el('ol', { class: 'prod-list' });
      var search = el('input', { class: 'hb-search', type: 'search', placeholder: 'Cari produk…', value: q });
      function drawProd() {
        var qq = search.value.trim().toLowerCase();
        var rows = d.produk.map(function (x) { return { sku: x[0], nama: x[1], k3: x[2], k4: x[3], q: x[4], s: K === 2 ? x[5] : x[6] }; })
          .sort(function (a, b) { return b.s - a.s; })
          .filter(function (x) { return !qq || (x.nama + ' ' + x.k4 + ' ' + x.sku).toLowerCase().indexOf(qq) >= 0; });
        var pm = rows.length ? rows[0].s : 1;
        prodList.replaceChildren(rows.slice(0, topN).map(function (x, i) {
          return el('li', null, el('span', { class: 'rank' + (i < 3 && !qq ? ' top' : ''), text: i + 1 }),
            el('div', { class: 'ra-main' },
              el('div', { class: 'ra-top' }, el('b', { class: 'prod-name', text: x.nama }), el('b', { class: 'num', text: fRpShort(x.s) })),
              bar(x.s, pm),
              el('div', { class: 'muted', style: 'font-size:12.5px', text: titleCase(x.k3) + ' · ' + titleCase(x.k4) + ' · ' + fNum(x.q) + ' pcs' })));
        }));
      }
      search.addEventListener('input', function () { q = search.value; drawProd(); });
      drawProd();
      body.replaceChildren(
        el('div', { class: 'insights' },
          el('div', { class: 'insight' }, el('span', { text: 'Pareto 80/20' }), el('b', { text: fNum(par.n80) + ' produk' }), el('small', { text: 'dari ' + fNum(par.total) + ' produk terjual (' + fPct(par.total ? par.n80 / par.total : 0) + ') menyumbang 80% sales' })),
          el('div', { class: 'insight' }, el('span', { text: 'Kategori utama' }), el('b', { text: titleCase(kats[0].nama) }), el('small', { text: fPct(total ? kats[0].s / total : 0) + ' dari sales' })),
          el('div', { class: 'insight' }, el('span', { text: 'Sales dengan promo' }), el('b', { text: fPct(total ? 1 - ((promos.filter(function (p) { return p.nama === '(tanpa promo)'; })[0] || { s: 0 }).s / total) : 0) }), el('small', { text: 'sisanya harga normal' }))),
        el('div', { class: 'grid grid-2 section' },
          el('div', { class: 'card' }, el('h3', { text: 'Kontribusi kategori' }), el('p', { class: 'sub', text: 'Ketuk kategori untuk melihat subkategori' }),
            el('div', { class: 'kat-list' }, kats.map(function (k) {
              var subs = k.sub.sort(function (a, b) { return b.s - a.s; });
              return el('details', { class: 'kat' }, el('summary', null,
                el('div', { class: 'hb-row' }, el('span', { class: 'hb-lbl', text: titleCase(k.nama) }), bar(k.s, kmax, 'hot'), el('b', { class: 'num', text: fPct(total ? k.s / total : 0) }))),
                el('div', { class: 'kat-sub' }, subs.map(function (s) {
                  return el('div', { class: 'hb-row sm' }, el('span', { class: 'hb-lbl', text: titleCase(s.nama) }), bar(s.s, subs[0].s), el('span', { class: 'num', text: fRpShort(s.s) }));
                })));
            }))),
          el('div', { class: 'card' }, el('h3', { text: 'Kontribusi promo' }), el('p', { class: 'sub', text: 'Sales per nama promo' }),
            el('div', { class: 'promo-list' }, promos.map(function (p) {
              return el('div', { class: 'promo' }, el('div', { class: 'ra-top' }, el('span', { class: 'prod-name', text: p.nama }), el('b', { class: 'num', text: fPct(total ? p.s / total : 0) })),
                bar(p.s, pmax, p.nama === '(tanpa promo)' ? '' : 'hot'),
                el('div', { class: 'muted', style: 'font-size:12.5px', text: fRpShort(p.s) + ' · ' + fNum(p.t) + ' trx · ' + fNum(p.q) + ' pcs' }));
            })))),
        naSalesCard(d, K),
        el('div', { class: 'card section' },
          el('div', { class: 'card-head' }, el('h3', { text: 'Produk terlaris' }),
            segmented([['20', 'Top 20'], ['50', 'Top 50'], ['100', 'Top 100']], String(topN), function (x) { topN = Number(x); drawProd(); })),
          search, prodList,
          el('div', { style: 'margin-top:12px' }, dlBtn(function () {
            xlsxDownload('Produk & Promo ' + bulanLabel(d.bulan), [
              { name: 'Produk terlaris', rows: [['SKU', 'Nama', 'Kategori', 'Sub kategori', 'Qty', 'Bruto', 'Netto']].concat(d.produk.map(function (x) { return [x[0], x[1], x[2], x[3], x[4], x[5], x[6]]; })) },
              { name: 'Kategori', rows: [['Kategori', 'Sub kategori', 'Bruto', 'Netto', 'Qty']].concat(d.kategori) },
              { name: 'Promo', rows: [['Promo', 'Bruto', 'Netto', 'Qty', 'Transaksi']].concat(d.promo) }]);
          }))));
    }
    load();
  }

  /* ---------- Customer & Retur ---------- */
  function viewCustomer(v) {
    pageHead(v, 'Customer & Retur', 'Member dengan belanja terbesar dan barang yang dikembalikan.');
    var tab = S.custTab || 'customer';
    var tools = el('div', { class: 'toolbar2' }), body = el('div', null, skel(2));
    v.append(tools, body);
    var bulan = S.rtBulan || '';
    function draw() {
      var seg = segmented([['customer', 'Customer'], ['retur', 'Retur']], tab, function (x) { tab = x; S.custTab = x; draw(); });
      tools.replaceChildren(seg);
      body.replaceChildren(skel(2));
      if (tab === 'customer') {
        (S.cust ? Promise.resolve(S.cust) : swrPromise('customer', null, function () { S.cust = null; }).then(function (d) { S.cust = d; return d; })).then(function (d) {
          var row = function (x, i) {
            return el('li', null, el('span', { class: 'avatar', text: initials(x[0]) }),
              el('div', { class: 'hist-main' },
                el('div', { class: 'hist-top' }, el('b', { text: titleCase(x[0]) }), el('b', { class: 'num', text: fRpShort(x[1]) })),
                el('div', { class: 'tags' }, el('span', { class: 'tag', text: x[3] + '× belanja' }), el('span', { class: 'tag', text: 'terakhir ' + dShort(x[5]) }))));
          };
          body.replaceChildren(
            el('div', { class: 'insights' },
              el('div', { class: 'insight' }, el('span', { text: 'Customer tercatat' }), el('b', { text: fNum(d.jumlah) }), el('small', { text: 'yang namanya diisi di transaksi' })),
              el('div', { class: 'insight' }, el('span', { text: 'Belanja berulang' }), el('b', { text: fNum(d.berulang) }), el('small', { text: fPct(d.jumlah ? d.berulang / d.jumlah : 0) + ' dari customer tercatat' }))),
            el('div', { class: 'grid grid-2 section' },
              el('div', { class: 'card' }, el('h3', { text: 'Belanja terbesar' }), el('p', { class: 'sub', text: 'Total netto sepanjang data yang diunggah' }),
                d.top.length ? el('ul', { class: 'hist' }, d.top.slice(0, 30).map(row)) : el('div', { class: 'empty', text: 'Belum ada data customer' })),
              el('div', { class: 'card' }, el('h3', { text: 'Lama tidak belanja' }), el('p', { class: 'sub', text: 'Pernah belanja 2× atau lebih, terakhir sebelum ' + dShort(d.batasLama) + '. Cocok untuk di-follow up.' }),
                d.lama.length ? el('ul', { class: 'hist' }, d.lama.slice(0, 30).map(row)) : el('div', { class: 'empty', text: 'Belum ada. Muncul setelah data beberapa bulan terkumpul.' }))),
            el('p', { class: 'note', text: 'Hanya transaksi yang mencantumkan nama/HP customer yang terhitung. Nomor HP dan email tidak disimpan.' }));
        }).catch(function (e) { body.replaceChildren(errBox(e)); });
      } else {
        loadLap(bulan).then(function (d) {
          bulan = d.bulan; S.rtBulan = bulan;
          tools.replaceChildren(seg, monthSel(d.bulanTersedia, bulan, function (m) { bulan = m; draw(); }));
          var tot = d.retur.reduce(function (s, x) { return s + x[6]; }, 0), qty = d.retur.reduce(function (s, x) { return s + x[4]; }, 0);
          body.replaceChildren(
            el('div', { class: 'insights' },
              el('div', { class: 'insight' }, el('span', { text: 'Barang kembali' }), el('b', { text: fNum(-qty) + ' pcs' }), el('small', { text: d.retur.length + ' baris retur/tukar' })),
              el('div', { class: 'insight' }, el('span', { text: 'Nilai retur (netto)' }), el('b', { text: fRpShort(-tot) }), el('small', { text: 'mengurangi sales ' + bulanLabel(bulan) }))),
            el('div', { class: 'card section' }, el('h3', { text: 'Daftar retur & tukar barang' }), el('p', { class: 'sub', text: 'Dari baris DSR dengan qty minus' }),
              d.retur.length ? el('ul', { class: 'hist' }, d.retur.slice().reverse().map(function (x) {
                return el('li', null, el('span', { class: 'avatar ret', text: '↩' }),
                  el('div', { class: 'hist-main' },
                    el('div', { class: 'hist-top' }, el('b', { class: 'prod-name', text: x[3] }), el('b', { class: 'num c-bad', text: fRpShort(x[6]) })),
                    el('div', { class: 'muted', text: dShort(x[0]) + ' ' + x[1] + ' · ' + x[2] }),
                    el('div', { class: 'tags' }, el('span', { class: 'tag', text: fNum(x[4]) + ' pcs' }), el('span', { class: 'tag', text: titleCase(x[7]) }))));
              })) : el('div', { class: 'empty', text: 'Tidak ada retur di bulan ini' })));
        }).catch(function (e) { body.replaceChildren(errBox(e)); });
      }
    }
    draw();
  }

  /* ---------- Inventory ---------- */
  function stokStatus(x) {
    if (!x.qty) return 'Kosong';
    if (x.rasio == null) return 'Belum terjual';
    if (x.rasio < 2) return 'Tipis';
    if (x.rasio > 6) return 'Lambat';
    return 'Aman';
  }
  function viewStok(v) {
    pageHead(v, 'Monitoring Stok', 'Dari sheet SOH toko. Rasio = berapa bulan stok bisa menutup penjualan.');
    var body = el('div', null, skel(3));
    v.append(body);
    var filter = 'semua', q = '';
    (S.stok ? Promise.resolve(S.stok) : swrPromise('stok', null, function () { S.stok = null; }).then(function (d) { S.stok = d; return d; })).then(function (d) {
      var gt = d.kategori.filter(function (k) { return /grand total/i.test(k.mc3); })[0] || {};
      var kats = d.kategori.filter(function (k) { return !/grand total/i.test(k.mc3); }).sort(function (a, b) { return (b.qty || 0) - (a.qty || 0); });
      var kmax = kats.length ? kats[0].qty : 1;
      var det = d.detail.map(function (x) { x.status = stokStatus(x); return x; });
      var cnt = function (s) { return det.filter(function (x) { return x.status === s; }).length; };
      var mi = 11; while (mi > 0 && !kats.some(function (k) { return k.sales[mi]; })) mi--;
      var list = el('div', { class: 'stok-list' });
      var search = el('input', { class: 'hb-search', type: 'search', placeholder: 'Cari subkategori…' });
      var chips = el('div', { class: 'chips' });
      function drawList() {
        chips.replaceChildren([['semua', 'Semua', det.length], ['Tipis', 'Tipis', cnt('Tipis')], ['Lambat', 'Lambat', cnt('Lambat')], ['Kosong', 'Kosong', cnt('Kosong')]].map(function (c) {
          return el('button', { type: 'button', class: 'chip-btn' + (filter === c[0] ? ' on' : ''), onclick: function () { filter = c[0]; drawList(); } }, c[1], el('span', { text: c[2] }));
        }));
        var qq = search.value.trim().toLowerCase();
        var ord = { Tipis: 0, Lambat: 1, 'Belum terjual': 2, Aman: 3, Kosong: 4 };
        var rows = det.filter(function (x) { return (filter === 'semua' || x.status === filter) && (!qq || (x.mc3 + ' ' + x.mc4).toLowerCase().indexOf(qq) >= 0); })
          .sort(function (a, b) { return ord[a.status] - ord[b.status] || (a.rasio == null ? 99 : a.rasio) - (b.rasio == null ? 99 : b.rasio); });
        list.replaceChildren(rows.length ? rows.map(function (x) {
          return el('div', { class: 'stok-row' },
            el('div', null, el('b', { text: titleCase(x.mc4) }), el('div', { class: 'muted', style: 'font-size:12.5px', text: titleCase(x.mc3) + ' · display ' + fNum(x.display) + ' · terjual ' + BUL3[mi] + ' ' + fNum(x.sales[mi]) })),
            el('div', { class: 'stok-num' }, el('b', { class: 'num', text: fNum(x.qty) }), el('span', { text: 'rasio ' + (x.rasio == null ? '—' : fDec(x.rasio)) })),
            el('span', { class: 'pill st-pill-' + x.status.replace(/ /g, '-'), text: x.status }));
        }) : el('div', { class: 'empty', text: 'Tidak ada yang cocok' }));
      }
      search.addEventListener('input', drawList);
      drawList();
      body.replaceChildren(
        el('div', { class: 'insights' },
          el('div', { class: 'insight' }, el('span', { text: 'Total stok' }), el('b', { text: fNum(gt.qty) }), el('small', { text: fNum(gt.sku) + ' SKU · update ' + (d.update || '—') })),
          el('div', { class: 'insight' }, el('span', { text: 'Rasio stok' }), el('b', { text: fDec(gt.rasio) + ' bulan' }), el('small', { text: 'stok ÷ rata-rata penjualan per bulan' })),
          el('div', { class: 'insight warn' }, el('span', { text: 'Subkategori tipis' }), el('b', { text: fNum(cnt('Tipis')) }), el('small', { text: 'rasio di bawah 2 bulan' }))),
        el('div', { class: 'card section' }, el('h3', { text: 'Stok per kategori' }), el('p', { class: 'sub', text: 'Jumlah stok, display dan penjualan ' + BULAN[mi] }),
          el('div', { class: 'kat-grid' }, kats.map(function (k) {
            return el('div', { class: 'kat-card' }, el('div', { class: 'ra-top' }, el('b', { text: titleCase(k.mc3) }), el('b', { class: 'num', text: fNum(k.qty) })),
              bar(k.qty, kmax, 'hot'),
              el('div', { class: 'tags' }, el('span', { class: 'tag', text: 'rasio ' + fDec(k.rasio) }), el('span', { class: 'tag', text: 'display ' + fNum(k.display) }), el('span', { class: 'tag', text: 'terjual ' + fNum(k.sales[mi]) })));
          }))),
        el('div', { class: 'card section' }, el('h3', { text: 'Stok per subkategori' }),
          el('p', { class: 'sub', text: 'Tipis = rasio < 2 bulan · Lambat = rasio > 6 bulan' }), chips, search, list,
          el('div', { style: 'margin-top:12px' }, dlBtn(function () {
            xlsxDownload('Monitoring Stok SOH ' + CFG.STORE + ' ' + stamp(), [
              { name: 'Per subkategori', rows: [['MC LV 3', 'MC LV 4', 'Status', 'Qty', 'Display', 'Varian', 'SKU', 'Generic', 'Rasio', 'Terjual ' + BUL3[mi]]].concat(det.map(function (x) { return [x.mc3, x.mc4, x.status, x.qty, x.display, x.varian, x.sku, x.generic, x.rasio, x.sales[mi]]; })) },
              { name: 'Per kategori', rows: [['MC LV 3', 'Qty', 'Display', 'Rasio'].concat(BUL3)].concat(kats.map(function (k) { return [k.mc3, k.qty, k.display, k.rasio].concat(k.sales); })) }]);
          }))));
    }).catch(function (e) { body.replaceChildren(errBox(e)); });
  }

  /* ---------- Jadwal: request ---------- */
  var JENIS = [['OFF', 'OFF (libur)'], ['CT', 'Cuti'], ['PD', 'Shift pagi (PD)'], ['SB', 'Shift siang (SB)'], ['MD', 'Middle (MD)'], ['MC', 'Middle (MC)']];
  function statusPill(s) {
    var map = { menunggu: ['warn', 'Menunggu'], disetujui: ['good', 'Disetujui'], ditolak: ['bad', 'Ditolak'], dibatalkan: ['', 'Dibatalkan'],
      menunggu_rekan: ['warn', 'Menunggu rekan'], menunggu_admin: ['warn', 'Menunggu admin'], ditolak_rekan: ['bad', 'Ditolak rekan'],
      tersedia: ['good', 'Tersedia'], diambil: ['', 'Sudah diambil'], batal: ['', 'Batal'] };
    var m = map[s] || ['', s];
    return el('span', { class: 'tag' + (m[0] ? ' tag-' + m[0] : ''), text: m[1] });
  }
  function fDateTime(s) { return fTime(s); }

  function viewRequest(v) {
    pageHead(v, 'Request Jadwal', 'Ajukan OFF, cuti atau shift tertentu untuk periode berikutnya.');
    var body = el('div', null, skel(2));
    v.append(body);
    function load() {
      api('reqList').then(draw).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function draw(d) {
      var nx = d.periode.berikut, cur = d.periode.sekarang;
      var open = d.bolehKapanSaja ? (cur.bisaDiubah ? cur : nx) : nx;
      var info = el('div', { class: 'banner ' + (nx.terbuka ? 'b-good' : 'b-warn') },
        el('b', { text: 'Periode ' + nx.label + ' (' + dShort(nx.mulai) + ' – ' + dShort(nx.selesai) + ')' }),
        el('span', { text: nx.terbuka ? 'Request dibuka sampai ' + dShort(nx.batas.slice(0, 10)) + ' pukul 23.59.' : 'Batas request sudah lewat (' + dShort(nx.batas.slice(0, 10)) + ').' + (d.bolehKapanSaja ? ' Sebagai admin Anda tetap bisa menambahkan.' : '') }));
      var tgl = el('input', { type: 'date', id: 'rq-t', min: d.bolehKapanSaja ? todayJkt() : nx.mulai, max: nx.selesai, value: '' });
      var jenis = el('select', { id: 'rq-j' }, JENIS.map(function (j) { return el('option', { value: j[0], text: j[1] }); }));
      var alasan = el('input', { id: 'rq-a', maxlength: 200, placeholder: 'mis. acara keluarga' });
      var pakai = el('input', { type: 'checkbox', id: 'rq-s' });
      var pakaiBox = el('label', { class: 'check' + (d.simpananSaya ? '' : ' hide'), for: 'rq-s' }, pakai, 'Pakai simpanan OFF (sisa ' + d.simpananSaya + ')');
      jenis.addEventListener('change', function () { pakaiBox.classList.toggle('hide', jenis.value !== 'OFF' || !d.simpananSaya); });
      var me = S.user && S.user.username, timReq = (d.tim || []).filter(function (r) { return r.username !== me; });
      var sudah = el('div', { class: 'rq-sudah', 'aria-live': 'polite' });
      tgl.addEventListener('change', function () {
        var ada = timReq.filter(function (r) { return r.tanggal === tgl.value; });
        sudah.replaceChildren(ada.length ? el('div', { class: 'banner b-warn' }, el('b', { text: 'Tanggal ini sudah diminta:' }),
          el('span', { text: ada.map(function (r) { return firstName(r.nama) + ' ' + r.jenis + ' (' + r.status + ')'; }).join(', ') + '. Kalau bisa, pilih tanggal lain.' })) : null);
      });
      var out = el('div');
      var btn = el('button', { class: 'btn btn-orange btn-block aksi-tempel', type: 'submit', disabled: !(nx.terbuka || d.bolehKapanSaja) }, 'Kirim request');
      var form = el('form', { class: 'card', onsubmit: function (e) {
        e.preventDefault(); out.replaceChildren();
        if (!tgl.value) { out.replaceChildren(errBox(new Error('Pilih tanggalnya dulu'))); return; }
        btn.disabled = true;
        api('reqCreate', { tanggal: tgl.value, jenis: jenis.value, alasan: alasan.value, pakaiSimpanan: pakai.checked }).then(function (r) {
          toast('Request terkirim');
          if (r.peringatan.length) alert('Catatan:\n• ' + r.peringatan.join('\n• '));
          load();
        }).catch(function (err) { btn.disabled = false; out.replaceChildren(errBox(err)); });
      } },
        el('h3', { text: 'Ajukan request' }), info,
        el('div', { class: 'form-grid' },
          el('div', { class: 'field' }, el('label', { for: 'rq-t', text: 'Tanggal' }), tgl),
          el('div', { class: 'field' }, el('label', { for: 'rq-j', text: 'Jenis' }), jenis)), sudah,
        el('div', { class: 'field' }, el('label', { for: 'rq-a', text: 'Alasan' }), alasan), pakaiBox, btn, out);

      var mine = el('div', { class: 'card' }, el('h3', { text: 'Request saya' }),
        d.saya.length ? el('ul', { class: 'hist' }, d.saya.map(function (r) {
          return el('li', null, el('span', { class: 'avatar sm', text: r.jenis }),
            el('div', { class: 'hist-main' },
              el('div', { class: 'hist-top' }, el('b', { text: dLong(r.tanggal) }), statusPill(r.status)),
              el('div', { class: 'muted', text: r.alasan + (r.pakaiSimpanan ? ' · pakai simpanan OFF' : '') }),
              r.catatanAdmin ? el('div', { class: 'hist-note', text: 'Admin: ' + r.catatanAdmin }) : null,
              r.status === 'menunggu' ? el('div', { class: 'actions' }, el('button', { class: 'btn btn-ghost btn-sm', text: 'Batalkan', onclick: function (e) {
                e.target.disabled = true; api('reqCancel', { id: r.id }).then(function () { toast('Request dibatalkan'); load(); }).catch(function (err) { e.target.disabled = false; toast(err.message, true); });
              } })) : null));
        })) : el('div', { class: 'empty', text: 'Belum ada request' }));

      var adminBox = null;
      if (d.semua) {
        var pending = d.semua.filter(function (r) { return r.status === 'menunggu'; });
        var byDate = {};
        d.semua.filter(function (r) { return r.tanggal >= open.mulai && r.tanggal <= nx.selesai && (r.status === 'menunggu' || r.status === 'disetujui'); })
          .forEach(function (r) { (byDate[r.tanggal] = byDate[r.tanggal] || []).push(r); });
        adminBox = [
          el('div', { class: 'card section' }, el('h3', { text: 'Perlu diputuskan' + (pending.length ? ' (' + pending.length + ')' : '') }),
            pending.length ? el('ul', { class: 'hist' }, pending.slice().reverse().map(function (r) {
              return el('li', null, el('span', { class: 'avatar', text: initials(r.nama) }),
                el('div', { class: 'hist-main' },
                  el('div', { class: 'hist-top' }, el('b', { text: r.nama }), el('span', { class: 'tag tag-warn', text: r.jenis })),
                  el('div', null, dLong(r.tanggal)),
                  el('div', { class: 'muted', text: r.alasan + (r.pakaiSimpanan ? ' · pakai simpanan OFF' : '') }),
                  el('div', { class: 'actions' },
                    el('button', { class: 'btn btn-primary btn-sm', text: 'Setujui', onclick: function (e) { decide(e.target, r, 'setuju'); } }),
                    el('button', { class: 'btn btn-danger btn-sm', text: 'Tolak', onclick: function (e) { decide(e.target, r, 'tolak'); } }))));
            })) : el('p', { class: 'muted', style: 'margin:8px 0 0', text: 'Tidak ada request baru.' })),
          el('div', { class: 'card section' }, el('h3', { text: 'Kalender request' }), el('p', { class: 'sub', text: dShort(open.mulai) + ' – ' + dShort(nx.selesai) + ' · menunggu & disetujui' }),
            Object.keys(byDate).length ? el('ul', { class: 'cal-list' }, Object.keys(byDate).sort().map(function (t) {
              return el('li', null, el('div', { class: 'cal-date' }, el('b', { text: dParts(t).d }), el('span', { text: dDayName(t) })),
                el('div', { class: 'tags' }, byDate[t].map(function (r) { return el('span', { class: 'tag ' + (r.status === 'disetujui' ? 'tag-good' : 'tag-warn'), text: r.nama.split(' ')[0] + ' · ' + r.jenis }); })));
            })) : el('div', { class: 'empty', text: 'Belum ada request di periode ini' }))
        ];
      }
      var acc = {};
      (d.tim || []).filter(function (r) { return r.status === 'disetujui' && r.tanggal >= todayJkt(); }).forEach(function (r) { (acc[r.tanggal] = acc[r.tanggal] || []).push(r); });
      var accBox = el('div', { class: 'card section rq-acc' }, el('div', { class: 'card-head' }, el('h3', null, icon('check'), ' Request disetujui'),
          el('span', { class: 'tag tag-good', text: Object.keys(acc).reduce(function (n, t) { return n + acc[t].length; }, 0) + ' request' })),
        el('p', { class: 'sub', text: 'Sudah pasti masuk jadwal. Hari ini dan seterusnya.' + (d.semua ? ' Ketuk nama untuk mengubah atau membatalkan.' : '') }),
        Object.keys(acc).length ? el('div', { class: 'rq-acc-list' }, Object.keys(acc).sort().map(function (t) {
          return el('div', { class: 'rq-acc-row' }, el('div', { class: 'rq-acc-d' }, el('b', { text: dParts(t).d }), el('span', { text: dDayName(t) + ' · ' + dShort(t).replace(/^\d+\s*/, '') })),
            el('div', { class: 'rq-acc-n' }, acc[t].map(function (r) {
              var isi = [el('b', { text: firstName(r.nama) }), ' ' + r.jenis];
              return r.id ? el('button', { type: 'button', class: 'rq-pill rq-pill-btn j-' + String(r.jenis).toLowerCase(), title: 'Ubah atau batalkan', onclick: function () { ubahReq(r); } }, isi, icon('swap')) :
                el('span', { class: 'rq-pill j-' + String(r.jenis).toLowerCase() }, isi);
            })));
        })) : el('div', { class: 'empty', text: 'Belum ada request yang disetujui' }));
      var timBox = null;
      if (!d.semua) {
        var byD = {};
        (d.tim || []).filter(function (r) { return r.tanggal >= todayJkt() && r.status === 'menunggu'; }).forEach(function (r) { (byD[r.tanggal] = byD[r.tanggal] || []).push(r); });
        timBox = el('div', { class: 'card section' }, el('h3', { text: 'Request tim yang menunggu' }),
          el('p', { class: 'sub', text: 'Belum diputuskan admin. Cek dulu sebelum mengajukan supaya tidak bentrok.' }),
          Object.keys(byD).length ? el('ul', { class: 'cal-list' }, Object.keys(byD).sort().map(function (t) {
            return el('li', null, el('div', { class: 'cal-date' }, el('b', { text: dParts(t).d }), el('span', { text: dDayName(t) })),
              el('div', { class: 'tags' }, el('span', { class: 'muted', style: 'font-size:12px;margin-right:4px', text: dShort(t) }),
                byD[t].map(function (r) { return el('span', { class: 'tag ' + (r.status === 'disetujui' ? 'tag-good' : 'tag-warn'), text: firstName(r.nama) + ' · ' + r.jenis + (r.status === 'menunggu' ? ' (menunggu)' : '') }); })));
          })) : el('div', { class: 'empty', text: 'Tidak ada request yang menunggu' }));
      }
      body.replaceChildren(accBox, el('div', { class: 'grid grid-2' }, form, mine), timBox, adminBox);
    }
    function ubahReq(r) {
      var JK = [['PD', 'Pagi (PD)'], ['SB', 'Siang (SB)'], ['MD', 'Middle (MD)'], ['MC', 'Middle (MC)'], ['OFF', 'OFF'], ['CT', 'Cuti (CT)'], ['SC', 'SC'], ['NS', 'NS']];
      var tgl = el('input', { type: 'date', value: r.tanggal, id: 'ru-t' });
      var jen = el('select', { id: 'ru-j' }, JENIS.map(function (j) { return el('option', { value: j[0], text: j[1], selected: j[0] === r.jenis ? true : null }); }));
      var lamaSel = el('select', { id: 'ru-l' }, el('option', { value: '', text: 'Pilih shift…' }), JK.map(function (j) { return el('option', { value: j[0], text: j[1] }); }));
      var lamaBox = el('div', { class: 'field' + (r.terbit ? '' : ' hide') }, el('label', { for: 'ru-l', text: 'Shift ' + firstName(r.nama) + ' di ' + dShort(r.tanggal) + ' setelah request dilepas' }), lamaSel,
        el('small', { class: 'muted', text: 'Jadwal periode ini sudah terbit, jadi tanggal lama perlu diisi shift lain di sheet.' }));
      var cat = el('input', { id: 'ru-c', maxlength: 200, placeholder: 'Opsional, dikirim ke ' + firstName(r.nama) });
      var out = el('div');
      var back = el('div', { class: 'modal-back', onclick: function (e) { if (e.target === back) back.remove(); } });
      function kirim(batal, btn) {
        out.replaceChildren();
        var pindah = batal || tgl.value !== r.tanggal;
        if (r.terbit && pindah && !lamaSel.value) { out.replaceChildren(errBox(new Error('Pilih shift pengganti untuk tanggal lama'))); return; }
        if (batal && !confirm('Batalkan request ' + r.jenis + ' ' + r.nama + ' tanggal ' + dShort(r.tanggal) + '?')) return;
        btn.disabled = true;
        api('reqUbah', { id: r.id, batal: batal, tanggal: tgl.value, jenis: jen.value, shiftLama: lamaSel.value, catatan: cat.value }).then(function (res) {
          back.remove(); toast(batal ? 'Request dibatalkan' : 'Request diubah'); if (res.info) toast(res.info); S.jadwal = null; load();
        }).catch(function (err) { btn.disabled = false; out.replaceChildren(errBox(err)); });
      }
      back.append(el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
        el('h3', { text: 'Ubah request ' + firstName(r.nama) }),
        el('p', { class: 'sub', text: r.jenis + ' · ' + dLong(r.tanggal) + (r.pakaiSimpanan ? ' · pakai simpanan OFF' : '') + (r.alasan ? ' · ' + r.alasan : '') }),
        el('div', { class: 'form-grid' }, el('div', { class: 'field' }, el('label', { for: 'ru-t', text: 'Tanggal' }), tgl), el('div', { class: 'field' }, el('label', { for: 'ru-j', text: 'Jenis' }), jen)),
        lamaBox, el('div', { class: 'field' }, el('label', { for: 'ru-c', text: 'Catatan' }), cat), out,
        el('div', { class: 'row-btns', style: 'margin-top:12px;justify-content:space-between' },
          el('button', { type: 'button', class: 'btn btn-danger', text: 'Batalkan request', onclick: function (e) { kirim(true, e.currentTarget); } }),
          el('div', { class: 'row-btns' }, el('button', { type: 'button', class: 'btn btn-ghost', text: 'Tutup', onclick: function () { back.remove(); } }),
            el('button', { type: 'button', class: 'btn btn-primary', text: 'Simpan', onclick: function (e) { kirim(false, e.currentTarget); } })))));
      document.body.append(back);
    }
    function decide(btn, r, k) {
      var cat = k === 'tolak' ? prompt('Alasan ditolak (opsional):', '') : '';
      if (cat === null) return;
      btn.disabled = true;
      api('reqDecide', { id: r.id, keputusan: k, catatan: cat || '' }).then(function (res) {
        toast(k === 'setuju' ? 'Request disetujui' : 'Request ditolak');
        if (res.info) alert(res.info);
        S.jadwal = null; load();
      }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
    }
    load();
  }

  /* ---------- Jadwal: tukar shift ---------- */
  function loadTim() {
    if (S.tim) return Promise.resolve(S.tim);
    return api('tim').then(function (d) { S.tim = d; return d; });
  }
  function viewTukar(v) {
    pageHead(v, 'Tukar Shift', 'Ajukan tukar shift dengan rekan. Rekan menerima dulu, lalu admin menyetujui.');
    var body = el('div', null, skel(2));
    v.append(body);
    function load() {
      Promise.all([loadTim(), api('tukarList')]).then(function (r) { draw(r[0], r[1]); }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function draw(tim, d) {
      var me = S.user.username;
      var tgl = el('input', { type: 'date', id: 'tk-t', min: todayJkt() });
      var rekan = el('select', { id: 'tk-r' }, el('option', { value: '', text: 'Pilih rekan' }),
        tim.users.filter(function (u) { return u.username !== me; }).map(function (u) { return el('option', { value: u.username, text: u.nama }); }));
      var alasan = el('input', { id: 'tk-a', maxlength: 200, placeholder: 'mis. ada keperluan pagi' });
      var out = el('div');
      var btn = el('button', { class: 'btn btn-orange btn-block aksi-tempel', type: 'submit' }, 'Ajukan tukar shift');
      var form = el('form', { class: 'card', onsubmit: function (e) {
        e.preventDefault(); out.replaceChildren();
        if (!tgl.value || !rekan.value) { out.replaceChildren(errBox(new Error('Pilih tanggal dan rekan dulu'))); return; }
        btn.disabled = true;
        api('tukarCreate', { tanggal: tgl.value, rekan: rekan.value, alasan: alasan.value }).then(function (t) {
          toast('Pengajuan terkirim ke ' + t.namaRekan); load();
        }).catch(function (err) { btn.disabled = false; out.replaceChildren(errBox(err)); });
      } },
        el('h3', { text: 'Ajukan tukar shift' }),
        el('p', { class: 'sub', text: 'Shift Anda dan rekan di tanggal itu diambil otomatis dari jadwal.' }),
        el('div', { class: 'form-grid' },
          el('div', { class: 'field' }, el('label', { for: 'tk-t', text: 'Tanggal' }), tgl),
          el('div', { class: 'field' }, el('label', { for: 'tk-r', text: 'Tukar dengan' }), rekan)),
        el('div', { class: 'field' }, el('label', { for: 'tk-a', text: 'Alasan' }), alasan), btn, out);

      function item(t, actions) {
        return el('li', null, el('span', { class: 'avatar sm', text: '⇄' }),
          el('div', { class: 'hist-main' },
            el('div', { class: 'hist-top' }, el('b', { text: dLong(t.tanggal) }), statusPill(t.status)),
            el('div', null, t.namaPemohon + ' (' + t.shiftPemohon + ') ⇄ ' + t.namaRekan + ' (' + t.shiftRekan + ')'),
            el('div', { class: 'muted', text: t.alasan }), actions ? el('div', { class: 'actions' }, actions) : null));
      }
      var masuk = d.saya.filter(function (t) { return t.rekan === me && t.status === 'menunggu_rekan'; });
      var lists = [
        masuk.length ? el('div', { class: 'card section hl' }, el('h3', { text: 'Menunggu jawaban Anda (' + masuk.length + ')' }),
          el('ul', { class: 'hist' }, masuk.map(function (t) {
            return item(t, [
              el('button', { class: 'btn btn-primary btn-sm', text: 'Terima', onclick: function (e) { act(e.target, 'tukarRespond', { id: t.id, terima: true }, 'Diterima, menunggu admin'); } }),
              el('button', { class: 'btn btn-danger btn-sm', text: 'Tolak', onclick: function (e) { act(e.target, 'tukarRespond', { id: t.id, terima: false }, 'Ditolak'); } })]);
          }))) : null,
        el('div', { class: 'card section' }, el('h3', { text: 'Pengajuan saya' }),
          d.saya.length ? el('ul', { class: 'hist' }, d.saya.map(function (t) {
            var can = t.pemohon === me && (t.status === 'menunggu_rekan' || t.status === 'menunggu_admin');
            return item(t, can ? [el('button', { class: 'btn btn-ghost btn-sm', text: 'Batalkan', onclick: function (e) { act(e.target, 'tukarCancel', { id: t.id }, 'Dibatalkan'); } })] : null);
          })) : el('div', { class: 'empty', text: 'Belum ada pengajuan' }))
      ];
      if (d.semua) {
        var pend = d.semua.filter(function (t) { return t.status === 'menunggu_admin'; });
        lists.push(el('div', { class: 'card section' }, el('h3', { text: 'Perlu disetujui admin' + (pend.length ? ' (' + pend.length + ')' : '') }),
          pend.length ? el('ul', { class: 'hist' }, pend.map(function (t) {
            return item(t, [
              el('button', { class: 'btn btn-primary btn-sm', text: 'Setujui', onclick: function (e) { act(e.target, 'tukarDecide', { id: t.id, keputusan: 'setuju' }, 'Tukar shift disetujui'); } }),
              el('button', { class: 'btn btn-danger btn-sm', text: 'Tolak', onclick: function (e) { act(e.target, 'tukarDecide', { id: t.id, keputusan: 'tolak' }, 'Ditolak'); } })]);
          })) : el('p', { class: 'muted', style: 'margin:8px 0 0', text: 'Tidak ada yang menunggu.' })));
      }
      body.replaceChildren(form, lists);
    }
    function act(btn, action, payload, msg) {
      btn.disabled = true;
      api(action, payload).then(function (r) { toast(msg); if (r && r.info) alert(r.info); S.jadwal = null; load(); }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
    }
    load();
  }

  /* ---------- Jadwal: simpanan OFF ---------- */
  function viewSimpanan(v) {
    pageHead(v, 'Simpanan OFF', 'OFF yang tertunda karena masuk di hari libur.');
    var body = el('div', null, skel(2));
    v.append(body);
    function load() {
      Promise.all([api('simpananList'), isAdmin() ? loadTim() : Promise.resolve(null)]).then(function (r) { draw(r[0], r[1]); }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function item(s, admin) {
      return el('li', null, el('span', { class: 'avatar', text: initials(s.nama) }),
        el('div', { class: 'hist-main' },
          el('div', { class: 'hist-top' }, el('b', { text: admin ? s.nama : 'Masuk ' + dShort(s.tanggalMasuk) }), statusPill(s.status)),
          el('div', { class: 'muted', text: (admin ? 'Masuk ' + dShort(s.tanggalMasuk) + ' · ' : '') + s.keterangan + (s.diambilTanggal ? ' · diambil ' + dShort(s.diambilTanggal) : '') }),
          admin && s.status === 'tersedia' ? el('div', { class: 'actions' },
            el('button', { class: 'btn btn-ghost btn-sm', text: 'Tandai diambil', onclick: function (e) {
              var t = prompt('Tanggal diambil (YYYY-MM-DD):', todayJkt()); if (!t) return;
              act(e.target, { id: s.id, status: 'diambil', tanggal: t });
            } }),
            el('button', { class: 'btn btn-danger btn-sm', text: 'Batalkan', onclick: function (e) { if (confirm('Batalkan simpanan ini?')) act(e.target, { id: s.id, status: 'batal' }); } })) : null));
    }
    function act(btn, payload) {
      btn.disabled = true;
      api('simpananSet', payload).then(function () { toast('Tersimpan'); load(); }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
    }
    function draw(d, tim) {
      var parts = [
        el('div', { class: 'insights' }, el('div', { class: 'insight' }, el('span', { text: 'Simpanan OFF saya' }), el('b', { text: d.saldo + ' hari' }), el('small', { text: 'bisa dipakai saat request OFF' }))),
        el('div', { class: 'card section' }, el('h3', { text: 'Riwayat saya' }),
          d.saya.length ? el('ul', { class: 'hist' }, d.saya.map(function (s) { return item(s, false); })) : el('div', { class: 'empty', text: 'Belum ada simpanan OFF' }))
      ];
      if (d.semua && tim) {
        var u = el('select', { id: 'sp-u' }, el('option', { value: '', text: 'Pilih anggota tim' }), tim.users.map(function (x) { return el('option', { value: x.username, text: x.nama }); }));
        var t = el('input', { type: 'date', id: 'sp-t', value: todayJkt() });
        var k = el('input', { id: 'sp-k', maxlength: 200, placeholder: 'mis. masuk menggantikan saat libur' });
        var out = el('div');
        var btn = el('button', { class: 'btn btn-primary btn-block', type: 'submit', text: 'Tambah simpanan OFF' });
        parts.push(el('form', { class: 'card section', onsubmit: function (e) {
          e.preventDefault(); out.replaceChildren(); btn.disabled = true;
          api('simpananAdd', { username: u.value, tanggalMasuk: t.value, keterangan: k.value }).then(function () { toast('Simpanan OFF ditambahkan'); load(); })
            .catch(function (err) { btn.disabled = false; out.replaceChildren(errBox(err)); });
        } }, el('h3', { text: 'Tambah simpanan OFF (admin)' }),
          el('div', { class: 'form-grid' }, el('div', { class: 'field' }, el('label', { for: 'sp-u', text: 'Nama' }), u), el('div', { class: 'field' }, el('label', { for: 'sp-t', text: 'Tanggal masuk' }), t)),
          el('div', { class: 'field' }, el('label', { for: 'sp-k', text: 'Keterangan' }), k), btn, out));
        var sald = {};
        d.semua.forEach(function (s) { if (s.status === 'tersedia') sald[s.nama] = (sald[s.nama] || 0) + 1; });
        parts.push(el('div', { class: 'card section' }, el('h3', { text: 'Semua simpanan' }),
          Object.keys(sald).length ? el('div', { class: 'tags', style: 'margin:8px 0 4px' }, Object.keys(sald).map(function (n) { return el('span', { class: 'tag tag-good', text: n.split(' ')[0] + ': ' + sald[n] }); })) : null,
          d.semua.length ? el('ul', { class: 'hist' }, d.semua.map(function (s) { return item(s, true); })) : el('div', { class: 'empty', text: 'Belum ada data' })));
      }
      body.replaceChildren(parts);
    }
    load();
  }

  /* ---------- Aktivitas ---------- */
  function viewAktivitas(v) {
    pageHead(v, 'Catatan Aktivitas', '300 aktivitas terakhir: siapa melakukan apa dan kapan.');
    var body = el('div', { class: 'card' }, skel(2));
    v.append(body);
    api('aktivitas').then(function (list) {
      var q = el('input', { class: 'hb-search', type: 'search', placeholder: 'Cari nama atau aktivitas…' });
      var ul = el('ul', { class: 'hist' });
      function draw() {
        var qq = q.value.trim().toLowerCase();
        ul.replaceChildren(list.filter(function (a) { return !qq || (a.nama + ' ' + a.aksi + ' ' + a.detail).toLowerCase().indexOf(qq) >= 0; }).slice(0, 200).map(function (a) {
          return el('li', null, el('span', { class: 'avatar sm', text: initials(a.nama) }),
            el('div', { class: 'hist-main' }, el('div', { class: 'hist-top' }, el('b', { text: a.nama }), el('span', { class: 'muted', text: fTime(a.waktu) })),
              el('div', null, el('b', { text: a.aksi }), a.detail ? ' · ' + a.detail : '')));
        }));
      }
      q.addEventListener('input', draw); draw();
      body.replaceChildren(q, list.length ? ul : el('div', { class: 'empty', text: 'Belum ada aktivitas' }));
    }).catch(function (e) { body.replaceChildren(errBox(e)); });
  }

  /* ---------- Jadwal ---------- */
  /* ---------- Jadwal: tabel, periode & unduh Excel ---------- */
  var JD_KODE = ['PD', 'SB', 'MD', 'MC', 'OFF', 'CT', 'SC', 'NS'];
  function jdCount(shift, k) { return shift.filter(function (c) { return k === 'MID' ? (c === 'MD' || c === 'MC') : c === k; }).length; }
  function jdExcel(j, label) {
    var hari = j.tanggal.map(function (t) { return dDayName(t); });
    var rows = [['JADWAL ' + label], [], ['Nama'].concat(j.tanggal.map(function (t) { return Number(t.slice(8)); })).concat(['PD', 'SB', 'MD/MC', 'OFF', 'CUTI']),
      ['Hari'].concat(hari).concat(['', '', '', '', ''])];
    j.staf.forEach(function (s) {
      rows.push([titleCase(s.nama)].concat(s.shift).concat([jdCount(s.shift, 'PD'), jdCount(s.shift, 'SB'), jdCount(s.shift, 'MID'), jdCount(s.shift, 'OFF'), jdCount(s.shift, 'CT')]));
    });
    rows.push([]);
    [['Pagi', ['PD', 'NS']], ['Siang', ['SB', 'SC']], ['Middle', ['MD', 'MC']], ['OFF', ['OFF']], ['Cuti', ['CT']]].forEach(function (r) {
      rows.push([r[0]].concat(j.tanggal.map(function (_, i) { return j.staf.filter(function (s) { return r[1].indexOf(s.shift[i]) >= 0; }).length; })));
    });
    rows.push([], ['PD 08.00–16.00', 'SB 14.00–22.00', 'MD 12.00–20.00', 'MC 11.00–19.00', 'SC 13.00–22.00', 'NS 08.00–17.00']);
    xlsxDownload('Jadwal ' + label.replace(/[^\w\- ]/g, '') + '.xlsx', [{ name: label, rows: rows }]);
  }
  function jdTable(j, day, opt) {
    opt = opt || {};
    var head = el('tr', null, el('th', { class: 'sticky-col jd-name', text: 'Nama' }), j.tanggal.map(function (t, i) {
      var p = dParts(t), we = /^(Sab|Min)/.test(dDayName(t));
      return el('th', { class: 'jd-d' + (t === day ? ' today' : '') + (we ? ' jd-we' : ''), id: t === day ? 'jd-today' : null },
        el('small', { text: dDayName(t) }), el('b', { text: p.d + (p.d === 1 || i === 0 ? ' ' + BUL3[p.m - 1] : '') }));
    }), ['PD', 'SB', 'MID', 'OFF'].map(function (c) { return el('th', { class: 'jd-sum', text: c === 'MID' ? 'MD/MC' : c }); }));
    var body = j.staf.map(function (s) {
      var me = !opt.noMe && isMe(s.nama);
      return el('tr', { class: me ? 'jd-me' : null }, el('td', { class: 'sticky-col jd-name', text: firstName(s.nama) + (me ? ' ★' : '') }),
        s.shift.map(function (c, i) {
          var td = el('td', { class: 'jd-cell' + (j.tanggal[i] === day ? ' today' : '') + (opt.cls ? ' ' + opt.cls(s, i) : '') }, c ? el('span', { class: 'sh sh-' + c, text: c }) : '');
          if (opt.onCell) { td.style.cursor = 'pointer'; td.addEventListener('click', function () { opt.onCell(s, i, td); }); }
          return td;
        }),
        ['PD', 'SB', 'MID', 'OFF'].map(function (c) { return el('td', { class: 'jd-sum', text: jdCount(s.shift, c) }); }));
    });
    var hit = function (i, codes) { return j.staf.filter(function (s) { return codes.indexOf(s.shift[i]) >= 0; }).length; };
    var foot = [
      el('tr', { class: 'jd-cnt' }, el('td', { class: 'sticky-col jd-name', text: 'Pagi / Siang' }), j.tanggal.map(function (t, i) {
        var a = hit(i, ['PD', 'NS']), b = hit(i, ['SB', 'SC']);
        return el('td', { class: (a < 2 || b < 2 ? 'jd-kurang' : '') + (t === day ? ' today' : ''), text: a + '/' + b });
      }), el('td', { colspan: 4 })),
      el('tr', { class: 'jd-cnt' }, el('td', { class: 'sticky-col jd-name', text: 'Masuk' }), j.tanggal.map(function (t, i) {
        return el('td', { class: t === day ? 'today' : '', text: hit(i, ['PD', 'NS', 'SB', 'SC', 'MD', 'MC']) });
      }), el('td', { colspan: 4 }))];
    return el('div', { class: 'scroll-x', id: 'jd-scroll' }, el('table', { class: 't jd-t' }, el('thead', null, head), el('tbody', null, body, foot)));
  }
  function jdScrollToday() {
    var th = $('#jd-today'), sc = $('#jd-scroll'), nm = sc && sc.querySelector('th.jd-name');
    if (th && sc) sc.scrollLeft = Math.max(0, th.offsetLeft - (nm ? nm.offsetWidth : 0));
  }

  /* Keterangan shift: garis waktu jam kerja */
  var SHIFT_JAM = { PD: [8, 16, 'Pagi'], NS: [8, 17, 'Pagi (NS)'], MC: [11, 19, 'Middle'], MD: [12, 20, 'Middle'], SC: [13, 22, 'Siang (SC)'], SB: [14, 22, 'Siang'] };
  function jamTxt(h) { return pad2(h) + '.00'; }
  function shiftLegend(codesDipakai) {
    var codes = ['PD', 'NS', 'MC', 'MD', 'SC', 'SB'].filter(function (c) { return c === 'PD' || c === 'SB' || c === 'MD' || c === 'MC' || codesDipakai.indexOf(c) >= 0; });
    var lo = 8, hi = 22, pct = function (h) { return ((h - lo) / (hi - lo) * 100).toFixed(2) + '%'; };
    var buka = store.get('jdLeg') !== 'tutup';
    var box = el('div', { class: 'sh-leg' + (buka ? '' : ' tutup') });
    var head = el('button', { type: 'button', class: 'sh-leg-h', 'aria-expanded': String(buka), onclick: function () {
      buka = !buka; box.classList.toggle('tutup', !buka); head.setAttribute('aria-expanded', String(buka)); store.set('jdLeg', buka ? 'buka' : 'tutup');
    } }, el('b', { text: 'Keterangan shift' }), el('span', { class: 'sh-leg-t' }, 'jam kerja', icon('chev')));
    var axis = el('div', { class: 'sh-row sh-axis' }, el('span'), el('div', { class: 'sh-lane' }, [8, 12, 16, 22].map(function (h, i, a) {
      return el('span', { class: 'sh-tick' + (i === 0 ? ' first' : i === a.length - 1 ? ' last' : ''), style: 'left:' + pct(h), text: jamTxt(h) });
    })));
    var rows = codes.map(function (c) {
      var J = SHIFT_JAM[c];
      return el('div', { class: 'sh-row' }, el('span', { class: 'sh sh-' + c, text: c }),
        el('div', { class: 'sh-lane grid' }, el('div', { class: 'sh-bar b-' + c, style: 'left:' + pct(J[0]) + ';width:calc(' + pct(J[1]) + ' - ' + pct(J[0]) + ')', text: J[2] + ' · ' + jamTxt(J[0]) + '–' + jamTxt(J[1]) })));
    });
    box.append(head, el('div', { class: 'sh-leg-b' }, axis, rows,
      el('div', { class: 'sh-other' }, el('span', null, el('span', { class: 'sh sh-OFF', text: 'OFF' }), 'Libur'), el('span', null, el('span', { class: 'sh sh-CT', text: 'CT' }), 'Cuti'))));
    return box;
  }

  function viewJadwal(v) {
    var top = el('div', { class: 'card jd-card' }, el('div', { class: 'skel', style: 'margin:4px 0' }));
    var main = el('div', { class: 'card section jd-main' }, el('div', { class: 'skel', style: 'margin:18px' }));
    v.append(top, main);
    var hi = todayJkt(), cur = null, mode = store.get('jdMode') === 'hari' ? 'hari' : 'orang', pilihHari = null, J = null, M = null;
    function per(iso) { var p = dParts(iso), y = p.y, m = p.m; if (p.d < 24) { m--; if (m < 1) { m = 12; y--; } } return y + '-' + pad2(m) + '-24'; }
    function geser(iso, k) { var p = dParts(iso), y = p.y, m = p.m + k; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + '-' + pad2(m) + '-24'; }
    function draw(j, mulai) {
      J = j; M = mulai;
      var ada = j && j.staf && j.staf.length;
      var status = mulai === cur ? 'berjalan' : mulai < cur ? 'sudah lewat' : 'berikutnya';
      var awal = ada ? j.tanggal[0] : mulai, akhir = ada ? j.tanggal[j.tanggal.length - 1] : addDays(geser(mulai, 1), -1);
      var nav = el('div', { class: 'jd-bar' },
        el('button', { class: 'jd-arr', type: 'button', 'aria-label': 'Periode sebelumnya', text: '‹', onclick: function () { pindah(geser(mulai, -1)); } }),
        el('div', { class: 'jd-per' }, el('b', { text: dShort(awal).replace(/ \d{4}$/, '') + ' – ' + dShort(akhir) }),
          el('small', null, (j && j.tab ? j.tab + ' · ' : '') + status, mulai !== cur ? [' · ', el('a', { href: '#', text: 'kembali', onclick: function (e) { e.preventDefault(); pindah(cur); } })] : null)),
        el('button', { class: 'jd-arr', type: 'button', 'aria-label': 'Periode berikutnya', text: '›', onclick: function () { pindah(geser(mulai, 1)); } }),
        ada ? el('button', { class: 'jd-dl', type: 'button', title: 'Unduh Excel', 'aria-label': 'Unduh Excel', onclick: function () { jdExcel(j, j.tab || mulai); } }, icon('download')) : null);
      var tabs = segmented([['orang', 'Per orang'], ['hari', 'Per hari']], mode, function (m) { mode = m; store.set('jdMode', m); drawMain(); });
      var dipakai = []; if (ada) j.staf.forEach(function (s) { s.shift.forEach(function (c) { if (dipakai.indexOf(c) < 0) dipakai.push(c); }); });
      top.replaceChildren(nav, ada ? el('div', { class: 'jd-tabs' }, tabs) : null, ada ? shiftLegend(dipakai) : null);
      drawMain();
    }
    function drawMain() {
      var j = J;
      if (!j || !j.staf || !j.staf.length) {
        main.replaceChildren(el('div', { class: 'empty', style: 'padding:18px', text: 'Jadwal periode ini belum terbit di sheet' + (isAdmin() ? '. Susun drafnya di menu Susun Jadwal.' : '.') }));
        return;
      }
      if (mode === 'orang') {
        main.replaceChildren(jdTable(j, hi), el('p', { class: 'jd-foot', text: 'Geser tabel ke kanan untuk tanggal berikutnya · ★ = kamu' }));
        jdScrollToday();
        return;
      }
      if (!pilihHari || j.tanggal.indexOf(pilihHari) < 0) pilihHari = j.tanggal.indexOf(hi) >= 0 ? hi : j.tanggal[0];
      var strip = el('div', { class: 'jd-days', id: 'jd-days' }, j.tanggal.map(function (t) {
        var we = /^(Sab|Min)/.test(dDayName(t));
        return el('button', { type: 'button', class: 'jd-day' + (t === pilihHari ? ' on' : '') + (t === hi ? ' now' : '') + (we ? ' we' : ''), onclick: function () { pilihHari = t; drawMain(); } },
          el('small', { text: t === hi ? 'Hari ini' : dDayName(t) }), el('b', { text: dParts(t).d }));
      }));
      main.replaceChildren(strip, el('div', { class: 'jd-dayhead' }, el('b', { text: dLong(pilihHari) })), dutyBlock(j, pilihHari));
      var on = strip.querySelector('.on'); if (on) strip.scrollLeft = Math.max(0, on.offsetLeft - strip.clientWidth / 2 + on.offsetWidth / 2);
    }
    function pindah(mulai) {
      main.replaceChildren(el('div', { class: 'skel', style: 'margin:18px' }));
      if (mulai === cur && S.jadwal) { draw(S.jadwal, mulai); return; }
      api('jadwalPeriode', { mulai: mulai }).then(function (d) { draw(d.jadwal, mulai); }).catch(function (err) { main.replaceChildren(errBox(err)); });
    }
    loadJadwal().then(function (j) {
      hi = j.hariIni || todayJkt();
      cur = j.tanggal.length ? per(j.tanggal[0]) : per(hi);
      draw(j, cur);
    }).catch(function (err) { top.replaceChildren(errBox(err)); main.replaceChildren(); });
  }

  /* ---------- Susun Jadwal (admin): draf otomatis → terbitkan ---------- */
  function viewJadwalDraf(v) {
    pageHead(v, 'Susun Jadwal', 'Draf otomatis periode berikutnya. Request yang disetujui langsung masuk dan draf disusun ulang. Terbitkan bila sudah pas.');
    var body = el('div', null, skel(2));
    v.append(body);
    var mulai = null;
    function load(extra) {
      api('jdDraf', Object.assign({ mulai: mulai || '' }, extra || {})).then(draw).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function draw(d) {
      var pi = d.periode; mulai = pi.mulai;
      var dr = d.draf, data = dr && dr.data;
      var head = el('div', { class: 'card' },
        el('div', { class: 'hist-top' }, el('h3', { text: 'Periode ' + pi.label + ' · ' + dShort(pi.mulai) + ' – ' + dShort(pi.selesai) }),
          dr ? el('span', { class: 'tag ' + (dr.status === 'terbit' ? 'tag-good' : 'tag-warn'), text: dr.status === 'terbit' ? 'Sudah terbit' : 'Draf' }) : null),
        el('p', { class: 'sub', text: dr ? 'Terakhir ' + (data && data.alasan ? data.alasan + ' · ' : '') + fTime(dr.diubah) + (dr.oleh ? ' oleh ' + dr.oleh : '') : (d.tabAda ? 'Tab periode ini sudah ada di sheet (dibuat di luar web).' : 'Belum ada draf.') }),
        el('div', { class: 'actions' },
          el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: '‹ Periode sebelumnya', onclick: function () { geser(-1); } }),
          el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Periode berikutnya ›', onclick: function () { geser(1); } })));
      if (!data) {
        head.append(el('div', { class: 'actions' }, el('button', { class: 'btn btn-orange', type: 'button', text: 'Susun draf sekarang', onclick: function (e) {
          if (d.tabAda && !confirm('Tab periode ini sudah ada di sheet. Draf baru akan menimpa isinya saat diterbitkan. Lanjut?')) return;
          e.target.disabled = true; e.target.textContent = 'Menyusun… (±30 detik)';
          (d.tabAda ? api('jdSusun', { mulai: mulai }) : api('jdDraf', { mulai: mulai, buat: true })).then(function () { load(); }).catch(function (err) { e.target.disabled = false; toast(err.message, true); });
        } })));
        body.replaceChildren(head); return;
      }
      var notes = data.catatan || [];
      var flag = {};
      notes.forEach(function (n) { if (n.nama && n.tanggal) { var k = n.nama + '|' + n.tanggal; if (flag[k] !== 'merah') flag[k] = n.level; } });
      var kunci = data.kunci || {};
      var isDraf = dr.status === 'draf';
      var tbl = jdTable(data, '', {
        min: { Pagi: 2, Siang: 2 },
        cls: function (s, i) {
          var c = 'jd-c';
          if ((s.req || []).indexOf(i) >= 0) c += ' jd-req';
          if (kunci[s.nama] && kunci[s.nama][i] != null) c += ' jd-lock';
          var f = flag[s.nama + '|' + data.tanggal[i]]; if (f) c += ' jd-' + f;
          return c;
        },
        onCell: isDraf ? function (s, i, td) {
          if ((s.req || []).indexOf(i) >= 0) { toast('Sel ini dari request yang disetujui'); return; }
          var locked = kunci[s.nama] && kunci[s.nama][i] != null;
          var sel = el('select', { class: 'jd-sel' }, el('option', { value: '', text: locked ? 'Otomatis' : '—' }),
            JD_KODE.map(function (k) { var o = el('option', { value: k, text: k }); if (k === s.shift[i] && locked) o.selected = true; return o; }));
          td.replaceChildren(sel); sel.focus();
          sel.addEventListener('click', function (e) { e.stopPropagation(); });
          sel.addEventListener('change', function () {
            sel.disabled = true;
            api('jdUbah', { mulai: mulai, nama: s.nama, tanggal: data.tanggal[i], kode: sel.value }).then(function (r) { draw({ periode: pi, tabAda: d.tabAda, draf: r.draf }); toast(sel.value ? 'Dikunci: ' + sel.value : 'Kunci dibuka'); })
              .catch(function (err) { toast(err.message, true); load(); });
          });
          sel.addEventListener('blur', function () { if (!sel.disabled) draw(d); });
        } : null
      });
      var merah = notes.filter(function (n) { return n.level === 'merah'; }), kuning = notes.filter(function (n) { return n.level !== 'merah'; });
      var noteLi = function (n) { return el('li', null, el('b', { text: (n.nama ? firstName(n.nama) : 'Tim') + (n.tanggal ? ' · ' + dDayName(n.tanggal) + ' ' + dShort(n.tanggal) : '') }), ' — ' + n.pesan); };
      var aksi = el('div', { class: 'actions' },
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { jdExcel(data, 'DRAF ' + pi.label); } }, icon('download'), ' Unduh Excel'),
        el('button', { class: 'btn btn-ghost', type: 'button', text: 'Susun ulang', onclick: function (e) {
          var paksa = dr.status === 'terbit';
          if (!confirm(paksa ? 'Jadwal ini sudah terbit. Susun ulang akan membuat draf baru yang mengganti jadwal setelah diterbitkan lagi. Lanjut?' : 'Susun ulang draf? Sel yang dikunci & request tetap dipertahankan.')) return;
          e.target.disabled = true; e.target.textContent = 'Menyusun… (±30 detik)';
          api('jdSusun', { mulai: mulai, paksa: paksa }).then(function (r) { toast('Draf disusun ulang'); draw({ periode: pi, tabAda: d.tabAda, draf: r.draf }); }).catch(function (err) { e.target.disabled = false; e.target.textContent = 'Susun ulang'; toast(err.message, true); });
        } }),
        isDraf ? el('button', { class: 'btn btn-orange', type: 'button', text: 'Terbitkan ke sheet', onclick: function (e) {
          if (!confirm('Terbitkan jadwal ' + pi.label + ' ke sheet JADWAL KARTASURA JAYA dan beri tahu tim?' + (merah.length ? '\n\nMasih ada ' + merah.length + ' catatan merah.' : ''))) return;
          e.target.disabled = true;
          api('jdTerbit', { mulai: mulai }).then(function (r) { S.jadwal = null; toast('Terbit ke tab ' + r.tab); load(); }).catch(function (err) { e.target.disabled = false; toast(err.message, true); });
        } }) : null);
      body.replaceChildren(head,
        el('div', { class: 'card section', style: 'padding:0;overflow:hidden' },
          el('div', { style: 'padding:18px 18px 8px' }, el('h3', { text: 'Draf jadwal' }),
            el('p', { class: 'sub', style: 'margin:0', text: isDraf ? 'Ketuk sel untuk mengunci shift tertentu (titik biru = dikunci, bingkai ungu = request). Merah/kuning = melanggar aturan.' : 'Sudah terbit. Perubahan selanjutnya lewat Request atau Tukar Shift.' })),
          tbl, el('div', { style: 'padding:12px 18px 18px' }, aksi)),
        el('div', { class: 'card section' }, el('h3', { text: 'Catatan aturan' }),
          !notes.length ? el('p', { class: 'muted', text: 'Semua aturan terpenuhi.' }) : null,
          merah.length ? [el('p', { class: 'jd-h-merah', text: 'Perlu keputusan (' + merah.length + ')' }), el('ul', { class: 'jd-notes' }, merah.map(noteLi))] : null,
          kuning.length ? [el('p', { class: 'jd-h-kuning', text: 'Kelonggaran (' + kuning.length + ')' }), el('ul', { class: 'jd-notes' }, kuning.map(noteLi))] : null,
          el('p', { class: 'sub', style: 'margin-top:10px', text: 'Aturan: min 2 PD & 2 SB per hari · middle (MC/MD) diusahakan di Sabtu & Minggu: weekend 5 orang, hari biasa 4 orang · 5 orang = 1 MC/MD · 4 OFF per orang (cuti terpisah) · sebelum OFF/cuti PD, sesudahnya bukan PD · maks 7 hari kerja beruntun, diusahakan jarang dan OFF tersebar rata (7 ditandai kuning, 8+ merah; disambung dari periode lalu) · tiap RA dapat OFF weekend 1× (Sabtu/Minggu digilir, yang periode lalu paling sedikit didahulukan) · tiap RA dapat middle minimal 1× · yang sedang kerja beruntun (hari ke-6/7) diprioritaskan dapat middle · Store Leader tidak OFF di weekend, PD tiap Senin, MC/MD diutamakan di weekend.' })),
        adilCard(data));
    }
    function adilCard(data) {
      var rows = data.adil;
      var card = el('div', { class: 'card section' }, el('h3', { text: 'Keadilan jadwal' }));
      if (!rows || !rows.length) { card.append(el('p', { class: 'muted', text: 'Tekan Susun ulang untuk menghitung ringkasan keadilan.' })); return card; }
      var th = function (t, ttl) { return el('th', { text: t, title: ttl || '' }); };
      var td = function (t, bad) { return el('td', { class: bad ? 'adil-bad' : '', text: String(t) }); };
      card.append(el('p', { class: 'sub', text: 'Merah = belum adil. OFF weekend dihitung termasuk cuti di Sabtu/Minggu.' }),
        el('div', { class: 'table-wrap' }, el('table', { class: 'adil-tbl' },
          el('thead', null, el('tr', null, th('Nama'), th('OFF weekend', 'periode lalu → periode ini'), th('Middle'), th('7 hari beruntun', 'berapa kali'), th('Terpanjang', 'hari kerja beruntun terpanjang, disambung dari periode lalu'), th('PD / SB'), th('OFF / Cuti'))),
          el('tbody', null, rows.map(function (r) {
            return el('tr', null,
              el('td', null, el('b', { text: firstName(r.nama) }), r.sl ? el('span', { class: 'muted', text: ' SL' }) : null),
              td(r.sl ? '—' : r.wkLalu + ' → ' + r.wk, !r.sl && r.wk !== 1),
              td(r.mid, !r.sl && !r.mid),
              td(r.k7 + '×', r.k7 > 1),
              td(r.maks + ' hari', r.maks > 7),
              td(r.pd + ' / ' + r.sb, Math.abs(r.pd - r.sb) > 3),
              td(r.off + (r.ct ? ' / ' + r.ct : '')));
          })))));
      return card;
    }
    function geser(k) {
      var p = dParts(mulai), y = p.y, m = p.m + k; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
      mulai = y + '-' + pad2(m) + '-24'; body.replaceChildren(skel(2)); load();
    }
    load();
  }

  function dokAdmin(s) {
    var box = el('div', { style: 'margin-top:18px' });
    var url = el('input', { id: 'up-url', placeholder: 'https://script.google.com/macros/s/…/exec', autocomplete: 'off' });
    var key = el('input', { id: 'up-key', placeholder: 'Kunci dari Log eksekusi mesin upload', autocomplete: 'off' });
    var btn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Sambungkan', onclick: function () {
      btn.disabled = true;
      api('setUpload', { url: url.value, kunci: key.value }).then(function () { btn.disabled = false; key.value = ''; toast('Mesin upload tersambung'); }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
    } });
    function hm(m) { m = Number(m) || 0; return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }
    function timeRow(k, label) {
      var inp = el('input', { type: 'time', id: 'set-' + k, value: hm(s[k]), style: 'max-width:150px' });
      var b = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan', onclick: function () {
        var p = String(inp.value).split(':'); if (p.length < 2) return;
        b.disabled = true;
        api('setSetting', { key: k, value: Number(p[0]) * 60 + Number(p[1]) }).then(function () { b.disabled = false; toast(label + ' disimpan'); }).catch(function (err) { b.disabled = false; toast(err.message, true); });
      } });
      return el('div', { class: 'field' }, el('label', { for: 'set-' + k, text: label }), el('div', { class: 'inline' }, inp, b));
    }
    var mb = el('input', { id: 'set-dokmb', inputmode: 'numeric', value: String(s.dok_max_mb || 300), style: 'max-width:120px' });
    var mbBtn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan', onclick: function () {
      var n = Number(mb.value); if (!(n > 0)) { toast('Isi angka MB', true); return; }
      mbBtn.disabled = true;
      api('setSetting', { key: 'dok_max_mb', value: n }).then(function () { mbBtn.disabled = false; toast('Batas ukuran disimpan'); }).catch(function (err) { mbBtn.disabled = false; toast(err.message, true); });
    } });
    box.append(el('h3', { text: 'Dokumentasi video' }),
      el('p', { class: 'sub', text: 'Batas ukuran video dan jam batas notifikasi bila video belum diunggah.' }),
      el('div', { class: 'field' }, el('label', { for: 'set-dokmb', text: 'Maksimal ukuran video (MB)' }), el('div', { class: 'inline' }, mb, mbBtn)),
      timeRow('dok_ingat_open', 'Pengingat opening mulai (RA shift pagi)'), timeRow('dok_batas_open', 'Batas video opening'),
      timeRow('dok_ingat_close', 'Pengingat closing mulai (RA shift siang)'), timeRow('dok_batas_close', 'Batas video closing'),
      (function () {
        var inp = el('input', { type: 'url', placeholder: 'https://eigerindo-my.sharepoint.com/…', id: 'set-fany' });
        apiSwr('dokList', {}).then(function (d) { if (d && d.fanyLink && !inp.value) inp.value = d.fanyLink; });
        var b = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan', onclick: function () {
          b.disabled = true; api('setFanyLink', { url: inp.value.trim() }).then(function () { b.disabled = false; swrClear('dokList'); toast('Link folder Pak Fany disimpan'); }).catch(function (e) { b.disabled = false; toast(e.message, true); });
        } });
        return el('div', { class: 'field' }, el('label', { for: 'set-fany', text: 'Link folder video Pak Fany (OneDrive, bisa edit tanpa login)' }), el('div', { class: 'inline' }, inp, b));
      })(),
      timeRow('data_batas', 'Pengingat admin: DSR & By Bin belum diunggah setelah jam'),
      el('h3', { text: 'Mesin upload', style: 'margin-top:18px' }),
      el('p', { class: 'sub', text: 'Alamat Web App dan kunci dari mesin upload di akun pemilik folder Dokumentasi.' }),
      el('div', { class: 'field' }, el('label', { for: 'up-url', text: 'Alamat Web App' }), url),
      el('div', { class: 'field' }, el('label', { for: 'up-key', text: 'Kunci' }), key), btn);
    return box;
  }
  /* ---------- Admin ---------- */
  function viewAdmin(v) { adminPage(v, 'akun'); }
  function viewTargetAdm(v) { adminPage(v, 'target'); }
  function viewPengaturan(v) { adminPage(v, 'atur'); }
  function adminPage(v, part) {
    var HEAD = { akun: ['Akun Tim', 'Setujui pendaftaran, nonaktifkan akun, reset password, dan cocokkan nama di jadwal.'],
      target: ['Target', 'Target bulanan toko, target per RA, target UPT & basket size untuk Briefing Pagi.'],
      atur: ['Pengaturan', 'Angka standar kas, batas video dokumentasi, dan mesin upload.'] }[part];
    pageHead(v, HEAD[0], HEAD[1]);
    var box = el('div', null, el('div', { class: 'skel' }));
    var setCard = el('div', { class: 'card section' }, el('h3', { text: part === 'target' ? 'Target briefing' : 'Pengaturan kas' }), el('div', { class: 'skel', style: 'margin-top:12px;min-height:60px' }));
    if (part === 'akun') v.append(box);
    if (part === 'target') v.append(targetTokoAdmin(), raTargetAdmin(), setCard);
    if (part === 'atur') v.append(setCard);
    if (part !== 'akun') api('settings').then(function (s) {
      var vals = { modal_till: Number(s.modal_till) || 0, modal_total: Number(s.modal_total) || 0 };
      var row = function (key, id, label) {
        var btn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan' });
        var inp = rpInput(id, vals[key], function (n) { vals[key] = n; });
        btn.addEventListener('click', function () {
          btn.disabled = true;
          api('setSetting', { key: key, value: vals[key] }).then(function () { btn.disabled = false; toast(label + ' disimpan'); })
            .catch(function (err) { btn.disabled = false; toast(err.message, true); });
        });
        return el('div', { class: 'field' }, el('label', { for: id, text: label }), el('div', { class: 'inline' }, inp, btn));
      };
      vals.target_basket = Number(s.target_basket) || 0;
      var uptVal = Number(s.target_upt) || 0;
      var uptInp = el('input', { id: 'set-upt', inputmode: 'decimal', value: String(uptVal).replace('.', ','), style: 'max-width:140px' });
      var uptBtn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan', onclick: function () {
        var n = Number(String(uptInp.value).replace(',', '.'));
        if (!isFinite(n) || n < 0) { toast('Isi angka, misalnya 2 atau 1,8', true); return; }
        uptBtn.disabled = true;
        api('setSetting', { key: 'target_upt', value: n }).then(function () { uptBtn.disabled = false; toast('Target UPT disimpan'); }).catch(function (err) { uptBtn.disabled = false; toast(err.message, true); });
      } });
      if (part === 'target') setCard.replaceChildren(el('h3', { text: 'Target briefing' }),
        el('p', { class: 'sub', text: 'Patokan fokus otomatis di Briefing Pagi. Basket 0 = tidak dipakai (cukup bulan lalu & rekor).' }),
        el('div', { class: 'field' }, el('label', { for: 'set-upt', text: 'Target UPT' }), el('div', { class: 'inline' }, uptInp, uptBtn)),
        row('target_basket', 'set-basket', 'Target basket size'),
        el('p', { class: 'sub', style: 'margin-top:12px' }, 'Target OmniChannel diubah di menu ', el('a', { href: '#/omni', text: 'OmniChannel' }), '.'));
      else setCard.replaceChildren(el('h3', { text: 'Pengaturan kas' }),
        el('p', { class: 'sub', text: 'Angka standar yang dipakai di BAP Kas.' }),
        row('modal_total', 'set-mtot', 'Total modal kembalian (Floating + Float to Till)'),
        row('modal_till', 'set-modal', 'Float to Till standar (sisanya = Floating Cash)'),
        kompRow(s),
        jamRow('bap_ingat', 'Pengingat BAP closing (jam)', s.bap_ingat),
        bapAdminBox(),
        dokAdmin(s));
    }).catch(function (err) { setCard.replaceChildren(el('h3', { text: 'Pengaturan kas' }), errBox(err)); });
    function angkaRow(key, label, cur) {
      var inp = el('input', { inputmode: 'numeric', value: String(cur == null ? '' : cur), style: 'max-width:140px' });
      var btn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan', onclick: function () {
        var n = Number(String(inp.value).replace(',', '.'));
        if (!isFinite(n) || n < 0) { toast('Isi angka', true); return; }
        btn.disabled = true; api('setSetting', { key: key, value: n }).then(function () { btn.disabled = false; toast(label + ' disimpan'); }).catch(function (e) { btn.disabled = false; toast(e.message, true); });
      } });
      return el('div', { class: 'field' }, el('label', { text: label }), el('div', { class: 'inline' }, inp, btn));
    }
    /** Komposisi standar Float to Till (lembar per pecahan) untuk usulan di BAP. */
    function kompRow(s) {
      var val = {}, inps = {}, totEl = el('b', { class: 'num' }), warn = el('small');
      var ds = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50000, 100000];
      ds.forEach(function (d) { val[d] = Number(s['ftt_' + d]) || 0; });
      var hit = function () {
        var tt = ds.reduce(function (a, d) { return a + val[d] * d; }, 0), std = Number(s.modal_till) || 0;
        totEl.textContent = rpx(tt);
        warn.textContent = tt === std ? '✓ sama dengan Float to Till standar' : '⚠ standar Float to Till ' + rpx(std) + ' (selisih ' + rpx(tt - std) + ')';
        warn.className = tt === std ? 'c-good' : 'c-warn';
      };
      var grid = el('div', { class: 'komp-grid' }, ds.map(function (d) {
        var inp = el('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, value: val[d] || '', placeholder: '0', 'aria-label': 'Lembar ' + nf.format(d) });
        inp.addEventListener('input', function () { val[d] = Math.max(0, Math.floor(Number(inp.value) || 0)); hit(); });
        inps[d] = inp;
        return el('label', null, el('span', { text: nf.format(d) }), inp);
      }));
      var btn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan komposisi', onclick: function () {
        var ubah = ds.filter(function (d) { return val[d] !== (Number(s['ftt_' + d]) || 0); });
        if (!ubah.length) { toast('Tidak ada perubahan'); return; }
        btn.disabled = true;
        ubah.reduce(function (pr, d) { return pr.then(function () { return api('setSetting', { key: 'ftt_' + d, value: val[d] }).then(function () { s['ftt_' + d] = val[d]; }); }); }, Promise.resolve())
          .then(function () { btn.disabled = false; toast('Komposisi Float to Till disimpan'); })
          .catch(function (e) { btn.disabled = false; toast(e.message, true); });
      } });
      hit();
      return el('div', { class: 'field' }, el('label', { text: 'Komposisi standar Float to Till (lembar per pecahan)' }),
        el('small', { class: 'muted', text: 'Dipakai untuk tombol "Pakai saran pecahan" di BAP. Pecahan kecil dipakai dulu; 50rb & 100rb hanya kalau kurang.' }),
        grid, el('div', { class: 'inline', style: 'margin-top:8px;align-items:center;gap:10px' }, el('span', null, 'Total ', totEl), warn, btn));
    }
    function jamRow(key, label, cur) {
      var inp = el('input', { type: 'time', value: hhmmStr(cur).replace('.', ':'), style: 'max-width:160px' });
      var btn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan', onclick: function () {
        var m = String(inp.value).match(/^(\d{1,2}):(\d{2})/); if (!m) { toast('Pilih jam', true); return; }
        btn.disabled = true; api('setSetting', { key: key, value: Number(m[1]) * 60 + Number(m[2]) }).then(function () { btn.disabled = false; toast(label + ' disimpan'); }).catch(function (e) { btn.disabled = false; toast(e.message, true); });
      } });
      return el('div', { class: 'field' }, el('label', { text: label }), el('div', { class: 'inline' }, inp, btn));
    }
    function bapAdminBox() {
      var out = el('div');
      var mk = function (aksi, label) {
        var b = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: label, onclick: function () {
          b.disabled = true; out.replaceChildren(el('p', { class: 'muted', text: 'Sedang diproses, bisa sampai 1 menit…' }));
          api('bapAdmin', { aksi: aksi }).then(function (r) {
            b.disabled = false;
            if (aksi === 'impor') { out.replaceChildren(el('div', { class: 'note' }, el('b', { text: r.baris + ' hari terbaca (' + dShort(r.dari) + ' ' + r.dari.slice(0, 4) + ' – ' + dShort(r.sampai) + ' ' + r.sampai.slice(0, 4) + '), ' + r.baru + ' baru masuk.' }),
              r.cek.length ? el('details', null, el('summary', { text: r.cek.length + ' hari perlu dicek' }), el('ul', null, r.cek.map(function (c) { return el('li', { text: c }); }))) : null,
              r.lewat.length ? el('details', null, el('summary', { text: r.lewat.length + ' tab dilewati' }), el('p', { text: r.lewat.join(', ') })) : null)); return; }
            out.replaceChildren(el('p', { class: 'note' }, aksi === 'arsip' ? 'Arsip BAP lama diperbarui (' + r.tab + ' tab). ' : 'Rekap dibangun ulang (' + r.bulan + ' bulan). ', r.url ? el('a', { href: r.url, target: '_blank', rel: 'noopener', text: 'Buka' }) : null));
          }).catch(function (e) { b.disabled = false; out.replaceChildren(errBox(e)); });
        } });
        return b;
      };
      return el('div', { class: 'field' }, el('label', { text: 'Google Sheet BAP (dilihat semua orang yang punya link)' }),
        el('div', { class: 'row', style: 'flex-wrap:wrap' }, mk('arsip', '1. Perbarui arsip BAP lama'), mk('impor', '2. Impor riwayat BAP lama'), mk('rekap', '3. Bangun ulang rekap')), out);
    }
    function load() {
      Promise.all([api('users'), api('tim').catch(function () { return { namaJadwal: [], users: [] }; })]).then(function (res) {
        var users = res[0], tim = res[1];
        S.tim = null;
        var resolved = {}; tim.users.forEach(function (x) { resolved[x.username] = x.namaJadwal; });
        var njSel = function (u) {
          if (u.status !== 'aktif') return null;
          var sel = el('select', { class: 'sel-sm', 'aria-label': 'Nama di jadwal untuk ' + u.nama },
            el('option', { value: '', text: resolved[u.username] ? 'Otomatis: ' + resolved[u.username] : 'Belum cocok, pilih nama…' }),
            tim.namaJadwal.map(function (n) { var o = el('option', { value: n, text: n }); if (n === u.nama_jadwal) o.selected = true; return o; }));
          sel.addEventListener('change', function () {
            api('setNamaJadwal', { username: u.username, namaJadwal: sel.value }).then(function () { toast('Nama di jadwal disimpan'); }).catch(function (err) { toast(err.message, true); });
          });
          return el('div', { class: 'nj' }, el('span', { text: 'Nama di jadwal' }), sel);
        };
        var pending = users.filter(function (u) { return u.status === 'menunggu'; });
        var others = users.filter(function (u) { return u.status !== 'menunggu'; });
        S.menunggu = pending.length; S.badges.admin = pending.length; paintBadges();
        box.replaceChildren(
          el('div', { class: 'card' }, el('h3', { text: 'Menunggu persetujuan' + (pending.length ? ' (' + pending.length + ')' : '') }),
            pending.length ? el('ul', { class: 'list' }, pending.map(function (u) {
              return el('li', null, userInfo(u), el('div', { class: 'actions' },
                el('button', { class: 'btn btn-primary btn-sm', text: 'Setujui', onclick: function (e) { act(e.target, 'setUserStatus', { username: u.username, status: 'aktif' }, u.nama + ' disetujui'); } }),
                el('button', { class: 'btn btn-danger btn-sm', text: 'Tolak', onclick: function (e) { act(e.target, 'setUserStatus', { username: u.username, status: 'nonaktif' }, 'Pendaftaran ' + u.nama + ' ditolak'); } })));
            })) : el('p', { class: 'muted', style: 'margin:10px 0 0', text: 'Tidak ada pendaftaran baru.' })),
          el('div', { class: 'card section' }, el('h3', { text: 'Semua akun' }),
            el('p', { class: 'sub', text: 'Pastikan "Nama di jadwal" cocok, supaya request dan tukar shift bisa ditulis ke sheet jadwal.' }),
            el('ul', { class: 'list' }, others.map(function (u) {
              var me = S.user && u.username === S.user.username;
              return el('li', { class: 'user-li' }, el('div', null, userInfo(u), njSel(u)), me ? el('span', { class: 'muted', style: 'font-size:13px', text: 'Anda' }) : el('div', { class: 'actions' },
                u.status === 'aktif'
                  ? el('button', { class: 'btn btn-ghost btn-sm', text: 'Nonaktifkan', onclick: function (e) { if (confirm('Nonaktifkan akun ' + u.nama + '?')) act(e.target, 'setUserStatus', { username: u.username, status: 'nonaktif' }, 'Akun dinonaktifkan'); } })
                  : el('button', { class: 'btn btn-ghost btn-sm', text: 'Aktifkan', onclick: function (e) { act(e.target, 'setUserStatus', { username: u.username, status: 'aktif' }, 'Akun diaktifkan'); } }),
                el('button', { class: 'btn btn-ghost btn-sm', text: 'Reset password', onclick: function (e) {
                  if (!confirm('Buat password sementara untuk ' + u.nama + '?')) return;
                  e.target.disabled = true;
                  api('resetPassword', { username: u.username }).then(function (r) { e.target.disabled = false; showTempPw(u, r.password); })
                    .catch(function (err) { e.target.disabled = false; toast(err.message, true); });
                } })));
            }))));
      }).catch(function (err) { box.replaceChildren(errBox(err)); });
    }
    function userInfo(u) {
      return el('div', null, el('b', { text: u.nama }), ' ',
        el('span', { class: 'pill pill-' + u.status, text: u.status }), u.role === 'admin' ? [' ', el('span', { class: 'pill pill-admin', text: 'admin' })] : null,
        el('div', { class: 'muted', style: 'font-size:13px', text: '@' + u.username + ' · daftar ' + u.dibuat.slice(0, 10) + (u.login_terakhir ? ' · login ' + u.login_terakhir.slice(0, 16) : '') }));
    }
    function act(btn, action, payload, okMsg) {
      btn.disabled = true;
      api(action, payload).then(function () { toast(okMsg); load(); }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
    }
    function showTempPw(u, pw) {
      var back = el('div', { class: 'modal-back', onclick: function (e) { if (e.target === back) back.remove(); } },
        el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
          el('h3', { text: 'Password sementara' }),
          el('p', { class: 'muted', style: 'margin:0', text: 'Berikan ke ' + u.nama + ' (@' + u.username + '). Minta segera diganti lewat menu Akun.' }),
          el('div', { class: 'temp-pw', text: pw }),
          el('div', { class: 'row' }, el('button', { class: 'btn btn-primary', text: 'Selesai', onclick: function () { back.remove(); } }))));
      document.body.appendChild(back);
    }
    if (part === 'akun') load();
  }

  /* ---------- Persetujuan (admin): semua yang menunggu keputusan ---------- */
  function viewPersetujuan(v) {
    pageHead(v, 'Persetujuan', 'Semua yang menunggu keputusan admin: pendaftaran akun, request jadwal, dan tukar shift.');
    var body = el('div', null, skel(3));
    v.append(body);
    function load() {
      Promise.all([api('users'), api('reqList'), api('tukarList')]).then(function (r) {
        var users = r[0].filter(function (u) { return u.status === 'menunggu'; });
        var reqs = (r[1].semua || []).filter(function (x) { return x.status === 'menunggu'; });
        var tks = (r[2].semua || []).filter(function (x) { return x.status === 'menunggu_admin'; });
        S.badges.admin = users.length; S.badges.request = reqs.length; S.badges.tukar = tks.length; paintBadges();
        var btns = function (ok, no) { return el('div', { class: 'actions' }, el('button', { class: 'btn btn-primary btn-sm', text: 'Setujui', onclick: ok }), el('button', { class: 'btn btn-danger btn-sm', text: 'Tolak', onclick: no })); };
        var card = function (title, n, items, link, linkTxt) {
          return el('div', { class: 'card section' }, el('div', { class: 'hist-top' }, el('h3', { text: title + (n ? ' (' + n + ')' : '') }), el('a', { href: link, class: 'muted', text: linkTxt })),
            n ? el('ul', { class: 'hist' }, items) : el('p', { class: 'muted', style: 'margin:8px 0 0', text: 'Tidak ada yang menunggu.' }));
        };
        body.replaceChildren(
          !users.length && !reqs.length && !tks.length ? el('div', { class: 'banner b-good' }, el('b', { text: 'Semua beres' }), el('span', { text: 'Tidak ada yang menunggu keputusan.' })) : null,
          card('Request jadwal', reqs.length, reqs.slice().reverse().map(function (x) {
            return el('li', null, el('span', { class: 'avatar sm', text: x.jenis }), el('div', { class: 'hist-main' },
              el('div', { class: 'hist-top' }, el('b', { text: x.nama }), el('span', { class: 'tag tag-warn', text: x.jenis + (x.pakaiSimpanan ? ' · simpanan' : '') })),
              el('div', null, dLong(x.tanggal)), el('div', { class: 'muted', text: x.alasan }),
              btns(function (e) { act(e.target, 'reqDecide', { id: x.id, keputusan: 'setuju', catatan: '' }, 'Request disetujui'); },
                function (e) { var c = prompt('Alasan ditolak (opsional):', ''); if (c === null) return; act(e.target, 'reqDecide', { id: x.id, keputusan: 'tolak', catatan: c }, 'Request ditolak'); })));
          }), '#/request', 'Kalender request ›'),
          card('Tukar shift', tks.length, tks.map(function (t) {
            return el('li', null, el('span', { class: 'avatar sm', text: '⇄' }), el('div', { class: 'hist-main' },
              el('div', { class: 'hist-top' }, el('b', { text: dLong(t.tanggal) }), statusPill(t.status)),
              el('div', null, t.namaPemohon + ' (' + t.shiftPemohon + ') ⇄ ' + t.namaRekan + ' (' + t.shiftRekan + ')'), el('div', { class: 'muted', text: t.alasan }),
              btns(function (e) { act(e.target, 'tukarDecide', { id: t.id, keputusan: 'setuju' }, 'Tukar shift disetujui'); },
                function (e) { act(e.target, 'tukarDecide', { id: t.id, keputusan: 'tolak' }, 'Ditolak'); })));
          }), '#/tukar', 'Semua tukar shift ›'),
          card('Pendaftaran akun', users.length, users.map(function (u) {
            return el('li', null, el('span', { class: 'avatar', text: initials(u.nama) }), el('div', { class: 'hist-main' },
              el('b', { text: u.nama }), el('div', { class: 'muted', text: '@' + u.username + ' · daftar ' + String(u.dibuat).slice(0, 16) }),
              btns(function (e) { act(e.target, 'setUserStatus', { username: u.username, status: 'aktif' }, u.nama + ' disetujui'); },
                function (e) { act(e.target, 'setUserStatus', { username: u.username, status: 'nonaktif' }, 'Pendaftaran ditolak'); })));
          }), '#/admin', 'Akun tim ›'));
      }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function act(btn, action, payload, msg) {
      btn.disabled = true;
      api(action, payload).then(function (r) { toast(msg); if (r && r.info) alert(r.info); S.jadwal = null; load(); }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
    }
    load();
  }

  /* ---------- Akun ---------- */
  function viewAkun(v) {
    v.append(el('div', { class: 'card akun-head' }, el('span', { class: 'avatar', text: initials(S.user ? S.user.nama : '?') }),
      el('div', null, el('b', { text: S.user ? S.user.nama : 'Akun' }), el('small', { text: S.user ? '@' + S.user.username + ' · ' + (S.user.role === 'admin' ? 'Admin' : 'Staf') : '' }))));
    v.append(appCard());
    v.append(el('div', { class: 'card section', style: 'max-width:520px' }, el('h3', { text: 'Tema tampilan' }),
      el('p', { class: 'sub', text: 'Mode gelap lebih nyaman untuk shift malam dan hemat baterai.' }),
      segmented([['auto', 'Ikuti HP'], ['terang', 'Terang'], ['gelap', 'Gelap']], store.get('tema') || 'auto', function (m) { store.set('tema', m === 'auto' ? null : m); terapkanTema(); })));
    v.append(el('div', { class: 'card section', style: 'max-width:520px' }, el('h3', { text: 'Tampilan angka rupiah' }),
      el('p', { class: 'sub', text: 'Berlaku di semua menu pada perangkat ini.' }),
      segmented([['penuh', 'Lengkap (Rp 248.871.000)'], ['ringkas', 'Ringkas (Rp 248,9 jt)']], S.fmt, function (m) { S.fmt = m; store.set('fmt', m); toast('Tampilan rupiah disimpan'); })));
    var o = el('input', { type: 'password', id: 'pw-o', autocomplete: 'current-password', required: true });
    var n = el('input', { type: 'password', id: 'pw-n', autocomplete: 'new-password', required: true, minlength: 6 });
    var n2 = el('input', { type: 'password', id: 'pw-n2', autocomplete: 'new-password', required: true });
    var out = el('div');
    var btn = el('button', { class: 'btn btn-primary btn-block', type: 'submit', text: 'Simpan password' });
    v.append(el('div', { class: 'card', style: 'max-width:520px' }, el('h3', { text: 'Ganti password' }),
      el('form', { onsubmit: function (e) {
        e.preventDefault(); out.replaceChildren();
        if (n.value !== n2.value) { out.replaceChildren(el('div', { class: 'form-msg err', text: 'Ulangi password baru tidak sama' })); return; }
        btn.disabled = true;
        api('changePassword', { oldPassword: o.value, newPassword: n.value }).then(function () {
          out.replaceChildren(el('div', { class: 'form-msg ok', text: 'Password berhasil diganti' }));
          o.value = n.value = n2.value = ''; btn.disabled = false;
        }).catch(function (err) { out.replaceChildren(el('div', { class: 'form-msg err', text: err.message })); btn.disabled = false; });
      } },
        el('div', { class: 'field' }, el('label', { for: 'pw-o', text: 'Password lama' }), o),
        el('div', { class: 'field' }, el('label', { for: 'pw-n', text: 'Password baru' }), n, el('small', { text: 'Minimal 6 karakter' })),
        el('div', { class: 'field' }, el('label', { for: 'pw-n2', text: 'Ulangi password baru' }), n2),
        btn, out)),
      el('button', { class: 'btn btn-danger section', text: 'Keluar dari akun ini', onclick: logout }));
  }

  /* ---------- Aplikasi (PWA) & notifikasi push ---------- */
  var SW = null, installEvt = null;
  function kirimSesiSW() {
    try { if (SW && SW.active) SW.active.postMessage({ type: 'sesi', token: S.token || null, api: CFG.API_URL }); } catch (e) {}
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) {
      SW = r; return navigator.serviceWorker.ready;
    }).then(function (r) { SW = r; kirimSesiSW(); }).catch(function () {});
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });

  /* ---------- Pembaruan otomatis: cek versi tiap dibuka / kembali ke layar ---------- */
  var APP_VER = (function () { var sc = document.querySelector('script[src*="assets/app.js"]'); var m = sc && sc.src.match(/[?&]v=(\w+)/); return m ? m[1] : ''; })();
  var verAt = 0, verBanner = null, formDirty = false;
  document.addEventListener('input', function (e) { if (e.target && e.target.closest && e.target.closest('#view')) formDirty = true; }, true);
  window.addEventListener('hashchange', function () { formDirty = false; });
  function cekVersi(force) {
    if (!APP_VER || (!force && Date.now() - verAt < 60000)) return;
    verAt = Date.now();
    try { if (SW && SW.update) SW.update(); } catch (e) {}
    fetch('index.html?cek=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
      var m = html.match(/assets\/app\.js\?v=(\w+)/);
      if (!m || m[1] === APP_VER) return;
      if (!formDirty && !document.querySelector('.modal-back, .sheet-wrap')) { location.reload(); return; }
      if (verBanner) return;
      verBanner = el('button', { class: 'ver-banner', type: 'button', onclick: function () { location.reload(); } },
        el('b', { text: 'Versi baru Basecamp tersedia' }), el('span', { text: 'Ketuk untuk memperbarui (simpan isian dulu)' }));
      document.body.appendChild(verBanner);
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') cekVersi(false); });
  window.addEventListener('focus', function () { cekVersi(false); });
  setTimeout(function () { cekVersi(true); }, 4000);
  setInterval(function () { if (document.visibilityState === 'visible') cekVersi(false); }, 10 * 60000);
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function b64uToBytes(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function pushSupported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function aktifkanPush() {
    if (!pushSupported()) return Promise.reject(new Error(isIOS() ? 'Pasang Basecamp ke layar utama dulu (lihat panduan), lalu buka dari ikonnya' : 'Browser ini belum mendukung notifikasi'));
    return Notification.requestPermission().then(function (p) {
      if (p !== 'granted') throw new Error('Izin notifikasi ditolak. Buka pengaturan browser/HP untuk mengizinkan.');
      return Promise.all([navigator.serviceWorker.ready, api('pushKunci')]);
    }).then(function (v) {
      var reg = v[0]; SW = reg; kirimSesiSW();
      return reg.pushManager.getSubscription().then(function (old) { return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(v[1].pub) }); });
    }).then(function (sub) {
      var j = sub.toJSON();
      return api('pushDaftar', { sub: { endpoint: j.endpoint, keys: j.keys }, ua: (isIOS() ? 'iPhone/iPad' : /android/i.test(navigator.userAgent) ? 'Android' : 'Komputer') + (isStandalone() ? ' · aplikasi' : ' · browser') });
    });
  }
  function matikanPush() {
    return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (!sub) return true;
      var ep = sub.endpoint;
      return sub.unsubscribe().then(function () { return api('pushHapus', { endpoint: ep }); });
    });
  }
  function appCard() {
    var box = el('div', { class: 'card section', style: 'max-width:520px' });
    setTimeout(function () { box.after(el('p', { class: 'sub', style: 'max-width:520px;margin-top:8px', text: 'Versi Basecamp di perangkat ini: ' + (APP_VER || '—') + ' · diperbarui otomatis saat ada versi baru.' })); }, 0);
    function draw() {
      var izin = 'Notification' in window ? Notification.permission : 'tidak-didukung';
      var st = el('div', { class: 'app-st' });
      var btns = el('div', { class: 'inline', style: 'gap:8px;flex-wrap:wrap;margin-top:12px' });
      var aktif = el('button', { class: 'btn btn-orange', type: 'button', text: 'Aktifkan notifikasi di perangkat ini', onclick: function () {
        aktif.disabled = true; aktif.textContent = 'Mengaktifkan…';
        aktifkanPush().then(function (r) { toast('Notifikasi aktif di ' + r.perangkat + ' perangkat'); draw(); }).catch(function (err) { toast(err.message, true); draw(); });
      } });
      var tes = el('button', { class: 'btn btn-ghost', type: 'button', text: 'Kirim notifikasi percobaan', onclick: function () {
        tes.disabled = true;
        api('pushTes').then(function (r) { toast('Terkirim ke ' + r.terkirim + ' perangkat. Tunggu beberapa detik.'); tes.disabled = false; }).catch(function (err) { tes.disabled = false; toast(err.message, true); });
      } });
      var mati = el('button', { class: 'btn btn-ghost', type: 'button', text: 'Matikan di perangkat ini', onclick: function () {
        matikanPush().then(function () { toast('Notifikasi dimatikan di perangkat ini'); draw(); }).catch(function (err) { toast(err.message, true); });
      } });
      var pasang = installEvt ? el('button', { class: 'btn btn-primary', type: 'button', text: 'Pasang aplikasi', onclick: function () { installEvt.prompt(); installEvt.userChoice.then(function () { installEvt = null; draw(); }); } }) : null;
      var subP = pushSupported() ? Promise.race([navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); }), new Promise(function (ok) { setTimeout(function () { ok(null); }, 3000); })]).catch(function () { return null; }) : Promise.resolve(null);
      var daftar = el('div', { class: 'dev-list' });
      subP.then(function (sub) {
        var on = !!sub && izin === 'granted';
        var akhirIni = sub ? String(sub.endpoint).slice(-24) : '';
        api('pushStatus').then(function (d) {
          var list = d.perangkat || [];
          if (!list.length) { daftar.replaceChildren(); return; }
          var lain = list.filter(function (x) { return x.ep !== akhirIni; });
          daftar.replaceChildren(el('h4', { text: 'Perangkat terdaftar (' + list.length + ')' }),
            el('ul', null, list.map(function (x) {
              var ini = x.ep === akhirIni;
              return el('li', { class: ini ? 'ini' : null },
                el('div', null, el('b', { text: (x.ua || 'Perangkat') + (ini ? ' · perangkat ini' : '') }),
                  el('small', { text: 'Didaftarkan ' + fTime(x.dibuat) + ' · ' + (x.terakhir && x.terakhir !== x.dibuat ? 'terakhir menerima ' + fTime(x.terakhir) : 'belum tercatat menerima') })),
                ini ? null : el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Hapus', onclick: function (e) {
                  e.target.disabled = true;
                  api('pushHapus', { akhiran: x.ep }).then(function () { toast('Perangkat dihapus'); draw(); }).catch(function (err) { e.target.disabled = false; toast(err.message, true); });
                } }));
            })),
            akhirIni && lain.length ? el('button', { class: 'btn btn-ghost btn-sm', type: 'button', style: 'margin-top:8px', text: 'Hapus semua kecuali perangkat ini', onclick: function (e) {
              if (!confirm('Hapus ' + lain.length + ' perangkat lain dari notifikasi akun ini?')) return;
              e.target.disabled = true;
              api('pushHapus', { semuaKecuali: true, kecuali: akhirIni }).then(function (r) { toast(r.dihapus + ' perangkat dihapus'); draw(); }).catch(function (err) { e.target.disabled = false; toast(err.message, true); });
            } }) : null);
        }).catch(function () { daftar.replaceChildren(); });
        st.replaceChildren.apply(st, [el('span', { class: 'tag ' + (on ? 'tag-good' : 'tag-warn'), text: on ? '✓ Notifikasi aktif di perangkat ini' : 'Notifikasi belum aktif di perangkat ini' }),
          isStandalone() ? el('span', { class: 'tag', text: 'Dibuka sebagai aplikasi' }) : null].filter(Boolean));
        btns.replaceChildren.apply(btns, [pasang, on ? tes : aktif, on ? mati : null].filter(Boolean));
      });
      var panduan = el('details', { class: 'app-guide', open: isIOS() && !isStandalone() },
        el('summary', { text: 'Cara memasang Basecamp di layar utama HP' }),
        el('div', { class: 'app-steps' },
          el('b', { text: 'iPhone (wajib untuk notifikasi, iOS 16.4 ke atas):' }),
          el('ol', null, el('li', { text: 'Buka Basecamp di Safari.' }), el('li', { text: 'Ketuk tombol Bagikan (kotak dengan panah ke atas).' }), el('li', { text: 'Pilih "Tambah ke Layar Utama", lalu Tambah.' }), el('li', { text: 'Buka Basecamp dari ikon baru di layar utama, login, lalu tekan "Aktifkan notifikasi".' })),
          el('b', { text: 'Android (Chrome):' }),
          el('ol', null, el('li', { text: 'Tekan tombol "Pasang aplikasi" di atas, atau menu ⋮ → "Instal aplikasi" / "Tambahkan ke layar utama".' }), el('li', { text: 'Tekan "Aktifkan notifikasi" lalu Izinkan.' }))));
      box.replaceChildren(el('h3', { text: 'Aplikasi & notifikasi HP' }),
        el('p', { class: 'sub', text: 'Notifikasi lonceng (request jadwal, pengingat video, pengumuman, handover, DSR, dll.) ikut muncul di HP walau Basecamp sedang ditutup. Dicek tiap 15 menit.' }),
        st, btns, daftar,
        isIOS() && !isStandalone() ? el('div', { class: 'err-box warn-box', style: 'margin-top:12px', text: 'Di iPhone, notifikasi hanya bisa diaktifkan dari Basecamp yang sudah dipasang di layar utama.' }) : null,
        panduan);
    }
    draw();
    return box;
  }

  /* =================== Analisa PICA & laporan WA =================== */
  function rpPlain(v) { return 'Rp' + nf.format(Math.round(v || 0)); }
  function numPlain(v) { return nf.format(Math.round(v || 0)); }
  function pctDot(v) { return v == null || isNaN(v) ? '-' : (v * 100).toFixed(2) + '%'; }
  function daysIn(ym) { var p = ym.split('-').map(Number); return new Date(Date.UTC(p[0], p[1], 0)).getUTCDate(); }
  function prevSameDay(iso) {
    var p = dParts(iso), y = p.y, m = p.m - 1;
    if (m < 1) { m = 12; y--; }
    var ym = y + '-' + pad2(m);
    return ym + '-' + pad2(Math.min(p.d, daysIn(ym)));
  }
  function sumUpto(mon, tgl, mode) {
    var key = mode === 'netto' ? 'netto' : 'bruto';
    var o = { sales: 0, trx: 0, qty: 0, hari: 0, trafficTrx: 0, traffic: 0 };
    (mon.harian || []).forEach(function (h) {
      if (h.tanggal > tgl) return;
      o.sales += h[key]; o.trx += h.trx; o.qty += h.qty; o.hari++;
      var t = (mon.traffic || {})[h.tanggal];
      if (t) { o.traffic += t; o.trafficTrx += h.trx; }
    });
    o.basket = o.trx ? o.sales / o.trx : null;
    o.upt = o.trx ? o.qty / o.trx : null;
    o.cr = o.traffic ? o.trafficTrx / o.traffic : null;
    return o;
  }
  function chg(a, b) { return a == null || b == null || !b ? null : a / b - 1; }

  /** Teks laporan WA sesuai format toko. */
  function buildWA(mon, h, mode, extra) {
    var sm = DSR.summarize(mon, mode);
    var key = mode === 'netto' ? 'netto' : 'bruto';
    var p = dParts(mon.tanggal);
    var sales = h[key];
    var cr = h.traffic ? h.trx / h.traffic : null;
    var lines = [
      CFG.STORE + '- Eiger Store A Yani Kertasura',
      pad2(p.d) + '/' + pad2(p.m) + '/' + p.y,
      '',
      'Daily Sales : ' + rpPlain(sales),
      'Target Harian  : ' + rpPlain(sm.daily.target),
      'CR :' + pctDot(cr),
      'BS: ' + numPlain(h.trx ? sales / h.trx : 0),
      'Wholesale: ' + numPlain(h.wholesale[key]),
      'EA :' + numPlain(h.ea[key]),
      'Disc Employee : ' + numPlain(h.empDisc),
      'promo : IDR' + numPlain(h.promo),
      '',
      'Kumulatif 1-' + daysIn(mon.bulan) + ' ' + BULAN[p.m - 1].toUpperCase() + ' ' + p.y + ' :',
      'TARGET : ' + numPlain(sm.monthly.target),
      'ACH      : ' + rpPlain(sm.monthly.sales) + '/' + pctDot(sm.monthly.ach)
    ];
    if (extra) {
      var sisa = daysIn(mon.bulan) - p.d;
      var need = sm.monthly.target != null ? Math.max(0, sm.monthly.target - sm.monthly.sales) : null;
      lines.push('',
        'Transaksi : ' + h.trx + ' | UPT : ' + (h.trx ? (h.qty / h.trx).toFixed(2) : '-') + (h.traffic ? ' | Traffic : ' + h.traffic : ''),
        'Ach s/d tgl ' + p.d + ' : ' + pctDot(sm.kum.ach) + ' (target ' + rpPlain(sm.kum.target) + ')',
        sisa > 0 && need != null ? 'Butuh per hari : ' + rpPlain(need / sisa) + ' (sisa ' + sisa + ' hari)' : 'Butuh per hari : -');
      if (h.produk.length) {
        lines.push('', 'Top produk :');
        h.produk.slice(0, 3).forEach(function (x, i) { lines.push((i + 1) + '. ' + x[0] + ' (' + rpPlain(mode === 'netto' ? x[3] : x[2]) + ')'); });
      }
      if (h.ra.length) {
        var top = h.ra.slice().sort(function (a, b) { return (mode === 'netto' ? b[2] - a[2] : b[1] - a[1]); })[0];
        lines.push('Top RA : ' + titleCase(top[0]) + ' (' + rpPlain(mode === 'netto' ? top[2] : top[1]) + ')');
      }
    }
    return lines.join('\n');
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      var ta = el('textarea', { style: 'position:fixed;left:-9999px' }); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); res(); } catch (e) { rej(e); } finally { ta.remove(); }
    });
  }

  function waCard(mon, h) {
    var extra = store.get('waExtra') !== '0';
    var pre = el('pre', { class: 'wa-pre' });
    var cb = el('input', { type: 'checkbox', id: 'wa-x' }); cb.checked = extra;
    function draw() { pre.textContent = buildWA(mon, h, S.mode, cb.checked); }
    cb.addEventListener('change', function () { store.set('waExtra', cb.checked ? '1' : '0'); draw(); });
    draw();
    return el('div', { class: 'card wa-card', id: 'wa' },
      el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Laporan WhatsApp' }), el('p', { class: 'sub', text: (S.mode === 'netto' ? 'Netto' : 'Bruto') + ' · CR = transaksi ÷ traffic dari sheet SOH' + (h.traffic ? '' : ' (traffic tanggal ini belum tercatat)') })),
        el('span', { class: 'wa-badge' }, icon('whatsapp'))),
      pre,
      el('label', { class: 'check', for: 'wa-x' }, cb, 'Tambahkan data lain (transaksi, UPT, butuh per hari, top produk & RA)'),
      el('div', { class: 'wa-actions' },
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
          copyText(pre.textContent).then(function () { toast('Laporan disalin, tinggal tempel di WhatsApp'); }, function () { toast('Gagal menyalin, salin manual dari kotak di atas', true); });
        } }, icon('copy'), 'Salin teks'),
        el('a', { class: 'btn btn-wa', target: '_blank', rel: 'noopener', href: '#', onclick: function (e) {
          e.currentTarget.href = 'https://wa.me/?text=' + encodeURIComponent(pre.textContent);
        } }, icon('whatsapp'), 'Kirim ke WhatsApp')));
  }

  function hideable(key, title, sub, content) {
    var hidden = {};
    try { hidden = JSON.parse(store.get('picaHide') || '{}'); } catch (e) {}
    var body = el('div', { class: 'pica-body' + (hidden[key] ? ' hide' : '') }, content);
    var btn = el('button', { type: 'button', class: 'mini-btn', text: hidden[key] ? 'Tampilkan' : 'Sembunyikan' });
    btn.addEventListener('click', function () {
      hidden[key] = !hidden[key];
      store.set('picaHide', JSON.stringify(hidden));
      body.classList.toggle('hide', hidden[key]);
      btn.textContent = hidden[key] ? 'Tampilkan' : 'Sembunyikan';
    });
    return el('div', { class: 'card section pica-card' },
      el('div', { class: 'card-head' }, el('div', null, el('h3', { text: title }), sub ? el('p', { class: 'sub', style: 'margin-bottom:0', text: sub }) : null), btn),
      body);
  }

  function viewPica(v) {
    v.append(el('section', { class: 'hero hero-sm' },
      el('div', null, el('h2', { text: 'Analisa PICA · ' + CFG.STORE_NAME }), el('p', { id: 'pica-sub', text: 'Problem Identification & Corrective Action' })),
      el('div', { class: 'hero-right' }, el('b', { text: APP }), el('br'), el('span', { text: 'diambil ' + nowJkt() + (S.user ? ' · ' + S.user.nama : '') }))));
    var tools = el('div', { class: 'toolbar2' }), body = el('div', null, skel(3));
    v.append(tools, body);
    var tanggal = S.picaTgl || '';

    function load() {
      body.replaceChildren(skel(3));
      api('monitoring', { tanggal: tanggal }).then(function (mon) {
        tanggal = mon.tanggal; S.picaTgl = tanggal;
        var pt = prevSameDay(tanggal);
        return Promise.all([
          Promise.resolve(mon),
          api('monitoring', { tanggal: pt }).catch(function () { return null; }),
          loadLap(mon.bulan).catch(function () { return null; }),
          api('laporan', { bulan: pt.slice(0, 7) }).catch(function () { return null; }),
          (S.stok ? Promise.resolve(S.stok) : api('stok').then(function (d) { S.stok = d; return d; })).catch(function () { return null; }),
          swrPromise('area').catch(function () { return null; }),
          swrPromise('hari', { tanggal: tanggal }).catch(function () { return null; }),
          Promise.resolve(pt)
        ]);
      }).then(function (r) { draw.apply(null, r); }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }

    function draw(mon, prev, lap, lapPrev, stok, area, hari, pt) {
      var dates = mon.harian.map(function (h) { return h.tanggal; }).filter(function (d) { return d <= mon.dataSampai; });
      if (dates.indexOf(tanggal) < 0) dates.push(tanggal);
      var dsel = el('select', { class: 'sel', 'aria-label': 'Tanggal laporan' });
      dates.sort().reverse().forEach(function (t) { var o = el('option', { value: t, text: dDayName(t) + ', ' + dShort(t) }); if (t === tanggal) o.selected = true; dsel.append(o); });
      dsel.addEventListener('change', function () { tanggal = dsel.value; S.picaTgl = tanggal; load(); });
      tools.replaceChildren(dsel, modeSeg(function () { draw(mon, prev, lap, lapPrev, stok, area, hari, pt); }));

      var mode = S.mode, sm = DSR.summarize(mon, mode), p = dParts(tanggal);
      var cur = sumUpto(mon, tanggal, mode), pre = prev ? sumUpto(prev, pt, mode) : null;
      var sisa = daysIn(mon.bulan) - p.d;
      var need = sm.monthly.target != null ? Math.max(0, sm.monthly.target - sm.monthly.sales) : null;
      var needDay = sisa > 0 && need != null ? need / sisa : null;
      $('#pica-sub').textContent = 'Problem Identification & Corrective Action · kumulatif 1–' + p.d + ' ' + BUL3[p.m - 1] + ' · ' + (mode === 'netto' ? 'Netto' : 'Bruto');

      var card = function (cls, label, val, note) { return el('div', { class: 'pc ' + cls }, el('span', { text: label }), el('b', { text: val }), el('small', { text: note })); };
      var cards = el('div', { class: 'pica-cards' },
        card('pc-' + achClass(sm.kum.ach), 'Pencapaian kumulatif', fPct(sm.kum.ach), fRpShort(sm.kum.sales) + ' vs target ' + fRpShort(sm.kum.target)),
        card('pc-' + achClass(sm.daily.ach), 'Pencapaian harian', fPct(sm.daily.ach), fRpShort(sm.daily.sales) + ' vs target ' + fRpShort(sm.daily.target)),
        card('pc-dark', 'Butuh per hari', needDay == null ? (sisa > 0 ? '—' : 'Bulan selesai') : fRpShort(needDay), sisa > 0 ? 'sisa ' + sisa + ' hari · gap ' + fRpShort(need) : 'akhir bulan'));

      var row = function (label, a, b, fmt, extra) {
        var c = chg(a, b);
        return el('tr', null, el('td', { text: label }), el('td', { class: 'n', text: fmt(a) + (extra || '') }), el('td', { class: 'n', text: b == null ? '—' : fmt(b) }),
          el('td', { class: 'n ' + (c == null ? '' : c >= 0 ? 'c-good' : 'c-bad'), text: c == null ? '—' : (c >= 0 ? '▲ ' : '▼ ') + fPct(Math.abs(c)) }));
      };
      var crDiff = cur.cr != null && pre && pre.cr != null ? cur.cr - pre.cr : null;
      var tbl = el('div', { class: 'scroll-x' }, el('table', { class: 't t-light' },
        el('thead', null, el('tr', null, ['Indikator', 'Bulan ini (1–' + p.d + ')', 'Bulan lalu (periode sama)', 'Perubahan'].map(function (t, i) { return el('th', { class: i ? 'n' : null, text: t }); }))),
        el('tbody', null,
          row('Sales', cur.sales, pre && pre.sales, fRpShort),
          row('Transaksi', cur.trx, pre && pre.trx, fNum, ' (' + Math.round(cur.trx / Math.max(1, cur.hari)) + '/hari)'),
          row('Basket size', cur.basket, pre && pre.basket, fRpShort),
          row('UPT', cur.upt, pre && pre.upt, fDec),
          el('tr', null, el('td', { text: 'CR (traffic SOH)' }), el('td', { class: 'n', text: cur.cr == null ? 'belum ada data' : fPct(cur.cr) }),
            el('td', { class: 'n', text: pre && pre.cr != null ? fPct(pre.cr) : '—' }),
            el('td', { class: 'n ' + (crDiff == null ? '' : crDiff >= 0 ? 'c-good' : 'c-bad'), text: crDiff == null ? '—' : (crDiff >= 0 ? '▲ ' : '▼ ') + (Math.abs(crDiff) * 100).toFixed(1) + ' poin' })),
          area && area.total ? el('tr', null, el('td', { text: 'Ach. kumulatif vs Jateng 01' }), el('td', { class: 'n', text: area.toko ? fPct(area.toko.achKum) : '—' }),
            el('td', { class: 'n', text: 'area ' + fPct(area.total.achKum) }), el('td', { class: 'n', text: area.peringkat ? 'peringkat ' + area.peringkat + '/' + area.jumlah : '—' })) : null)));
      var tblNote = el('p', { class: 'note', text: (area && area.tanggal ? 'Data area dari laporan regional per ' + area.tanggal + '. ' : '') + 'Bulan lalu dihitung 1–' + dParts(pt).d + ' ' + BUL3[dParts(pt).m - 1] + '.' });

      /* ---------- problem, data dicek, corrective action ---------- */
      var probs = [], cek = [], acts = [];
      var sev = function (level, text) { probs.push({ level: level, text: text }); };
      if (sm.kum.ach != null && sm.kum.ach < 1) sev(sm.kum.ach < 0.85 ? 'Tinggi' : sm.kum.ach < 0.95 ? 'Sedang' : 'Rendah',
        'Pencapaian kumulatif ' + fPct(sm.kum.ach) + ', kurang ' + fRpShort(-sm.kum.diff) + ' dari target s/d tanggal ' + p.d + '.');
      var cTrx = pre ? chg(cur.trx, pre.trx) : null, cBs = pre ? chg(cur.basket, pre.basket) : null, cUpt = pre ? chg(cur.upt, pre.upt) : null;
      if (cTrx != null && cTrx <= -0.05) sev(cTrx <= -0.15 ? 'Tinggi' : 'Sedang', 'Jumlah transaksi turun ' + fPct(-cTrx) + ' vs bulan lalu (' + cur.trx + ' vs ' + pre.trx + '): masalah traffic atau konversi.');
      if (cBs != null && cBs <= -0.05) sev(cBs <= -0.15 ? 'Tinggi' : 'Sedang', 'Basket size turun ' + fPct(-cBs) + ' (' + fRpShort(cur.basket) + ' vs ' + fRpShort(pre.basket) + ').');
      if (cUpt != null && cUpt <= -0.05) sev('Sedang', 'UPT turun ' + fPct(-cUpt) + ' (' + fDec(cur.upt) + ' vs ' + fDec(pre.upt) + '): pembelian per transaksi makin sedikit.');
      if (crDiff != null && crDiff <= -0.05) sev('Sedang', 'CR turun ' + (Math.abs(crDiff) * 100).toFixed(1) + ' poin (' + fPct(cur.cr) + ' vs ' + fPct(pre.cr) + ').');
      else if (cur.cr != null && cur.cr < 0.5) sev('Sedang', 'CR ' + fPct(cur.cr) + ': kurang dari separuh pengunjung yang belanja.');
      if (sm.daily.ach != null && sm.daily.ach < 0.95) sev('Rendah', 'Pencapaian harian ' + dShort(tanggal) + ' ' + fPct(sm.daily.ach) + ' (' + fRpShort(sm.daily.sales) + ' dari ' + fRpShort(sm.daily.target) + ').');
      var tipis = [];
      if (stok) tipis = stok.detail.filter(function (x) { return stokStatus(x) === 'Tipis'; }).sort(function (a, b) { return (b.sales[dParts(tanggal).m - 1] || 0) - (a.sales[dParts(tanggal).m - 1] || 0); });
      if (tipis.length) sev(tipis.length >= 3 ? 'Sedang' : 'Rendah', tipis.length + ' subkategori stoknya tipis (di bawah 2 bulan penjualan): ' + tipis.slice(0, 4).map(function (x) { return titleCase(x.mc4); }).join(', ') + '.');
      var shareDrop = [];
      if (lap && lapPrev && lap.kategori.length && lapPrev.kategori.length) {
        var K = mode === 'bruto' ? 2 : 3;
        var share = function (L) { var t = 0, m = {}; L.kategori.forEach(function (x) { m[x[0]] = (m[x[0]] || 0) + x[K]; t += x[K]; }); Object.keys(m).forEach(function (k) { m[k] = t ? m[k] / t : 0; }); return m; };
        var a = share(lap), b = share(lapPrev);
        Object.keys(b).forEach(function (k) { var d = (a[k] || 0) - b[k]; if (d <= -0.03) shareDrop.push({ k: k, a: a[k] || 0, b: b[k], d: d }); });
        shareDrop.sort(function (x, y) { return x.d - y.d; });
        if (shareDrop.length) sev('Rendah', 'Kontribusi ' + shareDrop.slice(0, 2).map(function (x) { return titleCase(x.k) + ' turun ' + (Math.abs(x.d) * 100).toFixed(1) + ' poin (' + fPct(x.b) + ' → ' + fPct(x.a) + ')'; }).join(', ') + ' vs bulan lalu.');
      }

      if ((cTrx != null && cTrx < 0) || crDiff != null) cek.push(el('li', null, 'Cek data ', el('b', { text: 'traffic / pengunjung' }), ' di DAILY REPORT (people counter) untuk memastikan yang turun pengunjungnya atau konversinya.' + (cur.cr != null ? ' CR bulan ini ' + fPct(cur.cr) + '.' : '')));
      if (tipis.length) cek.push(el('li', null, 'Cek stok ', el('b', { text: 'subkategori tipis' }), ': ' + tipis.slice(0, 5).map(function (x) { return titleCase(x.mc4) + ' (' + fNum(x.qty) + ' pcs, rasio ' + fDec(x.rasio) + ')'; }).join(', ') + '.'));
      if (lap && lap.jam.length) {
        var K2 = mode === 'bruto' ? 2 : 3, byH = {}, byD = {}, perDate = {};
        lap.jam.forEach(function (x) { byH[x[1]] = (byH[x[1]] || 0) + x[K2]; perDate[x[0]] = (perDate[x[0]] || 0) + x[K2]; });
        Object.keys(perDate).forEach(function (t) { var w = weekday(t); (byD[w] = byD[w] || []).push(perDate[t]); });
        var peakH = Object.keys(byH).sort(function (a, b) { return byH[b] - byH[a]; })[0];
        var avgD = Object.keys(byD).map(function (w) { return { w: Number(w), v: byD[w].reduce(function (s, x) { return s + x; }, 0) / byD[w].length }; }).sort(function (a, b) { return a.v - b.v; });
        if (peakH != null && avgD.length) cek.push(el('li', null, 'Jam paling ramai pukul ', el('b', { text: pad2(peakH) + '.00' }), ', hari paling sepi ', el('b', { text: HARI[avgD[0].w] }), ': cocokkan jadwal shift & jumlah RA di lantai.'));
      }
      if (shareDrop.length) cek.push(el('li', null, 'Bandingkan ', el('b', { text: 'stok display vs gudang' }), ' untuk kategori yang kontribusinya turun (' + shareDrop.slice(0, 3).map(function (x) { return titleCase(x.k); }).join(', ') + ') di menu Monitoring Stok.'));
      if (lap && lap.retur.length) cek.push(el('li', null, 'Ada ', el('b', { text: lap.retur.length + ' baris retur/tukar' }), ' bulan ini, cek alasannya di menu Customer & Retur.'));
      if (lap && lap.ra.length) {
        var K3 = mode === 'bruto' ? 2 : 3, ras = {};
        lap.ra.forEach(function (x) { var o = ras[x[0]] || (ras[x[0]] = { s: 0, q: 0, t: 0 }); o.s += x[K3]; o.q += x[4]; o.t += x[5]; });
        var list = Object.keys(ras).filter(function (k) { return ras[k].t >= 10; }).map(function (k) { return { n: k, upt: ras[k].q / ras[k].t, bs: ras[k].s / ras[k].t }; }).sort(function (a, b) { return a.upt - b.upt; });
        if (list.length >= 2 && cur.upt && list[0].upt < cur.upt * 0.92) cek.push(el('li', null, 'UPT terendah: ', el('b', { text: titleCase(list[0].n) }), ' (' + fDec(list[0].upt) + ' vs rata-rata toko ' + fDec(cur.upt) + ').'));
      }
      if (!cek.length) cek.push(el('li', { text: 'Tidak ada data yang perlu dicek khusus.' }));

      var nAct = 0, act = function () { nAct++; var li = el('li'); add(li, Array.prototype.slice.call(arguments)); acts.push(li); };
      if ((cTrx != null && cTrx <= -0.05) || (crDiff != null && crDiff < 0)) act('Aktifkan ', el('b', { text: 'traffic builder' }), ': broadcast WA ke member, promo jam sepi, dan aktivasi di depan toko pada jam ramai.');
      if ((crDiff != null && crDiff < 0) || (cur.cr != null && cur.cr < 0.6)) act('Jalankan ', el('b', { text: 'greeting & approach' }), ' aktif: setiap pengunjung disapa < 30 detik; Store Head pantau konversi per shift.');
      if ((cBs != null && cBs <= -0.05) || (cUpt != null && cUpt <= -0.05)) act('Dorong ', el('b', { text: 'add-on & bundling' }), ' di kasir (aksesoris, headwear, kaus kaki) untuk menaikkan UPT dan basket size.');
      if (tipis.length) act('Ajukan ', el('b', { text: 'transfer antar toko / repeat order' }), ' untuk subkategori yang stoknya tipis.');
      if (needDay != null && needDay > 0) {
        var bs = cur.basket || 1;
        act('Kejar ', el('b', { text: fRpShort(needDay) + '/hari' }), ' selama ' + sisa + ' hari tersisa (≈ ' + Math.ceil(needDay / bs) + ' transaksi/hari dengan basket saat ini; sekarang rata-rata ' + Math.round(cur.trx / Math.max(1, cur.hari)) + ').');
      }
      if (!acts.length) act('Pertahankan performa: pencapaian sudah sesuai target.');

      var aiText = [
        'Analisa PICA toko EIGER ' + CFG.STORE + ' (' + CFG.STORE_NAME + '), tanggal ' + dShort(tanggal) + ', ' + (mode === 'netto' ? 'Netto' : 'Bruto') + '.',
        'Target bulan: ' + rpPlain(sm.monthly.target) + '. Sales kumulatif 1-' + p.d + ': ' + rpPlain(cur.sales) + ' (ach kumulatif ' + pctDot(sm.kum.ach) + ', ach bulanan ' + pctDot(sm.monthly.ach) + ').',
        'Harian: sales ' + rpPlain(sm.daily.sales) + ' vs target ' + rpPlain(sm.daily.target) + ' (' + pctDot(sm.daily.ach) + ').',
        'Bulan ini vs bulan lalu periode sama: transaksi ' + cur.trx + ' vs ' + (pre ? pre.trx : '-') + ', basket ' + numPlain(cur.basket) + ' vs ' + (pre ? numPlain(pre.basket) : '-') + ', UPT ' + (cur.upt ? cur.upt.toFixed(2) : '-') + ' vs ' + (pre && pre.upt ? pre.upt.toFixed(2) : '-') + ', CR ' + pctDot(cur.cr) + ' vs ' + (pre ? pctDot(pre.cr) : '-') + '.',
        'Butuh per hari: ' + (needDay != null ? rpPlain(needDay) : '-') + ' selama ' + sisa + ' hari.',
        'Masalah terdeteksi: ' + (probs.length ? probs.map(function (x) { return '[' + x.level + '] ' + x.text; }).join(' ') : 'tidak ada.'),
        'Tolong buat analisa PICA yang lebih dalam (problem, penyebab, corrective action dengan PIC dan tenggat) untuk tim toko retail outdoor.'
      ].join('\n');

      body.replaceChildren(
        cards,
        hideable('ind', 'Indikator · ' + CFG.STORE_NAME, 'Kumulatif 1–' + p.d + ' ' + BULAN[p.m - 1], [tbl, tblNote]),
        el('div', { class: 'grid grid-2' },
          hideable('prob', 'Problem identification', 'otomatis dari data', probs.length ? el('ul', { class: 'pica-list' }, probs.map(function (x) {
            return el('li', null, el('span', { class: 'sev sev-' + x.level, text: x.level }), el('span', { text: x.text }));
          })) : el('p', { class: 'muted', text: 'Tidak ada masalah besar yang terdeteksi.' })),
          hideable('cek', 'Data yang perlu dicek Store Head', null, el('ul', { class: 'pica-bullets' }, cek))),
        hideable('act', 'Corrective action', 'saran awal berdasarkan masalah di atas', el('ol', { class: 'pica-ol' }, acts)),
        hari ? waCard(mon, hari) : null,
        hideable('ai', 'Analisa AI', 'analisa lebih dalam & corrective action yang disesuaikan', el('div', { class: 'ai-box' },
          el('b', { text: 'Analisa dengan Claude' }),
          el('p', { class: 'muted', text: '1) Klik Salin data untuk Claude · 2) Klik Buka claude.ai · 3) Tempel di kolom chat lalu kirim. Yang disalin hanya angka, tanpa nama customer.' }),
          el('div', { class: 'wa-actions' },
            el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { copyText(aiText).then(function () { toast('Data disalin untuk Claude'); }, function () { toast('Gagal menyalin', true); }); } }, icon('spark'), 'Salin data untuk Claude'),
            el('a', { class: 'btn btn-ghost', href: 'https://claude.ai/new', target: '_blank', rel: 'noopener' }, 'Buka claude.ai ↗')))));
    }
    load();
  }

  /* =====================================================================
   * Tahap 5: stok by bin, cek display, master artikel, New Arrival, unduh Excel
   * ===================================================================== */

  /* ---------- unduh Excel ---------- */
  function xlsxDownload(filename, sheets) {
    if (!window.XLSX) { toast('Pembuat Excel belum termuat, coba lagi', true); return; }
    var wb = XLSX.utils.book_new();
    sheets.forEach(function (sh) {
      var ws = XLSX.utils.aoa_to_sheet(sh.rows);
      var w = (sh.rows[0] || []).map(function (_, c) {
        var m = 8; for (var r = 0; r < Math.min(sh.rows.length, 300); r++) { var v = sh.rows[r][c]; m = Math.max(m, String(v == null ? '' : v).length); }
        return { wch: Math.min(48, m + 2) };
      });
      ws['!cols'] = w;
      if (sh.rows.length > 1) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: sh.rows.length - 1, c: Math.max(0, (sh.rows[0] || []).length - 1) } }) };
      XLSX.utils.book_append_sheet(wb, ws, String(sh.name).slice(0, 31));
    });
    XLSX.writeFile(wb, filename.replace(/[\\/:*?"<>|]+/g, '-') + '.xlsx');
    toast('File Excel diunduh');
  }
  function dlBtn(onClick, label) {
    return el('button', { type: 'button', class: 'btn btn-ghost btn-sm dl-btn', onclick: onClick }, icon('download'), label || 'Unduh Excel');
  }
  function stamp() { return todayJkt(); }

  /* ---------- data by bin & master ---------- */
  var SELL_RE = /^S/i;
  function varKey(sku, nama) {
    var s = String(sku || '').trim(), g = s.length > 9 ? s.slice(0, 9) : s;
    var p = String(nama || '').split(','), w = p.length >= 3 ? p[p.length - 2].trim().toUpperCase() : '';
    return g + (w ? '.' + w : '');
  }
  function splitName(nama) {
    var p = String(nama || '').split(',');
    if (p.length >= 3) return { nama: p.slice(0, p.length - 2).join(',').trim(), warna: p[p.length - 2].trim().toUpperCase(), ukuran: p[p.length - 1].trim() };
    return { nama: String(nama || '').trim(), warna: '', ukuran: '' };
  }
  function daysAgo(iso, today) {
    if (!iso) return null;
    var a = Date.parse(iso + 'T00:00:00Z'), b = Date.parse(today + 'T00:00:00Z');
    return isNaN(a) ? null : Math.round((b - a) / 864e5);
  }
  function loadMaster(force) {
    if (S.master && !force) return Promise.resolve(S.master);
    return api('masterMap').then(function (d) {
      var K = d.kolom, byGen = {};
      var get = function (row, k) { return row[K.indexOf(k)]; };
      Object.keys(d.map).forEach(function (v) { var g = get(d.map[v], 'generic'); if (!byGen[g]) byGen[g] = d.map[v]; });
      S.master = {
        info: d.info, today: d.today, naHari: d.naHari, n: Object.keys(d.map).length,
        of: function (varian, generic) {
          var r = d.map[varian] || byGen[generic || String(varian).split('.')[0]];
          if (!r) return null;
          var o = {}; K.forEach(function (k, i) { o[k] = r[i]; });
          o.exact = !!d.map[varian];
          return o;
        },
        all: function () {
          return Object.keys(d.map).map(function (v) { var o = { varian: v }; K.forEach(function (k, i) { o[k] = d.map[v][i]; }); return o; });
        }
      };
      return S.master;
    });
  }
  function loadBin(force) {
    if (S.bin && !force) return Promise.resolve(S.bin);
    var ulangBin = function () { S.bin = null; };
    return Promise.all([force ? api('binData') : swrPromise('binData', null, ulangBin), loadMaster(force).catch(function () { return null; }), (force ? api('perfData') : swrPromise('perfData', null, ulangBin)).catch(function () { return null; })]).then(function (x) {
      var d = x[0], M = x[1], P = x[2], K = d.kolom;
      var rows = d.rows.map(function (r) {
        var o = {}; K.forEach(function (k, i) { o[k] = r[i]; });
        ['total', 'available', 'allocated', 'proses'].forEach(function (k) { o[k] = Number(o[k]) || 0; });
        o.sku = String(o.sku); o.generic = String(o.generic && o.generic !== '-' ? o.generic : o.sku.slice(0, 9));
        var sp = splitName(o.nama);
        o.namaG = sp.nama; o.warna = sp.warna; o.ukuran = sp.ukuran;
        o.varian = varKey(o.sku, o.nama);
        o.nonjual = /^(98|81)/.test(o.sku);
        o.damage = o.zona === 'Damage' || /damage/i.test(o.kategori);
        o.sell = !o.damage && (o.zona === 'Sales Area' || SELL_RE.test(String(o.bin)));
        o.wh = !o.damage && !o.sell && o.zona === 'Warehouse';
        return o;
      });
      var B = { upload: d.upload, rows: rows, today: d.today, naHari: d.naHari, M: M, perf: {}, var30: {} };
      B.attr = function (varian, generic) { return M ? M.of(varian, generic) : null; };
      B.isNew = function (a) { var n = a && a.dibuat ? daysAgo(a.dibuat, B.today) : null; return n != null && n >= 0 && n <= B.naHari; };
      if (P) {
        B.var30 = P.var30 || {}; B.var90 = P.var90 || {};
        P.gen.forEach(function (g) { B.perf[g[0]] = { q6: g[1], q30: g[2], first: g[3], last: g[4], q90: g[5] || 0 }; });
        Object.keys(P.firstBin || {}).forEach(function (g) { var o = B.perf[g] || (B.perf[g] = { q6: 0, q30: 0, first: '', last: '' }); o.bin = P.firstBin[g]; });
      }
      S.bin = B;
      return B;
    });
  }
  /** Ringkas per varian (tanpa barang bukan jual). */
  function byVarian(B) {
    if (B._var) return B._var;
    var V = {};
    B.rows.forEach(function (r) {
      if (r.nonjual) return;
      var o = V[r.varian] || (V[r.varian] = { varian: r.varian, generic: r.generic, nama: r.namaG, warna: r.warna, lv2: r.lv2, lv3: r.lv3, lv4: r.lv4,
        total: 0, sell: 0, wh: 0, dmg: 0, sellAv: 0, whAv: 0, sizes: {}, bins: {}, skus: {} });
      if (r.damage) { o.dmg += r.total; return; }
      o.total += r.total;
      if (r.sell) { o.sell += r.total; o.sellAv += r.available; }
      if (r.wh) { o.wh += r.total; o.whAv += r.available; }
      if (r.ukuran) o.sizes[r.ukuran] = (o.sizes[r.ukuran] || 0) + r.total;
      o.bins[r.bin] = (o.bins[r.bin] || 0) + r.total;
      o.skus[r.sku] = 1;
    });
    var list = Object.keys(V).map(function (k) {
      var o = V[k];
      o.a = B.attr(o.varian, o.generic);
      o.isNew = B.isNew(o.a);
      o.umur = o.a && o.a.dibuat ? daysAgo(o.a.dibuat, B.today) : null;
      return o;
    });
    // performa per generic (PLC × sell through, 6 bulan)
    var GS = {};
    list.forEach(function (o) { GS[o.generic] = (GS[o.generic] || 0) + o.total; });
    var GP = {};
    Object.keys(GS).forEach(function (g) { GP[g] = perfOf(B, g, GS[g]); });
    list.forEach(function (o) { o.perf = GP[o.generic]; });
    B._gperf = GP;
    B._var = list;
    return list;
  }
  var SIZE_ORD = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', 'XS/S', 'S/M', 'M/L', 'L/XL', 'NOS'];
  function sizeCmp(a, b) {
    var na = parseFloat(a), nb = parseFloat(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    var ia = SIZE_ORD.indexOf(String(a).toUpperCase()), ib = SIZE_ORD.indexOf(String(b).toUpperCase());
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || String(a).localeCompare(String(b));
  }
  function binsText(bins) { return Object.keys(bins).sort().map(function (b) { return b + ' (' + bins[b] + ')'; }).join(', '); }
  function naTags(o) {
    return [o.isNew ? el('span', { class: 'na-tag na-new', text: 'NEW' }) : null, o.perf ? perfTag(o.perf) : null];
  }
  var PERF = ['Laku Sekali', 'Laku', 'Cukup Laku', 'Slow', 'Dead Stock'];
  var PERF_CLS = { 'Laku Sekali': 'p1', 'Laku': 'p2', 'Cukup Laku': 'p3', 'Slow': 'p4', 'Dead Stock': 'p5' };
  /** Kriteria performa: PLC (bulan sejak datang di toko) × sell through 6 bulan. */
  function perfOf(B, g, stok) {
    var p = B.perf[g] || {};
    var q = Math.max(0, p.q6 || 0);
    var dates = [p.first, p.bin].filter(Boolean).sort();
    var datang = dates[0] || '';
    var plc = datang ? Math.max(0, daysAgo(datang, B.today)) / 30.44 : null;
    var st = q + stok > 0 ? q / (q + stok) : null;
    var kat;
    if (!q) kat = plc != null && plc > 4 ? 'Dead Stock' : 'Cukup Laku';
    else if (st >= 0.7) kat = 'Laku Sekali';
    else if (st >= 0.5) kat = plc != null && plc <= 4 ? 'Laku Sekali' : 'Laku';
    else if (st > 0.3) kat = plc != null && plc <= 4 ? 'Laku' : 'Cukup Laku';
    else kat = plc != null && plc <= 4 ? 'Cukup Laku' : 'Slow';
    var q90 = p.q90 || 0, cover = q90 > 0 ? stok / (q90 / 3) : null;
    return { kat: kat, plc: plc, st: st, q6: q, q30: p.q30 || 0, q90: q90, cover: cover, stok: stok, datang: datang, tebakan: !p.bin || (p.first && p.first <= '2026-01-07') };
  }
  function perfTag(pf) { return el('span', { class: 'perf-tag ' + PERF_CLS[pf.kat], title: 'PLC ' + (pf.plc == null ? '?' : pf.plc.toFixed(1)) + ' bln · sell through ' + (pf.st == null ? '—' : Math.round(pf.st * 100) + '%') + ' (6 bln)' + (pf.cover != null ? ' · cover ' + pf.cover.toFixed(1) + ' bln' : ''), text: pf.kat }); }
  function noBinCard() {
    return el('div', { class: 'card empty-cta' }, el('span', { class: 'tile' }, icon('upload')),
      el('h3', { text: 'Belum ada data stok by bin' }),
      el('p', { class: 'muted', text: 'Unggah file export stock by bin dari sistem. Siapa saja boleh mengunggah, kapan saja.' }),
      el('a', { class: 'btn btn-primary', href: '#/unggahbin' }, icon('upload'), 'Unggah By Bin'));
  }
  function binInfoLine(B) {
    var u = B.upload;
    return el('p', { class: 'note', style: 'margin:0 0 12px' }, u ? 'Data by bin ' + fTime(u.waktu) + ' oleh ' + u.nama + ' · ' : '',
      B.M && B.M.info ? 'Master artikel: ' + B.M.info.nama + ' (' + fNum(B.M.n) + ' varian)' : el('b', { text: 'Master artikel belum dimuat, label NEW & season belum tampil.' }));
  }
  function optsOf(list, fn) {
    var m = {}; list.forEach(function (x) { var v = fn(x); if (v) m[v] = (m[v] || 0) + 1; });
    return Object.keys(m).sort(function (a, b) { return m[b] - m[a]; });
  }
  function selectEl(label, opts, val, onChange) {
    var s = el('select', { class: 'sel', 'aria-label': label });
    s.append(el('option', { value: '', text: label + ': semua' }));
    opts.forEach(function (o) { var x = el('option', { value: o, text: o }); if (o === val) x.selected = true; s.append(x); });
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }

  function plainSel(label, opts, val, onChange) {
    var s = el('select', { class: 'sel', 'aria-label': label }, opts.map(function (o) { var x = el('option', { value: o[0], text: o[1] }); if (o[0] === val) x.selected = true; return x; }));
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }
  /* ---------- Stok Artikel (New Arrival, performa, season, lokasi) ---------- */
  function viewStokArt(v) {
    pageHead(v, 'Stok Artikel', 'Stok per varian dari data by bin: New Arrival (dari master), performa produk, season & collection.');
    var body = el('div', null, skel(3));
    v.append(body);
    var st = S.saState || (S.saState = { f: 'semua', perf: '', q: '', season: '', coll: '', kat: '', lok: '', sort: 'qty', show: 60 });
    loadBin().then(function (B) {
      if (!B.rows.length) { body.replaceChildren(noBinCard()); return; }
      var all = byVarian(B).filter(function (o) { return o.total > 0; });
      var pcs = function (l) { return l.reduce(function (s, x) { return s + x.total; }, 0); };
      var na = all.filter(function (o) { return o.isNew; });
      var naBelum = na.filter(function (o) { return o.sell === 0 && o.wh > 0; });
      var lama = all.filter(function (o) { return o.umur != null && o.umur > 365 && o.total >= 5; });
      var tot = pcs(all);
      // NEW di master yang tidak ada stoknya di toko (per generic)
      var adaGen = {}; B.rows.forEach(function (r) { if (r.total > 0) adaGen[r.generic] = 1; });
      var naLuar = [];
      if (B.M) {
        var G = {};
        B.M.all().forEach(function (m) {
          if (!B.isNew(m) || adaGen[m.generic] || /^(98|81)/.test(m.generic)) return;
          var g = G[m.generic] || (G[m.generic] = { generic: m.generic, nama: m.nama, warna: [], a: m });
          if (m.warna && g.warna.indexOf(m.warna) < 0) g.warna.push(m.warna);
          if (m.dibuat && (!g.a.dibuat || m.dibuat < g.a.dibuat)) g.a = m;
        });
        naLuar = Object.keys(G).map(function (k) { return G[k]; }).sort(function (x, y) { return String(y.a.dibuat).localeCompare(String(x.a.dibuat)); });
      }
      var list = el('div', { class: 'art-list' }), chips = el('div', { class: 'chips' }), pchips = el('div', { class: 'chips' }), tools = el('div', { class: 'toolbar2' }), countEl = el('span', { class: 'muted num' });
      var search = el('input', { class: 'hb-search', type: 'search', placeholder: 'Cari nama, SKU atau generic…', value: st.q });
      search.addEventListener('input', function () { st.q = search.value; st.show = 60; draw(); });
      var F = { semua: ['Semua', all], na: ['NEW di toko', na], nab: ['NEW belum terdisplay', naBelum], lama: ['Lama, stok ≥5', lama] };
      if (!F[st.f]) st.f = 'semua';
      function filtered() {
        var qq = st.q.trim().toLowerCase();
        return F[st.f][1].filter(function (o) {
          var a = o.a || {};
          if (st.perf && (!o.perf || o.perf.kat !== st.perf)) return false;
          if (st.season && a.season !== st.season) return false;
          if (st.coll && a.collection !== st.coll) return false;
          if (st.kat && o.lv3 !== st.kat) return false;
          if (st.lok === 'display' && !o.sell) return false;
          if (st.lok === 'gudang' && (o.sell || !o.wh)) return false;
          if (qq && (o.nama + ' ' + o.warna + ' ' + o.varian + ' ' + Object.keys(o.skus).join(' ')).toLowerCase().indexOf(qq) < 0) return false;
          return true;
        }).sort(function (x, y) {
          if (st.sort === 'baru') return (x.umur == null ? 99999 : x.umur) - (y.umur == null ? 99999 : y.umur);
          if (st.sort === 'nama') return (x.nama + x.warna).localeCompare(y.nama + y.warna);
          if (st.sort === 'st') return ((x.perf && x.perf.st) || 0) - ((y.perf && y.perf.st) || 0);
          return y.total - x.total;
        });
      }
      function draw() {
        chips.replaceChildren(Object.keys(F).map(function (k) {
          return el('button', { type: 'button', class: 'chip-btn' + (st.f === k ? ' on' : ''), onclick: function () { st.f = k; st.show = 60; draw(); } }, F[k][0], el('span', { text: fNum(F[k][1].length) }));
        }));
        pchips.replaceChildren(el('span', { class: 'chips-lbl', text: 'Performa:' }), [''].concat(PERF).map(function (k) {
          var n = k ? F[st.f][1].filter(function (o) { return o.perf && o.perf.kat === k; }).length : F[st.f][1].length;
          return el('button', { type: 'button', class: 'chip-btn ' + (k ? 'pc-' + PERF_CLS[k] : '') + (st.perf === k ? ' on' : ''), onclick: function () { st.perf = k; st.show = 60; draw(); } }, k || 'Semua', el('span', { text: fNum(n) }));
        }));
        tools.replaceChildren(
          selectEl('Season', optsOf(all, function (o) { return o.a && o.a.season; }), st.season, function (x) { st.season = x; st.show = 60; draw(); }),
          selectEl('Collection', optsOf(all, function (o) { return o.a && o.a.collection; }), st.coll, function (x) { st.coll = x; st.show = 60; draw(); }),
          selectEl('Kategori', optsOf(all, function (o) { return o.lv3; }), st.kat, function (x) { st.kat = x; st.show = 60; draw(); }),
          plainSel('Lokasi', [['', 'Lokasi: semua'], ['display', 'Ada di display'], ['gudang', 'Hanya di gudang']], st.lok, function (x) { st.lok = x; st.show = 60; draw(); }),
          plainSel('Urutkan', [['qty', 'Urutkan: qty terbanyak'], ['baru', 'Urutkan: terbaru dibuat'], ['st', 'Urutkan: sell through terendah'], ['nama', 'Urutkan: nama A–Z']], st.sort, function (x) { st.sort = x; draw(); }));
        var rows = filtered();
        countEl.textContent = fNum(rows.length) + ' varian · ' + fNum(pcs(rows)) + ' pcs';
        list.replaceChildren(rows.length ? rows.slice(0, st.show).map(artRow) : el('div', { class: 'empty', text: 'Tidak ada yang cocok' }),
          rows.length > st.show ? el('button', { class: 'btn btn-ghost btn-block', text: 'Tampilkan ' + Math.min(60, rows.length - st.show) + ' lagi', onclick: function () { st.show += 60; draw(); } }) : null);
      }
      function artRow(o) {
        var a = o.a || {}, pf = o.perf;
        var meta = [a.season, a.collection, titleCase(o.lv3 || ''), titleCase(o.lv4 || ''), a.dibuat ? 'dibuat ' + dShort(a.dibuat) : null].filter(Boolean).join(' · ');
        return el('details', { class: 'art' },
          el('summary', null,
            el('div', { class: 'art-main' },
              el('div', { class: 'art-top' }, el('b', { text: titleCase(o.nama) }), el('span', { class: 'warna', text: o.warna }), naTags(o)),
              el('div', { class: 'muted art-meta', text: meta || o.varian })),
            el('div', { class: 'art-num' }, el('b', { class: 'num', text: fNum(o.total) }),
              el('span', { text: 'display ' + fNum(o.sell) + ' · gudang ' + fNum(o.wh) }))),
          el('div', { class: 'art-det' },
            el('div', { class: 'kv-row' }, el('span', { text: 'Generic' }), el('b', { class: 'mono', text: o.generic })),
            pf ? el('div', { class: 'kv-row' }, el('span', { text: 'Performa generic' }), el('b', { text: pf.kat + ' · sell through ' + (pf.st == null ? '—' : Math.round(pf.st * 100) + '%') + ' · terjual ' + fNum(pf.q6) + ' pcs (6 bln) · stok ' + fNum(pf.stok) })) : null,
            pf ? el('div', { class: 'kv-row' }, el('span', { text: 'PLC (datang di toko)' }), el('b', { text: pf.datang ? fDec(pf.plc) + ' bulan · sejak ' + dShort(pf.datang) + (pf.tebakan ? ' (perkiraan)' : '') : '—' })) : null,
            el('div', { class: 'kv-row' }, el('span', { text: 'Ukuran' }), el('b', { text: Object.keys(o.sizes).sort(sizeCmp).map(function (s) { return s + ': ' + o.sizes[s]; }).join(' · ') || '—' })),
            el('div', { class: 'kv-row' }, el('span', { text: 'Lokasi' }), el('b', { text: binsText(o.bins) })),
            a.gender || a.activity ? el('div', { class: 'kv-row' }, el('span', { text: 'Segmen' }), el('b', { text: [a.gender, a.activity, a.story].filter(Boolean).join(' · ') })) : null,
            a.dc_status ? el('div', { class: 'kv-row' }, el('span', { text: 'Status DC' }), el('b', { text: a.dc_status })) : null,
            a.harga ? el('div', { class: 'kv-row' }, el('span', { text: 'Harga' }), el('b', { class: 'num', text: 'Rp ' + nf.format(a.harga) })) : null,
            o.dmg ? el('div', { class: 'kv-row' }, el('span', { text: 'Damage' }), el('b', { class: 'c-bad', text: fNum(o.dmg) + ' pcs' })) : null));
      }
      function exportX() {
        var rows = filtered();
        xlsxDownload('Stok Artikel ' + CFG.STORE + ' ' + stamp(), [{ name: 'Stok Artikel', rows: [['Generic', 'Varian', 'Nama', 'Warna', 'NEW', 'Performa', 'Sell through 6 bln %', 'Terjual 6 bln', 'Terjual 90 hari (generic)', 'Cover generic (bulan)', 'PLC bulan', 'Datang di toko', 'Season', 'Collection', 'Kategori', 'Sub kategori', 'Dibuat', 'Total', 'Display', 'Gudang', 'Damage', 'Ukuran', 'Lokasi bin', 'Status DC', 'Harga']].concat(rows.map(function (o) {
          var a = o.a || {}, pf = o.perf || {};
          return [o.generic, o.varian, o.nama, o.warna, o.isNew ? 'NEW' : '', pf.kat || '', pf.st == null ? '' : Math.round(pf.st * 1000) / 10, pf.q6 || 0, pf.q90 || 0, pf.cover == null ? '' : Math.round(pf.cover * 10) / 10, pf.plc == null ? '' : Math.round(pf.plc * 10) / 10, pf.datang || '',
            a.season || '', a.collection || '', o.lv3, o.lv4, a.dibuat || '',
            o.total, o.sell, o.wh, o.dmg, Object.keys(o.sizes).map(function (s) { return s + ':' + o.sizes[s]; }).join(' '), binsText(o.bins), a.dc_status || '', a.harga || ''];
        })) }]);
      }
      function exportLuar() {
        xlsxDownload('NEW belum ada di toko ' + CFG.STORE + ' ' + stamp(), [{ name: 'NEW belum ada', rows: [['Generic', 'Nama', 'Warna', 'Dibuat', 'Season', 'Collection', 'Gender', 'Activity', 'MC LV 2', 'MC LV 3', 'MC LV 4', 'Status DC', 'Harga']].concat(naLuar.map(function (g) {
          var a = g.a;
          return [g.generic, g.nama, g.warna.join(', '), a.dibuat || '', a.season || '', a.collection || '', a.gender || '', a.activity || '', a.lv2 || '', a.lv3 || '', a.lv4 || '', a.dc_status || '', a.harga || ''];
        })) }]);
      }
      // ringkasan performa per generic
      var GP = B._gperf || {}, pc = {};
      PERF.forEach(function (k) { pc[k] = { g: 0, pcs: 0 }; });
      Object.keys(GP).forEach(function (g) { var x = GP[g]; if (!x.stok) return; pc[x.kat].g++; pc[x.kat].pcs += x.stok; });
      var gTot = PERF.reduce(function (s, k) { return s + pc[k].g; }, 0);
      var seasons = {};
      all.forEach(function (o) { var k = (o.a && o.a.season) || '(tanpa season)'; seasons[k] = (seasons[k] || 0) + o.total; });
      var sl = Object.keys(seasons).sort(function (a, b) { return seasons[b] - seasons[a]; }).slice(0, 8);
      var luarShow = 20;
      var luarBox = el('div');
      function drawLuar() {
        luarBox.replaceChildren(naLuar.length ? el('div', { class: 'art-list' }, naLuar.slice(0, luarShow).map(function (g) {
          var a = g.a;
          return el('div', { class: 'art flat' }, el('div', { class: 'art-main' },
            el('div', { class: 'art-top' }, el('b', { text: titleCase(g.nama || g.generic) }), el('span', { class: 'na-tag na-new', text: 'NEW' })),
            el('div', { class: 'muted art-meta', text: [g.generic, g.warna.join(', '), titleCase(a.lv3 || ''), titleCase(a.lv4 || ''), a.gender].filter(Boolean).join(' · ') }),
            el('div', { class: 'muted art-meta', text: [a.dibuat ? 'dibuat ' + dShort(a.dibuat) : '', a.season, a.dc_status ? 'DC: ' + a.dc_status : ''].filter(Boolean).join(' · ') })),
            el('div', { class: 'art-num' }, el('b', { class: 'num', text: a.harga ? fRpShort(a.harga) : '—' }), el('span', { text: 'harga' })));
        }), naLuar.length > luarShow ? el('button', { class: 'btn btn-ghost btn-block', text: 'Tampilkan lagi (' + (naLuar.length - luarShow) + ')', onclick: function () { luarShow += 40; drawLuar(); } }) : null)
          : el('p', { class: 'muted', text: B.M ? 'Semua artikel NEW di master sudah ada stoknya di toko.' : 'Master artikel belum dimuat.' }));
      }
      drawLuar();
      body.replaceChildren(
        binInfoLine(B),
        el('div', { class: 'insights' },
          el('div', { class: 'insight' }, el('span', { text: 'Stok barang jual' }), el('b', { text: fNum(tot) + ' pcs' }), el('small', { text: fNum(all.length) + ' varian · ' + fNum(gTot) + ' generic' })),
          el('div', { class: 'insight good' }, el('span', { text: 'NEW di toko (≤' + B.naHari + ' hari)' }), el('b', { text: fNum(na.length) + ' varian' }), el('small', { text: fNum(pcs(na)) + ' pcs · ' + fPct(tot ? pcs(na) / tot : 0) + ' dari stok' })),
          el('div', { class: 'insight warn' }, el('span', { text: 'NEW belum terdisplay' }), el('b', { text: fNum(naBelum.length) + ' varian' }), el('small', { text: 'masih di gudang, prioritas dipajang' })),
          el('div', { class: 'insight' }, el('span', { text: 'NEW belum ada di toko' }), el('b', { text: fNum(naLuar.length) + ' generic' }), el('small', { text: 'bahan request ke DC' }))),
        el('div', { class: 'card section' },
          el('div', { class: 'card-head' }, el('h3', { text: 'Performa produk' }), el('span', { class: 'muted', style: 'font-size:12.5px', text: 'per generic · sell through 6 bulan' })),
          el('div', { class: 'perf-grid' }, PERF.map(function (k) {
            return el('button', { type: 'button', class: 'perf-card ' + PERF_CLS[k] + (st.perf === k ? ' on' : ''), onclick: function () { st.perf = st.perf === k ? '' : k; st.f = 'semua'; st.show = 60; draw(); list.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
              el('span', { text: k }), el('b', { text: fNum(pc[k].g) }), el('small', { text: fNum(pc[k].pcs) + ' pcs · ' + fPct(gTot ? pc[k].g / gTot : 0) }));
          })),
          el('p', { class: 'note', text: 'Sell through = terjual 6 bulan ÷ (terjual + stok sekarang). Cover = stok ÷ rata-rata penjualan per bulan (90 hari terakhir), paper bag tidak dihitung. PLC = bulan sejak barang datang di toko (penjualan pertama di DSR sejak Jan 2026 atau pertama muncul di data by bin). Ketuk kartu untuk menyaring daftar.' })),
        B.M ? el('div', { class: 'card section' }, el('h3', { text: 'Stok per season' }), el('p', { class: 'sub', text: 'pcs per season dari master artikel' }),
          el('div', { class: 'hb' }, sl.map(function (k) { return el('div', { class: 'hb-row' }, el('span', { class: 'hb-lbl', text: k }), bar(seasons[k], seasons[sl[0]], 'hot'), el('b', { class: 'num', text: fNum(seasons[k]) })); }))) : null,
        el('div', { class: 'card section' },
          el('div', { class: 'card-head' }, el('h3', { text: 'Daftar artikel' }), dlBtn(exportX)),
          chips, pchips, tools, search, el('div', { style: 'margin:6px 0 4px' }, countEl), list),
        el('div', { class: 'card section' },
          el('div', { class: 'card-head' }, el('h3', { text: 'NEW belum ada di toko' }), naLuar.length ? dlBtn(exportLuar) : null),
          el('p', { class: 'sub', text: 'Generic NEW di master artikel (dibuat ≤ ' + B.naHari + ' hari) yang belum ada stoknya di toko. Bahan request ke DC.' }),
          luarBox));
      draw();
    }).catch(function (e) { body.replaceChildren(errBox(e)); });
  }

  /* ---------- Scan barcode dari kamera ---------- */
  function loadScript(src) {
    return new Promise(function (ok, no) {
      if (document.querySelector('script[src="' + src + '"]')) return ok();
      var sc = document.createElement('script'); sc.src = src; sc.onload = function () { ok(); }; sc.onerror = function () { no(new Error('Pustaka scan tidak termuat')); };
      document.head.appendChild(sc);
    });
  }
  var H5Q = 'https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js';
  var BC_FORMATS = ['code_128', 'ean_13', 'ean_8', 'code_39', 'upc_a', 'upc_e', 'itf', 'qr_code'];
  function nativeDetector() {
    if (!('BarcodeDetector' in window)) return Promise.resolve(null);
    var get = window.BarcodeDetector.getSupportedFormats ? window.BarcodeDetector.getSupportedFormats() : Promise.resolve(BC_FORMATS);
    return get.then(function (sup) {
      var f = BC_FORMATS.filter(function (x) { return sup.indexOf(x) >= 0; });
      if (f.indexOf('code_128') < 0 && f.indexOf('code_39') < 0) return null; // label EIGER: barcode garis (Code 128/39)
      return new window.BarcodeDetector({ formats: f });
    }).catch(function () { return null; });
  }
  function h5Formats() {
    var F = window.Html5QrcodeSupportedFormats || {};
    return ['CODE_128', 'EAN_13', 'EAN_8', 'CODE_39', 'UPC_A', 'UPC_E', 'ITF', 'QR_CODE'].map(function (k) { return F[k]; }).filter(function (x) { return x != null; });
  }
  /** Baca barcode dari foto (resolusi penuh, paling andal untuk barcode panjang). */
  function decodePhoto(file) {
    return nativeDetector().then(function (det) {
      if (det && window.createImageBitmap) {
        return createImageBitmap(file).then(function (bmp) { return det.detect(bmp); }).then(function (r) {
          if (r && r.length) return r[0].rawValue;
          throw new Error('Barcode tidak terbaca dari foto');
        });
      }
      return loadScript(H5Q).then(function () {
        var tmp = document.getElementById('scan-file-tmp') || document.body.appendChild(el('div', { id: 'scan-file-tmp', style: 'display:none' }));
        var q = new window.Html5Qrcode('scan-file-tmp', { formatsToSupport: h5Formats(), verbose: false });
        return q.scanFile(file, false).then(function (t) { try { q.clear(); } catch (e) {} return t; }, function () { try { q.clear(); } catch (e) {} throw new Error('Barcode tidak terbaca dari foto'); });
      });
    });
  }
  function openScanner(onCode) {
    var done = false, stream = null, timer = null, h5 = null, torchOn = false, hintT = null;
    var video = el('video', { class: 'scan-video', playsinline: true, muted: true, autoplay: true });
    var holder = el('div', { id: 'scan-holder', class: 'scan-holder' });
    var aim = el('div', { class: 'scan-aim' });
    var msg = el('p', { class: 'scan-msg', text: 'Pegang HP mendatar, barcode memenuhi garis bidik, jarak ±10–15 cm.' });
    var torchBtn = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: '🔦 Senter', style: 'display:none', onclick: function () {
      if (!stream) return;
      torchOn = !torchOn;
      stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: torchOn }] }).catch(function () { toast('Senter tidak didukung HP ini', true); });
    } });
    var info = el('small', { class: 'muted', style: 'display:block;text-align:center;padding:0 16px 12px;font-size:11px', text: 'Scanner v2 · menyiapkan kamera…' });
    var fileIn = el('input', { type: 'file', accept: 'image/*', capture: 'environment', style: 'display:none' });
    var photoBtn = el('button', { class: 'btn btn-orange btn-sm', type: 'button', onclick: function () { fileIn.click(); } }, icon('scan'), 'Foto barcode');
    fileIn.addEventListener('change', function () {
      var f = fileIn.files && fileIn.files[0]; fileIn.value = '';
      if (!f) return;
      msg.textContent = 'Membaca barcode dari foto…';
      decodePhoto(f).then(got, function (e) { msg.textContent = e.message + '. Coba foto lebih dekat, lurus, dan tidak silau.'; });
    });
    var wrap = el('div', { class: 'sheet-wrap vid-wrap' }, el('div', { class: 'vid-box scan-box' },
      el('div', { class: 'sheet-head' }, el('b', { text: 'Scan barcode' }), el('button', { class: 'sheet-x', 'aria-label': 'Tutup', html: IC.x, onclick: function () { stop(); } })),
      holder, msg, el('div', { class: 'scan-acts' }, photoBtn, torchBtn), info, fileIn));
    document.body.appendChild(wrap); document.body.classList.add('no-scroll');
    hintT = setTimeout(function () { if (!done) msg.textContent = 'Belum tertangkap? Dekatkan sedikit, nyalakan senter, atau pakai "Foto barcode".'; }, 6000);
    function stop() {
      done = true;
      if (timer) clearTimeout(timer);
      if (hintT) clearTimeout(hintT);
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      if (h5) { try { h5.stop().catch(function () {}); } catch (e) {} }
      wrap.remove(); document.body.classList.remove('no-scroll');
    }
    function got(code) { if (done) return; if (navigator.vibrate) navigator.vibrate(80); stop(); onCode(code); }
    var cam = { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: 'continuous' }] };
    function afterStream(s) {
      stream = s;
      var tr = s.getVideoTracks()[0], caps = tr && tr.getCapabilities ? tr.getCapabilities() : {};
      if (caps.torch) torchBtn.style.display = '';
    }
    nativeDetector().then(function (det) {
      if (done) return;
      if (det) {
        holder.append(video, aim);
        return navigator.mediaDevices.getUserMedia({ video: cam }).then(function (s) {
          afterStream(s); video.srcObject = s;
          var st = s.getVideoTracks()[0].getSettings ? s.getVideoTracks()[0].getSettings() : {};
          info.textContent = 'Pembaca bawaan HP · kamera ' + (st.width || '?') + '×' + (st.height || '?');
          (function tick() {
            if (done) return;
            det.detect(video).then(function (r) { if (r && r.length) got(r[0].rawValue); else timer = setTimeout(tick, 150); }, function () { timer = setTimeout(tick, 300); });
          })();
        });
      }
      // iPhone / HP tanpa pembaca bawaan: html5-qrcode (ZXing)
      return loadScript(H5Q).then(function () {
        if (done) return;
        h5 = new window.Html5Qrcode('scan-holder', { formatsToSupport: h5Formats(), verbose: false });
        return h5.start({ facingMode: 'environment' }, {
          fps: 15, disableFlip: true,
          videoConstraints: cam,
          qrbox: function (w, h) { var bw = Math.floor(w * 0.92); return { width: bw, height: Math.max(80, Math.floor(Math.min(h * 0.4, bw * 0.45))) }; }
        }, function (txt) { got(txt); }, function () {}).then(function () {
          var v = holder.querySelector('video'); if (v && v.srcObject) afterStream(v.srcObject);
          info.textContent = 'Pembaca ZXing · kamera ' + (v ? v.videoWidth + '×' + v.videoHeight : '?');
        });
      });
    }).catch(function (e) { msg.textContent = 'Kamera tidak bisa dibuka (' + (e && e.message ? e.message : e) + '). Izinkan akses kamera, atau pakai "Foto barcode".'; });
  }

  /* ---------- Cari Barang ---------- */
  /* ---------- New Arrival & Promo (dari LIST PROMO bulanan) ---------- */
  function bulanDariNama(n) { var m = String(n).match(/(20\d{2})[._\- ]?(0[1-9]|1[0-2])/); return m ? m[1] + '-' + m[2] : todayJkt().slice(0, 7); }
  function kirimPromo(file) {
    if (!window.XLSX) return Promise.reject(new Error('Pembaca Excel belum termuat, coba lagi'));
    return file.arrayBuffer().then(function (buf) {
      var wb = XLSX.read(buf, { type: 'array', sheets: ['TAKE OUT NEW PRODUCT', 'STORE-SELECTED'] });
      var norm = function (x) { return String(x == null ? '' : x).trim().toLowerCase(); };
      function baca(nama) {
        var ws = wb.Sheets[nama]; if (!ws) return null;
        var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
        var hi = -1; for (var i = 0; i < Math.min(aoa.length, 15); i++) { var r = aoa[i].map(norm); if (r.indexOf('article') >= 0 && r.indexOf('cross-site') >= 0) { hi = i; break; } }
        if (hi < 0) return null;
        var h = aoa[hi].map(norm), ix = function (k) { return h.indexOf(k); };
        return { rows: aoa.slice(hi + 1).filter(function (r) { return /^\d{9,13}$/.test(String(r[ix('article')]).trim()); }), ix: ix };
      }
      var na = baca('TAKE OUT NEW PRODUCT'), sel = baca('STORE-SELECTED');
      if (!na && !sel) throw new Error('Sheet "TAKE OUT NEW PRODUCT" / "STORE-SELECTED" tidak ditemukan');
      var NA = na ? na.rows.map(function (r) { var x = na.ix; return [String(r[x('article')]).trim(), r[x('cross-site')], r[x('article description')], r[x('lv2-description')], r[x('lv3-description')], r[x('lv4-description')], Number(r[x('loc amount')]) || 0]; }) : [];
      var SEL = sel ? sel.rows.map(function (r) { var x = sel.ix, d = x('disc') >= 0 ? x('disc') : x('disc '); return [String(r[x('article')]).trim(), Number(r[d]) || 0, Number(r[x('netto')]) || 0, Number(r[x('loc amount')]) || 0, r[x('remark')] || '']; }) : [];
      return api('promoUpload', { bulan: bulanDariNama(file.name), na: NA, sel: SEL, fileName: file.name });
    }).then(function (r) { S.promo = null; return r; });
  }
  function pesanPromo(r) { return 'List promo ' + bulanLabel(r.bulan) + ': ' + fNum(r.na) + ' SKU New Arrival · ' + fNum(r.sel) + ' SKU Store Selected'; }
  /** Data promo untuk SKU yang ada di stok toko (disimpan selama halaman dibuka). */
  function loadPromo(B, force) {
    if (S.promo && !force) return Promise.resolve(S.promo);
    var skus = {}; B.rows.forEach(function (r) { if (r.total > 0) skus[r.sku] = 1; });
    return api('promoData', { skus: Object.keys(skus) }).then(function (P) {
      if (P.ada) { P.naSet = {}; P.na.forEach(function (r) { P.naSet[r[0]] = r; }); }
      S.promo = P; return P;
    });
  }
  function promoTags(P, skus) {
    if (!P || !P.ada) return null;
    var na = skus.some(function (k) { return P.naSet[k]; });
    var d = skus.map(function (k) { return P.sel[k]; }).filter(Boolean);
    var dmax = d.reduce(function (m, x) { return Math.max(m, x[0]); }, 0), dmin = d.reduce(function (m, x) { return Math.min(m, x[0]); }, 1);
    return [na ? el('span', { class: 'na-tag na-new', text: 'NEW ARRIVAL' }) : null,
      d.length ? el('span', { class: 'na-tag promo-tag', text: 'Disc ' + (dmin === dmax ? Math.round(dmax * 100) : Math.round(dmin * 100) + '–' + Math.round(dmax * 100)) + '%' }) : null];
  }
  function viewNewArrival(v) {
    pageHead(v, 'New Arrival & Promo', 'Dari LIST PROMO bulanan: varian New Arrival yang ada di toko (lokasi bin & centang tag), dan barang Store Selected yang ada stoknya.');
    var body = el('div', null, skel(3));
    v.append(body);
    var st = S.naState || (S.naState = { tab: 'na', f: 'belum', lok: '', q: '', show: 40, disc: '' });
    function dz(onDone) { return dropZone({ kecil: true, accept: '.xlsb,.xlsx,.xls', judul: 'Unggah LIST PROMO bulanan', ket: '…_LIST_PROMO_….xlsb · ketuk atau seret & lepas ke sini', onFiles: function (fs) {
      toast('Membaca ' + fs[0].name + '… (file besar, tunggu sebentar)');
      kirimPromo(fs[0]).then(function (r) { toast(pesanPromo(r)); onDone(); }).catch(function (e) { toast(e.message, true); });
    } }); }
    function load(force) {
      loadBin().then(function (B) {
        if (!B.rows.length) { body.replaceChildren(noBinCard()); return; }
        return loadPromo(B, force).then(function (P) { draw(B, P); });
      }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function draw(B, P) {
      if (!P.ada) { body.replaceChildren(el('div', { class: 'card' }, el('h3', { text: 'List promo belum diunggah' }), el('p', { class: 'sub', text: 'Unggah file LIST PROMO bulan ini (.xlsb dari pusat).' }), dz(function () { load(true); }))); return; }
        var stok = {}; // sku → baris bin (tanpa damage)
        B.rows.forEach(function (r) { if (r.total > 0 && !r.damage) (stok[r.sku] = stok[r.sku] || []).push(r); });
        // ---- New Arrival per artikel-warna
        var G = {};
        P.na.forEach(function (r) {
          var sp = splitName(r[2]), key = r[1] || r[0].slice(0, 9);
          var g = G[key] || (G[key] = { key: key, nama: sp.nama, warna: sp.warna, lv2: r[3], lv3: r[4], lv4: r[5], harga: r[6], skus: [] });
          var rows = stok[r[0]] || [];
          g.skus.push({ sku: r[0], ukuran: sp.ukuran, rows: rows, qty: rows.reduce(function (s, x) { return s + x.total; }, 0),
            sell: rows.some(function (x) { return x.sell; }), wh: rows.some(function (x) { return x.wh; }), tag: P.tag[r[0]] || null });
        });
        var groups = Object.keys(G).map(function (k) { var g = G[k]; g.skus.sort(function (a, b) { return sizeCmp(a.ukuran, b.ukuran); }); g.qty = g.skus.reduce(function (s, x) { return s + x.qty; }, 0); g.ada = g.skus.filter(function (x) { return x.qty > 0; }); return g; });
        var ada = groups.filter(function (g) { return g.qty > 0; }), luar = groups.filter(function (g) { return !g.qty; });
        var skuAda = [], skuTag = 0;
        ada.forEach(function (g) { g.ada.forEach(function (x) { skuAda.push(x); if (x.tag) skuTag++; }); });
        // ---- Store Selected yang ada stok, per varian
        var PV = {};
        Object.keys(P.sel).forEach(function (k) {
          var rows = stok[k]; if (!rows) return;
          var r0 = rows[0], key = r0.varian;
          var o = PV[key] || (PV[key] = { key: key, nama: r0.namaG, warna: r0.warna, generic: r0.generic, lv3: r0.lv3, lv4: r0.lv4, skus: [] });
          o.skus.push({ sku: k, ukuran: r0.ukuran, rows: rows, qty: rows.reduce(function (s, x) { return s + x.total; }, 0), disc: P.sel[k][0], netto: P.sel[k][1], harga: P.sel[k][2], remark: P.sel[k][3] });
        });
        var promo = Object.keys(PV).map(function (k) { var o = PV[k]; o.skus.sort(function (a, b) { return sizeCmp(a.ukuran, b.ukuran); }); o.qty = o.skus.reduce(function (s, x) { return s + x.qty; }, 0); o.disc = o.skus.reduce(function (m, x) { return Math.max(m, x.disc); }, 0); return o; })
          .sort(function (a, b) { return b.qty - a.qty; });

        var info = el('p', { class: 'note', style: 'margin:0 0 12px' }, 'List promo ' + bulanLabel(P.bulan) + ' · diunggah ' + fTime(P.waktu) + ' oleh ' + P.oleh + ' · stok dari By Bin ' + (B.upload ? fTime(B.upload.waktu) : '—'));
        var tabs = segmented([['na', 'New Arrival (' + fNum(ada.length) + ')'], ['promo', 'Store Selected (' + fNum(promo.length) + ')']], st.tab, function (t) { st.tab = t; st.show = 40; isi(); });
        var area = el('div');
        body.replaceChildren(info, el('div', { class: 'section-sm' }, tabs), area, el('div', { class: 'section' }, dz(function () { load(true); })));

        function binChips(rows) { return el('div', { class: 'bin-chips' }, rows.map(function (r) { return el('span', { class: 'bin-chip ' + (r.sell ? 'sell' : 'wh'), title: r.zona }, r.bin, el('i', { text: r.total })); })); }
        function cocok(g) {
          var q = st.q.trim().toLowerCase();
          return !q || (g.nama + ' ' + g.warna + ' ' + g.key + ' ' + g.skus.map(function (x) { return x.sku; }).join(' ')).toLowerCase().indexOf(q) >= 0;
        }
        function setTag(skus, on, done) {
          api('naTag', { skus: skus, on: on }).then(function () {
            var w = new Date(Date.now() + 7 * 3600e3).toISOString().replace('T', ' ').slice(0, 19);
            skus.forEach(function (k) { if (on) P.tag[k] = [S.user.nama, w]; else delete P.tag[k]; });
            done();
          }).catch(function (e) { toast(e.message, true); done(); });
        }
        function isi() {
          var search = el('input', { class: 'hb-search', type: 'search', placeholder: 'Cari nama, warna, SKU…', value: st.q });
          search.addEventListener('input', function () { st.q = search.value; st.show = 40; daftar(); });
          var lok = segmented([['', 'Semua lokasi'], ['display', 'Ada di display'], ['gudang', 'Hanya di gudang']], st.lok, function (x) { st.lok = x; st.show = 40; daftar(); });
          var list = el('div', { class: 'art-list' }), chips = el('div', { class: 'chips' });
          if (st.tab === 'na') {
            var hitung = function () {
              var belum = 0, sudah = 0; ada.forEach(function (g) { g.ada.forEach(function (x) { if (x.tag) sudah++; else belum++; }); });
              return { belum: belum, sudah: sudah };
            };
            var stats = el('div', { class: 'stats stats-4' });
            var gambarStats = function () {
              var h = hitung();
              stats.replaceChildren(
                el('div', { class: 'stat' }, el('span', { text: 'Varian NA ada di toko' }), el('b', { text: fNum(skuAda.length) + ' SKU' })),
                el('div', { class: 'stat' }, el('span', { text: 'Total stok' }), el('b', { text: fNum(skuAda.reduce(function (s, x) { return s + x.qty; }, 0)) + ' pcs' })),
                el('div', { class: 'stat' }, el('span', { text: 'Sudah dipasang tag' }), el('b', { class: h.belum ? 'c-warn' : 'c-good', text: fNum(h.sudah) + ' / ' + fNum(h.sudah + h.belum) })),
                el('div', { class: 'stat' }, el('span', { text: 'Artikel NA belum ada di toko' }), el('b', { text: fNum(luar.length) })));
            };
            gambarStats();
            var F = [['belum', 'Belum ditag'], ['sudah', 'Sudah ditag'], ['semua', 'Semua ada'], ['luar', 'Belum di toko']];
            var daftar = function () {
              var h = hitung();
              chips.replaceChildren.apply(chips, F.map(function (f) {
                var n = f[0] === 'belum' ? h.belum : f[0] === 'sudah' ? h.sudah : f[0] === 'semua' ? skuAda.length : luar.length;
                return el('button', { type: 'button', class: 'chip-btn' + (st.f === f[0] ? ' on' : ''), onclick: function () { st.f = f[0]; st.show = 40; daftar(); } }, f[1], el('span', { text: fNum(n) }));
              }));
              if (st.f === 'luar') {
                var L = luar.filter(cocok);
                list.replaceChildren.apply(list, L.slice(0, st.show).map(function (g) {
                  return el('div', { class: 'card art-card' }, el('div', { class: 'art-top' }, el('b', { text: titleCase(g.nama) }), el('span', { class: 'warna', text: g.warna })),
                    el('div', { class: 'muted art-meta', text: [g.key, titleCase(g.lv3 || ''), rpx(g.harga), 'ukuran ' + g.skus.map(function (x) { return x.ukuran; }).join(', ')].join(' · ') }));
                }).concat(L.length > st.show ? [el('button', { class: 'btn btn-ghost btn-block', type: 'button', text: 'Tampilkan lagi (' + fNum(L.length - st.show) + ')', onclick: function () { st.show += 40; daftar(); } })] : []));
                return;
              }
              var L2 = ada.filter(cocok).map(function (g) {
                var xs = g.ada.filter(function (x) {
                  if (st.f === 'belum' && x.tag) return false;
                  if (st.f === 'sudah' && !x.tag) return false;
                  if (st.lok === 'display' && !x.sell) return false;
                  if (st.lok === 'gudang' && (x.sell || !x.wh)) return false;
                  return true;
                });
                return { g: g, xs: xs };
              }).filter(function (o) { return o.xs.length; });
              list.replaceChildren.apply(list, L2.slice(0, st.show).map(function (o) {
                var g = o.g, belumTag = o.xs.filter(function (x) { return !x.tag; }).map(function (x) { return x.sku; });
                var kartu = el('div', { class: 'card art-card na-card' });
                var gambar = function () {
                  kartu.replaceChildren(
                    el('div', { class: 'card-head' }, el('div', null, el('div', { class: 'art-top' }, el('b', { text: titleCase(g.nama) }), el('span', { class: 'warna', text: g.warna })),
                      el('div', { class: 'muted art-meta', text: [g.key, titleCase(g.lv3 || ''), rpx(g.harga), fNum(g.qty) + ' pcs'].join(' · ') })),
                      belumTag.length > 1 ? el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function (e) { e.target.disabled = true; setTag(belumTag, true, function () { gambarStats(); daftar(); }); } }, icon('check'), 'Centang semua ukuran') : null),
                    el('div', { class: 'na-skus' }, o.xs.map(function (x) {
                      var cb = el('input', { type: 'checkbox', 'aria-label': 'Sudah dipasang tag ' + x.sku });
                      cb.checked = !!x.tag;
                      cb.addEventListener('change', function () { cb.disabled = true; setTag([x.sku], cb.checked, function () { x.tag = P.tag[x.sku] || null; gambarStats(); daftar(); }); });
                      return el('label', { class: 'na-sku' + (x.tag ? ' on' : '') }, cb,
                        el('span', { class: 'na-sz' }, el('b', { text: x.ukuran || '-' }), el('small', { class: 'mono', text: x.sku })),
                        binChips(x.rows),
                        x.tag ? el('small', { class: 'muted na-oleh', text: '✓ ' + firstName(x.tag[0]) + ' · ' + String(x.tag[1]).slice(5, 16) }) : null);
                    })));
                };
                gambar();
                return kartu;
              }).concat(L2.length > st.show ? [el('button', { class: 'btn btn-ghost btn-block', type: 'button', text: 'Tampilkan lagi (' + fNum(L2.length - st.show) + ')', onclick: function () { st.show += 40; daftar(); } })] : [])
                .concat(!L2.length ? [el('div', { class: 'card' }, el('div', { class: 'empty', text: st.f === 'belum' ? '✓ Semua varian New Arrival yang ada sudah dipasang tag' : 'Tidak ada' }))] : []));
            };
            var unduh = dlBtn(function () {
              var r1 = [['Artikel-warna', 'SKU', 'Nama', 'Warna', 'Ukuran', 'MC LV 2', 'MC LV 3', 'MC LV 4', 'Harga', 'Bin', 'Zona', 'Qty', 'Tag NEW ARRIVAL', 'Dipasang oleh', 'Waktu']];
              ada.forEach(function (g) { g.ada.forEach(function (x) { x.rows.forEach(function (b) { r1.push([g.key, x.sku, g.nama, g.warna, x.ukuran, g.lv2, g.lv3, g.lv4, g.harga, b.bin, b.zona, b.total, x.tag ? 'Sudah' : 'Belum', x.tag ? x.tag[0] : '', x.tag ? x.tag[1] : '']); }); }); });
              var r2 = [['Artikel-warna', 'SKU', 'Nama', 'Warna', 'Ukuran', 'MC LV 2', 'MC LV 3', 'MC LV 4', 'Harga']];
              luar.forEach(function (g) { g.skus.forEach(function (x) { r2.push([g.key, x.sku, g.nama, g.warna, x.ukuran, g.lv2, g.lv3, g.lv4, g.harga]); }); });
              xlsxDownload('New Arrival ' + P.bulan + ' toko ' + CFG.STORE + ' ' + stamp(), [{ name: 'Ada di toko (per bin)', rows: r1 }, { name: 'Belum ada di toko', rows: r2 }]);
            }, 'Unduh Excel (dengan bin)');
            area.replaceChildren(stats, el('div', { class: 'toolbar2' }, unduh), chips, search, lok, list);
            daftar();
          } else {
            var discOpt = optsOf(promo, function (o) { return String(Math.round(o.disc * 100)); }).sort(function (a, b) { return a - b; });
            var discSel = el('select', { class: 'sel', 'aria-label': 'Diskon' }, el('option', { value: '', text: 'Semua diskon' }), discOpt.map(function (d) { var o = el('option', { value: d, text: 'Disc ' + d + '%' }); if (st.disc === d) o.selected = true; return o; }));
            discSel.addEventListener('change', function () { st.disc = discSel.value; st.show = 40; daftar(); });
            var stats2 = el('div', { class: 'stats' },
              el('div', { class: 'stat' }, el('span', { text: 'Varian promo ada di toko' }), el('b', { text: fNum(promo.length) })),
              el('div', { class: 'stat' }, el('span', { text: 'Total stok promo' }), el('b', { text: fNum(promo.reduce(function (s, o) { return s + o.qty; }, 0)) + ' pcs' })));
            var daftar = function () {
              var L = promo.filter(function (o) {
                if (!cocok(o)) return false;
                if (st.disc && String(Math.round(o.disc * 100)) !== st.disc) return false;
                if (st.lok === 'display' && !o.skus.some(function (x) { return x.rows.some(function (r) { return r.sell; }); })) return false;
                if (st.lok === 'gudang' && o.skus.some(function (x) { return x.rows.some(function (r) { return r.sell; }); })) return false;
                return true;
              });
              list.replaceChildren.apply(list, L.slice(0, st.show).map(function (o) {
                var x0 = o.skus[0];
                return el('div', { class: 'card art-card' },
                  el('div', { class: 'art-top' }, el('b', { text: titleCase(o.nama) }), el('span', { class: 'warna', text: o.warna }), el('span', { class: 'na-tag promo-tag', text: 'Disc ' + Math.round(o.disc * 100) + '%' })),
                  el('div', { class: 'muted art-meta', text: [o.generic, titleCase(o.lv4 || ''), rpx(x0.harga) + ' → ' + rpx(x0.netto), x0.remark, fNum(o.qty) + ' pcs'].filter(Boolean).join(' · ') }),
                  el('div', { class: 'find-sizes' }, o.skus.map(function (x) {
                    return el('div', { class: 'find-size' }, el('b', { text: x.ukuran || '-' }), binChips(x.rows));
                  })));
              }).concat(L.length > st.show ? [el('button', { class: 'btn btn-ghost btn-block', type: 'button', text: 'Tampilkan lagi (' + fNum(L.length - st.show) + ')', onclick: function () { st.show += 40; daftar(); } })] : [])
                .concat(!L.length ? [el('div', { class: 'card' }, el('div', { class: 'empty', text: 'Tidak ada' }))] : []));
            };
            var unduh2 = dlBtn(function () {
              var r = [['SKU', 'Nama', 'Warna', 'Ukuran', 'Generic', 'MC LV 3', 'MC LV 4', 'Harga', 'Disc', 'Netto', 'Keterangan', 'Bin', 'Zona', 'Qty']];
              promo.forEach(function (o) { o.skus.forEach(function (x) { x.rows.forEach(function (b) { r.push([x.sku, o.nama, o.warna, x.ukuran, o.generic, o.lv3, o.lv4, x.harga, x.disc, x.netto, x.remark, b.bin, b.zona, b.total]); }); }); });
              xlsxDownload('Promo Store Selected ' + P.bulan + ' toko ' + CFG.STORE + ' ' + stamp(), [{ name: 'Promo ada di toko', rows: r }]);
            }, 'Unduh Excel (dengan bin)');
            area.replaceChildren(stats2, el('div', { class: 'toolbar2' }, discSel, unduh2), search, lok, list);
            daftar();
          }
        }
        isi();
    }
    load(false);
  }

  function viewCari(v) {
    pageHead(v, 'Cari Barang', 'Cari SKU atau nama artikel, langsung terlihat lokasi bin-nya.');
    var body = el('div', null, skel(2));
    v.append(body);
    loadBin().then(function (B) {
      if (!B.rows.length) { body.replaceChildren(noBinCard()); return; }
      byVarian(B);
      var rows = B.rows.filter(function (r) { return r.total > 0; });
      var search = el('input', { class: 'hb-search big', type: 'search', placeholder: 'Ketik nama artikel, SKU atau generic…', autofocus: true, value: S.cariQ || '' });
      var scanBtn = el('button', { type: 'button', class: 'btn btn-primary scan-btn', onclick: function () {
        openScanner(function (code) {
          var c = String(code).replace(/[^0-9A-Za-z]/g, '').toUpperCase();
          var hit = rows.filter(function (r) { return r.sku === c || r.generic === c; })[0];
          if (!hit && /^\d{13}$/.test(c)) hit = rows.filter(function (r) { return c.indexOf(r.sku) >= 0 || r.sku.indexOf(c.slice(0, 12)) >= 0; })[0];
          search.value = hit ? hit.sku : c;
          find();
          toast(hit ? 'Ditemukan: ' + hit.nama : 'Kode ' + c + ' tidak ada di stok toko', !hit);
        });
      } }, icon('scan'), 'Scan barcode');
      var out = el('div');
      var bins = optsOf(rows, function (r) { return r.bin; }).sort();
      var binSel = el('select', { class: 'sel', 'aria-label': 'Pilih bin' }, el('option', { value: '', text: 'Lihat isi bin…' }), bins.map(function (b) { return el('option', { value: b, text: b }); }));
      var binOut = el('div');
      function find() {
        var qq = search.value.trim().toLowerCase(); S.cariQ = search.value;
        if (qq.length < 2) { out.replaceChildren(el('p', { class: 'muted', style: 'margin:8px 2px', text: 'Ketik minimal 2 huruf.' })); return; }
        var words = qq.split(/\s+/);
        var hit = rows.filter(function (r) { var t = (r.nama + ' ' + r.sku + ' ' + r.generic).toLowerCase(); return words.every(function (w) { return t.indexOf(w) >= 0; }); });
        var G = {};
        hit.forEach(function (r) { (G[r.varian] = G[r.varian] || { r: r, list: [] }).list.push(r); });
        var keys = Object.keys(G).slice(0, 40);
        out.replaceChildren(keys.length ? keys.map(function (k) {
          var g = G[k], a = B.attr(k, g.r.generic) || {};
          var o = { isNew: B.isNew(a), perf: B._gperf ? B._gperf[g.r.generic] : null };
          var sizes = {};
          g.list.forEach(function (r) { (sizes[r.ukuran || '-'] = sizes[r.ukuran || '-'] || []).push(r); });
          return el('div', { class: 'card find-card' },
            el('div', { class: 'art-top' }, el('b', { text: titleCase(g.r.namaG) }), el('span', { class: 'warna', text: g.r.warna }), naTags(o), promoTags(S.promo, g.list.map(function (r) { return r.sku; }))),
            (function () { var P = S.promo, d = P && P.ada ? g.list.map(function (r) { return P.sel[r.sku]; }).filter(Boolean)[0] : null; return d ? el('div', { class: 'promo-line', text: 'Store Selected: ' + rpx(d[2]) + ' → ' + rpx(d[1]) + (d[3] ? ' · ' + d[3] : '') }) : null; })(),
            el('div', { class: 'muted art-meta', text: [g.r.generic, a.season, titleCase(g.r.lv4 || '')].filter(Boolean).join(' · ') }),
            el('div', { class: 'find-sizes' }, Object.keys(sizes).sort(sizeCmp).map(function (sz) {
              return el('div', { class: 'find-size' }, el('b', { text: sz }),
                el('div', { class: 'bin-chips' }, sizes[sz].map(function (r) {
                  return el('span', { class: 'bin-chip ' + (r.damage ? 'dmg' : r.sell ? 'sell' : 'wh'), title: r.zona + ' · SKU ' + r.sku }, r.bin, el('i', { text: r.total }));
                })));
            })));
        }) : el('div', { class: 'card' }, el('div', { class: 'empty', text: 'Tidak ditemukan' })),
        Object.keys(G).length > 40 ? el('p', { class: 'muted', text: 'Menampilkan 40 dari ' + Object.keys(G).length + ' varian, perjelas pencarian.' }) : null);
      }
      function showBin() {
        var b = binSel.value;
        if (!b) { binOut.replaceChildren(); return; }
        var list = B.rows.filter(function (r) { return r.bin === b && r.total > 0; }).sort(function (x, y) { return x.nama.localeCompare(y.nama); });
        var sum = list.reduce(function (s, r) { return s + r.total; }, 0);
        binOut.replaceChildren(el('div', { class: 'card-head', style: 'margin-top:10px' }, el('b', { text: b + ' · ' + (list[0] ? list[0].zona : '') + ' · ' + fNum(list.length) + ' SKU · ' + fNum(sum) + ' pcs' }),
          dlBtn(function () {
            xlsxDownload('Isi bin ' + b + ' ' + stamp(), [{ name: b, rows: [['Bin', 'Zona', 'SKU', 'Nama', 'Generic', 'Kategori', 'Total', 'Available']].concat(list.map(function (r) { return [r.bin, r.zona, r.sku, r.nama, r.generic, r.lv4, r.total, r.available]; })) }]);
          })),
          el('div', { class: 't-wrap' }, el('table', { class: 't t-sm' }, el('thead', null, el('tr', null, el('th', { text: 'SKU' }), el('th', { text: 'Nama' }), el('th', { class: 'r', text: 'Qty' }))),
            el('tbody', null, list.map(function (r) { return el('tr', null, el('td', { class: 'mono', text: r.sku }), el('td', { text: r.nama }), el('td', { class: 'r num', text: r.total })); })))));
      }
      search.addEventListener('input', find);
      binSel.addEventListener('change', showBin);
      loadPromo(B).then(function () { if (search.value.trim().length >= 2) find(); }).catch(function () {});
      body.replaceChildren(binInfoLine(B),
        el('div', { class: 'card' }, el('div', { class: 'search-row' }, search, scanBtn),
          el('div', { class: 'legend' }, el('span', { class: 'bin-chip sell', text: 'Display' }), el('span', { class: 'bin-chip wh', text: 'Gudang' }), el('span', { class: 'bin-chip dmg', text: 'Damage' }))),
        el('div', { class: 'section' }, out),
        el('div', { class: 'card section' }, el('div', { class: 'card-head' }, el('h3', { text: 'Isi per bin' }), binSel), binOut,
          el('div', { style: 'margin-top:12px' }, dlBtn(function () {
            xlsxDownload('Stok by bin ' + CFG.STORE + ' ' + stamp(), [{ name: 'By Bin', rows: [['Bin', 'Zona', 'SKU', 'Nama', 'Generic', 'Warna', 'Ukuran', 'MC LV 2', 'MC LV 3', 'MC LV 4', 'Total', 'Available', 'Kategori bin']].concat(B.rows.map(function (r) { return [r.bin, r.zona, r.sku, r.nama, r.generic, r.warna, r.ukuran, r.lv2, r.lv3, r.lv4, r.total, r.available, r.kategori]; })) }]);
          }, 'Unduh semua data by bin'))));
      find();
    }).catch(function (e) { body.replaceChildren(errBox(e)); });
  }

  /* ---------- Cek Display ---------- */
  function displayCalc(B) {
    if (B._disp) return B._disp;
    var vars = byVarian(B).filter(function (o) { return o.sellAv > 0 || o.whAv > 0; });
    var G = {};
    vars.forEach(function (o) {
      var g = G[o.generic] || (G[o.generic] = { generic: o.generic, nama: o.nama, lv2: o.lv2, lv3: o.lv3, lv4: o.lv4, vars: [], sell: 0, wh: 0, isNew: false });
      g.vars.push(o); g.sell += o.sellAv; g.wh += o.whAv; if (o.isNew) g.isNew = true;
    });
    var gens = Object.keys(G).map(function (k) { return G[k]; });
    gens.forEach(function (g) {
      g.shown = g.sell > 0;
      g.belum = !g.shown && g.wh > 0;
      g.missingColors = g.vars.filter(function (o) { return o.sellAv === 0 && o.whAv > 0; });
    });
    vars.forEach(function (o) { o.shown = o.sellAv > 0; o.belum = !o.shown && o.whAv > 0; o.genShown = G[o.generic].shown; });
    var R = {
      vars: vars, gens: gens,
      gBelum: gens.filter(function (g) { return g.belum; }), vBelum: vars.filter(function (o) { return o.belum; }),
      gShown: gens.filter(function (g) { return g.shown; }), vShown: vars.filter(function (o) { return o.shown; }),
      double: vars.filter(function (o) { return o.sellAv >= 2; }).sort(function (a, b) { return b.sellAv - a.sellAv; })
    };
    R.pctG = gens.length ? R.gShown.length / gens.length : 0;
    R.pctV = vars.length ? R.vShown.length / vars.length : 0;
    // rekomendasi pengganti untuk kelebihan display
    var used = {};
    var pool = R.vBelum.slice().sort(function (a, b) { return b.whAv - a.whAv; });
    R.double.forEach(function (o) {
      var need = Math.min(3, o.sellAv - 1), rec = [];
      var pick = function (fn, why) {
        pool.forEach(function (c) { if (rec.length >= need || used[c.varian] || !fn(c)) return; used[c.varian] = 1; rec.push({ o: c, why: why }); });
      };
      pick(function (c) { return c.generic === o.generic; }, 'warna lain generic sama');
      pick(function (c) { return !c.genShown && c.lv2 === o.lv2 && c.lv3 === o.lv3 && c.lv4 === o.lv4; }, 'generic belum terdisplay, MC sama');
      pick(function (c) { return c.genShown && c.lv2 === o.lv2 && c.lv3 === o.lv3 && c.lv4 === o.lv4; }, 'warna belum terdisplay, MC sama');
      o.rec = rec;
    });
    B._disp = R;
    return R;
  }
  function pctGauge(label, val, a, b) {
    var ok = val >= 0.95;
    return el('div', { class: 'gauge-card ' + (ok ? 'ok' : 'low') },
      el('div', { class: 'gauge-top' }, el('span', { text: label }), el('b', { class: 'num', text: fPct(val) })),
      el('div', { class: 'gauge-bar' }, el('i', { style: 'width:' + Math.min(100, val * 100).toFixed(1) + '%' }), el('em', { style: 'left:95%' })),
      el('small', { text: fNum(a) + ' dari ' + fNum(b) + ' terdisplay · target 95%' }));
  }
  function viewDisplay(v) {
    pageHead(v, 'Cek Display', 'Barang yang tidak terlihat, tidak akan terjual. Target minimal 95% terdisplay.');
    var body = el('div', null, skel(3));
    v.append(body);
    var st = S.dpState || (S.dpState = { tab: 'belum', per: 'generic', naOnly: false, genShownOnly: false, kurangWarna: false, mc: 'lv3', mcPer: 'generic', mcStatus: '', mcSort: 'low', show: 50 });
    loadBin().then(function (B) {
      if (!B.rows.length) { body.replaceChildren(noBinCard()); return; }
      var R = displayCalc(B);
      var tabsEl = el('div'), pane = el('div');
      function draw() {
        var sg = segmented([['belum', 'Belum terdisplay (' + R.gBelum.length + ')'], ['sudah', 'Sudah terdisplay'], ['double', 'Display double (' + R.double.length + ')'], ['mc', 'Per MC']], st.tab, function (x) { st.tab = x; st.show = 50; draw(); });
        sg.classList.add('seg-tabs');
        tabsEl.replaceChildren(sg);
        pane.replaceChildren(st.tab === 'belum' ? paneBelum() : st.tab === 'sudah' ? paneSudah() : st.tab === 'double' ? paneDouble() : paneMc());
      }
      function more(n, fn) { return n > st.show ? el('button', { class: 'btn btn-ghost btn-block', text: 'Tampilkan lagi', onclick: function () { st.show += 50; fn(); } }) : null; }
      function whBins(o) { var b = {}; Object.keys(o.bins).forEach(function (k) { if (!SELL_RE.test(k)) b[k] = o.bins[k]; }); return binsText(b); }
      function paneBelum() {
        var list;
        if (st.per === 'generic') {
          list = R.gBelum.filter(function (g) { return !st.naOnly || g.isNew; }).sort(function (a, b) { return b.wh - a.wh; });
        } else {
          list = R.vBelum.filter(function (o) { return (!st.naOnly || o.isNew) && (!st.genShownOnly || o.genShown); }).sort(function (a, b) { return b.whAv - a.whAv; });
        }
        var ctl = el('div', { class: 'toolbar2' },
          segmented([['generic', 'Per generic'], ['varian', 'Per varian']], st.per, function (x) { st.per = x; st.show = 50; draw(); }),
          el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: st.naOnly, onchange: function (e) { st.naOnly = e.target.checked; draw(); } }), 'NEW saja'),
          st.per === 'varian' ? el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: st.genShownOnly, onchange: function (e) { st.genShownOnly = e.target.checked; draw(); } }), 'Hanya warna dari generic yang sudah terdisplay') : null,
          dlBtn(function () {
            xlsxDownload('Belum terdisplay ' + CFG.STORE + ' ' + stamp(), [{ name: 'Belum terdisplay', rows: st.per === 'generic'
              ? [['Generic', 'Nama', 'MC LV 2', 'MC LV 3', 'MC LV 4', 'NEW', 'Warna', 'Qty gudang', 'Bin gudang']].concat(list.map(function (g) { return [g.generic, g.nama, g.lv2, g.lv3, g.lv4, g.isNew ? 'NEW' : '', g.vars.map(function (o) { return o.warna; }).join(', '), g.wh, g.vars.map(whBins).join(', ')]; }))
              : [['Varian', 'Nama', 'Warna', 'MC LV 3', 'MC LV 4', 'NEW', 'Generic sudah terdisplay', 'Qty gudang', 'Bin gudang']].concat(list.map(function (o) { return [o.varian, o.nama, o.warna, o.lv3, o.lv4, o.isNew ? 'NEW' : '', o.genShown ? 'ya' : 'tidak', o.whAv, whBins(o)]; })) }]);
          }));
        return el('div', { class: 'card section' }, ctl,
          el('p', { class: 'muted', style: 'margin:4px 0 8px', text: fNum(list.length) + (st.per === 'generic' ? ' generic' : ' varian') + ' ada di gudang tapi belum ada di Selling Area' }),
          el('div', { class: 'art-list' }, list.slice(0, st.show).map(function (x) {
            var isG = st.per === 'generic';
            return el('div', { class: 'art flat' }, el('div', { class: 'art-main' },
              el('div', { class: 'art-top' }, el('b', { text: titleCase(x.nama) }), isG ? null : el('span', { class: 'warna', text: x.warna }), naTags(isG ? { isNew: x.isNew } : x)),
              el('div', { class: 'muted art-meta', text: (isG ? x.generic + ' · warna ' + x.vars.map(function (o) { return o.warna; }).join(', ') : x.varian) + ' · ' + titleCase(x.lv4 || '') }),
              el('div', { class: 'muted art-meta', text: 'Gudang: ' + (isG ? x.vars.map(whBins).join(', ') : whBins(x)) })),
              el('div', { class: 'art-num' }, el('b', { class: 'num', text: fNum(isG ? x.wh : x.whAv) }), el('span', { text: 'pcs di gudang' })));
          }), more(list.length, draw)));
      }
      function paneSudah() {
        var list = R.gShown.filter(function (g) { return !st.kurangWarna || g.missingColors.length; }).sort(function (a, b) { return b.missingColors.length - a.missingColors.length || b.sell - a.sell; });
        var lengkap = R.gShown.filter(function (g) { return !g.missingColors.length; }).length;
        return el('div', { class: 'card section' },
          el('div', { class: 'stats stats-4' },
            el('div', { class: 'stat' }, el('span', { text: 'Generic terdisplay' }), el('b', { text: fNum(R.gShown.length) })),
            el('div', { class: 'stat' }, el('span', { text: 'Qty di display' }), el('b', { text: fNum(R.gShown.reduce(function (s, g) { return s + g.sell; }, 0)) + ' pcs' })),
            el('div', { class: 'stat' }, el('span', { text: 'Warna lengkap' }), el('b', { class: 'c-good', text: fNum(lengkap) })),
            el('div', { class: 'stat' }, el('span', { text: 'Warna belum lengkap' }), el('b', { class: 'c-bad', text: fNum(R.gShown.length - lengkap) }))),
          el('div', { class: 'toolbar2', style: 'margin-top:10px' },
            el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: st.kurangWarna, onchange: function (e) { st.kurangWarna = e.target.checked; st.show = 50; draw(); } }), 'Hanya yang warnanya belum lengkap'),
            dlBtn(function () {
              xlsxDownload('Sudah terdisplay ' + CFG.STORE + ' ' + stamp(), [{ name: 'Sudah terdisplay', rows: [['Generic', 'Nama', 'MC LV 4', 'Warna di display', 'Qty display', 'Bin display', 'Warna belum dipajang', 'Qty gudang']].concat(list.map(function (g) {
                var sv = g.vars.filter(function (o) { return o.sellAv > 0; });
                return [g.generic, g.nama, g.lv4, sv.map(function (o) { return o.warna + ' (' + o.sellAv + ')'; }).join(', '), g.sell,
                  sv.map(function (o) { var b = {}; Object.keys(o.bins).forEach(function (k) { if (SELL_RE.test(k)) b[k] = o.bins[k]; }); return binsText(b); }).join(', '),
                  g.missingColors.map(function (o) { return o.warna + ' (' + o.whAv + ')'; }).join(', '), g.wh];
              })) }]);
            })),
          el('div', { class: 'art-list' }, list.slice(0, st.show).map(function (g) {
            return el('div', { class: 'art flat' }, el('div', { class: 'art-main' },
              el('div', { class: 'art-top' }, el('b', { text: titleCase(g.nama) }), naTags({ isNew: g.isNew }), g.missingColors.length ? el('span', { class: 'tag tag-warn', text: 'warna belum lengkap' }) : el('span', { class: 'tag tag-good', text: 'lengkap' })),
              el('div', { class: 'color-row' }, g.vars.map(function (o) {
                return el('span', { class: 'color-chip ' + (o.sellAv > 0 ? 'on' : o.whAv > 0 ? 'miss' : 'off'), title: o.sellAv > 0 ? 'display ' + o.sellAv + ' · gudang ' + o.whAv : 'gudang ' + o.whAv },
                  o.warna, el('i', { text: o.sellAv > 0 ? o.sellAv : o.whAv }));
              }))),
              el('div', { class: 'art-num' }, el('b', { class: 'num', text: fNum(g.sell) }), el('span', { text: 'display · gudang ' + fNum(g.wh) })));
          }), more(list.length, draw)),
          el('p', { class: 'note', text: 'Biru = warna sudah dipajang (angka = qty display). Oranye = warna masih di gudang (angka = qty gudang).' }));
      }
      function paneDouble() {
        var kel = R.double.reduce(function (s, o) { return s + o.sellAv - 1; }, 0);
        return el('div', { class: 'card section' },
          el('p', { class: 'muted', style: 'margin:0 0 10px', text: 'Idealnya 1 varian cukup 1 qty di display. Kelebihan bisa dikembalikan ke gudang, raknya dipakai untuk barang yang belum terdisplay. Buka baris untuk melihat rekomendasi pengganti.' }),
          el('div', { class: 'stats stats-3' },
            el('div', { class: 'stat' }, el('span', { text: 'Varian di display' }), el('b', { text: fNum(R.vShown.length) })),
            el('div', { class: 'stat' }, el('span', { text: 'Double / lebih' }), el('b', { class: 'c-bad', text: fNum(R.double.length) })),
            el('div', { class: 'stat' }, el('span', { text: 'Total kelebihan' }), el('b', { text: fNum(kel) + ' pcs' }))),
          el('div', { class: 'toolbar2', style: 'margin-top:10px' }, dlBtn(function () {
            var rows = [['Varian', 'Nama', 'Warna', 'MC LV 4', 'Qty display', 'Kelebihan', 'Bin display', 'Rekomendasi pengganti']];
            R.double.forEach(function (o) {
              rows.push([o.varian, o.nama, o.warna, o.lv4, o.sellAv, o.sellAv - 1, Object.keys(o.bins).filter(function (k) { return SELL_RE.test(k); }).join(', '),
                o.rec.map(function (r) { return r.o.nama + ' ' + r.o.warna + ' [' + whBins(r.o) + ']'; }).join(' | ')]);
            });
            xlsxDownload('Display double ' + CFG.STORE + ' ' + stamp(), [{ name: 'Display double', rows: rows }]);
          })),
          el('div', { class: 'art-list' }, R.double.slice(0, st.show).map(function (o) {
            return el('details', { class: 'art' }, el('summary', null,
              el('div', { class: 'art-main' }, el('div', { class: 'art-top' }, el('b', { text: titleCase(o.nama) }), el('span', { class: 'warna', text: o.warna }), naTags(o)),
                el('div', { class: 'muted art-meta', text: titleCase(o.lv4 || '') + ' · ' + Object.keys(o.bins).filter(function (k) { return SELL_RE.test(k); }).join(', ') })),
              el('div', { class: 'art-num' }, el('b', { class: 'num c-bad', text: '+' + (o.sellAv - 1) }), el('span', { text: o.sellAv + ' pcs di display' }))),
              el('div', { class: 'art-det' }, o.rec.length ? o.rec.map(function (r) {
                return el('div', { class: 'rec' }, el('span', { class: 'rec-ic' }, icon('swap')),
                  el('div', null, el('b', { text: titleCase(r.o.nama) + ' · ' + r.o.warna }), naTags(r.o),
                    el('div', { class: 'muted', style: 'font-size:12.5px', text: r.why + ' · gudang ' + r.o.whAv + ' pcs · ' + whBins(r.o) })));
              }) : el('p', { class: 'muted', style: 'margin:0', text: 'Tidak ada pengganti dengan MC yang sama.' })));
          }), more(R.double.length, draw)));
      }
      function paneMc() {
        var key = st.mc;
        var M = {};
        var src = st.mcPer === 'generic' ? R.gens : R.vars;
        src.forEach(function (x) {
          var k = (key === 'lv4' ? (x.lv3 + ' › ' + x.lv4) : x.lv3) || '-';
          var m = M[k] || (M[k] = { k: k, total: 0, shown: 0, wh: 0, sell: 0 });
          m.total++; if (x.shown) m.shown++; else if (x.belum) m.wh++;
        });
        var list = Object.keys(M).map(function (k) { var m = M[k]; m.pct = m.total ? m.shown / m.total : 0; return m; })
          .filter(function (m) { return !st.mcStatus || (st.mcStatus === 'low' ? m.pct < 0.95 : m.pct >= 0.95); })
          .sort(function (a, b) { return st.mcSort === 'high' ? b.pct - a.pct : st.mcSort === 'belum' ? b.wh - a.wh : st.mcSort === 'nama' ? a.k.localeCompare(b.k) : a.pct - b.pct; });
        return el('div', { class: 'card section' },
          el('div', { class: 'toolbar2' },
            segmented([['lv3', 'MC LV 3'], ['lv4', 'MC LV 4']], st.mc, function (x) { st.mc = x; draw(); }),
            segmented([['generic', 'Per generic'], ['varian', 'Per varian']], st.mcPer, function (x) { st.mcPer = x; draw(); }),
            segmented([['', 'Semua'], ['low', '< 95%'], ['ok', '≥ 95%']], st.mcStatus, function (x) { st.mcStatus = x; draw(); }),
            (function () {
              var s = el('select', { class: 'sel', 'aria-label': 'Urutkan' }, [['low', '% terendah'], ['high', '% tertinggi'], ['belum', 'Belum terdisplay terbanyak'], ['nama', 'Nama A–Z']].map(function (o) { var x = el('option', { value: o[0], text: 'Urutkan: ' + o[1] }); if (o[0] === st.mcSort) x.selected = true; return x; }));
              s.addEventListener('change', function () { st.mcSort = s.value; draw(); });
              return s;
            })(),
            dlBtn(function () {
              xlsxDownload('Analisa display per MC ' + CFG.STORE + ' ' + stamp(), [{ name: 'Per MC', rows: [['MC', 'Total ' + st.mcPer, 'Terdisplay', 'Belum terdisplay', '% terdisplay']].concat(list.map(function (m) { return [m.k, m.total, m.shown, m.wh, Math.round(m.pct * 1000) / 10]; })) }]);
            })),
          el('div', { class: 'mc-list' }, list.map(function (m) {
            return el('div', { class: 'mc-row' },
              el('div', { class: 'mc-name' }, el('b', { text: titleCase(m.k) }), el('span', { class: 'muted', text: fNum(m.shown) + '/' + fNum(m.total) + ' · ' + fNum(m.wh) + ' belum' })),
              el('div', { class: 'gauge-bar sm ' + (m.pct >= 0.95 ? 'ok' : 'low') }, el('i', { style: 'width:' + (m.pct * 100).toFixed(1) + '%' }), el('em', { style: 'left:95%' })),
              el('b', { class: 'num ' + (m.pct >= 0.95 ? 'c-good' : 'c-bad'), text: fPct(m.pct) }));
          })));
      }
      body.replaceChildren(binInfoLine(B),
        el('div', { class: 'grid grid-2' },
          pctGauge('Generic terdisplay', R.pctG, R.gShown.length, R.gens.length),
          pctGauge('Varian (generic + warna) terdisplay', R.pctV, R.vShown.length, R.vars.length)),
        el('div', { class: 'insights section' },
          el('div', { class: 'insight warn' }, el('span', { text: 'Generic belum terdisplay' }), el('b', { text: fNum(R.gBelum.length) }), el('small', { text: fNum(R.gBelum.filter(function (g) { return g.isNew; }).length) + ' di antaranya NEW' })),
          el('div', { class: 'insight' }, el('span', { text: 'Varian belum terdisplay' }), el('b', { text: fNum(R.vBelum.length) }), el('small', { text: 'termasuk warna lain dari generic yang sudah dipajang' })),
          el('div', { class: 'insight' }, el('span', { text: 'Display double' }), el('b', { text: fNum(R.double.length) + ' varian' }), el('small', { text: 'qty display 2 atau lebih' }))),
        el('div', { class: 'section' }, tabsEl), pane,
        el('p', { class: 'note', text: 'Selling area = zona Sales Area atau bin berawalan S. Dihitung dari Available Qty. Barang bukan jual (kode 98 & 81) dan zona Damage tidak dihitung.' }));
      draw();
    }).catch(function (e) { body.replaceChildren(errBox(e)); });
  }

  /* ---------- Pengumuman ---------- */
  function viewPengumuman(v) {
    pageHead(v, 'Pengumuman', 'Info penting untuk tim. Tekan "Sudah baca" setelah membaca.');
    var form = isAdmin() ? el('div', { class: 'card' }) : null, list = el('div', { class: 'section' }, skel(2));
    v.append(form, list);
    var edit = null;
    function drawForm() {
      if (!form) return;
      var j = el('input', { id: 'pg-j', placeholder: 'Judul pengumuman', value: edit ? edit.judul : '' });
      var i = el('textarea', { id: 'pg-i', class: 'brief-fokus', rows: 5, placeholder: 'Isi pengumuman…' }); i.value = edit ? edit.isi : '';
      var pen = el('input', { type: 'checkbox', checked: edit ? edit.penting : false });
      var ulang = el('input', { type: 'checkbox' });
      var btn = el('button', { class: 'btn btn-primary', type: 'button', text: edit ? 'Simpan perubahan' : 'Kirim pengumuman', onclick: function () {
        btn.disabled = true;
        api('pengSave', { id: edit ? edit.id : '', judul: j.value, isi: i.value, penting: pen.checked, ulangBaca: ulang.checked }).then(function () {
          toast(edit ? 'Pengumuman diperbarui' : 'Pengumuman terkirim ke tim'); edit = null; drawForm(); load(); loadNotif(true);
        }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
      } });
      form.replaceChildren(el('h3', { text: edit ? 'Ubah pengumuman' : 'Tulis pengumuman' }),
        el('div', { class: 'field' }, el('label', { for: 'pg-j', text: 'Judul' }), j),
        el('div', { class: 'field' }, el('label', { for: 'pg-i', text: 'Isi' }), i),
        el('label', { class: 'check' }, pen, 'Penting (muncul di Beranda sampai dibaca)'),
        edit ? el('label', { class: 'check' }, ulang, 'Minta semua membaca ulang') : null,
        el('div', { class: 'inline', style: 'gap:8px;margin-top:12px' }, btn, edit ? el('button', { class: 'btn btn-ghost', type: 'button', text: 'Batal', onclick: function () { edit = null; drawForm(); } }) : null));
    }
    function load() {
      api('pengList').then(function (d) {
        list.replaceChildren(d.list.length ? d.list.map(function (p) {
          var baca = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Sudah baca', onclick: function () {
            baca.disabled = true;
            api('pengBaca', { id: p.id }).then(function () { toast('Ditandai sudah dibaca'); load(); loadNotif(true); }).catch(function (err) { baca.disabled = false; toast(err.message, true); });
          } });
          return el('div', { class: 'card peng' + (p.dibaca ? '' : ' unread') + (p.penting ? ' penting' : '') + (p.aktif ? '' : ' arsip') },
            el('div', { class: 'card-head' }, el('div', null, el('h3', null, p.penting ? el('span', { class: 'tag tag-bad', text: 'PENTING' }) : null, ' ', p.judul),
              el('p', { class: 'muted', style: 'margin:2px 0 0;font-size:12.5px', text: p.nama + ' · ' + fTime(p.dibuat) + (p.diubah ? ' · diubah ' + fTime(p.diubah) : '') + (p.aktif ? '' : ' · diarsipkan') })),
              p.dibaca ? el('span', { class: 'tag tag-good', text: '✓ sudah baca' }) : baca),
            el('div', { class: 'peng-isi', text: p.isi }),
            p.pembaca ? el('details', { class: 'peng-readers' }, el('summary', { text: 'Dibaca ' + p.jumlahBaca + ' / ' + p.jumlahTim + ' orang' }),
              el('div', { class: 'tags', style: 'margin-top:8px' }, p.pembaca.map(function (r) { return el('span', { class: 'tag ' + (r.waktu ? 'tag-good' : 'tag-warn'), text: r.nama + (r.waktu ? ' · ' + fTime(r.waktu) : ' · belum') }); }))) : null,
            isAdmin() ? el('div', { class: 'inline', style: 'gap:8px;margin-top:10px' },
              el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Ubah', onclick: function () { edit = p; drawForm(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }),
              el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: p.aktif ? 'Arsipkan' : 'Aktifkan lagi', onclick: function () { api('pengArsip', { id: p.id, aktif: !p.aktif }).then(function () { load(); }).catch(function (err) { toast(err.message, true); }); } })) : null);
        }) : emptyCard('Belum ada pengumuman'));
      }).catch(function (e) { list.replaceChildren(errBox(e)); });
    }
    drawForm(); load();
  }
  function pengBanner() {
    var box = el('div');
    apiSwr('pengList').then(function (d) {
      var un = d.list.filter(function (p) { return p.aktif && !p.dibaca && p.penting; });
      if (!un.length) { box.replaceChildren(); return; }
      box.replaceChildren(un.slice(0, 2).map(function (p) {
        return el('a', { class: 'peng-banner', href: '#/pengumuman' }, el('span', { class: 'pb-ic' }, icon('bell')), el('div', null, el('b', { text: p.judul }), el('span', { text: p.isi.slice(0, 120) + (p.isi.length > 120 ? '…' : '') })), el('span', { class: 'duty-link' }, 'Baca', icon('arrow')));
      }));
    }).catch(function () {});
    return box;
  }

  /* ---------- Handover dari foto buku ---------- */
  var HO_SHIFT = ['Pagi → Siang', 'Siang → Closing', 'Closing → Pagi', 'Lainnya'];
  function compressImage(file, maxW) {
    return new Promise(function (ok, no) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, sc = Math.min(1, (maxW || 1800) / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var d = c.toDataURL('image/jpeg', 0.85);
        ok({ b64: d.slice(d.indexOf(',') + 1), preview: d });
      };
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error('Foto tidak bisa dibaca')); };
      img.src = url;
    });
  }
  function viewHandover(v) {
    pageHead(v, 'Handover', 'Catatan serah terima shift. Foto halaman buku, tulisan dibaca otomatis jadi teks.');
    var formCard = el('div', { class: 'card' }), list = el('div', { class: 'card section' }, el('div', { class: 'skel', style: 'min-height:80px' }));
    v.append(el('div', { class: 'grid grid-up' }, formCard, list));
    var fotos = [];
    var jam = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: 'numeric', hour12: false }).format(new Date()));
    var shift = jam < 15 ? HO_SHIFT[0] : jam < 21 ? HO_SHIFT[1] : HO_SHIFT[2];
    var tgl = el('input', { type: 'date', id: 'ho-t', value: todayJkt(), max: todayJkt() });
    var isi = el('textarea', { id: 'ho-i', class: 'brief-fokus', rows: 10, placeholder: 'Isi handover… (terisi otomatis dari foto, boleh diedit)' });
    var thumbs = el('div', { class: 'ho-thumbs' });
    var status = el('p', { class: 'muted', style: 'margin:6px 0 0;font-size:13px' });
    var input = el('input', { type: 'file', accept: 'image/*', id: 'ho-f', multiple: true });
    var drop = el('label', { class: 'drop', for: 'ho-f' }, el('span', { class: 'drop-ic' }, icon('file')), el('span', { class: 'drop-txt' }, el('b', { text: 'Foto halaman buku handover' }), el('span', { text: 'Bisa lebih dari satu foto · ketuk atau seret & lepas ke sini' })), input);
    aktifkanDrop(drop, input);
    input.addEventListener('change', function () {
      var files = Array.prototype.slice.call(input.files || []); input.value = '';
      (function next() {
        var f = files.shift(); if (!f) { status.textContent = fotos.length ? 'Teks hasil scan bisa diperbaiki sebelum disimpan.' : ''; return; }
        status.textContent = 'Membaca tulisan dari foto…';
        compressImage(f, 1800).then(function (img) {
          var th = el('div', { class: 'ho-thumb busy' }, el('img', { src: img.preview, alt: 'Foto handover' }));
          thumbs.append(th);
          return api('hoOcr', { gambar: img.b64 }).then(function (r) {
            th.classList.remove('busy');
            fotos.push(r.foto);
            if (r.teks) isi.value = (isi.value.trim() ? isi.value.trim() + '\n\n' : '') + r.teks;
            else toast('Tulisan di foto tidak terbaca, ketik manual ya', true);
          });
        }).catch(function (err) { toast(err.message, true); }).then(next);
      })();
    });
    var btn = el('button', { class: 'btn btn-orange btn-block aksi-tempel', type: 'button', text: 'Simpan handover', onclick: function () {
      btn.disabled = true;
      api('hoSave', { tanggal: tgl.value, shift: shift, isi: isi.value, foto: fotos }).then(function () {
        toast('Handover tersimpan & dikirim ke tim'); fotos = []; isi.value = ''; thumbs.replaceChildren(); status.textContent = ''; btn.disabled = false; loadList();
      }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
    } });
    formCard.append(el('h3', { text: 'Tulis handover' }),
      el('div', { class: 'field' }, el('label', { text: 'Shift' }), segmented(HO_SHIFT.map(function (x) { return [x, x]; }), shift, function (x) { shift = x; })),
      el('div', { class: 'field' }, el('label', { for: 'ho-t', text: 'Tanggal' }), tgl),
      drop, thumbs, status,
      el('div', { class: 'field', style: 'margin-top:12px' }, el('label', { for: 'ho-i', text: 'Isi handover' }), isi),
      btn);
    function loadList() {
      api('hoList').then(function (items) {
        list.replaceChildren(el('h3', { text: 'Handover terakhir' }), items.length ? el('div', { class: 'ho-list' }, items.map(function (h) {
          return el('details', { class: 'art ho-item' }, el('summary', null, el('div', { class: 'art-main' },
            el('div', { class: 'art-top' }, el('b', { text: h.shift }), el('span', { class: 'tag', text: dShort(h.tanggal) })),
            el('div', { class: 'muted art-meta', text: h.nama + ' · ' + fTime(h.waktu) + (h.foto.length ? ' · ' + h.foto.length + ' foto' : '') }),
            el('div', { class: 'ho-prev', text: h.isi.slice(0, 120) + (h.isi.length > 120 ? '…' : '') }))),
            el('div', { class: 'art-det' }, el('div', { class: 'peng-isi', text: h.isi || '(tanpa teks)' }),
              el('small', { class: 'muted', style: 'display:block;margin-top:8px', text: h.pembaca && h.pembaca.length ? 'Dibaca: ' + h.pembaca.join(', ') : 'Belum ada yang menandai sudah baca' }),
              h.foto.length ? el('div', { class: 'ho-thumbs' }, h.foto.map(function (id) {
                return el('a', { class: 'ho-thumb', href: 'https://drive.google.com/file/d/' + id + '/view', target: '_blank', rel: 'noopener' }, el('img', { src: 'https://drive.google.com/thumbnail?id=' + id + '&sz=w600', alt: 'Foto handover', loading: 'lazy' }));
              })) : null));
        })) : el('div', { class: 'empty', text: 'Belum ada handover' }));
      }).catch(function (e) { list.replaceChildren(errBox(e)); });
    }
    loadList();
  }

  /* ---------- Rekap kepatuhan video per RA ---------- */
  function dokRaTxt(r) {
    var o = r.OPENING, c = r.CLOSING, P = [];
    if (o.tugas) P.push('opening ' + o.tepat + '/' + o.tugas + ' tepat' + (o.telat ? ', ' + o.telat + ' telat' : '') + (o.kosong ? ', ' + o.kosong + ' tidak ada' : ''));
    if (c.tugas) P.push('closing ' + c.tepat + '/' + c.tugas + ' tepat' + (c.telat ? ', ' + c.telat + ' telat' : '') + (c.kosong ? ', ' + c.kosong + ' tidak ada' : ''));
    return P.join(' · ') || 'tidak ada tugas';
  }
  function dokRaRows(list) {
    return [['Nama', 'Tugas opening', 'Opening tepat', 'Opening telat', 'Opening tidak ada', 'Tugas closing', 'Closing tepat', 'Closing telat', 'Closing tidak ada']].concat(list.map(function (r) {
      return [r.nama, r.OPENING.tugas, r.OPENING.tepat, r.OPENING.telat, r.OPENING.kosong, r.CLOSING.tugas, r.CLOSING.tepat, r.CLOSING.telat, r.CLOSING.kosong];
    }));
  }
  function dokRaCard(list, title, extra) {
    function cell(x) {
      if (!x.tugas) return el('td', { class: 'r muted', text: '—' });
      var pct = x.tepat / x.tugas;
      return el('td', { class: 'r' }, el('b', { class: 'num ' + (pct >= 0.999 ? 'c-good' : pct >= 0.7 ? '' : 'c-bad'), text: x.tepat + '/' + x.tugas }),
        x.telat || x.kosong ? el('small', { class: 'muted', style: 'display:block;font-size:11px', text: (x.telat ? x.telat + ' telat' : '') + (x.telat && x.kosong ? ' · ' : '') + (x.kosong ? x.kosong + ' kosong' : '') }) : null);
    }
    return el('div', { class: 'card section' }, el('div', { class: 'card-head' }, el('h3', { text: title }), extra || null),
      el('p', { class: 'sub', text: 'Tepat = video ada sebelum jam batas. Shift pagi bertugas opening, shift siang closing.' }),
      list.length ? el('div', { class: 't-wrap' }, el('table', { class: 't t-sm' },
        el('thead', null, el('tr', null, el('th', { text: 'RA' }), el('th', { class: 'r', text: 'Opening' }), el('th', { class: 'r', text: 'Closing' }))),
        el('tbody', null, list.map(function (r) { return el('tr', null, el('td', { text: titleCase(r.nama) }), cell(r.OPENING), cell(r.CLOSING)); })))) : el('div', { class: 'empty', text: 'Belum ada data jadwal untuk periode ini' }));
  }
  function dokRekapBulan(bulan) {
    var box = el('div', null, el('div', { class: 'card section' }, el('div', { class: 'skel', style: 'min-height:60px' })));
    api('dokRekap', { bulan: bulan }).then(function (d) {
      var dl = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { xlsxDownload('Kepatuhan video ' + CFG.STORE + ' ' + d.bulan, [{ name: 'Video per RA', rows: dokRaRows(d.list) }]); } }, icon('download'), 'Excel');
      box.replaceChildren(dokRaCard(d.list, 'Kepatuhan video · ' + BULAN[Number(d.bulan.slice(5)) - 1] + ' ' + d.bulan.slice(0, 4), dl));
    }).catch(function (e) { box.replaceChildren(errBox(e)); });
    return box;
  }

  /* ---------- Handover di Beranda ---------- */
  function hoBeranda() {
    var box = el('div');
    apiSwr('hoList').then(function (items) {
      var me = S.user && S.user.username, kemarin = addDays(todayJkt(), -1);
      var h = items.filter(function (x) { return x.tanggal >= kemarin && x.username !== me; })[0];
      if (!h) { box.replaceChildren(); return; }
      var btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Sudah saya baca', onclick: function (e) {
        e.preventDefault(); btn.disabled = true;
        api('hoBaca', { id: h.id }).then(function () { h.dibaca = true; draw(); loadNotif(true); toast('Handover ditandai sudah dibaca'); }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
      } });
      function draw() {
        box.replaceChildren(el('div', { class: 'card ho-home section' + (h.dibaca ? ' read' : '') },
          el('div', { class: 'card-head' }, el('div', null, el('h3', null, icon('clip'), ' Handover ', el('span', { class: 'tag', text: h.shift })),
            el('p', { class: 'muted', style: 'margin:2px 0 0;font-size:12.5px', text: h.nama + ' · ' + fTime(h.waktu) + (h.pembaca.length ? ' · dibaca ' + h.pembaca.length + ' orang' : '') })),
            h.dibaca ? el('span', { class: 'tag tag-good', text: '✓ sudah baca' }) : btn),
          el('div', { class: 'peng-isi' + (h.dibaca ? ' clamp' : ''), text: h.isi || '(lihat foto)' }),
          el('a', { class: 'duty-link', href: '#/handover', style: 'margin-top:8px;display:inline-flex' }, 'Semua handover', icon('arrow'))));
      }
      draw();
    }).catch(function () {});
    return box;
  }

  /* ---------- Papan apresiasi ---------- */
  function apItem(x, onDel) {
    var me = S.user && S.user.username;
    return el('div', { class: 'ap-item' },
      el('div', { class: 'ap-ic' }, icon('star')),
      el('div', { class: 'ap-b' },
        el('div', { class: 'ap-who' }, el('b', { text: x.nama }), ' → ', el('b', { text: x.untukNama })),
        el('p', { text: x.isi }),
        el('small', { class: 'muted', text: fTime(x.waktu) })),
      onDel && (x.username === me || isAdmin()) ? el('button', { class: 'link-btn', type: 'button', text: 'Hapus', onclick: function () { onDel(x); } }) : null);
  }
  function apBeranda() {
    var box = el('div');
    apiSwr('apList').then(function (list) {
      var d7 = addDays(todayJkt(), -7);
      var baru = list.filter(function (x) { return x.waktu.slice(0, 10) >= d7; }).slice(0, 3);
      box.replaceChildren(el('div', { class: 'card section ap-home' },
        el('div', { class: 'card-head' }, el('h3', { text: '⭐ Apresiasi tim' }), el('a', { class: 'duty-link', href: '#/apresiasi' }, baru.length ? 'Lihat & tulis' : 'Tulis apresiasi', icon('arrow'))),
        baru.length ? el('div', { class: 'ap-list' }, baru.map(function (x) { return apItem(x); })) : el('p', { class: 'muted', style: 'margin:6px 0 0', text: 'Belum ada apresiasi minggu ini. Jadilah yang pertama berterima kasih ke rekan!' })));
    }).catch(function () {});
    return box;
  }
  function viewApresiasi(v) {
    pageHead(v, 'Apresiasi', 'Ucapan terima kasih terbuka untuk rekan. Tampil di Beranda selama seminggu.');
    var form = el('div', { class: 'card' }), list = el('div', { class: 'card section' }, el('div', { class: 'skel', style: 'min-height:80px' }));
    v.append(el('div', { class: 'grid grid-up' }, form, list));
    api('fbTujuan').then(function (users) {
      var untuk = el('select', { id: 'ap-u' }, el('option', { value: 'tim', text: 'Seluruh tim' }), users.map(function (u) { return el('option', { value: u.username, text: u.nama }); }));
      var isi = el('textarea', { id: 'ap-i', class: 'brief-fokus', rows: 4, maxlength: 500, placeholder: 'Contoh: Terima kasih sudah bantu rapikan gudang kemarin, jadi cepat selesai 🙏' });
      var btn = el('button', { class: 'btn btn-orange btn-block', type: 'button', text: 'Kirim apresiasi', onclick: function () {
        btn.disabled = true;
        api('apKirim', { untuk: untuk.value, isi: isi.value }).then(function () { toast('Apresiasi terkirim ⭐'); isi.value = ''; btn.disabled = false; load(); })
          .catch(function (err) { btn.disabled = false; toast(err.message, true); });
      } });
      form.replaceChildren(el('h3', { text: 'Tulis apresiasi' }),
        el('div', { class: 'field' }, el('label', { for: 'ap-u', text: 'Untuk' }), untuk),
        el('div', { class: 'field' }, el('label', { for: 'ap-i', text: 'Pesan' }), isi),
        el('p', { class: 'muted', style: 'font-size:12.5px;margin:0 0 12px', text: 'Namamu ikut tampil. Untuk kritik atau saran tanpa nama, pakai menu Feedback Anonim.' }), btn);
    }).catch(function (e) { form.replaceChildren(errBox(e)); });
    function load() {
      api('apList').then(function (items) {
        list.replaceChildren(el('h3', { text: 'Apresiasi terbaru' }), items.length ? el('div', { class: 'ap-list' }, items.map(function (x) {
          return apItem(x, function (it) { api('apHapus', { id: it.id }).then(function () { toast('Dihapus'); load(); }).catch(function (err) { toast(err.message, true); }); });
        })) : el('div', { class: 'empty', text: 'Belum ada apresiasi' }));
      }).catch(function (e) { list.replaceChildren(errBox(e)); });
    }
    load();
  }

  /* ---------- Feedback anonim ---------- */
  var FB_HINT = {
    apresiasi: 'Yang sudah bagus dari kamu: …\nDampaknya buat tim/toko: …',
    saran: 'Yang saya perhatikan: …\nAkan lebih baik kalau: …'
  };
  function viewFeedback(v) {
    pageHead(v, 'Feedback Anonim', 'Saran & apresiasi tanpa nama. Pesan dikumpulkan lalu dikirim serentak tiap jam 08.00.');
    var form = el('div', { class: 'card' }), inbox = el('div', { class: 'card section' }, el('div', { class: 'skel', style: 'min-height:80px' }));
    var adminBox = el('div');
    v.append(el('div', { class: 'grid grid-up' }, form, inbox), adminBox);
    var jenis = 'saran';
    api('fbTujuan').then(function (users) {
      var untuk = el('select', { id: 'fb-u' }, el('option', { value: '', text: '— pilih —' }), el('option', { value: 'toko', text: 'Untuk toko (masukan umum ke pengelola)' }), users.map(function (u) { return el('option', { value: u.username, text: u.nama }); }));
      var isi = el('textarea', { id: 'fb-i', class: 'brief-fokus', rows: 6, maxlength: 1500, placeholder: FB_HINT[jenis] });
      var btn = el('button', { class: 'btn btn-orange btn-block', type: 'button', text: 'Kirim tanpa nama', onclick: function () {
        if (!untuk.value) { toast('Pilih penerima dulu', true); return; }
        btn.disabled = true;
        api('fbKirim', { untuk: untuk.value, jenis: jenis, isi: isi.value }).then(function (r) {
          isi.value = ''; btn.disabled = false;
          toast('Terkirim. Sampai ke penerima ' + (r.kirim === todayJkt() ? 'hari ini' : 'besok') + ' jam 08.00');
        }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
      } });
      form.replaceChildren(el('h3', { text: 'Kirim feedback' }),
        el('div', { class: 'fb-safe' }, icon('shield'), el('span', { text: 'Namamu tidak disimpan di mana pun, termasuk oleh admin. Maksimal 3 feedback per hari.' })),
        el('div', { class: 'field' }, el('label', { text: 'Jenis' }), segmented([['saran', '💡 Saran perbaikan'], ['apresiasi', '👍 Apresiasi']], jenis, function (x) { jenis = x; isi.placeholder = FB_HINT[x]; })),
        el('div', { class: 'field' }, el('label', { for: 'fb-u', text: 'Untuk' }), untuk),
        el('div', { class: 'field' }, el('label', { for: 'fb-i', text: 'Pesan' }), isi),
        el('p', { class: 'muted', style: 'font-size:12.5px;margin:0 0 12px', text: 'Tulis perilakunya, bukan orangnya. Hindari detail yang membuat kamu mudah ditebak.' }), btn);
    }).catch(function (e) { form.replaceChildren(errBox(e)); });
    function load() {
      api('fbMasuk').then(function (d) {
        inbox.replaceChildren(el('h3', { text: 'Feedback untukmu' }), d.list.length ? el('div', { class: 'fb-list' }, d.list.map(function (x) {
          var lap = el('button', { class: 'link-btn', type: 'button', text: x.dilaporkan ? 'Sudah dilaporkan' : 'Laporkan', disabled: x.dilaporkan, onclick: function () {
            var alasan = window.prompt('Kenapa dilaporkan? (mis. kasar, menyerang pribadi)');
            if (alasan == null) return;
            lap.disabled = true;
            api('fbLapor', { id: x.id, alasan: alasan }).then(function () { lap.textContent = 'Sudah dilaporkan'; toast('Dilaporkan ke admin'); }).catch(function (err) { lap.disabled = false; toast(err.message, true); });
          } });
          return el('div', { class: 'fb-item ' + x.jenis + (x.dibaca ? '' : ' unread') },
            el('div', { class: 'fb-top' }, el('span', { class: 'tag ' + (x.jenis === 'apresiasi' ? 'tag-good' : 'tag-warn'), text: x.jenis === 'apresiasi' ? '👍 Apresiasi' : '💡 Saran' }),
              x.untuk === 'toko' ? el('span', { class: 'tag', text: 'Untuk toko' }) : null, el('small', { class: 'muted', text: dShort(x.kirim) })),
            el('div', { class: 'peng-isi', text: x.isi }), el('div', { style: 'text-align:right' }, lap));
        })) : el('div', { class: 'empty', text: 'Belum ada feedback untukmu' }));
        loadNotif(true);
        if (d.ringkas) {
          var r = d.ringkas;
          adminBox.replaceChildren(el('div', { class: 'card section' }, el('h3', { text: 'Ringkasan 30 hari (admin)' }),
            el('p', { class: 'sub', text: 'Isi feedback antar rekan tidak bisa dibaca admin, kecuali yang dilaporkan.' }),
            el('div', { class: 'insights' },
              el('div', { class: 'insight good' }, el('span', { text: 'Apresiasi' }), el('b', { text: r.apresiasi })),
              el('div', { class: 'insight warn' }, el('span', { text: 'Saran' }), el('b', { text: r.saran })),
              el('div', { class: 'insight' }, el('span', { text: 'Antar rekan' }), el('b', { text: r.antarRekan })),
              el('div', { class: 'insight' }, el('span', { text: 'Menunggu dikirim' }), el('b', { text: r.menunggu }))),
            d.laporan.length ? el('div', { style: 'margin-top:14px' }, el('h3', { text: 'Dilaporkan' }), d.laporan.map(function (x) {
              return el('div', { class: 'fb-item saran' }, el('div', { class: 'fb-top' }, el('span', { class: 'tag tag-bad', text: 'Dilaporkan' }), el('small', { class: 'muted', text: 'untuk ' + x.untuk + ' · ' + dShort(x.kirim) })),
                el('div', { class: 'peng-isi', text: x.isi }), x.alasan ? el('small', { class: 'muted', text: 'Alasan: ' + x.alasan }) : null);
            })) : null));
        }
      }).catch(function (e) { inbox.replaceChildren(errBox(e)); });
    }
    load();
  }

  /* ---------- Monitoring OmniChannel ---------- */
  function viewOmni(v) {
    pageHead(v, 'OmniChannel', 'Endless Aisle, Eigerindo Voucher, Tax Invoice & EASAP · actual = gross sales bulan berjalan.');
    var tools = el('div', { class: 'toolbar2' }), body = el('div', null, skel(2));
    v.append(tools, body);
    var bulan = S.omBulan || '';
    function load() { swrPromise('omni', { bulan: bulan }).then(function (d) { bulan = d.bulan; S.omBulan = bulan; draw(d); }).catch(function (e) { body.replaceChildren(errBox(e)); }); }
    function draw(d) {
      tools.replaceChildren(monthSel(d.bulanTersedia, bulan, function (m) { bulan = m; load(); }));
      var tA = 0, tT = 0;
      d.jenis.forEach(function (j) { tA += j.actual; tT += j.target; });
      function card(label, a, t) {
        var ach = t ? a / t : null;
        return el('div', { class: 'insight ' + (t ? (ach >= 1 ? 'good' : ach < 0.5 ? 'bad' : 'warn') : '') },
          el('span', { text: label }), el('b', { text: t ? fPct(ach) : fRpShort(a) }),
          el('small', { text: t ? fRpShort(a) + ' dari target ' + fRpShort(t) + (a < t ? ' · kurang ' + fRpShort(t - a) : '') : 'actual Rp ' + fRp(a) + ' · target belum diisi' }));
      }
      var cards = el('div', { class: 'insights' }, d.jenis.map(function (j) { return card(j.label, j.actual, j.target); }).concat([card('TOTAL', tA, tT)]));
      var adm = null;
      if (d.admin) {
        var vals = {};
        d.jenis.forEach(function (j) { vals[j.id] = j.manual ? j.target : 0; });
        var btn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan target', onclick: function () {
          btn.disabled = true;
          api('omniTargetSet', { bulan: bulan, list: vals }).then(function () { toast('Target OmniChannel disimpan'); load(); }).catch(function (err) { btn.disabled = false; toast(err.message, true); });
        } });
        adm = el('details', { class: 'card section' }, el('summary', { style: 'cursor:pointer;font-weight:700', text: 'Ubah target manual ' + bulanLabel(bulan) + ' (admin)' }),
          el('p', { class: 'sub', style: 'margin-top:8px', text: 'Kosongkan (0) agar memakai target otomatis dari persentase target bulanan. Isi angka hanya bila HO memberi target berbeda.' }),
          el('div', { class: 'grid grid-2', style: 'margin-top:12px' }, d.jenis.map(function (j) {
            return el('div', { class: 'field' }, el('label', { for: 'om-' + j.id, text: j.label }), rpInput('om-' + j.id, vals[j.id], function (n) { vals[j.id] = n; }));
          })), btn);
      }
      var trx = el('div', { class: 'card section' }, el('div', { class: 'card-head' }, el('h3', { text: 'Transaksi ' + bulanLabel(bulan) }),
        dlBtn(function () { xlsxDownload('OmniChannel ' + CFG.STORE + ' ' + bulan, [{ name: 'Ringkasan', rows: [['Jenis', 'Target', 'Actual', '% Ach']].concat(d.jenis.map(function (j) { return [j.label, j.target, j.actual, j.target ? Math.round(j.actual / j.target * 1000) / 10 : '']; })) },
          { name: 'Transaksi', rows: [['Tanggal', 'Invoice', 'Jenis', 'Sales person', 'Barang', 'Qty', 'Gross']].concat(d.trx) }]); })),
        d.trx.length ? el('div', { class: 't-wrap' }, el('table', { class: 't t-sm' },
          el('thead', null, el('tr', null, ['Tanggal', 'Jenis', 'Barang', 'RA', 'Gross'].map(function (h, i) { return el('th', { class: i === 4 ? 'r' : '', text: h }); }))),
          el('tbody', null, d.trx.slice(0, 80).map(function (r) {
            return el('tr', null, el('td', { text: dShort(r[0]).replace(/ \d{4}$/, '') }), el('td', { text: r[2] }), el('td', { text: titleCase(r[4]) }), el('td', { text: titleCase(String(r[3]).split(' ')[0]) }), el('td', { class: 'r num', text: fRpShort(r[6]) }));
          })))) : el('div', { class: 'empty', text: 'Belum ada transaksi OmniChannel bulan ini' }));
      var tInfo = el('p', { class: 'note', text: 'Target otomatis = target bulanan ' + (d.targetBulan ? 'Rp ' + fRp(d.targetBulan) : '(belum ada)') + ' × persentase: ' + d.jenis.map(function (j) { return j.label + ' ' + String(j.pct * 100).replace('.', ',') + '%' + (j.manual ? ' (diubah manual)' : ''); }).join(' · ') + '.' });
      body.replaceChildren(cards, tInfo, el('p', { class: 'note', text: 'Endless Aisle = jenis transaksi Endless Aisle · Eigerindo Voucher = Category Lv.4 VOUCHER · Tax Invoice = jenis transaksi B2B2G · EASAP = jenis transaksi Tour & Travel. Data sampai ' + dShort(d.dataSampai) + '.' }), adm, trx);
    }
    load();
  }

  /* ---------- Kesehatan data (admin) ---------- */
  function viewKesehatan(v) {
    pageHead(v, 'Kesehatan Data', 'Cek cepat: data sudah terbaru, otomatisasi berjalan, dan siapa yang sudah mengaktifkan notifikasi HP.');
    var body = el('div', null, skel(3));
    v.append(body);
    function load() {
      body.replaceChildren(skel(3));
      swrPromise('kesehatan').then(function (d) {
        var ST = { ok: ['ok', '✓', 'Baik'], warn: ['warn', '!', 'Perlu dicek'], bad: ['bad', '✕', 'Bermasalah'] };
        var cnt = { ok: 0, warn: 0, bad: 0 }; d.cek.forEach(function (c) { cnt[c.status]++; });
        var grup = []; d.cek.forEach(function (c) { if (grup.indexOf(c.grup) < 0) grup.push(c.grup); });
        var belum = d.tim.filter(function (t) { return !t.perangkat; });
        body.replaceChildren(
          el('div', { class: 'insights' },
            el('div', { class: 'insight good' }, el('span', { text: 'Baik' }), el('b', { text: cnt.ok })),
            el('div', { class: 'insight warn' }, el('span', { text: 'Perlu dicek' }), el('b', { text: cnt.warn })),
            el('div', { class: 'insight ' + (cnt.bad ? 'bad' : '') }, el('span', { text: 'Bermasalah' }), el('b', { text: cnt.bad }))),
          grup.map(function (g) {
            return el('div', { class: 'card section' }, el('h3', { text: g }), el('div', { class: 'kh-list' }, d.cek.filter(function (c) { return c.grup === g; }).map(function (c) {
              var row = el(c.link ? 'a' : 'div', c.link ? { class: 'kh-row kh-' + c.status, href: c.link } : { class: 'kh-row kh-' + c.status },
                el('span', { class: 'kh-ic', text: ST[c.status][1], title: ST[c.status][2] }),
                el('div', { class: 'kh-main' }, el('b', { text: c.nama }), c.ket ? el('small', { text: c.ket }) : null),
                el('span', { class: 'kh-val', text: c.nilai }));
              return row;
            })));
          }),
          el('div', { class: 'card section' }, el('div', { class: 'card-head' }, el('h3', { text: 'Notifikasi HP tim' }), el('span', { class: 'tag ' + (belum.length ? 'tag-warn' : 'tag-good'), text: (d.tim.length - belum.length) + ' / ' + d.tim.length + ' aktif' })),
            el('p', { class: 'sub', text: 'Yang belum aktif: minta buka Menu → Akun → Aktifkan notifikasi (iPhone harus dari ikon di layar utama).' }),
            el('div', { class: 'kh-list' }, d.tim.map(function (t) {
              return el('div', { class: 'kh-row kh-' + (t.perangkat ? 'ok' : 'warn') }, el('span', { class: 'kh-ic', text: t.perangkat ? '✓' : '!' }),
                el('div', { class: 'kh-main' }, el('b', { text: t.nama }), el('small', { text: '@' + t.username })),
                el('span', { class: 'kh-val', text: t.perangkat ? t.perangkat + ' perangkat' : 'belum aktif' }));
            }))),
          el('div', { class: 'inline', style: 'gap:8px;margin-top:12px' }, el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Cek ulang', onclick: load }),
            el('span', { class: 'muted', style: 'font-size:12.5px', text: 'Dicek ' + fTime(d.waktu) })));
      }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    load();
  }

  /* ---------- Laporan mingguan ---------- */
  function weekList() {
    var t = todayJkt(), p = dParts(t), d = new Date(Date.UTC(p.y, p.m - 1, p.d));
    var dow = (d.getUTCDay() + 6) % 7; // Senin = 0
    var mon = addDays(t, -dow), out = [];
    out.push({ dari: mon, sampai: addDays(t, -1) < mon ? mon : addDays(t, -1), label: 'Minggu ini (sampai kemarin)' });
    for (var i = 1; i <= 10; i++) { var m = addDays(mon, -7 * i); out.push({ dari: m, sampai: addDays(m, 6), label: dShort(m).replace(/ \d{4}$/, '') + ' – ' + dShort(addDays(m, 6)) }); }
    return out;
  }
  function viewMingguan(v) {
    pageHead(v, 'Laporan Mingguan', 'Ringkasan satu minggu (Senin–Minggu) untuk dilaporkan ke atasan. Bisa diunduh Excel, dicetak/PDF, atau disalin ke WA.');
    var weeks = weekList(), wi = S.mgIdx == null ? 1 : S.mgIdx;
    var tools = el('div', { class: 'toolbar2 no-print' }), body = el('div', null, skel(3));
    v.append(tools, body);
    function load() {
      var w = weeks[wi];
      tools.replaceChildren(plainSel('Minggu', weeks.map(function (x, i) { return [String(i), x.label]; }), String(wi), function (x) { wi = Number(x); S.mgIdx = wi; load(); }), modeSeg(function () { load(); }));
      body.replaceChildren(skel(3));
      Promise.all([swrPromise('mingguan', { dari: w.dari, sampai: w.sampai }), loadMaster().catch(function () { return null; }), loadBin().catch(function () { return null; })])
        .then(function (x) { draw(x[0], x[1], x[2]); }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function draw(d, M, B) {
      var K = S.mode === 'netto' ? 'netto' : 'bruto', col = K === 'netto' ? 4 : 3, rcol = K === 'netto' ? 2 : 1;
      var sales = d.hari.reduce(function (s, h) { return s + h[K]; }, 0);
      var target = d.hari.reduce(function (s, h) { return s + (h.target || 0); }, 0);
      var trx = d.hari.reduce(function (s, h) { return s + h.trx; }, 0), qty = d.hari.reduce(function (s, h) { return s + h.qty; }, 0);
      var trf = 0, trxT = 0; d.hari.forEach(function (h) { if (h.traffic) { trf += h.traffic; trxT += h.trx; } });
      var cr = trf ? trxT / trf : null;
      var naS = 0;
      if (M && M.info) d.varian.forEach(function (x) { var a = M.of(x[0]); var n = a && a.dibuat ? daysAgo(a.dibuat, M.today) : null; if (n != null && n >= 0 && n <= M.naHari) naS += x[col]; });
      var R = B && B.rows.length ? displayCalc(B) : null;
      var basket = d.kpi[K === 'netto' ? 'basketN' : 'basketB'];
      var lengkapData = d.dataSampai >= d.sampai;
      var rows = [
        ['Sales (' + (K === 'netto' ? 'netto' : 'bruto') + ')', fRpShort(sales), target ? 'target ' + fRpShort(target) + ' · ach ' + fPct(sales / target) : '—'],
        ['Transaksi', fNum(trx), fNum(trx / d.hari.length) + ' per hari'],
        ['UPT', fDec(d.kpi.upt), 'tanpa pembelian partai (' + d.kpi.partai + ' struk)'],
        ['Basket size', rbTxt(basket), ''],
        ['CR (traffic SOH)', cr != null ? fPct(cr) : '—', trf ? 'traffic ' + fNum(trf) : 'traffic belum tercatat'],
        ['Kontribusi NEW', M && M.info ? fPct(sales ? naS / sales : 0) : '—', M && M.info ? fRpShort(naS) : 'master belum dimuat'],
        ['Display (saat ini)', R ? fPct(R.pctG) + ' generic · ' + fPct(R.pctV) + ' varian' : '—', 'target 95%'],
        ['Selisih kas', d.kas.selisih ? d.kas.selisih + '× selisih' : 'tidak ada', d.kas.hitung + ' BAP · kurang ' + fRpShort(d.kas.kurang) + ' · lebih ' + fRpShort(d.kas.lebih)],
        ['Dokumentasi video', d.dok ? d.dok.lengkap + ' / ' + d.dok.hari + ' hari lengkap' : '—', 'opening & closing']
      ];
      function waText() {
        var L = ['📈 LAPORAN MINGGUAN ' + CFG.STORE + ' · EIGER ' + CFG.STORE_NAME, dShort(d.dari) + ' – ' + dShort(d.sampai), ''];
        rows.forEach(function (r) { L.push(r[0] + ' : ' + r[1] + (r[2] ? ' (' + r[2] + ')' : '')); });
        L.push('', '🔥 Top 5 produk:');
        d.varian.slice().sort(function (a, b) { return b[col] - a[col]; }).slice(0, 5).forEach(function (x, i) { L.push((i + 1) + '. ' + titleCase(x[1]) + ' · ' + fRpShort(x[col])); });
        L.push('', '👥 RA:');
        d.ra.slice().sort(function (a, b) { return b[rcol] - a[rcol]; }).forEach(function (r) { L.push('• ' + titleCase(r[0]) + ' ' + fRpShort(r[rcol]) + ' (' + r[4] + ' trx)'); });
        if (d.dokRA && d.dokRA.length) {
          L.push('', '🎥 Video opening/closing:');
          d.dokRA.forEach(function (r) { L.push('• ' + titleCase(r.nama) + ' · ' + dokRaTxt(r)); });
        }
        return L.join('\n');
      }
      function excel() {
        xlsxDownload('Laporan mingguan ' + CFG.STORE + ' ' + d.dari + ' sd ' + d.sampai, [
          { name: 'Ringkasan', rows: [['Indikator', 'Nilai', 'Keterangan']].concat(rows) },
          { name: 'Harian', rows: [['Tanggal', 'Hari', 'Bruto', 'Netto', 'Qty', 'Transaksi', 'Target', 'Ach %', 'Traffic', 'CR %']].concat(d.hari.map(function (h) {
            return [h.tanggal, dDayName(h.tanggal), h.bruto, h.netto, h.qty, h.trx, h.target || '', h.target ? Math.round(h[K] / h.target * 1000) / 10 : '', h.traffic || '', h.traffic ? Math.round(h.trx / h.traffic * 1000) / 10 : ''];
          })) },
          { name: 'Produk', rows: [['Varian', 'Nama', 'Qty', 'Bruto', 'Netto']].concat(d.varian) },
          { name: 'RA', rows: [['Nama', 'Bruto', 'Netto', 'Qty', 'Transaksi']].concat(d.ra) },
          { name: 'Selisih kas', rows: [['Tanggal', 'Nama', 'Pengecekan', 'Selisih', 'Catatan']].concat(d.kas.list) },
          { name: 'Video per RA', rows: dokRaRows(d.dokRA || []) }]);
      }
      var hmax = Math.max.apply(null, d.hari.map(function (h) { return Math.max(h[K], h.target || 0); }).concat([1]));
      body.replaceChildren(
        el('div', { class: 'print-head' }, el('h2', { text: 'Laporan Mingguan · ' + CFG.STORE + ' EIGER ' + CFG.STORE_NAME }), el('p', { text: dLong(d.dari) + ' – ' + dLong(d.sampai) + ' · ' + (K === 'netto' ? 'Netto' : 'Bruto') })),
        !lengkapData ? el('div', { class: 'err-box warn-box' }, 'Data DSR baru sampai ' + dShort(d.dataSampai) + ', minggu ini belum lengkap.') : null,
        el('div', { class: 'wa-actions no-print', style: 'margin:0 0 14px' },
          dlBtn(excel), el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { window.print(); } }, icon('file'), 'Cetak / PDF'),
          el('button', { class: 'btn btn-wa btn-sm', type: 'button', onclick: function () { var t = waText(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Teks laporan disalin'); }, function () { toast('Gagal menyalin', true); }); } }, icon('whatsapp'), 'Salin teks WA')),
        el('div', { class: 'insights' },
          el('div', { class: 'insight ' + (target && sales >= target ? 'good' : 'warn') }, el('span', { text: 'Sales minggu ini' }), el('b', { text: fRpShort(sales) }), el('small', { text: target ? fPct(sales / target) + ' dari target ' + fRpShort(target) : 'target belum ada' })),
          el('div', { class: 'insight' }, el('span', { text: 'Transaksi · UPT' }), el('b', { text: fNum(trx) + ' · ' + fDec(d.kpi.upt) }), el('small', { text: 'basket ' + rbTxt(basket) })),
          el('div', { class: 'insight' }, el('span', { text: 'CR' }), el('b', { text: cr != null ? fPct(cr) : '—' }), el('small', { text: trf ? 'traffic ' + fNum(trf) : 'traffic belum tercatat' }))),
        el('div', { class: 'card section' }, el('h3', { text: 'Ringkasan' }),
          el('div', { class: 'wk-sum' }, rows.map(function (r) { return el('div', { class: 'wk-row' }, el('div', null, el('span', { text: r[0] }), r[2] ? el('small', { text: r[2] }) : null), el('b', { text: r[1] })); }))),
        el('div', { class: 'card section' }, el('h3', { text: 'Per hari' }),
          el('div', { class: 'wk-bars' }, d.hari.map(function (h) {
            var ok = h.target && h[K] >= h.target;
            return el('div', { class: 'wk-day' }, el('div', { class: 'wk-col' }, el('i', { class: ok ? 'ok' : '', style: 'height:' + Math.round(h[K] / hmax * 100) + '%' }), h.target ? el('em', { style: 'bottom:' + Math.round(h.target / hmax * 100) + '%' }) : null),
              el('b', { text: dDayName(h.tanggal) }), el('small', { text: fRpShort(h[K]).replace('Rp ', '') }));
          })),
          el('div', { class: 't-wrap' }, el('table', { class: 't t-sm' },
            el('thead', null, el('tr', null, ['Tanggal', 'Sales', 'Target', 'Ach', 'Trx', 'UPT', 'CR'].map(function (h, i) { return el('th', { class: i ? 'r' : '', text: h }); }))),
            el('tbody', null, d.hari.map(function (h) {
              return el('tr', null, el('td', { text: dDayName(h.tanggal) + ', ' + dShort(h.tanggal).replace(/ \d{4}$/, '') }), el('td', { class: 'r num', text: fRpShort(h[K]) }), el('td', { class: 'r num', text: h.target ? fRpShort(h.target) : '—' }),
                el('td', { class: 'r num ' + (h.target ? (h[K] >= h.target ? 'c-good' : 'c-bad') : ''), text: h.target ? fPct(h[K] / h.target) : '—' }), el('td', { class: 'r num', text: h.trx }),
                el('td', { class: 'r num', text: fDec(h.trx ? h.qty / h.trx : null) }), el('td', { class: 'r num', text: h.traffic ? fPct(h.trx / h.traffic) : '—' }));
            }))))),
        el('div', { class: 'grid grid-2 section' },
          el('div', { class: 'card' }, el('h3', { text: 'Produk terlaris' }), el('ol', { class: 'prod-list' }, d.varian.slice().sort(function (a, b) { return b[col] - a[col]; }).slice(0, 10).map(function (x, i) {
            return el('li', null, el('span', { class: 'rank' + (i < 3 ? ' top' : ''), text: i + 1 }), el('div', { class: 'ra-main' }, el('div', { class: 'ra-top' }, el('b', { class: 'prod-name', text: titleCase(x[1]) }), el('b', { class: 'num', text: fRpShort(x[col]) })), el('div', { class: 'muted', style: 'font-size:12.5px', text: fNum(x[2]) + ' pcs' })));
          }))),
          el('div', { class: 'card' }, el('h3', { text: 'RA' }), d.raDilebur && d.raDilebur.ra ? el('p', { class: 'note', style: 'margin:2px 0 6px', text: 'Termasuk sales dilebur ' + fRpShort(K === 'netto' ? d.raDilebur.n : d.raDilebur.b) + ' dibagi rata ke ' + d.raDilebur.ra + ' RA (cara HO).' }) : null, el('ol', { class: 'prod-list' }, d.ra.slice().sort(function (a, b) { return b[rcol] - a[rcol]; }).map(function (r, i) {
            return el('li', null, el('span', { class: 'rank' + (i < 3 ? ' top' : ''), text: i + 1 }), el('div', { class: 'ra-main' }, el('div', { class: 'ra-top' }, el('b', { text: titleCase(r[0]) }), el('b', { class: 'num', text: fRpShort(r[rcol]) })), el('div', { class: 'muted', style: 'font-size:12.5px', text: r[4] + ' trx · UPT ' + fDec(r[4] ? r[3] / r[4] : null) })));
          })))),
        d.dokRA && d.dokRA.length ? dokRaCard(d.dokRA, 'Kepatuhan video per RA') : null,
        d.kas.list.length ? el('div', { class: 'card section' }, el('h3', { text: 'Selisih kas minggu ini' }), el('ul', { class: 'calc' }, d.kas.list.map(function (k) { return el('li', null, el('span', { text: dShort(k[0]) + ' · ' + k[1] + ' · ' + k[2] + (k[4] ? ' · ' + k[4] : '') }), el('b', { class: 'num ' + (k[3] < 0 ? 'c-bad' : 'c-good'), text: (k[3] > 0 ? '+' : '') + nf.format(k[3]) })); }))) : null);
    }
    load();
  }

  /* ---------- Target bulanan toko (manual bila Jateng 01 belum ada) ---------- */
  function targetTokoAdmin() {
    var JUDUL = 'Target bulanan toko';
    var box = el('div', { class: 'card section' }, el('h3', { text: JUDUL }), el('div', { class: 'skel', style: 'margin-top:10px;min-height:60px' }));
    var bulan = todayJkt().slice(0, 7);
    function blnTxt(b) { return BULAN[Number(b.slice(5, 7)) - 1] + ' ' + b.slice(0, 4); }
    function sumberTxt(x) { return x === 'manual' ? 'Manual (tetap)' : x === 'manual (sementara)' ? 'Manual sementara' : x || '—'; }
    function load() {
      box.style.opacity = .6;
      api('targetToko', { bulan: bulan }).then(function (d) {
        box.style.opacity = 1;
        var nilai = d.target || 0, mode = d.sumber === 'manual' ? 'tetap' : 'sementara';
        var adaJateng = d.sumber === 'Target Jateng 01';
        var status;
        if (adaJateng) status = el('div', { class: 'insight good' }, el('span', { text: 'Dari sheet Target Jateng 01' }), el('b', { text: 'Rp ' + fRp(d.target) }), el('small', { text: 'Sudah tersedia, tidak perlu diisi manual.' }));
        else if (d.target) status = el('div', { class: 'insight' }, el('span', { text: sumberTxt(d.sumber) }), el('b', { text: 'Rp ' + fRp(d.target) }),
          el('small', { text: (d.sumber === 'manual (sementara)' ? 'Akan diganti otomatis begitu target ' + blnTxt(bulan) + ' terbit di Jateng 01.' : 'Tidak ditimpa Jateng 01.') + (d.diperbarui ? ' Diubah ' + d.diperbarui + '.' : '') }));
        else status = el('div', { class: 'insight warn' }, el('span', { text: 'Belum ada target' }), el('b', { text: blnTxt(bulan) }),
          el('small', { text: 'Sheet Target Jateng 01 ' + (d.jatengBulan ? 'masih berisi ' + blnTxt(d.jatengBulan) : 'belum bisa dibaca') + '. Isi manual di bawah supaya achievement bisa dihitung.' }));
        var inp = rpInput('tg-toko', nilai, function (n) { nilai = n; });
        var pilih = el('div', { role: 'radiogroup', 'aria-label': 'Jenis target manual', style: 'margin:10px 0' }, [['sementara', 'Sementara — ganti otomatis bila Jateng 01 terbit'], ['tetap', 'Tetap — jangan ditimpa Jateng 01']].map(function (o) {
          var lb = el('label', { class: 'chk', style: 'display:flex;gap:8px;align-items:flex-start;margin:6px 0' },
            el('input', { type: 'radio', name: 'tg-mode', value: o[0], checked: mode === o[0], onchange: function () { mode = o[0]; } }), el('span', { text: o[1] }));
          return lb;
        }));
        var save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan target', onclick: function () {
          if (!nilai) { toast('Isi angka target dulu', true); return; }
          if (adaJateng && !confirm('Target Jateng 01 untuk ' + blnTxt(bulan) + ' sudah ada (Rp ' + fRp(d.target) + '). Ganti dengan angka manual?')) return;
          save.disabled = true;
          api('targetTokoSet', { bulan: bulan, target: nilai, mode: mode }).then(function (r) {
            S.mon = null; toast('Target ' + blnTxt(bulan) + ' disimpan' + (r.bobotDibuat ? ' · bobot harian sementara dibuat' : '')); load();
          }).catch(function (err) { save.disabled = false; toast(err.message, true); });
        } });
        var hapus = d.target && !adaJateng ? el('button', { class: 'btn btn-ghost', type: 'button', text: 'Hapus, ikut Jateng 01', onclick: function () {
          if (!confirm('Hapus target manual ' + blnTxt(bulan) + '? Achievement memakai target Jateng 01 bila sudah ada.')) return;
          hapus.disabled = true;
          api('targetTokoSet', { bulan: bulan, target: 0 }).then(function () { S.mon = null; toast('Target manual dihapus'); load(); }).catch(function (err) { hapus.disabled = false; toast(err.message, true); });
        } }) : null;
        var bsel = el('input', { type: 'month', value: bulan, class: 'sel', style: 'max-width:180px', onchange: function (e) { if (e.target.value) { bulan = e.target.value; load(); } } });
        var bobotTxt = d.bobotHari >= d.hariBulan ? 'Bobot harian ' + blnTxt(bulan) + ' sudah ada (' + d.bobotHari + ' hari).'
          : 'Bobot harian ' + blnTxt(bulan) + ' belum ada. Saat disimpan, dibuat bobot sementara dari pola hari (Senin–Minggu) bulan-bulan sebelumnya; diganti otomatis dengan bobot resmi saat Jateng 01 terbit.';
        box.replaceChildren(el('div', { class: 'card-head' }, el('h3', { text: JUDUL }), bsel),
          el('p', { class: 'sub', text: 'Dipakai Monitoring, target harian, target per RA dan target OmniChannel. Biasanya diambil otomatis dari sheet Target Jateng 01; isi manual hanya bila bulan ini belum ada di sana.' }),
          status,
          el('label', { for: 'tg-toko', class: 'lbl', style: 'display:block;margin-top:12px;font-weight:600', text: 'Target ' + blnTxt(bulan) }), inp,
          pilih,
          el('p', { class: 'note', text: bobotTxt }),
          el('div', { class: 'inline', style: 'gap:8px;flex-wrap:wrap' }, save, hapus),
          d.riwayat.length ? el('details', { style: 'margin-top:12px' }, el('summary', { text: 'Riwayat target' }),
            el('ul', { class: 'calc' }, d.riwayat.map(function (r) { return el('li', null, el('span', { text: blnTxt(r.bulan) + ' · ' + sumberTxt(r.sumber) }), el('b', { class: 'num', text: fRpShort(r.target) })); }))) : null);
      }).catch(function (err) { box.style.opacity = 1; box.replaceChildren(el('h3', { text: JUDUL }), errBox(err)); });
    }
    load();
    return box;
  }

  /* ---------- Target per RA ---------- */
  function raTargetAdmin() {
    var box = el('div', { class: 'card section' }, el('h3', { text: 'Target per RA' }), el('div', { class: 'skel', style: 'margin-top:10px;min-height:60px' }));
    var bulan = todayJkt().slice(0, 7);
    function load() {
      api('raTarget', { bulan: bulan }).then(function (d) {
        var vals = {};
        var names = (d.raToko && d.raToko.length ? d.raToko : d.ras).slice();
        if (!(d.raToko && d.raToko.length)) Object.keys(d.targets).forEach(function (k) { if (names.indexOf(k) < 0) names.push(k); });
        names.forEach(function (n) { vals[n] = d.targets[n] || 0; });
        var AU = {}; ((d.auto && d.auto.list) || []).forEach(function (x) { AU[x.ra] = x; });
        var inputs = el('div', { class: 'ra-tg-list' });
        function drawInputs() {
          inputs.replaceChildren(names.length ? names.map(function (n) {
            var au = AU[n];
            return el('div', { class: 'ra-tg' }, el('span', { class: 'ra-tg-n' }, titleCase(n),
                au ? el('small', { class: 'muted ra-tg-auto', text: 'Otomatis ' + fRpShort(au.auto) + (au.bobot < 1 ? ' · mulai ' + dShort(au.mulai) + ' (' + Math.round(au.bobot * 100) + '%)' : '') + ' · omni ' + fRpShort(au.omni) }) : null),
              rpInput('tg-' + n.replace(/\W+/g, '_'), vals[n], function (x) { vals[n] = x; sumEl.textContent = sumTxt(); }, au ? nf.format(au.auto) : '0'));
          }) : el('p', { class: 'muted', text: 'Belum ada nama RA di DSR bulan ini atau bulan lalu.' }));
        }
        function sum() { return names.reduce(function (s, n) { return s + (Number(vals[n]) || (AU[n] ? AU[n].auto : 0)); }, 0); }
        function sumTxt() { return 'Total ' + fRpShort(sum()) + (d.targetToko ? ' dari target toko ' + fRpShort(d.targetToko) : '') + (d.auto ? ' · target omnichannel toko ' + fRpShort(d.auto.omniToko) : ''); }
        var sumEl = el('p', { class: 'note' });
        drawInputs();
        sumEl.textContent = sumTxt();
        var rata = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Pakai otomatis semua', disabled: !names.length, onclick: function () {
          names.forEach(function (n) { vals[n] = 0; }); drawInputs(); sumEl.textContent = sumTxt();
        } });
        var save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan target', onclick: function () {
          save.disabled = true;
          api('raTargetSet', { bulan: bulan, list: names.map(function (n) { return { ra: n, target: vals[n] || 0 }; }) }).then(function () { save.disabled = false; toast('Target RA disimpan'); }).catch(function (err) { save.disabled = false; toast(err.message, true); });
        } });
        var bsel = el('input', { type: 'month', value: bulan, class: 'sel', style: 'max-width:180px', onchange: function (e) { if (e.target.value) { bulan = e.target.value; load(); } } });
        var map = el('div', { class: 'ra-map' }, (d.users || []).map(function (u) {
          var sel = el('select', { class: 'sel-sm', 'aria-label': 'Nama di DSR untuk ' + u.nama },
            el('option', { value: '', text: u.namaDsr && !u.manual ? 'Otomatis: ' + titleCase(u.namaDsr) : 'Belum cocok, pilih…' }),
            d.ras.map(function (n) { var o = el('option', { value: n, text: titleCase(n) }); if (n === u.manual) o.selected = true; return o; }));
          sel.addEventListener('change', function () { api('setNamaDsr', { username: u.username, namaDsr: sel.value }).then(function () { toast('Nama di DSR disimpan'); }).catch(function (err) { toast(err.message, true); }); });
          return el('div', { class: 'ra-tg' }, el('span', { class: 'ra-tg-n', text: u.nama }), sel);
        }));
        box.replaceChildren(el('div', { class: 'card-head' }, el('h3', { text: 'Target per RA' }), bsel),
          el('p', { class: 'sub', text: 'Otomatis: target toko dibagi jumlah RA di jadwal bulan itu (Store Head/Leader tidak dihitung; RA yang mulai di tengah bulan dapat bagian proporsional). Target omnichannel gabungan dibagi dengan cara yang sama. Isi angka hanya bila ingin mengganti target otomatis RA tertentu; kosongkan untuk kembali otomatis.' }),
          inputs, sumEl, el('div', { class: 'inline', style: 'gap:8px;flex-wrap:wrap' }, rata, save),
          el('h3', { text: 'Akun ↔ nama di DSR', style: 'margin-top:18px' }),
          el('p', { class: 'sub', text: 'Supaya tiap orang melihat pencapaiannya sendiri di Beranda.' }), map);
      }).catch(function (err) { box.replaceChildren(el('h3', { text: 'Target per RA' }), errBox(err)); });
    }
    load();
    return box;
  }
  function sayaCard() {
    var box = el('div', { class: 'card saya-card section' }, el('div', { class: 'skel', style: 'min-height:70px' }));
    apiSwr('saya').then(function (d) {
      if (!d.nama) { box.remove(); return; }
      var K = S.mode === 'netto' ? 'n' : 'b';
      var list = d.list.slice().sort(function (a, b) { return b[K] - a[K]; });
      var me = list.filter(function (x) { return sameNm(x.ra, d.nama); })[0] || { b: 0, n: 0, q: 0, trx: 0 };
      var rank = list.indexOf(me) + 1;
      var ach = d.target ? me[K] / d.target : null;
      var butuh = d.target && d.sisaHari > 0 ? Math.max(0, d.target - me[K]) / d.sisaHari : null;
      box.replaceChildren(
        el('div', { class: 'card-head' }, el('h3', { text: 'Pencapaian kamu · ' + bulanLabel(d.bulan) }), el('span', { class: 'tag', text: S.mode === 'netto' ? 'Netto' : 'Bruto' })),
        el('div', { class: 'saya-grid' },
          el('div', { class: 'saya-main' }, el('span', { text: 'Sales' }), el('b', { class: 'num', text: fRpShort(me[K]) }),
            d.target ? el('div', { class: 'saya-bar' }, el('i', { style: 'width:' + Math.min(100, (ach || 0) * 100).toFixed(1) + '%' })) : null,
            el('small', { text: d.target ? fPct(ach) + ' dari target ' + fRpShort(d.target) : 'Target belum diatur admin' })),
          el('div', { class: 'kv' }, el('span', { text: 'Peringkat' }), el('b', { text: rank ? rank + ' / ' + list.length : '—' })),
          el('div', { class: 'kv' }, el('span', { text: 'Transaksi · UPT' }), el('b', { text: fNum(me.trx) + ' · ' + fDec(me.trx ? me.q / me.trx : null) })),
          el('div', { class: 'kv' }, el('span', { text: 'Butuh per hari' }), el('b', { text: butuh != null ? fRpShort(butuh) : '—' }))),
        me.ownB != null ? el('p', { class: 'note', style: 'margin:8px 0 0', text: 'Sales = Walk In kamu ' + fRpShort(K === 'n' ? me.ownN : me.ownB) + ' + bagian sales dilebur ' + fRpShort(K === 'n' ? me.shareN : me.shareB) + ' (cara hitung HO).' }) : null,
        d.omni && d.omni.target ? omniSaya(d) : null,
        d.targetInfo ? el('p', { class: 'note', style: 'margin:8px 0 0', text: d.targetInfo.manual ? 'Target diatur admin.' :
          'Target = target toko ' + fRpShort(d.targetInfo.targetToko) + ' dibagi ' + d.targetInfo.jumlahRa + ' RA' + (d.targetInfo.bobot < 1 ? ', proporsional karena mulai ' + dShort(d.targetInfo.mulai) + ' (' + Math.round(d.targetInfo.bobot * 100) + '% bulan)' : '') + '.' }) : null,
        el('p', { class: 'note', style: 'margin:4px 0 0', text: 'Data sampai ' + dShort(d.dataSampai) + ' · sebagai ' + titleCase(d.nama) }));
    }).catch(function () { box.remove(); });
    return box;
  }

  function omniSaya(d) {
    var o = d.omni, ach = o.targetToko ? o.tokoActual / o.targetToko : 0, sisa = Math.max(0, o.targetToko - o.tokoActual);
    return el('div', { class: 'omni-saya' },
      el('span', { class: 'omni-lbl', text: 'Omnichannel toko · tanggungan bersama' }),
      el('b', { class: 'num omni-val', text: fRpShort(o.tokoActual) + ' / ' + fRpShort(o.targetToko) }),
      el('div', { class: 'saya-bar' }, el('i', { style: 'width:' + Math.min(100, ach * 100).toFixed(1) + '%' })),
      el('small', { class: 'muted', text: fPct(ach) + (sisa ? ' · kurang ' + fRpShort(sisa) + (d.sisaHari > 0 ? ' (' + fRpShort(sisa / d.sisaHari) + '/hari)' : '') : ' · tercapai') +
        ' · bagian tiap RA ' + fRpShort(o.actual) + ' dari target ' + fRpShort(o.target) + ' (dibagi rata ' + o.jumlahRa + ' RA)' }),
      el('div', { class: 'tags', style: 'margin-top:6px' }, o.rinci.map(function (r) { return el('span', { class: 'tag' + (r[1] ? ' tag-good' : ''), text: r[0] + ' ' + fRpShort(r[1]) }); })));
  }
  function normNm(x) { return String(x || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function sameNm(a, b) {
    var x = normNm(a), y = normNm(b); if (!x || !y) return false;
    if (x === y || x.indexOf(y) === 0 || y.indexOf(x) === 0) return true;
    var wa = x.split(' '), wb = y.split(' ');
    return wa.length > 1 && wb.length > 1 && wa[0] === wb[0] && wa[1] === wb[1];
  }

  /* ---------- Saran request barang ---------- */
  function viewSaranReq(v) {
    pageHead(v, 'Saran Request', 'Barang laris yang stoknya tipis atau sudah habis di toko, sebagai bahan request ke DC.');
    var body = el('div', null, skel(3));
    v.append(body);
    var st = S.srState || (S.srState = { f: 'semua', dry: false, kat: '' });
    loadBin().then(function (B) {
      if (!B.rows.length) { body.replaceChildren(noBinCard()); return; }
      var vars = byVarian(B), byKey = {};
      vars.forEach(function (o) { byKey[o.varian] = o; });
      var list = [];
      Object.keys(B.var30).forEach(function (k) {
        if (/^(98|81)/.test(k)) return;
        var q30 = B.var30[k];
        if (q30 < 2) return;
        var o = byKey[k], stok = o ? o.total : 0;
        var q90 = (B.var90 || {})[k] || q30, perBln = q90 / 3, cover = perBln ? stok / perBln : null;
        if (stok > 2 && cover > 0.5) return;
        var g = k.split('.')[0], a = (o && o.a) || B.attr(k, g) || {};
        var dc = String(a.dc_status || '');
        list.push({ varian: k, generic: g, nama: (o && o.nama) || a.nama || g, warna: (o && o.warna) || k.split('.')[1] || '', q30: q30, q90: q90, perBln: perBln, stok: stok, sell: o ? o.sell : 0, wh: o ? o.wh : 0,
          cover: cover, dc: dc, dry: /DRY/i.test(dc), lv3: (o && o.lv3) || a.lv3 || '', lv4: (o && o.lv4) || a.lv4 || '', perf: B._gperf ? B._gperf[g] : null, a: a, sizes: o ? o.sizes : {} });
      });
      list.sort(function (x, y) { return (x.stok === 0) - (y.stok === 0) || y.q30 - x.q30; }).reverse();
      list.sort(function (x, y) { if ((x.stok === 0) !== (y.stok === 0)) return x.stok === 0 ? -1 : 1; return y.q30 - x.q30; });
      var habis = list.filter(function (x) { return !x.stok; }), tipis = list.filter(function (x) { return x.stok; });
      var box = el('div'), chips = el('div', { class: 'chips' }), tools = el('div', { class: 'toolbar2' });
      var F = { semua: ['Semua', list], habis: ['Habis di toko', habis], tipis: ['Stok tipis', tipis] };
      function rows() { return F[st.f][1].filter(function (x) { return (st.dry || !x.dry) && (!st.kat || x.lv3 === st.kat); }); }
      function draw() {
        chips.replaceChildren(Object.keys(F).map(function (k) {
          return el('button', { type: 'button', class: 'chip-btn' + (st.f === k ? ' on' : ''), onclick: function () { st.f = k; draw(); } }, F[k][0], el('span', { text: fNum(F[k][1].filter(function (x) { return st.dry || !x.dry; }).length) }));
        }));
        tools.replaceChildren(selectEl('Kategori', optsOf(list, function (x) { return x.lv3; }), st.kat, function (x) { st.kat = x; draw(); }),
          el('label', { class: 'check', style: 'margin:0' }, el('input', { type: 'checkbox', checked: st.dry, onchange: function (e) { st.dry = e.target.checked; draw(); } }), 'Tampilkan juga status DRY'),
          dlBtn(function () {
            xlsxDownload('Saran request ' + CFG.STORE + ' ' + stamp(), [{ name: 'Saran request', rows: [['Generic', 'Varian', 'Nama', 'Warna', 'Terjual 30 hari', 'Terjual 90 hari', 'Rata-rata/bulan', 'Stok', 'Display', 'Gudang', 'Cover (bulan)', 'Status DC', 'Performa', 'Kategori', 'Sub kategori', 'Ukuran tersedia']].concat(rows().map(function (x) {
              return [x.generic, x.varian, x.nama, x.warna, x.q30, x.q90, Math.round(x.perBln * 10) / 10, x.stok, x.sell, x.wh, x.cover == null ? '' : Math.round(x.cover * 10) / 10, x.dc, x.perf ? x.perf.kat : '', x.lv3, x.lv4, Object.keys(x.sizes).sort(sizeCmp).map(function (s) { return s + ':' + x.sizes[s]; }).join(' ')];
            })) }]);
          }));
        var r = rows();
        box.replaceChildren(r.length ? el('div', { class: 'art-list' }, r.slice(0, 150).map(function (x) {
          return el('div', { class: 'art flat' }, el('div', { class: 'art-main' },
            el('div', { class: 'art-top' }, el('b', { text: titleCase(x.nama) }), el('span', { class: 'warna', text: x.warna }), x.perf ? perfTag(x.perf) : null, x.dry ? el('span', { class: 'tag tag-bad', text: 'DRY · tidak dikirim lagi' }) : null),
            el('div', { class: 'muted art-meta', text: [x.generic, titleCase(x.lv4 || ''), x.dc ? 'DC: ' + x.dc : ''].filter(Boolean).join(' · ') }),
            Object.keys(x.sizes).length ? el('div', { class: 'muted art-meta', text: 'Ukuran ada: ' + Object.keys(x.sizes).sort(sizeCmp).map(function (s) { return s + ' ' + x.sizes[s]; }).join(' · ') }) : null),
            el('div', { class: 'art-num' }, el('b', { class: 'num ' + (x.stok ? 'c-warn' : 'c-bad'), text: x.stok ? fNum(x.stok) + ' pcs' : 'Habis' }),
              el('span', { text: 'terjual ' + x.q30 + ' / 30 hari · ' + fDec(x.perBln) + '/bln' + (x.cover != null && x.stok ? ' · cover ' + fDec(x.cover) + ' bln' : '') })));
        })) : el('div', { class: 'empty', text: 'Tidak ada saran request. Stok aman 👍' }));
      }
      body.replaceChildren(binInfoLine(B),
        el('div', { class: 'insights' },
          el('div', { class: 'insight warn' }, el('span', { text: 'Laris tapi habis di toko' }), el('b', { text: fNum(habis.filter(function (x) { return !x.dry; }).length) + ' varian' }), el('small', { text: 'terjual ≥ 2 pcs dalam 30 hari, stok 0' })),
          el('div', { class: 'insight' }, el('span', { text: 'Stok tipis' }), el('b', { text: fNum(tipis.filter(function (x) { return !x.dry; }).length) + ' varian' }), el('small', { text: 'stok ≤ 2 atau cover ≤ 0,5 bulan' })),
          el('div', { class: 'insight' }, el('span', { text: 'Status DRY (disembunyikan)' }), el('b', { text: fNum(list.filter(function (x) { return x.dry; }).length) }), el('small', { text: 'tidak dikirim lagi dari DC' }))),
        el('div', { class: 'card section' }, chips, tools, box),
        el('p', { class: 'note', text: 'Laris = terjual minimal 2 pcs dalam 30 hari terakhir (DSR). Cover = stok ÷ rata-rata penjualan per bulan (90 hari terakhir), paper bag tidak dihitung. Status DC dari master artikel.' }));
      draw();
    }).catch(function (e) { body.replaceChildren(errBox(e)); });
  }

  /* ---------- Unggah By Bin + status master artikel ---------- */
  var BIN_HEAD = { nama: 'SKU Name', sku: 'SKU Code', generic: 'Generic Code', bin: 'Bin Code', zona: 'Zone Code', lv2: 'MC LV 2', lv3: 'MC LV 3', lv4: 'MC LV 4',
    brand: 'Brand', kategori: 'Bin Category', total: 'Total Qty', available: 'Available Qty', allocated: 'Allocated Qty', proses: 'In Process Qty', lokasi: 'Location' };
  var BIN_FIELDS = ['sku', 'nama', 'generic', 'bin', 'zona', 'lv2', 'lv3', 'lv4', 'brand', 'kategori', 'total', 'available', 'allocated', 'proses'];
  function parseBin(aoa) {
    var hi = -1, norm = function (s) { return String(s == null ? '' : s).trim().toLowerCase(); };
    for (var i = 0; i < Math.min(aoa.length, 30); i++) { var r = (aoa[i] || []).map(norm); if (r.indexOf('sku code') >= 0 && r.indexOf('bin code') >= 0) { hi = i; break; } }
    if (hi < 0) throw new Error('Kolom "SKU Code" dan "Bin Code" tidak ditemukan. Pastikan file export stock by bin.');
    var head = aoa[hi].map(norm), idx = {};
    Object.keys(BIN_HEAD).forEach(function (k) { idx[k] = head.indexOf(norm(BIN_HEAD[k])); });
    ['sku', 'nama', 'bin', 'zona', 'total'].forEach(function (k) { if (idx[k] < 0) throw new Error('Kolom "' + BIN_HEAD[k] + '" tidak ada di file'); });
    var rows = [], lokasi = '';
    for (var j = hi + 1; j < aoa.length; j++) {
      var r2 = aoa[j] || [];
      var sku = String(r2[idx.sku] == null ? '' : r2[idx.sku]).trim();
      if (!sku) continue;
      if (!lokasi && idx.lokasi >= 0 && r2[idx.lokasi]) lokasi = String(r2[idx.lokasi]).replace(/\s+/g, ' ').trim();
      rows.push(BIN_FIELDS.map(function (k) {
        var v = idx[k] >= 0 ? r2[idx[k]] : '';
        if (['total', 'available', 'allocated', 'proses'].indexOf(k) >= 0) return Number(String(v == null ? 0 : v).replace(/,/g, '')) || 0;
        return v == null ? '' : String(v).trim();
      }));
    }
    return { rows: rows, lokasi: lokasi };
  }
  function binProses(file, area, onDone) {
    area.replaceChildren(el('div', { class: 'file-row' }, el('span', { class: 'file-ic' }, icon('file')), el('div', null, el('b', { text: file.name }), el('span', { text: 'Membaca file…' }))));
    if (!window.XLSX) { area.replaceChildren(errBox(new Error('Pembaca Excel belum termuat. Periksa koneksi lalu muat ulang halaman.'))); return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var wb = XLSX.read(new Uint8Array(reader.result), { type: 'array' });
        var aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: null });
        var p = parseBin(aoa);
        if (!p.rows.length) throw new Error('Tidak ada baris stok di file ini.');
        binPreview(file, p, area, onDone);
      } catch (err) { area.replaceChildren(errBox(err)); }
    };
    reader.readAsArrayBuffer(file);
  }
  function binPreview(file, p, area, onDone) {
    var zones = {}, skus = {}, pcs = 0, bins = {};
    p.rows.forEach(function (r) { zones[r[4]] = (zones[r[4]] || 0) + r[10]; skus[r[0]] = 1; pcs += r[10]; bins[r[3]] = 1; });
    var okStore = !p.lokasi || p.lokasi.indexOf(CFG.STORE) >= 0;
    var btn = el('button', { class: 'btn btn-orange btn-block', disabled: !okStore }, icon('upload'), 'Unggah sekarang');
    var out = el('div');
    area.replaceChildren(
      el('div', { class: 'file-row' }, el('span', { class: 'file-ic ok' }, icon('file')), el('div', null, el('b', { text: file.name }), el('span', { text: p.lokasi || 'Lokasi tidak tertulis' }))),
      !okStore ? errBox(new Error('File ini bukan stok toko ' + CFG.STORE + '.')) : null,
      el('div', { class: 'stats' }, statEl('Baris', fNum(p.rows.length)), statEl('SKU', fNum(Object.keys(skus).length)), statEl('Total', fNum(pcs) + ' pcs'), statEl('Bin', fNum(Object.keys(bins).length))),
      el('div', { class: 'tags', style: 'margin:8px 0 12px' }, Object.keys(zones).map(function (z) { return el('span', { class: 'tag', text: z + ' ' + fNum(zones[z]) }); })),
      btn, out);
    btn.addEventListener('click', function () {
      btn.disabled = true; btn.lastChild.textContent = 'Mengunggah…';
      api('binUpload', { rows: p.rows, lokasi: p.lokasi, fileName: file.name }).then(function (res) {
        S.bin = null; S.master = null;
        area.replaceChildren(el('div', { class: 'done' }, el('span', { class: 'done-ic' }, icon('check')),
          el('h3', { text: 'Stok by bin diperbarui' }),
          el('div', { class: 'stats stats-3' }, statEl('SKU', fNum(res.sku)), statEl('Total', fNum(res.pcs) + ' pcs'), statEl('Varian baru tercatat', res.awal ? 'patokan awal' : fNum(res.varianBaru))),
          el('div', { class: 'grid grid-2', style: 'gap:8px' },
            el('a', { class: 'btn btn-primary btn-block', href: '#/display', text: 'Cek Display' }),
            el('a', { class: 'btn btn-ghost btn-block', href: '#/stokart', text: 'Stok Artikel' }))));
        if (onDone) onDone();
      }).catch(function (err) { btn.disabled = false; btn.lastChild.textContent = 'Coba unggah lagi'; out.replaceChildren(errBox(err)); });
    });
  }

  function viewUnggahBin(v) {
    pageHead(v, 'Unggah By Bin', 'Perbarui stok per lokasi bin dari file export stock by bin. Siapa saja boleh, kapan saja.');
    var input = el('input', { type: 'file', accept: '.xlsx,.xls,.csv', id: 'bin-file' });
    var drop = el('label', { class: 'drop', for: 'bin-file' }, el('span', { class: 'drop-ic' }, icon('upload')),
      el('span', { class: 'drop-txt' }, el('b', { text: 'Pilih file by bin' }), el('span', { text: 'export_by_bin_….xlsx · ketuk atau seret & lepas ke sini' })), input);
    var area = el('div'), hist = el('div', { class: 'card section' }, el('h3', { text: 'Riwayat unggahan' }), el('div', { class: 'skel', style: 'margin-top:12px;min-height:60px' }));
    var mcard = el('div', { class: 'card section' }, el('h3', { text: 'Master artikel' }), el('div', { class: 'skel', style: 'margin-top:12px;min-height:60px' }));
    v.append(el('div', { class: 'grid grid-up' },
      el('div', { class: 'card' }, drop, area),
      el('div', { class: 'card card-soft' }, el('h3', { text: 'Cara unggah' }),
        el('ol', { class: 'steps' },
          el('li', null, el('b', { text: 'Export' }), ' stock by bin dari sistem.'),
          el('li', null, el('b', { text: 'Pilih file' }), ' di sini, cek ringkasannya.'),
          el('li', null, el('b', { text: 'Unggah.' }), ' Data stok lama diganti dengan yang terbaru.')),
        el('p', { class: 'note', text: 'Tanggal pertama barang muncul di stok dicatat untuk menghitung umur produk (PLC) di toko.' }))),
      mcard, hist);
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]); });
    input.addEventListener('change', function () { if (input.files[0]) handle(input.files[0]); input.value = ''; });
    function stat(label, val) { return el('div', { class: 'stat' }, el('span', { text: label }), el('b', { text: val })); }
    function handle(file) { binProses(file, area, loadHist); }
    function loadHist() {
      api('binUploads').then(function (list) {
        hist.replaceChildren(el('h3', { text: 'Riwayat unggahan' }), list.length ? el('ul', { class: 'hist' }, list.map(function (u) {
          return el('li', null, el('span', { class: 'avatar', text: initials(u.nama) }),
            el('div', { class: 'hist-main' }, el('div', { class: 'hist-top' }, el('b', { text: u.nama }), el('span', { class: 'muted', text: fTime(u.waktu) })),
              el('div', { class: 'tags' }, el('span', { class: 'tag', text: fNum(u.sku) + ' SKU' }), el('span', { class: 'tag', text: fNum(u.pcs) + ' pcs' }))));
        })) : el('div', { class: 'empty', text: 'Belum ada unggahan' }));
      }).catch(function (err) { hist.replaceChildren(el('h3', { text: 'Riwayat unggahan' }), errBox(err)); });
    }
    function loadMasterCard(cek) {
      api('masterStatus', { cekSekarang: !!cek }).then(function (m) {
        var L = m.loaded, P = m.pending;
        mcard.replaceChildren(el('div', { class: 'card-head' }, el('h3', { text: 'Master artikel' }),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: function (e) { e.target.disabled = true; loadMasterCard(true); } }, icon('refresh'), 'Cek file baru')),
          el('p', { class: 'note', style: 'margin-top:0', text: 'Diambil otomatis dari folder Drive MASTER ARTIKEL (dicek tiap hari). Dipakai untuk label NEW, season dan collection.' }),
          L ? el('div', { class: 'kv-row' }, el('span', { text: 'Terpasang' }), el('b', { text: L.folder + ' · ' + L.nama + ' · ' + fNum(L.varian) + ' varian · ' + fTime(L.waktu) })) : el('div', { class: 'kv-row' }, el('span', { text: 'Terpasang' }), el('b', { text: 'belum ada' })),
          P ? el('div', { class: 'kv-row' }, el('span', { text: 'File baru' }), el('b', { class: 'c-warn', text: P.folder + ' · ' + P.nama + ' (' + (P.size / 1048576).toFixed(1) + ' MB)' + (P.ready ? ' · siap dimuat' : ' · sedang disiapkan, ±2 menit') })) : null,
          m.proses ? el('p', { class: 'muted', text: 'Sedang dimuat oleh ' + m.proses.nama + '…' }) : null,
          m.error ? el('p', { class: 'c-bad', style: 'font-size:13px', text: 'Gagal terakhir ' + fTime(m.error.waktu) + ': ' + m.error.pesan }) : null,
          P && P.ready && m.admin ? el('button', { class: 'btn btn-primary', onclick: function () { masterSync(true); } }, icon('download'), 'Muat master sekarang') : null,
          P && !m.admin ? el('p', { class: 'muted', text: 'Akan dimuat otomatis saat admin membuka web di komputer.' }) : null);
      }).catch(function (err) { mcard.replaceChildren(el('h3', { text: 'Master artikel' }), errBox(err)); });
    }
    S.onMasterDone = function () { if (current() === 'unggahbin') loadMasterCard(); };
    loadHist(); loadMasterCard();
  }

  /* ---------- Putaway barang datang ---------- */
  var PA_SKU = ['skucode', 'sku', 'sku code', 'article', 'article code', 'kode sku', 'barcode', 'material', 'item code'];
  var PA_QTY = ['qty', 'quantity', 'jumlah', 'qty received', 'received qty', 'qty terima', 'pcs', 'qty do', 'qty to', 'shipped qty', 'requested qty'];
  /** Baca daftar barang datang dari tabel (Excel/tempel): kolom SKU & qty, baris SKU yang sama dijumlah. */
  function paBaca(aoa) {
    var norm = function (x) { return String(x == null ? '' : x).trim().toLowerCase().replace(/\s+/g, ' '); };
    var iS = -1, iQ = -1, mulai = 0, iRcv = -1, iShp = -1, iReq = -1;
    for (var i = 0; i < Math.min(aoa.length, 30) && iS < 0; i++) {
      var h = (aoa[i] || []).map(norm);
      for (var c = 0; c < h.length; c++) { if (iS < 0 && PA_SKU.indexOf(h[c]) >= 0) iS = c; if (iQ < 0 && PA_QTY.indexOf(h[c]) >= 0) iQ = c; }
      if (iS >= 0) { mulai = i + 1; iRcv = h.indexOf('received qty'); iShp = h.indexOf('shipped qty'); iReq = h.indexOf('requested qty'); }
    }
    var angka = function (x) { var n = Number(String(x == null ? '' : x).replace(/[^\d.-]/g, '')); return isNaN(n) ? 0 : n; };
    var out = {}, urut = [], desc = {};
    aoa.slice(mulai).forEach(function (r) {
      r = r || [];
      var sku = '', q = null;
      if (iS >= 0) {
        sku = String(r[iS] == null ? '' : r[iS]).trim();
        var m = sku.match(/^(\d{9,13})\s*-\s*(.+)$/); // STO: "910010333002 - KINKAJOU PINCH 4.0, GRY, 39"
        if (m) { sku = m[1]; desc[sku] = m[2].trim(); }
        if (iRcv >= 0 || iShp >= 0 || iReq >= 0) q = (iRcv >= 0 && angka(r[iRcv])) || (iShp >= 0 && angka(r[iShp])) || (iReq >= 0 && angka(r[iReq])) || 0; // STO: diterima → dikirim → diminta
        else if (iQ >= 0) q = Number(String(r[iQ]).replace(/[^\d.-]/g, ''));
      }
      else { // tanpa judul kolom: sel angka 9–13 digit = SKU, angka kecil sesudahnya = qty
        for (var k = 0; k < r.length; k++) {
          var v = String(r[k] == null ? '' : r[k]).trim();
          if (!sku && /^\d{9,13}$/.test(v)) sku = v;
          else if (sku && q == null && /^\d{1,5}$/.test(v)) q = Number(v);
        }
      }
      sku = sku.replace(/\.0+$/, '');
      if (!/^\d{9,13}$/.test(sku)) return;
      q = q == null || isNaN(q) ? 1 : Math.round(q);
      if (q <= 0) return;
      if (!out[sku]) { out[sku] = 0; urut.push(sku); }
      out[sku] += q;
    });
    return urut.map(function (k) { return { sku: k, qty: out[k], desc: desc[k] || '' }; });
  }
  /** Susun bin tujuan. Aturan: warna sudah di selling area → semua ke gudang (WA); belum → 1 pcs display
   *  (ukuran terlaris generic/kategori), sisanya ke WA. Bin mengikuti SKU → warna → generic → MC Lv4 → Lv3 → Lv2. */
  function paSusun(items, B, D) {
    var I = D.info || {}, idx = { sell: {}, wh: {} };
    var tambah = function (jenis, lv, key, bin, q) {
      if (!key) return;
      var a = idx[jenis][lv] || (idx[jenis][lv] = {}), o = a[key] || (a[key] = {});
      o[bin] = (o[bin] || 0) + q;
    };
    B.rows.forEach(function (r) {
      if (r.total <= 0 || r.damage || r.nonjual || !r.bin) return;
      var j = r.sell ? 'sell' : r.wh ? 'wh' : null; if (!j) return;
      tambah(j, 'sku', r.sku, r.bin, r.total); tambah(j, 'var', r.varian, r.bin, r.total); tambah(j, 'gen', r.generic, r.bin, r.total);
      tambah(j, 'lv4', String(r.lv4 || '').toUpperCase(), r.bin, r.total); tambah(j, 'lv3', String(r.lv3 || '').toUpperCase(), r.bin, r.total); tambah(j, 'lv2', String(r.lv2 || '').toUpperCase(), r.bin, r.total);
    });
    var terbanyak = function (o) { var b = null, n = -1; Object.keys(o || {}).forEach(function (k) { if (o[k] > n) { n = o[k]; b = k; } }); return b; };
    var LABEL = { sku: 'SKU ini sudah di bin ini', 'var': 'warna yang sama', gen: 'artikel (generic) yang sama', lv4: 'kategori MC Lv4', lv3: 'kategori MC Lv3', lv2: 'kategori MC Lv2' };
    var T = D.tpl || {};
    function cariBin(jenis, a, levels) {
      for (var i = 0; i < levels.length; i++) {
        if (levels[i] === 'lv4') { // template penempatan bin dulu (Lv4 lalu Lv3/Lv2), baru kebiasaan di By Bin
          var tk = ['lv4', 'lv3', 'lv2'].map(function (l) { return String(a[l] || '').toUpperCase(); }).filter(function (k) { return k && T[k] && T[k][jenis === 'sell' ? 0 : 1]; })[0];
          if (tk) return { bin: T[tk][jenis === 'sell' ? 0 : 1], dasar: 'template kategori ' + tk };
        }
        var lv = levels[i], key = lv === 'sku' ? a.sku : lv === 'var' ? a.varian : lv === 'gen' ? a.generic : String(a[lv] || '').toUpperCase();
        var b = key && terbanyak((idx[jenis][lv] || {})[key]);
        if (b) return { bin: b, dasar: LABEL[lv] + (lv.charAt(0) === 'l' ? ' (' + key + ')' : '') };
      }
      return null;
    }
    // data per SKU
    var A = items.map(function (it) {
      var inf = I[it.sku], br = B.rows.filter(function (r) { return r.sku === it.sku; })[0];
      var a = { sku: it.sku, qty: it.qty, generic: it.sku.slice(0, 9), dikenal: !!(inf || br) };
      if (inf) { a.sumber = inf.sumber; a.varian = inf.varian; a.nama = inf.nama; a.warna = inf.warna; a.ukuran = inf.ukuran; a.lv2 = inf.lv2; a.lv3 = inf.lv3; a.lv4 = inf.lv4; }
      if (br) { a.varian = a.varian || br.varian; a.nama = a.nama || br.namaG; a.warna = a.warna || br.warna; a.ukuran = a.ukuran || br.ukuran; a.lv2 = a.lv2 || br.lv2; a.lv3 = a.lv3 || br.lv3; a.lv4 = a.lv4 || br.lv4; }
      if (it.desc) { // deskripsi dari file STO: cadangan nama/warna/ukuran
        var sp = splitName(it.desc);
        if (!a.dikenal || !a.warna) { a.nama = a.nama || sp.nama; a.warna = a.warna || sp.warna; a.ukuran = a.ukuran || sp.ukuran; if (sp.warna && (!a.varian || a.varian === a.generic)) a.varian = a.generic + '.' + sp.warna; }
        if (!a.dikenal && sp.warna) a.dikenal = true;
      }
      a.varian = a.varian || a.generic;
      return a;
    });
    // kelompok display: 1 per warna (artikel tanpa warna: 1 per generic)
    var G = {};
    A.forEach(function (a) { if (a.dikenal) (G[a.varian] || (G[a.varian] = [])).push(a); });
    Object.keys(G).forEach(function (vk) {
      var grp = G[vk], a0 = grp[0];
      var sudah = !!terbanyak((idx.sell['var'] || {})[vk]) || (!a0.warna && !!terbanyak((idx.sell.gen || {})[a0.generic]));
      grp.forEach(function (a) { a.sudahDisplay = sudah; });
      if (sudah) return;
      var gol = (D.golden || {})[a0.generic], kat = (D.kat || {})[String(a0.lv4 || '').toUpperCase()];
      var top = function (o) { return o ? Object.keys(o).sort(function (x, y) { return o[y] - o[x]; }) : []; };
      var rank = top(gol).concat(top(kat)), sumber = top(gol).length ? 'ukuran terlaris artikel ini' : top(kat).length ? 'ukuran terlaris kategori ' + a0.lv4 : 'ukuran tengah';
      var ada = grp.slice().sort(function (x, y) { return sizeCmp(x.ukuran, y.ukuran); });
      var pilih = null;
      for (var i = 0; i < rank.length && !pilih; i++) pilih = ada.filter(function (a) { return String(a.ukuran).toUpperCase() === String(rank[i]).toUpperCase(); })[0] || null;
      if (!pilih && rank.length) { // ukuran terlaris tidak ikut datang: ambil yang terdekat
        var semua = ada.map(function (a) { return a.ukuran; }).concat([rank[0]]).sort(sizeCmp), p = semua.indexOf(rank[0]);
        var dekat = semua[p + 1] != null && semua[p + 1] !== rank[0] ? semua[p + 1] : semua[p - 1];
        pilih = ada.filter(function (a) { return a.ukuran === dekat; })[0] || null;
        if (pilih) sumber = 'terdekat dengan ukuran terlaris (' + rank[0] + ')';
      }
      if (!pilih) { pilih = ada[Math.floor((ada.length - 1) / 2)]; sumber = 'ukuran tengah'; }
      pilih.display = true; pilih.dasarUkuran = grp.length > 1 || rank.length ? sumber : '';
    });
    // baris putaway
    var L = [];
    A.forEach(function (a) {
      var base = { sku: a.sku, nama: a.nama || '', warna: a.warna || '', ukuran: a.ukuran || '' };
      var catatanG = a.dikenal && !a.warna && a.sumber === 'generic' ? ' (warna/ukuran SKU ini belum ada di master, dibaca per artikel)' : '';
      if (!a.dikenal) { L.push(Object.assign(base, { bin: '', qty: a.qty, peran: 'gudang', alasan: 'SKU tidak dikenal (belum ada di master / By Bin) — isi bin manual' })); return; }
      var sisa = a.qty;
      if (a.display) {
        var s = cariBin('sell', a, ['gen', 'lv4', 'lv3', 'lv2']);
        L.push(Object.assign({}, base, { bin: s ? s.bin : '', qty: 1, peran: 'display', alasan: (a.warna ? 'Warna belum dipajang' : 'Artikel belum dipajang') + ' → 1 pcs display' + (a.dasarUkuran ? ', ' + a.dasarUkuran : '') + (s ? ' · bin ' + s.dasar : ' · belum ada bin selling area untuk kategori ini, isi manual') + catatanG }));
        sisa -= 1;
      }
      if (sisa > 0) {
        var w = cariBin('wh', a, ['sku', 'var', 'gen', 'lv4', 'lv3', 'lv2']);
        L.push(Object.assign({}, base, { bin: w ? w.bin : '', qty: sisa, peran: 'gudang', alasan: (a.sudahDisplay ? (a.warna ? 'Warna' : 'Artikel') + ' sudah dipajang → gudang' : 'Sisa setelah display → gudang') + (w ? ' · bin ' + w.dasar : ' · belum ada bin gudang untuk kategori ini, isi manual') + catatanG }));
      }
    });
    return L;
  }
  function viewPutaway(v) {
    pageHead(v, 'Putaway', 'Unggah daftar barang datang. Bin tujuan disusun otomatis dari By Bin & master artikel, lalu unduh file import untuk CARE.');
    var kunci = 'putaway.' + (S.user ? S.user.username : '');
    var st; try { st = JSON.parse(store.get(kunci) || 'null'); } catch (e) { st = null; }
    var simpan = function () { store.set(kunci, st ? JSON.stringify(st) : null); };
    var info = el('div', { class: 'card section' }, skel(1));
    var hasil = el('div');
    var ta = el('textarea', { rows: 3, placeholder: 'Atau tempel / scan SKU di sini, satu per baris: "910011828002 3" (tanpa qty = 1)' });
    var dz = dropZone({ accept: '.xlsx,.xls,.xlsb,.csv', judul: 'Unggah daftar barang datang', ket: 'File STO (STO Enquiry Specific Detail) atau Excel berisi SKU & qty · ketuk atau seret & lepas', onFiles: function (fs) {
      bacaXlsx(fs[0]).then(function (aoa) { var it = paBaca(aoa); if (!it.length) throw new Error('Tidak ada SKU & qty yang terbaca di file ini'); proses(it, fs[0].name); })
        .catch(function (e) { hasil.replaceChildren(errBox(e)); });
    } });
    var btnTempel = el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: function () {
      var aoa = ta.value.split(/\n+/).map(function (l) { return l.trim().split(/[\s,;\t]+/); });
      var it = paBaca(aoa); if (!it.length) { toast('Belum ada SKU yang terbaca', true); return; }
      proses(it, 'tempel'); ta.value = '';
    } }, icon('check'), 'Proses');
    var tplBox = el('details', { class: 'card section pa-tpl' }, el('summary', null, el('b', { text: 'Template penempatan bin per kategori' }), el('span', { class: 'muted', text: ' · dipakai untuk artikel baru yang belum punya bin' })));
    v.append(info, tplBox, el('div', { class: 'card section' }, dz, el('div', { class: 'field', style: 'margin-top:12px' }, ta), el('div', { class: 'row-btns' }, btnTempel)), hasil);
    tplBox.addEventListener('toggle', function () { if (tplBox.open && !tplBox.__isi) { tplBox.__isi = 1; gambarTpl(); } });
    /** Template: kategori MC → bin selling area & bin gudang. Bawaan = bin yang paling sering dipakai kategori itu di By Bin. */
    function gambarTpl() {
      var isi = el('div', null, skel(2)); tplBox.append(isi);
      Promise.all([api('putawayTpl'), loadBin()]).then(function (x) {
        var T = x[0] || {}, Bn = x[1], kebiasaan = {};
        Bn.rows.forEach(function (r) {
          if (r.total <= 0 || r.damage || r.nonjual || !r.lv4) return;
          var k = String(r.lv4).toUpperCase(), o = kebiasaan[k] || (kebiasaan[k] = { sell: {}, wh: {} }), j = r.sell ? 'sell' : r.wh ? 'wh' : null;
          if (j) o[j][r.bin] = (o[j][r.bin] || 0) + r.total;
        });
        var top = function (o) { var b = '', n = -1; Object.keys(o).forEach(function (k) { if (o[k] > n) { n = o[k]; b = k; } }); return b; };
        var kat = Object.keys(kebiasaan).concat(Object.keys(T)).filter(function (k, i, a) { return a.indexOf(k) === i; }).sort();
        var nilai = {}; kat.forEach(function (k) { nilai[k] = (T[k] || ['', '']).slice(); });
        var rows = kat.map(function (k) {
          var d = kebiasaan[k] || { sell: {}, wh: {} };
          var i1 = el('input', { value: nilai[k][0], placeholder: top(d.sell) || 'bin selling', list: 'pa-bins-tpl', 'aria-label': 'Bin selling ' + k });
          var i2 = el('input', { value: nilai[k][1], placeholder: top(d.wh) || 'bin gudang', list: 'pa-bins-tpl', 'aria-label': 'Bin gudang ' + k });
          i1.addEventListener('input', function () { nilai[k][0] = i1.value.trim().toUpperCase(); });
          i2.addEventListener('input', function () { nilai[k][1] = i2.value.trim().toUpperCase(); });
          return el('tr', null, el('td', { text: k }), el('td', null, i1), el('td', null, i2));
        });
        var bins = {}; Bn.rows.forEach(function (r) { if (r.bin && !r.damage) bins[r.bin] = 1; });
        var simpanTpl = function (data) {
          return api('putawayTplSave', { rows: data }).then(function () { toast('Template disimpan'); tplBox.__isi = 0; isi.remove(); gambarTpl(); }).catch(function (e) { toast(e.message, true); });
        };
        var unggah = dropZone({ kecil: true, judul: 'Unggah template Excel', ket: 'Kolom: Kategori · Bin Selling · Bin Gudang', onFiles: function (fs) {
          bacaXlsx(fs[0]).then(function (aoa) {
            var data = aoa.slice(1).filter(function (r) { return r && String(r[0] || '').trim(); }).map(function (r) { return [r[0], r[1], r[2]]; });
            if (!data.length) throw new Error('Template kosong');
            if (confirm('Ganti template dengan ' + data.length + ' kategori dari file ini?')) simpanTpl(data);
          }).catch(function (e) { toast(e.message, true); });
        } });
        isi.replaceChildren(
          el('p', { class: 'note', style: 'margin-top:8px', text: 'Kosong = pakai bin yang paling sering dipakai kategori itu di By Bin (tampil samar). Isi untuk menetapkan bin tetap. Template berlaku untuk artikel baru; artikel yang SKU/warna/generic-nya sudah punya bin tetap mengikuti bin itu.' }),
          el('datalist', { id: 'pa-bins-tpl' }, Object.keys(bins).sort().map(function (b) { return el('option', { value: b }); })),
          el('div', { class: 'tbl-wrap' }, el('table', { class: 'pa-tpl-t' }, el('thead', null, el('tr', null, el('th', { text: 'Kategori (MC Lv4)' }), el('th', { text: 'Bin selling area' }), el('th', { text: 'Bin gudang' }))), el('tbody', null, rows))),
          el('div', { class: 'row-btns', style: 'margin-top:10px' },
            isAdmin() ? el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: function () { simpanTpl(kat.map(function (k) { return [k, nilai[k][0], nilai[k][1]]; })); } }, icon('check'), 'Simpan template') : null,
            dlBtn(function () { xlsxDownload('template-putaway-2299', [{ name: 'Template', rows: [['Kategori', 'Bin Selling', 'Bin Gudang', 'Kebiasaan selling (By Bin)', 'Kebiasaan gudang (By Bin)']].concat(kat.map(function (k) { var d = kebiasaan[k] || { sell: {}, wh: {} }; return [k, nilai[k][0], nilai[k][1], top(d.sell), top(d.wh)]; })) }]); }, 'Unduh template')),
          isAdmin() ? unggah : el('p', { class: 'muted', text: 'Hanya admin yang bisa mengubah template.' }));
      }).catch(function (e) { isi.replaceChildren(errBox(e)); });
    }
    var B = null;
    loadBin().then(function (b) {
      B = b;
      var u = b.upload, umur = u ? daysAgo(String(u.waktu).slice(0, 10), todayJkt()) : null;
      info.replaceChildren(el('h3', { text: 'Data acuan' }),
        el('div', { class: 'kv-row' }, el('span', { text: 'By Bin' }), el('b', { class: umur > 0 ? 'c-warn' : '', text: u ? fTime(u.waktu) + ' · ' + fNum(u.sku) + ' SKU' + (umur > 0 ? ' · unggah By Bin terbaru dulu supaya status display akurat' : '') : 'belum ada' })),
        el('p', { class: 'note', style: 'margin:8px 0 0', text: 'Aturan: warna yang sudah ada di selling area → semua qty ke gudang (WA). Warna baru → 1 pcs ke selling area (ukuran terlaris), sisanya ke WA. Bin mengikuti SKU/warna/generic yang sama, kalau belum ada mengikuti kategori MC (Lv4 → Lv3 → Lv2).' }),
        el('a', { class: 'btn btn-ghost btn-sm', href: '#/unggahdata', style: 'margin-top:8px' }, icon('upload'), 'Unggah By Bin terbaru'));
      if (S.paMasuk) { var pm = S.paMasuk; S.paMasuk = null; proses(pm.items, pm.nama); }
      else if (st && st.L) gambar();
    }).catch(function (e) { info.replaceChildren(errBox(e)); });

    function proses(items, sumber) {
      if (!B) { toast('Data By Bin belum termuat', true); return; }
      hasil.replaceChildren(el('div', { class: 'card section' }, el('p', { class: 'muted', text: 'Menyusun bin untuk ' + items.length + ' SKU…' }), skel(2)));
      api('putawayInfo', { skus: items.map(function (x) { return x.sku; }) }).then(function (D) {
        st = { sumber: sumber, waktu: new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19).replace('T', ' '), L: paSusun(items, B, D), master: D.master };
        simpan(); gambar();
      }).catch(function (e) { hasil.replaceChildren(errBox(e)); });
    }
    function gambar() {
      var L = st.L, bins = {};
      B.rows.forEach(function (r) { if (r.bin && !r.damage) bins[r.bin] = 1; });
      var dl = el('datalist', { id: 'pa-bins' }, Object.keys(bins).sort().map(function (b) { return el('option', { value: b }); }));
      var tanpa = L.filter(function (x) { return !x.bin; }).length;
      var pcs = L.reduce(function (s, x) { return s + x.qty; }, 0), disp = L.filter(function (x) { return x.peran === 'display'; }).reduce(function (s, x) { return s + x.qty; }, 0);
      var sku = {}; L.forEach(function (x) { sku[x.sku] = 1; });
      var grup = {};
      L.forEach(function (x, i) { (grup[x.bin || ''] || (grup[x.bin || ''] = [])).push(i); });
      var urut = Object.keys(grup).sort(function (a, b) { var ra = !a ? 0 : /^S/.test(a) ? 1 : 2, rb = !b ? 0 : /^S/.test(b) ? 1 : 2; return ra - rb || a.localeCompare(b); });
      var unduhCare = function () {
        if (tanpa && !confirm(tanpa + ' baris belum punya bin dan tidak ikut di file import. Lanjut unduh?')) return;
        xlsxDownload('putaway-import-' + todayJkt(), [{ name: 'Worksheet', rows: [['skucode', 'to_bin_code', 'qty']].concat(L.filter(function (x) { return x.bin && x.qty > 0; }).map(function (x) { return [x.sku, x.bin, x.qty]; })) }]);
      };
      var unduhKerja = function () {
        var no = 0; // checklist: urut per bin, nama artikel, ukuran; kolom ✓ untuk dicentang saat barang masuk bin
        xlsxDownload('checklist-putaway-' + todayJkt(), [{ name: 'Checklist', rows: [['No', 'Bin', 'SKU', 'Nama Artikel', 'Warna', 'Ukuran', 'Qty', 'Tujuan', '✓', 'Catatan', 'Alasan']].concat(urut.reduce(function (rs, b) {
          var ids = grup[b].slice().sort(function (i, j) { var x = L[i], y = L[j]; return String(x.nama).localeCompare(String(y.nama)) || String(x.warna).localeCompare(String(y.warna)) || sizeCmp(x.ukuran, y.ukuran); });
          return rs.concat(ids.map(function (i) { var x = L[i]; return [++no, x.bin || '(isi manual)', x.sku, x.nama, x.warna, x.ukuran, x.qty, x.peran === 'display' ? 'DISPLAY' : 'Gudang', '☐', '', x.alasan]; }));
        }, [])) }]);
      };
      hasil.replaceChildren(dl,
        el('div', { class: 'card section' },
          el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Hasil putaway' }), el('p', { class: 'sub', text: (st.sumber === 'tempel' ? 'Dari tempel/scan' : st.sumber) + ' · ' + fTime(st.waktu) })),
            el('div', { class: 'row-btns' },
              el('button', { type: 'button', class: 'btn btn-orange btn-sm', onclick: unduhCare }, icon('download'), 'Unduh import CARE'),
              dlBtn(unduhKerja, 'Checklist (SKU & nama)'),
              el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Mulai baru', onclick: function () { if (confirm('Hapus hasil putaway ini?')) { st = null; simpan(); hasil.replaceChildren(); } } }))),
          el('div', { class: 'tags' }, el('span', { class: 'tag', text: fNum(Object.keys(sku).length) + ' SKU' }), el('span', { class: 'tag', text: fNum(pcs) + ' pcs' }),
            el('span', { class: 'tag tag-good', text: fNum(disp) + ' pcs ke display' }), el('span', { class: 'tag', text: fNum(pcs - disp) + ' pcs ke gudang' }),
            tanpa ? el('span', { class: 'tag tag-bad', text: tanpa + ' baris belum ada bin' }) : null),
          st.master && !st.master.sku ? el('p', { class: 'note warn', text: '⚠ Indeks SKU master artikel belum dimuat, jadi warna/ukuran artikel baru bisa tidak dikenal. Admin: buka Data → Unggah By Bin di komputer lalu tekan "Muat master sekarang".' }) : null),
        urut.map(function (b) {
          var ids = grup[b], q = ids.reduce(function (s, i) { return s + L[i].qty; }, 0);
          return el('div', { class: 'card section pa-bin' + (b ? '' : ' pa-kosong') },
            el('div', { class: 'card-head' }, el('h3', { text: b || 'Belum ada bin — isi manual' }), el('span', { class: 'tag' + (/^S/.test(b) ? ' tag-good' : ''), text: (b ? (/^S/.test(b) ? 'Selling area · ' : 'Gudang · ') : '') + q + ' pcs' })),
            el('div', { class: 'pa-list' }, ids.map(function (i) {
              var x = L[i];
              var qIn = el('input', { type: 'number', min: 0, step: 1, value: x.qty, class: 'pa-q', 'aria-label': 'Qty ' + x.sku });
              qIn.addEventListener('change', function () { x.qty = Math.max(0, Math.floor(Number(qIn.value) || 0)); simpan(); gambar(); });
              var bIn = el('input', { value: x.bin, list: 'pa-bins', class: 'pa-b', placeholder: 'Bin', 'aria-label': 'Bin ' + x.sku });
              bIn.addEventListener('change', function () { x.bin = bIn.value.trim().toUpperCase(); simpan(); gambar(); });
              return el('div', { class: 'pa-row' },
                el('div', { class: 'pa-info' }, el('b', { text: x.sku }), el('span', { text: [x.nama, x.warna, x.ukuran].filter(Boolean).join(' · ') || '—' }),
                  el('small', { class: 'muted' }, x.peran === 'display' ? el('span', { class: 'na-tag na-new', text: 'DISPLAY' }) : null, ' ' + x.alasan)),
                el('div', { class: 'pa-edit' }, qIn, bIn));
            })));
        }));
    }
  }

  /* ---------- Buat STO (template STO Enquiry dari scan SKU + bin terbaru) ---------- */
  var STO_PAKAI_KEY = 'hub2299.stoPakai';
  function stoWaktuFile(f) { // export_by_bin_17112026_131713.xlsx -> 2026-11-17 13:17
    var m = String(f || '').match(/(\d{2})(\d{2})(\d{4})_(\d{2})(\d{2})(\d{2})/);
    return m ? m[3] + '-' + m[2] + '-' + m[1] + ' ' + m[4] + ':' + m[5] : '';
  }
  function viewBuatSto(v) {
    pageHead(v, 'Buat STO', 'Scan atau tempel kode SKU, Basecamp mengisi bin dari stok By Bin terbaru, lalu unduh file template STO Enquiry untuk diimport ke CARE.');
    var status = el('div', { class: 'card sto-status' }, skel(1));
    var namaIn = el('input', { type: 'text', placeholder: 'Contoh: Retur Bazar Apparel Koli 1', maxlength: 60 });
    var skuIn = el('textarea', { rows: 8, class: 'sto-sku', placeholder: 'Satu SKU per baris (scan 2x = 2 pcs).\nBisa juga "SKU qty", mis. 910010397006 3', spellcheck: 'false' });
    var hasil = el('div');
    var bin = null, upload = null, rusak = false;
    var info = el('span', { class: 'sto-hitung muted' });
    skuIn.addEventListener('input', function () { var x = bacaSku(skuIn.value); info.textContent = x.n ? x.n + ' SKU · ' + x.pcs + ' pcs' : ''; });
    var dz = dropZone({ accept: '.xlsx,.xls,.csv', kecil: true, icon: 'file', judul: 'Atau ambil dari file Excel', ket: 'Kolom pertama SKU, kolom kedua qty (opsional)', onFiles: function (fs) {
      if (!window.XLSX) { toast('Pembaca Excel belum termuat', true); return; }
      fs[0].arrayBuffer().then(function (buf) {
        var wb = XLSX.read(buf, { type: 'array' }), aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
        var baris = aoa.map(function (r) { return [String(r[0] || '').trim(), String(r[1] || '').trim()].join(' ').trim(); }).filter(function (t) { return /^\d{6,}/.test(t); });
        skuIn.value = (skuIn.value.trim() ? skuIn.value.trim() + '\n' : '') + baris.join('\n');
        if (!namaIn.value) namaIn.value = fs[0].name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ');
        skuIn.dispatchEvent(new Event('input'));
        toast(baris.length + ' baris SKU diambil dari file');
      }).catch(function (e) { toast(e.message, true); });
    } });
    var btn = el('button', { type: 'button', class: 'btn btn-primary btn-block', onclick: proses }, icon('check'), 'Isi bin & buat STO');
    v.append(status,
      el('div', { class: 'card section' },
        el('div', { class: 'field' }, el('label', { text: 'Nama STO / koli' }), namaIn),
        el('div', { class: 'field' }, el('label', null, 'Daftar SKU ', info), skuIn), dz,
        el('div', { class: 'sto-opsi' }, el('span', { class: 'muted', text: 'Jenis barang:' }),
          segmented([['bagus', 'Barang bagus'], ['rusak', 'Barang rusak (WX-DM)']], 'bagus', function (x) { rusak = x === 'rusak'; })),
        el('p', { class: 'muted sto-catatan', text: 'Bin yang dipakai: gudang WA, gudang Footwear WF, dan bin Damage WX-DM. Barang di selling area (bin berawalan S: SA, SB, SC, SH, …) tidak bisa dibuat STO, jadi ditandai dan tidak masuk file.' }),
        btn),
      hasil);

    function bacaSku(t) {
      var butuh = {}, urut = [];
      String(t || '').split(/\r?\n/).forEach(function (ln) {
        var m = ln.trim().match(/^(\d{6,})(?:\.0)?(?:[\s,;\t]+(\d+))?/);
        if (!m) return;
        if (!(m[1] in butuh)) { butuh[m[1]] = 0; urut.push(m[1]); }
        butuh[m[1]] += m[2] ? Number(m[2]) : 1;
      });
      var pcs = 0; urut.forEach(function (k) { pcs += butuh[k]; });
      return { butuh: butuh, urut: urut, n: urut.length, pcs: pcs };
    }
    function pakaiLama() {
      try { var x = JSON.parse(localStorage.getItem(STO_PAKAI_KEY) || 'null'); return x && upload && x.file === upload.file ? x : { file: upload ? upload.file : '', daftar: [] }; } catch (e) { return { file: '', daftar: [] }; }
    }
    function simpanPakai(nama, rows) {
      var x = pakaiLama(); x.file = upload ? upload.file : ''; x.daftar = x.daftar.filter(function (d) { return d.nama !== nama; });
      x.daftar.push({ nama: nama, waktu: new Date().toISOString(), rows: rows.map(function (r) { return [r.sku, r.bin, r.qty]; }) });
      try { localStorage.setItem(STO_PAKAI_KEY, JSON.stringify(x)); } catch (e) {}
    }
    function gambarStatus(pesan) {
      var w = upload ? stoWaktuFile(upload.file) : '', umurJam = w ? (Date.now() - new Date(w.replace(' ', 'T') + ':00+07:00').getTime()) / 3600000 : 99;
      var lama = pakaiLama().daftar;
      status.replaceChildren(
        el('div', { class: 'sto-st-head' },
          el('div', null, el('b', { text: 'Stok By Bin yang dipakai' }),
            el('p', { class: 'sub', text: upload ? 'Export CARE ' + (w ? fTime(w) : upload.file) + ' · masuk ' + fTime(upload.waktu) + ' · ' + upload.oleh : 'Belum ada data By Bin' })),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { segarkan(true); } }, icon('refresh'), 'Cek terbaru')),
        umurJam > 3 ? el('p', { class: 'sto-warn', text: 'Data stok sudah ' + (umurJam > 48 ? Math.round(umurJam / 24) + ' hari' : Math.round(umurJam) + ' jam') + '. Supaya bin akurat, export dulu "Inventory View By Bin" di CARE; Basecamp mengambilnya otomatis dari email, lalu tekan Cek terbaru.' }) : null,
        pesan ? el('p', { class: 'muted sto-pesan', text: pesan }) : null,
        lama.length ? el('p', { class: 'muted sto-pesan' }, 'Stok yang sudah dipakai STO sebelumnya ikut dikurangi: ' + lama.map(function (d) { return d.nama; }).join(', ') + '. ',
          el('button', { type: 'button', class: 'link-btn', text: 'Reset', onclick: function () { try { localStorage.removeItem(STO_PAKAI_KEY); } catch (e) {} gambarStatus(); } })) : null);
    }
    function segarkan(manual) {
      status.querySelector('.sto-st-head button') && (status.querySelector('.sto-st-head button').disabled = true);
      return api('binSegarkan').then(function (r) {
        var ganti = !upload || !r.upload || r.upload.file !== upload.file || r.upload.waktu !== upload.waktu;
        upload = r.upload;
        var p = /^By Bin export/.test(r.pesan) ? 'Stok terbaru dari email baru saja diambil.' : /GAGAL/.test(r.pesan) ? r.pesan : (manual ? 'Tidak ada export By Bin yang lebih baru di email.' : '');
        if (ganti || !bin) return api('binData').then(function (d) { bin = d; gambarStatus(p); if (hasil.firstChild && manual) proses(); });
        gambarStatus(p);
      }).catch(function (e) { status.replaceChildren(errBox(e)); });
    }
    function proses() {
      var namaSto = namaIn.value.trim() || 'STO ' + todayJkt();
      var x = bacaSku(skuIn.value);
      if (!x.n) { toast('Isi dulu daftar SKU', true); return; }
      if (!bin) { toast('Data By Bin belum termuat', true); return; }
      var K = {}; bin.kolom.forEach(function (k, i) { K[k] = i; });
      var stok = {}, nama = {}, selling = {};
      bin.rows.forEach(function (r) {
        var s = String(r[K.sku]), a = Number(r[K.available]) || 0, b = String(r[K.bin]);
        nama[s] = r[K.nama];
        if (a <= 0) return;
        if (/^S/i.test(b)) { (selling[s] = selling[s] || []).push(b + ': ' + a + ' pcs'); return; } // selling area: tidak bisa STO
        (stok[s] = stok[s] || []).push({ bin: b, zona: String(r[K.zona]), dm: /^WX-DM/i.test(b) || r[K.zona] === 'Damage', sisa: a, awal: a });
      });
      pakaiLama().daftar.filter(function (d) { return d.nama !== namaSto; }).forEach(function (d) {
        d.rows.forEach(function (q) { (stok[q[0]] || []).forEach(function (b) { if (b.bin === q[1]) b.sisa = Math.max(0, b.sisa - q[2]); }); });
      });
      var rows = [], tidakAda = [], kurang = [];
      x.urut.forEach(function (sku) {
        var n = x.butuh[sku], bs = (stok[sku] || []).slice();
        if (!nama[sku]) { tidakAda.push(sku); return; }
        // barang bagus: bin biasa dulu; barang rusak: bin Damage (WX-DM) dulu; lalu stok terbanyak
        bs.sort(function (a, b) { if (a.dm !== b.dm) return (rusak ? b.dm : a.dm) ? 1 : -1; return b.sisa - a.sisa; });
        var alt = bs.map(function (b) { return b.bin; });
        bs.forEach(function (b) {
          if (n <= 0 || b.sisa <= 0) return;
          var t = Math.min(n, b.sisa); n -= t; b.sisa -= t;
          rows.push({ sku: sku, nama: nama[sku], qty: t, bin: b.bin, zona: b.zona, dm: b.dm, alt: alt, pecah: false });
        });
        var r0 = rows.filter(function (r) { return r.sku === sku; });
        if (r0.length > 1) r0.forEach(function (r) { r.pecah = true; });
        if (n > 0) kurang.push({ sku: sku, nama: nama[sku], kurang: n, minta: x.butuh[sku], selling: selling[sku] || [] });
      });
      gambarHasil(namaSto, rows, tidakAda, kurang);
    }
    function gambarHasil(namaSto, rows, tidakAda, kurang) {
      var pcs = 0; rows.forEach(function (r) { pcs += r.qty; });
      var multi = rows.filter(function (r) { return r.alt.length > 1; }).length;
      var dmBeda = rows.filter(function (r) { return r.dm !== rusak; }).length;
      var diSelling = kurang.filter(function (k) { return k.selling.length; }), habis = kurang.filter(function (k) { return !k.selling.length; });
      var unduh = function () {
        if (!window.XLSX) { toast('Pembuat Excel belum termuat, coba lagi', true); return; }
        var aoa = [['skucode', 'tf_qty', 'bin_code']].concat(rows.map(function (r) { return [Number(r.sku), r.qty, r.bin]; }));
        var ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 16 }, { wch: 8 }, { wch: 16 }];
        aoa.forEach(function (r, i) { if (i) { var c = ws[XLSX.utils.encode_cell({ r: i, c: 0 })]; if (c) c.z = '0'; } });
        var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'STO Enquiry');
        XLSX.writeFile(wb, ('sto-enquiry_' + namaSto).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_') + '.xlsx');
        simpanPakai(namaSto, rows); gambarStatus(); toast('File STO diunduh');
      };
      hasil.replaceChildren(el('div', { class: 'card section' },
        el('div', { class: 'card-head' }, el('div', null, el('h3', { text: namaSto }), el('p', { class: 'sub', text: rows.length + ' baris · ' + fNum(pcs) + ' pcs' })),
          el('button', { type: 'button', class: 'btn btn-primary btn-sm', disabled: rows.length ? null : true, onclick: unduh }, icon('download'), 'Unduh file STO')),
        tidakAda.length ? el('div', { class: 'sto-alert bad' }, el('b', { text: tidakAda.length + ' SKU tidak ada di stok toko (tidak dimasukkan): ' }), tidakAda.join(', ')) : null,
        diSelling.length ? el('div', { class: 'sto-alert bad' }, el('b', { text: diSelling.length + ' SKU (masih) ada di selling area, tidak bisa dibuat STO: ' }),
          el('ul', { class: 'sto-ul' }, diSelling.map(function (k) { return el('li', null, el('b', { text: k.sku }), ' ' + k.nama + ' — butuh ' + k.minta + ' pcs, ' + (k.kurang === k.minta ? 'di gudang tidak ada' : 'di gudang kurang ' + k.kurang) + '; ada di selling area ' + k.selling.join(', ')); })),
          el('span', { text: 'Pindahkan dulu ke bin gudang (direct move / putaway) di CARE, export By Bin lagi, lalu buat ulang STO untuk SKU ini.' })) : null,
        habis.length ? el('div', { class: 'sto-alert bad' }, el('b', { text: 'Stok di bin gudang kurang dari jumlah scan: ' }), habis.map(function (k) { return k.sku + ' (' + k.nama + ') minta ' + k.minta + ', kurang ' + k.kurang; }).join(' · ')) : null,
        dmBeda ? el('div', { class: 'sto-alert' }, el('b', { text: dmBeda + ' baris memakai bin ' + (rusak ? 'biasa (bukan WX-DM)' : 'Damage WX-DM') + '. ' }), rusak ? 'Stok di bin Damage tidak cukup, jadi diambil dari bin gudang biasa. Pastikan memang barang itu yang dikirim.' : 'Stok bagus di gudang tidak cukup, jadi diambil dari bin Damage. Pastikan memang barang rusak yang dikirim.') : null,
        multi ? el('div', { class: 'sto-alert' }, el('b', { text: multi + ' baris SKU-nya ada di lebih dari satu bin. ' }), 'Cek fisik barang diambil dari bin mana; kalau beda, ganti bin di tabel sebelum mengunduh.') : null,
        el('div', { class: 'tbl-wrap sto-wrap' }, el('table', { class: 't sto-tbl' },
          el('thead', null, el('tr', null, ['#', 'SKU', 'Nama', 'Qty', 'Bin'].map(function (h) { return el('th', { text: h }); }))),
          el('tbody', null, rows.map(function (r, i) {
            var sel = r.alt.length > 1 ? el('select', { 'aria-label': 'Bin ' + r.sku }, r.alt.map(function (b) { return el('option', { value: b, text: b, selected: b === r.bin ? true : null }); })) : null;
            if (sel) sel.addEventListener('change', function () { r.bin = sel.value; });
            return el('tr', { class: r.pecah ? 'sto-pecah' : '' }, el('td', { class: 'num', text: i + 1 }), el('td', { class: 'num', text: r.sku }), el('td', { text: r.nama }),
              el('td', { class: 'num', text: r.qty }), el('td', null, sel || el('span', { text: r.bin }), r.pecah ? el('small', { class: 'muted', text: ' dipecah' }) : null));
          }))))));
      hasil.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    segarkan(false);
  }

  /* ---------- To-Do Harian tim ---------- */
  var TODO_AUTO = { video_open: 'Video opening di Dokumentasi', video_close: 'Video closing di Dokumentasi', setor: 'Setoran di laporan CARE', bap: 'BAP Kas closing tersimpan' };
  function viewTodo(v) {
    pageHead(v, 'To-Do Harian', 'Checklist tugas per shift sesuai jadwal. Centang saat selesai; tugas yang tidak tercentang beri keterangan.');
    var tgl = todayJkt(), lihat = null; // lihat = key orang yang sedang dibuka (admin)
    var todoFilt = 'semua', todoBuka = {};
    var box = el('div', null, skel(3));
    v.append(box);
    function muat() {
      api('todoHari', { tanggal: tgl }).then(gambar).catch(function (e) { box.replaceChildren(errBox(e)); });
    }
    function gambar(d) {
      var T = {}; d.tpl.forEach(function (t) { T[t.id] = t; });
      var selesai = function (p, t) {
        var dn = d.done[t.id] || {};
        if (t.tipe === 'semua') return dn[p.key] ? { nama: p.nama, waktu: dn[p.key].waktu } : null;
        var k = Object.keys(dn)[0];
        if (k) return { nama: dn[k].nama, waktu: dn[k].waktu, orangLain: k !== p.key };
        if (t.auto && d.auto[t.auto]) return { nama: d.auto[t.auto].nama, waktu: d.auto[t.auto].waktu, auto: true };
        return null;
      };
      var hitung = function (p) {
        var w = 0, s = 0;
        p.ids.forEach(function (id) { var t = T[id]; if (!t || t.kondisional) return; w++; if (selesai(p, t)) s++; });
        return { w: w, s: s, pct: w ? Math.round(s / w * 100) : 0 };
      };
      var me = d.orang.filter(function (p) { return p.key === d.saya; })[0];
      var buka = d.orang.filter(function (p) { return p.key === lihat; })[0] || me;
      var nav = el('div', { class: 'todo-nav' },
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': 'Hari sebelumnya', onclick: function () { tgl = addDays(tgl, -1); box.replaceChildren(skel(3)); muat(); } }, '‹'),
        el('b', { text: tglBapLabel(tgl) + (tgl === d.hariIni ? ' · hari ini' : '') }),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': 'Hari berikutnya', disabled: tgl >= d.hariIni ? true : null, onclick: function () { if (tgl < d.hariIni) { tgl = addDays(tgl, 1); box.replaceChildren(skel(3)); muat(); } } }, '›'),
        tgl !== d.hariIni ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Hari ini', onclick: function () { tgl = d.hariIni; box.replaceChildren(skel(3)); muat(); } }) : null);
      // ringkasan tim
      var tim = el('div', { class: 'card section' }, el('div', { class: 'card-head td-timhead' }, el('h3', { text: 'Tim hari itu' }),
          el('div', { class: 'row-btns' }, d.sheet ? el('a', { class: 'btn btn-ghost btn-sm', href: d.sheet, target: '_blank', rel: 'noopener' }, icon('file'), 'Lihat sheet') : null,
            d.admin ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: rekap }, icon('chart'), 'Rekap') : null,
            d.admin ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: editTpl }, icon('list'), 'Template') : null)),
        d.orang.length ? el('div', { class: 'todo-tim' }, d.orang.map(function (p) {
          var h = hitung(p), aktif = buka && buka.key === p.key;
          return el('button', { type: 'button', class: 'todo-org' + (aktif ? ' on' : '') + (p.off ? ' off' : ''), disabled: p.off || (!d.admin && p.key !== d.saya) ? true : null,
            onclick: function () { lihat = p.key; gambar(d); } },
            el('b', { text: titleCase(p.nama) }), el('span', { text: p.shift + (p.off ? '' : ' · ' + h.s + '/' + h.w) }), p.off ? null : bar(h.s, h.w, h.pct >= 90 ? 'good' : h.pct >= 60 ? '' : 'hot'));
        })) : el('p', { class: 'muted', text: 'Jadwal hari ini belum ada di sheet jadwal.' }));
      // checklist orang yang dibuka
      var cek = null;
      if (buka && !buka.off) {
        var bolehUbah = (buka.key === d.saya || d.admin) && d.menit >= 0;
        var ts = buka.ids.map(function (id) { return T[id]; }).filter(Boolean).sort(function (a, b) { return a.mulai - b.mulai || a.urut - b.urut; });
        var grup = []; ts.forEach(function (t) { var g = grup[grup.length - 1]; if (!g || g.jam !== t.jam) grup.push(g = { jam: t.jam, mulai: t.mulai, selesai: t.selesai, ts: [] }); g.ts.push(t); });
        var h = hitung(buka), telatN = 0;
        ts.forEach(function (t) { if (!t.kondisional && !selesai(buka, t) && t.selesai + 30 <= d.menit) telatN++; });
        var mulaiS = ts.length ? ts[0].mulai : 0, akhirS = ts.length ? Math.max.apply(null, ts.map(function (t) { return t.selesai; })) : 0;
        var ring = el('div', { class: 'td-ring', html: '<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" class="bg"/><circle cx="22" cy="22" r="19" class="fg' + (h.pct >= 90 ? ' ok' : '') + '" stroke-dasharray="' + (119.4 * h.pct / 100).toFixed(1) + ' 119.4"/></svg><b>' + h.pct + '<small>%</small></b>' });
        var ketIn = el('textarea', { rows: 2, placeholder: 'Contoh: sampling ditunda karena barang datang', disabled: bolehUbah ? null : true }, buka.ket ? buka.ket.ket : '');
        var toggle = function (t, on) {
          var dn = d.done[t.id] = d.done[t.id] || {}, simpan = dn[buka.key];
          if (on) dn[buka.key] = { nama: buka.nama, waktu: hhmmM(Math.max(0, d.menit)).replace('.', ':') }; else delete dn[buka.key];
          gambar(d);
          api('todoCek', { tanggal: tgl, id: t.id, on: on, key: buka.key }).catch(function (e) {
            if (simpan) dn[buka.key] = simpan; else delete dn[buka.key];
            gambar(d); toast(e.message, true);
          });
        };
        var blokEl = grup.map(function (g) {
          var tampil = g.ts.filter(function (t) { var s = selesai(buka, t); return todoFilt === 'semua' || (todoFilt === 'belum' ? !s : !!s); });
          if (!tampil.length) return null;
          var wajib = g.ts.filter(function (t) { return !t.kondisional; }), beres = wajib.filter(function (t) { return selesai(buka, t); }).length;
          var semuaBeres = wajib.length && beres === wajib.length, telatG = !semuaBeres && g.selesai + 30 <= d.menit;
          var kini = g.mulai <= d.menit && d.menit < g.selesai;
          var st = semuaBeres ? 'ok' : telatG ? 'telat' : kini ? 'kini' : g.selesai <= d.menit ? 'lewat' : 'nanti';
          var lipat = semuaBeres && !kini && todoFilt === 'semua' && !todoBuka[g.jam];
          return el('section', { class: 'td-blok ' + st },
            el('div', { class: 'td-rail' }, el('i')),
            el('div', { class: 'td-isi' },
              el('button', { type: 'button', class: 'td-bh', 'aria-expanded': String(!lipat), onclick: function () { if (semuaBeres) { todoBuka[g.jam] = lipat; gambar(d); } } },
                el('span', { class: 'td-jam', text: g.jam.replace(/:/g, '.') }),
                kini ? el('span', { class: 'td-pill now', text: 'Sekarang' }) : telatG ? el('span', { class: 'td-pill late', text: 'Terlambat' }) : null,
                el('span', { class: 'td-cnt', text: !wajib.length ? 'Opsional' : semuaBeres ? 'Selesai ✓' : beres + '/' + wajib.length })),
              lipat ? null : el('div', { class: 'td-list' }, tampil.map(function (t) {
                var s = selesai(buka, t), telat = !s && !t.kondisional && t.selesai + 30 <= d.menit;
                var kunci = !bolehUbah || (s && (s.auto || s.orangLain));
                var meta = s ? (s.auto ? 'Otomatis · ' + TODO_AUTO[t.auto] + (s.waktu ? ' · ' + s.waktu : '') : (s.orangLain ? 'Dikerjakan ' + titleCase(s.nama) : 'Selesai') + (s.waktu ? ' · ' + s.waktu : ''))
                  : t.kondisional ? 'Kondisional, kerjakan bila perlu' : telat ? 'Belum dicentang' : t.tipe === 'semua' ? 'Wajib tiap orang' : 'Cukup satu orang';
                return el('button', { type: 'button', class: 'td-item' + (s ? ' done' : '') + (telat ? ' late' : '') + (t.kondisional ? ' opt' : ''), role: 'checkbox', 'aria-checked': String(!!s), disabled: kunci ? true : null,
                  onclick: function () { toggle(t, !s); } },
                  el('span', { class: 'td-box', html: s ? IC.check : '' }),
                  el('span', { class: 'td-txt' }, el('span', { class: 'td-nama', text: todoKalimat(t.tugas) }), el('span', { class: 'td-meta', text: meta })),
                  t.auto && !s ? el('span', { class: 'td-tag', text: 'Auto' }) : null);
              }))));
        });
        cek = el('div', { class: 'card section td-card' },
          el('div', { class: 'td-top' }, ring,
            el('div', { class: 'td-judul' },
              el('h3', { text: buka.key === d.saya ? 'Tugas saya' : 'Tugas ' + titleCase(buka.nama) }),
              el('p', { text: 'Shift ' + buka.shift + (ts.length ? ' · ' + hhmmM(mulaiS) + '–' + hhmmM(akhirS) : '') }),
              el('div', { class: 'td-stat' },
                el('span', { class: 'ok', text: h.s + ' selesai' }),
                el('span', { text: (h.w - h.s) + ' sisa' }),
                telatN ? el('span', { class: 'late', text: telatN + ' terlambat' }) : null))),
          el('div', { class: 'td-filter' }, segmented([['semua', 'Semua'], ['belum', 'Belum'], ['selesai', 'Selesai']], todoFilt, function (f) { todoFilt = f; gambar(d); })),
          el('div', { class: 'td-time' }, blokEl.filter(Boolean).length ? blokEl : el('p', { class: 'muted td-kosong', text: todoFilt === 'belum' ? 'Semua tugas sudah dicentang. Mantap!' : 'Belum ada tugas yang dicentang.' })),
          el('div', { class: 'td-ket' }, el('label', { text: 'Keterangan tugas yang tidak tercentang' }), ketIn,
            bolehUbah ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function (e) {
              var b = e.currentTarget; b.disabled = true;
              api('todoKet', { tanggal: tgl, key: buka.key, ket: ketIn.value }).then(function () { toast('Keterangan disimpan'); b.disabled = false; }).catch(function (er) { b.disabled = false; toast(er.message, true); });
            } }, icon('check'), 'Simpan') : null));
      } else if (buka && buka.off) {
        cek = el('div', { class: 'card section' }, el('p', { class: 'muted', text: titleCase(buka.nama) + ' ' + buka.shift + ' hari itu.' }));
      } else if (!d.admin) {
        cek = el('div', { class: 'card section' }, el('p', { class: 'muted', text: 'Namamu tidak ada di jadwal hari itu. Kalau seharusnya ada, minta admin menyamakan nama jadwal di Akun Tim.' }));
      }
      var off = d.orang.filter(function (p) { return p.off; });
      box.replaceChildren(nav, cek || el('div'), tim, off.length ? el('p', { class: 'muted', style: 'margin:4px 2px', text: 'OFF / tidak masuk: ' + off.map(function (p) { return titleCase(p.nama) + ' (' + p.kode + ')'; }).join(', ') }) : null);
    }
    var TD_KAPITAL = /^(MOM|SKU|VM|PIC|BAP|CRM|PO|RO|SOH|STO|POS|AC|ATK|DSR|SL|RA|WA|IG|QR|ID|OK)$/;
    function todoKalimat(x) {
      var w = String(x || '').toLowerCase().split(' ').map(function (k) { return TD_KAPITAL.test(k.toUpperCase().replace(/[^A-Z]/g, '')) ? k.toUpperCase() : k; }).join(' ');
      return w.charAt(0).toUpperCase() + w.slice(1);
    }
    function hhmmM(m) { return ('0' + Math.floor(m / 60)).slice(-2) + '.' + ('0' + (m % 60)).slice(-2); }
    function rekap() {
      var back = el('div', { class: 'modal-back', onclick: function (e) { if (e.target === back) back.remove(); } });
      var isi = el('div', null, skel(3));
      back.append(el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, el('h3', { text: 'Rekap to-do 7 hari' }), isi,
        el('div', { class: 'row-btns', style: 'margin-top:12px' }, el('button', { type: 'button', class: 'btn btn-ghost', text: 'Tutup', onclick: function () { back.remove(); } }))));
      document.body.append(back);
      api('todoRekap', { sampai: tgl }).then(function (r) {
        isi.replaceChildren(el('p', { class: 'sub', text: dShort(r.dari) + ' – ' + dShort(r.sampai) + ' · tugas kondisional tidak dihitung' }),
          r.orang.length ? el('div', { class: 'todo-rekap' }, r.orang.map(function (o) {
            return el('div', { class: 'todo-rk' }, el('div', { class: 'todo-rk-h' }, el('b', { text: titleCase(o.nama) }), el('span', { class: 'num', text: o.persen + '% · ' + o.selesai + '/' + o.wajib + ' · ' + o.hari + ' hari' })),
              bar(o.selesai, o.wajib, o.persen >= 90 ? 'good' : o.persen >= 60 ? '' : 'hot'),
              o.lewat.length ? el('small', { class: 'muted', text: 'Sering terlewat: ' + o.lewat.map(function (x) { return x[0].toLowerCase() + ' (' + x[1] + '×)'; }).join(', ') }) : null);
          })) : el('p', { class: 'muted', text: 'Belum ada data.' }));
      }).catch(function (e) { isi.replaceChildren(errBox(e)); });
    }
    function editTpl() {
      var back = el('div', { class: 'modal-back' }), isi = el('div', null, skel(3)), rows = [];
      back.append(el('div', { class: 'modal todo-tpl-modal', role: 'dialog', 'aria-modal': 'true' }, el('h3', { text: 'Template to-do' }),
        el('p', { class: 'sub', text: 'Ubah jam, nama tugas, tipe (tiap orang / cukup 1 orang) dan tandai tugas kondisional. Middle otomatis mengambil tugas yang jamnya masuk jam middle.' }), isi));
      document.body.append(back);
      api('todoTplGet').then(function (tpl) {
        rows = tpl.filter(function (t) { return t.shift === 'PD' || t.shift === 'SB'; }).map(function (t) { return Object.assign({}, t); });
        function render() {
          var tabel = ['PD', 'SB'].map(function (sh) {
            return el('div', { class: 'todo-tpl-sh' }, el('h4', { text: sh === 'PD' ? 'Shift pagi' : 'Shift siang' }),
              rows.filter(function (r) { return r.shift === sh; }).map(function (r) {
                var jam = el('input', { value: r.jam, class: 'tt-jam', 'aria-label': 'Jam' }); jam.addEventListener('input', function () { r.jam = jam.value; });
                var tg = el('input', { value: r.tugas, class: 'tt-tugas', 'aria-label': 'Tugas' }); tg.addEventListener('input', function () { r.tugas = tg.value; });
                var tp = el('select', { class: 'tt-tipe', 'aria-label': 'Tipe' }, el('option', { value: 'satu', text: '1 orang' }), el('option', { value: 'semua', text: 'tiap orang' })); tp.value = r.tipe; tp.addEventListener('change', function () { r.tipe = tp.value; });
                var kd = el('input', { type: 'checkbox', checked: r.kondisional ? true : null, 'aria-label': 'Kondisional' }); kd.addEventListener('change', function () { r.kondisional = kd.checked ? 1 : 0; });
                return el('div', { class: 'tt-row' }, jam, tg, tp, el('label', { class: 'tt-k' }, kd, 'kondisional'),
                  el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Naik', text: '↑', onclick: function () { var i = rows.indexOf(r); if (i > 0) { rows.splice(i, 1); rows.splice(i - 1, 0, r); render(); } } }),
                  el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Hapus', text: '✕', onclick: function () { rows.splice(rows.indexOf(r), 1); render(); } }));
              }),
              el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '+ Tambah tugas', onclick: function () { var last = rows.filter(function (r) { return r.shift === sh; }).slice(-1)[0]; rows.push({ shift: sh, jam: last ? last.jam : '08:00 - 09:00', tugas: '', tipe: 'satu', kondisional: 0 }); render(); } }));
          });
          isi.replaceChildren.apply(isi, tabel.concat([el('div', { class: 'row-btns', style: 'margin-top:12px' },
            el('button', { type: 'button', class: 'btn btn-primary', onclick: function (e) {
              var b = e.currentTarget; b.disabled = true;
              api('todoTplSave', { rows: rows.filter(function (r) { return String(r.tugas).trim(); }) }).then(function () { toast('Template disimpan'); back.remove(); muat(); }).catch(function (er) { b.disabled = false; toast(er.message, true); });
            } }, icon('check'), 'Simpan template'),
            el('button', { type: 'button', class: 'btn btn-ghost', text: 'Batal', onclick: function () { back.remove(); } }))]));
        }
        render();
      }).catch(function (e) { isi.replaceChildren(errBox(e)); });
    }
    muat();
  }

  /* ---------- Sinkron master artikel di latar (admin, komputer) ---------- */
  var masterBusy = false;
  function masterProgress(txt, pct) {
    var p = $('#master-prog');
    if (txt == null) { if (p) p.remove(); return; }
    if (!p) { p = el('div', { id: 'master-prog', class: 'master-prog' }, el('span', { class: 'mp-spin' }), el('span', { class: 'mp-t' }), el('i')); document.body.appendChild(p); }
    p.querySelector('.mp-t').textContent = txt;
    p.querySelector('i').style.width = Math.round((pct || 0) * 100) + '%';
  }
  function masterSync(manual) {
    if (masterBusy || !isAdmin()) return;
    if (!window.MasterXlsx || !MasterXlsx.supported()) { if (manual) toast('Browser ini belum mendukung pembacaan file besar. Pakai Chrome terbaru di komputer.', true); return; }
    masterBusy = true;
    var file, claim;
    masterProgress('Master artikel: menyiapkan…', 0.02);
    api('masterClaim').then(function (c) {
      claim = c; file = c.file;
      var parts = [], i = 0;
      function next() {
        if (i >= c.chunks) return Promise.resolve();
        masterProgress('Master artikel: mengambil file ' + (i + 1) + '/' + c.chunks + '…', 0.05 + 0.45 * i / c.chunks);
        var tries = 0;
        function get() {
          return api('masterChunk', { id: file.id, i: i }).then(function (r) {
            if (!r || typeof r.data !== 'string') throw new Error('Respons potongan file kosong');
            return r;
          }).catch(function (err) { if (++tries < 3) return new Promise(function (ok) { setTimeout(ok, 1500 * tries); }).then(get); throw err; });
        }
        return get().then(function (r) { parts.push(MasterXlsx.b64ToBytes(r.data)); i++; return next(); });
      }
      return next().then(function () {
        var n = parts.reduce(function (s, p) { return s + p.length; }, 0), u8 = new Uint8Array(n), o = 0;
        parts.forEach(function (p) { u8.set(p, o); o += p.length; });
        var gens = {}; c.generics.forEach(function (g) { gens[g] = 1; });
        var limit = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10);
        return MasterXlsx.processMaster(u8, {
          keep: function (g, terbaru) { return gens[g] || (terbaru && terbaru >= limit); },
          onProgress: function (p) { masterProgress('Master artikel: membaca ' + Math.round(p * 100) + '%…', 0.5 + 0.35 * p); }
        });
      });
    }).then(function (res) {
      var rows = res.rows, size = 2500, parts = Math.max(1, Math.ceil(rows.length / size)), k = 0;
      var sk = res.skus || [], sSize = 6000, sParts = Math.ceil(sk.length / sSize), j = 0;
      function sendSku() { // indeks SKU dulu, lalu master varian (masterSave terakhir menandai selesai)
        if (j >= sParts) return Promise.resolve();
        masterProgress('Master artikel: indeks SKU ' + (j + 1) + '/' + sParts + '…', 0.85 + 0.05 * j / sParts);
        return api('masterSkuSave', { id: file.id, part: j, rows: sk.slice(j * sSize, (j + 1) * sSize) }).then(function () { j++; return sendSku(); });
      }
      function send() {
        if (k >= parts) return Promise.resolve();
        masterProgress('Master artikel: menyimpan ' + (k + 1) + '/' + parts + '…', 0.85 + 0.15 * k / parts);
        return api('masterSave', { id: file.id, part: k, rows: rows.slice(k * size, (k + 1) * size), selesai: k === parts - 1, artikel: res.artikel, sku: sk.length }).then(function () { k++; return send(); });
      }
      return sendSku().then(send).then(function () {
        masterProgress(null); masterBusy = false;
        S.master = null; S.bin = null; S.lap = {};
        toast('Master artikel diperbarui · ' + fNum(rows.length) + ' varian');
        loadNotif(true);
        if (S.onMasterDone) S.onMasterDone();
        if (/^(stokart|display|cari|produk)$/.test(current())) render();
      });
    }).catch(function (err) {
      masterProgress(null); masterBusy = false;
      if (claim) api('masterFail', { pesan: err.message || String(err) }).catch(function () {});
      if (manual || claim) toast('Master artikel gagal dimuat: ' + (err.message || err), true);
    });
  }
  function masterAuto() {
    if (S.masterAutoDone || !isAdmin() || window.innerWidth < 960) return;
    S.masterAutoDone = true;
    setTimeout(function () {
      api('masterStatus').then(function (m) { if (m.pending && m.pending.ready && !m.proses) masterSync(false); }).catch(function () {});
    }, 4000);
  }

  /* ---------- New Arrival di Produk & Promo ---------- */
  function naSalesCard(d, K) {
    var box = el('div', { class: 'card section' }, el('h3', { text: 'New Arrival & segmen' }), el('div', { class: 'skel', style: 'margin-top:10px;min-height:80px' }));
    loadMaster().then(function (M) {
      if (!M.info) { box.replaceChildren(el('h3', { text: 'New Arrival & segmen' }), el('p', { class: 'muted', text: 'Master artikel belum dimuat. Label New Arrival dan pecahan gender, activity, season akan tampil setelah master dimuat.' })); return; }
      var col = K === 2 ? 2 : 3;
      var list = (d.varian || []).map(function (x) {
        var a = M.of(x[0]) || {};
        var umur = a.dibuat ? daysAgo(a.dibuat, M.today) : null;
        return { varian: x[0], q: x[1], s: x[col], a: a, isNew: umur != null && umur >= 0 && umur <= M.naHari };
      });
      var total = list.reduce(function (s, x) { return s + x.s; }, 0);
      var na = list.filter(function (x) { return x.isNew; });
      var naS = na.reduce(function (s, x) { return s + x.s; }, 0);
      var prodName = {}; d.produk.forEach(function (p) { prodName[String(p[0]).slice(0, 9)] = p[1]; });
      var seg = S.naSeg || 'gender';
      var segBox = el('div');
      function drawSeg() {
        var G = {};
        list.forEach(function (x) { var k = (x.a && x.a[seg]) || '(tidak ada)'; G[k] = (G[k] || 0) + x.s; });
        var ks = Object.keys(G).sort(function (a, b) { return G[b] - G[a]; }).slice(0, 8);
        segBox.replaceChildren(el('div', { class: 'hb' }, ks.map(function (k) {
          return el('div', { class: 'hb-row' }, el('span', { class: 'hb-lbl', text: k }), bar(G[k], G[ks[0]], 'hot'), el('b', { class: 'num', text: fPct(total ? G[k] / total : 0) }));
        })));
      }
      var topNa = na.slice().sort(function (a, b) { return b.s - a.s; }).slice(0, 10);
      box.replaceChildren(
        el('div', { class: 'card-head' }, el('h3', { text: 'New Arrival & segmen' }), dlBtn(function () {
          xlsxDownload('Sales per varian ' + bulanLabel(d.bulan), [{ name: 'Per varian', rows: [['Varian', 'Nama', 'NEW', 'Season', 'Collection', 'Gender', 'Activity', 'Dibuat', 'Qty', 'Sales']].concat(list.sort(function (a, b) { return b.s - a.s; }).map(function (x) {
            return [x.varian, x.a.nama || prodName[x.varian.split('.')[0]] || '', x.isNew ? 'NEW' : '', x.a.season || '', x.a.collection || '', x.a.gender || '', x.a.activity || '', x.a.dibuat || '', x.q, x.s];
          })) }]);
        })),
        el('div', { class: 'insights' },
          el('div', { class: 'insight good' }, el('span', { text: 'Kontribusi New Arrival' }), el('b', { text: fPct(total ? naS / total : 0) }), el('small', { text: fRpShort(naS) + ' · ' + fNum(na.length) + ' varian NEW terjual' })),
          el('div', { class: 'insight' }, el('span', { text: 'Artikel lama' }), el('b', { text: fPct(total ? 1 - naS / total : 0) }), el('small', { text: 'dibuat lebih dari ' + M.naHari + ' hari lalu' }))),
        el('div', { class: 'grid grid-2', style: 'margin-top:12px' },
          el('div', null, el('h4', { class: 'mini-h', text: 'New Arrival terlaris' }),
            topNa.length ? el('ol', { class: 'prod-list' }, topNa.map(function (x, i) {
              return el('li', null, el('span', { class: 'rank' + (i < 3 ? ' top' : ''), text: i + 1 }),
                el('div', { class: 'ra-main' }, el('div', { class: 'ra-top' }, el('b', { class: 'prod-name', text: titleCase(x.a.nama || prodName[x.varian.split('.')[0]] || x.varian) + ' · ' + (x.varian.split('.')[1] || '') }), el('b', { class: 'num', text: fRpShort(x.s) })),
                  el('div', { class: 'muted', style: 'font-size:12.5px', text: fNum(x.q) + ' pcs · ' + [x.a.season, x.a.collection].filter(Boolean).join(' · ') })));
            })) : el('p', { class: 'muted', text: 'Belum ada New Arrival terjual bulan ini.' })),
          el('div', null, el('h4', { class: 'mini-h', text: 'Sales per segmen' }),
            segmented([['gender', 'Gender'], ['activity', 'Activity'], ['season', 'Season'], ['collection', 'Collection']], seg, function (x) { seg = S.naSeg = x; drawSeg(); }),
            el('div', { style: 'margin-top:12px' }, segBox))));
      drawSeg();
    }).catch(function (e) { box.replaceChildren(el('h3', { text: 'New Arrival & segmen' }), errBox(e)); });
    return box;
  }

  /* ---------- Briefing pagi ---------- */
  var BRIEF_SECS = [['sales', 'Sales kemarin'], ['bulan', 'Posisi bulan ini'], ['tugas', 'Bertugas hari ini'], ['na', 'New Arrival belum dipajang'],
    ['display', 'Display'], ['top', 'Produk terlaris kemarin'], ['fokus', 'Fokus hari ini']];
  function rpTxt(v) { return 'Rp ' + nf.format(Math.round(v || 0)); }
  function rbTxt(v) { return v == null ? '—' : 'Rp ' + nf.format(Math.round(v / 1000)) + 'rb'; }
  function monTxt(ym) { var p = String(ym).split('-'); return BUL3[Number(p[1]) - 1] + ' ' + p[0]; }
  function shortFirst(n) { return titleCase(String(n).split(/\s+/)[0] || n); }

  /** Fokus otomatis berdasarkan analisa PICA. */
  function briefFokus(ctx) {
    var out = [], k = ctx.kpi, cur = k.bulanIni, lal = k.bulanLalu, rk = k.rekor, T = ctx.target;
    var bKey = S.mode === 'netto' ? 'basketN' : 'basketB';
    function gap(v, ref) { return ref && v != null ? (ref - v) / ref : 0; }
    if (cur.upt != null) {
      var refs = [], g = 0;
      if (lal.upt != null && cur.upt < lal.upt) { refs.push('bulan lalu ' + fDec(lal.upt)); g = Math.max(g, gap(cur.upt, lal.upt)); }
      if (rk.upt && cur.upt < rk.upt.nilai) { refs.push('rekor ' + fDec(rk.upt.nilai) + ' ' + monTxt(rk.upt.bulan)); g = Math.max(g, gap(cur.upt, rk.upt.nilai)); }
      if (T.upt && cur.upt < T.upt) { refs.push('target ' + fDec(T.upt)); g = Math.max(g, gap(cur.upt, T.upt)); }
      if (refs.length) out.push({ g: g + 0.001, t: 'UPT ' + fDec(cur.upt) + ' → CROSS-SELLING\n   (' + refs.join(' · ') + ')\n   Tawarkan item pelengkap (kaos kaki, topi, pouch, botol) di setiap transaksi, min. 2 item/struk.' });
    }
    if (cur[bKey] != null) {
      var refs2 = [], g2 = 0;
      if (lal[bKey] != null && cur[bKey] < lal[bKey]) { refs2.push('bulan lalu ' + rbTxt(lal[bKey])); g2 = Math.max(g2, gap(cur[bKey], lal[bKey])); }
      if (rk[bKey] && cur[bKey] < rk[bKey].nilai) { refs2.push('rekor ' + rbTxt(rk[bKey].nilai) + ' ' + monTxt(rk[bKey].bulan)); g2 = Math.max(g2, gap(cur[bKey], rk[bKey].nilai)); }
      if (T.basket && cur[bKey] < T.basket) { refs2.push('target ' + rbTxt(T.basket)); g2 = Math.max(g2, gap(cur[bKey], T.basket)); }
      if (refs2.length) out.push({ g: g2, t: 'Basket ' + rbTxt(cur[bKey]) + ' → UP-SELLING\n   (' + refs2.join(' · ') + ')\n   Arahkan ke varian lebih tinggi & New Arrival, jelaskan keunggulan bahan dan fitur, tawarkan paket promo.' });
    }
    if (ctx.sm && ctx.sm.kum.ach != null && ctx.sm.kum.ach < 1 && ctx.butuh > 0) {
      out.push({ g: 1 - ctx.sm.kum.ach, t: 'Kejar target: ach kumulatif ' + fPct(ctx.sm.kum.ach) + ', butuh ' + fRpShort(ctx.butuh) + '/hari.' + (ctx.targetHari ? ' Target hari ini ' + fRpShort(ctx.targetHari) + ', bagi per shift.' : '') });
    }
    if (ctx.cr && ctx.crLalu && ctx.cr < ctx.crLalu) {
      out.push({ g: gap(ctx.cr, ctx.crLalu), t: 'CR ' + fPct(ctx.cr) + ' (bulan lalu ' + fPct(ctx.crLalu) + ') → sapa setiap pengunjung dalam 30 detik, tanyakan kebutuhan, ajak mencoba produk.' });
    }
    out.sort(function (a, b) { return b.g - a.g; });
    var list = out.slice(0, 3).map(function (x) { return x.t; });
    if (list.length < 3 && ctx.naBelum) list.push('Pajang ' + ctx.naBelum + ' varian NEW yang masih di gudang' + (ctx.dbl ? ', rapikan ' + ctx.dbl + ' display double.' : '.'));
    if (!list.length) list.push('Semua indikator aman, pertahankan! Fokus pelayanan dan tawarkan New Arrival ke setiap pengunjung.');
    return list.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n');
  }

  function viewBriefing(v) {
    pageHead(v, 'Briefing Pagi', 'Teks briefing otomatis untuk dikirim ke grup WhatsApp tim.');
    var body = el('div', null, skel(3));
    v.append(body);
    var hide = {}; try { hide = JSON.parse(store.get('briefHide') || '{}'); } catch (e) { hide = {}; }
    var today = todayJkt();
    swrPromise('briefing').then(function (B) {
      var kem = B.kemarin;
      var monP = loadMon(kem).catch(function () { return null; });
      var monT = today.slice(0, 7) === kem.slice(0, 7) ? monP : api('monitoring', { tanggal: today }).catch(function () { return null; });
      return Promise.all([monP, monT, loadJadwal().catch(function () { return null; }), loadBin().catch(function () { return null; })]).then(function (x) { draw(B, x[0], x[1], x[2], x[3]); });
    }).catch(function (e) { body.replaceChildren(errBox(e)); });

    function draw(B, mon, monToday, jad, bin) {
      var kem = B.kemarin, H = B.hari, K = S.mode === 'netto' ? 'netto' : 'bruto';
      var adaData = B.dataSampai >= kem && H.trx > 0;
      var sm = mon ? DSR.summarize(Object.assign({}, mon, { tanggal: kem }), S.mode) : null;
      var targetHari = null, butuh = null, sisaHari = null;
      if (monToday && monToday.target && monToday.bobot && monToday.bobot[today]) targetHari = Math.round(monToday.target * monToday.bobot[today].harian);
      if (sm && sm.monthly.target) {
        var p = dParts(kem), dim = new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
        sisaHari = dim - p.d;
        butuh = sisaHari > 0 ? Math.max(0, (sm.monthly.target - sm.monthly.sales) / sisaHari) : 0;
      }
      var trafficMap = (mon && mon.traffic) || {};
      var cr = H.traffic ? H.trx / H.traffic : null;
      // CR bulan berjalan vs bulan lalu (bila traffic tercatat)
      var crM = null, crL = null; // CR bulan lalu belum tersedia (traffic baru dicatat)
      if (mon) {
        var tt = 0, tx = 0;
        mon.harian.forEach(function (h) { if (h.tanggal <= kem && trafficMap[h.tanggal]) { tt += trafficMap[h.tanggal]; tx += h.trx; } });
        crM = tt ? tx / tt : null;
      }
      var R = bin && bin.rows.length ? displayCalc(bin) : null;
      var naBelum = R ? R.vBelum.filter(function (o) { return o.isNew; }).sort(function (a, b) { return b.whAv - a.whAv; }) : [];
      var ctx = { kpi: B.kpi, target: B.target, sm: sm, butuh: butuh, targetHari: targetHari, cr: crM, crLalu: crL, naBelum: naBelum.length, dbl: R ? R.double.length : 0 };
      var fokusAuto = briefFokus(ctx);
      var fokusEl = el('textarea', { class: 'brief-fokus', rows: 10 });
      fokusEl.value = S.briefFokus && S.briefFokus.day === today ? S.briefFokus.text : fokusAuto;

      function build() {
        var L = [];
        L.push('☀️ BRIEFING PAGI · ' + dLong(today));
        L.push(CFG.STORE + ' · EIGER Store ' + CFG.STORE_NAME);
        if (!hide.sales) {
          L.push('', '📊 SALES KEMARIN (' + dLong(kem).split(',')[0] + ', ' + dShort(kem).replace(/ \d{4}$/, '') + ')');
          if (!adaData) L.push('⚠️ DSR kemarin belum diunggah');
          else {
            L.push('Sales   : ' + rpTxt(H[K]) + (sm && sm.daily.ach != null ? ' (ach ' + fPct(sm.daily.ach) + ' dari target harian)' : ''));
            L.push('Trx     : ' + H.trx + ' · UPT ' + fDec(H.trx ? H.qty / H.trx : null) + ' · Basket ' + rpTxt(H.trx ? H[K] / H.trx : 0));
            if (cr != null) L.push('CR      : ' + fPct(cr) + ' (traffic ' + H.traffic + ')');
            var top = H.ra.slice().sort(function (a, b) { return b[K === 'netto' ? 2 : 1] - a[K === 'netto' ? 2 : 1]; }).slice(0, 2);
            if (top.length) L.push('Top RA  : ' + top.map(function (r) { return shortFirst(r[0]) + ' ' + fRpShort(r[K === 'netto' ? 2 : 1]); }).join(' · '));
          }
        }
        if (!hide.bulan && sm) {
          var p = dParts(kem);
          L.push('', '🎯 POSISI BULAN INI');
          L.push('Kumulatif 1–' + p.d + ' ' + BUL3[p.m - 1] + ' : ' + fRpShort(sm.kum.sales) + (sm.kum.target ? ' / target ' + fRpShort(sm.kum.target) + ' (' + fPct(sm.kum.ach) + ')' : ''));
          if (sm.monthly.target) L.push('Target bulan       : ' + fRpShort(sm.monthly.target) + ' (' + fPct(sm.monthly.ach) + ')');
          if (butuh != null && sisaHari > 0) L.push('Butuh per hari     : ' + fRpShort(butuh) + ' (' + sisaHari + ' hari lagi)');
          if (targetHari) L.push('Target hari ini    : ' + fRpShort(targetHari));
          var c = B.kpi.bulanIni;
          L.push('UPT ' + fDec(c.upt) + ' · Basket ' + rbTxt(c[S.mode === 'netto' ? 'basketN' : 'basketB']) + ' (tanpa pembelian partai)');
        }
        if (!hide.tugas && jad) {
          var i = (jad.tanggal || []).indexOf(today);
          if (i >= 0) {
            var g = groupShift(jad, i);
            L.push('', '👥 BERTUGAS HARI INI');
            g.codes.forEach(function (cd) { L.push((SHIFT_SHORT[cd] || SHIFT_NAME[cd] || cd).padEnd(6) + ': ' + g.by[cd].map(shortName).join(', ')); });
          }
        }
        if (!hide.na && R) {
          L.push('', '🆕 NEW ARRIVAL BELUM DIPAJANG (' + naBelum.length + ' varian)');
          if (!naBelum.length) L.push('Semua NEW sudah terpajang 👍');
          naBelum.slice(0, 5).forEach(function (o) {
            var b = Object.keys(o.bins).filter(function (k) { return !SELL_RE.test(k); });
            L.push('• ' + titleCase(o.nama) + ' ' + o.warna + (b.length ? ' · ' + b.slice(0, 2).join(', ') : ''));
          });
          if (naBelum.length > 5) L.push('• … (' + (naBelum.length - 5) + ' lainnya, lihat web)');
        }
        if (!hide.display && R) {
          L.push('', '🧺 DISPLAY');
          L.push('Terdisplay : generic ' + fPct(R.pctG) + ' · varian ' + fPct(R.pctV) + ' (target 95%)');
          if (R.double.length) L.push('Display double : ' + R.double.length + ' varian, bisa dirapikan');
        }
        if (!hide.top && adaData && H.varian && H.varian.length) {
          var col = K === 'netto' ? 4 : 3;
          var tops = H.varian.slice().sort(function (a, b) { return b[col] - a[col]; }).slice(0, 3);
          L.push('', '🔥 PRODUK TERLARIS KEMARIN');
          L.push(tops.map(function (x, i) { return (i + 1) + '. ' + titleCase(x[1]); }).join(' · '));
        }
        if (!hide.fokus && fokusEl.value.trim()) L.push('', '📌 FOKUS HARI INI', fokusEl.value.trim());
        L.push('', 'Semangat tim! 💪');
        return L.join('\n');
      }

      var pre = el('pre', { class: 'wa-pre brief-pre' });
      function upd() { pre.textContent = build(); }
      fokusEl.addEventListener('input', function () { S.briefFokus = { day: today, text: fokusEl.value }; upd(); });
      var checks = el('div', { class: 'brief-checks' }, BRIEF_SECS.map(function (s) {
        return el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: !hide[s[0]], onchange: function (e) {
          if (e.target.checked) delete hide[s[0]]; else hide[s[0]] = 1;
          store.set('briefHide', JSON.stringify(hide)); upd();
        } }), s[1]);
      }));
      var copyBtn = el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
        var t = build();
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Teks briefing disalin'); }, function () {
          var ta = el('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Teks briefing disalin'); } catch (e) { toast('Gagal menyalin', true); } ta.remove();
        });
      } }, icon('copy'), 'Salin teks');
      var waBtn = el('button', { class: 'btn btn-wa', type: 'button', onclick: function () { window.open('https://wa.me/?text=' + encodeURIComponent(build()), '_blank', 'noopener'); } }, icon('whatsapp'), 'Kirim ke WhatsApp');
      var k = B.kpi;
      body.replaceChildren(
        !adaData ? el('div', { class: 'err-box warn-box' }, '⚠️ DSR tanggal ' + dShort(kem) + ' belum diunggah, jadi sales kemarin belum ada. ', el('a', { href: '#/unggah', text: 'Unggah DSR sekarang →' })) : null,
        !bin || !bin.rows.length ? el('p', { class: 'note', text: 'Data by bin belum ada, bagian New Arrival & Display dilewati. Unggah di Inventory → Unggah By Bin.' }) : null,
        el('div', { class: 'grid grid-up' },
          el('div', { class: 'card' },
            el('div', { class: 'card-head' }, el('h3', { text: 'Teks briefing' }), modeSeg(function () { draw(B, mon, monToday, jad, bin); })),
            pre,
            el('div', { class: 'wa-actions' }, copyBtn, waBtn)),
          el('div', null,
            el('div', { class: 'card' }, el('h3', { text: 'Fokus hari ini' }),
              el('p', { class: 'sub', text: 'Terisi otomatis dari analisa PICA. Boleh diubah sebelum disalin.' }),
              fokusEl,
              el('button', { class: 'btn btn-ghost btn-sm', type: 'button', style: 'margin-top:8px', onclick: function () { fokusEl.value = fokusAuto; S.briefFokus = null; upd(); } }, icon('refresh'), 'Kembalikan otomatis')),
            el('div', { class: 'card section' }, el('h3', { text: 'Patokan fokus' }),
              el('div', { class: 'kv-row' }, el('span', { text: 'UPT bulan ini' }), el('b', { text: fDec(k.bulanIni.upt) })),
              el('div', { class: 'kv-row' }, el('span', { text: 'UPT bulan lalu (periode sama)' }), el('b', { text: fDec(k.bulanLalu.upt) })),
              el('div', { class: 'kv-row' }, el('span', { text: 'Rekor UPT' }), el('b', { text: k.rekor.upt ? fDec(k.rekor.upt.nilai) + ' · ' + monTxt(k.rekor.upt.bulan) : '—' })),
              el('div', { class: 'kv-row' }, el('span', { text: 'Target UPT' }), el('b', { text: fDec(B.target.upt) })),
              el('div', { class: 'kv-row' }, el('span', { text: 'Basket bulan ini' }), el('b', { text: rbTxt(k.bulanIni[S.mode === 'netto' ? 'basketN' : 'basketB']) })),
              el('div', { class: 'kv-row' }, el('span', { text: 'Basket bulan lalu' }), el('b', { text: rbTxt(k.bulanLalu[S.mode === 'netto' ? 'basketN' : 'basketB']) })),
              el('div', { class: 'kv-row' }, el('span', { text: 'Rekor basket' }), el('b', { text: k.rekor[S.mode === 'netto' ? 'basketN' : 'basketB'] ? rbTxt(k.rekor[S.mode === 'netto' ? 'basketN' : 'basketB'].nilai) + ' · ' + monTxt(k.rekor[S.mode === 'netto' ? 'basketN' : 'basketB'].bulan) : '—' })),
              el('div', { class: 'kv-row' }, el('span', { text: 'Target basket' }), el('b', { text: B.target.basket ? rbTxt(B.target.basket) : 'tidak diisi' })),
              el('p', { class: 'note', text: 'UPT & basket tanpa pembelian partai (wholesale atau ≥ ' + k.partaiMin + ' pcs per struk: ' + k.bulanIni.partai + ' struk bulan ini). Target diatur di halaman Admin.' })),
            el('div', { class: 'card section' }, el('h3', { text: 'Bagian yang ditampilkan' }), checks))));
      upd();
    }
  }

  /* ---------- Dokumentasi video opening/closing ---------- */
  function upPost(url, body) {
    return fetch(url, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' })
      .then(function (r) { if (!r.ok) throw new Error('Mesin upload tidak merespons (' + r.status + ')'); return r.json(); },
        function () { throw new Error('Koneksi terputus'); })
      .then(function (res) { if (!res.ok) throw new Error(res.error || 'Unggah gagal'); return res.data; });
  }
  function blobB64(blob) {
    return new Promise(function (ok, no) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result); ok(s.slice(s.indexOf(',') + 1)); };
      fr.onerror = function () { no(new Error('File tidak bisa dibaca')); };
      fr.readAsDataURL(blob);
    });
  }
  /** Unggah video: coba langsung ke Drive (cepat), bila diblokir browser pakai jalur server (cadangan). */
  function uploadVideo(file, jenis, tanggal, onProg, ctl) {
    var ext = (String(file.name).match(/\.(\w{2,5})$/) || [, 'mp4'])[1].toLowerCase();
    var T, sesi, mode = 'langsung', total = file.size;
    return api('dokTiket', { jenis: jenis, tanggal: tanggal }).then(function (t) {
      T = t;
      if (total > t.max) throw new Error('Video ' + Math.round(total / 1048576) + ' MB, maksimal ' + Math.round(t.max / 1048576) + ' MB. Rekam ulang dengan resolusi 720p atau potong videonya.');
      return upPost(t.url, { action: 'start', tiket: t.tiket, size: total, mime: file.type || 'video/mp4', ext: ext });
    }).then(function (s) {
      sesi = s.sesi;
      var offset = 0, fails = 0;
      function step() {
        if (ctl.batal) throw new Error('Unggahan dibatalkan');
        onProg(offset / total, mode);
        var size = mode === 'langsung' ? 16 * 1048576 : 8 * 1048576;
        var end = Math.min(total, offset + size);
        var part = file.slice(offset, end);
        var p = mode === 'langsung'
          ? fetch(sesi, { method: 'PUT', headers: { 'Content-Range': 'bytes ' + offset + '-' + (end - 1) + '/' + total }, body: part }).then(function (r) {
            if (r.status === 308) { var rg = r.headers.get('Range'); return { next: rg ? Number(rg.split('-')[1]) + 1 : end }; }
            if (r.ok) return r.json().then(function (f) { return upPost(T.url, { action: 'selesai', tiket: T.tiket, id: f.id }); });
            throw new Error('Drive menolak (' + r.status + ')');
          })
          : blobB64(part).then(function (b64) { return upPost(T.url, { action: 'chunk', tiket: T.tiket, offset: offset, data: b64 }); });
        return p.then(function (r) {
          fails = 0;
          if (r.done) { onProg(1, mode); return r; }
          offset = r.next; return step();
        }, function (err) {
          if (ctl.batal) throw err;
          if (mode === 'langsung' && offset === 0) { mode = 'server'; return step(); } // browser tidak mengizinkan langsung → jalur server
          if (++fails > 4) throw err;
          return new Promise(function (ok) { setTimeout(ok, 2000 * fails); })
            .then(function () { return upPost(T.url, { action: 'cek', tiket: T.tiket }); })
            .then(function (r) { if (r.done) return r; offset = r.next; return step(); }, function () { return step(); });
        });
      }
      return step();
    }).then(function (r) {
      api('dokSelesai', { jenis: jenis, tanggal: tanggal, nama: r.nama, size: r.size }).catch(function () {});
      return r;
    });
  }
  function fmtMB(b) { return (b / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB'; }
  function dokStatusEl(d) {
    var today = d.today;
    var it = d.items.filter(function (x) { return x.tanggal === today; });
    var now = d.sekarang.split(':'), menit = Number(now[0]) * 60 + Number(now[1]);
    function one(j, batas) {
      var v = it.filter(function (x) { return x.jenis === j; });
      var late = !v.length && batas && menit >= batas;
      return el('div', { class: 'dok-st ' + (v.length ? 'ok' : late ? 'late' : 'wait') },
        el('span', { class: 'dok-st-ic' }, icon(v.length ? 'check' : late ? 'alert' : 'video')),
        el('div', null, el('b', { text: j === 'OPENING' ? 'Opening' : 'Closing' }),
          el('span', { text: v.length ? v.map(function (x) { return shortFirst(x.oleh) + ' ' + x.jam; }).join(', ') : late ? 'Belum ada, lewat batas ' + pad2(Math.floor(batas / 60)) + '.' + pad2(batas % 60) : 'Belum diunggah' })));
    }
    return el('div', { class: 'dok-status' }, one('OPENING', d.batasOpen), one('CLOSING', d.batasClose));
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function playVideo(x) {
    closeMenu();
    var wrap = el('div', { class: 'sheet-wrap vid-wrap', onclick: function (e) { if (e.target === wrap) { wrap.remove(); document.body.classList.remove('no-scroll'); } } },
      el('div', { class: 'vid-box' },
        el('div', { class: 'sheet-head' }, el('b', { text: (x.jenis === 'OPENING' ? 'Opening' : 'Closing') + ' · ' + dShort(x.tanggal) + ' · ' + x.jam + ' · ' + x.oleh }),
          el('button', { class: 'sheet-x', 'aria-label': 'Tutup', html: IC.x, onclick: function () { wrap.remove(); document.body.classList.remove('no-scroll'); } })),
        el('iframe', { class: 'vid-frame', src: 'https://drive.google.com/file/d/' + x.id + '/preview', allow: 'autoplay; fullscreen', allowfullscreen: true }),
        el('a', { class: 'btn btn-ghost btn-sm', href: 'https://drive.google.com/file/d/' + x.id + '/view', target: '_blank', rel: 'noopener', style: 'margin:10px 16px 14px' }, 'Buka di Google Drive ↗')));
    document.body.classList.add('no-scroll');
    document.body.appendChild(wrap);
  }

  function viewDokumentasi(v) {
    pageHead(v, 'Dokumentasi', 'Video opening & closing toko, tersimpan rapi di folder Drive per bulan.');
    var statusBox = el('div', null, el('div', { class: 'skel' }));
    var upBox = el('div', { class: 'card' });
    var listBox = el('div', { class: 'card section' }, el('div', { class: 'skel', style: 'min-height:80px' }));
    v.append(el('div', { class: 'grid grid-up' }, el('div', { class: 'dok-left' }, statusBox, upBox), listBox));
    v.append(dokRekapBulan(todayJkt().slice(0, 7)));
    var bulan = S.dokBulan || '';
    var jenis = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: 'numeric', hour12: false }).format(new Date())) < 15 ? 'OPENING' : 'CLOSING';
    var qj = (location.hash.match(/[?&]jenis=(OPENING|CLOSING)/) || [])[1]; if (qj) jenis = qj;
    var busy = false, tanggal = '';

    function load() {
      api('dokList', { bulan: bulan }).then(function (d) { bulan = d.bulan; S.dokBulan = bulan; draw(d); }).catch(function (e) { listBox.replaceChildren(errBox(e)); statusBox.replaceChildren(); });
    }
    function drawUpload(d) {
      if (busy) return;
      if (!d.siap) { upBox.replaceChildren(el('h3', { text: 'Unggah video' }), el('p', { class: 'muted', text: 'Mesin upload belum disambungkan. Admin: buka halaman Admin → Mesin upload.' })); return; }
      var input = el('input', { type: 'file', accept: 'video/*', id: 'vid-file', multiple: true });
      var drop = el('label', { class: 'drop', for: 'vid-file' }, el('span', { class: 'drop-ic' }, icon('video')),
        el('span', { class: 'drop-txt' }, el('b', { text: 'Pilih, rekam, atau seret & lepas video' }), el('span', { text: 'Otomatis dikompres ke 720p sebelum diunggah · rekaman terpotong? pilih semua bagiannya sekaligus, otomatis disambung' })), input);
      aktifkanDrop(drop, input);
      var area = el('div');
      var minD = addDays(d.today, -(d.mundur || 3650));
      var dateInp = el('input', { type: 'date', id: 'vid-date', value: tanggal || d.today, max: d.today, min: minD });
      var dateNote = el('small', { class: 'muted' });
      function noteDate() {
        tanggal = dateInp.value || d.today;
        dateNote.textContent = tanggal === d.today ? 'Hari ini' : dLong(tanggal) + ' · unggah susulan';
      }
      dateInp.addEventListener('change', function () {
        if (!dateInp.value || dateInp.value > d.today) dateInp.value = d.today;
        if (dateInp.value < minD) { dateInp.value = minD; toast('Tanggal terlalu lama', true); }
        noteDate();
      });
      noteDate();
      upBox.replaceChildren(el('h3', { text: 'Unggah video' }),
        el('div', { style: 'margin:10px 0 12px' }, segmented([['OPENING', 'Opening'], ['CLOSING', 'Closing']], jenis, function (x) { jenis = x; })),
        el('div', { class: 'field dok-date-field' }, el('label', { for: 'vid-date', text: 'Tanggal dokumentasi' }), dateInp, dateNote),
        drop, area);
      input.addEventListener('change', function () {
        var files = Array.prototype.slice.call(input.files || []); input.value = '';
        if (!files.length) return;
        if (files.some(function (f) { return !/^video\//.test(f.type || 'video/'); })) { area.replaceChildren(errBox(new Error('Ada file yang bukan video'))); return; }
        files.sort(function (a, b) { return (a.lastModified || 0) - (b.lastModified || 0); }); // urut waktu rekam
        var tgUp = tanggal, jUp = jenis;
        busy = true;
        area.replaceChildren(el('p', { class: 'muted', text: 'Memeriksa video ' + (jUp === 'OPENING' ? 'opening' : 'closing') + ' ' + dShort(tgUp) + '…' }));
        cekDobel(tgUp, jUp).then(function (pil) {
          if (!pil) { busy = false; area.replaceChildren(); return; }
          return prosesVideo(files, jUp, tgUp, pil, d, area);
        }).catch(function (err) { busy = false; Kompres_layar(false); area.replaceChildren(errBox(err)); });
      });
      /** Sudah ada video jenis ini di tanggal itu? Tanya: ganti / tambah / batal. */
      function cekDobel(tg, j) {
        return api('dokList', { bulan: tg.slice(0, 7) }).then(function (r) {
          var ada = (r.items || []).filter(function (x) { return x.tanggal === tg && x.jenis === j; });
          if (!ada.length) return { mode: 'baru' };
          var me = S.user ? String(S.user.nama).toLowerCase() : '';
          var bolehGanti = isAdmin() || ada.every(function (x) { return String(x.oleh).toLowerCase() === me; });
          return new Promise(function (ok) {
            area.replaceChildren(el('div', { class: 'dok-dobel' },
              el('b', { text: 'Sudah ada video ' + (j === 'OPENING' ? 'opening' : 'closing') + ' ' + (tg === d.today ? 'hari ini' : dShort(tg)) }),
              el('ul', null, ada.map(function (x) { return el('li', { text: titleCase(x.oleh) + ' · jam ' + x.jam + ' · ' + fmtMB(x.size) + (x.fany && x.fany.ok ? ' · sudah di folder Pak Fany' : '') }); })),
              el('div', { class: 'dok-dobel-btn' },
                bolehGanti ? el('button', { type: 'button', class: 'btn btn-primary btn-sm', text: 'Ganti video lama', onclick: function () { ok({ mode: 'ganti', lama: ada }); } }) : null,
                el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Tambah sebagai video ke-' + (ada.length + 1), onclick: function () { ok({ mode: 'tambah' }); } }),
                el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Batal', onclick: function () { ok(null); } })),
              el('small', { class: 'muted', text: bolehGanti ? 'Ganti: video baru diunggah dulu, setelah berhasil video lama dibuang.' : 'Video lama hanya bisa diganti oleh pengunggahnya atau admin.' })));
          });
        });
      }
    }
    function Kompres_layar(on) { try { if (window.Kompres) window.Kompres.layarNyala(on); } catch (e) {} }
    function muatKompres() {
      if (window.Kompres) return Promise.resolve(window.Kompres);
      return new Promise(function (ok, no) {
        var x = document.createElement('script'); x.src = 'assets/kompres.js?v=' + (APP_VER || '1');
        x.onload = function () { ok(window.Kompres); }; x.onerror = function () { no(new Error('Modul kompres gagal dimuat')); };
        document.head.appendChild(x);
      });
    }
    function menitDetik(s) { return s == null ? '' : s >= 60 ? Math.floor(s / 60) + ' mnt ' + pad2(s % 60) + ' dtk' : s + ' dtk'; }
    /** Kompres (dan gabung) di HP, lalu unggah. Bila kompres tidak bisa, file asli yang diunggah. */
    function prosesVideo(files, jUp, tgUp, pil, d, area) {
      var ctl = { batal: false };
      var asli = files.reduce(function (a, f) { return a + f.size; }, 0);
      var bar = el('div', { class: 'progress' }, el('i'));
      var judul = el('b', { text: (jUp === 'OPENING' ? 'Opening' : 'Closing') + ' · ' + dShort(tgUp) + ' · ' + (files.length > 1 ? files.length + ' video disambung' : files[0].name) });
      var sub = el('span', { text: fmtMB(asli) });
      var txt = el('span', { class: 'muted', text: 'Menyiapkan…' });
      var cancel = el('button', { class: 'btn btn-ghost btn-sm', text: 'Batalkan', onclick: function () { ctl.batal = true; cancel.disabled = true; } });
      var note = el('p', { class: 'note', text: 'Taruh HP saja, layar dijaga tetap menyala. Jangan pindah aplikasi sampai selesai.' });
      var info = el('div');
      area.replaceChildren(el('div', { class: 'file-row' }, el('span', { class: 'file-ic' }, icon('video')), el('div', null, judul, sub)),
        bar, el('div', { class: 'up-row' }, txt, cancel), info, note);
      var setBar = function (p) { bar.firstChild.style.width = Math.round(p * 100) + '%'; };
      var siapUnggah;
      if (!asli) return Promise.reject(new Error('File kosong'));
      siapUnggah = muatKompres().then(function (K) {
        K.layarNyala(true);
        if (!K.dukung()) throw Object.assign(new Error('Browser ini belum mendukung kompres video'), { kode: 'dukung' });
        txt.textContent = 'Mengompres ke 720p…';
        return K.kompres(files, { ctl: ctl, onProg: function (p, sisa) {
          setBar(p);
          txt.textContent = (files.length > 1 ? 'Menyambung & mengompres ' : 'Mengompres ') + Math.round(p * 100) + '%' + (sisa != null ? ' · sisa ±' + menitDetik(sisa) : '');
        } }).then(function (r) {
          if (!r.gabung && r.blob.size >= asli * 0.9) {
            info.replaceChildren(el('small', { class: 'muted', text: 'Video sudah kecil, yang diunggah file asli.' }));
            return [files[0]];
          }
          var nama = String(files[0].name).replace(/\.\w{2,5}$/, '') + '.mp4';
          info.replaceChildren(el('small', { class: 'muted', text: 'Hasil kompres ' + fmtMB(r.blob.size) + ' dari ' + fmtMB(asli) + ' (hemat ' + Math.max(0, Math.round((1 - r.blob.size / asli) * 100)) + '%)' + (r.gabung ? ' · ' + files.length + ' video jadi satu' : '') }));
          return [new File([r.blob], nama, { type: 'video/mp4', lastModified: files[0].lastModified })];
        });
      }).catch(function (e) {
        if (ctl.batal || (e && e.kode === 'batal')) throw new Error('Dibatalkan');
        info.replaceChildren(el('small', { class: 'muted', text: 'Kompres tidak bisa di HP ini (' + (e && e.message || e) + '), mengunggah file asli' + (files.length > 1 ? ' satu per satu' : '') + '.' }));
        var besar = files.filter(function (f) { return f.size > d.maxMb * 1048576; });
        if (besar.length) throw new Error('Video ' + fmtMB(besar[0].size) + ', maksimal ' + d.maxMb + ' MB dan HP ini tidak bisa mengompres. Rekam ulang dengan resolusi 720p atau potong videonya.');
        return files;
      });
      var hasil = [];
      return siapUnggah.then(function (list) {
        setBar(0);
        var i = 0;
        function satu() {
          if (i >= list.length) return Promise.resolve();
          var f = list[i++];
          var label = list.length > 1 ? 'Video ' + i + '/' + list.length + ' · ' : '';
          return uploadVideo(f, jUp, tgUp, function (p, mode) {
            setBar(p);
            txt.textContent = label + 'Mengunggah ' + Math.round(p * 100) + '% · ' + fmtMB(f.size * p) + ' / ' + fmtMB(f.size) + (mode === 'server' ? ' · jalur server' : '');
          }, ctl).then(function (r) { hasil.push(r); return satu(); });
        }
        return satu();
      }).then(function () {
        if (pil.mode !== 'ganti') return null;
        txt.textContent = 'Mengganti video lama…';
        return api('dokGanti', { lama: pil.lama.map(function (x) { return x.id; }), baru: hasil.map(function (r) { return r.id; }).join(',') })
          .catch(function (e) { return { pesan: 'Video baru tersimpan, tapi video lama gagal diganti: ' + e.message }; });
      }).then(function (g) {
        busy = false; Kompres_layar(false);
        area.replaceChildren(el('div', { class: 'done' }, el('span', { class: 'done-ic' }, icon('check')), el('h3', { text: 'Video tersimpan' }),
          el('p', { class: 'muted', text: hasil.map(function (r) { return r.nama + (r.size ? ' · ' + fmtMB(r.size) : ''); }).join('\n') }),
          info.textContent ? el('p', { class: 'muted', text: info.textContent }) : null,
          g && g.pesan ? el('p', { class: 'note', text: g.pesan }) : null));
        toast('Video ' + jUp.toLowerCase() + ' tersimpan');
        if (tgUp.slice(0, 7) !== bulan) bulan = tgUp.slice(0, 7);
        setTimeout(load, 800);
      }, function (err) {
        busy = false; Kompres_layar(false);
        if (hasil.length) err = new Error(err.message + ' (' + hasil.length + ' video sudah tersimpan)');
        throw err;
      });
    }
    function draw(d) {
      statusBox.replaceChildren(el('div', { class: 'card' }, el('h3', { text: 'Hari ini · ' + dLong(d.today) }), dokStatusEl(d)));
      drawUpload(d);
      var byDay = {};
      d.items.forEach(function (x) { (byDay[x.tanggal] = byDay[x.tanggal] || []).push(x); });
      var p = String(d.bulan).split('-').map(Number), dim = new Date(Date.UTC(p[0], p[1], 0)).getUTCDate();
      var lastDay = d.bulan === d.today.slice(0, 7) ? Number(d.today.slice(8, 10)) : dim;
      var lengkap = 0, bolong = [];
      var firstDay = d.items.length ? Math.min.apply(null, d.items.map(function (x) { return Number(x.tanggal.slice(8)); })) : lastDay + 1;
      var hitung = Math.max(0, lastDay - firstDay + 1);
      for (var i = firstDay; i <= lastDay; i++) {
        var t = d.bulan + '-' + pad2(i), l = byDay[t] || [];
        var o = l.some(function (x) { return x.jenis === 'OPENING'; }), c = l.some(function (x) { return x.jenis === 'CLOSING'; });
        if (o && c) lengkap++; else if (t < d.today) bolong.push(t);
      }
      var per = {}; d.items.forEach(function (x) { per[x.oleh] = (per[x.oleh] || 0) + 1; });
      var days = Object.keys(byDay).sort().reverse();
      var fOk = d.items.filter(function (x) { return x.fany && x.fany.ok; }).length;
      var belumF = d.items.filter(function (x) { return !(x.fany && x.fany.ok); });
      var tandai = function (list, btn) {
        if (!confirm('Tandai ' + list.length + ' video sudah diunggah ke folder Pak Fany?')) return;
        btn.disabled = true;
        api('dokFanyTandai', { ids: list.map(function (x) { return x.id; }), nama: list.map(function (x) { return x.nama; }) })
          .then(function () { toast('Tanda Pak Fany ✓ disimpan'); load(); }).catch(function (e) { btn.disabled = false; toast(e.message, true); });
      };
      var fanyBox = el('div', { class: 'note dok-fany', style: 'margin-bottom:10px' },
        el('b', { text: 'Folder Pak Fany: ' + fOk + ' / ' + d.items.length + ' video bulan ini sudah masuk' }),
        el('div', { class: 'muted', style: 'font-size:12.5px;margin-top:2px', text: 'Video otomatis disalin ke folder Pak Fany beberapa kali sehari (pagi, siang, sore, malam). ✓ sudah · ⏳ menunggu. Kalau tertahan lebih dari sehari, unggah manual lalu tekan "Sudah".' }),
        d.fanyLink ? el('a', { class: 'btn btn-orange btn-sm', style: 'margin-top:8px', href: d.fanyLink, target: '_blank', rel: 'noopener' }, icon('upload'), 'Buka folder Pak Fany') :
          el('p', { class: 'muted', style: 'margin:6px 0 0', text: 'Link folder Pak Fany belum diatur (admin: Pengaturan → Dokumentasi video).' }),
        belumF.length ? el('div', { class: 'dok-belum' }, belumF.map(function (x) {
          return el('div', { class: 'dok-belum-row' },
            el('span', null, dShort(x.tanggal) + ' · ' + (x.jenis === 'OPENING' ? 'Opening' : 'Closing') + ' · ' + titleCase(x.oleh) + ' · ' + fmtMB(x.size),
              x.fany && x.fany.besar ? el('small', { class: 'dok-besar', text: ' · lebih dari 50 MB, tidak bisa disalin otomatis: unggah manual, atau unggah ulang dari HP dengan "Ganti video lama" supaya dikompres' }) : null),
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Sudah', onclick: function (e) { tandai([x], e.currentTarget); } }));
        }), belumF.length > 1 ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'margin-top:6px', text: 'Tandai semua (' + belumF.length + ') sudah', onclick: function (e) { tandai(belumF, e.currentTarget); } }) : null) : null,
        isAdmin() ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', style: 'margin-top:8px', onclick: function (e) {
          var b = e.currentTarget; b.disabled = true;
          api('dokAntreSemua').then(function (r) { b.disabled = false; toast(r.belum ? r.belum + ' video belum di folder Pak Fany · ' + r.antre + ' masuk antrean berikutnya' : 'Semua video sudah tersalin'); load(); })
            .catch(function (er) { b.disabled = false; toast(er.message, true); });
        } }, icon('refresh'), 'Periksa semua bulan') : null);
      listBox.replaceChildren(
        el('div', { class: 'card-head' }, el('h3', { text: 'Riwayat ' + bulanLabel(d.bulan) }), monthSel(d.bulanTersedia.length ? d.bulanTersedia : [d.bulan], d.bulan, function (m) { bulan = m; load(); })),
        el('div', { class: 'stats stats-3', style: 'margin:10px 0' },
          el('div', { class: 'stat' }, el('span', { text: 'Hari lengkap' }), el('b', { class: 'c-good', text: lengkap + ' / ' + hitung })),
          el('div', { class: 'stat' }, el('span', { text: 'Hari bolong' }), el('b', { class: bolong.length ? 'c-bad' : '', text: String(bolong.length) })),
          el('div', { class: 'stat' }, el('span', { text: 'Total video' }), el('b', { text: String(d.items.length) }))),
        fanyBox,
        bolong.length ? el('p', { class: 'note', text: 'Belum lengkap: ' + bolong.map(function (t) { return Number(t.slice(8)); }).join(', ') }) : null,
        Object.keys(per).length ? el('div', { class: 'tags', style: 'margin-bottom:10px' }, Object.keys(per).sort(function (a, b) { return per[b] - per[a]; }).map(function (n) { return el('span', { class: 'tag', text: titleCase(n) + ' · ' + per[n] }); })) : null,
        days.length ? el('div', { class: 'dok-list' }, days.map(function (t) {
          return el('div', { class: 'dok-day' }, el('div', { class: 'dok-date' }, el('b', { text: String(Number(t.slice(8))) }), el('span', { text: dDayName(t) })),
            el('div', { class: 'dok-vids' }, byDay[t].map(function (x) {
              var kembar = byDay[t].filter(function (y) { return y.jenis === x.jenis; }).length;
              return el('button', { type: 'button', class: 'dok-vid ' + x.jenis.toLowerCase(), onclick: function () { playVideo(x); } },
                icon('video'), el('span', null, el('b', { text: (x.jenis === 'OPENING' ? 'Opening' : 'Closing') + (kembar > 1 ? ' ' : '') }, kembar > 1 ? el('i', { class: 'dok-kembar', text: kembar + ' video' }) : null), el('small', { text: titleCase(x.oleh) + ' · ' + x.jam + ' · ' + fmtMB(x.size) }),
                  el('span', { class: 'dok-dua' }, el('i', { class: 'ok', text: '✓ Drive toko' }),
                    el('i', { class: x.fany && x.fany.ok ? 'ok' : x.fany && x.fany.antre ? 'antre' : 'belum', title: x.fany && x.fany.ok ? 'Tersalin ' + x.fany.waktu : '',
                      text: x.fany && x.fany.ok ? '✓ Pak Fany' : x.fany && x.fany.besar ? '⚠ Pak Fany (>50 MB)' : '⏳ Pak Fany' }))));
            })));
        })) : el('div', { class: 'empty', text: 'Belum ada video di bulan ini' }));
    }
    load();
  }


  /* ---------- Katalog pelanggan: promo umum toko (tiket "Promo di toko") ---------- */
  function promoToko(box) {
    var JENIS = ['Reguler', 'Event', 'Banking', 'EAC'];
    var data = [], edit = null, hasilJuknis = null;
    function muatSkrip(src) {
      return new Promise(function (ok, no) { var x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = function () { no(new Error('Gagal memuat ' + src)); }; document.head.appendChild(x); });
    }
    /** Unggah PDF Juknis Promo: dibaca di browser (pdf.js), promo toko reguler disimpan ke katalog. */
    function unggahJuknis(file, btn) {
      if (!file) return;
      if (!/\.pdf$/i.test(file.name)) { toast('Pilih file PDF Juknis Promo', true); return; }
      btn.disabled = true; toast('Membaca ' + file.name + '…');
      var siap = window.pdfjsLib ? Promise.resolve() : muatSkrip('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js').then(function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      });
      siap.then(function () { return window.Juknis ? null : muatSkrip('assets/juknis.js?v=' + Date.now()); })
        .then(function () { return file.arrayBuffer(); })
        .then(function (buf) { return window.Juknis.teksPdf(window.pdfjsLib, new Uint8Array(buf)); })
        .then(function (pages) {
          var r = window.Juknis.baca(pages), reg = window.Juknis.untukTokoReguler(r.promos);
          if (!reg.length) throw new Error('Tidak ada program promo toko reguler yang terbaca dari file ini');
          hasilJuknis = { file: file.name, bulan: r.bulan, total: r.promos.length, dipakai: reg.length,
            dilewati: r.promos.filter(function (p) { return reg.indexOf(p) < 0; }).map(function (p) { return p.judul; }) };
          return api('katalogPromoImpor', { promos: reg, sumber: 'juknis', file: file.name });
        })
        .then(function (r) { btn.disabled = false; toast(r.jumlah + ' promo dari Juknis tersimpan ke katalog'); load(); })
        .catch(function (e) { btn.disabled = false; toast(e.message, true); });
    }
    function status(p) {
      var t = todayJkt();
      if (p.aktif === 'tidak') return ['Disembunyikan', 'muted'];
      if (p.selesai < t) return ['Sudah berakhir', 'muted'];
      if (p.mulai > t) return ['Mulai ' + dShort(p.mulai), 'c-warn'];
      return [p.selesai === t ? 'Hari terakhir' : 'Berlaku s/d ' + dShort(p.selesai), 'c-good'];
    }
    var webInfo = null;
    function load() {
      api('katalogPromoList').then(function (d) { data = d; draw(); }).catch(function (e) { box.replaceChildren(errBox(e)); });
      api('promoWebInfo').then(function (r) { webInfo = r; draw(); }).catch(function () {});
    }
    function webCard() {
      var x = webInfo && webInfo.info;
      var btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: function () {
        btn.disabled = true; btn.textContent = 'Menyinkronkan…';
        api('promoWebSegarkan').then(function (r) { toast(r.promoKatalog + ' promo katalog · ' + r.sel + ' SKU harga promo diperbarui'); load(); })
          .catch(function (e) { btn.disabled = false; btn.textContent = 'Sinkron sekarang'; toast(e.message, true); });
      } }, icon('refresh'), 'Sinkron sekarang');
      return el('div', { class: 'kt-bm kt-juknis' },
        el('div', null, el('b', { text: 'Otomatis dari web Promo Eigerindo' }),
          el('p', { class: 'sub', style: 'margin:4px 0 0', text: 'Dicek setiap jam. Promo yang berlaku untuk toko ini tampil di katalog sesuai tanggalnya, harga coret per produk ikut list artikel promo yang sedang aktif. Promo internal (kupon, ongkir Endless Aisle) dan promo khusus bazaar / toko terpilih dilewati. Promo yang kamu ubah di sini tidak ditimpa; yang dihapus tidak muncul lagi.' }),
          x ? el('p', { class: 'sub', style: 'margin:6px 0 0' }, el('b', { text: 'Terakhir ' + x.waktu + ': ' }),
            x.promoKatalog + ' promo tampil di katalog, ' + x.berlaku + ' dari ' + x.total + ' promo bulan ini berlaku di toko · ' + Number(x.sel).toLocaleString('id-ID') + ' SKU harga promo · ' + Number(x.na).toLocaleString('id-ID') + ' SKU New Arrival.',
            x.dilewati && x.dilewati.length ? el('br') : null, x.dilewati && x.dilewati.length ? 'Tidak berlaku di toko ini: ' + x.dilewati.join(', ') + '.' : null) :
            el('p', { class: 'sub', style: 'margin:6px 0 0', text: 'Belum pernah sinkron.' })),
        btn);
    }
    // impor dari bookmark "Kirim promo ke katalog" (#/katalog?impor=…)
    var qs = (location.hash.split('?')[1] || ''), imp = new URLSearchParams(qs).get('impor');
    if (imp) {
      history.replaceState(null, '', location.pathname + location.search + '#/katalog');
      var promos = null;
      try { promos = JSON.parse(decodeURIComponent(escape(atob(imp)))); } catch (e) { promos = null; }
      if (!Array.isArray(promos)) toast('Data promo dari Integrated Hub tidak terbaca. Klik bookmark sekali lagi.', true);
      else {
        box.replaceChildren(el('h3', { text: 'Promo di toko' }), el('p', { class: 'sub', text: 'Menyimpan ' + promos.length + ' promo dari Integrated Hub…' }), skel(1));
        api('katalogPromoImpor', { promos: promos }).then(function (r) { toast(r.jumlah + ' promo dari Integrated Hub tersimpan ke katalog'); load(); })
          .catch(function (e) { toast(e.message, true); load(); });
        return;
      }
    }
    function form(p) {
      p = p || { jenis: 'Reguler', mulai: todayJkt(), selesai: todayJkt() };
      var f = {
        judul: el('input', { class: 'hb-search', value: p.judul || '', placeholder: 'Contoh: Buy More Save More, beli 2 disc 5%' }),
        jenis: el('select', { class: 'sel' }, JENIS.map(function (j) { var o = el('option', { value: j, text: j }); if (String(p.jenis).toLowerCase() === j.toLowerCase()) o.selected = true; return o; })),
        mulai: el('input', { class: 'hb-search', type: 'date', value: p.mulai || '' }),
        selesai: el('input', { class: 'hb-search', type: 'date', value: p.selesai || '' }),
        syarat: el('input', { class: 'hb-search', value: p.syarat || '', placeholder: 'Contoh: Min. belanja Rp500.000' }),
        produk: el('input', { class: 'hb-search', value: p.produk || '', placeholder: 'Contoh: Produk non promo, kecuali New Arrival' }),
        aktif: el('select', { class: 'sel' }, el('option', { value: 'ya', text: 'Tampil di katalog' }), el('option', { value: 'tidak', text: 'Sembunyikan' }))
      };
      f.aktif.value = p.aktif === 'tidak' ? 'tidak' : 'ya';
      var simpan = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: p.id ? 'Simpan perubahan' : 'Tambah promo', onclick: function () {
        simpan.disabled = true;
        api('katalogPromoSimpan', { promo: { id: p.id || '', judul: f.judul.value, jenis: f.jenis.value, mulai: f.mulai.value, selesai: f.selesai.value, syarat: f.syarat.value, produk: f.produk.value, aktif: f.aktif.value } })
          .then(function () { toast(p.id ? 'Promo diperbarui' : 'Promo ditambahkan'); edit = null; load(); })
          .catch(function (e) { simpan.disabled = false; toast(e.message, true); });
      } });
      var lbl = function (t, x) { return el('div', { class: 'field' }, el('label', { text: t }), x); };
      return el('div', { class: 'kt-form' }, lbl('Nama promo', f.judul),
        el('div', { class: 'kt-form-2' }, lbl('Jenis', f.jenis), lbl('Mulai', f.mulai), lbl('Selesai', f.selesai), lbl('Tampil', f.aktif)),
        lbl('Syarat (opsional)', f.syarat), lbl('Berlaku untuk (opsional)', f.produk),
        el('div', { class: 'tags' }, simpan, el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Batal', onclick: function () { edit = null; draw(); } })));
    }
    function draw() {
      var t = todayJkt();
      var urut = data.slice().sort(function (a, b) { var aa = a.selesai < t ? 1 : 0, bb = b.selesai < t ? 1 : 0; return (aa - bb) || (a.mulai < b.mulai ? -1 : 1); });
      box.replaceChildren(el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Promo di toko' }),
          el('p', { class: 'sub', text: 'Tampil sebagai tiket promo di katalog, lengkap dengan status berlaku (hari terakhir, mulai besok, berlaku s/d). Promo yang sudah lewat otomatis hilang dari katalog.' })),
          edit === 'baru' ? null : el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Tambah promo', onclick: function () { edit = 'baru'; draw(); } })),
        webCard(),
        el('details', { class: 'kt-cadangan' }, el('summary', { text: 'Cara cadangan: Juknis PDF / Integrated Hub' }),
        (function () {
          var inp = el('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true });
          var btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: function () { inp.click(); } }, icon('upload'), 'Unggah Juknis PDF');
          inp.addEventListener('change', function () { unggahJuknis(inp.files[0], btn); inp.value = ''; });
          return el('div', { class: 'kt-bm kt-juknis' },
            el('div', null, el('b', { text: 'Unggah PDF Juknis Promo bulanan' }),
              el('p', { class: 'sub', style: 'margin:4px 0 0', text: 'Semua program promo dibaca otomatis: periode, minimal belanja, dan ketentuan (cashback, cicilan, aturan beli 2/3 pcs, dll.). Promo Factory Store, Bazaar dan toko terpilih dilewati. Promo hasil unggahan sebelumnya diganti; promo yang diisi manual tetap.' }),
              hasilJuknis ? el('p', { class: 'sub', style: 'margin:6px 0 0' }, el('b', { text: 'Terakhir: ' + hasilJuknis.file + ' · ' + hasilJuknis.dipakai + ' dari ' + hasilJuknis.total + ' program dipakai.' }),
                hasilJuknis.dilewati.length ? ' Dilewati: ' + hasilJuknis.dilewati.join(', ') + '.' : '') : null),
            btn, inp);
        })(),
        el('div', { class: 'kt-bm' },
          el('div', null, el('b', { text: 'Cara cadangan: ambil dari Integrated Hub (sekali klik)' }),
            el('ol', null,
              el('li', { text: 'Sekali saja: seret tombol oranye ini ke bilah bookmark Chrome (Ctrl+Shift+B untuk menampilkan bilah bookmark).' }),
              el('li', { text: 'Tiap ada Juknis baru: buka Integrated Hub Jateng 01, login, buka menu Info Promo (Juknis).' }),
              el('li', { text: 'Klik bookmark "Kirim promo ke katalog". Basecamp terbuka dan promo langsung tersimpan. Promo Factory Store & toko terpilih dilewati; promo yang diisi manual tidak ditimpa.' }))),
          el('a', { class: 'btn btn-orange btn-sm kt-bm-link', href: "javascript:(function(){var s=document.createElement('script');s.src='https://alishobrun.github.io/hub-toko-2299/assets/kirim-promo.js?t='+Date.now();document.body.appendChild(s);})();",
            title: 'Seret ke bilah bookmark', onclick: function (e) { e.preventDefault(); toast('Seret tombol ini ke bilah bookmark Chrome, jangan diklik di sini'); } }, icon('upload'), 'Kirim promo ke katalog'))),
        edit === 'baru' ? form(null) : null,
        urut.length ? el('div', { class: 'kt-rows' }, urut.map(function (p) {
          if (edit === p.id) return form(p);
          var st = status(p);
          return el('div', { class: 'kt-row' },
            el('div', { class: 'kt-main' }, el('b', { text: p.judul }),
              el('small', null, p.jenis + ' · ' + dShort(p.mulai) + ' – ' + dShort(p.selesai) + ' · ', el('b', { class: st[1], text: st[0] }), p.sumber === 'promoweb' ? ' · otomatis dari web Promo Eigerindo' : p.sumber === 'hub' ? ' · dari Integrated Hub' : p.sumber === 'juknis' ? ' · dari Juknis PDF' : p.sumber === 'manual' ? ' · diisi manual' : ''),
              p.ket ? el('small', { text: p.ket }) : null,
              p.syarat || p.produk ? el('small', { text: [p.syarat, p.produk].filter(Boolean).join(' · ') }) : null),
            el('div', { class: 'tags', style: 'align-self:center' },
              el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Ubah', onclick: function () { edit = p.id; draw(); } }),
              el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Hapus', onclick: function () {
                if (!confirm('Hapus promo "' + p.judul + '"?')) return;
                api('katalogPromoHapus', { id: p.id }).then(function () { toast('Promo dihapus'); load(); }).catch(function (e) { toast(e.message, true); });
              } })));
        })) : el('div', { class: 'empty', text: 'Belum ada promo toko. Tambahkan dari Info Promo (Juknis) Integrated Hub.' }));
    }
    load();
  }

  /* ---------- Katalog pelanggan: link & foto artikel (admin) ---------- */

  /* ---------- Katalog: QR untuk akses katalog (poster cetak + gambar PNG) ---------- */
  var QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  function qrSvg(teks, ukuran) {
    var q = window.qrcode(0, 'M'); q.addData(teks); q.make();
    var n = q.getModuleCount(), tepi = 2, s = ukuran / (n + tepi * 2), d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + ((c + tepi) * s).toFixed(2) + ' ' + ((r + tepi) * s).toFixed(2) + 'h' + s.toFixed(2) + 'v' + s.toFixed(2) + 'h-' + s.toFixed(2) + 'z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + ukuran + ' ' + ukuran + '" width="' + ukuran + '" height="' + ukuran + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#0A1A4F"/></svg>';
  }
  function katalogQR(box, url) {
    var target = url + '?dari=qr';
    loadScript(QR_LIB).then(function () {
      var gambar = el('div', { class: 'kt-qr-gb' }); gambar.innerHTML = qrSvg(target, 220); // SVG buatan sendiri dari pustaka QR
      box.replaceChildren(el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'QR katalog' }),
          el('p', { class: 'sub', text: 'Tempel di kasir, pintu, etalase atau fitting room. Pelanggan scan dengan kamera HP lalu langsung masuk katalog. Jumlah scan ikut tercatat di statistik.' }))),
        el('div', { class: 'kt-qr' }, gambar,
          el('div', { class: 'tags' },
            el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Cetak poster A5', onclick: function () { cetakPosterQR(target, url); } }),
            el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Unduh PNG', onclick: function () { unduhQRPng(target); } }))));
    }).catch(function () { box.replaceChildren(errBox(new Error('Pustaka QR tidak termuat. Periksa koneksi lalu muat ulang.'))); });
  }
  function unduhQRPng(teks) {
    var img = new Image(), url = URL.createObjectURL(new Blob([qrSvg(teks, 1200)], { type: 'image/svg+xml' }));
    img.onload = function () {
      var c = document.createElement('canvas'); c.width = c.height = 1200; c.getContext('2d').drawImage(img, 0, 0, 1200, 1200); URL.revokeObjectURL(url);
      var a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'QR-katalog-EIGER-Kartasura.png'; document.body.appendChild(a); a.click(); a.remove();
    };
    img.src = url;
  }
  function cetakPosterQR(teks, url) {
    var w = window.open('', '_blank');
    if (!w) { toast('Izinkan pop-up untuk mencetak poster', true); return; }
    var alamat = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    w.document.write('<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Poster QR Katalog EIGER Kartasura</title><style>' +
      '@page{size:A5;margin:0}*{box-sizing:border-box}body{margin:0;font-family:"Plus Jakarta Sans",Arial,sans-serif;color:#0A1A4F;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.p{width:148mm;height:210mm;margin:0 auto;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:12mm 12mm 10mm;text-align:center;background:#fff}' +
      '.k{width:100%;background:#0A1A4F;color:#fff;border-radius:6mm;padding:7mm 6mm}.k small{display:block;font-size:11pt;letter-spacing:.06em;opacity:.85}.k b{display:block;font-size:24pt;line-height:1.15;margin-top:2mm}' +
      '.q{width:92mm;height:92mm;padding:3mm;border:1.2mm solid #0A1A4F;border-radius:4mm}.q svg{width:100%;height:100%}' +
      '.l{font-size:13pt;font-weight:700;margin:0}.u{font-size:12pt;margin:1mm 0 0;color:#C0392B;font-weight:700}' +
      '.a{font-size:9.5pt;line-height:1.45;color:#333;border-top:.4mm solid #ccd;padding-top:4mm;width:100%}</style></head><body><div class="p">' +
      '<div class="k"><small>EIGER STORE A. YANI KARTASURA</small><b>Cek stok, ukuran<br>&amp; promo di toko</b></div>' +
      '<div class="q">' + qrSvg(teks, 600) + '</div>' +
      '<div><p class="l">Scan dengan kamera HP</p><p class="u">' + alamat + '</p></div>' +
      '<div class="a">Tanya stok lewat WhatsApp resmi toko 0811-2002-2574.<br>Pembayaran hanya di kasir toko. Kami tidak pernah meminta transfer ke rekening pribadi.</div>' +
      '</div><script>setTimeout(function(){print()},400)<\/script></body></html>');
    w.document.close();
  }

  /* ---------- Katalog: barang paling sering dilihat & ditanya ---------- */
  function katalogStatistik(box) {
    var hari = 30;
    var NAMA_ASAL = { qr: 'Scan QR di toko', wa: 'WhatsApp', ig: 'Instagram', tiktok: 'TikTok', maps: 'Google Maps', fb: 'Facebook', bagi: 'Link dibagikan pelanggan', aplikasi: 'Ikon di layar HP', langsung: 'Langsung / lainnya' };
    function muat() {
      box.replaceChildren(skel(2));
      api('katalogStatistik', { hari: hari }).then(gambar).catch(function (e) { box.replaceChildren(errBox(e)); });
    }
    function stokEl(x) {
      var tipis = x.stok <= 1;
      return el('small', { class: 'kt-stok' + (tipis ? ' tipis' : ''), text: 'stok ' + x.stok + ' pcs' });
    }
    function tabel(judul, xs, kunci) {
      return el('div', { class: 'kt-stat-kol' }, el('h4', { text: judul }),
        xs.length ? el('ol', { class: 'kt-stat-list' }, xs.map(function (x) {
          return el('li', null, el('span', { class: 'kt-stat-nama' }, el('b', { text: x.n }),
              el('small', null, x.g + (x.k4 ? ' · ' + x.k4 : '') + ' · ', stokEl(x))),
            el('span', { class: 'kt-stat-angka', text: String(x[kunci]) }));
        })) : el('p', { class: 'sub', text: 'Belum ada data.' }));
    }
    function salinTombol(teks, label) {
      return el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: label || 'Salin untuk usulan order', onclick: function () {
        copyText(teks()).then(function () { toast('Disalin, tinggal tempel di WhatsApp'); }, function () { toast('Gagal menyalin', true); });
      } });
    }
    function grafik(ph) {
      var W = 640, Hh = 120, n = ph.length || 1, bw = W / n, maks = Math.max(1, Math.max.apply(null, ph.map(function (x) { return Math.max(x[1], x[2], x[3] || 0); })));
      var svgNS = 'http://www.w3.org/2000/svg', g = document.createElementNS(svgNS, 'svg');
      g.setAttribute('viewBox', '0 0 ' + W + ' ' + (Hh + 18)); g.setAttribute('class', 'kt-grafik'); g.setAttribute('role', 'img');
      g.setAttribute('aria-label', 'Grafik harian: artikel dibuka dan tanya stok');
      ph.forEach(function (x, i) {
        [[x[1], 'l', 0], [x[2], 't', 1]].forEach(function (b) {
          var h = Math.round(b[0] / maks * Hh), r = document.createElementNS(svgNS, 'rect');
          r.setAttribute('x', (i * bw + b[2] * bw * 0.42 + bw * 0.08).toFixed(1)); r.setAttribute('y', Hh - h); r.setAttribute('width', (bw * 0.38).toFixed(1)); r.setAttribute('height', Math.max(h, b[0] ? 1 : 0));
          r.setAttribute('class', 'kt-bar-' + b[1]);
          var tt = document.createElementNS(svgNS, 'title'); tt.textContent = x[0] + ': ' + b[0] + (b[1] === 'l' ? ' dibuka' : ' tanya'); r.appendChild(tt);
          g.appendChild(r);
        });
        if (i === 0 || i === n - 1 || (n > 10 && i % Math.ceil(n / 6) === 0)) {
          var t = document.createElementNS(svgNS, 'text'); t.setAttribute('x', (i * bw + bw / 2).toFixed(1)); t.setAttribute('y', Hh + 14); t.setAttribute('text-anchor', i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle');
          t.setAttribute('class', 'kt-grafik-tgl'); t.textContent = x[0].slice(8, 10) + '/' + x[0].slice(5, 7); g.appendChild(t);
        }
      });
      return el('div', { class: 'kt-stat-kol kt-grafik-wadah' }, el('h4', { text: 'Tren harian' }),
        el('div', { class: 'kt-legenda' }, el('span', null, el('i', { class: 'kt-bar-l' }), 'Artikel dibuka'), el('span', null, el('i', { class: 'kt-bar-t' }), 'Tanya stok')), g);
    }
    function gambar(d) {
      var seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Rentang waktu' }, [7, 30, 90].map(function (h) {
        return el('button', { type: 'button', 'aria-pressed': String(h === hari), text: h + ' hari', onclick: function () { hari = h; muat(); } });
      }));
      var uk = d.ukuranKosong || [], ck = d.cariKosong || [], asal = d.asal || [];
      var totalAsal = asal.reduce(function (n, x) { return n + x.n; }, 0);
      var teksUk = function () {
        return 'Usulan order dari katalog EIGER Kartasura (' + hari + ' hari terakhir)\nUkuran yang dicari pelanggan tapi kosong di toko:\n\n' +
          uk.filter(function (x) { return !x.datang; }).map(function (x, i) { return (i + 1) + '. ' + x.n + ' (' + x.g + ') · ' + x.warna + ' · ukuran ' + x.ukuran + ' · dicari ' + x.n2 + 'x'; }).join('\n') +
          (ck.length ? '\n\nDicari tapi tidak ada di toko:\n' + ck.slice(0, 15).map(function (x) { return '- ' + x.kata + ' (' + x.n + 'x)'; }).join('\n') : '');
      };
      box.replaceChildren(el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Statistik katalog' }),
          el('p', { class: 'sub', text: 'Dari pengunjung katalog, tanpa data pribadi. Jumlah stok hanya terlihat di sini, tidak di katalog pelanggan.' })), seg),
        el('div', { class: 'kt-stat-angka-besar' },
          el('div', null, el('b', { text: String(totalAsal) }), el('span', { text: 'kunjungan' })),
          el('div', null, el('b', { text: String(d.lihat) }), el('span', { text: 'artikel dibuka' })),
          el('div', null, el('b', { text: String(d.tanya) }), el('span', { text: 'tanya stok (WhatsApp)' })),
          el('div', null, el('b', { text: String(uk.reduce(function (n, x) { return n + x.n2; }, 0)) }), el('span', { text: 'pilih ukuran kosong' }))),
        el('div', { class: 'kt-stat-grid' },
          grafik(d.perHari || []),
          el('div', { class: 'kt-stat-kol' }, el('h4', { text: 'Pengunjung datang dari' }),
            asal.length ? el('div', { class: 'kt-asal' }, asal.map(function (x) {
              var pc = totalAsal ? Math.round(x.n / totalAsal * 100) : 0;
              return el('div', { class: 'kt-asal-baris' }, el('span', { text: NAMA_ASAL[x.asal] || x.asal }), el('span', { class: 'kt-asal-bar' }, el('i', { style: 'width:' + pc + '%' })), el('b', { text: x.n + ' · ' + pc + '%' }));
            })) : el('p', { class: 'sub', text: 'Mulai tercatat sejak pembaruan ini. Pakai link berpenanda, mis. eigerkartasura.github.io/?dari=ig untuk bio Instagram.' }))),
        el('div', { class: 'kt-stat-kol kt-uk-kosong' },
          el('div', { class: 'kt-kol-kepala' }, el('div', null, el('h4', { text: 'Ukuran dicari tapi kosong' }),
            el('p', { class: 'sub', text: 'Pelanggan memilih ukuran yang sedang kosong. Bahan usulan order paling tajam: per artikel, warna dan ukuran.' })),
            uk.length || ck.length ? salinTombol(teksUk) : null),
          uk.length ? el('div', { class: 'kt-uk-tabel' }, uk.map(function (x) {
            return el('div', { class: 'kt-uk-baris' + (x.datang ? ' datang' : '') },
              el('span', { class: 'kt-stat-nama' }, el('b', { text: x.n }), el('small', null, x.g + ' · ', stokEl(x))),
              el('span', { class: 'kt-uk-varian', text: x.warna + ' · ' + x.ukuran }),
              el('span', { class: 'kt-uk-n', text: x.n2 + 'x' }),
              x.datang ? el('span', { class: 'kt-uk-tag', text: 'sudah datang' }) : el('span'));
          })) : el('p', { class: 'sub', text: 'Mulai tercatat sejak pembaruan ini.' })),
        el('div', { class: 'kt-stat-grid' }, tabel('Paling sering dilihat', d.topLihat, 'lihat'), tabel('Paling sering ditanya', d.topTanya, 'tanya'),
          el('div', { class: 'kt-stat-kol' }, el('h4', { text: 'Dicari tapi tidak ada di toko' }),
            el('p', { class: 'sub', text: 'Kata yang diketik pelanggan tanpa hasil.' }),
            ck.length ? el('ol', { class: 'kt-stat-list' }, ck.map(function (x) {
              return el('li', null, el('span', { class: 'kt-stat-nama' }, el('b', { text: x.kata })), el('span', { class: 'kt-stat-angka', text: String(x.n) }));
            })) : el('p', { class: 'sub', text: 'Belum ada.' }))));
    }
    muat();
  }

  /* ---------- Kabari pelanggan: daftar tunggu ukuran dari katalog ---------- */
  function viewKabari(v) {
    pageHead(v, 'Kabari Pelanggan', 'Pelanggan katalog yang minta dikabari saat ukuran kosong tersedia lagi. Yang ukurannya sudah datang tampil paling atas.');
    var box = el('div', { class: 'card' }, skel(3));
    v.append(box);
    function muat() {
      api('katalogTungguList').then(gambar).catch(function (e) { box.replaceChildren(errBox(e)); });
    }
    function selesai(r, status, tombol) {
      tombol.disabled = true;
      api('katalogTungguSelesai', { id: r.id, status: status }).then(function () { toast(status === 'batal' ? 'Dibatalkan' : 'Ditandai sudah dikabari'); muat(); })
        .catch(function (e) { tombol.disabled = false; toast(e.message, true); });
    }
    function gambar(rows) {
      if (!rows.length) { box.replaceChildren(el('p', { class: 'sub', text: 'Belum ada pelanggan yang menunggu. Permintaan masuk dari tombol "Kabari saya" di katalog saat pelanggan memilih ukuran yang kosong.' })); return; }
      var siap = rows.filter(function (r) { return r.tersedia; }).length;
      box.replaceChildren(
        el('p', { class: 'sub', text: rows.length + ' permintaan menunggu' + (siap ? ', ' + siap + ' ukurannya sudah tersedia. Kabari sekarang.' : '. Belum ada ukuran yang datang.') }),
        el('div', { class: 'kt-tunggu' }, rows.map(function (r) {
          var wa = '62' + r.wa.replace(/^0/, '');
          var pesan = 'Halo Kak ' + r.nama + ', kami dari EIGER Store A. Yani Kartasura. ' + r.artikel + ' warna ' + r.warna.toLowerCase() + ' ukuran ' + r.ukuran +
            ' yang Kakak tanyakan sudah tersedia di toko. Mau kami simpankan? Terima kasih.';
          var b1 = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Sudah dikabari', onclick: function () { selesai(r, 'dihubungi', b1); } });
          var b2 = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Batal', onclick: function () { selesai(r, 'batal', b2); } });
          return el('div', { class: 'kt-tunggu-baris' + (r.tersedia ? ' siap' : '') },
            el('div', null, el('b', { text: r.nama + ' · ' + r.wa }),
              el('div', { class: 'sub', text: r.artikel + ' (' + r.generic + ') · ' + r.warna + ' · ' + r.ukuran }),
              el('small', { class: r.tersedia ? 'kt-ok' : 'sub', text: (r.tersedia ? 'Ukuran sudah tersedia · ' : 'Masih kosong · ') + 'diminta ' + fTime(r.waktu) })),
            el('div', { class: 'tags' },
              r.tersedia ? el('a', { class: 'btn btn-primary btn-sm', href: 'https://wa.me/' + wa + '?text=' + encodeURIComponent(pesan), target: '_blank', rel: 'noopener', text: 'Kabari via WA' }) : null,
              b1, b2));
        })));
    }
    muat();
  }


  /* ---------- Katalog: data artikel publik (dipakai pemilih artikel poster & koleksi) ---------- */
  var KT_DATA = null;
  function ktData() {
    if (KT_DATA) return Promise.resolve(KT_DATA);
    return api('katalog').then(function (d) { KT_DATA = d; return d; });
  }
  function ktNama(s) { return String(s || '').toLowerCase().replace(/(^|[\s\-(\/])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  /** Alamat foto katalog bisa dipendekkan mesin (lihat fotoRingkas_ di Code.gs) → kembalikan ke alamat lengkap. */
  function ktFotoPenuh(u) { u = String(u || ''); return !u || /^https?:/.test(u) ? u : 'https://d1yutv2xslo29o.cloudfront.net/' + u.replace(/^~/, 'product/variant/media/web/'); }
  function ktFoto(it) { return (it.f || []).map(ktFotoPenuh).filter(function (u) { return u && !/\/(thumbnail|small)\//.test(u); })[0] || ''; }
  /** Kotak cari artikel: ketik nama/kode → klik hasil. */
  function ktPemilih(onPilih, placeholder) {
    var hasil = el('div', { class: 'kt-cari-hasil' });
    var inp = el('input', { type: 'search', placeholder: placeholder || 'Cari nama atau kode artikel', 'aria-label': 'Cari artikel' });
    var t;
    inp.addEventListener('input', function () {
      clearTimeout(t);
      t = setTimeout(function () {
        var q = inp.value.trim().toLowerCase();
        if (q.length < 2) { hasil.replaceChildren(); return; }
        ktData().then(function (d) {
          var kata = q.split(/\s+/);
          var xs = d.items.filter(function (it) { var t = (it.n + ' ' + it.g + ' ' + it.k4).toLowerCase(); return kata.every(function (k) { return t.indexOf(k) >= 0; }); }).slice(0, 12);
          hasil.replaceChildren.apply(hasil, xs.length ? xs.map(function (it) {
            var f = ktFoto(it);
            return el('button', { type: 'button', class: 'kt-cari-baris', onclick: function () { onPilih(it); } },
              f ? el('img', { src: f, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : el('span', { class: 'kt-cari-kosong' }),
              el('span', null, el('b', { text: ktNama(it.n) }), el('small', { text: it.g + (it.pr ? ' · promo ' + it.pr.d + '%' : '') })));
          }) : [el('p', { class: 'sub', text: 'Tidak ada artikel cocok.' })]);
        }).catch(function (e) { hasil.replaceChildren(errBox(e)); });
      }, 250);
    });
    return el('div', { class: 'kt-cari' }, inp, hasil);
  }

  /* ---------- Katalog: koleksi pilihan toko ---------- */
  var KT_LATAR = { merbabu: ['Merbabu keemasan', '1575573685828-7c1e20f05124'], awan: ['Lautan awan', '1685360594641-91fb52833b3b'], senja: ['Senja', '1651890044335-a55d59f5b167'],
    hijau: ['Punggungan hijau', '1647067379984-9e0e069b097a'], puncak: ['Puncak berawan', '1724076150462-8fcb67d8abb3'], malam: ['Senja ungu', '1501600696725-895c50e7ae0a'] };
  function ktLatarUrl(k, w) { return 'https://images.unsplash.com/photo-' + (KT_LATAR[k] || KT_LATAR.merbabu)[1] + '?w=' + (w || 600) + '&q=70&auto=format&fit=crop'; }
  function katalogKoleksi(box) {
    function muat() {
      Promise.all([api('katalogKoleksiList'), ktData()]).then(function (r) { daftar(r[0], r[1]); }).catch(function (e) { box.replaceChildren(errBox(e)); });
    }
    function daftar(xs, d) {
      var G = {}; d.items.forEach(function (it) { G[it.g] = it; });
      box.replaceChildren(el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Pilihan toko (koleksi)' }),
          el('p', { class: 'sub', text: 'Etalase tematik di beranda katalog, misalnya "Siap naik Merbabu" atau "Hadiah di bawah 200 rb". Artikel yang stoknya habis otomatis tidak ditampilkan.' })),
          el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Tambah koleksi', onclick: function () { form({ judul: '', sub: '', latar: 'merbabu', artikel: [], aktif: true }, G); } })),
        xs.length ? el('div', { class: 'kt-kol-list' }, xs.map(function (k) {
          var ada = k.artikel.filter(function (g) { return G[g]; }).length;
          return el('div', { class: 'kt-kol', style: "background-image:linear-gradient(90deg,rgba(10,26,79,.9),rgba(10,26,79,.35)),url('" + ktLatarUrl(k.latar, 500) + "')" },
            el('div', null, el('b', { text: k.judul }), el('small', { text: (k.sub ? k.sub + ' · ' : '') + ada + ' dari ' + k.artikel.length + ' artikel ada stok' + (k.aktif ? '' : ' · disembunyikan') })),
            el('div', { class: 'tags' },
              el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Ubah', onclick: function () { form(k, G); } }),
              el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Hapus', onclick: function (e) {
                if (!confirm('Hapus koleksi "' + k.judul + '"?')) return;
                e.target.disabled = true;
                api('katalogKoleksiHapus', { id: k.id }).then(function () { toast('Koleksi dihapus'); muat(); }).catch(function (x) { e.target.disabled = false; toast(x.message, true); });
              } })));
        })) : el('p', { class: 'sub', text: 'Belum ada koleksi. Tambahkan satu untuk mengisi bagian "Pilihan toko" di beranda katalog.' }));
    }
    function form(k, G) {
      var pilih = k.artikel.slice();
      var judul = el('input', { type: 'text', value: k.judul, maxlength: '50', placeholder: 'Siap naik Merbabu' });
      var sub = el('input', { type: 'text', value: k.sub || '', maxlength: '80', placeholder: 'Perlengkapan pendakian 1–2 hari (boleh kosong)' });
      var latar = k.latar || 'merbabu';
      var aktif = el('input', { type: 'checkbox' }); aktif.checked = k.aktif !== false;
      var latarBox = el('div', { class: 'kt-latar' });
      function gambarLatar() {
        latarBox.replaceChildren.apply(latarBox, Object.keys(KT_LATAR).map(function (id) {
          return el('button', { type: 'button', 'aria-pressed': String(id === latar), title: KT_LATAR[id][0], style: "background-image:url('" + ktLatarUrl(id, 240) + "')", onclick: function () { latar = id; gambarLatar(); } },
            el('span', { text: KT_LATAR[id][0] }));
        }));
      }
      var chips = el('div', { class: 'kt-kol-chips' });
      function gambarChips() {
        chips.replaceChildren.apply(chips, pilih.length ? pilih.map(function (g, i) {
          var it = G[g];
          return el('span', { class: 'kt-chip' + (it ? '' : ' habis') }, (it ? ktNama(it.n) : g + ' (stok habis)'),
            el('button', { type: 'button', 'aria-label': 'Hapus', text: '×', onclick: function () { pilih.splice(i, 1); gambarChips(); } }));
        }) : [el('p', { class: 'sub', text: 'Belum ada artikel. Cari lalu klik untuk menambahkan (minimal 2).' })]);
      }
      gambarLatar(); gambarChips();
      var simpan = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan koleksi' });
      simpan.addEventListener('click', function () {
        simpan.disabled = true;
        api('katalogKoleksiSimpan', { koleksi: { id: k.id, judul: judul.value, sub: sub.value, latar: latar, artikel: pilih, urut: k.urut, aktif: aktif.checked } })
          .then(function () { toast('Koleksi disimpan. Tampil di katalog dalam beberapa menit.'); muat(); })
          .catch(function (e) { simpan.disabled = false; toast(e.message, true); });
      });
      box.replaceChildren(el('div', { class: 'card-head' }, el('h3', { text: k.id ? 'Ubah koleksi' : 'Koleksi baru' })),
        el('div', { class: 'kt-form' },
          el('label', null, 'Judul', judul), el('label', null, 'Keterangan singkat', sub),
          el('div', null, el('div', { class: 'kt-form-label', text: 'Foto latar' }), latarBox),
          el('div', null, el('div', { class: 'kt-form-label', text: 'Artikel (urutan = urutan tampil)' }), chips,
            ktPemilih(function (it) { if (pilih.indexOf(it.g) < 0) { pilih.push(it.g); gambarChips(); } else toast('Sudah ada di koleksi'); })),
          el('label', { class: 'kt-cek' }, aktif, 'Tampilkan di katalog'),
          el('div', { class: 'tags' }, simpan, el('button', { class: 'btn btn-ghost', type: 'button', text: 'Batal', onclick: muat }))));
    }
    muat();
  }

  /* ---------- Katalog: poster otomatis untuk Status WA / Story IG ---------- */
  var KT_POSTER_DESAIN = [
    { id: 'merbabu', nama: 'Merbabu', latar: 'merbabu' },
    { id: 'senja', nama: 'Senja promo', latar: 'senja' },
    { id: 'navy', nama: 'Navy bersih', latar: 'awan' }
  ];
  var KT_POSTER_UKURAN = { story: [1080, 1920, 'Story / Status (9:16)'], feed: [1080, 1350, 'Feed IG (4:5)'] };
  function ktGambarData(url) {
    return api('katalogGambar', { url: url }).then(function (data) {
      return new Promise(function (ok, gagal) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { gagal(new Error('Gambar gagal dibaca')); }; i.src = data; });
    });
  }
  function rpTeks(n) { return 'Rp' + new Intl.NumberFormat('id-ID').format(Math.round(n)); }
  function ktBungkus(ctx, teks, maksLebar, maksBaris) {
    var kata = String(teks).split(/\s+/), baris = [], kini = '';
    kata.forEach(function (k) { var c = kini ? kini + ' ' + k : k; if (ctx.measureText(c).width > maksLebar && kini) { baris.push(kini); kini = k; } else kini = c; });
    if (kini) baris.push(kini);
    if (baris.length > maksBaris) { baris = baris.slice(0, maksBaris); baris[maksBaris - 1] = baris[maksBaris - 1].replace(/\s*\S*$/, '') + '…'; }
    return baris;
  }
  function ktRound(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function ktCover(ctx, img, x, y, w, h) {
    var s = Math.max(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s;
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  function ktContain(ctx, img, x, y, w, h) {
    var s = Math.min(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s;
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  function ktQR(ctx, teks, x, y, ukuran, warna) {
    var q = window.qrcode(0, 'M'); q.addData(teks); q.make();
    var n = q.getModuleCount(), s = ukuran / n;
    ctx.fillStyle = warna || '#0A1A4F';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect(Math.round(x + c * s), Math.round(y + r * s), Math.ceil(s), Math.ceil(s));
  }
  /** Gambar satu poster ke kanvas. p = {nama, harga, coret, diskon, sampai, url, kode}.
   *  Tata letak dihitung dari bawah ke atas (kaki → QR → harga → nama → foto) supaya tidak pernah bertumpuk. */
  function ktGambarPoster(cv, desain, ukuran, p, foto, latar) {
    var W = ukuran[0], H = ukuran[1], ctx = cv.getContext('2d'), F = "'Plus Jakarta Sans', system-ui, sans-serif";
    cv.width = W; cv.height = H;
    var story = H > 1500, pad = 72, navy = '#0A1A4F', bata = '#C0392B';
    var k = story ? 1 : .7; // skala huruf (feed lebih pendek)
    // latar
    if (desain.id === 'navy') {
      ctx.fillStyle = navy; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalAlpha = .6; ktCover(ctx, latar, 0, H * .5, W, H * .5); ctx.restore();
      var g0 = ctx.createLinearGradient(0, H * .5, 0, H); g0.addColorStop(0, navy); g0.addColorStop(.35, 'rgba(10,26,79,.35)'); g0.addColorStop(1, 'rgba(10,26,79,.92)');
      ctx.fillStyle = g0; ctx.fillRect(0, H * .5, W, H * .5);
    } else {
      ktCover(ctx, latar, 0, 0, W, H);
      var g = ctx.createLinearGradient(0, 0, 0, H);
      if (desain.id === 'senja') { g.addColorStop(0, 'rgba(120,28,20,.55)'); g.addColorStop(.45, 'rgba(120,28,20,.2)'); g.addColorStop(1, 'rgba(60,10,8,.92)'); }
      else { g.addColorStop(0, 'rgba(10,26,79,.55)'); g.addColorStop(.4, 'rgba(10,26,79,.12)'); g.addColorStop(1, 'rgba(10,26,79,.94)'); }
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    // kepala
    ctx.fillStyle = '#fff'; ctx.font = '800 ' + Math.round(58 * k) + 'px ' + F; ctx.fillText('EIGER', pad, pad);
    var lebarEiger = ctx.measureText('EIGER').width;
    ctx.font = '500 ' + Math.round(34 * k) + 'px ' + F; ctx.globalAlpha = .9;
    ctx.fillRect(pad + lebarEiger + 18, pad + Math.round(10 * k), 3, Math.round(46 * k));
    ctx.fillText('Store A. Yani Kartasura', pad + lebarEiger + 36, pad + Math.round(16 * k)); ctx.globalAlpha = 1;
    if (p.diskon) { // lencana bulat
      var br = Math.round(92 * k), bcx = W - pad - br, bcy = pad + br - 18;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
      ctx.fillStyle = bata; ctx.beginPath(); ctx.arc(bcx, bcy, br, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bcx, bcy, br - 10, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.round(62 * k) + 'px ' + F; ctx.fillText(p.diskon + '%', bcx, bcy - Math.round(10 * k));
      ctx.font = '700 ' + Math.round(26 * k) + 'px ' + F; ctx.fillText('OFF', bcx, bcy + Math.round(38 * k));
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    }
    // ---- dari bawah ke atas ----
    var kakiY = H - pad - Math.round(30 * k);
    ctx.font = '500 ' + Math.round(22 * k) + 'px ' + F; ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.fillText('Foto latar: Unsplash · Kode ' + p.kode, pad, kakiY + Math.round(36 * k));
    ctx.font = '600 ' + Math.round(32 * k) + 'px ' + F; ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.fillText('WA 0811-2002-2574  ·  Jl. A. Yani Km 7 Kartasura', pad, kakiY);
    var qs = Math.round(210 * k), kotakQ = qs + 44, barisY = kakiY - 36 - kotakQ, qx = W - pad - kotakQ;
    ctx.fillStyle = '#fff'; ktRound(ctx, qx, barisY, kotakQ, kotakQ, 24); ctx.fill();
    ktQR(ctx, p.url, qx + 22, barisY + 22, qs, navy);
    var lebarKiri = qx - pad - 30;
    ctx.fillStyle = '#fff'; ctx.font = '800 ' + Math.round(48 * k) + 'px ' + F;
    var ajak = ktBungkus(ctx, 'Scan untuk cek stok', lebarKiri, 2);
    var ajakLH = Math.round(58 * k), ajakH = ajak.length * ajakLH + Math.round(50 * k), ajakY = barisY + (kotakQ - ajakH) / 2;
    ajak.forEach(function (b, i) { ctx.fillText(b, pad, ajakY + i * ajakLH); });
    ctx.font = '500 ' + Math.round(34 * k) + 'px ' + F; ctx.globalAlpha = .9;
    ctx.fillText(ktBungkus(ctx, 'dan ukuran yang ada di toko', lebarKiri, 1)[0], pad, ajakY + ajak.length * ajakLH + 6); ctx.globalAlpha = 1;
    // harga + masa promo + nama (di atas baris QR)
    var y = barisY - 40;
    if (p.sampai) {
      ctx.font = '600 ' + Math.round(36 * k) + 'px ' + F; ctx.fillStyle = 'rgba(255,255,255,.92)';
      var tp = ktBungkus(ctx, 'Promo di toko berlaku s/d ' + p.sampai, W - pad * 2, 1)[0];
      y -= Math.round(44 * k); ctx.fillText(tp, pad, y); y -= Math.round(22 * k);
    }
    if (p.harga) {
      var ukH = Math.round(96 * k), kotakH = Math.round(124 * k);
      y -= kotakH;
      ctx.font = '800 ' + ukH + 'px ' + F;
      var th = rpTeks(p.harga), lw = ctx.measureText(th).width;
      if (desain.id === 'navy') { ctx.fillStyle = '#fff'; ctx.fillText(th, pad, y + 10); }
      else { ctx.fillStyle = bata; ktRound(ctx, pad - 8, y, lw + 44, kotakH, 22); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(th, pad + 14, y + Math.round(14 * k)); }
      if (p.coret && p.coret > p.harga) {
        ctx.font = '500 ' + Math.round(44 * k) + 'px ' + F; ctx.fillStyle = 'rgba(255,255,255,.78)';
        var cx = pad + lw + (desain.id === 'navy' ? 28 : 64), ct = rpTeks(p.coret), cw = ctx.measureText(ct).width, cy = y + Math.round(42 * k);
        ctx.fillText(ct, cx, cy); ctx.fillRect(cx, cy + Math.round(25 * k), cw, 4);
      }
      y -= Math.round(26 * k);
    }
    ctx.font = '800 ' + Math.round(72 * k) + 'px ' + F; ctx.fillStyle = '#fff';
    var nm = ktBungkus(ctx, p.nama, W - pad * 2, 2), nmLH = Math.round(84 * k);
    y -= nm.length * nmLH;
    nm.forEach(function (b, i) { ctx.fillText(b, pad, y + i * nmLH); });
    // foto produk (latar sudah dihapus) melayang di sisa ruang atas, dengan cahaya & alas
    var atas = pad + Math.round(150 * k), bawah = y - 40, ph = Math.max(200, bawah - atas), pw = W - pad * 2;
    var cx = W / 2, cy = atas + ph * .46, alasY = atas + ph * .9;
    if (desain.id === 'senja') { // lingkaran cahaya hangat
      var hr = Math.min(pw, ph) * .52, halo = ctx.createRadialGradient(cx, cy, hr * .1, cx, cy, hr);
      halo.addColorStop(0, 'rgba(255,236,200,.95)'); halo.addColorStop(.55, 'rgba(255,190,120,.45)'); halo.addColorStop(1, 'rgba(255,160,90,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, hr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,230,190,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, hr * .82, 0, Math.PI * 2); ctx.stroke();
    } else if (desain.id === 'navy') { // alas bulat bercahaya
      var ag = ctx.createLinearGradient(0, alasY - 40, 0, alasY + 60); ag.addColorStop(0, '#2B4CB0'); ag.addColorStop(1, '#0A1A4F');
      ctx.fillStyle = ag; ctx.beginPath(); ctx.ellipse(cx, alasY + 20, pw * .42, 70 * k, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.ellipse(cx, alasY, pw * .42, 56 * k, 0, 0, Math.PI * 2); ctx.fill();
      var sg = ctx.createRadialGradient(cx, cy, 10, cx, cy, ph * .55); sg.addColorStop(0, 'rgba(120,160,255,.35)'); sg.addColorStop(1, 'rgba(120,160,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(pad, atas, pw, ph);
    } else { // merbabu: sorotan lembut
      var mg = ctx.createRadialGradient(cx, cy, 10, cx, cy, ph * .6); mg.addColorStop(0, 'rgba(255,240,215,.55)'); mg.addColorStop(1, 'rgba(255,240,215,0)');
      ctx.fillStyle = mg; ctx.fillRect(0, atas - 40, W, ph + 80);
    }
    // bayangan jatuh di bawah produk
    var bs = ctx.createRadialGradient(cx, alasY, 4, cx, alasY, pw * .36); bs.addColorStop(0, 'rgba(0,0,0,.45)'); bs.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(cx, alasY); ctx.scale(1, .16); ctx.translate(-cx, -alasY); ctx.fillStyle = bs; ctx.beginPath(); ctx.arc(cx, alasY, pw * .36, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (foto) {
      var mw = pw * .86, mh = ph * .82, sk = Math.min(mw / foto.width, mh / foto.height), fw = foto.width * sk, fh = foto.height * sk;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 26;
      ctx.drawImage(foto, cx - fw / 2, alasY - fh - 10, fw, fh); ctx.restore();
    }
  }

  /* ---------- Katalog: Story "kejutan" berisi beberapa produk melayang (latar produk dihapus otomatis) ---------- */
  /* Hapus latar foto produk.
   * Utama: model U²-Net kecil (assets/model/u2netp.onnx, Apache-2.0) dijalankan di browser lewat onnxruntime-web,
   * sehingga bagian produk yang berwarna putih/terang (sol, tumit, logo) tidak ikut terhapus.
   * Cadangan bila model gagal dimuat: isi banjir dari tepi yang hanya menembus latar putih bersih. */
  var ORT_JS = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.js';
  var sesiLatar = null;
  function ktModelLatar() {
    if (!sesiLatar) sesiLatar = loadScript(ORT_JS).then(function () {
      window.ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
      window.ort.env.wasm.numThreads = 1;
      return window.ort.InferenceSession.create('assets/model/u2netp.onnx?v=1', { executionProviders: ['wasm'] });
    }).catch(function (e) { sesiLatar = null; throw e; });
    return sesiLatar;
  }
  function ktKanvasDari(img, maks) {
    var sk = Math.min(1, maks / Math.max(img.width, img.height));
    var c = document.createElement('canvas'); c.width = Math.round(img.width * sk); c.height = Math.round(img.height * sk);
    c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  /** Potong kanvas ke batas piksel yang tidak transparan. */
  function ktPotong(c) {
    var w = c.width, h = c.height, px = c.getContext('2d').getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) return c;
    var o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return o;
  }
  /** Masker latar dengan model AI. Hasil: kanvas produk tanpa latar. */
  var antreAI = Promise.resolve();
  function ktLatarAI(img) {
    var tugas = antreAI.then(function () { return ktLatarAI1(img); });
    antreAI = tugas.catch(function () { /* lanjut antrean */ });
    return tugas;
  }
  function ktLatarAI1(img) {
    return ktModelLatar().then(function (sesi) {
      var c = ktKanvasDari(img, 1000), w = c.width, h = c.height;
      // masukan 320x320 (dinormalisasi seperti rembg)
      var S = 320, k = document.createElement('canvas'); k.width = k.height = S;
      var kx = k.getContext('2d', { willReadFrequently: true }); kx.fillStyle = '#fff'; kx.fillRect(0, 0, S, S); kx.drawImage(c, 0, 0, S, S);
      var d = kx.getImageData(0, 0, S, S).data, n = S * S, mx = 1;
      for (var i = 0; i < n * 4; i++) if (i % 4 !== 3 && d[i] > mx) mx = d[i];
      var M = [0.485, 0.456, 0.406], SD = [0.229, 0.224, 0.225], inp = new Float32Array(3 * n);
      for (var j = 0; j < n; j++) for (var ch = 0; ch < 3; ch++) inp[ch * n + j] = (d[j * 4 + ch] / mx - M[ch]) / SD[ch];
      var masuk = {}; masuk[sesi.inputNames[0]] = new window.ort.Tensor('float32', inp, [1, 3, S, S]);
      return sesi.run(masuk).then(function (out) {
        var m = out[sesi.outputNames[0]].data, lo = Infinity, hi = -Infinity;
        for (var q = 0; q < n; q++) { if (m[q] < lo) lo = m[q]; if (m[q] > hi) hi = m[q]; }
        // masker 320 → kanvas abu-abu → diperbesar halus ke ukuran foto
        var mk = document.createElement('canvas'); mk.width = mk.height = S;
        var mkx = mk.getContext('2d'), md = mkx.createImageData(S, S);
        for (var r = 0; r < n; r++) { var v = Math.round(255 * (m[r] - lo) / Math.max(1e-6, hi - lo)); md.data[r * 4] = md.data[r * 4 + 1] = md.data[r * 4 + 2] = v; md.data[r * 4 + 3] = 255; }
        mkx.putImageData(md, 0, 0);
        var besar = document.createElement('canvas'); besar.width = w; besar.height = h;
        var bx = besar.getContext('2d', { willReadFrequently: true }); bx.imageSmoothingQuality = 'high'; bx.drawImage(mk, 0, 0, w, h);
        var mb = bx.getImageData(0, 0, w, h).data;
        var cx = c.getContext('2d', { willReadFrequently: true }), fd = cx.getImageData(0, 0, w, h), px = fd.data;
        // gabungan: AI menjaga bagian putih produk (sol, tumit); masker banjir menjaga bagian berwarna yang terlewat AI (tali, gagang, ujung)
        var banjir = ktMaskerBanjir(px, w, h);
        // area dekat produk menurut AI (masker 320 dilebarkan ±4 sel) — hanya di sini bagian berwarna boleh dipaksa tetap
        var dekat = new Uint8Array(n), R4 = 4;
        for (var yy = 0; yy < S; yy++) for (var xx = 0; xx < S; xx++) {
          if ((m[yy * S + xx] - lo) / Math.max(1e-6, hi - lo) < 0.5) continue;
          for (var dy = -R4; dy <= R4; dy++) for (var dx = -R4; dx <= R4; dx++) { var ny = yy + dy, nx = xx + dx; if (ny >= 0 && ny < S && nx >= 0 && nx < S) dekat[ny * S + nx] = 1; }
        }
        for (var t = 0; t < w * h; t++) {
          var a = mb[t * 4] / 255;
          a = Math.min(1, Math.max(0, (a - 0.1) / 0.55)); // pertegas batas
          var R = px[t * 4], G = px[t * 4 + 1], B = px[t * 4 + 2], mn = Math.min(R, G, B), mxx = Math.max(R, G, B);
          if (banjir[t]) a = Math.min(a, mxx - mn < 8 && mn > 247 ? 0.12 : a); // putih bersih yang tersambung ke tepi = latar
          else if ((mn < 215 || mxx - mn > 28) && dekat[Math.min(S - 1, Math.floor((Math.floor(t / w)) * S / h)) * S + Math.min(S - 1, Math.floor((t % w) * S / w))]) a = 1; // jelas bagian produk di dekat bentuk produk
          px[t * 4 + 3] = Math.round(px[t * 4 + 3] * a);
        }
        cx.putImageData(fd, 0, 0);
        return ktPotong(c);
      });
    });
  }
  /** Masker latar putih dari tepi: 1 = latar. Hanya menembus putih bersih dengan perubahan warna yang halus. */
  function ktMaskerBanjir(px, w, h) {
    var n = w * h, lum = function (i) { return (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3; };
    var putih = function (i) { var r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2]; return px[i * 4 + 3] < 20 || (Math.min(r, g, b) > 243 && Math.max(r, g, b) - Math.min(r, g, b) < 10); };
    var latar = new Uint8Array(n), antre = new Int32Array(n), ujung = 0, awal = 0;
    var masuk = function (i, dari) { if (!latar[i] && putih(i) && (dari < 0 || Math.abs(lum(i) - lum(dari)) < 4)) { latar[i] = 1; antre[ujung++] = i; } };
    for (var i = 0; i < w; i++) { masuk(i, -1); masuk(n - 1 - i, -1); }
    for (var j = 0; j < h; j++) { masuk(j * w, -1); masuk(j * w + w - 1, -1); }
    while (awal < ujung) { var k = antre[awal++], kx = k % w, ky = (k - kx) / w; if (kx > 0) masuk(k - 1, k); if (kx < w - 1) masuk(k + 1, k); if (ky > 0) masuk(k - w, k); if (ky < h - 1) masuk(k + w, k); }
    return latar;
  }
  /** Cadangan tanpa AI. */
  function ktLatarSederhana(img) {
    var c = ktKanvasDari(img, 900), w = c.width, h = c.height, x = c.getContext('2d', { willReadFrequently: true });
    var d = x.getImageData(0, 0, w, h), px = d.data, latar = ktMaskerBanjir(px, w, h);
    for (var q = 0; q < w * h; q++) if (latar[q]) px[q * 4 + 3] = 0;
    x.putImageData(d, 0, 0);
    return ktPotong(c);
  }
  /** Foto produk tanpa latar (Promise kanvas). */
  function ktTanpaLatar(img) {
    return ktLatarAI(img).catch(function (e) { if (window.console) console.warn('Hapus latar AI gagal, pakai cara sederhana:', e); return ktLatarSederhana(img); });
  }
  /** Angka acak yang selalu sama untuk bibit yang sama (konfeti tidak berubah tiap digambar ulang). */
  function ktAcak(bibit) { var a = bibit >>> 0 || 1; return function () { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 10000) / 10000; }; }
  /** Teks besar bergaya emas 3D. */
  function ktTeksEmas(ctx, teks, x, y, ukuran, F) {
    ctx.font = '900 ' + ukuran + 'px ' + F; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var dalam = Math.round(ukuran * .07);
    for (var i = dalam; i > 0; i--) { ctx.fillStyle = i > dalam * .5 ? '#5A1209' : '#8A2414'; ctx.fillText(teks, x + i * .35, y + i); }
    var g = ctx.createLinearGradient(0, y - ukuran * .85, 0, y + ukuran * .1);
    g.addColorStop(0, '#FFFBE8'); g.addColorStop(.38, '#FFE08A'); g.addColorStop(.62, '#F6B93B'); g.addColorStop(1, '#E58E1A');
    ctx.shadowColor = 'rgba(255,190,90,.55)'; ctx.shadowBlur = ukuran * .25;
    ctx.fillStyle = g; ctx.fillText(teks, x, y);
    ctx.shadowBlur = 0; ctx.lineWidth = Math.max(2, ukuran * .015); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.strokeText(teks, x, y);
  }
  /** Gambar Story 1080x1920. o = {judul1, judul2, sub, sorot, produk:[{img, diskon}], url, latar}. */
  function ktGambarKejutan(cv, o) {
    var W = 1080, H = 1920, ctx = cv.getContext('2d'), F = "'Plus Jakarta Sans', system-ui, sans-serif";
    cv.width = W; cv.height = H;
    var acak = ktAcak(o.bibit || 7);
    // latar: sorotan panggung merah bata ke gelap
    var rg = ctx.createRadialGradient(W / 2, 1180, 40, W / 2, 1080, 1250);
    rg.addColorStop(0, '#FFD08A'); rg.addColorStop(.16, '#F07A3E'); rg.addColorStop(.42, '#C0392B'); rg.addColorStop(.75, '#7E1D16'); rg.addColorStop(1, '#2A0A10');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    if (o.latar) { // siluet gunung samar di bawah
      ctx.save(); ctx.globalAlpha = .28; ctx.globalCompositeOperation = 'multiply'; ktCover(ctx, o.latar, 0, H * .58, W, H * .42); ctx.restore();
    }
    // berkas cahaya
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var r = 0; r < 9; r++) {
      var sud = -Math.PI / 2 + (r - 4) * .19, pj = 1500;
      ctx.beginPath(); ctx.moveTo(W / 2, 1300);
      ctx.lineTo(W / 2 + Math.cos(sud - .035) * pj, 1300 + Math.sin(sud - .035) * pj); ctx.lineTo(W / 2 + Math.cos(sud + .035) * pj, 1300 + Math.sin(sud + .035) * pj); ctx.closePath();
      var bg = ctx.createLinearGradient(W / 2, 1300, W / 2, 200); bg.addColorStop(0, 'rgba(255,200,120,.16)'); bg.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = bg; ctx.fill();
    }
    ctx.restore();
    // konfeti belakang (buram)
    function konfeti(jml, buram, uk) {
      for (var i = 0; i < jml; i++) {
        var x = acak() * W, y = 660 + acak() * 1000, a = acak() * Math.PI, w = uk * (.6 + acak()), h = w * (.35 + acak() * .3);
        ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.filter = buram ? 'blur(' + buram + 'px)' : 'none';
        var gg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); gg.addColorStop(0, '#FFE7A3'); gg.addColorStop(.5, '#F2B640'); gg.addColorStop(1, '#C47F12');
        ctx.fillStyle = acak() < .2 ? 'rgba(255,255,255,.9)' : gg; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.restore();
      }
      ctx.filter = 'none';
    }
    konfeti(26, 6, 40);
    // kepala: nama toko
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.font = '800 40px ' + F; ctx.fillText('EIGER  ·  STORE A. YANI KARTASURA', W / 2, 150);
    // judul emas 3D
    ktTeksEmas(ctx, o.judul1 || 'Promo Toko', W / 2, 300, 118, F);
    ktTeksEmas(ctx, o.judul2 || 'Kejutan', W / 2, 500, 200, F);
    // sub judul dengan bagian disorot
    ctx.font = '700 46px ' + F; ctx.textAlign = 'left';
    var sub = o.sub || '', sorot = o.sorot || '', i0 = sorot ? sub.indexOf(sorot) : -1;
    var bag = i0 >= 0 ? [sub.slice(0, i0), sorot, sub.slice(i0 + sorot.length)] : [sub, '', ''];
    var ws = bag.map(function (t, i) { ctx.font = (i === 1 ? '900 56px ' : '700 46px ') + F; return ctx.measureText(t).width; });
    var sx = (W - ws[0] - ws[1] - ws[2]) / 2;
    bag.forEach(function (t, i) { ctx.font = (i === 1 ? '900 56px ' : '700 46px ') + F; ctx.fillStyle = i === 1 ? '#FFE14D' : '#fff'; ctx.fillText(t, sx, 600); sx += ws[i]; });
    // cahaya dari kotak
    var gl = ctx.createRadialGradient(W / 2, 1310, 10, W / 2, 1310, 520); gl.addColorStop(0, 'rgba(255,240,200,.95)'); gl.addColorStop(.35, 'rgba(255,190,110,.45)'); gl.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = gl; ctx.fillRect(0, 700, W, 1100);
    // produk melayang (di belakang tutup kotak)
    var pos = [[300, 1060, -14, 410], [790, 1030, 12, 410], [545, 880, -4, 390], [215, 1330, 9, 320], [870, 1310, -10, 320]];
    var ps = o.produk.slice(0, 5);
    var urutan = ps.length <= 3 ? [2, 0, 1] : ps.length === 4 ? [2, 0, 1, 3] : [2, 0, 1, 3, 4];
    ps.forEach(function (p, i) {
      var t = pos[urutan[i]], im = p.img; if (!im) return;
      var s = t[3] / Math.max(im.width, im.height), w = im.width * s, h = im.height * s;
      ctx.save(); ctx.translate(t[0], t[1]); ctx.rotate(t[2] * Math.PI / 180);
      ctx.shadowColor = 'rgba(40,5,0,.55)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 34;
      ctx.drawImage(im, -w / 2, -h / 2, w, h);
      ctx.restore();
      if (p.diskon) { // lencana diskon kecil
        var bx = t[0] + w * .32, by = t[1] - h * .5;
        ctx.save(); ctx.translate(bx, by); ctx.rotate(-.12);
        ctx.fillStyle = '#FFE14D'; ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8A1A10'; ctx.textAlign = 'center'; ctx.font = '900 40px ' + F; ctx.fillText('-' + p.diskon + '%', 0, 14); ctx.restore();
      }
    });
    // kotak hadiah merah bata dengan pita emas
    var kx = W / 2 - 230, ky = 1430, kw = 460, kh = 250;
    var kg = ctx.createLinearGradient(kx, ky, kx + kw, ky + kh); kg.addColorStop(0, '#D9493A'); kg.addColorStop(.55, '#A92A1F'); kg.addColorStop(1, '#6E140E');
    ctx.save(); ctx.shadowColor = 'rgba(30,0,0,.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 30;
    ktRound(ctx, kx, ky, kw, kh, 26); ctx.fillStyle = kg; ctx.fill(); ctx.restore();
    var pg = ctx.createLinearGradient(0, ky, 0, ky + kh); pg.addColorStop(0, '#FFE7A3'); pg.addColorStop(1, '#D18E1C');
    ctx.fillStyle = pg; ctx.fillRect(W / 2 - 34, ky, 68, kh);
    // bibir kotak terbuka (elips terang)
    ctx.save(); ctx.beginPath(); ctx.ellipse(W / 2, ky + 4, kw / 2 + 10, 46, 0, 0, Math.PI * 2);
    var eg = ctx.createRadialGradient(W / 2, ky, 5, W / 2, ky, kw / 2); eg.addColorStop(0, '#FFF7DC'); eg.addColorStop(.6, '#FFC877'); eg.addColorStop(1, '#C2412B');
    ctx.fillStyle = eg; ctx.fill(); ctx.restore();
    // konfeti depan (tajam)
    konfeti(34, 0, 26);
    // bawah: pil tanya stok + QR
    var py = 1712;
    ctx.save(); ctx.textBaseline = 'middle'; ctx.font = '800 40px ' + F;
    var t1 = 'TANYA STOK', t2 = 'WA 0811-2002-2574', w1 = ctx.measureText(t1).width + 60, w2 = ctx.measureText(t2).width + 60, qs = 150;
    var total = w1 + w2 + 30 + qs + 24, px0 = (W - total) / 2;
    ktRound(ctx, px0, py, w1 + w2, 84, 42); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
    ktRound(ctx, px0, py, w1, 84, 42); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = '#8A1A10'; ctx.fillText(t1, px0 + w1 / 2, py + 44);
    ctx.fillStyle = '#fff'; ctx.fillText(t2, px0 + w1 + w2 / 2, py + 44);
    var qx = px0 + w1 + w2 + 30, qy = py + 42 - (qs + 24) / 2;
    ktRound(ctx, qx, qy, qs + 24, qs + 24, 18); ctx.fillStyle = '#fff'; ctx.fill(); ktQR(ctx, o.url, qx + 12, qy + 12, qs, '#0A1A4F');
    ctx.restore();
    ctx.textAlign = 'center'; ctx.font = '500 28px ' + F; ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.fillText('Jl. A. Yani Km 7 Kartasura  ·  Pembayaran hanya di kasir toko', W / 2, 1888);
    ctx.textAlign = 'left';
  }
  function katalogStoryKejutan(box) {
    var pilih = [], G = {};
    var judul1 = el('input', { type: 'text', value: 'Promo Toko', maxlength: '18' });
    var judul2 = el('input', { type: 'text', value: 'Kejutan', maxlength: '10' });
    var sub = el('input', { type: 'text', value: '', maxlength: '48', placeholder: 'Diskon s/d 50% di EIGER Kartasura' });
    var chips = el('div', { class: 'kt-kol-chips' });
    var hasil = el('div', { class: 'kt-poster-grid kt-kejutan' });
    function gambarChips() {
      chips.replaceChildren.apply(chips, pilih.length ? pilih.map(function (it, i) {
        return el('span', { class: 'kt-chip' }, ktNama(it.n) + (it.pr ? ' · -' + it.pr.d + '%' : ''),
          el('button', { type: 'button', 'aria-label': 'Hapus', text: '×', onclick: function () { pilih.splice(i, 1); gambarChips(); } }));
      }) : [el('p', { class: 'sub', text: 'Pilih 3–5 artikel (paling bagus yang berfoto latar putih).' })]);
    }
    gambarChips();
    var buat = el('button', { class: 'btn btn-primary', type: 'button', text: 'Buat story' });
    buat.addEventListener('click', function () {
      if (pilih.length < 3) { toast('Pilih minimal 3 artikel', true); return; }
      buat.disabled = true; hasil.replaceChildren(skel(2));
      var maxD = pilih.reduce(function (m, it) { return Math.max(m, it.pr ? it.pr.d : 0); }, 0);
      var teksSub = sub.value.trim() || (maxD ? 'Diskon s/d ' + maxD + '% di EIGER Kartasura' : 'Pilihan terbaik di EIGER Kartasura');
      var sorot = (teksSub.match(/s\/d\s*\d+%|\d+%/) || [''])[0];
      Promise.all([loadScript(QR_LIB), document.fonts && document.fonts.load ? document.fonts.load("900 120px 'Plus Jakarta Sans'") : null,
        ktGambarData(ktLatarUrl('senja', 1080)).catch(function () { return null; })].concat(pilih.map(function (it) {
          var f = ktFoto(it); return f ? ktGambarData(f).then(ktTanpaLatar).catch(function () { return null; }) : null;
        })))
        .then(function (r) {
          var cv = el('canvas', { class: 'kt-poster-cv' });
          ktGambarKejutan(cv, { judul1: judul1.value.trim(), judul2: judul2.value.trim(), sub: teksSub, sorot: sorot, latar: r[2], bibit: pilih.length * 97 + pilih[0].g.length,
            produk: pilih.map(function (it, i) { return { img: r[3 + i], diskon: it.pr ? it.pr.d : 0 }; }), url: 'https://eigerkartasura.github.io/?dari=qr' });
          var gagal = r.slice(3).filter(function (x) { return !x; }).length;
          hasil.replaceChildren(el('div', { class: 'kt-poster' }, cv, el('div', { class: 'kt-poster-aksi' }, el('b', { text: 'Story kejutan (9:16)' }),
            el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Unduh PNG', onclick: function () {
              cv.toBlob(function (b) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'story-kejutan-' + new Date().toISOString().slice(0, 10) + '.png'; document.body.appendChild(a); a.click(); a.remove(); }, 'image/png');
            } }))));
          if (gagal) toast(gagal + ' foto produk tidak termuat', true);
        }).catch(function (e) { hasil.replaceChildren(errBox(e)); })
        .then(function () { buat.disabled = false; });
    });
    box.replaceChildren(el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Story kejutan (beberapa produk)' }),
        el('p', { class: 'sub', text: 'Story 9:16 bergaya sorotan panggung: 3–5 produk melayang dari kotak hadiah, latar foto produk dihapus otomatis, judul emas, dan QR ke katalog.' }))),
      el('div', { class: 'kt-form' },
        el('div', { class: 'kt-form-2' }, el('label', null, 'Judul kecil', judul1), el('label', null, 'Judul besar', judul2)),
        el('label', null, 'Kalimat bawah (kosongkan untuk otomatis)', sub),
        el('div', null, el('div', { class: 'kt-form-label', text: 'Produk' }), chips,
          ktPemilih(function (it) { if (pilih.some(function (x) { return x.g === it.g; })) { toast('Sudah dipilih'); return; } if (pilih.length >= 5) { toast('Maksimal 5 produk', true); return; } pilih.push(it); gambarChips(); },
            'Cari artikel, misalnya carrier, sandal, jam…')),
        el('div', { class: 'tags' }, buat)),
      hasil);
  }

  function katalogPoster(box) {
    var pilihan = null, ukuran = 'story';
    var pratinjau = el('div', { class: 'kt-poster-grid' });
    var info = el('div', { class: 'kt-poster-info' });
    var seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Ukuran poster' });
    function gambarSeg() {
      seg.replaceChildren.apply(seg, Object.keys(KT_POSTER_UKURAN).map(function (k) {
        return el('button', { type: 'button', 'aria-pressed': String(k === ukuran), text: KT_POSTER_UKURAN[k][2], onclick: function () { ukuran = k; gambarSeg(); buat(); } });
      }));
    }
    function buat() {
      if (!pilihan) return;
      var it = pilihan, pr = it.pr;
      var p = { nama: ktNama(it.n), harga: pr ? pr.n : (it.hm || it.h || 0), coret: pr ? pr.h : 0, diskon: pr ? pr.d : 0,
        sampai: pr && KT_DATA.promoSampai ? new Date(KT_DATA.promoSampai + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long' }) : '',
        url: 'https://eigerkartasura.github.io/?dari=qr#artikel-' + it.g, kode: it.g };
      info.replaceChildren(el('b', { text: p.nama }), el('span', { class: 'sub', text: it.g + (pr ? ' · promo ' + pr.d + '% · ' + rpTeks(pr.n) : (p.harga ? ' · ' + rpTeks(p.harga) : '')) }));
      pratinjau.replaceChildren(skel(2));
      var foto = ktFoto(it);
      Promise.all([loadScript(QR_LIB), document.fonts && document.fonts.load ? document.fonts.load("800 40px 'Plus Jakarta Sans'") : null,
        foto ? ktGambarData(foto).then(ktTanpaLatar).catch(function () { return null; }) : null].concat(KT_POSTER_DESAIN.map(function (d) { return ktGambarData(ktLatarUrl(d.latar, 1080)).catch(function () { return null; }); })))
        .then(function (r) {
          var img = r[2];
          pratinjau.replaceChildren.apply(pratinjau, KT_POSTER_DESAIN.map(function (d, i) {
            var cv = el('canvas', { class: 'kt-poster-cv' });
            var lt = r[3 + i];
            if (!lt) { lt = document.createElement('canvas'); lt.width = lt.height = 10; var c2 = lt.getContext('2d'); c2.fillStyle = '#0A1A4F'; c2.fillRect(0, 0, 10, 10); }
            ktGambarPoster(cv, d, KT_POSTER_UKURAN[ukuran], p, img, lt);
            return el('div', { class: 'kt-poster' }, cv, el('div', { class: 'kt-poster-aksi' }, el('b', { text: d.nama }),
              el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Unduh PNG', onclick: function () {
                cv.toBlob(function (b) {
                  var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'poster-' + d.id + '-' + it.g + '-' + ukuran + '.png';
                  document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
                }, 'image/png');
              } })));
          }));
          if (!img) toast('Foto produk tidak termuat; poster tetap dibuat tanpa foto.', true);
        }).catch(function (e) { pratinjau.replaceChildren(errBox(e)); });
    }
    gambarSeg();
    box.replaceChildren(el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Poster promo (Status WA / Story IG)' }),
        el('p', { class: 'sub', text: 'Pilih artikel, lalu pilih salah satu dari 3 desain berlatar foto alam. Poster memuat harga, masa promo, dan QR menuju halaman produk di katalog.' }))),
      ktPemilih(function (it) { pilihan = it; buat(); }, 'Cari artikel untuk poster, misalnya rhea atau 9100…'),
      el('div', { class: 'kt-poster-atas' }, info, seg), pratinjau);
  }



  /* ---------- Studio Promo: pesan siaran WhatsApp (blasting) yang rapi ---------- */
  var URL_KATALOG = 'https://eigerkartasura.github.io/';
  function ktTglPanjang(iso) { return iso ? new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long' }) : ''; }
  /** Susun teks pesan per jenis. Format WhatsApp: *tebal*, _miring_. Link di baris sendiri agar kartu pratinjau muncul. */
  function ktPesan(jenis, d, pilihan) {
    var promo = d.items.filter(function (it) { return it.pr; }), maxD = promo.reduce(function (m, it) { return Math.max(m, it.pr.d); }, 0);
    var baru = d.items.filter(function (it) { return it.b; }).length, sampai = ktTglPanjang(d.promoSampai);
    var kaki = '\n\n📍 Jl. A. Yani Km 7, Kartasura, Sukoharjo\n🕘 Buka setiap hari 08.30–21.45\n💬 WhatsApp resmi: 0811-2002-2574\n\n_Pembayaran hanya di kasir toko. Kami tidak pernah meminta transfer ke rekening pribadi._';
    if (jenis === 'promo') return '*PROMO DI TOKO — EIGER Store A. Yani Kartasura* 🏔️\n\nHalo Kak, ada potongan harga di toko kami' + (maxD ? ' *hingga ' + maxD + '%*' : '') + (sampai ? ' sampai *' + sampai + '*' : '') + '.\n\n' +
      '🏷️ ' + promo.length + ' artikel promo tersedia di toko\n✅ Cek warna & ukuran yang ada sebelum datang\n🛍️ Tanya stok langsung lewat WhatsApp\n\nLihat semua barang promo:\n' + URL_KATALOG + '#promo' + kaki;
    if (jenis === 'baru') return '*BARANG BARU DI TOKO — EIGER Store A. Yani Kartasura* ✨\n\nHalo Kak, ' + (baru ? '*' + baru + ' artikel baru* ' : 'beberapa artikel baru ') + 'sudah datang di toko kami: tas, pakaian, sepatu dan perlengkapan outdoor.\n\n' +
      'Cek warna & ukuran yang tersedia:\n' + URL_KATALOG + kaki;
    if (jenis === 'pilihan') {
      var baris = (pilihan || []).map(function (it, i) {
        var h = it.pr ? '*' + rpTeks(it.pr.n) + '* ~' + rpTeks(it.pr.h) + '~ (-' + it.pr.d + '%)' : (it.hm || it.h ? '*' + rpTeks(it.hm || it.h) + '*' : 'tanya harga');
        return (i + 1) + '. ' + ktNama(it.n) + '\n   ' + h + '\n   ' + URL_KATALOG + '#artikel-' + it.g;
      }).join('\n\n');
      return '*PILIHAN MINGGU INI — EIGER Store A. Yani Kartasura* 🏔️\n\nHalo Kak, berikut beberapa barang pilihan yang tersedia di toko:\n\n' + (baris || '(pilih artikel di bawah)') +
        '\n\nKatalog lengkap:\n' + URL_KATALOG + kaki;
    }
    return '*KATALOG RESMI — EIGER Store A. Yani Kartasura* 🏔️\n\nHalo Kak, sekarang cek stok toko kami bisa langsung dari HP:\n' + URL_KATALOG + '\n\n' +
      '✅ Lihat warna & ukuran yang tersedia di toko\n🏷️ Harga promo' + (maxD ? ' hingga ' + maxD + '%' : '') + (sampai ? ' (berlaku s/d ' + sampai + ')' : '') + '\n🔔 Ukuran kosong? Minta dikabari saat datang\n💬 Tanya stok langsung ke WhatsApp toko' + kaki;
  }
  /** Ubah format WhatsApp ke HTML aman untuk pratinjau gelembung. */
  function ktWaHtml(t) {
    var esc = String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return esc.replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>').replace(/~([^~\n]+)~/g, '<s>$1</s>')
      .replace(/(https:\/\/eigerkartasura\.github\.io\/[^\s]*)/g, '<u>$1</u>').replace(/\n/g, '<br>');
  }
  function katalogPesanWA(box) {
    var jenis = 'katalog', pilihan = [], D0 = null;
    var teks = el('textarea', { class: 'st-teks', rows: '14', 'aria-label': 'Teks pesan' });
    var gelembung = el('div', { class: 'st-wa-isi' });
    var kartuLink = el('div', { class: 'st-wa-link' },
      el('img', { src: URL_KATALOG + 'og-katalog.jpg', alt: '', referrerpolicy: 'no-referrer' }),
      el('div', null, el('b', { text: 'Katalog Resmi EIGER Store A. Yani Kartasura' }), el('span', { text: 'Cek stok, ukuran & promo yang tersedia di toko, lalu tanya langsung lewat WhatsApp…' }), el('small', { text: 'eigerkartasura.github.io' })));
    var jam = el('small', { class: 'st-wa-jam', text: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' ✓✓' });
    var chips = el('div', { class: 'kt-kol-chips' }), pemilih = el('div');
    function pratinjau() { gelembung.innerHTML = ktWaHtml(teks.value); } // HTML dari teks yang sudah di-escape
    teks.addEventListener('input', pratinjau);
    function isi() { if (!D0) return; teks.value = ktPesan(jenis, D0, pilihan); pratinjau(); }
    function gambarChips() {
      chips.replaceChildren.apply(chips, pilihan.map(function (it, i) {
        return el('span', { class: 'kt-chip' }, ktNama(it.n), el('button', { type: 'button', 'aria-label': 'Hapus', text: '×', onclick: function () { pilihan.splice(i, 1); gambarChips(); isi(); } }));
      }));
    }
    var JENIS = [['katalog', 'Kenalkan katalog'], ['promo', 'Promo bulan ini'], ['baru', 'Barang baru'], ['pilihan', 'Pilihan artikel']];
    var seg = el('div', { class: 'seg st-seg', role: 'group', 'aria-label': 'Jenis pesan' });
    function gambarSeg() {
      seg.replaceChildren.apply(seg, JENIS.map(function (j) { return el('button', { type: 'button', 'aria-pressed': String(jenis === j[0]), text: j[1], onclick: function () { jenis = j[0]; gambarSeg(); isi(); } }); }));
      pemilih.hidden = jenis !== 'pilihan';
    }
    pemilih.append(el('div', { class: 'kt-form-label', text: 'Artikel pilihan (maksimal 6)' }), chips,
      ktPemilih(function (it) { if (pilihan.length >= 6) { toast('Maksimal 6 artikel', true); return; } if (!pilihan.some(function (x) { return x.g === it.g; })) { pilihan.push(it); gambarChips(); isi(); } }));
    gambarSeg();
    box.replaceChildren(el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Pesan siaran WhatsApp' }),
        el('p', { class: 'sub', text: 'Teks siap kirim untuk Daftar Siaran WhatsApp Business. Link katalog otomatis tampil sebagai kartu bergambar. Teks boleh diubah sebelum dikirim.' }))),
      seg, pemilih,
      el('div', { class: 'st-wa' },
        el('div', { class: 'st-wa-kiri' }, teks,
          el('div', { class: 'tags' },
            el('button', { class: 'btn btn-primary', type: 'button', text: 'Salin teks', onclick: function () { copyText(teks.value); toast('Teks disalin. Tempel di Daftar Siaran WhatsApp.'); } }),
            el('a', { class: 'btn btn-ghost', href: '#', onclick: function (e) { e.preventDefault(); window.open('https://wa.me/?text=' + encodeURIComponent(teks.value), '_blank', 'noopener'); }, text: 'Buka di WhatsApp' })),
          el('ul', { class: 'st-tips' },
            el('li', { text: 'Kirim lewat Daftar Siaran (Broadcast) di WhatsApp Business toko, maksimal 256 kontak per daftar.' }),
            el('li', { text: 'Pesan siaran hanya sampai ke pelanggan yang menyimpan nomor toko. Minta pelanggan menyimpan nomor saat di kasir.' }),
            el('li', { text: 'Kirim ke pelanggan yang pernah belanja atau setuju menerima info, cukup 1–2 kali seminggu agar nomor tidak dilaporkan spam.' }))),
        el('div', { class: 'st-wa-hp' }, el('div', { class: 'st-wa-kepala' }, el('span', { class: 'st-wa-ava', text: 'EK' }), el('div', null, el('b', { text: 'EIGER Kartasura' }), el('small', { text: 'Akun bisnis' }))),
          el('div', { class: 'st-wa-chat' }, el('div', { class: 'st-wa-bubble' }, kartuLink, gelembung, jam)))));
    ktData().then(function (d) { D0 = d; isi(); }).catch(function (e) { box.append(errBox(e)); });
  }

  /* ---------- Studio Promo: semua anggota tim membuat poster & story dari stok toko ---------- */
  function viewStudio(v) {
    var qr = el('div', { class: 'st-qr', 'aria-label': 'QR katalog' });
    loadScript(QR_LIB).then(function () { qr.innerHTML = qrSvg(URL_KATALOG + '?dari=qr', 140); }).catch(function () { /* QR opsional */ });

    var hero = el('section', { class: 'st-hero', style: "background-image:linear-gradient(110deg,rgba(10,26,79,.96) 0%,rgba(10,26,79,.82) 45%,rgba(120,28,20,.55) 100%),url('" + ktLatarUrl('merbabu', 1400) + "')" },
      el('div', { class: 'st-hero-teks' },
        el('span', { class: 'st-kicker', text: 'Katalog EIGER Kartasura' }),
        el('h2', { text: 'Studio Promo' }),
        el('p', { text: 'Buat poster dan story promo dari barang yang benar-benar ada di toko. Harga, diskon, dan QR ke halaman produk terisi otomatis, latar foto produk dihapus otomatis.' }),
        el('div', { class: 'st-hero-aksi' },
          el('button', { class: 'st-btn st-btn-terang', type: 'button', text: 'Salin link katalog', onclick: function () { copyText(URL_KATALOG); toast('Link katalog disalin'); } }),
          el('button', { class: 'st-btn st-btn-garis', type: 'button', text: 'Buat pesan WhatsApp', onclick: function () { mode = 'wa'; gambarTab(); tab.scrollIntoView({ behavior: 'smooth' }); } }),
          el('a', { class: 'st-btn st-btn-garis', href: URL_KATALOG, target: '_blank', rel: 'noopener', text: 'Buka katalog' }))),
      el('div', { class: 'st-hero-qr' }, qr, el('small', { text: 'Scan untuk membuka katalog' })));
    var langkah = el('ol', { class: 'st-langkah' },
      el('li', null, el('b', { text: 'Pilih jenis' }), el('span', { text: 'Poster, story beberapa produk, atau pesan WhatsApp.' })),
      el('li', null, el('b', { text: 'Cari artikel' }), el('span', { text: 'Ketik nama atau kode, lalu klik.' })),
      el('li', null, el('b', { text: 'Unduh & unggah' }), el('span', { text: 'Simpan PNG, pasang di Status WA atau Story IG.' })));
    var isi = el('div');
    var mode = 'poster';
    var tab = el('div', { class: 'st-tab', role: 'tablist', 'aria-label': 'Jenis materi' });
    function gambarTab() {
      tab.replaceChildren(
        el('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === 'poster'), onclick: function () { mode = 'poster'; gambarTab(); } },
          el('b', { text: 'Poster 1 produk' }), el('small', { text: '3 desain · Story 9:16 atau Feed 4:5' })),
        el('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === 'kejutan'), onclick: function () { mode = 'kejutan'; gambarTab(); } },
          el('b', { text: 'Story kejutan' }), el('small', { text: '3–5 produk melayang · 9:16' })),
        el('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === 'wa'), onclick: function () { mode = 'wa'; gambarTab(); } },
          el('b', { text: 'Pesan WhatsApp' }), el('small', { text: 'Teks siaran + kartu link' })));
      var kartu = el('div', { class: 'card section st-kartu' });
      isi.replaceChildren(kartu);
      if (mode === 'poster') katalogPoster(kartu); else if (mode === 'kejutan') katalogStoryKejutan(kartu); else katalogPesanWA(kartu);
    }
    gambarTab();
    v.append(hero, langkah, tab, isi);
  }

  function viewKatalog(v) {
    pageHead(v, 'Katalog Pelanggan', 'Halaman katalog untuk pelanggan: barang yang tersedia di toko, tanpa jumlah stok. Foto dicari otomatis dari eigeradventure.com; yang tidak ketemu bisa diisi di sini.');
    var url = 'https://eigerkartasura.github.io/'; // situs katalog terpisah (tanpa nama pribadi), disalin otomatis tiap jam dari folder katalog/
    v.append(el('div', { class: 'card' }, el('h3', { text: 'Link untuk pelanggan' }),
      el('p', { class: 'sub', text: 'Bagikan link ini di WhatsApp, Instagram atau QR code di toko. Stok ikut berubah setiap By Bin diunggah.' }),
      el('div', { class: 'kt-link' }, el('code', { text: url }),
        el('div', { class: 'tags' },
          el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Salin link', onclick: function () { copyText(url).then(function () { toast('Link katalog disalin'); }, function () { toast('Gagal menyalin', true); }); } }),
          el('a', { class: 'btn btn-ghost btn-sm', href: url, target: '_blank', rel: 'noopener', text: 'Buka katalog' })))));
    var qrBox = el('div', { class: 'card section' }, skel(1));
    var statistikBox = el('div', { class: 'card section' }, skel(2));
    v.append(qrBox, statistikBox);
    katalogQR(qrBox, url);
    katalogStatistik(statistikBox);
    var koleksiBox = el('div', { class: 'card section' }, skel(2));
    v.append(el('a', { class: 'card section st-tautan', href: '#/studio' }, el('div', null, el('b', { text: 'Poster & story promo pindah ke menu Katalog → Studio Promo' }),
      el('span', { class: 'sub', text: 'Semua anggota tim bisa membuatnya di sana.' })), el('span', { text: 'Buka ›' })), koleksiBox);
    katalogKoleksi(koleksiBox);
    var stat = el('div', { class: 'card section' }, skel(1));
    var promoBox = el('div', { class: 'card section' }, skel(1));
    var list = el('div', { class: 'card section' }, skel(3));
    v.append(promoBox, stat, list);
    promoToko(promoBox);
    var D = null, saring = 'belum', q = '', tampil = 60;

    function load() {
      api('katalogFotoList').then(function (d) { D = d; drawStat(); drawList(); })
        .catch(function (e) { stat.replaceChildren(errBox(e)); list.replaceChildren(); });
    }
    function drawStat() {
      var ada = D.items.filter(function (x) { return x.f.length; }).length, n = D.items.length;
      var t = D.total || {}, c = D.cari || {};
      var jalan = c.jalan && Date.now() - Number(c.at || 0) < 6 * 60e3;
      var btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', disabled: jalan, text: jalan ? 'Sedang mencari…' : 'Cari foto sekarang', onclick: function () {
        btn.disabled = true;
        api('katalogCariFoto').then(function (r) { toast(r.sudah ? 'Pencarian masih berjalan' : 'Pencarian foto dimulai. Muat ulang halaman ini beberapa menit lagi.'); })
          .catch(function (e) { btn.disabled = false; toast(e.message, true); });
      } });
      stat.replaceChildren(el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'Foto artikel' }),
          el('p', { class: 'sub', text: ada + ' dari ' + n + ' artikel di katalog sudah punya foto (' + (n ? Math.round(ada / n * 100) : 0) + '%).' })), btn),
        el('div', { class: 'kt-bar' }, el('i', { style: 'width:' + (n ? ada / n * 100 : 0) + '%' })),
        el('p', { class: 'sub', style: 'margin-top:10px' },
          t.selesai ? 'Pencarian otomatis terakhir ' + fTime(t.selesai) + ': ' + t.cek + ' artikel dicek, ' + t.ketemu + ' foto ketemu' + (t.sisa ? ', ' + t.sisa + ' sedang dilanjutkan.' : '.') : 'Pencarian otomatis berjalan tiap hari pukul 03.00 untuk artikel yang belum punya foto.',
          t.galat ? el('b', { class: 'kt-galat', text: ' ' + t.galat }) : null),
        el('p', { class: 'sub' }, 'Banner kampanye dari eigeradventure.com: ' + ((D.banner && D.banner.list) ? D.banner.list.length + ' banner' + (D.banner.at ? ', diambil ' + fTime(D.banner.at) : '') : 'belum diambil') + '. Diperbarui otomatis tiap hari.',
          D.banner && D.banner.galat ? el('b', { class: 'kt-galat', text: ' ' + D.banner.galat }) : null));
    }
    function drawList() {
      var F = { belum: function (x) { return !x.f.length; }, otomatis: function (x) { return x.f.length && x.sumber !== 'manual'; }, manual: function (x) { return x.sumber === 'manual'; }, semua: function () { return true; } };
      var seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Saring foto' }, [['belum', 'Belum ada foto'], ['otomatis', 'Otomatis'], ['manual', 'Diisi manual'], ['semua', 'Semua']].map(function (p) {
        var n = D.items.filter(F[p[0]]).length;
        return el('button', { type: 'button', 'aria-pressed': String(saring === p[0]), text: p[1] + ' (' + n + ')', onclick: function () { saring = p[0]; tampil = 60; drawList(); } });
      }));
      var cari = el('input', { class: 'hb-search', type: 'search', placeholder: 'Cari nama atau kode generic…', value: q });
      cari.addEventListener('input', function () { q = cari.value; tampil = 60; drawRows(); });
      var rows = el('div', { class: 'kt-rows' }), more = el('div');
      function drawRows() {
        var qq = q.trim().toLowerCase();
        var xs = D.items.filter(F[saring]).filter(function (x) { return !qq || (x.n + ' ' + x.g).toLowerCase().indexOf(qq) >= 0; });
        rows.replaceChildren(xs.length ? xs.slice(0, tampil).map(row) : el('div', { class: 'empty', text: saring === 'belum' && !qq ? 'Semua artikel sudah punya foto' : 'Tidak ada artikel' }));
        more.replaceChildren(xs.length > tampil ? el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Tampilkan lagi (' + (xs.length - tampil) + ')', onclick: function () { tampil += 60; drawRows(); } }) : null);
      }
      list.replaceChildren(el('h3', { text: 'Daftar artikel' }),
        el('p', { class: 'sub', text: 'Tempel link foto per artikel: dari eigeradventure.com (klik kanan foto → Salin alamat gambar) atau link Google Drive yang dibagikan "Siapa saja yang memiliki link". Boleh lebih dari satu link, pisahkan dengan spasi. Isian manual tidak ditimpa pencarian otomatis.' }),
        seg, cari, rows, more);
      drawRows();
    }
    function row(x) {
      var inp = el('input', { class: 'hb-search', type: 'url', placeholder: 'https://…', value: x.sumber === 'manual' ? x.f.join(' ') : '' });
      var simpan = function (val) {
        api('katalogFotoSimpan', { generic: x.g, foto: val }).then(function (r) {
          x.f = r.f; x.sumber = r.f.length ? 'manual' : ''; x.status = r.f.length ? 'manual' : 'belum dicek';
          toast(r.f.length ? 'Foto disimpan' : 'Foto dihapus'); drawStat(); drawList();
        }).catch(function (e) { toast(e.message, true); });
      };
      var cariWeb = 'https://www.google.com/search?q=' + encodeURIComponent('site:eigeradventure.com ' + x.n);
      return el('div', { class: 'kt-row' },
        el('div', { class: 'kt-thumb' }, x.f[0] ? el('img', { src: x.f[0], alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : icon('box')),
        el('div', { class: 'kt-main' },
          el('b', { text: x.n }),
          el('small', null, x.g + ' · ' + titleCase(x.k3) + ' / ' + titleCase(x.k4) + ' · ',
            x.sumber === 'manual' ? 'diisi manual' : x.sumber === 'mirip' ? 'otomatis · foto model serupa (nama sama)' : x.f.length ? 'otomatis' : x.status === 'tidak ketemu' ? 'tidak ketemu di web (dicek ' + fTime(x.dicek) + ')' : 'belum dicek',
            x.url ? [' · ', el('a', { href: x.url, target: '_blank', rel: 'noopener', text: 'halaman web' })] : [' · ', el('a', { href: cariWeb, target: '_blank', rel: 'noopener', text: 'cari di eigeradventure' })]),
          el('div', { class: 'inline' }, inp,
            el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Simpan', onclick: function () { simpan(inp.value); } }),
            x.sumber === 'manual' ? el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Hapus', onclick: function () { simpan(''); } }) : null)));
    }
    load();
  }

  /* ---------- Jadwal Blind Counting (export BC WMS → NIK per tugas, sesuai jadwal shift) ---------- */
  var HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  function bcBacaFile(file) {
    if (!window.XLSX) return Promise.reject(new Error('Pembaca Excel belum termuat, coba lagi'));
    return file.arrayBuffer().then(function (buf) {
      var wb = XLSX.read(buf, { type: 'array' });
      return BC.bacaExport(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }));
    });
  }
  function bcBulanDepan(ym) { var p = ym.split('-').map(Number); p[1]++; if (p[1] > 12) { p[1] = 1; p[0]++; } return p[0] + '-' + ('0' + p[1]).slice(-2); }
  function viewBlindCount(v) {
    pageHead(v, 'Jadwal Blind Counting', 'Unggah file export blind counting dari WMS. Tugas dibagi rata ke RA sesuai jadwal shift (yang OFF/cuti dilewati), lalu unduh file NIK untuk diupload ke WMS.');
    var tools = el('div', { class: 'toolbar2' }), body = el('div', null, skel(3));
    v.append(tools, body);
    var D = null, W = null; // W = jadwal yang sedang dikerjakan: { bulan, header, tugas, nama, kunci, peserta, file, ubah }
    function load(bulan, lalu) {
      api('bcData', { bulan: bulan || S.bcBulan || '' }).then(function (d) {
        D = d; S.bcBulan = d.bulan;
        if (!W || W.bulan !== d.bulan) W = d.jadwal && d.jadwal.data ? dariSimpanan(d.jadwal) : null;
        if (lalu) lalu();
        draw();
      }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function dariSimpanan(j) {
      var x = j.data;
      return { bulan: D.bulan, header: x.header, tugas: x.tugas, nama: x.nama || {}, kunci: x.kunci || {}, peserta: x.peserta || [], file: j.file, ubah: false, diubah: j.diubah, oleh: j.oleh };
    }
    function pesertaAktif() { return (D.peserta || []).filter(function (p) { return p.ikut; }).map(function (p) { return { nama: p.nama, nik: p.nik }; }); }
    function bagiUlang(pertahankanKunci) {
      var ps = pesertaAktif();
      if (!ps.length) { toast('Belum ada RA peserta. Atur di bagian Peserta.', true); return; }
      var H = BC.bagi({ tugas: W.tugas, peserta: ps, shift: D.shift, kunci: pertahankanKunci ? W.kunci : {}, seed: Math.floor(Math.random() * 1e6) + 1 });
      if (!pertahankanKunci) W.kunci = {};
      W.nama = H.nama; W.peserta = ps; W.catatan = H.catatan; W.ubah = true;
    }
    function draw() {
      var now = todayJkt().slice(0, 7), opsi = [now, bcBulanDepan(now)].concat(D.bulanList).concat([D.bulan]).filter(function (m, i, a) { return a.indexOf(m) === i; }).sort().reverse();
      tools.replaceChildren(monthSel(opsi, D.bulan, function (m) { W = null; load(m); }));
      var isi = [];
      if (D.admin) isi.push(kartuUnggah(), kartuPeserta());
      if (!W) {
        isi.push(emptyCard(D.admin ? 'Belum ada jadwal blind counting ' + bulanLabel(D.bulan) + '. Unggah file export dari WMS di atas.' : 'Jadwal blind counting ' + bulanLabel(D.bulan) + ' belum dibuat admin.'));
        body.replaceChildren.apply(body, isi); return;
      }
      isi.push(kartuSaya(), kartuRekap(), kartuTabel());
      body.replaceChildren.apply(body, isi.filter(Boolean));
    }
    function kartuUnggah() {
      var dz = dropZone({ accept: '.xlsx,.xls,.csv', judul: 'Unggah file export blind counting (WMS)', ket: 'mis. export-nik-2299-12-2026.xlsx · ketuk atau seret & lepas ke sini', onFiles: function (fs) {
        var f = fs[0];
        if (W && W.ubah && !confirm('Perubahan yang belum disimpan akan diganti file baru. Lanjut?')) return;
        bcBacaFile(f).then(function (E) {
          var mulai = function () {
            W = { bulan: E.bulan, header: E.header, tugas: E.tugas, nama: {}, kunci: {}, peserta: [], file: f.name, ubah: true };
            bagiUlang(false);
            toast(E.tugas.length + ' tugas ' + bulanLabel(E.bulan) + ' dibagi ke ' + W.peserta.length + ' RA — cek lalu Simpan');
          };
          if (E.bulan !== D.bulan) { W = null; load(E.bulan, mulai); } else { mulai(); draw(); }
        }).catch(function (e) { toast(e.message, true); });
      } });
      return el('div', { class: 'card section' }, dz,
        el('p', { class: 'note', text: 'Shift diambil dari sheet JADWAL (tab yang sudah terbit). Tanggal yang belum ada di sheet memakai draf Susun Jadwal; kalau draf juga belum ada, semua RA dianggap masuk dan ditandai kuning.' }));
    }
    function kartuPeserta() {
      var ps = D.peserta || [], ikut = ps.filter(function (p) { return p.ikut; });
      var det = el('details', { class: 'card section' }, el('summary', null, el('b', { text: 'Peserta blind counting' }),
        el('span', { class: 'muted', text: ' · ' + ikut.length + ' RA ikut' + (ikut.some(function (p) { return !p.nik; }) ? ' · ada yang belum punya NIK' : '') })));
      if (!ps.length) { det.append(el('p', { class: 'note', text: 'Belum ada nama di jadwal bulan ini.' })); return det; }
      var rows = ps.map(function (p) {
        var cb = el('input', { type: 'checkbox', 'aria-label': 'Ikut ' + p.nama }); cb.checked = p.ikut;
        var nik = el('input', { value: p.nik, inputmode: 'numeric', placeholder: 'NIK', style: 'width:110px', 'aria-label': 'NIK ' + p.nama });
        var simpan = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () {
          simpan.disabled = true;
          api('bcAtur', { nama: p.nama, nik: nik.value.trim() === (p.nikSumber === 'jadwal' ? p.nik : '') ? '' : nik.value.trim(), ikut: cb.checked })
            .then(function () { toast('Peserta disimpan'); load(D.bulan); }).catch(function (e) { simpan.disabled = false; toast(e.message, true); });
        } }, icon('check'), 'Simpan');
        return el('tr', null, el('td', null, cb), el('td', { style: 'white-space:normal' }, p.nama, p.sl ? el('span', { class: 'tag', style: 'margin-left:6px', text: 'Store Leader' }) : null),
          el('td', null, nik, el('div', { class: 'muted', style: 'font-size:12px', text: p.nikSumber === 'jadwal' ? 'dari sheet JADWAL' : p.nikSumber === 'admin' ? 'diisi admin' : 'belum ada' })), el('td', null, simpan));
      });
      det.append(el('div', { class: 'scroll-x', style: 'margin-top:8px' }, el('table', { class: 't jd-t' },
        el('thead', null, el('tr', null, el('th', { text: 'Ikut' }), el('th', { text: 'Nama di jadwal' }), el('th', { text: 'NIK' }), el('th', { text: '' }))), el('tbody', null, rows))),
        el('p', { class: 'note', text: 'Store Leader otomatis tidak ikut. Setelah mengubah peserta, tekan "Bagi ulang".' }));
      return det;
    }
    function namaPendek(n) { return String(n || '').split(' ')[0]; }
    function kartuSaya() {
      if (!D.saya) return null;
      var mine = W.tugas.filter(function (t) { return W.nama[t.id] === D.saya; });
      if (!mine.length) return null;
      var hari = todayJkt();
      return el('div', { class: 'card section' }, el('h3', { text: 'Tugas saya · ' + mine.length + ' kategori' }),
        mine.map(function (t) {
          var lewat = t.tgl < hari, ini = t.tgl === hari;
          return el('div', { class: 'kv-row' }, el('span', { class: ini ? 'c-warn' : lewat ? 'c-none' : '', text: (ini ? 'Hari ini · ' : '') + HARI_ID[weekday(t.tgl)] + ', ' + Number(t.tgl.slice(8)) + ' ' + bulanLabel(t.tgl.slice(0, 7)) }),
            el('b', { text: t.nama4 + (t.nama2 ? ' ' + t.nama2 : '') + ' · ' + fNum(t.qty) + ' pcs' }));
        }));
    }
    function kartuRekap() {
      var ps = W.peserta.length ? W.peserta : pesertaAktif(), R = BC.rekap(W.tugas, ps, W.nama);
      var maxQ = Math.max.apply(null, R.map(function (r) { return r.qty; }).concat([1]));
      var masalah = BC.periksa(W.tugas, D.shift, W.nama), nM = Object.keys(masalah).length;
      var belumJadwal = W.tugas.filter(function (t) { return !D.shift[t.tgl]; }).map(function (t) { return t.tgl; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
      var aksi = el('div', { class: 'row-btns' });
      if (D.admin) {
        aksi.append(
          el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: simpan }, icon('check'), W.ubah ? 'Simpan jadwal' : 'Tersimpan'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () {
            var k = Object.keys(W.kunci).length;
            bagiUlang(k ? confirm('Pertahankan ' + k + ' tugas yang diubah manual?') : false); draw();
          } }, icon('refresh'), 'Bagi ulang'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: unduhNik }, icon('download'), 'File NIK (WMS)'));
      }
      aksi.append(el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: unduhLengkap }, icon('download'), 'Excel lengkap'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: salinWa }, icon('whatsapp'), 'Salin untuk WA'));
      return el('div', { class: 'card section' },
        el('h3', { text: 'Rekap ' + bulanLabel(W.bulan) + ' · ' + W.tugas.length + ' tugas' }),
        el('p', { class: 'note', style: 'margin-top:0', text: (W.ubah ? 'Belum disimpan' : 'Disimpan ' + fTime(W.diubah) + (W.oleh ? ' oleh ' + W.oleh : '')) + (W.file ? ' · ' + W.file : '') }),
        R.map(function (r) {
          return el('div', { style: 'margin:10px 0' }, el('div', { class: 'kv-row', style: 'border:0;padding:0 0 4px' },
            el('span', { text: r.nama + (r.nik ? ' · ' + r.nik : ' · NIK belum ada') }), el('b', { text: r.tugas + ' tugas · ' + fNum(r.qty) + ' pcs' })), bar(r.qty, maxQ));
        }),
        nM ? el('p', { class: 'note warn', text: nM + ' tugas perlu dicek (tanda merah di tabel)' }) : null,
        belumJadwal.length ? el('p', { class: 'note warn', text: 'Jadwal shift belum ada untuk ' + belumJadwal.length + ' tanggal (' + belumJadwal.map(function (t) { return Number(t.slice(8)); }).join(', ') + '). Semua RA dianggap masuk — cek lagi setelah jadwal terbit.' }) : null,
        aksi);
    }
    function kartuTabel() {
      var masalah = BC.periksa(W.tugas, D.shift, W.nama), ps = W.peserta.length ? W.peserta : pesertaAktif();
      var rows = W.tugas.map(function (t, i) {
        var n = W.nama[t.id] || '', s = D.shift[t.tgl], kode = s ? (s[n] || '-') : '?';
        var sel;
        if (D.admin) {
          sel = el('select', { class: 'sel', 'aria-label': 'Petugas ' + t.id, style: 'min-width:130px' },
            ps.map(function (p) { var sh = s ? (s[p.nama] || '-') : '?'; var o = el('option', { value: p.nama, text: namaPendek(p.nama) + ' (' + sh + ')' }); if (p.nama === n) o.selected = true; return o; }));
          sel.addEventListener('change', function () { W.nama[t.id] = sel.value; W.kunci[t.id] = sel.value; W.ubah = true; draw(); });
        }
        var awal = i === 0 || W.tugas[i - 1].tgl !== t.tgl;
        return el('tr', { style: awal && i ? 'border-top:2px solid var(--line)' : null, class: D.saya && n === D.saya ? 'is-me' : null },
          el('td', { text: awal ? HARI_ID[weekday(t.tgl)].slice(0, 3) + ' ' + Number(t.tgl.slice(8)) : '' }),
          el('td', { style: 'white-space:normal', text: t.mc4 + ' · ' + t.nama4 + (t.nama2 ? ' ' + t.nama2 : '') }),
          el('td', { class: 'n', text: fNum(t.qty) }),
          el('td', null, sel || namaPendek(n), W.kunci[t.id] ? el('span', { class: 'tag', style: 'margin-left:6px', text: 'manual' }) : null),
          el('td', null, el('span', { class: 'tag ' + (kode === '?' ? 'tag-warn' : BC.KERJA[kode] ? '' : 'tag-bad'), text: kode === '?' ? 'belum ada' : kode })),
          el('td', { style: 'white-space:normal;font-size:12.5px', class: masalah[t.id] ? 'c-bad' : 'muted', text: masalah[t.id] || t.id }));
      });
      return el('div', { class: 'card section', style: 'padding:0;overflow:hidden' }, el('div', { class: 'scroll-x' }, el('table', { class: 't' },
        el('thead', null, el('tr', null, el('th', { text: 'Tanggal' }), el('th', { text: 'Kategori' }), el('th', { class: 'n', text: 'Qty' }), el('th', { text: 'Petugas' }), el('th', { text: 'Shift' }), el('th', { text: 'ID / Catatan' }))),
        el('tbody', null, rows))));
    }
    function nikOf(n) { var p = W.peserta.concat(D.peserta || []).filter(function (x) { return x.nama === n; })[0]; return p ? String(p.nik || '') : ''; }
    function simpan() {
      var kosong = W.tugas.filter(function (t) { return !W.nama[t.id]; }).length;
      if (kosong) { toast(kosong + ' tugas belum ada petugasnya', true); return; }
      var ps = W.peserta.map(function (p) { return { nama: p.nama, nik: nikOf(p.nama) }; });
      api('bcSimpan', { bulan: W.bulan, file: W.file, data: { header: W.header, tugas: W.tugas, nama: W.nama, kunci: W.kunci, peserta: ps } })
        .then(function (r) { W.ubah = false; W.diubah = r.diubah; W.oleh = S.user.nama; W.peserta = ps; toast('Jadwal blind counting ' + bulanLabel(W.bulan) + ' disimpan'); draw(); })
        .catch(function (e) { toast(e.message, true); });
    }
    function unduhNik() {
      var tanpa = W.tugas.filter(function (t) { return !nikOf(W.nama[t.id]); });
      if (tanpa.length) { toast('NIK belum ada untuk: ' + tanpa.map(function (t) { return namaPendek(W.nama[t.id]); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ') + '. Isi di bagian Peserta.', true); return; }
      var H = W.header && W.header.length ? W.header : ['Date', 'MC Lvl 4', 'MC4 Name', 'MC Lvl 2', 'MC2 Name', 'Quantity', 'Blind Counting ID', 'NIK'];
      var val = { 'date': function (t) { return BC.tglWms(t.tgl); }, 'mc lvl 4': function (t) { return t.mc4; }, 'mc4 name': function (t) { return t.nama4; }, 'mc lvl 2': function (t) { return t.mc2; },
        'mc2 name': function (t) { return t.nama2; }, 'quantity': function (t) { return t.qty; }, 'blind counting id': function (t) { return t.id; }, 'nik': function (t) { return nikOf(W.nama[t.id]); } };
      var aoa = [H].concat(W.tugas.map(function (t) { return H.map(function (h) { var f = val[String(h).toLowerCase()]; return f ? f(t) : ''; }); }));
      var wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = H.map(function () { return { wch: 18 }; });
      XLSX.utils.book_append_sheet(wb, ws, 'Worksheet');
      var p = W.bulan.split('-');
      XLSX.writeFile(wb, 'jadwal-BC-' + CFG.STORE + '-' + p[1] + '-' + p[0] + '-NIK.xlsx');
      toast('File NIK diunduh — siap diupload ke WMS');
    }
    function unduhLengkap() {
      var rows = [['Tanggal', 'Hari', 'MC Lvl 4', 'MC4 Name', 'MC2 Name', 'Qty', 'Blind Counting ID', 'NIK', 'Nama RA', 'Shift']].concat(W.tugas.map(function (t) {
        var n = W.nama[t.id] || '', s = D.shift[t.tgl];
        return [BC.tglWms(t.tgl), HARI_ID[weekday(t.tgl)], t.mc4, t.nama4, t.nama2, t.qty, t.id, nikOf(n), n, s ? (s[n] || '-') : 'belum ada jadwal'];
      }));
      var R = BC.rekap(W.tugas, W.peserta.length ? W.peserta : pesertaAktif(), W.nama);
      var rk = [['NIK', 'Nama', 'Jumlah tugas', 'Total qty', 'Qty terbesar']].concat(R.map(function (r) { return [nikOf(r.nama), r.nama, r.tugas, r.qty, r.terbesar ? r.terbesar.nama4 + ' (' + r.terbesar.qty + ') ' + BC.tglWms(r.terbesar.tgl) : '']; }));
      var p = W.bulan.split('-');
      xlsxDownload('jadwal-BC-' + CFG.STORE + '-' + p[1] + '-' + p[0] + '-lengkap', [{ name: 'Jadwal BC', rows: rows }, { name: 'Rekap per RA', rows: rk }]);
    }
    function salinWa() {
      var by = {}, urut = [];
      W.tugas.forEach(function (t) { if (!by[t.tgl]) { by[t.tgl] = []; urut.push(t.tgl); } by[t.tgl].push(t); });
      var txt = '*Jadwal Blind Counting ' + bulanLabel(W.bulan) + '*\n' + urut.map(function (d) {
        return '\n' + HARI_ID[weekday(d)] + ', ' + Number(d.slice(8)) + '\n' + by[d].map(function (t) { return '• ' + namaPendek(W.nama[t.id]) + ': ' + t.nama4 + (t.nama2 ? ' ' + t.nama2 : '') + ' (' + t.qty + ')'; }).join('\n');
      }).join('\n');
      copyText(txt).then(function () { toast('Teks jadwal disalin, tinggal tempel di grup WA'); });
    }
    load();
  }

  /* ---------- IPM & KPI bulanan (10 file KPI → form IPM HRIS, KPI toko, kartu RA) ---------- */
  function viewIpm(v) {
    pageHead(v, 'IPM & KPI Bulanan', 'Isian form IPM (HRIS), KPI toko dan kartu KPI tiap RA — dihitung dari 10 file KPI bulanan.');
    var tools = el('div', { class: 'toolbar2' }), body = el('div', null, skel(3));
    v.append(tools, body);
    var bulan = S.ipmBulan || '', tab = S.ipmTab || 'form', D = null;
    function load(force) {
      if (force) { swrMem = {}; try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('hub2299.swr.') === 0 && k.indexOf('.ipm.') > 0) localStorage.removeItem(k); }); } catch (e) {} }
      swrPromise('ipm', { bulan: bulan }).then(function (d) { D = d; bulan = d.bulan; S.ipmBulan = bulan; draw(); }).catch(function (e) { body.replaceChildren(errBox(e)); });
    }
    function draw() {
      var tabs = [['form', 'Form IPM'], ['toko', 'KPI Toko'], ['ra', 'Per RA']];
      if (D.admin) tabs.push(['unggah', 'Unggah file']);
      if (!D.data && tab !== 'unggah') tab = D.admin ? 'unggah' : 'form';
      tools.replaceChildren(D.bulanList.length ? monthSel(D.bulanList, bulan, function (m) { bulan = m; load(); }) : null,
        segmented(tabs, tab, function (t) { tab = t; S.ipmTab = t; draw(); }));
      if (tab === 'unggah') { body.replaceChildren(ipmUnggah(function (b) { bulan = b; tab = 'form'; S.ipmTab = tab; load(true); })); return; }
      if (!D.data) { body.replaceChildren(emptyCard('Data IPM belum diunggah. Admin mengunggah 10 file KPI bulanan di tab Unggah file.')); return; }
      var info = el('p', { class: 'note', text: 'Data ' + bulanLabel(bulan) + (D.diubah ? ' · diperbarui ' + D.diubah.slice(0, 16) + (D.oleh ? ' oleh ' + D.oleh : '') : '') + ' · file yang terbaca: ' + Object.keys(D.data._sumber || {}).length + ' dari 10' });
      body.replaceChildren(tab === 'toko' ? ipmToko(D) : tab === 'ra' ? ipmRa(D) : ipmForm(D, load), info);
    }
    load();
  }
  function ipmTag(a) { return a == null || isNaN(a) ? el('span', { class: 'tag', text: '–' }) : el('span', { class: 'tag ' + (a >= 1 ? 'tag-good' : a >= 0.9 ? 'tag-warn' : 'tag-bad'), text: a >= 1 ? '✔ Tercapai' : a >= 0.9 ? '▲ Hampir' : '✖ Perlu perhatian' }); }
  function ipmCls(a) { return a == null || isNaN(a) ? '' : a >= 1 ? 'good' : a >= 0.9 ? 'amber' : 'bad'; }
  function ipmNum(v, d) { return v == null || isNaN(v) ? '—' : Number(v).toLocaleString('id-ID', { minimumFractionDigits: d || 0, maximumFractionDigits: d == null ? 2 : d }); }
  function ipmAch(v) { return v == null || isNaN(v) ? '—' : (v * 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  /* Form IPM: angka siap diketik ke Sunfish + PICA */
  function ipmRpFull(v) { return v == null || isNaN(v) ? '—' : 'Rp ' + fRp(v); }
  function ipmTone(a) { return a == null || isNaN(a) ? 'none' : a < 0.9 ? 'bad' : a < 1 ? 'warn' : a < 1.05 ? 'good' : 'top'; }
  function ipmToneTxt(a) { return a == null || isNaN(a) ? 'Belum ada data' : a < 0.9 ? 'Perlu perhatian' : a < 1 ? 'Hampir tercapai' : a < 1.05 ? 'Tercapai' : 'Melampaui target'; }
  /** Angka mentah untuk diketik di Sunfish (titik desimal, tanpa pemisah ribuan). */
  function ipmRaw(v) { return v == null ? '' : String(Math.round(v * 100) / 100); }
  function ipmRing(pct, tone) {
    var r = 54, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, (pct || 0) / 100));
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 128 128'); svg.setAttribute('class', 'ipm-ring ' + tone);
    [['bg', c], ['fg', c * (1 - p)]].forEach(function (x) {
      var ci = document.createElementNS(NS, 'circle');
      ci.setAttribute('cx', '64'); ci.setAttribute('cy', '64'); ci.setAttribute('r', String(r)); ci.setAttribute('class', x[0]);
      if (x[0] === 'fg') { ci.setAttribute('stroke-dasharray', String(c)); ci.setAttribute('stroke-dashoffset', String(x[1])); }
      svg.appendChild(ci);
    });
    return svg;
  }
  function ipmForm(D, reload) {
    var I = IPM.hitungIpm(D.data), wrap = el('div', { class: 'ipm-page' });
    var ok = I.rows.filter(function (r) { return r.ach != null && r.ach >= 1; }).length;
    var ada = I.rows.filter(function (r) { return r.ach != null; });
    var low = ada.slice().sort(function (a, b) { return a.ach - b.ach; })[0];
    var totTone = ipmTone(I.total / 100);
    var fmtV = function (r, v) { return v == null ? '—' : r.rp ? fRp(v) : ipmNum(v); };
    var salinSemua = I.rows.map(function (r, i) { return (i + 1) + '. ' + r.nama + ' → Target ' + ipmRaw(r.target) + ' | Realization ' + ipmRaw(r.real); }).join('\n');

    // ringkasan atas
    wrap.append(el('div', { class: 'card ipm-hero' },
      el('div', { class: 'ipm-hero-ring' }, ipmRing(I.total, totTone),
        el('div', { class: 'ipm-hero-val' }, el('b', { text: ipmAch(I.total / 100) }), el('span', { text: '% weighted' }))),
      el('div', { class: 'ipm-hero-txt' },
        el('span', { class: 'ipm-eyebrow', text: 'Form IPM Sunfish · ' + bulanLabel(D.bulan) }),
        el('h2', { text: ipmToneTxt(I.total / 100) === 'Perlu perhatian' ? 'Masih di bawah target' : 'Kinerja ' + ipmToneTxt(I.total / 100).toLowerCase() }),
        el('p', { text: I.lengkap ? 'Angka di bawah siap diketik ke kolom Target & Realization di Sunfish. ACH & weighted dihitung seperti Sunfish (maks. 110%).' : 'Belum lengkap — ada file KPI yang belum diunggah.' }),
        el('div', { class: 'ipm-chips' },
          el('span', { class: 'ipm-chip good', text: '✔ ' + ok + ' dari ' + I.rows.length + ' KPI tercapai' }),
          low && low.ach < 1 ? el('span', { class: 'ipm-chip bad', text: 'Terendah: ' + ({ mpp: 'Index MPP', ess: 'ESS', eac: 'EAC', cashless: 'Cashless', rk: 'Retail Knowledge', defect: 'Defect' }[low.id] || low.nama) + ' ' + ipmAch(low.ach) + '%' }) : null,
          el('button', { class: 'ipm-chip btn-chip', type: 'button', text: '⧉ Salin semua angka', onclick: function () { copyText(salinSemua).then(function () { toast('Semua angka form IPM disalin'); }); } })))));

    // kartu tiap KPI (urutan sama dengan form Sunfish)
    var grid = el('div', { class: 'ipm-kgrid' });
    I.rows.forEach(function (r, i) {
      var tone = ipmTone(r.ach), w = r.ach == null ? 0 : Math.min(r.ach, 1.1) / 1.1 * 100;
      function nilai(lbl, v) {
        return el('button', { class: 'ipm-val', type: 'button', title: 'Ketuk untuk menyalin', onclick: function () { if (v == null) return; copyText(ipmRaw(v)).then(function () { toast(lbl + ' disalin: ' + ipmRaw(v)); }); } },
          el('small', { text: lbl }), el('b', { text: fmtV(r, v) }), el('i', { text: v == null ? '' : '⧉ salin' }));
      }
      grid.append(el('div', { class: 'ipm-k ' + tone },
        el('div', { class: 'ipm-k-head' }, el('span', { class: 'ipm-no', text: i + 1 }),
          el('div', { class: 'ipm-k-title' }, el('b', { text: r.nama }), el('small', { text: r.sumber + ' · Monthly · bobot ' + r.bobot })),
          el('span', { class: 'ipm-pill ' + tone, text: ipmToneTxt(r.ach) })),
        el('div', { class: 'ipm-k-vals' }, nilai('Target', r.target), el('span', { class: 'ipm-arrow', text: '→' }), nilai('Realization', r.real)),
        el('div', { class: 'ipm-k-bar' }, el('div', { class: 'ipm-track' }, el('div', { class: 'ipm-fill ' + tone, style: 'width:' + w.toFixed(1) + '%' }), el('div', { class: 'ipm-mark', title: '100%' })),
          el('div', { class: 'ipm-k-ach' }, el('b', { class: tone, text: r.ach == null ? '—' : ipmAch(r.ach) + '%' }), el('small', { text: r.weighted == null ? '' : ipmAch(r.weighted / 100) + ' dari ' + r.bobot + ' poin' }))),
        el('p', { class: 'ipm-k-note', text: r.catatan || 'File belum diunggah' })));
    });
    wrap.append(grid);

    // tabel ringkas seperti di Sunfish (bisa dibuka)
    wrap.append(el('details', { class: 'card section ipm-details' }, el('summary', { text: 'Lihat dalam bentuk tabel (seperti Sunfish)' }),
      el('div', { class: 't-wrap', style: 'margin-top:12px' }, el('table', { class: 't' },
        el('thead', null, el('tr', null, ['KPI', 'Bobot', 'Target', 'Realization', 'ACH (%)', 'Weighted'].map(function (h, i) { return el('th', { class: i > 0 ? 'n' : '', text: h }); }))),
        el('tbody', null, I.rows.map(function (r) {
          return el('tr', null, el('td', { style: 'white-space:normal', text: r.nama }), el('td', { class: 'n', text: r.bobot }), el('td', { class: 'n', text: fmtV(r, r.target) }), el('td', { class: 'n', text: fmtV(r, r.real) }),
            el('td', { class: 'n' }, el('span', { class: 'ipm-v ' + ipmCls(r.ach), text: ipmAch(r.ach) })), el('td', { class: 'n', text: r.weighted == null ? '—' : ipmAch(r.weighted / 100) }));
        })),
        el('tfoot', null, el('tr', { class: 'total' }, el('td', { text: 'Monthly Weighted (%)' }), el('td', { class: 'n', text: '100' }), el('td'), el('td'), el('td'), el('td', { class: 'n', text: ipmAch(I.total / 100) }))))),
      el('p', { class: 'note', text: 'Cara isi di Sunfish: MPP = index toko (target 3,5) · ESS = skor KPI final (target 100) · EAC = rupiah sales member · Cashless = % transaksi cashless, bukan % ACH (target 75,2) · Retail Knowledge = % achievement toko (target 95) · Defect = % ACH dari report (target 100). Centang Verify Achievement setelah ACH di Sunfish sesuai.' })));
    wrap.append(ipmPicaCard(D, I, reload));
    return wrap;
  }

  function ipmPicaCard(D, I, reload) {
    var saran = IPM.saranPica(D.data), pica = JSON.parse(JSON.stringify(D.pica || {}));
    var ids = I.rows.filter(function (r) { return (r.ach != null && r.ach < 1) || pica[r.id]; });
    var card = el('div', { class: 'card section ipm-pica-card' },
      el('div', { class: 'card-head' }, el('div', null, el('h3', { text: 'PICA' }),
        el('p', { class: 'sub', text: ids.length ? ids.length + ' KPI belum tercapai. Ketuk Salin di tiap kolom lalu tempel ke kolom yang sama di Sunfish.' : 'Semua KPI tercapai — PICA tidak wajib diisi.' }))));
    var LBL = [['problem', 'Problem Identification', '🔎'], ['aksi', 'Corrective & Preventive Action', '🛠'], ['indikator', 'PICA Completion Indicator', '🎯']], TA = {};
    ids.forEach(function (r) {
      var p = pica[r.id] || saran[r.id] || { problem: '', aksi: '', indikator: '' };
      pica[r.id] = { problem: p.problem, aksi: p.aksi, indikator: p.indikator };
      var tone = ipmTone(r.ach);
      var box = el('div', { class: 'ipm-pica ' + tone }, el('div', { class: 'ipm-pica-h' },
        el('b', { text: r.nama }), el('span', { class: 'ipm-pill ' + tone, text: 'ACH ' + ipmAch(r.ach) + '%' }),
        !D.pica[r.id] ? el('span', { class: 'ipm-pill auto', text: 'saran otomatis' }) : null));
      var cols = el('div', { class: 'ipm-pica-cols' });
      LBL.forEach(function (L) {
        var ta = el('textarea', { class: 'ipm-ta', rows: '4', readonly: D.admin ? null : true });
        ta.value = pica[r.id][L[0]] || '';
        (TA[r.id] = TA[r.id] || {})[L[0]] = ta;
        ta.addEventListener('input', function () { pica[r.id][L[0]] = ta.value; formDirty = true; });
        cols.append(el('div', { class: 'ipm-pica-f' }, el('div', { class: 'ipm-pica-l' }, el('span', { text: L[2] + ' ' + L[1] }),
          el('button', { class: 'ipm-copy', type: 'button', text: '⧉ Salin', onclick: function () { copyText(ta.value).then(function () { toast(L[1] + ' disalin'); }); } })), ta));
      });
      box.append(cols);
      card.append(box);
    });
    if (D.admin && ids.length) {
      var btn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan PICA', onclick: function () {
        btn.disabled = true;
        api('ipmPica', { bulan: D.bulan, pica: pica }).then(function () { formDirty = false; toast('PICA disimpan'); reload(true); }).catch(function (e) { btn.disabled = false; toast(e.message, true); });
      } });
      card.append(el('div', { class: 'inline', style: 'margin-top:14px;flex-wrap:wrap' }, btn,
        el('button', { class: 'btn btn-ghost', type: 'button', text: 'Pakai saran otomatis', onclick: function () {
          if (!confirm('Ganti isi PICA dengan saran otomatis dari angka bulan ini? (belum tersimpan sampai menekan Simpan PICA)')) return;
          Object.keys(TA).forEach(function (id) { if (!saran[id]) return; LBL.forEach(function (L) { TA[id][L[0]].value = saran[id][L[0]] || ''; pica[id][L[0]] = TA[id][L[0]].value; }); });
          formDirty = true; toast('Saran otomatis dimasukkan — tekan Simpan PICA');
        } })));
    }
    return card;
  }

  /* KPI toko: semua angka dari 10 file */
  function ipmToko(D) {
    var d = D.data, G = [];
    function k(label, nilai, ket, a) { return el('div', { class: 'insight ' + ipmCls(a) }, el('span', { text: label }), el('b', { text: nilai }), ket ? el('small', { text: ket }) : null); }
    function grup(judul, items) { items = items.filter(Boolean); if (items.length) G.push(el('div', { class: 'card section' }, el('h3', { text: judul }), el('div', { class: 'insights', style: 'margin-top:12px' }, items))); }
    var m = d.mpp || {}, ds = d.dash || {}, s = m.sales || ds.sales;
    grup('Sales', [
      s ? k('Sales bulan ini', ipmRpFull(s.actual), 'Target ' + ipmRpFull(s.target) + ' · ' + fPct(s.actual / s.target) + (s.actual < s.target ? ' · kurang ' + ipmRpFull(s.target - s.actual) : ''), s.actual / s.target) : null,
      ds.growth ? k('Growth vs tahun lalu', fPct(ds.growth.growth), 'Tahun lalu ' + ipmRpFull(ds.growth.ly) + ' · rencana ' + fPct(ds.growth.plan), ds.growth.growth >= ds.growth.plan ? 1 : 0) : null,
      m.salesYtd ? k('Sales kumulatif (YTD)', fPct(m.salesYtd.actual / m.salesYtd.target), ipmRpFull(m.salesYtd.actual) + ' dari ' + ipmRpFull(m.salesYtd.target), m.salesYtd.actual / m.salesYtd.target) : null,
      ds.growthYtd ? k('Growth YTD', fPct(ds.growthYtd.growth), 'Tahun lalu ' + ipmRpFull(ds.growthYtd.ly), ds.growthYtd.growth >= 0 ? 1 : 0) : null]);
    var t = m.toko;
    grup('Man Power Performance', t ? [
      k('Index MPP toko', fDec(t.idx), 'Target 3,50 · ' + fPct(t.idx / 3.5), t.idx / 3.5),
      k('UPT toko', fDec(t.upt), 'Target 2,00 · index ' + ipmNum(t.idxUpt), t.upt / 2),
      k('Barang Sehat', fPct(t.bs), 'Index ' + ipmNum(t.idxBs), t.bs),
      k('CSE Case Complaint', ipmNum(t.cse) + ' kasus', 'Index ' + ipmNum(t.idxCse), t.cse === 0 ? 1 : 0),
      k('Ratio Kehilangan Barang', typeof t.ratio === 'number' ? fPct(t.ratio, 3) : String(t.ratio || '—'), typeof t.ratio === 'number' ? 'Index ' + ipmNum(t.idxRatio) : 'Tidak ada STO bulan ini → bobot tidak dihitung', typeof t.ratio === 'number' ? (t.idxRatio >= 4 ? 1 : 0) : null)] : []);
    grup('Stok', [
      ds.bs ? k('BS / BTS', fPct(ds.bs.actual), 'Target ' + fPct(ds.bs.target), ds.bs.ach) : null,
      ds.ssr ? k('SSR (stok ÷ sales)', fDec(ds.ssr.actual), 'Target ' + fDec(ds.ssr.target) + ' · tertinggi ' + Object.keys(ds.ssr.kategori).sort(function (a, b) { return ds.ssr.kategori[b] - ds.ssr.kategori[a]; })[0], ds.ssr.ach) : null,
      d.defect && d.defect.bulan ? k('Defect internal baru', ipmNum(d.defect.bulan.tambah) + ' pcs', 'Total defect ' + ipmNum(d.defect.bulan.total) + ' dari ' + ipmNum(d.defect.bulan.stok) + ' stok · ex-display ' + ipmNum(d.defect.bulan.exdisplay), d.defect.bulan.ach) : null]);
    var c = d.cashless || {}, o = (d.omni || {}).bulan, e = d.eac || {};
    grup('Transaksi & Member', [
      c.bulan ? k('Cashless', fPct(c.bulan.pct), 'Target ' + fPct(c.bulan.target) + ' · ' + fNum(c.bulan.cash) + ' trx tunai dari ' + fNum(c.bulan.total), c.bulan.ach) : null,
      c.ytd ? k('Cashless YTD', fPct(c.ytd.pct), 'Achievement ' + fPct(c.ytd.ach), c.ytd.ach) : null,
      e.bulan ? k('Sales member EAC', fPct(e.bulan.ach), ipmRpFull(e.bulan.actual) + ' dari ' + ipmRpFull(e.bulan.target) + (e.trx ? ' · ' + fNum(e.trx) + ' trx' : ''), e.bulan.ach) : null,
      e.ytd ? k('EAC YTD', fPct(e.ytd.ach), ipmRpFull(e.ytd.actual) + ' dari ' + ipmRpFull(e.ytd.target), e.ytd.ach) : null]);
    if (o) grup('OmniChannel', [
      k('Total kontribusi', fPct(o.actual, 2), 'Target ' + fPct(o.target, 1), o.ach),
      k('Endless Aisle', ipmRpFull(o.ea.actual), 'Target ' + ipmRpFull(o.ea.target), o.ea.ach),
      k('Eigerindo Voucher', ipmRpFull(o.voucher.actual), 'Target ' + ipmRpFull(o.voucher.target), o.voucher.ach),
      k('Tax Invoice', ipmRpFull(o.tax.actual), 'Target ' + ipmRpFull(o.tax.target), o.tax.ach),
      k('EASAP', ipmRpFull(o.easap.actual), 'Target ' + ipmRpFull(o.easap.target), o.easap.ach)]);
    var rk = (d.rk || {}).toko, es = d.ess || {};
    grup('Knowledge & ESS', [
      rk ? k('Retail Knowledge', fPct(rk.ach), 'PK ' + fPct(rk.pk) + ' · SOP ' + fPct(rk.sop) + ' · VM ' + fPct(rk.vm), rk.ach / 0.95) : null,
      es.ms && es.ms.terakhir ? k('Mystery Shopping', ipmNum(es.ms.terakhir.skor, 2), 'Wave ' + es.ms.terakhir.wave + ' · target ' + ipmNum(es.ms.target), es.ms.terakhir.skor / es.ms.target) : null,
      es.cse ? k('KPI Index CSE', fDec(es.cse.actual), 'Target ' + fDec(es.cse.target) + ' · ' + es.cse.kategori, es.cse.actual / es.cse.target) : null,
      es.lead ? k('Roleplay & Observasi', ipmNum(es.lead.actual) + ' / ' + ipmNum(es.lead.target), 'Kartu motivasi: ' + (es.kartu || '—'), es.lead.ach) : null,
      es.visit ? k('Visit HoB', ipmNum(es.visit.skor) + ' / 22', es.visit.kategori + (es.visit.catatan ? ' · ' + es.visit.catatan : ''), es.visit.skor / 22 >= 0.8 ? 1 : 0.85) : null]);
    var cu = (d.culture || {}).toko, si = (d.site || {}).bulan;
    grup('Culture & Kesehatan Toko', [
      cu ? k('Index Culture', fPct(cu.monthly[1]), 'IDP ' + fPct(cu.idp[1]) + ' · SGA ' + fPct(cu.sga[1]), cu.monthly[2]) : null,
      si ? k('Toko Sehat', si.kategori || '—', 'Index ' + fDec(si.total) + ' dari target ' + fDec(si.target) + ' · productivity ' + fDec(si.prod) + ' · growth ' + fDec(si.growth), si.ach) : null]);
    // tren bulanan
    var bl = Object.keys(m.salesTren || {}).sort();
    if (bl.length) {
      var ct = c.tren || {}, mt = m.mppTren || {}, gt = ds.growthTren || {}, st = (d.site || {}).tren || {};
      G.push(el('div', { class: 'card section' }, el('h3', { text: 'Tren bulanan' }),
        el('div', { class: 't-wrap' }, el('table', { class: 't t-sm' },
          el('thead', null, el('tr', null, ['Bulan', 'Target', 'Sales', '% Ach', 'Growth', 'Index MPP', 'UPT', 'Cashless', 'Toko Sehat'].map(function (h, i) { return el('th', { class: i > 0 && i < 8 ? 'n' : '', text: h }); }))),
          el('tbody', null, bl.map(function (b) {
            var x = m.salesTren[b], gg = gt[b], cc = ct[b], mm = mt[b];
            var ach = x[0] ? x[1] / x[0] : null;
            return el('tr', null, el('td', { text: bulanLabel(b) }), el('td', { class: 'n', text: fRp(x[0]) }), el('td', { class: 'n', text: fRp(x[1]) }),
              el('td', { class: 'n' }, el('span', { class: 'ipm-v ' + ipmCls(ach), text: fPct(ach) })), el('td', { class: 'n', text: gg && gg[0] ? fPct(gg[1] / gg[0] - 1) : '—' }),
              el('td', { class: 'n', text: mm ? fDec(mm[0]) : '—' }), el('td', { class: 'n', text: mm ? fDec(mm[1]) : '—' }),
              el('td', { class: 'n', text: cc ? fPct(cc[1] / (cc[0] + cc[1])) : '—' }), el('td', { text: st[b] ? st[b].kategori : '—' }));
          }))))));
    }
    return el('div', null, G);
  }

  /* Form IPM RA — urutan & tampilan meniru form monitoring HRIS (KPI Matrix Man Power Performance) */
  function ipmAchCls(a) { return a == null || isNaN(a) ? '' : a <= 0 ? 'h-red' : a < 0.9 ? 'h-yellow' : a < 1.01 ? 'h-orange' : a < 1.05 ? 'h-green' : 'h-blue'; }
  function ipmFormRa(x, D) {
    var d = D.data, I = IPM.hitungIpm(d), saran = IPM.saranPica(d);
    var k = ((d.rk || {}).ra || []).filter(function (q) { return q.nik === x.nik; })[0];
    var ds = (d.dash || {}).bs, tertagih = typeof x.ratio === 'number';
    var bsT = ds ? ds.target : 1, bsA = ds ? ds.actual : x.bs;
    var depan = titleCase(String(x.nama).split(' ')[0]);
    // 6 KPI form IPM (sama dengan form Sunfish): MPP & Retail Knowledge nilai pribadi, sisanya nilai toko
    var AKSI_RA = {
      ess: 'Lakukan greeting, roleplay & layanan sesuai standar ESS ke setiap customer; isi logbook ESS.',
      eac: 'Tanyakan keanggotaan EAC di setiap transaksi dan daftarkan customer yang belum jadi member.',
      cashless: 'Tawarkan pembayaran QRIS/debit lebih dulu ke setiap customer di kasir.',
      defect: 'Jaga & rapikan barang display, simpan sesuai SOP, segera laporkan barang rusak ke SL.'
    };
    var rows = I.rows.map(function (r0) {
      var r = { id: r0.id, nama: r0.nama, sumber: r0.sumber, bobot: r0.bobot, target: r0.target, real: r0.real, rp: r0.rp, catatan: r0.catatan, scope: 'toko' };
      if (r.id === 'mpp') { r.scope = 'pribadi'; r.target = 3.5; r.real = x.idx == null ? null : Math.round(x.idx * 100) / 100; r.catatan = 'Index Man Power Performance pribadi (Report by NIK).'; }
      if (r.id === 'rk') { r.scope = 'pribadi'; r.target = 95; r.real = k && k.ach != null ? Math.round(k.ach * 1000) / 10 : null; r.catatan = k ? 'Achievement PK, SOP Day & VM pribadi.' : 'Belum ada data Retail Knowledge untuk ' + depan + '.'; }
      r.achAsli = r.target && r.real != null ? r.real / r.target : null;
      r.ach = r.achAsli == null ? null : Math.min(1.1, r.achAsli);
      r.weighted = r.ach == null ? null : r.ach * r.bobot;
      // yang perlu dilakukan
      if (r.ach != null && r.ach < 1) {
        if (r.id === 'mpp') {
          var lemah = [];
          if (x.idxSales != null && x.idxSales < 3) lemah.push('sales ' + fPct(x.ach) + ' dari target (index ' + ipmNum(x.idxSales) + ')');
          if (x.idxUpt != null && x.idxUpt < 3) lemah.push('UPT ' + fDec(x.aUpt) + ' dari ' + fDec(x.tUpt) + ' (index ' + ipmNum(x.idxUpt) + ')');
          r.todo = ['Index ' + fDec(x.idx) + ' dari 3,50' + (lemah.length ? ': ' + lemah.join(', ') + '.' : '.'),
            (x.ach < 0.85 ? 'Kejar sales minimal 85% target (Rp ' + fRp(x.plan * 0.85) + ', ± Rp ' + fRp(x.plan / 26) + '/hari kerja). ' : '') + (x.aUpt < x.tUpt * 0.85 ? 'Tawarkan 1 produk pelengkap di setiap transaksi agar UPT minimal ' + fDec(x.tUpt * 0.85) + '.' : '')];
        } else if (r.id === 'rk') {
          var low = k ? [['PK', k.pk], ['SOP', k.sop], ['VM', k.vm]].filter(function (q) { return q[1].post != null && q[1].post < q[1].target; }) : [];
          r.todo = ['Achievement knowledge ' + ipmNum(r.real, 1) + '% dari target 95%' + (low.length ? '; post-test ' + low.map(function (q) { return q[0] + ' ' + ipmNum(q[1].post, 0); }).join(', ') + ' (target 90).' : '.'),
            'Ulang materi ' + (low.length ? low.map(function (q) { return q[0]; }).join(', ').replace(/, ([^,]*)$/, ' & $1') : 'yang belum lulus') + ', ikut remedial dan pastikan hadir di semua sesi.'];
        } else {
          var sp = saran[r.id];
          r.todo = [(sp ? sp.problem : 'Belum tercapai.') + ' (nilai toko — dikerjakan bersama)', AKSI_RA[r.id] || (sp ? sp.aksi : '')];
        }
      }
      return r;
    });
    var total = rows.reduce(function (s, r) { return s + (r.weighted || 0); }, 0);
    var lengkap = rows.every(function (r) { return r.ach != null; });
    var tercapai = rows.filter(function (r) { return r.ach != null && r.ach >= 1; }).length;
    var fokus = rows.filter(function (r) { return r.todo; }).map(function (r) { return { mpp: 'Index MPP', ess: 'ESS', eac: 'EAC', cashless: 'Cashless', rk: 'Retail Knowledge', defect: 'Defect' }[r.id]; });
    var tone = ipmTone(total / 100);
    var fmtV = function (r, v) { return v == null ? '—' : r.rp ? fRp(v) : ipmNum(v); };
    function dots(n) { var w = el('span', { class: 'ipm-dots', title: 'index ' + ipmNum(n) + ' dari 5' }); for (var i = 1; i <= 5; i++) w.append(el('i', { class: n != null && i <= n ? 'on' : '' })); return w; }
    // rincian 5 komponen Man Power (di dalam KPI 1)
    var komp = [['Sales', 24, x.ach, x.idxSales, fPct(x.ach)], ['Ratio kehilangan', tertagih ? 19 : 0, null, tertagih ? x.idxRatio : null, tertagih ? fPct(x.ratio, 3) : 'tidak dinilai'],
      ['CSE complaint', 13, null, x.idxCse, ipmNum(x.cse) + ' kasus'], ['Barang sehat', 18, null, x.idxBs, fPct(bsA, 2)], ['UPT', 26, null, x.idxUpt, fDec(x.aUpt) + ' / ' + fDec(x.tUpt)]];
    var rincian = el('div', { class: 'ipm-komp' }, el('b', { text: 'Rincian Index Man Power' }),
      el('div', { class: 'ipm-komp-list' }, komp.map(function (c) {
        return el('div', { class: 'ipm-komp-row' + (c[1] ? '' : ' off') }, el('span', { text: c[0] }), el('small', { text: c[4] + ' · bobot ' + c[1] + '%' }), c[3] == null ? el('em', { text: '—' }) : dots(c[3]));
      })));
    var grid = el('div', { class: 'ipm-kgrid' }, rows.map(function (r, i) {
      var t = ipmTone(r.ach), wbar = r.ach == null ? 0 : Math.min(r.ach, 1.1) / 1.1 * 100;
      return el('div', { class: 'ipm-k ' + t },
        el('div', { class: 'ipm-k-head' }, el('span', { class: 'ipm-no', text: i + 1 }),
          el('div', { class: 'ipm-k-title' }, el('b', { text: r.nama }), el('small', { text: r.sumber + ' · Monthly · bobot ' + r.bobot })),
          el('div', { class: 'ipm-k-tags' }, el('span', { class: 'ipm-pill ' + t, text: ipmToneTxt(r.ach) }), el('span', { class: 'ipm-scope ' + r.scope, text: r.scope === 'pribadi' ? 'nilai pribadi' : 'nilai toko' }))),
        el('div', { class: 'ipm-k-vals' },
          el('div', { class: 'ipm-val ro' }, el('small', { text: 'Target' }), el('b', { text: fmtV(r, r.target) })), el('span', { class: 'ipm-arrow', text: '→' }),
          el('div', { class: 'ipm-val ro' }, el('small', { text: 'Realization' }), el('b', { text: fmtV(r, r.real) }))),
        el('div', { class: 'ipm-k-bar' }, el('div', { class: 'ipm-track' }, el('div', { class: 'ipm-fill ' + t, style: 'width:' + wbar.toFixed(1) + '%' }), el('div', { class: 'ipm-mark' })),
          el('div', { class: 'ipm-k-ach' }, el('b', { class: t, text: r.ach == null ? '—' : ipmAch(r.ach) + '%' }), el('small', { text: r.weighted == null ? '' : ipmAch(r.weighted / 100) + ' dari ' + r.bobot + ' poin' }))),
        r.id === 'mpp' ? rincian : null,
        r.todo ? el('div', { class: 'ipm-todo' }, el('b', { text: 'Yang perlu dilakukan' }), el('p', { text: r.todo[0] }), r.todo[1] ? el('p', { class: 'aksi', text: '👉 ' + r.todo[1] }) : null)
          : el('p', { class: 'ipm-k-note', text: r.ach == null ? (r.catatan || 'Data belum ada') : '✔ Tercapai — pertahankan! · ' + r.catatan }));
    }));
    // tabel ala Sunfish (dilipat)
    var tbl = el('table', { class: 't hris' },
      el('thead', null,
        el('tr', null, ['PICA Reminder', 'Key Performance Indicator (KPI)', 'KPI Measurement', 'Review Period', 'Source of Data', 'Actual Weight'].map(function (h) { return el('th', { rowspan: '2', text: h }); }),
          el('th', { colspan: '4', class: 'grp', text: 'Monthly (' + bulanLabel(D.bulan) + ')' }), el('th', { rowspan: '2', text: 'Problem Identification' })),
        el('tr', { class: 'sub-head' }, ['Target', 'Realization', 'ACH (%)', 'Weighted (%)'].map(function (h) { return el('th', { text: h }); }))),
      el('tbody', null, rows.map(function (r) {
        return el('tr', null, el('td', { class: r.todo ? 'h-remind' : '', text: r.todo ? 'Isi PICA' : '' }), el('td', { class: 'h-kpi', text: r.nama }), el('td', { class: 'c', text: 'Maximize' }), el('td', { class: 'c', text: 'Monthly' }),
          el('td', { text: r.sumber }), el('td', { class: 'c', text: r.bobot }),
          el('td', { class: 'n' }, el('span', { class: 'h-box', text: fmtV(r, r.target) })), el('td', { class: 'n' }, el('span', { class: 'h-box', text: fmtV(r, r.real) })),
          el('td', { class: 'c ' + ipmAchCls(r.ach), text: r.ach == null ? '—' : ipmAch(r.ach) }), el('td', { class: 'c', text: r.weighted == null ? '0' : ipmAch(r.weighted / 100) }),
          el('td', { class: 'h-pica', text: r.todo ? r.todo[0] : '' }));
      })),
      el('tfoot', null, el('tr', { class: 'h-foot' }, el('td', { colspan: '9', class: 'r', text: 'Monthly Weighted (%)' }), el('td', { class: 'c', text: ipmAch(total / 100) }), el('td'))));
    return el('div', { class: 'ipm-page' },
      el('div', { class: 'card ipm-hero' },
        el('div', { class: 'ipm-hero-ring' }, ipmRing(total, tone), el('div', { class: 'ipm-hero-val' }, el('b', { text: ipmAch(total / 100) }), el('span', { text: '% weighted' }))),
        el('div', { class: 'ipm-hero-txt' },
          el('span', { class: 'ipm-eyebrow', text: 'Form IPM RA · ' + bulanLabel(D.bulan) }),
          el('h2', { text: titleCase(x.nama) }),
          el('p', { text: 'NIK ' + x.nik + ' · 6 KPI yang sama dengan form IPM di Sunfish. KPI 1 (Index MPP) dan KPI 5 (Retail Knowledge) memakai nilai pribadi ' + depan + '; KPI lain memakai nilai toko yang dikerjakan bersama. ACH maks. 110%.' + (lengkap ? '' : ' Sebagian data belum diunggah.') }),
          el('div', { class: 'ipm-chips' },
            el('span', { class: 'ipm-chip good', text: '✔ ' + tercapai + ' dari ' + rows.length + ' KPI tercapai' }),
            fokus.length ? el('span', { class: 'ipm-chip bad', text: 'Fokus: ' + fokus.join(', ') }) : el('span', { class: 'ipm-chip good', text: 'Semua KPI aman 🎉' }),
            el('span', { class: 'ipm-chip', text: 'Index MPP pribadi ' + fDec(x.idx) + ' / 3,50' })))),
      grid,
      el('details', { class: 'card section ipm-details' }, el('summary', { text: 'Lihat dalam bentuk form Sunfish' }),
        el('div', { class: 't-wrap hris-wrap', style: 'margin-top:12px' }, tbl),
        el('div', { class: 'h-legend' }, [['h-red', '0%'], ['h-yellow', '< 90%'], ['h-orange', '90–100%'], ['h-green', '101–104%'], ['h-blue', '≥ 105%']].map(function (l) { return el('span', null, el('i', { class: l[0] }), l[1]); }))));
  }

  /* Kartu KPI per RA */
  function ipmRa(D) {
    var d = D.data, mp = d.mpp || {}, ra = (mp.ra || []).slice();
    if (!ra.length) return emptyCard('Data RA belum ada — unggah file Man Power Performance.');
    var rkMap = {}; ((d.rk || {}).ra || []).forEach(function (x) { rkMap[x.nik] = x; });
    var sga = (d.culture || {}).sga || {}, upt = mp.upt || {}, tren = mp.tren || {};
    var depan = function (n) { return titleCase(String(n).split(' ')[0]); };
    var saya = ra.filter(function (x) { return S.user && String(S.user.nama || '').toUpperCase().split(' ')[0] === String(x.nama).toUpperCase().split(' ')[0]; })[0];
    var pilih = S.ipmRa && ra.some(function (x) { return x.nik === S.ipmRa; }) ? S.ipmRa : (saya || ra[0]).nik;
    var wrap = el('div'), isi = el('div');
    var opts = ra.map(function (x) { return [x.nik, depan(x.nama)]; }).concat([['_semua', 'Bandingkan']]);
    var sel = el('select', { class: 'sel', 'aria-label': 'Pilih RA' });
    opts.forEach(function (o) { var op = el('option', { value: o[0], text: o[0] === '_semua' ? 'Bandingkan semua RA' : o[1] + (saya && o[0] === saya.nik ? ' (saya)' : '') }); if (o[0] === pilih) op.selected = true; sel.append(op); });
    sel.addEventListener('change', function () { pilih = sel.value; S.ipmRa = pilih; gambar(); });
    wrap.append(el('div', { class: 'toolbar2' }, sel), isi);
    function baris(lbl, bobot, tgt, akt, ach, idx, ket) {
      return el('tr', null, el('td', { style: 'white-space:normal', text: lbl }), el('td', { class: 'n', text: bobot }), el('td', { class: 'n', text: tgt }), el('td', { class: 'n', text: akt }),
        el('td', { class: 'n' }, el('span', { class: 'ipm-v ' + ipmCls(ach), text: ach == null ? '—' : fPct(ach) })), el('td', { class: 'n', text: idx == null ? '—' : ipmNum(idx) }), el('td', { style: 'white-space:normal', class: 'muted', text: ket || '' }));
    }
    function gambar() {
      if (pilih === '_semua') { isi.replaceChildren(bandingkan()); return; }
      var x = ra.filter(function (r) { return r.nik === pilih; })[0], k = rkMap[x.nik], u = upt[x.nik] || {}, tr = (tren[x.nik] || {}).bulan || {};
      var tertagih = typeof x.ratio === 'number';
      var kartu = el('div', { class: 'card section' },
        el('div', { class: 'card-head' }, el('div', null, el('h3', { text: titleCase(x.nama) }), el('p', { class: 'sub', text: 'NIK ' + x.nik + ' · ' + bulanLabel(D.bulan) })),
          el('div', { class: 'ipm-big ' + ipmCls(x.achMpp) }, el('small', { text: 'Index MPP' }), el('b', { text: fDec(x.idx) }), el('small', { text: fPct(x.achMpp) + ' dari 3,50' }))),
        el('div', { class: 't-wrap' }, el('table', { class: 't t-sm' },
          el('thead', null, el('tr', null, ['KPI', 'Bobot', 'Target', 'Aktual', '% Ach', 'Index', 'Keterangan'].map(function (h, i) { return el('th', { class: i > 0 && i < 6 ? 'n' : '', text: h }); }))),
          el('tbody', null,
            baris('Sales (individu)', '24%', fRp(x.plan), fRp(x.act), x.ach, x.idxSales, x.ach < 0.85 ? 'Kurang Rp ' + fRp(x.plan * 0.85 - x.act) + ' untuk dapat index 1 (85%)' : ''),
            baris('UPT (individu)', '26%', fDec(x.tUpt), fDec(x.aUpt), x.achUpt, x.idxUpt, x.achUpt < 0.85 ? 'Butuh UPT ' + fDec(x.tUpt * 0.85) + ' untuk dapat index 1' : ''),
            baris('Barang Sehat (toko)', '18%', '', fPct(x.bs), x.bs, x.idxBs, 'Nilai bersama satu toko'),
            baris('CSE Case Complaint (toko)', '13%', '0', ipmNum(x.cse), x.cse === 0 ? 1 : 0, x.idxCse, 'Nilai bersama satu toko'),
            baris('Ratio Kehilangan (toko)', tertagih ? '19%' : '0%', '', tertagih ? fPct(x.ratio, 3) : String(x.ratio || '—'), null, tertagih ? x.idxRatio : null, tertagih ? '' : 'Tidak ada STO → bobot tidak dihitung')))));
      var tx = el('div', { class: 'card section' }, el('h3', { text: 'Transaksi' }), el('div', { class: 'insights', style: 'margin-top:12px' },
        [['Struk', 'bill', fNum], ['Item', 'qty', fNum], ['UPT', 'upt', fDec], ['Basket size', 'basket', fRpShort]].map(function (q) {
          var a = u.ini && u.ini[q[1]], b = u.lalu && u.lalu[q[1]];
          return el('div', { class: 'insight' }, el('span', { text: q[0] }), el('b', { text: q[2](a) }), el('small', { text: b != null ? 'Bulan lalu ' + q[2](b) + (b ? ' (' + (a >= b ? '+' : '') + fPct(a / b - 1) + ')' : '') : '' }));
        })));
      var kn = k ? el('div', { class: 'card section' }, el('h3', { text: 'Retail Knowledge & SGA' }),
        el('div', { class: 't-wrap' }, el('table', { class: 't t-sm' },
          el('thead', null, el('tr', null, ['Materi', 'Pre-test', 'Post-test', 'Target', '% Ach', 'Hadir'].map(function (h, i) { return el('th', { class: i > 0 && i < 5 ? 'n' : '', text: h }); }))),
          el('tbody', null, [['Product Knowledge', k.pk, 0], ['SOP Day', k.sop, 1], ['VM Training', k.vm, 2]].map(function (q) {
            return el('tr', null, el('td', { text: q[0] }), el('td', { class: 'n', text: ipmNum(q[1].pre, 1) }), el('td', { class: 'n' }, el('span', { class: 'ipm-v ' + (q[1].post == null ? '' : q[1].post >= q[1].target ? 'good' : 'bad'), text: ipmNum(q[1].post, 1) })),
              el('td', { class: 'n', text: ipmNum(q[1].target) }), el('td', { class: 'n', text: fPct(q[1].ach) }), el('td', { text: k.hadir[q[2]] || '—' }));
          })))),
        el('div', { class: 'insights', style: 'margin-top:12px' },
          el('div', { class: 'insight ' + ipmCls(k.ach) }, el('span', { text: 'Achievement knowledge' }), el('b', { text: fPct(k.ach) })),
          sga[x.nik] ? el('div', { class: 'insight ' + ipmCls(sga[x.nik].sga) }, el('span', { text: 'SGA bulan ini' }), el('b', { text: fPct(sga[x.nik].sga, 0) }), el('small', { text: sga[x.nik].sga < 1 ? 'Lengkapi SGA' : 'Lengkap' })) : null)) : null;
      var bl = Object.keys(tr).sort();
      var tt = bl.length ? el('div', { class: 'card section' }, el('h3', { text: 'Tren ' + depan(x.nama) }), el('div', { class: 't-wrap' }, el('table', { class: 't t-sm' },
        el('thead', null, el('tr', null, ['Bulan', 'Target', 'Sales', '% Ach', 'UPT', 'Index MPP'].map(function (h, i) { return el('th', { class: i ? 'n' : '', text: h }); }))),
        el('tbody', null, bl.map(function (b) { var q = tr[b], a = q[0] ? q[1] / q[0] : null;
          return el('tr', null, el('td', { text: bulanLabel(b) }), el('td', { class: 'n', text: fRp(q[0]) }), el('td', { class: 'n', text: fRp(q[1]) }), el('td', { class: 'n' }, el('span', { class: 'ipm-v ' + ipmCls(a), text: fPct(a) })), el('td', { class: 'n', text: fDec(q[2]) }), el('td', { class: 'n', text: fDec(q[3]) })); }))))) : null;
      var fokus = [];
      if (x.ach < 0.85) fokus.push('Sales: capai minimal 85% target (Rp ' + fRp(x.plan * 0.85) + ') — sekarang ' + fPct(x.ach, 0) + '.');
      if (x.aUpt < x.tUpt * 0.85) fokus.push('UPT: tawarkan produk pelengkap di setiap transaksi; target minimal ' + fDec(x.tUpt * 0.85) + ' item/struk (sekarang ' + fDec(x.aUpt) + ').');
      if (k && [k.pk, k.sop, k.vm].some(function (q) { return q.post != null && q.post < q.target; })) fokus.push('Knowledge: ulang materi yang post-test-nya di bawah ' + ipmNum(k.pk.target) + '.');
      if (sga[x.nik] && sga[x.nik].sga < 1) fokus.push('SGA: lengkapi aktivitas SGA bulan ini.');
      var fk = el('div', { class: 'card section' }, el('h3', { text: 'Fokus bulan depan' }), fokus.length ? el('ul', { class: 'ipm-fokus' }, fokus.map(function (f) { return el('li', { text: f }); })) : el('p', { class: 'sub', text: 'Semua KPI individu sudah aman. Pertahankan!' }));
      isi.replaceChildren(ipmFormRa(x, D), fk, tx, kn, tt);
    }
    function bandingkan() {
      var rows = [['Sales', function (x) { return fRp(x.act); }], ['% Ach sales', function (x) { return fPct(x.ach); }, function (x) { return x.ach; }],
        ['UPT', function (x) { return fDec(x.aUpt); }, function (x) { return x.aUpt; }], ['Struk', function (x) { return fNum(((upt[x.nik] || {}).ini || {}).bill); }],
        ['Basket size', function (x) { return fRp(((upt[x.nik] || {}).ini || {}).basket); }, function (x) { return ((upt[x.nik] || {}).ini || {}).basket; }],
        ['Index MPP', function (x) { return fDec(x.idx); }], ['Knowledge', function (x) { return rkMap[x.nik] ? fPct(rkMap[x.nik].ach) : '—'; }, function (x) { return rkMap[x.nik] ? rkMap[x.nik].ach : null; }],
        ['Post-test PK', function (x) { return rkMap[x.nik] ? ipmNum(rkMap[x.nik].pk.post, 1) : '—'; }, function (x) { return rkMap[x.nik] ? rkMap[x.nik].pk.post : null; }],
        ['SGA', function (x) { return sga[x.nik] ? fPct(sga[x.nik].sga, 0) : '—'; }, function (x) { return sga[x.nik] ? sga[x.nik].sga : null; }]];
      return el('div', { class: 'card section' }, el('h3', { text: 'Perbandingan RA — ' + bulanLabel(D.bulan) }), el('p', { class: 'sub', text: 'Hijau = terbaik, merah = terendah' }),
        el('div', { class: 't-wrap' }, el('table', { class: 't t-sm' },
          el('thead', null, el('tr', null, [el('th', { text: 'KPI' })].concat(ra.map(function (x) { return el('th', { class: 'n', text: depan(x.nama) }); })))),
          el('tbody', null, rows.map(function (q) {
            var vals = q[2] ? ra.map(q[2]).filter(function (v) { return v != null; }) : [], mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals);
            return el('tr', null, [el('td', { text: q[0] })].concat(ra.map(function (x) {
              var vv = q[2] ? q[2](x) : null;
              return el('td', { class: 'n' }, el('span', { class: 'ipm-v ' + (vals.length > 1 && mx !== mn ? (vv === mx ? 'good' : vv === mn ? 'bad' : '') : ''), text: q[1](x) }));
            })));
          })))));
    }
    gambar();
    return wrap;
  }

  /* Unggah 10 file KPI bulanan (admin) — jenis & bulan dikenali dari ISI file, nama file bebas.
   * Dibaca di browser; hanya angka toko yang dikirim. */
  function ipmUnggah(onSaved) {
    var item = {}, ditolak = [], bulanF = null, manual = false, busy = false;
    var daftar = el('ul', { class: 'ipm-files' }), aksi = el('div'), bulanBox = el('div', { class: 'toolbar2', style: 'margin-top:12px' });
    function opsiBulan() {
      var out = [], d = new Date();
      for (var i = 0; i < 14; i++) { var x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2)); }
      if (bulanF && out.indexOf(bulanF) < 0) out.unshift(bulanF);
      return out;
    }
    function gambar() {
      var sel = el('select', { class: 'sel', 'aria-label': 'Bulan data' });
      sel.append(el('option', { value: '', text: bulanF ? '' : 'Bulan data: otomatis dari isi file' }));
      opsiBulan().forEach(function (m) { var o = el('option', { value: m, text: 'Bulan data: ' + bulanLabel(m) + (m === bulanF && !manual ? ' (otomatis)' : '') }); if (m === bulanF) o.selected = true; sel.append(o); });
      if (!bulanF) sel.firstChild.selected = true; else sel.firstChild.remove();
      sel.disabled = busy;
      sel.addEventListener('change', function () { if (!sel.value) return; bulanF = sel.value; manual = true; bacaUlang(Object.keys(item)); });
      bulanBox.replaceChildren(sel);
      daftar.replaceChildren(IPM.FILES.map(function (f) {
        var h = item[f.id];
        var cls = !h ? '' : h.err ? 'bad' : h.proses ? '' : (h.warn && h.warn.length) || (h.deteksi && h.deteksi !== bulanF) ? 'amber' : 'good';
        var ket = !h ? 'belum diunggah' : h.proses ? 'sedang dibaca… ' + h.file.name : h.err ? h.file.name + ' · ' + h.err
          : h.file.name + (h.deteksi && h.deteksi !== bulanF ? ' · data terakhir di file ' + bulanLabel(h.deteksi) + ', diambil ' + bulanLabel(bulanF) : '') + (h.warn.length ? ' · ' + h.warn.join('; ') : '');
        return el('li', { class: cls }, el('b', { text: (!h ? '○ ' : h.err ? '✖ ' : h.proses ? '… ' : '✔ ') + f.label }), el('small', { class: h ? '' : 'muted', text: ket }));
      }).concat(ditolak.map(function (x) { return el('li', { class: 'bad' }, el('b', { text: '✖ ' + x.nama }), el('small', { text: x.err })); })));
      var siap = Object.keys(item).filter(function (k) { return item[k].data; });
      aksi.replaceChildren(siap.length && !busy && bulanF ? el('div', { class: 'inline', style: 'margin-top:14px;flex-wrap:wrap;align-items:center' },
        el('button', { class: 'btn btn-primary', type: 'button', text: 'Simpan ' + siap.length + ' file untuk ' + bulanLabel(bulanF), onclick: function (e) {
          var b = e.currentTarget; b.disabled = true;
          var bagian = {}, sumber = {};
          siap.forEach(function (k) { bagian[k] = item[k].data; sumber[k] = item[k].file.name; });
          api('ipmSimpan', { bulan: bulanF, bagian: bagian, sumber: sumber }).then(function () { toast('Data IPM ' + bulanLabel(bulanF) + ' disimpan'); onSaved(bulanF); })
            .catch(function (er) { b.disabled = false; toast(er.message, true); });
        } }),
        el('span', { class: 'note', text: 'Pastikan bulan di atas benar. File yang tidak diunggah tetap memakai data sebelumnya (jika ada).' })) : null);
    }
    function baca(x, paksa) {
      return x.buf.then(function (buf) {
        var r = IPM.bacaFile(XLSX, x.file.name, new Uint8Array(buf), CFG.STORE, paksa || null);
        return r;
      });
    }
    /** Bulan yang paling banyak terdeteksi (Man Power / Site Performance didahulukan). */
    function bulanMayoritas() {
      var n = {}, pri = ['mpp', 'site', 'ess'];
      for (var i = 0; i < pri.length; i++) if (item[pri[i]] && item[pri[i]].deteksi) return item[pri[i]].deteksi;
      Object.keys(item).forEach(function (k) { var d = item[k].deteksi; if (d) n[d] = (n[d] || 0) + 1; });
      return Object.keys(n).sort(function (a, b) { return n[b] - n[a] || (a < b ? 1 : -1); })[0] || null;
    }
    function jalankan(ids, paksa, selesai) {
      busy = true; gambar();
      (function next() {
        var id = ids.shift();
        if (!id) { busy = false; gambar(); if (selesai) selesai(); return; }
        var x = item[id]; x.proses = true; x.err = null; gambar();
        setTimeout(function () {
          baca(x, paksa).then(function (r) { x.data = r.data; x.warn = r.warn; x.bulan = r.bulan; if (!paksa) x.deteksi = r.terdeteksi || r.bulan; })
            .catch(function (er) { x.data = null; x.warn = []; x.err = er.message || String(er); })
            .then(function () { x.proses = false; gambar(); setTimeout(next, 30); });
        }, 30);
      })();
    }
    function bacaUlang(ids) { jalankan(ids.slice(), bulanF); }
    function antre(files) {
      if (!window.XLSX) { toast('Pembaca Excel belum termuat, muat ulang halaman', true); return; }
      if (busy) { toast('Tunggu file sebelumnya selesai dibaca', true); return; }
      busy = true; ditolak = []; gambar();
      // 1) kenali jenis file dari daftar sheet
      var baru = [];
      (function kenal() {
        var f = files.shift();
        if (!f) {
          // 2) baca isi tiap file (bulan otomatis dari isi), 3) samakan bulan
          busy = false;
          jalankan(baru.slice(), manual ? bulanF : null, function () {
            if (!manual) bulanF = bulanMayoritas();
            var beda = Object.keys(item).filter(function (k) { return item[k].data && item[k].bulan !== bulanF || item[k].err && /bulan data/.test(item[k].err); });
            if (bulanF && beda.length) bacaUlang(beda); else gambar();
          });
          return;
        }
        var buf = f.arrayBuffer();
        buf.then(function (b) {
          var names = XLSX.read(new Uint8Array(b), { type: 'array', bookSheets: true }).SheetNames || [];
          var j = IPM.kenaliIsi(names) || IPM.kenali(f.name);
          if (!j) { ditolak.push({ nama: f.name, err: 'Isi file bukan salah satu dari 10 file KPI (sheet: ' + names.slice(0, 4).join(', ') + (names.length > 4 ? ', …' : '') + ')' }); return; }
          item[j.id] = { file: f, buf: Promise.resolve(b), warn: [] }; baru.push(j.id);
        }).catch(function (er) { ditolak.push({ nama: f.name, err: 'Tidak bisa dibuka sebagai Excel: ' + (er.message || er) }); })
          .then(function () { gambar(); setTimeout(kenal, 20); });
      })();
    }
    var dz = dropZone({ accept: '.xlsx,.xlsb,.xls,.xlsm', multiple: true, judul: 'Seret file KPI bulanan ke sini', ket: 'Nama file bebas — jenis & bulan dikenali dari isinya · bisa sekaligus · ketuk untuk memilih', onFiles: antre });
    gambar();
    return el('div', { class: 'card section' }, el('h3', { text: 'Unggah file KPI bulanan' }),
      el('p', { class: 'sub', text: 'File dibaca di perangkat ini (5–10 detik per file besar; sebaiknya pakai komputer). Yang disimpan hanya angka toko ' + CFG.STORE + ', bukan seluruh file.' }),
      dz, bulanBox, daftar, aksi);
  }

  Object.assign(VIEWS, {
    beranda: viewBeranda, briefing: viewBriefing, mingguan: viewMingguan, omni: viewOmni, kesehatan: viewKesehatan, pengumuman: viewPengumuman, handover: viewHandover, todo: viewTodo, feedback: viewFeedback, apresiasi: viewApresiasi, dokumentasi: viewDokumentasi, monitoring: viewMonitoring, trend: viewTrend, ra: viewRA, produk: viewProduk, customer: viewCustomer,
    stok: viewStok, stokart: viewStokArt, saranreq: viewSaranReq, display: viewDisplay, cari: viewCari, unggahbin: viewUnggahBin, unggahdata: viewUnggahData, newarrival: viewNewArrival, putaway: viewPutaway, buatsto: viewBuatSto, kas: viewKas, 'kas-rekap': viewKasRekap, 'kas-setor': viewKasSetor, 'kas-petty': viewKasPetty, unggah: viewUnggah,
    jadwal: viewJadwal, jadwaldraf: viewJadwalDraf, persetujuan: viewPersetujuan, targetadm: viewTargetAdm, pengaturan: viewPengaturan, request: viewRequest, tukar: viewTukar, simpanan: viewSimpanan,
    akun: viewAkun, admin: viewAdmin, aktivitas: viewAktivitas, pica: viewPica, ipm: viewIpm, blindcount: viewBlindCount, katalog: viewKatalog, kabari: viewKabari, studio: viewStudio
  });
  render();
})();
