/* Basecamp 2299 — Jadwal Blind Counting.
 * Membaca file export blind counting dari WMS (kolom: Date, MC Lvl 4, MC4 Name, MC Lvl 2, MC2 Name,
 * Quantity, Blind Counting ID, NIK), lalu membagi tugas ke RA sesuai jadwal shift:
 *  - RA yang OFF / cuti di tanggal itu tidak diberi tugas
 *  - satu RA maksimal satu tugas per hari (kalau RA yang masuk kurang, baru boleh dobel)
 *  - jumlah tugas dan total qty tiap RA dibuat serata mungkin
 * Dipakai oleh app.js (window.BC) dan bisa diuji di Node (module.exports). */
(function (root) {
  'use strict';

  var KERJA = { PD: 1, SB: 1, MD: 1, MC: 1, SC: 1, NS: 1, PC: 1 };

  function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function pad(n) { return ('0' + n).slice(-2); }
  function serialIso(n) { var d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  /** Tanggal sel → yyyy-MM-dd. Export WMS memakai teks dd/MM/yyyy. */
  function isoOf(v) {
    if (v instanceof Date) return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
    if (typeof v === 'number' && v > 30000 && v < 80000) return serialIso(v);
    var s = str(v), m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if (m) return m[3] + '-' + pad(Number(m[2])) + '-' + pad(Number(m[1]));
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[0] : '';
  }
  function tglWms(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }

  /** aoa (sheet_to_json header:1, raw:true) → { header, kol, tugas[] } atau melempar Error. */
  function bacaExport(aoa) {
    var hi = -1, kol = null;
    for (var r = 0; r < Math.min(10, aoa.length); r++) {
      var h = (aoa[r] || []).map(function (x) { return str(x).toLowerCase(); });
      var c = {
        tgl: h.indexOf('date'), mc4: h.indexOf('mc lvl 4'), nm4: h.indexOf('mc4 name'), mc2: h.indexOf('mc lvl 2'),
        nm2: h.indexOf('mc2 name'), qty: h.indexOf('quantity'), id: h.indexOf('blind counting id'), nik: h.indexOf('nik')
      };
      if (c.tgl >= 0 && c.id >= 0 && c.nik >= 0) { hi = r; kol = c; break; }
    }
    if (hi < 0) throw new Error('Ini bukan file export blind counting (kolom Date, Blind Counting ID dan NIK tidak ditemukan)');
    var tugas = [];
    for (var i = hi + 1; i < aoa.length; i++) {
      var row = aoa[i] || [], id = str(row[kol.id]);
      if (!id) continue;
      var t = isoOf(row[kol.tgl]);
      if (!t) throw new Error('Tanggal baris ' + (i + 1) + ' tidak terbaca: ' + str(row[kol.tgl]));
      tugas.push({
        no: tugas.length, tgl: t, mc4: str(row[kol.mc4]), nama4: str(row[kol.nm4]), mc2: kol.mc2 >= 0 ? str(row[kol.mc2]) : '',
        nama2: kol.nm2 >= 0 ? str(row[kol.nm2]) : '', qty: Number(row[kol.qty]) || 0, id: id, nik: str(row[kol.nik])
      });
    }
    if (!tugas.length) throw new Error('File tidak berisi tugas blind counting');
    var bulan = tugas[0].tgl.slice(0, 7);
    if (tugas.some(function (x) { return x.tgl.slice(0, 7) !== bulan; })) throw new Error('File berisi lebih dari satu bulan');
    return { header: (aoa[hi] || []).map(str), bulan: bulan, tugas: tugas };
  }

  /** Bisa bertugas? shift[tgl] tidak ada = jadwal belum ada (dianggap bisa, ditandai). */
  function bisa(shiftTgl, nama) {
    if (!shiftTgl) return true;
    return !!KERJA[str(shiftTgl[nama]).toUpperCase()];
  }

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  /**
   * Bagi tugas.
   * o: { tugas[], peserta: [{nama, nik}], shift: {tgl: {nama: kode}}, kunci: {id: nama}, seed }
   * Hasil: { nama: {id: nama}, rekap: [{nama, nik, tugas, qty}], catatan: [{tgl, pesan, level}] }
   */
  function bagi(o) {
    var P = o.peserta.map(function (p) { return p.nama; }), N = P.length;
    if (!N) throw new Error('Belum ada RA peserta blind counting');
    var kunci = o.kunci || {}, shift = o.shift || {};
    var hari = {}, urut = [];
    o.tugas.forEach(function (t) { if (!hari[t.tgl]) { hari[t.tgl] = []; urut.push(t.tgl); } hari[t.tgl].push(t); });
    var catatan = [];
    // pilihan per hari: semua cara membagi tugas hari itu ke RA yang masuk
    var opsi = {};
    urut.forEach(function (d) {
      var ts = hari[d], av = [];
      P.forEach(function (n, i) { if (bisa(shift[d], n)) av.push(i); });
      if (!shift[d]) catatan.push({ tgl: d, level: 'warn', pesan: 'Jadwal shift belum ada — semua RA dianggap masuk' });
      if (!av.length) { av = P.map(function (_, i) { return i; }); catatan.push({ tgl: d, level: 'bad', pesan: 'Tidak ada RA yang masuk — tugas tetap dibagi, cek manual' }); }
      else if (av.length < ts.length) catatan.push({ tgl: d, level: 'warn', pesan: 'RA yang masuk (' + av.length + ') lebih sedikit dari tugas (' + ts.length + ') — ada yang dapat 2 tugas' });
      var list = [];
      (function rek(k, cur) {
        if (list.length > 4000) return;
        if (k === ts.length) { list.push(cur.slice()); return; }
        var kn = kunci[ts[k].id];
        var cand = kn != null && P.indexOf(kn) >= 0 ? [P.indexOf(kn)] : av;
        cand.forEach(function (p) { cur.push(p); rek(k + 1, cur); cur.pop(); });
      })(0, []);
      opsi[d] = list.map(function (a) {
        var dobel = 0, seen = {};
        a.forEach(function (p) { if (seen[p]) dobel++; seen[p] = 1; });
        return { a: a, dobel: dobel };
      });
      var minD = Math.min.apply(null, opsi[d].map(function (x) { return x.dobel; }));
      opsi[d] = opsi[d].filter(function (x) { return x.dobel === minD; });
    });

    function biaya(pilih) {
      var c = [], q = [];
      for (var i = 0; i < N; i++) { c[i] = 0; q[i] = 0; }
      urut.forEach(function (d) { var a = opsi[d][pilih[d]].a; a.forEach(function (p, k) { c[p]++; q[p] += hari[d][k].qty; }); });
      return (Math.max.apply(null, c) - Math.min.apply(null, c)) * 1000 + (Math.max.apply(null, q) - Math.min.apply(null, q));
    }
    var R = rng(o.seed || 7), best = null;
    for (var ul = 0; ul < 40; ul++) {
      var pilih = {};
      urut.forEach(function (d) { pilih[d] = Math.floor(R() * opsi[d].length); });
      var cur = biaya(pilih), maju = true;
      while (maju) {
        maju = false;
        for (var j = 0; j < urut.length; j++) {
          var d = urut[j], asal = pilih[d];
          for (var k = 0; k < opsi[d].length; k++) {
            if (k === pilih[d]) continue;
            var lama = pilih[d]; pilih[d] = k;
            var b = biaya(pilih);
            if (b < cur) { cur = b; maju = true; } else pilih[d] = lama;
          }
          if (pilih[d] !== asal) maju = true;
        }
      }
      if (!best || cur < best.c) best = { c: cur, p: Object.assign({}, pilih) };
      if (best.c <= 1) break;
    }
    var hasil = {};
    urut.forEach(function (d) { opsi[d][best.p[d]].a.forEach(function (p, k) { hasil[hari[d][k].id] = P[p]; }); });
    return { nama: hasil, rekap: rekap(o.tugas, o.peserta, hasil), catatan: catatan };
  }

  function rekap(tugas, peserta, nama) {
    var by = {};
    peserta.forEach(function (p) { by[p.nama] = { nama: p.nama, nik: p.nik, tugas: 0, qty: 0, terbesar: null }; });
    tugas.forEach(function (t) {
      var r = by[nama[t.id]]; if (!r) return;
      r.tugas++; r.qty += t.qty;
      if (!r.terbesar || t.qty > r.terbesar.qty) r.terbesar = t;
    });
    return peserta.map(function (p) { return by[p.nama]; });
  }

  /** Masalah pada pembagian (setelah diubah manual): OFF/cuti, dobel di satu hari, belum ada petugas. */
  function periksa(tugas, shift, nama) {
    var out = {}, per = {};
    tugas.forEach(function (t) {
      var n = nama[t.id];
      if (!n) { out[t.id] = 'Belum ada petugas'; return; }
      var s = shift[t.tgl];
      if (s && !KERJA[str(s[n]).toUpperCase()]) out[t.id] = n.split(' ')[0] + ' ' + (str(s[n]) || 'tidak ada di jadwal') + ' di tanggal ini';
      var k = t.tgl + '|' + n;
      if (per[k]) { out[t.id] = (out[t.id] ? out[t.id] + ' · ' : '') + 'Dapat 2 tugas di hari yang sama'; out[per[k]] = out[per[k]] || 'Dapat 2 tugas di hari yang sama'; }
      else per[k] = t.id;
    });
    return out;
  }

  var api = { bacaExport: bacaExport, bagi: bagi, rekap: rekap, periksa: periksa, isoOf: isoOf, tglWms: tglWms, KERJA: KERJA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BC = api;
})(this);
