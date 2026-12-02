/* Basecamp 2299 — kompres & gabung video di HP sebelum diunggah.
 * Memakai WebCodecs (chip video HP): video diturunkan ke 720p H.264, suara AAC disalin apa adanya (tanpa proses ulang).
 * Beberapa video yang dipilih sekaligus disambung jadi satu file MP4.
 * Bila browser/HP tidak mendukung, Kompres.dukung() = false atau kompres() melempar galat → pemanggil mengunggah file asli.
 * Pustaka: mp4box.js (BSD-3) untuk membaca MP4/MOV, mp4-muxer (MIT) untuk menulis MP4 — disalin di assets/vendor. */
(function () {
  'use strict';
  var BASE = (document.currentScript && document.currentScript.src || '').replace(/[^/]*$/, '');
  var LIB = { box: BASE + 'vendor/mp4box.all.min.js?v=0.5.2', mux: BASE + 'vendor/mp4-muxer.js?v=5.2.2' };
  var FPS = 30, LONG = 1280, SHORT = 720, BITRATE = 1500000, BITRATE_MIN = 350000;
  // Power Automate (Google Drive) hanya bisa menyalin file ≤ 50 MB ke folder Pak Fany → hasil dibidik ≤ 45 MB
  var TARGET_BYTES = 45 * 1048576;

  function muat(src) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = function () { no(new Error('Gagal memuat ' + src)); };
      document.head.appendChild(s);
    });
  }
  function siapLib() {
    return (window.MP4Box ? Promise.resolve() : muat(LIB.box)).then(function () { return window.Mp4Muxer ? null : muat(LIB.mux); });
  }
  function tidur(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function galat(pesan, kode) { var e = new Error(pesan); e.kode = kode || 'kompres'; return e; }

  function dukung() {
    return typeof window.VideoEncoder === 'function' && typeof window.VideoDecoder === 'function' &&
      typeof window.VideoFrame === 'function' && typeof window.EncodedVideoChunk === 'function' && window.isSecureContext;
  }

  /* ---------- membaca MP4/MOV: cari kotak moov tanpa memuat seluruh file ---------- */
  function baca(file, a, b) { return file.slice(a, b).arrayBuffer(); }
  function u32(dv, o) { return dv.getUint32(o); }
  function kotakAtas(file) {
    var out = [], pos = 0;
    function lanjut() {
      if (pos >= file.size || out.length > 64) return Promise.resolve(out);
      return baca(file, pos, Math.min(file.size, pos + 16)).then(function (buf) {
        if (buf.byteLength < 8) return out;
        var dv = new DataView(buf), size = u32(dv, 0), type = String.fromCharCode(dv.getUint8(4), dv.getUint8(5), dv.getUint8(6), dv.getUint8(7));
        if (size === 1) size = u32(dv, 8) * 4294967296 + u32(dv, 12);
        else if (size === 0) size = file.size - pos;
        if (size < 8) return out;
        out.push({ type: type, start: pos, size: size });
        pos += size;
        return lanjut();
      });
    }
    return lanjut();
  }
  function rotasi(tkhd) {
    var m = tkhd && tkhd.matrix;
    if (!m) return 0;
    var a = m[0] / 65536, b = m[1] / 65536;
    var deg = Math.round(Math.atan2(b, a) * 180 / Math.PI);
    return ((deg % 360) + 360) % 360;
  }
  function deskripsi(entry) {
    var box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
    if (!box) return undefined;
    var ds = new window.DataStream(undefined, 0, window.DataStream.BIG_ENDIAN);
    box.write(ds);
    return new Uint8Array(ds.buffer, 8);
  }
  function dsiAudio(entry) {
    try { return new Uint8Array(entry.esds.esd.descs[0].descs[0].data); } catch (e) { return null; }
  }
  /** Cadangan untuk .mov (QuickTime menaruh esds di dalam kotak 'wave'): cari esds langsung di bytes moov. */
  function dsiDariMoov(buf) {
    var a = new Uint8Array(buf);
    for (var i = 4; i + 4 < a.length; i++) {
      if (a[i] !== 0x65 || a[i + 1] !== 0x73 || a[i + 2] !== 0x64 || a[i + 3] !== 0x73) continue; // 'esds'
      var p = i + 8; // lewati versi/flags
      var len = function () { var n = 0, b, k = 0; do { b = a[p++]; n = (n << 7) | (b & 0x7f); } while ((b & 0x80) && ++k < 4); return n; };
      if (a[p++] !== 0x03) continue; len(); p += 2; var fl = a[p++];
      if (fl & 0x80) p += 2; if (fl & 0x40) p += 1 + a[p]; if (fl & 0x20) p += 2;
      if (a[p++] !== 0x04) continue; len(); p += 13;
      if (a[p++] !== 0x05) continue; var n = len();
      if (n > 0 && n < 64 && p + n <= a.length) return a.slice(p, p + n);
    }
    return null;
  }
  function urai(file) {
    return kotakAtas(file).then(function (boxes) {
      var moov = boxes.filter(function (b) { return b.type === 'moov'; })[0];
      if (!moov) throw galat('Struktur video tidak terbaca', 'format');
      if (moov.size > 64 * 1048576) throw galat('Indeks video terlalu besar', 'format');
      var ftyp = boxes.filter(function (b) { return b.type === 'ftyp'; })[0];
      return Promise.all([ftyp ? baca(file, ftyp.start, ftyp.start + ftyp.size) : null, baca(file, moov.start, moov.start + moov.size)]).then(function (bufs) {
        var mp4 = window.MP4Box.createFile(), info = null;
        mp4.onReady = function (i) { info = i; };
        mp4.onError = function () {};
        if (bufs[0]) { bufs[0].fileStart = ftyp.start; mp4.appendBuffer(bufs[0]); }
        bufs[1].fileStart = moov.start; mp4.appendBuffer(bufs[1]);
        mp4.flush();
        if (!info) throw galat('Info video tidak terbaca', 'format');
        var vi = info.videoTracks[0];
        if (!vi) throw galat('Tidak ada gambar di file ini', 'format');
        var vt = mp4.getTrackById(vi.id), ve = vt.mdia.minf.stbl.stsd.entries[0];
        var r = {
          nama: file.name, size: file.size,
          video: { codec: vi.codec, w: vi.video.width, h: vi.video.height, rot: rotasi(vt.tkhd), desc: deskripsi(ve), ts: vi.timescale, samples: vt.samples },
          audio: null
        };
        var ai = info.audioTracks[0];
        if (ai) {
          var at = mp4.getTrackById(ai.id), ae = at.mdia.minf.stbl.stsd.entries[0];
          var dsi = dsiAudio(ae) || (/^mp4a/.test(ai.codec) ? dsiDariMoov(bufs[1]) : null);
          var codec = ai.codec;
          if (dsi && (codec === 'mp4a' || codec === 'mp4a.40')) codec = 'mp4a.40.' + (dsi[0] >> 3);
          r.audio = { codec: codec, rate: ai.audio.sample_rate, ch: ai.audio.channel_count, dsi: dsi, ts: ai.timescale, samples: at.samples };
        }
        if (!r.video.samples || !r.video.samples.length) throw galat('Video kosong', 'format');
        return r;
      });
    });
  }
  function rentang(samples, mulai) { // { start, end } dalam satuan detik, dihitung dari sampel paling awal
    var s0 = Infinity, s1 = 0;
    samples.forEach(function (s) { s0 = Math.min(s0, s.cts); s1 = Math.max(s1, s.cts + s.duration); });
    return { awal: s0, durasi: s1 - s0 };
  }
  /** Baca data sampel berkelompok (satu baca untuk banyak sampel yang berdekatan). */
  function bacaSampel(file, list, cb) {
    var i = 0;
    function berikut() {
      if (i >= list.length) return Promise.resolve();
      var a = list[i].offset, b = a, j = i;
      while (j < list.length && j - i < 48 && list[j].offset + list[j].size - a < 6 * 1048576 && list[j].offset >= a) { b = Math.max(b, list[j].offset + list[j].size); j++; }
      if (j === i) { b = a + list[i].size; j = i + 1; }
      return baca(file, a, b).then(function (buf) {
        var p = Promise.resolve();
        for (var k = i; k < j; k++) (function (s) { p = p.then(function () { return cb(s, new Uint8Array(buf, s.offset - a, s.size)); }); })(list[k]);
        i = j;
        return p.then(berikut);
      });
    }
    return berikut();
  }

  /* ---------- kompres & gabung ---------- */
  function ukuranOut(v) {
    var w = v.w, h = v.h;
    if (v.rot === 90 || v.rot === 270) { var t = w; w = h; h = t; }
    var tegak = h > w, panjang = Math.max(w, h), pendek = Math.min(w, h);
    var L = Math.min(LONG, panjang), P = Math.round(pendek * L / panjang);
    if (P > SHORT) { P = SHORT; L = Math.round(panjang * P / pendek); }
    L -= L % 2; P -= P % 2;
    return tegak ? { w: P, h: L } : { w: L, h: P };
  }
  function pilihEncoder(W, H, bitrate) {
    var cands = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42e01f'];
    var i = 0;
    function coba() {
      if (i >= cands.length) return Promise.reject(galat('HP tidak bisa membuat video H.264', 'dukung'));
      var cfg = { codec: cands[i++], width: W, height: H, bitrate: bitrate, bitrateMode: 'variable', framerate: FPS, avc: { format: 'avc' }, latencyMode: 'quality' };
      return window.VideoEncoder.isConfigSupported(cfg).then(function (r) { return r.supported ? r.config || cfg : coba(); }, coba);
    }
    return coba();
  }
  function cfgDecoder(v) {
    var cfg = { codec: v.codec, codedWidth: v.w, codedHeight: v.h };
    if (v.desc) cfg.description = v.desc;
    return window.VideoDecoder.isConfigSupported(cfg).then(function (r) {
      if (!r.supported) throw galat('HP tidak bisa membaca video ' + v.codec, 'dukung');
      return cfg;
    });
  }
  function samaAudio(a, b) {
    if (!a || !b) return !a && !b;
    if (a.codec !== b.codec || a.rate !== b.rate || a.ch !== b.ch) return false;
    if (!a.dsi || !b.dsi) return false;
    return a.dsi[0] === b.dsi[0] && a.dsi[1] === b.dsi[1];
  }

  /**
   * files: array File (urut sesuai urutan sambung). opt: { onProg(p, teks), ctl: {batal} }.
   * Hasil: { blob, nama, ukuranAsli, durasi, gabung } atau melempar galat (pemanggil memakai file asli).
   */
  function kompres(files, opt) {
    opt = opt || {};
    var ctl = opt.ctl || {}, onProg = opt.onProg || function () {};
    if (!dukung()) return Promise.reject(galat('Browser belum mendukung kompres video', 'dukung'));
    var segs, W, H, enc, muxer, target, encCfg, audioMeta = null, total = 0, selesaiUs = 0, frameKe = 0, encErr = null;
    var t0 = Date.now();
    return siapLib().then(function () {
      return Promise.all(files.map(urai));
    }).then(function (s) {
      segs = s;
      // suara: disalin apa adanya; semua bagian harus sama formatnya
      var a0 = segs[0].audio;
      if (a0 && (!/^mp4a\.40\./.test(a0.codec) || !a0.dsi)) throw galat('Format suara ' + a0.codec + ' belum didukung', 'audio');
      for (var i = 1; i < segs.length; i++) if (!samaAudio(a0, segs[i].audio)) throw galat('Format suara antar video berbeda', 'audio');
      segs.forEach(function (g) {
        g.rv = rentang(g.video.samples);
        g.ra = g.audio ? rentang(g.audio.samples) : null;
        g.durUs = Math.max(g.rv.durasi / g.video.ts, g.ra ? g.ra.durasi / g.audio.ts : 0) * 1e6;
        total += g.durUs;
      });
      var o = ukuranOut(segs[0].video); W = o.w; H = o.h;
      return Promise.all(segs.map(function (g) { return cfgDecoder(g.video).then(function (c) { g.dcfg = c; }); }));
    }).then(function () {
      // bitrate menyesuaikan durasi supaya file ≤ 45 MB (suara disalin apa adanya, jadi ukurannya sudah diketahui)
      var audioBytes = 0;
      segs.forEach(function (g) { if (g.audio) g.audio.samples.forEach(function (x) { audioBytes += x.size; }); });
      var detik = Math.max(1, total / 1e6);
      var br = Math.floor((TARGET_BYTES * 0.94 - audioBytes - 200000) * 8 / detik);
      br = Math.max(BITRATE_MIN, Math.min(BITRATE, br));
      return pilihEncoder(W, H, br);
    }).then(function (cfg) {
      encCfg = cfg;
      target = new window.Mp4Muxer.ArrayBufferTarget();
      var a0 = segs[0].audio;
      muxer = new window.Mp4Muxer.Muxer({
        target: target, fastStart: 'in-memory', firstTimestampBehavior: 'offset',
        video: { codec: 'avc', width: W, height: H, frameRate: FPS },
        audio: a0 ? { codec: 'aac', numberOfChannels: a0.ch, sampleRate: a0.rate } : undefined
      });
      if (a0) audioMeta = { decoderConfig: { codec: a0.codec, numberOfChannels: a0.ch, sampleRate: a0.rate, description: a0.dsi } };
      enc = new window.VideoEncoder({
        output: function (chunk, meta) { try { muxer.addVideoChunk(chunk, meta); } catch (e) { encErr = encErr || e; } },
        error: function (e) { encErr = encErr || e; }
      });
      enc.configure(encCfg);
      var canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
      var ctx = canvas.getContext('2d');
      var offsetUs = 0, idx = 0;

      function prog(us) {
        var p = Math.min(0.999, us / total), lama = (Date.now() - t0) / 1000;
        var sisa = p > 0.03 ? Math.max(0, Math.round(lama / p - lama)) : null;
        onProg(p, sisa);
      }
      function segmen() {
        if (idx >= segs.length) return Promise.resolve();
        var g = segs[idx++], v = g.video, decErr = null, nextUs = 0;
        var dec = new window.VideoDecoder({
          output: function (frame) {
            try {
              var t = frame.timestamp; // µs, sudah dinormalkan ke awal segmen
              if (t + 1000 < nextUs) { frame.close(); return; } // turunkan ke 30 fps
              nextUs = Math.max(nextUs + 1e6 / FPS, t);
              var fw = frame.displayWidth, fh = frame.displayHeight, rot = v.rot;
              var dw = (rot === 90 || rot === 270) ? fh : fw, dh = (rot === 90 || rot === 270) ? fw : fh;
              var sc = Math.min(W / dw, H / dh), ow = dw * sc, oh = dh * sc;
              ctx.save();
              ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
              ctx.translate(W / 2, H / 2);
              if (rot) ctx.rotate(rot * Math.PI / 180);
              var rw = (rot === 90 || rot === 270) ? oh : ow, rh = (rot === 90 || rot === 270) ? ow : oh;
              ctx.drawImage(frame, -rw / 2, -rh / 2, rw, rh);
              ctx.restore();
              frame.close();
              var ts = Math.round(offsetUs + t);
              var vf = new window.VideoFrame(canvas, { timestamp: ts, duration: Math.round(1e6 / FPS) });
              enc.encode(vf, { keyFrame: frameKe++ % (FPS * 2) === 0 });
              vf.close();
              selesaiUs = ts; prog(ts);
            } catch (e) { decErr = decErr || e; try { frame.close(); } catch (x) {} }
          },
          error: function (e) { decErr = decErr || e; }
        });
        dec.configure(g.dcfg);
        var awal = g.rv.awal;
        return bacaSampel(files[idx - 1], v.samples, function (s, data) {
          if (ctl.batal) throw galat('Dibatalkan', 'batal');
          if (decErr || encErr) throw decErr || encErr;
          dec.decode(new window.EncodedVideoChunk({ type: s.is_sync ? 'key' : 'delta', timestamp: Math.round((s.cts - awal) * 1e6 / v.ts), duration: Math.round(s.duration * 1e6 / v.ts), data: data }));
          var tunggu = function () {
            if (dec.decodeQueueSize > 6 || enc.encodeQueueSize > 6) return tidur(4).then(tunggu);
          };
          return tunggu();
        }).then(function () { return dec.flush(); }).then(function () {
          dec.close();
          if (decErr || encErr) throw decErr || encErr;
          if (!g.audio) return;
          var a = g.audio, aAwal = g.ra.awal;
          return bacaSampel(files[idx - 1], a.samples, function (s, data) {
            muxer.addAudioChunkRaw(data.slice(), 'key', Math.round(offsetUs + (s.cts - aAwal) * 1e6 / a.ts), Math.round(s.duration * 1e6 / a.ts), audioMeta);
            audioMeta = undefined; // meta cukup sekali
          });
        }).then(function () { offsetUs += g.durUs; return segmen(); });
      }
      return segmen();
    }).then(function () {
      return enc.flush();
    }).then(function () {
      if (encErr) throw encErr;
      enc.close();
      muxer.finalize();
      onProg(1, 0);
      var blob = new Blob([target.buffer], { type: 'video/mp4' });
      var asli = files.reduce(function (s, f) { return s + f.size; }, 0);
      return { blob: blob, ukuranAsli: asli, durasi: total / 1e6, gabung: files.length > 1, w: W, h: H, codec: encCfg.codec };
    }).catch(function (e) {
      try { if (enc && enc.state !== 'closed') enc.close(); } catch (x) {}
      throw e && e.kode ? e : galat(String((e && e.message) || e || 'Kompres gagal'), 'kompres');
    });
  }

  /* ---------- layar tetap menyala selama proses ---------- */
  var kunci = null, mauKunci = false;
  function minta() {
    if (!mauKunci || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    navigator.wakeLock.request('screen').then(function (k) { kunci = k; k.addEventListener('release', function () { kunci = null; }); }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () { if (mauKunci && !kunci) minta(); });
  function layarNyala(on) {
    mauKunci = !!on;
    if (on) minta(); else if (kunci) { try { kunci.release(); } catch (e) {} kunci = null; }
    return !!navigator.wakeLock;
  }

  window.Kompres = { dukung: dukung, kompres: kompres, layarNyala: layarNyala, urai: function (f) { return siapLib().then(function () { return urai(f); }); } };
})();
