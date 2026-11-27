/* Basecamp 2299 — IPM & KPI bulanan.
 * Membaca 10 file KPI bulanan (format "2026.10_<nama>.xlsx/.xlsb") di browser,
 * mengambil angka toko sendiri saja, lalu menghitung isian form IPM (HRIS).
 * Dipakai oleh app.js (window.IPM) dan bisa diuji di Node (module.exports). */
(function (root) {
  'use strict';

  var MON_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var MON_ALIAS = {
    jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4,
    may: 5, mei: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, aug: 8, agu: 8, agt: 8, agustus: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, okt: 10, oktober: 10, october: 10, nov: 11, november: 11,
    dec: 12, des: 12, desember: 12, december: 12
  };

  /** Bobot & target form IPM (sesuai form HRIS 2026). */
  var IPM_KPI = [
    { id: 'mpp', nama: '# Index Man Power Performance 3.50', sumber: 'Monthly Index Man Power', bobot: 25 },
    { id: 'ess', nama: '# Pencapaian ESS Index 4.30', sumber: 'Monthly ESS Report', bobot: 20 },
    { id: 'eac', nama: '% Pencapaian Sales Contribution EAC', sumber: 'Monthly Sales Contribution EAC', bobot: 20 },
    { id: 'cashless', nama: '% Pencapaian transaksi Cashless', sumber: 'Monthly Transaction', bobot: 10 },
    { id: 'rk', nama: '% Retail Knowledge Improvement Project (95%)', sumber: 'Monthly Retail Knowledge', bobot: 15 },
    { id: 'defect', nama: 'Penurunan angka defect product 0.20%', sumber: 'Monthly Defect Product Report', bobot: 10 }
  ];

  /* ---------- util ---------- */
  function num(v) { if (v == null || v === '') return null; if (typeof v === 'number') return isFinite(v) ? v : null; var s = String(v).replace(/[^\d,.\-]/g, ''); if (!s) return null; if (/,\d{1,2}$/.test(s) && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); var n = Number(s); return isFinite(n) ? n : null; }
  function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function serialYM(n) { var d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
  /** Nomor bulan (1–12) dari sel judul: tanggal Excel atau nama bulan (EN/ID, pendek/panjang). */
  function cellMonth(v, year) {
    if (typeof v === 'number' && v > 40000 && v < 60000) { var ym = serialYM(v); return { y: Number(ym.slice(0, 4)), m: Number(ym.slice(5)) }; }
    if (v instanceof Date) return { y: v.getFullYear(), m: v.getMonth() + 1 };
    var s = str(v).toLowerCase();
    if (!s || s.length > 12) return null;
    var k = MON_ALIAS[s] || MON_ALIAS[s.replace(/[^a-z]/g, '')];
    return k ? { y: year, m: k } : null;
  }
  /** Kolom awal tiap blok bulan pada baris judul → [{ym, c}] berurutan. */
  function monthCols(row, year) {
    var out = [];
    (row || []).forEach(function (v, c) { var mm = cellMonth(v, year); if (mm && mm.y === year) out.push({ ym: year + '-' + ('0' + mm.m).slice(-2), c: c }); });
    return out;
  }
  function blockOf(row, ym) {
    var y = Number(ym.slice(0, 4)), cols = monthCols(row, y);
    for (var i = 0; i < cols.length; i++) if (cols[i].ym === ym) return { c: cols[i].c, end: i + 1 < cols.length ? cols[i + 1].c : cols[i].c + 40 };
    return null;
  }
  function isStore(v, kode) { if (v == null) return false; if (typeof v === 'number') return v === Number(kode); var s = str(v); return s === kode || s === kode + '.0' || new RegExp('^' + kode + '\\s*-').test(s); }
  function storeRow(aoa, kode, maxCol) {
    for (var r = 0; r < aoa.length; r++) { var row = aoa[r] || []; for (var c = 0; c < Math.min(maxCol || 8, row.length); c++) if (isStore(row[c], kode)) return row; }
    return null;
  }
  function findCol(row, re, from) { row = row || []; for (var c = from || 0; c < row.length; c++) if (re.test(str(row[c]))) return c; return -1; }
  function g(row, c) { return row && c >= 0 ? row[c] : null; }
  function gn(row, c) { return num(g(row, c)); }
  function round(v, d) { if (v == null) return null; var k = Math.pow(10, d == null ? 6 : d); return Math.round(v * k) / k; }

  /* ---------- pengenal file ---------- */
  var FILES = [
    { id: 'mpp', re: /man.?power/i, label: 'Man Power Performance' },
    { id: 'dash', re: /kpi.?dashboard/i, label: 'KPI Dashboard EG OL' },
    { id: 'cashless', re: /cashless/i, label: 'Data Transaksi Cashless' },
    { id: 'omni', re: /omni.?channel/i, label: 'Integrated Omnichannel' },
    { id: 'eac', re: /contribution.?eac|\beac\b/i, label: 'Monitoring Contribution EAC' },
    { id: 'defect', re: /defect/i, label: 'Defect Product' },
    { id: 'rk', re: /retail.?knowledge/i, label: 'Retail Knowledge Improvement' },
    { id: 'ess', re: /kpi.?ess/i, label: 'KPI ESS Retail' },
    { id: 'culture', re: /culture/i, label: 'Index Culture RS Div' },
    { id: 'site', re: /site.?performance/i, label: 'Site Performance Nasional' }
  ];
  function kenali(nama) { for (var i = 0; i < FILES.length; i++) if (FILES[i].re.test(nama)) return FILES[i]; return null; }
  /** Kenali jenis file dari nama-nama sheet di dalamnya (nama file boleh apa saja). */
  var CIRI = {
    mpp: function (h) { return h('report by nik') && (h('#upt_nik') || h('#sales ach store')); },
    dash: function (h) { return h('ssr_eg') || h('bs_bts'); },
    cashless: function (h) { return h('kpi transaction cashless'); },
    omni: function (h) { return h('tgt_omnichannel') || h('voucher_p.bi') || h('easap dashboard'); },
    eac: function (h) { return h('%contribution eac'); },
    defect: function (h) { return h('defect product report'); },
    rk: function (h) { return h('summary report') && (h('product knowledge') || h('data sop day') || h('vm-training')); },
    ess: function (h, n) { return h('kartu motivasi') || n.some(function (x) { return /^#?kpi ess/i.test(x.trim()); }); },
    culture: function (h) { return h('list sga') || h('list idp'); },
    site: function (h, n) { return n.some(function (x) { return /^ts_tts /i.test(x.trim()); }); }
  };
  function kenaliIsi(names) {
    var set = {}; names.forEach(function (x) { set[x.trim().toLowerCase()] = 1; });
    var h = function (k) { return !!set[k]; };
    for (var i = 0; i < FILES.length; i++) if (CIRI[FILES[i].id](h, names)) return FILES[i];
    return null;
  }
  /** Bulan dari nama file "2026.10_…" → "2026-10". */
  function bulanDariNama(nama) { var m = String(nama).match(/(20\d{2})[._\- ]?(0[1-9]|1[0-2])(?=[._\- ])/); return m ? m[1] + '-' + m[2] : null; }
  /** Sheet yang perlu dibaca dari tiap file (supaya file besar cepat dibaca). */
  function sheetsPerlu(id, names, ym) {
    var mon = MON_EN[Number(ym.slice(5)) - 1], yy = ym.slice(2, 4);
    var want = {
      mpp: function (n) { return /^report by nik$/i.test(n.trim()) || /^#upt_nik$/i.test(n.trim()) || /^#sales ach store$/i.test(n.trim()) || /^summary by site$/i.test(n.trim()); },
      dash: function (n) { return /^(growth|bs_bts|ssr_eg|sales % ach)$/i.test(n.trim()); },
      cashless: function (n) { return /^kpi transaction cashless$/i.test(n.trim()); },
      omni: function (n) { return /^report 20\d{2}$/i.test(n.trim()); },
      eac: function (n) { return /^%contribution (trx )?eac$/i.test(n.trim()); },
      defect: function (n) { return /^defect product report$/i.test(n.trim()); },
      rk: function (n) { return /^(report by nik|summary report)$/i.test(n.trim()); },
      ess: function (n) { return /^#kpi ess/i.test(n.trim()) || /^kpi ess [a-z]{3}$/i.test(n.trim()) || /^(raw )?kartu motivasi$/i.test(n.trim()) || /^visit hob$/i.test(n.trim()); },
      culture: function (n) { return /^site( \(2\))?$/i.test(n.trim()) || /^list (sga|idp)$/i.test(n.trim()); },
      site: function (n) { return /^ts_tts /i.test(n.trim()); }
    }[id];
    return names.filter(want);
  }

  /* ---------- pembaca per file ---------- */
  var P = {};

  P.mpp = function (S, ym, kode, warn) {
    var y = Number(ym.slice(0, 4)), out = { ra: [], tren: {}, toko: null };
    var rep = S['Report by NIK'];
    if (rep) {
      var hdr = rep[2] || [];
      monthCols(rep[1], y).forEach(function (bl) {
        if (bl.ym > ym) return;
        var b = bl.c;
        if (!/employee name/i.test(str(hdr[b + 3]))) { warn('Report by NIK: kolom bulan ' + bl.ym + ' tidak sesuai format'); return; }
        rep.slice(3).forEach(function (r) {
          if (!isStore(r[b], kode)) return;
          var nik = str(r[b + 2]).replace(/\.0$/, ''); if (!nik) return;
          var o = { nik: nik, nama: str(r[b + 3]), plan: num(r[b + 6]), act: num(r[b + 7]), upt: num(r[b + 13]), idx: num(r[b + 27]), achMpp: num(r[b + 28]) };
          (out.tren[nik] = out.tren[nik] || { nama: o.nama, bulan: {} }).bulan[bl.ym] = [o.plan, o.act, o.upt, o.idx, o.achMpp];
          if (bl.ym === ym) out.ra.push({ nik: nik, nama: o.nama, plan: o.plan, act: o.act, ach: num(r[b + 8]), ratio: r[b + 9], cse: num(r[b + 10]), bs: num(r[b + 11]),
            tUpt: num(r[b + 12]), aUpt: num(r[b + 13]), achUpt: num(r[b + 14]), idxSales: num(r[b + 15]), idxRatio: num(r[b + 16]), idxCse: num(r[b + 17]), idxBs: num(r[b + 18]), idxUpt: num(r[b + 19]),
            bobot: num(r[b + 25]), tIdx: num(r[b + 26]), idx: num(r[b + 27]), achMpp: num(r[b + 28]) });
        });
      });
      if (!out.ra.length) warn('Man Power: RA toko ' + kode + ' bulan ' + ym + ' tidak ditemukan di Report by NIK');
    } else warn('Man Power: sheet Report by NIK tidak ada');

    var U = S['#UPT_NIK'];
    if (U) {
      var hr = -1; for (var i = 0; i < 10; i++) if (findCol(U[i], /^site\.? ?id$/i) >= 0) { hr = i; break; }
      if (hr >= 0) {
        var H = U[hr], cY = findCol(H, /year/i), cM = findCol(H, /month/i), cS = findCol(H, /^site\.? ?id$/i), cB = findCol(H, /total bill/i), cO = findCol(H, /total order/i), cU = findCol(H, /^upt$/i), cBs = findCol(H, /basket/i), cN = findCol(H, /^nik$/i), cR = findCol(H, /id_ra/i);
        var prev = ymPrev(ym);
        out.upt = {};
        U.slice(hr + 1).forEach(function (r) {
          if (!isStore(r[cS], kode)) return;
          var mm = cellMonth(r[cM], num(r[cY])); if (!mm) return;
          var key = mm.y + '-' + ('0' + mm.m).slice(-2); if (key !== ym && key !== prev) return;
          var nik = str(r[cN]).replace(/\.0$/, '') || str(r[cR]).split(' - ')[0];
          (out.upt[nik] = out.upt[nik] || {})[key === ym ? 'ini' : 'lalu'] = { bill: num(r[cB]), qty: num(r[cO]), upt: num(r[cU]), basket: num(r[cBs]) };
        });
      }
    }

    var SA = S['#Sales Ach Store'];
    if (SA) {
      var row = storeRow(SA, kode, 4);
      if (row) {
        out.salesTren = {};
        monthCols(SA[1], y).forEach(function (bl) { if (bl.ym <= ym) out.salesTren[bl.ym] = [num(row[bl.c]), num(row[bl.c + 1])]; });
        var bS = blockOf(SA[1], ym); if (bS) out.sales = { target: num(row[bS.c]), actual: num(row[bS.c + 1]) };
        var cC = findCol(SA[1], /cumulative|kumulatif/i); if (cC >= 0) out.salesYtd = { target: num(row[cC]), actual: num(row[cC + 1]) };
      }
    }

    var SS = S['Summary by Site'] || S['Summary by Site '];
    if (!SS) Object.keys(S).forEach(function (k) { if (/^summary by site$/i.test(k.trim())) SS = S[k]; });
    if (SS) {
      var rw = storeRow(SS, kode, 4);
      if (rw) {
        out.mppTren = {};
        monthCols(SS[0], y).forEach(function (bl) {
          if (bl.ym > ym || !/index man power/i.test(str((SS[2] || [])[bl.c + 17]))) return;
          out.mppTren[bl.ym] = [num(rw[bl.c + 17]), num(rw[bl.c + 4])];
          if (bl.ym === ym) out.toko = { ach: num(rw[bl.c]), ratio: rw[bl.c + 1], cse: num(rw[bl.c + 2]), bs: num(rw[bl.c + 3]), upt: num(rw[bl.c + 4]),
            idxSales: num(rw[bl.c + 5]), idxRatio: num(rw[bl.c + 6]), idxCse: num(rw[bl.c + 7]), idxBs: num(rw[bl.c + 8]), idxUpt: num(rw[bl.c + 9]),
            bobot: num(rw[bl.c + 15]), tIdx: num(rw[bl.c + 16]), idx: num(rw[bl.c + 17]), achMpp: num(rw[bl.c + 18]) };
        });
      }
    }
    if (!out.toko) warn('Man Power: index toko bulan ' + ym + ' tidak ditemukan di Summary by Site');
    return out;
  };

  P.dash = function (S, ym, kode, warn) {
    var y = Number(ym.slice(0, 4)), out = {};
    var G = S['Growth'];
    if (G) {
      var r = storeRow(G, kode, 4);
      if (r) {
        out.growthTren = {};
        monthCols(G[1], y).forEach(function (bl) { if (bl.ym <= ym) out.growthTren[bl.ym] = [num(r[bl.c]), num(r[bl.c + 1]), num(r[bl.c + 2])]; });
        var b = blockOf(G[1], ym);
        if (b) out.growth = { ly: num(r[b.c]), actual: num(r[b.c + 1]), target: num(r[b.c + 2]), plan: num(r[b.c + 3]), growth: num(r[b.c + 4]) };
        var cc = findCol(G[1], /cumulative|kumulatif/i);
        if (cc >= 0) out.growthYtd = { ly: num(r[cc]), actual: num(r[cc + 1]), target: num(r[cc + 2]), growth: num(r[cc + 4]) };
      }
    }
    var B = S['BS_BTS'];
    if (B) {
      var rb = storeRow(B, kode, 4);
      if (rb) {
        out.bsTren = {};
        monthCols(B[1], y).forEach(function (bl) { if (bl.ym <= ym) out.bsTren[bl.ym] = [num(rb[bl.c]), num(rb[bl.c + 1])]; });
        var bb = blockOf(B[1], ym); if (bb) out.bs = { target: num(rb[bb.c]), actual: num(rb[bb.c + 1]), ach: num(rb[bb.c + 2]) };
      }
    }
    var R = S['SSR_EG'];
    if (R) {
      var rr = storeRow(R, kode, 4);
      if (rr) {
        var bR = blockOf(R[1], ym);
        if (bR && /target ssr/i.test(str((R[2] || [])[bR.c + 6]))) {
          var cat = {}; for (var i = 0; i < 6; i++) cat[str(R[2][bR.c + i])] = num(rr[bR.c + i]);
          out.ssr = { target: num(rr[bR.c + 6]), actual: num(rr[bR.c + 7]), ach: num(rr[bR.c + 8]), kategori: cat };
        }
      }
    }
    var SA = S['Sales % Ach'];
    if (SA) { var rs = storeRow(SA, kode, 4); var bs = rs && blockOf(SA[1], ym); if (bs) out.sales = { target: num(rs[bs.c]), actual: num(rs[bs.c + 1]) }; }
    if (!out.growth && !out.bs) warn('KPI Dashboard: data toko ' + kode + ' bulan ' + ym + ' tidak ditemukan');
    return out;
  };

  P.cashless = function (S, ym, kode, warn) {
    var K = S['KPI Transaction Cashless'], out = {};
    if (!K) { warn('Cashless: sheet KPI Transaction Cashless tidak ada'); return out; }
    var y = Number(ym.slice(0, 4)), r = storeRow(K, kode, 4);
    if (!r) { warn('Cashless: toko ' + kode + ' tidak ditemukan'); return out; }
    out.tren = {};
    monthCols(K[1], y).forEach(function (bl) { if (bl.ym <= ym) out.tren[bl.ym] = [num(r[bl.c]), num(r[bl.c + 1]), num(r[bl.c + 5])]; });
    var b = blockOf(K[1], ym);
    if (b) out.bulan = { cash: num(r[b.c]), cashless: num(r[b.c + 1]), total: num(r[b.c + 2]), pct: num(r[b.c + 4]), target: num(r[b.c + 5]), ach: num(r[b.c + 6]) };
    var cf = findCol(K[1], /^fy/i); if (cf >= 0) out.ytd = { cash: num(r[cf]), cashless: num(r[cf + 1]), pct: num(r[cf + 4]), target: num(r[cf + 5]), ach: num(r[cf + 6]) };
    if (!out.bulan) warn('Cashless: kolom bulan ' + ym + ' tidak ditemukan');
    return out;
  };

  P.omni = function (S, ym, kode, warn) {
    var R = S['Report ' + ym.slice(0, 4)], out = {};
    if (!R) { warn('Omnichannel: sheet Report ' + ym.slice(0, 4) + ' tidak ada'); return out; }
    var r = storeRow(R, kode, 4), b = blockOf(R[1], ym);
    if (!r || !b) { warn('Omnichannel: data toko/bulan tidak ditemukan'); return out; }
    function jenis(c) { return { target: num(r[c]), actual: num(r[c + 1]), ach: num(r[c + 4]) }; }
    out.bulan = { mp: num(r[b.c]), ea: jenis(b.c + 1), voucher: jenis(b.c + 6), tax: jenis(b.c + 11), easap: jenis(b.c + 16), target: num(r[b.c + 21]), actual: num(r[b.c + 22]), ach: num(r[b.c + 23]) };
    var cc = findCol(R[1], /cumulative|kumulatif/i);
    if (cc >= 0) out.ytd = { target: num(r[cc + 21]), actual: num(r[cc + 22]), ach: num(r[cc + 23]) };
    return out;
  };

  P.eac = function (S, ym, kode, warn) {
    var y = Number(ym.slice(0, 4)), out = {}, C = S['%Contribution EAC'], T = S['%Contribution Trx EAC'];
    if (C) {
      var r = storeRow(C, kode, 4);
      if (r) {
        out.tren = {};
        monthCols(C[1], y).forEach(function (bl) { if (bl.ym <= ym) out.tren[bl.ym] = [num(r[bl.c]), num(r[bl.c + 1]), num(r[bl.c + 2])]; });
        var b = blockOf(C[1], ym);
        if (b) out.bulan = { sales: num(r[b.c]), target: num(r[b.c + 1]), actual: num(r[b.c + 2]), ach: num(r[b.c + 4]) };
        var ca = findCol(C[1], /akumulasi|cumulative/i);
        if (ca >= 0) out.ytd = { sales: num(r[ca]), target: num(r[ca + 1]), actual: num(r[ca + 2]), ach: num(r[ca + 4]) };
      }
    }
    if (T) { var rt = storeRow(T, kode, 4), bt = rt && blockOf(T[1], ym); if (bt) out.trx = num(rt[bt.c + 2]); }
    if (!out.bulan) warn('EAC: data toko ' + kode + ' bulan ' + ym + ' tidak ditemukan');
    return out;
  };

  P.defect = function (S, ym, kode, warn) {
    var D = S['Defect Product Report'], out = {};
    if (!D) { warn('Defect: sheet Defect Product Report tidak ada'); return out; }
    var r = storeRow(D, kode, 4), b = blockOf(D[1], ym);
    if (!r || !b) { warn('Defect: data toko/bulan tidak ditemukan'); return out; }
    var lab = function (c) { return [2, 3, 4].map(function (i) { return str((D[i] || [])[c]); }).filter(Boolean).join(' / '); };
    out.bulan = {};
    for (var c = b.c; c < b.end; c++) {
      var L = lab(c).toUpperCase(), last = L.split(' / ').pop();
      if (/^EXDISPLAY$/.test(last)) out.bulan.exdisplay = num(r[c]);
      else if (/^TOTAL INTERNAL/.test(last)) out.bulan.internal = num(r[c]);
      else if (/^TOTAL EKSTERNAL/.test(last)) out.bulan.eksternal = num(r[c]);
      else if (/^ADJUSTMENT/.test(last)) out.bulan.adjustment = num(r[c]);
      else if (/^TOTAL DEFECT/.test(last)) out.bulan.total = num(r[c]);
      else if (/^TOTAL STOCK/.test(last)) out.bulan.stok = num(r[c]);
      else if (/^TARGET$/.test(last)) out.bulan.target = num(r[c]);
      else if (/^ACTUAL/.test(last)) out.bulan.actual = num(r[c]);
      else if (/^%\s*ACH/.test(last)) out.bulan.ach = num(r[c]);
      else if (/^%.*DEFECT INTERNAL/.test(last)) out.bulan.tambahPct = num(r[c]);
      else if (/DEFECT INTERNAL/.test(last)) out.bulan.tambah = num(r[c]);
    }
    return out;
  };

  P.rk = function (S, ym, kode, warn) {
    var out = { ra: [] }, R = S['Report By NIK'] || S['Report by NIK'], mon = MON_EN[Number(ym.slice(5)) - 1];
    if (R) {
      var hr = -1; for (var i = 0; i < 12; i++) if (/^employee no\.?$/i.test(str((R[i] || [])[1]))) { hr = i; break; }
      var H = R[hr] || [];
      if (hr < 0 || !/site id/i.test(str(H[25])) || !/month/i.test(str(H[38]))) warn('Retail Knowledge: format Report By NIK berubah');
      else R.slice(hr + 1).forEach(function (r) {
        if (!isStore(r[25], kode)) return;
        var m = str(r[38]).toUpperCase().slice(0, 3); if (m !== mon && MON_ALIAS[str(r[38]).toLowerCase()] !== Number(ym.slice(5))) return;
        function mat(c) { return { pre: num(r[c]), post: num(r[c + 1]), target: num(r[c + 3]), ach: num(r[c + 4]) }; }
        out.ra.push({ nik: str(r[1]).replace(/\.0$/, ''), nama: str(r[2]), jabatan: str(r[3]), pk: mat(7), sop: mat(12), vm: mat(17), ach: num(r[24]),
          hadir: [str(r[34]), str(r[35]), str(r[36])] });
      });
    }
    var SR = S['Summary Report'];
    if (SR) {
      var rw = storeRow(SR, kode, 4), b = rw && blockOf(SR[1], ym);
      if (b && /product knowledge/i.test(str((SR[3] || [])[b.c + 8]))) out.toko = { mp: num(rw[b.c]), pkHadir: num(rw[b.c + 1]), pkLulus: num(rw[b.c + 6]), pk: num(rw[b.c + 8]),
        sopLulus: num(rw[b.c + 15]), sop: num(rw[b.c + 17]), vmHadir: num(rw[b.c + 19]), vmLulus: num(rw[b.c + 24]), vm: num(rw[b.c + 26]), kehadiran: num(rw[b.c + 27]), ach: num(rw[b.c + 30]) };
    }
    if (!out.toko) warn('Retail Knowledge: ringkasan toko bulan ' + ym + ' tidak ditemukan');
    return out;
  };

  P.ess = function (S, ym, kode, warn) {
    var y = ym.slice(0, 4), mon = MON_EN[Number(ym.slice(5)) - 1], out = {};
    var names = Object.keys(S).filter(function (n) { return /^#kpi ess/i.test(n.trim()); });
    var nm = names.filter(function (n) { return n.toUpperCase().indexOf(mon) >= 0; })[0] || names[0];
    if (nm) {
      var W = S[nm], r = storeRow(W, kode, 4), H = W[2] || [];
      if (r) {
        var waves = [];
        H.forEach(function (h, c) { var m = str(h).match(/^Wave (I{1,3}) (\d{4})$/i); if (m && m[2] === y) waves.push({ wave: m[1].toUpperCase(), skor: num(r[c]) }); });
        var cT = findCol(H, new RegExp('^Target ' + y));
        var ada = waves.filter(function (w) { return w.skor != null; });
        out.ms = { target: cT >= 0 ? num(r[cT]) : 90, waves: waves, terakhir: ada.length ? ada[ada.length - 1] : null };
        var cI = findCol(W[1], /kpi index cse w-?2/i); if (cI < 0) cI = findCol(W[1], /kpi index cse/i);
        if (cI >= 0) out.cse = { target: num(r[cI]), actual: num(r[cI + 1]), kategori: str(r[cI + 2]) };
      }
    }
    var K = S['KPI ESS ' + mon];
    if (K) { var rk = storeRow(K, kode, 4); if (rk) out.lead = { rpT: num(rk[5]), rpA: num(rk[6]), obsT: num(rk[9]), obsA: num(rk[10]), target: num(rk[12]), actual: num(rk[13]), ach: num(rk[14]), kartu: str(rk[15]) }; }
    var KM = S['Kartu Motivasi'];
    if (KM) { var rm = storeRow(KM, kode, 4), cm = findCol(KM[1], new RegExp('^' + mon + '$', 'i')); if (rm && cm >= 0) out.kartu = str(rm[cm]); }
    // SKOR KPI FINAL ESS per bulan (sheet Raw Kartu Motivasi) — dipakai untuk baris ESS di form Sunfish
    var RK = S['Raw Kartu Motivasi'];
    if (RK) {
      var hr = -1; for (var i = 0; i < 15; i++) if (findCol(RK[i], /skor kpi final/i) >= 0) { hr = i; break; }
      if (hr >= 0) {
        var cS = findCol(RK[hr], /skor kpi final/i), cP = findCol(RK[hr], /^period$/i), cSite = findCol(RK[hr], /site/i), cKM = findCol(RK[hr], /kartu motivasi/i);
        out.finalTren = {};
        RK.slice(hr + 1).forEach(function (r) {
          if (!isStore(r[cSite], kode)) return;
          var mi = MON_EN.indexOf(str(r[cP]).toUpperCase().slice(0, 3)); if (mi < 0) return;
          var key = y + '-' + ('0' + (mi + 1)).slice(-2), sk = num(r[cS]);
          if (sk == null) return;
          out.finalTren[key] = sk;
          if (key === ym) out.final = { skor: sk, kartu: str(r[cKM]) };
        });
      }
    }
    var V = S['Visit HOB'];
    if (V) {
      var hv = V[0] || [], cK = findCol(hv, /store code/i);
      V.slice(1).forEach(function (r) {
        if (!isStore(r[cK], kode)) return;
        out.visit = { status: str(r[findCol(hv, /status visit/i)]), sl: str(r[findCol(hv, /nama store leader/i)]), skor: num(r[findCol(hv, /skor tes lisan/i)]),
          kategori: str(r[findCol(hv, /kategori tes lisan/i)]), skenario: num(r[findCol(hv, /skor tes skenario/i)]), akar: str(r[findCol(hv, /kesimpulan/i)]), catatan: str(r[findCol(hv, /catatan observer/i)]) };
      });
    }
    if (!out.ms) warn('ESS: skor Mystery Shopping toko ' + kode + ' tidak ditemukan');
    return out;
  };

  P.culture = function (S, ym, kode, warn) {
    var out = { sga: {} }, m = Number(ym.slice(5)), y = Number(ym.slice(0, 4));
    var T = S['SITE (2)'] || S['SITE'];
    if (T) {
      var r = storeRow(T, kode, 3), b = blockOf(T[2], ym);
      if (r && b && /idp/i.test(str((T[3] || [])[b.c + 3]))) out.toko = { monthly: [num(r[b.c]), num(r[b.c + 1]), num(r[b.c + 2])], idp: [num(r[b.c + 3]), num(r[b.c + 4]), num(r[b.c + 5])], sga: [num(r[b.c + 6]), num(r[b.c + 7]), num(r[b.c + 8])] };
    }
    ['List SGA', 'List IDP'].forEach(function (nm) {
      var L = S[nm]; if (!L) return;
      var cm = -1; (L[2] || []).forEach(function (h, c) { var mm = cellMonth(h, y); if (mm && mm.m === m && cm < 0) cm = c; });
      if (cm < 0) return;
      L.slice(3).forEach(function (r) {
        if (!new RegExp('^' + kode + '\\b').test(str(r[7]))) return;
        out.sga[str(r[0]).replace(/\.0$/, '')] = Object.assign(out.sga[str(r[0]).replace(/\.0$/, '')] || { nama: str(r[1]), jabatan: str(r[2]) }, nm === 'List SGA' ? { sga: num(r[cm]) } : { idp: num(r[cm]) });
      });
    });
    if (!out.toko) warn('Index Culture: data toko bulan ' + ym + ' tidak ditemukan');
    return out;
  };

  P.site = function (S, ym, kode, warn) {
    var out = { tren: {} };
    Object.keys(S).forEach(function (nm) {
      var mt = nm.trim().match(/^TS_TTS ([A-Z]{3})'(\d{2})$/i); if (!mt) return;
      var mi = MON_EN.indexOf(mt[1].toUpperCase()); if (mi < 0) return;
      var key = '20' + mt[2] + '-' + ('0' + (mi + 1)).slice(-2); if (key > ym) return;
      var T = S[nm], H = T[2] || [], r = storeRow(T, kode, 4); if (!r) return;
      var col = function (re) { return findCol(H, re); };
      var o = { sales: num(r[col(/^sales achievement$/i)]), profit: num(r[col(/^profitability$/i)]), cost: num(r[col(/^direct cost$/i)]), prod: num(r[col(/^productivity$/i)]),
        growth: num(r[col(/^sales growth$/i)]), bsbts: num(r[col(/^bs bts$/i)]), retail: num(r[col(/^retail index$/i)]), total: num(r[col(/^total index$/i)]), target: num(r[col(/^target index$/i)]),
        ach: num(r[col(/^%ach$/i)]), kategori: str(r[col(/^sangat sehat$/i)]) };
      out.tren[key] = o;
      if (key === ym) out.bulan = o;
    });
    if (!out.bulan) warn('Site Performance: sheet TS_TTS bulan ' + ym + ' tidak ditemukan');
    return out;
  };

  function ymPrev(ym) { var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5)) - 1; if (m < 1) { m = 12; y--; } return y + '-' + ('0' + m).slice(-2); }

  /** Tebak bulan data terakhir dari isi file (dipakai bila nama file tidak memuat bulan). */
  function tahunDari(m) { var d = new Date(), y = d.getFullYear(); return m > d.getMonth() + 1 ? y - 1 : y; }
  function adaAngka(row, a, b) { for (var c = a; c < Math.min(b, row.length); c++) { var v = num(row[c]); if (v != null && v !== 0) return true; } return false; }
  /** Blok bulan terakhir (judul berupa tanggal/nama bulan) yang berisi angka untuk toko ini. */
  function bulanTerakhir(hdr, row, offs) {
    if (!hdr || !row) return null;
    var best = null;
    hdr.forEach(function (v, c) {
      var mm = cellMonth(v, null); if (!mm) return;
      var ada = offs.some(function (o) { var x = num(row[c + o]); return x != null && x !== 0; });
      if (ada) { var ym = (mm.y || tahunDari(mm.m)) + '-' + ('0' + mm.m).slice(-2); if (!best || ym > best) best = ym; }
    });
    return best;
  }
  function deteksiBulan(id, S, kode) {
    var sr = function (n, i, offs) { var A = S[n]; return A ? bulanTerakhir(A[i], storeRow(A, kode, 4), offs) : null; };
    if (id === 'mpp') { var R = S['Report by NIK']; if (!R) return null; var best = null;
      (R[1] || []).forEach(function (v, c) { var mm = cellMonth(v, null); if (!mm) return;
        var ada = R.slice(3).some(function (r) { return isStore(r[c], kode) && num(r[c + 7]); });
        if (ada) { var ym = (mm.y || tahunDari(mm.m)) + '-' + ('0' + mm.m).slice(-2); if (!best || ym > best) best = ym; } });
      return best; }
    if (id === 'dash') return sr('BS_BTS', 1, [1]) || sr('Growth', 1, [1]);  // kolom aktual
    if (id === 'cashless') return sr('KPI Transaction Cashless', 1, [0, 1]);
    if (id === 'omni') { var rn = Object.keys(S).filter(function (n) { return /^report 20\d{2}$/i.test(n.trim()); }).sort().pop(); return rn ? sr(rn, 1, [2, 7, 12, 17]) : null; }
    if (id === 'eac') return sr('%Contribution EAC', 1, [0, 2]);
    if (id === 'defect') { var D = S['Defect Product Report']; if (!D) return null; var rd = storeRow(D, kode, 4), bd = null;
      if (rd) (D[1] || []).forEach(function (v, c) { var mm = cellMonth(v, null); if (!mm) return;
        for (var k = c; k < c + 40; k++) { if (/^TOTAL STOCK/i.test(str((D[4] || [])[k]) || str((D[3] || [])[k]) || str((D[2] || [])[k]))) { if (num(rd[k])) { var ym = (mm.y || tahunDari(mm.m)) + '-' + ('0' + mm.m).slice(-2); if (!bd || ym > bd) bd = ym; } break; } } });
      return bd; }
    if (id === 'rk') return sr('Summary Report', 1, [1]);
    if (id === 'ess') { var e = Object.keys(S).map(function (n) { var m = n.trim().match(/^KPI ESS ([A-Z]{3})$/i); return m ? MON_EN.indexOf(m[1].toUpperCase()) + 1 : 0; }).filter(Boolean);
      if (!e.length) return null; var mx = Math.max.apply(null, e); return tahunDari(mx) + '-' + ('0' + mx).slice(-2); }
    if (id === 'culture') { var T = S['SITE (2)'] || S['SITE']; if (!T) return null; var r = storeRow(T, kode, 3), best2 = null;
      if (r) (T[2] || []).forEach(function (v, c) { var mm = cellMonth(v, null); if (mm && num(r[c + 1]) != null && String(r[c + 1]) !== '') { var ym = (mm.y || tahunDari(mm.m)) + '-' + ('0' + mm.m).slice(-2); if (!best2 || ym > best2) best2 = ym; } });
      return best2; }
    if (id === 'site') { var ks = Object.keys(S).map(function (n) { var m = n.trim().match(/^TS_TTS ([A-Z]{3})'(\d{2})$/i); return m ? '20' + m[2] + '-' + ('0' + (MON_EN.indexOf(m[1].toUpperCase()) + 1)).slice(-2) : null; }).filter(Boolean).sort(); return ks.pop() || null; }
    return null;
  }

  /** Baca satu file (ArrayBuffer) → { id, bulan, data, warn[] }. */
  function bacaFile(XLSX, nama, buf, kode, bulanPaksa) {
    var names = XLSX.read(buf, { type: 'array', bookSheets: true }).SheetNames || [];
    var f = kenaliIsi(names) || kenali(nama);
    if (!f) throw new Error('Isi file tidak dikenali sebagai salah satu dari 10 file KPI');
    var perlu = sheetsPerlu(f.id, names, bulanPaksa || '2000-01');
    if (!perlu.length) throw new Error(f.label + ': sheet yang dibutuhkan tidak ada');
    var wb = XLSX.read(buf, { type: 'array', sheets: perlu, cellDates: false, cellFormula: false, cellHTML: false, cellText: false });
    var S = {};
    perlu.forEach(function (n) {
      var ws = wb.Sheets[n]; if (!ws || !ws['!ref']) return;
      // mulai dari A1 supaya nomor baris/kolom sama dengan di Excel walau sel awal kosong
      var rg = XLSX.utils.decode_range(ws['!ref']); rg.s.r = 0; rg.s.c = 0; ws['!ref'] = XLSX.utils.encode_range(rg);
      S[n] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true });
    });
    // kunci tanpa spasi di ujung juga tersedia
    Object.keys(S).forEach(function (n) { if (n.trim() !== n && !S[n.trim()]) S[n.trim()] = S[n]; });
    var terdeteksi = null; try { terdeteksi = deteksiBulan(f.id, S, String(kode)); } catch (e) { terdeteksi = null; }
    var ym = bulanPaksa || bulanDariNama(nama) || terdeteksi;
    if (!ym) throw new Error(f.label + ': bulan data tidak terbaca, pilih bulan di atas lalu unggah ulang');
    var warn = [];
    var data = P[f.id](S, ym, String(kode), function (w) { warn.push(w); });
    return { id: f.id, label: f.label, bulan: ym, terdeteksi: terdeteksi, data: data, warn: warn };
  }

  /* ---------- hitung isian form IPM & ringkasan ---------- */
  var ACH_MAX = 1.1; // Sunfish membatasi ACH 110%
  function ach(t, a) { return t ? a / t : null; }
  function hitungIpm(d) {
    var rows = IPM_KPI.map(function (k) { return { id: k.id, nama: k.nama, sumber: k.sumber, bobot: k.bobot, target: null, real: null, ach: null, catatan: '' }; });
    var R = {}; rows.forEach(function (r) { R[r.id] = r; });
    var mt = d.mpp && d.mpp.toko;
    if (mt) { R.mpp.target = 3.5; R.mpp.real = round(mt.idx, 2); R.mpp.catatan = 'Index Man Power toko (Summary by Site).'; }
    var ef = d.ess && d.ess.final, ms = d.ess && d.ess.ms;
    if (ef) { R.ess.target = 100; R.ess.real = round(ef.skor * 100, 2); R.ess.catatan = 'Skor KPI final ESS bulan ini (Raw Kartu Motivasi)' + (ef.kartu ? ' · kartu motivasi: ' + ef.kartu : '') + '.'; }
    else if (ms && ms.terakhir) { R.ess.target = ms.target || 90; R.ess.real = round(ms.terakhir.skor, 1); R.ess.catatan = 'Skor final belum ada — sementara memakai skor Mystery Shopping Wave ' + ms.terakhir.wave + '.'; }
    var eb = d.eac && d.eac.bulan;
    if (eb) { R.eac.target = eb.target; R.eac.real = Math.round(eb.actual); R.eac.rp = true; R.eac.catatan = 'Sales member EAC (Rp).'; }
    var cb = d.cashless && d.cashless.bulan;
    if (cb) { R.cashless.target = round(cb.target * 100, 1); R.cashless.real = round(cb.pct * 100, 1); R.cashless.catatan = cb.cashless + ' trx cashless dari ' + cb.total + ' trx.'; }
    var rt = d.rk && d.rk.toko;
    if (rt) { R.rk.target = 95; R.rk.real = round(rt.ach * 100, 1); R.rk.catatan = '% Achievement PK, SOP Day & VM toko.'; }
    var db = d.defect && d.defect.bulan;
    if (db && db.ach != null) {
      R.defect.target = 100; R.defect.real = round(db.ach * 100, 2);
      R.defect.catatan = '% ACH dari Defect Product Report (seperti isian September). Penambahan defect internal ' + (db.tambah || 0) + ' pcs dari ' + (db.stok || 0) + ' stok.';
    }
    // ACH seperti dihitung Sunfish: realisasi ÷ target, maksimal 110%.
    rows.forEach(function (r) {
      if (r.target == null || r.real == null) return;
      r.achAsli = ach(r.target, r.real);
      r.ach = r.achAsli == null ? null : Math.min(ACH_MAX, r.achAsli);
      r.weighted = r.ach != null ? r.ach * r.bobot : null;
      r.achRep = r.ach; r.weightedRep = r.weighted; r.beda = false;
    });
    var tot = rows.reduce(function (s, r) { return s + (r.weighted || 0); }, 0), totRep = tot;
    var lengkap = rows.every(function (r) { return r.ach != null; });
    return { rows: rows, total: tot, totalReport: totRep, beda: rows.some(function (r) { return r.beda; }), lengkap: lengkap };
  }

  /** Saran teks PICA otomatis dari angka bulan itu. */
  function saranPica(d) {
    var I = hitungIpm(d), P = {}, f = function (v, k) { return v == null ? '-' : (Math.round(v * Math.pow(10, k || 0)) / Math.pow(10, k || 0)).toLocaleString('id-ID'); };
    var rp = function (v) { return 'Rp' + f(v); };
    I.rows.forEach(function (r) {
      var a = r.achRep != null ? r.achRep : r.ach;
      if (a == null || a >= 1) return;
      var p = { problem: '', aksi: '', indikator: '' };
      if (r.id === 'mpp') {
        var ra = (d.mpp && d.mpp.ra) || [], lemah = [];
        var ma = ra.map(function (x) { return x.ach; }).filter(function (x) { return x != null; }), mu = ra.map(function (x) { return x.aUpt; }).filter(function (x) { return x != null; });
        if (ma.length) lemah.push('sales RA ' + f(Math.min.apply(null, ma) * 100) + '–' + f(Math.max.apply(null, ma) * 100) + '% target');
        if (mu.length) lemah.push('UPT RA ' + f(Math.min.apply(null, mu), 2) + '–' + f(Math.max.apply(null, mu), 2) + ' dari target 2,00');
        var t = d.mpp.toko || {};
        if (!(typeof t.ratio === 'number')) lemah.push('ratio kehilangan barang tidak tertagih (tidak ada STO)');
        p.problem = 'Index ' + f(r.real, 2) + ' dari target 3,50 (' + f(r.real / 3.5 * 100, 1) + '%). ' + (lemah.length ? lemah.join('; ') + '.' : '');
        p.aksi = 'Target harian per RA dibahas tiap briefing shift; wajib tawarkan 1 produk add-on di setiap transaksi; pantau UPT per RA harian; jadwalkan STO/blind count agar ratio kehilangan tertagih.';
        p.indikator = 'UPT per RA ≥ 1,70 dan sales RA ≥ 85% target bulan depan; index MPP menuju 3,50.';
      } else if (r.id === 'ess') {
        var v = d.ess && d.ess.visit;
        var msx = d.ess && d.ess.ms && d.ess.ms.terakhir;
        p.problem = (d.ess && d.ess.final ? 'Skor KPI final ESS ' + f(r.real, 2) + '% dari target 100%.' : 'Skor Mystery Shopping ' + f(r.real, 1) + ' dari target ' + f(r.target) + '.') + (msx && d.ess.final ? ' Mystery Shopping Wave ' + msx.wave + ': ' + f(msx.skor, 1) + '.' : '') + (v && v.catatan ? ' Catatan HoB: ' + v.catatan + '.' : '');
        p.aksi = 'Coaching on-floor setelah RA handling customer; logbook ESS mingguan per RA; roleplay customer journey (greeting, garansi, salam penutup).';
        p.indikator = 'Logbook 4x per RA per bulan; skor KPI ESS ≥ 100% dan Mystery Shopping berikutnya ≥ 90.';
      } else if (r.id === 'eac') {
        p.problem = 'Sales member EAC ' + rp(r.real) + ' dari target ' + rp(r.target) + ' (' + f(r.ach * 100, 1) + '%)' + (d.eac.trx ? ', ' + f(d.eac.trx) + ' trx member' : '') + '.';
        p.aksi = 'Tanyakan keanggotaan EAC di setiap transaksi; daftarkan non-member di kasir; broadcast WA promo ke member.';
        p.indikator = 'Achievement EAC ≥ 100% bulan depan.';
      } else if (r.id === 'cashless') {
        var c = d.cashless.bulan;
        p.problem = 'Cashless ' + f(r.real, 1) + '% dari target ' + f(r.target, 1) + '%; ' + f(c.cash) + ' trx masih tunai dari ' + f(c.total) + ' trx.';
        p.aksi = 'Kasir menawarkan QRIS/debit lebih dulu; informasikan promo bank; cek EDC & QRIS aktif setiap opening.';
        p.indikator = 'Transaksi cashless ≥ ' + f(r.target, 1) + '%.';
      } else if (r.id === 'rk') {
        p.problem = 'Achievement Retail Knowledge ' + f(r.real, 1) + '% dari target 95%.';
        p.aksi = 'Remedial & pendampingan materi PK/SOP/VM untuk RA yang post-test di bawah 90; pastikan semua hadir.';
        p.indikator = 'Semua RA post-test ≥ 90 dan hadir di semua sesi.';
      } else if (r.id === 'defect') {
        var dd = d.defect.bulan;
        p.problem = 'Penambahan defect internal ' + f(dd.tambah) + ' pcs (' + f(dd.tambahPct * 100, 2) + '% dari stok); total defect ' + f(dd.total) + ' pcs' + (dd.exdisplay ? ', ' + f(dd.exdisplay) + ' ex-display' : '') + '.';
        p.aksi = 'Rotasi barang display rutin; cek kondisi display mingguan; simpan barang sesuai SOP; segera ajukan retur/repair barang ex-display.';
        p.indikator = 'Tidak ada penambahan defect internal bulan depan.';
      }
      P[r.id] = p;
    });
    return P;
  }

  var API = { FILES: FILES, IPM_KPI: IPM_KPI, kenali: kenali, kenaliIsi: kenaliIsi, bulanDariNama: bulanDariNama, bacaFile: bacaFile, hitungIpm: hitungIpm, saranPica: saranPica, MON_EN: MON_EN };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.IPM = API;
})(typeof window !== 'undefined' ? window : this);
