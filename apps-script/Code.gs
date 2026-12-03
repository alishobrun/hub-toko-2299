/**
 * Hub Toko 2299 — mesin (API) untuk web hub toko.
 *
 * Dipasang sebagai Apps Script di sheet "DB Hub Toko 2299"
 * (Ekstensi → Apps Script), lalu di-deploy sebagai Web App:
 *   Execute as: Me   ·   Who has access: Anyone
 *
 * Setelah menempel kode: pilih fungsi `setup` lalu klik Run sekali.
 */

/** Versi kode. WAJIB dinaikkan setiap kali Code.gs diubah (format yyyy-MM-dd.n),
 *  lalu simpan ke GitHub (alishobrun/hub-toko-2299) SEBELUM dipasang. Halaman Kesehatan Data
 *  membandingkan angka ini dengan GitHub supaya kode yang dipasang di luar GitHub ketahuan. */
const KODE_VERSI = '2026-12-03.4';

const CFG = {
  STORE: '2299',
  STORE_NAME: 'EIGER Store A. Yani Kertasuro Sukoharjo',
  TZ: 'Asia/Jakarta',
  // Sheet "Report Sales Per 2 Jam - Jateng 01" (tab Target: target bulanan + bobot harian)
  TARGET_SHEET_ID: '1c40J7AkgKP7xAzK3ssRismLy9WbM1lWrJKOvzb80lX0',
  // Sheet "JADWAL KARTASURA JAYA"
  JADWAL_SHEET_ID: '1FkeGbkWhAJHLQEhuKNerL9qbhycOA3s8VaNwQd2fbcc',
  // Sheet SOH toko (stok)
  SOH_SHEET_ID: '1C5iIPzR1nuG0_LIsT5BseIuSLoLcLAeunRmhVxKR0uo',
  // Tab jadwal yang boleh diubah web: periode yang mulai tanggal ini atau sesudahnya (OKT-NOV 2026)
  JADWAL_MIN_START: '2026-10-24',
  // Folder "MASTER ARTIKEL 2026" (subfolder per bulan berisi file Excel master artikel)
  MASTER_FOLDER_ID: '191L_XnHi-Z6bLlbgkA4vGpKBSU_7XXDf',
  MASTER_CHUNK: 2 * 1024 * 1024, // potongan teks base64 (kelipatan 4)
  MASTER_CACHE_FOLDER: 'Cache Master Artikel Basecamp 2299', // nama lama, dipindah otomatis ke Basecamp 2299/Sistem
  EIGER_FOLDER_ID: '19YlV2JrKC3Tl53mupQWjS_tFTmiMHgtB',      // folder "01 Eiger" di Drive pemilik
  BASECAMP_FOLDER: 'Basecamp 2299',                          // semua file buatan Basecamp ada di sini
  NA_HARI: 60,          // New Arrival: dibuat (Created On) maksimal 60 hari lalu
  BARU_TOKO_HARI: 30,   // Baru di toko: pertama kali ada stok maksimal 30 hari lalu
  REQUEST_DEADLINE_DAY: 21,
  REQUEST_COLOR: '#B4A7D6',
  BACKUP_FOLDER: 'Cadangan Hub 2299',
  BACKUP_KEEP: 30,          // cadangan harian DB disimpan 30 hari (lebih lama → Sampah Drive)
  BACKUP_JADWAL_KEEP: 8,    // cadangan mingguan sheet JADWAL
  SESSION_DAYS: 30,
  HASH_ROUNDS: 300
};

const TABS = {
  users: ['username', 'nama', 'hash', 'salt', 'role', 'status', 'dibuat', 'disetujui_oleh', 'login_terakhir', 'nama_jadwal', 'nama_dsr'],
  sessions: ['token', 'username', 'kedaluwarsa'],
  dsr: ['invoice', 'order_no', 'tanggal', 'jam', 'status', 'tipe', 'sku', 'nama_sku', 'kat3', 'kat4', 'brand',
    'qty', 'harga', 'sales_person', 'gross', 'promo_value', 'promo_name', 'coupon', 'discount', 'net',
    'cust_key', 'cust_name', 'upload_id', 'emp_disc'],
  uploads: ['id', 'waktu', 'username', 'nama_file', 'dari', 'sampai', 'baris', 'invoice_baru', 'invoice_diperbarui', 'invoice_sama'],
  targets: ['bulan', 'target', 'sumber', 'diperbarui'],
  bobot: ['tanggal', 'harian', 'kumulatif'],
  kas: ['id', 'tanggal', 'waktu', 'username', 'nama', 'pecahan', 'total_fisik', 'modal', 'penjualan_tunai',
    'masuk', 'keluar', 'perubahan', 'seharusnya', 'selisih', 'catatan', 'pos'],
  settings: ['key', 'value', 'diperbarui', 'oleh'],
  ringkasan: ['tanggal', 'bruto', 'netto', 'qty', 'trx'],
  aktivitas: ['waktu', 'username', 'aksi', 'detail'],
  request_jadwal: ['id', 'dibuat', 'username', 'nama', 'tanggal', 'jenis', 'alasan', 'pakai_simpanan', 'status',
    'diputus_oleh', 'diputus_pada', 'catatan_admin', 'tertulis'],
  tukar_shift: ['id', 'dibuat', 'pemohon', 'nama_pemohon', 'rekan', 'nama_rekan', 'tanggal', 'shift_pemohon', 'shift_rekan',
    'alasan', 'status', 'diputus_oleh', 'diputus_pada', 'tertulis'],
  simpanan_off: ['id', 'dibuat', 'username', 'nama', 'tanggal_masuk', 'keterangan', 'status', 'diambil_tanggal', 'dicatat_oleh'],
  traffic: ['tanggal', 'traffic', 'diperbarui'],
  notifikasi: ['id', 'waktu', 'untuk', 'level', 'jenis', 'judul', 'isi', 'link', 'dibaca'],
  bin: ['sku', 'nama', 'generic', 'bin', 'zona', 'lv2', 'lv3', 'lv4', 'brand', 'kategori', 'total', 'available', 'allocated', 'proses'],
  bin_upload: ['id', 'waktu', 'username', 'nama_file', 'baris', 'sku', 'pcs'],
  varian_pertama: ['varian', 'generic', 'pertama', 'baseline'],
  master: ['varian', 'generic', 'nama', 'warna', 'dibuat', 'dibuat_terbaru', 'season', 'collection', 'story', 'gender', 'activity',
    'lv2', 'lv3', 'lv4', 'dc_status', 'product_status', 'grade', 'harga'],
  target_ra: ['bulan', 'ra', 'target', 'diubah', 'oleh'],
  pengumuman: ['id', 'dibuat', 'oleh', 'nama', 'judul', 'isi', 'penting', 'aktif', 'diubah'],
  pengumuman_baca: ['id', 'username', 'waktu'],
  handover: ['id', 'waktu', 'tanggal', 'shift', 'username', 'nama', 'isi', 'foto'],
  handover_baca: ['id', 'username', 'waktu'],
  // feedback anonim: SENGAJA tanpa kolom pengirim
  feedback: ['id', 'tanggal', 'kirim', 'untuk', 'jenis', 'isi', 'dibaca', 'dilaporkan', 'alasan_lapor'],
  apresiasi: ['id', 'waktu', 'username', 'nama', 'untuk', 'untuk_nama', 'isi', 'aktif'],
  omni_target: ['bulan', 'jenis', 'target', 'diubah', 'oleh'],
  push_sub: ['username', 'endpoint', 'p256dh', 'auth', 'ua', 'dibuat', 'terakhir'],
  jadwal_draf: ['periode', 'status', 'dibuat', 'diubah', 'oleh', 'data'],
  // BAP Kas harian (closing): satu baris per tanggal, semua pos sekaligus
  bap: ['tanggal', 'waktu', 'username', 'nama', 'floating', 'float_till', 'cash_till', 'safe', 'petty', 'pecahan', 'tunai_nota',
    'modal_total', 'float_std', 'safe_seharusnya', 'catatan', 'sumber', 'ref', 'cek', 'koreksi', 'diubah'],
  // POS Receivable Report (CARE): penjualan per metode bayar per hari
  pos_recv: ['tanggal', 'tunai', 'non_tunai', 'total', 'bank_charge', 'detail', 'sumber', 'diperbarui'],
  setoran: ['id', 'tanggal', 'waktu', 'username', 'nama', 'nominal', 'cara', 'alokasi', 'catatan', 'batal'],
  petty_log: ['id', 'tanggal', 'waktu', 'username', 'nama', 'jenis', 'nominal', 'catatan', 'status'],
  // buku petty cash dari CARE (laporan PettyCash.xlsx diunggah manual)
  petty_care: ['id', 'kode', 'waktu', 'debit', 'kredit', 'saldo', 'akun', 'status', 'ket', 'oleh', 'diubah'],
  // buku Store Safe (brankas) dari CARE: uang masuk saat closing (POS Desktop) & setoran ke bank
  todo_tpl: ['id', 'shift', 'jam', 'mulai', 'selesai', 'tugas', 'tipe', 'auto', 'kondisional', 'urut', 'aktif'],
  todo_cek: ['tanggal', 'tugas_id', 'username', 'nama', 'waktu', 'oleh'],
  todo_ket: ['tanggal', 'username', 'ket', 'waktu', 'oleh'],
  serah_terima: ['kode', 'tahu_user', 'tahu_nama', 'tahu_waktu', 'penyetor_user', 'penyetor_nama', 'diubah', 'oleh', 'pihak', 'ttd_waktu'],
  dok_antre: ['file_id', 'nama', 'tanggal', 'jenis', 'mb', 'didaftar'],
  dok_terkirim: ['file_id', 'nama', 'waktu', 'link', 'catatan'],
  dok_ganti: ['file_id', 'nama', 'waktu', 'oleh', 'baru', 'status'], // video lama yang diganti (dibuang / menunggu dihapus manual)
  putaway_tpl: ['kategori', 'bin_sell', 'bin_wa', 'diubah', 'oleh'],
  master_sku: ['sku', 'varian', 'ukuran', 'nama', 'lv2', 'lv3', 'lv4'],
  tag_na: ['sku', 'bulan', 'username', 'nama', 'waktu'],
  safe_care: ['kode', 'waktu', 'debit', 'kredit', 'saldo', 'dari', 'akun', 'status', 'jenis', 'mesin', 'alamat', 'ket', 'tgl_jual', 'oleh', 'diubah'],
  // foto katalog pelanggan per generic: otomatis dari eigeradventure.com atau diisi admin
  katalog_foto: ['generic', 'foto', 'sumber', 'url', 'status', 'dicek', 'oleh', 'panduan'],
  // jejak anonim katalog pelanggan: artikel dibuka (lihat) / tombol tanya stok (tanya). Tanpa data pribadi.
  katalog_log: ['waktu', 'generic', 'jenis'],
  // pelanggan minta dikabari saat ukuran kosong tersedia lagi (diisi pelanggan lewat katalog)
  katalog_tunggu: ['id', 'waktu', 'nama', 'wa', 'generic', 'artikel', 'warna', 'ukuran', 'status', 'diubah', 'oleh'],
  // koleksi pilihan toko (etalase tematik di beranda katalog), disusun staf di Basecamp
  katalog_koleksi: ['id', 'judul', 'sub', 'latar', 'artikel', 'urut', 'aktif', 'diubah', 'oleh'],
  // deskripsi resmi produk dari eigeradventure.com (diambil otomatis bertahap tiap malam)
  katalog_info: ['generic', 'deskripsi', 'fitur', 'material', 'dimensi', 'berat', 'perawatan', 'teknologi', 'garansi', 'aktivitas', 'tipe', 'sumber', 'dicek'],
  // promo umum toko untuk katalog pelanggan (dari juknis promo / web Integrated Hub), diisi admin
  katalog_promo: ['id', 'judul', 'jenis', 'mulai', 'selesai', 'syarat', 'produk', 'aktif', 'diubah', 'oleh', 'sumber', 'ket'],
  // IPM & KPI bulanan: angka toko hasil baca 10 file KPI (JSON per bulan) + PICA isian admin
  ipm: ['bulan', 'data', 'pica', 'diubah', 'oleh'],
  // Jadwal blind counting per bulan (JSON tugas + petugas) dan pengaturan peserta (NIK, ikut/tidak)
  bc_jadwal: ['bulan', 'data', 'file', 'diubah', 'oleh'],
  bc_atur: ['nama', 'nik', 'ikut', 'diubah', 'oleh']
};

const PECAHAN = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100];
const SETTING_DEFAULTS = { modal_till: 600000, floating_cash: 2400000, target_upt: 2, target_basket: 0, dok_max_mb: 300, dok_batas_open: 630, dok_batas_close: 1350, na_hari: 60, dok_ingat_open: 570, dok_ingat_close: 1290, data_batas: 660,
  modal_total: 3000000, petty_plafon: 6000000, petty_ambang: 75, bap_ingat: 1320,
  todo_mid_mulai: 660, todo_mid_selesai: 1140, // jam shift middle untuk to-do harian (menit dari 00.00)
  // komposisi standar Float to Till (lembar per pecahan) untuk usulan di BAP
  ftt_100000: 0, ftt_50000: 0, ftt_20000: 8, ftt_10000: 15, ftt_5000: 30, ftt_2000: 50, ftt_1000: 30, ftt_500: 20, ftt_200: 0, ftt_100: 0 };

// Kolom yang disimpan sebagai teks (supaya tanggal/kode tidak diubah Sheets)
const NUM_COLS = {
  dsr: ['qty', 'harga', 'gross', 'promo_value', 'coupon', 'discount', 'net', 'emp_disc'],
  traffic: ['traffic'],
  uploads: ['baris', 'invoice_baru', 'invoice_diperbarui', 'invoice_sama'],
  targets: ['target'],
  omni_target: ['target'],
  bobot: ['harian', 'kumulatif'],
  kas: ['total_fisik', 'modal', 'penjualan_tunai', 'masuk', 'keluar', 'seharusnya', 'selisih'],
  settings: ['value'],
  ringkasan: ['bruto', 'netto', 'qty', 'trx'],
  bin: ['total', 'available', 'allocated', 'proses'],
  bin_upload: ['baris', 'sku', 'pcs'],
  master: ['harga'],
  target_ra: ['target'],
  bap: ['floating', 'float_till', 'cash_till', 'safe', 'petty', 'tunai_nota', 'modal_total', 'float_std', 'safe_seharusnya'],
  pos_recv: ['tunai', 'non_tunai', 'total', 'bank_charge'],
  setoran: ['nominal'],
  petty_log: ['nominal'],
  petty_care: ['debit', 'kredit', 'saldo'],
  safe_care: ['debit', 'kredit', 'saldo']
};
const DSR_FIELDS = TABS.dsr.filter(function (f) { return f !== 'upload_id'; }); // urutan kolom yang dikirim web

/* ===================== Setup ===================== */

function setup() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(CFG.TZ);
  Object.keys(TABS).forEach(function (name) {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    const h = TABS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#0B1F5C').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
    formatCols_(sh, name, 1, sh.getMaxRows());
  });
  ['Sheet1', 'Sheet 1', 'Lembar1', 'Lembar 1'].forEach(function (n) {
    const s = ss.getSheetByName(n);
    if (s && ss.getSheets().length > 1 && s.getLastRow() === 0) ss.deleteSheet(s);
  });
  pasangCadanganMingguan_();
  pasangCatatTraffic_();
  pasangCekMaster_();
  pasangCariFoto_();
  try { syncTraffic_(); } catch (e) { Logger.log('Traffic: ' + e); }
  rebuildRingkasan_();
  const r = syncTarget_();
  Logger.log('Setup selesai. Target: ' + JSON.stringify(r));
  return r;
}

/* =====================================================================
 * TO-DO HARIAN TIM (pengganti sheet "TO DO LIST KARTASURA-2299")
 * Template per shift (PD pagi, SB siang); middle (MD/MC) mengambil tugas yang jamnya masuk jam middle.
 * Tipe "semua" = tiap orang mencentang (presensi, grooming, briefing…); "satu" = cukup satu orang.
 * Sebagian tugas tercentang otomatis dari data Basecamp (video opening/closing, setoran, BAP closing).
 * ===================================================================== */
const TODO_DEFAULT = [
  ['PD', '08:00 - 09:00', ['OPENING FISIK & VIDEO + UPLOAD|satu|video_open', 'NYALAKAN SELURUH ELEKTRONIK + CHECKING BATERAI', 'PRESENSI|semua', 'OPENING SISTEM + STORE VISIT', 'MASUKKAN UANG KE CASH DRAWER', 'HITUNG SEMUA UANG', 'PEL AREA', 'SETORAN PENJUALAN|satu|setor', 'SAPU DAN PEL (HALAMAN + TERAS)', 'PERAWATAN TANAMAN', 'GROOMING|semua', 'BRIEFING PAGI (VISI MISI CULTURE, MATERI)|semua', 'ISI MOM BRIEFING']],
  ['PD', '09:00 - 10:00', ['MERAPIHKAN DAN FULLFILMENT BAGIAN 1', 'MERAPIHKAN DAN FULLFILMENT BAGIAN 2', 'REPORT CHECKLIST VM', 'MAPPING', 'PEMBUATAN STORY SESUAI JADWAL']],
  ['PD', '10:00 - 11:00', ['SAMPLING / STOCK OPNAME']],
  ['PD', '11:00 - 12:00', ['BREAK|semua', 'SUSUR SELLING (SETRIKA, HARGA, ATAU PIN SENSOR)']],
  ['PD', '12:00 - 13:00', ['BREAK|semua', 'LIVE (KONDISIONAL)|satu||k']],
  ['PD', '13:00 - 14:00', ['TANGGUNGAN PIC MASING-MASING (VM, SOSMED, DLL) / PEKERJAAN SL|semua', 'CEK SARANG LABA-LABA']],
  ['PD', '14:00 - 15:00', ['BRIEFING SIANG (VISI MISI CULTURE, MATERI)|semua', 'SERAH TERIMA UANG', 'ROLEPLAY (KONDISIONAL)|semua||k', 'MERAPIHKAN DISPLAY']],
  ['PD', '15:00 - 16:00', ['CHECK GANTUNGAN INVENTORY (SA-TR, DLL)', 'ISI SELF ASSESMENT ESS 3.0|semua', 'PRODUK BACK DISPLAY DAN GUDANG', 'BERESKAN GUDANG', 'CEK CHECKLISTAN']],
  ['PD', '16:00 - 16:10', ['PRESENSI|semua', 'BODY CHECK DAN BAG CHECK|semua']],
  ['SB', '14:00 - 15:00', ['GROOMING|semua', 'BRIEFING SIANG|semua', 'ISI MOM BRIEFING', 'SERAH TERIMA UANG', 'CASH DECLARE + STORE VISIT', 'MERAPIHKAN DISPLAY', 'ROLEPLAY (KONDISIONAL)|semua||k']],
  ['SB', '15:00 - 16:00', ['BREAK|semua', 'STORY SPECIAL PRICE / BEST SELLER / PROMO KHUSUS', 'MASUKKAN DATA LOST SALES / USULAN REPEAT ORDER']],
  ['SB', '16:00 - 17:00', ['BREAK|semua', 'TANGGUNGAN PIC MASING-MASING (VM, SOSMED, DLL) / PEKERJAAN SL|semua', 'RESPON ALL MEDSOS']],
  ['SB', '17:00 - 18:30', ['SAMPLING / STOCK OPNAME', 'CHECK KONDISI INFRASTRUKTUR DAN ASSET']],
  ['SB', '18:30 - 20:00', ['SELLING|semua', 'ISI SELF ASSESMENT ESS 3.0|semua']],
  ['SB', '20:00 - 21:15', ['CHECK GANTUNGAN INVENTORY (SA-TR, DLL)', 'MAPPING']],
  ['SB', '21:15 - 21:30', ['BRIEFING MALAM|semua', 'ISI MOM + UPLOAD']],
  ['SB', '21:30 - 22:00', ['SAPU', 'BERSIHKAN TOILET', 'CLOSING SISTEM|satu|bap', 'BUANG SEMUA SAMPAH', 'BERSIHKAN KACA', 'CHECK ULANG CHECKLISTAN']],
  ['SB', '22:00 - 22:15', ['PRESENSI|semua', 'MATIKAN SELURUH LISTRIK', 'VIDEO TUTUP + UPLOAD|satu|video_close', 'BODY CHECK DAN BAG CHECK|semua']]
];
function todoMenit_(s) { const m = String(s).match(/(\d{1,2})[.:](\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
function todoTemplateDefault_() {
  const out = []; let n = 0;
  TODO_DEFAULT.forEach(function (b) {
    const jam = b[1].split('-');
    b[2].forEach(function (t) {
      const p = t.split('|'); n++;
      out.push({ id: b[0] + '-' + pad_(n), shift: b[0], jam: b[1], mulai: todoMenit_(jam[0]), selesai: todoMenit_(jam[1]), tugas: p[0], tipe: p[1] || 'satu', auto: p[2] || '', kondisional: p[3] === 'k' ? 1 : 0, urut: n });
    });
  });
  return out;
}
function todoTemplate_() {
  const r = read_('todo_tpl').filter(function (x) { return x.id && String(x.aktif) !== '0'; }).map(function (x) {
    return { id: String(x.id), shift: String(x.shift), jam: String(x.jam), mulai: Number(x.mulai), selesai: Number(x.selesai), tugas: String(x.tugas), tipe: String(x.tipe || 'satu'), auto: String(x.auto || ''), kondisional: Number(x.kondisional) ? 1 : 0, urut: Number(x.urut) || 0 };
  });
  return (r.length ? r : todoTemplateDefault_()).sort(function (a, b) { return a.shift === b.shift ? a.urut - b.urut : (a.shift < b.shift ? 1 : -1); });
}
/** Tugas untuk satu kode shift. Middle (MD/MC): tugas PD/SB yang jamnya masuk jam middle, plus presensi masuk/pulang sendiri. */
function todoUntuk_(tpl, kode, set) {
  if (kode === 'PD' || kode === 'SB') return tpl.filter(function (t) { return t.shift === kode; });
  if (kode !== 'MD' && kode !== 'MC') return [];
  const a = Number(set.todo_mid_mulai) || 660, b = Number(set.todo_mid_selesai) || 1140, sudah = {};
  const jm = function (m) { return pad_(Math.floor(m / 60)) + ':' + pad_(m % 60); };
  const awal = [{ id: 'MD-01', shift: 'MD', jam: jm(a) + ' - ' + jm(a + 15), mulai: a, selesai: a + 15, tugas: 'PRESENSI', tipe: 'semua', auto: '', kondisional: 0, urut: 0 },
    { id: 'MD-02', shift: 'MD', jam: jm(a) + ' - ' + jm(a + 15), mulai: a, selesai: a + 15, tugas: 'GROOMING', tipe: 'semua', auto: '', kondisional: 0, urut: 0 }];
  const akhir = [{ id: 'MD-03', shift: 'MD', jam: jm(b - 10) + ' - ' + jm(b), mulai: b - 10, selesai: b, tugas: 'PRESENSI', tipe: 'semua', auto: '', kondisional: 0, urut: 999 },
    { id: 'MD-04', shift: 'MD', jam: jm(b - 10) + ' - ' + jm(b), mulai: b - 10, selesai: b, tugas: 'BODY CHECK DAN BAG CHECK', tipe: 'semua', auto: '', kondisional: 0, urut: 999 }];
  const tengah = tpl.filter(function (t) {
    if (!(t.mulai < b && t.selesai > a)) return false;
    if (/^(PRESENSI|GROOMING|BODY CHECK)/.test(t.tugas)) return false;
    if (sudah[t.tugas]) return false; sudah[t.tugas] = 1; return true;
  }).sort(function (x, y) { return x.mulai - y.mulai || x.urut - y.urut; });
  return awal.concat(tengah, akhir);
}
const TODO_SHIFT_NAMA = { PD: 'Pagi', SB: 'Siang', MD: 'Middle', MC: 'Middle' };
/** Status otomatis per tugas dari data Basecamp untuk satu tanggal. */
function todoAuto_(tanggal) {
  const o = {};
  try { dokItems_(tanggal.slice(0, 7)).forEach(function (x) { if (x.tanggal !== tanggal) return; const k = x.jenis === 'OPENING' ? 'video_open' : 'video_close'; if (!o[k]) o[k] = { nama: todoTitle_(x.oleh), waktu: x.jam }; }); } catch (e) {}
  try {
    const K = kasBaca_();
    K.bap.forEach(function (b) { if (b.tanggal === tanggal) o.bap = { nama: String(b.nama || ''), waktu: String(b.waktu || '').slice(11, 16) }; });
    K.safe.forEach(function (x) { if (x.kredit > 0 && x.status !== 'Reversed' && /bank/i.test(x.dari) && String(x.waktu).slice(0, 10) === tanggal && !o.setor) o.setor = { nama: 'CARE ' + x.kode, waktu: String(x.waktu).slice(11, 16) }; });
  } catch (e) {}
  return o;
}
function todoTitle_(s) { return String(s || '').toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
/** Susunan hari: siapa masuk shift apa (dari jadwal) + akun Basecamp-nya. */
function todoRoster_(tanggal) {
  const map = jadwalMap_()[tanggal] || {}, users = readCached_('users', 60).filter(function (u) { return u.status === 'aktif'; });
  const staf = Object.keys(map);
  const byNama = {};
  users.forEach(function (u) { const n = resolveNamaJadwal_(u, staf); if (n) byNama[n] = u; });
  return staf.map(function (n) {
    const u = byNama[n];
    return { jadwal: n, kode: String(map[n] || '').toUpperCase(), username: u ? String(u.username) : '', nama: u ? String(u.nama) : todoTitle_(n) };
  });
}
function todoHari_(tanggal, u) {
  const set = settings_(), tpl = todoTemplate_(), roster = todoRoster_(tanggal);
  const cek = read_('todo_cek').filter(function (r) { return String(r.tanggal) === tanggal; });
  const ket = read_('todo_ket').filter(function (r) { return String(r.tanggal) === tanggal; });
  const auto = todoAuto_(tanggal);
  const done = {}; // id -> {username: {nama, waktu}}
  cek.forEach(function (r) { const o = done[r.tugas_id] || (done[r.tugas_id] = {}); o[String(r.username)] = { nama: String(r.nama), waktu: String(r.waktu).slice(11, 16), oleh: String(r.oleh || '') }; });
  const ketMap = {}; ket.forEach(function (r) { ketMap[String(r.username)] = { ket: String(r.ket), waktu: String(r.waktu) }; });
  const orang = roster.map(function (p) {
    const key = p.username || ('jadwal:' + p.jadwal);
    const tugas = todoUntuk_(tpl, p.kode, set);
    return { jadwal: p.jadwal, nama: p.nama, username: p.username, key: key, kode: p.kode, shift: TODO_SHIFT_NAMA[p.kode] || p.kode || '-', off: !TODO_SHIFT_NAMA[p.kode], ids: tugas.map(function (t) { return t.id; }), ket: ketMap[key] || null };
  });
  let saya = null;
  if (u) { const n = resolveNamaJadwal_(u, roster.map(function (p) { return p.jadwal; })); saya = orang.filter(function (p) { return (p.username && p.username === String(u.username)) || (n && p.jadwal === n); })[0] || null; }
  return { tanggal: tanggal, hariIni: today_(), menit: tanggal === today_() ? menitNow_() : (tanggal < today_() ? 9999 : -1), tpl: tpl.concat(todoUntuk_(tpl, 'MD', set).filter(function (t) { return /^MD-/.test(t.id); })), orang: orang, done: done, auto: auto,
    saya: saya ? saya.key : '', admin: !!(u && u.role === 'admin'), mid: [Number(set.todo_mid_mulai) || 660, Number(set.todo_mid_selesai) || 1140], sheet: todoSheetUrl_() };
}
function todoSheetUrl_() { const id = PropertiesService.getScriptProperties().getProperty('TODO_SHEET_ID'); return id ? 'https://docs.google.com/spreadsheets/d/' + id + '/edit' : ''; }
function todoTandai_(tanggal) {
  const p = PropertiesService.getScriptProperties(), d = jsonOr_(p.getProperty('TODO_DIRTY'), {});
  d[tanggal] = 1; p.setProperty('TODO_DIRTY', JSON.stringify(d));
}
/* endpoint to-do: lihat Object.assign(API, …) di akhir file (API harus sudah dideklarasikan) */

/* ---------- Sheet "TO DO LIST KARTASURA-2299" (format seperti sheet lama, satu tab per tanggal) ---------- */
function todoFile_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('TODO_SHEET_ID');
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create('TO DO LIST KARTASURA-2299 (Basecamp)');
  ss.setSpreadsheetTimeZone(CFG.TZ);
  const f = DriveApp.getFileById(ss.getId()); f.moveTo(folderBasecamp_());
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  p.setProperty('TODO_SHEET_ID', ss.getId());
  return ss;
}
function todoSheetHari_(tanggal) {
  const H = todoHari_(tanggal, null), ss = todoFile_();
  const BLN = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
  const nama = Number(tanggal.slice(8)) + ' ' + BLN[Number(tanggal.slice(5, 7)) - 1] + ' ' + tanggal.slice(0, 4);
  let sh = ss.getSheetByName(nama);
  if (!sh) { sh = ss.insertSheet(nama, 0); } else { sh.clear(); try { sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).removeCheckboxes(); } catch (e) {} }
  const pd = H.orang.filter(function (p) { return p.kode === 'PD'; }), sb = H.orang.filter(function (p) { return p.kode === 'SB'; });
  const mid = H.orang.filter(function (p) { return p.kode === 'MD' || p.kode === 'MC'; }), off = H.orang.filter(function (p) { return p.off; });
  const tglPanjang = Number(tanggal.slice(8)) + ' ' + ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][Number(tanggal.slice(5, 7)) - 1] + ' ' + tanggal.slice(0, 4);
  const blok = function (kode, orang3) {
    const rows = []; let jamLalu = '';
    H.tpl.filter(function (t) { return t.shift === kode; }).forEach(function (t) {
      const dn = H.done[t.id] || {}, auto = !!H.auto[t.auto], adaCek = Object.keys(dn).length > 0;
      let pertama = true;
      const v = orang3.map(function (p) {
        if (!p || p.ids.indexOf(t.id) < 0) return '';
        if (t.tipe === 'semua') return !!dn[p.key];
        const x = !!dn[p.key] || (!adaCek && auto && pertama); pertama = false; return x;
      });
      rows.push([t.jam === jamLalu ? '' : t.jam, t.tugas + (auto && !adaCek ? ' ✓ otomatis' : '')].concat(v));
      jamLalu = t.jam;
    });
    return rows;
  };
  const k3 = pd[2] || mid[0] || null, s3 = sb[2] || mid[pd[2] ? 0 : 1] || (pd[2] ? null : mid[0]) || null; // kolom ke-3: orang ke-3 di shift itu, kalau tidak ada: middle
  const lab3 = function (p, sh) { return p ? p.nama.split(' ')[0].toUpperCase() : (off.map(function (o) { return o.nama.split(' ')[0].toUpperCase(); }).join(', ') || '-'); };
  const kiri = blok('PD', [pd[0], pd[1], k3]), kanan = blok('SB', [sb[0], sb[1], s3]);
  const n = Math.max(kiri.length, kanan.length);
  const head = [
    ['', tglPanjang, '', 'SHIFT PAGI', '', k3 ? (pd.indexOf(k3) >= 0 ? 'SHIFT PAGI' : 'MIDDLE') : 'OFF', '', tglPanjang, '', 'SHIFT SIANG', '', s3 ? (sb.indexOf(s3) >= 0 ? 'SHIFT SIANG' : 'MIDDLE') : 'OFF'],
    ['', 'WAKTU', 'LIST', '', '', '', '', 'WAKTU', 'LIST', '', '', ''],
    ['', 'SHIFT PAGI', '', pd[0] ? pd[0].nama.split(' ')[0].toUpperCase() : 'ORANG 1', pd[1] ? pd[1].nama.split(' ')[0].toUpperCase() : 'ORANG 2', lab3(k3),
      '', 'SHIFT SIANG', '', sb[0] ? sb[0].nama.split(' ')[0].toUpperCase() : 'ORANG 3', sb[1] ? sb[1].nama.split(' ')[0].toUpperCase() : 'ORANG 4', lab3(s3)]
  ];
  const body = [];
  for (let i = 0; i < n; i++) { const a = kiri[i] || ['', '', '', '', ''], b = kanan[i] || ['', '', '', '', '']; body.push([''].concat(a, [''], b)); }
  const ketP = H.orang.filter(function (p) { return p.ket; }).map(function (p) { return p.nama.split(' ')[0].toUpperCase() + ': ' + p.ket.ket; }).join(' · ');
  const all = head.concat(body, [['', 'KETERANGAN (TIDAK TERCHECKLIST)', ketP, '', '', '', '', 'OFF', off.map(function (p) { return p.nama + (p.kode ? ' (' + p.kode + ')' : ''); }).join(', '), '', '', '']]);
  if (sh.getMaxRows() < all.length + 2) sh.insertRowsAfter(sh.getMaxRows(), all.length + 2 - sh.getMaxRows());
  sh.getRange(2, 1, all.length, 12).setValues(all.map(function (r) { return r.map(function (v) { return v === true ? true : v === false ? false : v; }); }));
  // checkbox untuk sel TRUE/FALSE
  for (let i = 0; i < body.length; i++) {
    [3, 4, 5, 9, 10, 11].forEach(function (c) { const v = body[i][c]; if (v === true || v === false) sh.getRange(5 + i, c + 1).insertCheckboxes(); });
  }
  sh.getRange(2, 2, 3, 11).setFontWeight('bold');
  sh.getRange(4, 2, 1, 5).setBackground('#FCE5CD'); sh.getRange(4, 8, 1, 5).setBackground('#C9DAF8');
  sh.getRange(4, 2, body.length + 1, 5).setBorder(true, true, true, true, true, true);
  sh.getRange(4, 8, body.length + 1, 5).setBorder(true, true, true, true, true, true);
  [20, 110, 360, 80, 80, 80, 20, 110, 360, 80, 80, 80].forEach(function (w, c) { sh.setColumnWidth(c + 1, w); });
  sh.getRange(5, 2, body.length, 11).setVerticalAlignment('middle').setWrap(true);
  return sh;
}
function todoSheetSync_() {
  const p = PropertiesService.getScriptProperties(), d = jsonOr_(p.getProperty('TODO_DIRTY'), {}), hari = Object.keys(d);
  const t = today_();
  if (p.getProperty('TODO_HARI_AKHIR') !== t && hari.indexOf(t) < 0) hari.push(t); // tab hari ini dibuat sekali walau belum ada centang
  p.setProperty('TODO_DIRTY', '{}');
  hari.sort().slice(-4).forEach(function (h) { try { todoSheetHari_(h); if (h === t) p.setProperty('TODO_HARI_AKHIR', t); } catch (e) { Logger.log('todo sheet ' + h + ': ' + e); } });
}

/* ===================== HTTP ===================== */

function doGet() {
  return json_({ ok: true, app: 'Basecamp ' + CFG.STORE });
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const fn = API[req.action];
    if (!fn) throw new Error('Aksi tidak dikenal: ' + req.action);
    out = { ok: true, data: fn(req) };
    // notifikasi penting langsung dikirim ke HP (tanpa menunggu pengecekan 15 menit)
    const seg = PUSH_SEGERA_AKSI[req.action];
    if (seg) seg(req).forEach(function (t) { PUSH_SEGERA[t] = 1; });
    if (Object.keys(PUSH_SEGERA).length) { try { pushUntuk_(Object.keys(PUSH_SEGERA)); } catch (e) { Logger.log('push segera: ' + e); } }
  } catch (err) {
    const msg = String((err && err.message) || err);
    out = { ok: false, auth: msg.indexOf('AUTH:') === 0, error: msg.replace(/^AUTH:\s*/, '') };
  }
  return json_(out);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== API ===================== */

const API = {
  register: function (req) {
    const username = cleanUser_(req.username);
    const nama = String(req.nama || '').trim().slice(0, 60);
    const pw = String(req.password || '');
    if (!/^[a-z0-9._]{3,20}$/.test(username)) throw new Error('Username 3–20 karakter: huruf kecil, angka, titik atau garis bawah');
    if (nama.length < 2) throw new Error('Nama lengkap wajib diisi');
    if (pw.length < 6) throw new Error('Password minimal 6 karakter');
    return withLock_(function () {
      const users = read_('users');
      if (users.some(function (u) { return u.username === username; })) throw new Error('Username sudah dipakai');
      const first = users.length === 0;
      const salt = Utilities.getUuid();
      append_('users', {
        username: username, nama: nama, hash: hash_(pw, salt), salt: salt,
        role: first ? 'admin' : 'staf', status: first ? 'aktif' : 'menunggu',
        dibuat: now_(), disetujui_oleh: first ? '(admin pertama)' : '', login_terakhir: ''
      });
      log_(username, 'daftar', nama);
      return { status: first ? 'aktif' : 'menunggu', role: first ? 'admin' : 'staf' };
    });
  },

  login: function (req) {
    const username = cleanUser_(req.username);
    const u = read_('users').filter(function (x) { return x.username === username; })[0];
    if (!u || hash_(String(req.password || ''), u.salt) !== u.hash) throw new Error('Username atau password salah');
    if (u.status === 'menunggu') throw new Error('Akun Anda masih menunggu persetujuan admin');
    if (u.status !== 'aktif') throw new Error('Akun Anda dinonaktifkan. Hubungi admin.');
    const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    const exp = Utilities.formatDate(new Date(Date.now() + CFG.SESSION_DAYS * 864e5), CFG.TZ, 'yyyy-MM-dd HH:mm:ss');
    withLock_(function () {
      const now = now_();
      const keep = read_('sessions').filter(function (s) { return String(s.kedaluwarsa) > now; });
      keep.push({ token: token, username: username, kedaluwarsa: exp });
      writeAll_('sessions', keep);
      updateRow_('users', 'username', username, { login_terakhir: now });
      log_(username, 'login', '');
    });
    return { token: token, user: publicUser_(u) };
  },

  logout: function (req) {
    const t = String(req.token || '');
    if (!t) return true;
    withLock_(function () {
      writeAll_('sessions', read_('sessions').filter(function (s) { return s.token !== t; }));
    });
    return true;
  },

  me: function (req) {
    const u = auth_(req);
    const out = publicUser_(u);
    if (u.role === 'admin') out.menunggu = read_('users').filter(function (x) { return x.status === 'menunggu'; }).length;
    return out;
  },

  changePassword: function (req) {
    const u = auth_(req);
    if (hash_(String(req.oldPassword || ''), u.salt) !== u.hash) throw new Error('Password lama salah');
    const pw = String(req.newPassword || '');
    if (pw.length < 6) throw new Error('Password baru minimal 6 karakter');
    const salt = Utilities.getUuid();
    withLock_(function () { updateRow_('users', 'username', u.username, { hash: hash_(pw, salt), salt: salt }); });
    return true;
  },

  /* ---------- admin ---------- */
  users: function (req) {
    auth_(req, true);
    return read_('users').map(function (u) {
      return {
        username: u.username, nama: u.nama, role: u.role, status: u.status,
        dibuat: String(u.dibuat), disetujui_oleh: String(u.disetujui_oleh), login_terakhir: String(u.login_terakhir),
        nama_jadwal: String(u.nama_jadwal || '')
      };
    });
  },

  setUserStatus: function (req) {
    const a = auth_(req, true);
    const target = cleanUser_(req.username);
    if (target === a.username) throw new Error('Tidak bisa mengubah status akun sendiri');
    if (['aktif', 'nonaktif'].indexOf(req.status) < 0) throw new Error('Status tidak dikenal');
    return withLock_(function () {
      const patch = { status: req.status };
      if (req.status === 'aktif') patch.disetujui_oleh = a.username;
      if (!updateRow_('users', 'username', target, patch)) throw new Error('User tidak ditemukan');
      if (req.status === 'nonaktif') {
        writeAll_('sessions', read_('sessions').filter(function (s) { return s.username !== target; }));
      }
      log_(a.username, 'status akun', target + ' → ' + req.status);
      return true;
    });
  },

  resetPassword: function (req) {
    const a = auth_(req, true);
    const target = cleanUser_(req.username);
    if (target === a.username) throw new Error('Untuk akun sendiri, pakai menu Ganti password');
    const temp = randomPassword_();
    const salt = Utilities.getUuid();
    return withLock_(function () {
      if (!updateRow_('users', 'username', target, { hash: hash_(temp, salt), salt: salt })) throw new Error('User tidak ditemukan');
      writeAll_('sessions', read_('sessions').filter(function (s) { return s.username !== target; }));
      log_(a.username, 'reset password', target);
      return { password: temp };
    });
  },

  /* ---------- data ---------- */
  info: function (req) {
    auth_(req);
    const ups = read_('uploads');
    const last = ups.length ? ups[ups.length - 1] : null;
    return {
      store: CFG.STORE, storeName: CFG.STORE_NAME,
      dataSampai: latestDate_(),
      unggahTerakhir: last ? {
        waktu: String(last.waktu), username: last.username, nama: namaUser_(last.username),
        dari: String(last.dari), sampai: String(last.sampai),
        baru: Number(last.invoice_baru), diperbarui: Number(last.invoice_diperbarui), sama: Number(last.invoice_sama)
      } : null
    };
  },

  uploads: function (req) {
    auth_(req);
    const names = {};
    read_('users').forEach(function (u) { names[u.username] = u.nama; });
    return read_('uploads').slice(-30).reverse().map(function (r) {
      return {
        waktu: String(r.waktu), username: r.username, nama: names[r.username] || r.username,
        file: r.nama_file, dari: String(r.dari), sampai: String(r.sampai), baris: Number(r.baris),
        baru: Number(r.invoice_baru), diperbarui: Number(r.invoice_diperbarui), sama: Number(r.invoice_sama)
      };
    });
  },

  upload: function (req) {
    const u = auth_(req);
    const rows = req.rows || [];
    if (!rows.length) throw new Error('File tidak berisi transaksi');
    const lokasi = String(req.lokasi || '');
    if (lokasi && lokasi.indexOf(CFG.STORE) < 0) throw new Error('File ini bukan DSR toko ' + CFG.STORE + ' (' + lokasi + ')');
    const N = DSR_FIELDS.length;
    rows.forEach(function (r, i) {
      if (!Array.isArray(r) || r.length !== N) throw new Error('Format baris ke-' + (i + 1) + ' tidak sesuai. Muat ulang halaman lalu coba lagi.');
      if (!r[0]) throw new Error('Baris ke-' + (i + 1) + ' tidak punya nomor invoice');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r[2]))) throw new Error('Tanggal baris ke-' + (i + 1) + ' tidak terbaca');
    });
    return simpanDsr_(rows, u, req.fileName);
  },

  monitoring: function (req) {
    auth_(req);
    const latest = latestDate_();
    const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : latest;
    const bulan = tanggal.slice(0, 7);
    syncTargetIfNeeded_(bulan);
    syncTrafficIfNeeded_();
    return cached_('mon_' + tanggal, 300, function () {
      const t = read_('targets').filter(function (x) { return String(x.bulan) === bulan; })[0];
      const bobot = {};
      read_('bobot').forEach(function (b) {
        const d = String(b.tanggal);
        if (d.slice(0, 7) === bulan) bobot[d] = { harian: Number(b.harian), kumulatif: Number(b.kumulatif) };
      });
      return {
        tanggal: tanggal, bulan: bulan, dataSampai: latest,
        store: CFG.STORE, storeName: CFG.STORE_NAME,
        target: t ? Number(t.target) : null, targetSumber: t ? String(t.sumber) : null,
        bobot: bobot,
        harian: ringkasan_().filter(function (r) { return r.tanggal.slice(0, 7) === bulan; }),
        traffic: trafficMap_(bulan)
      };
    });
  },

  jadwal: function (req) {
    auth_(req);
    return readJadwal_(Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd'));
  },

  /* Satu request untuk pemuatan awal halaman (beranda): menghemat beberapa
   * kali bolak-balik ke Apps Script. Struktur: { user, notif, jadwal, mon }. */
  bootstrap: function (req) {
    const u = auth_(req);
    const out = { user: publicUser_(u) };
    if (u.role === 'admin') {
      out.user.menunggu = read_('users').filter(function (x) { return x.status === 'menunggu'; }).length;
    }
    out.notif = API.notif(req);
    out.jadwal = readJadwal_(Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd'));
    out.mon = API.monitoring(req);
    return out;
  },

  /* ---------- Cek kas till ---------- */
  settings: function (req) {
    auth_(req);
    return settings_();
  },

  setSetting: function (req) {
    const a = auth_(req, true);
    const key = String(req.key || '');
    if (!Object.prototype.hasOwnProperty.call(SETTING_DEFAULTS, key)) throw new Error('Pengaturan tidak dikenal');
    const val = Number(req.value);
    if (!isFinite(val) || val < 0) throw new Error('Nilai harus angka 0 atau lebih');
    return withLock_(function () {
      const rows = read_('settings');
      const ex = rows.filter(function (r) { return String(r.key) === key; })[0];
      if (ex) { ex.value = val; ex.diperbarui = now_(); ex.oleh = a.username; }
      else rows.push({ key: key, value: val, diperbarui: now_(), oleh: a.username });
      writeAll_('settings', rows);
      log_(a.username, 'ubah pengaturan', key + ' = ' + val);
      return settings_();
    });
  },

  kasSave: function (req) {
    const u = auth_(req);
    const counts = req.pecahan || {};
    const clean = {};
    let fisik = 0;
    PECAHAN.forEach(function (p) {
      const n = Number(counts[p] || 0);
      if (!isFinite(n) || n < 0 || Math.floor(n) !== n || n > 100000) throw new Error('Jumlah lembar pecahan ' + p + ' tidak valid');
      if (n) clean[p] = n;
      fisik += n * p;
    });
    const pos = POS_KAS.indexOf(req.pos) >= 0 ? req.pos : 'till';
    const tunai = pos === 'till' ? Number(req.penjualanTunai || 0) : 0;
    if (!isFinite(tunai) || tunai < 0) throw new Error('Penjualan tunai tidak valid');
    const perubahan = (req.perubahan || []).map(function (x, i) {
      const jenis = x && x.jenis === 'masuk' ? 'masuk' : 'keluar';
      const jumlah = Number(x && x.jumlah);
      const ket = String((x && x.ket) || '').trim().slice(0, 200);
      if (!isFinite(jumlah) || jumlah <= 0) throw new Error('Jumlah perubahan kas ke-' + (i + 1) + ' tidak valid');
      if (!ket) throw new Error('Keterangan perubahan kas ke-' + (i + 1) + ' wajib diisi');
      return { jenis: jenis, jumlah: Math.round(jumlah), ket: ket };
    });
    const masuk = perubahan.filter(function (x) { return x.jenis === 'masuk'; }).reduce(function (s, x) { return s + x.jumlah; }, 0);
    const keluar = perubahan.filter(function (x) { return x.jenis === 'keluar'; }).reduce(function (s, x) { return s + x.jumlah; }, 0);
    const set = settings_();
    // Till: modal + tunai ± perubahan · Floating Cash: standar ± perubahan · Store Safe & Petty Cash: dicatat saja
    const modal = pos === 'till' ? set.modal_till : pos === 'floating' ? set.floating_cash : null;
    const seharusnya = modal == null ? null : modal + tunai + masuk - keluar;
    const selisih = seharusnya == null ? null : fisik - seharusnya;
    const catatan = String(req.catatan || '').trim().slice(0, 300);
    if (selisih && !catatan) throw new Error('Ada selisih, isi catatan penjelasannya dulu');
    const now = new Date();
    const rec = {
      id: Utilities.formatDate(now, CFG.TZ, 'yyyyMMdd-HHmmss') + '-' + pos + '-' + u.username,
      tanggal: Utilities.formatDate(now, CFG.TZ, 'yyyy-MM-dd'), waktu: now_(),
      username: u.username, nama: u.nama, pecahan: JSON.stringify(clean), total_fisik: fisik,
      modal: modal == null ? '' : modal, penjualan_tunai: Math.round(tunai), masuk: masuk, keluar: keluar,
      perubahan: JSON.stringify(perubahan), seharusnya: seharusnya == null ? '' : seharusnya,
      selisih: selisih == null ? '' : selisih, catatan: catatan, pos: pos
    };
    withLock_(function () {
      append_('kas', rec);
      log_(u.username, 'cek kas ' + POS_NAMA[pos], 'fisik ' + fisik + (selisih == null ? '' : ', selisih ' + selisih));
      if (selisih) notif_('admin', 'cek', 'kas', 'Selisih ' + POS_NAMA[pos] + ' ' + (selisih > 0 ? 'lebih' : 'kurang') + ' Rp' + rupiah_(Math.abs(selisih)),
        u.nama + ' · ' + rec.waktu.slice(11, 16) + (catatan ? ' · ' + catatan : ''), '#/kas-rekap');
    });
    return kasOut_(rec);
  },

  kasList: function (req) {
    auth_(req);
    const tgl = /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd');
    const pos = POS_KAS.indexOf(req.pos) >= 0 ? req.pos : 'till';
    const all = read_('kas').filter(function (r) { return (String(r.pos || '') || 'till') === pos; });
    const days = {};
    all.forEach(function (r) { days[String(r.tanggal)] = 1; });
    return {
      tanggal: tgl, pos: pos,
      tanggalTersedia: Object.keys(days).sort().reverse().slice(0, 60),
      list: all.filter(function (r) { return String(r.tanggal) === tgl; }).map(kasOut_).reverse()
    };
  },

  kasRekap: function (req) {
    auth_(req);
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM');
    const by = {};
    const months = {};
    read_('kas').forEach(function (r) {
      months[String(r.tanggal).slice(0, 7)] = 1;
      if (String(r.tanggal).slice(0, 7) !== bulan) return;
      const pos = String(r.pos || '') || 'till';
      const k = r.username + '|' + pos;
      const o = by[k] || (by[k] = { username: r.username, nama: r.nama, pos: pos, hitungan: 0, adaSelisih: 0, kurang: 0, lebih: 0 });
      o.hitungan++;
      if (r.selisih !== '' && Number(r.selisih) !== 0) {
        o.adaSelisih++;
        if (Number(r.selisih) < 0) o.kurang += -Number(r.selisih); else o.lebih += Number(r.selisih);
      }
    });
    return { bulan: bulan, bulanTersedia: Object.keys(months).sort().reverse(), list: Object.keys(by).map(function (k) { return by[k]; }) };
  }
};

const POS_KAS = ['till', 'safe', 'floating', 'petty'];
const POS_NAMA = { till: 'Till', safe: 'Store Safe', floating: 'Floating Cash', petty: 'Petty Cash' };

function settings_() {
  const out = {};
  Object.keys(SETTING_DEFAULTS).forEach(function (k) { out[k] = SETTING_DEFAULTS[k]; });
  read_('settings').forEach(function (r) { if (Object.prototype.hasOwnProperty.call(SETTING_DEFAULTS, String(r.key)) && r.value !== '') out[String(r.key)] = Number(r.value); });
  return out;
}

function kasOut_(r) {
  let pec = {}, per = [];
  try { pec = JSON.parse(String(r.pecahan || '{}')); } catch (e) {}
  try { per = JSON.parse(String(r.perubahan || '[]')); } catch (e) {}
  const nn = function (v) { return v === '' || v == null ? null : Number(v); };
  return {
    id: String(r.id), tanggal: String(r.tanggal), waktu: String(r.waktu), username: r.username, nama: r.nama,
    pos: String(r.pos || '') || 'till',
    pecahan: pec, totalFisik: Number(r.total_fisik), modal: nn(r.modal), penjualanTunai: Number(r.penjualan_tunai) || 0,
    masuk: Number(r.masuk) || 0, keluar: Number(r.keluar) || 0, perubahan: per,
    seharusnya: nn(r.seharusnya), selisih: nn(r.selisih), catatan: String(r.catatan || '')
  };
}

/* ===================== Rumus sales (sama dengan Integrated Hub Jateng 01) ===================== */

/** Baris yang dihitung sebagai sales (sama dengan Monitoring Sales Integrated Hub Jateng 01):
 *  barang dagangan brand EIGER. Tidak dihitung: paper bag, voucher (Eiger Voucher), barang bukan jual
 *  berkode 98…, serta jasa seperti reparasi & packing WAB/ECOM. */
function isSalesLine_(r) {
  return String(r.brand).trim().toUpperCase() === 'EIGER' && !/^98/.test(String(r.sku).trim())
    && !/PAPER\s*BAG|VOUCHER/i.test(String(r.nama_sku)) && String(r.kat4).trim().toUpperCase() !== 'VOUCHER';
}
const RUMUS_SALES = '2'; // naikkan bila rumus berubah → ringkasan dihitung ulang otomatis

/** Ringkasan per tanggal: bruto (Gross Amount), netto (Net Amount), transaksi (invoice unik), qty.
 *  Retur (qty minus) ikut mengurangi. */
function aggregateDaily_(rows) {
  const by = {};
  rows.forEach(function (r) {
    if (!isSalesLine_(r)) return;
    const d = String(r.tanggal);
    const o = by[d] || (by[d] = { tanggal: d, bruto: 0, netto: 0, qty: 0, inv: {} });
    o.bruto += Number(r.gross) || 0;
    o.netto += Number(r.net) || 0;
    o.qty += Number(r.qty) || 0;
    o.inv[String(r.invoice)] = 1;
  });
  return Object.keys(by).sort().map(function (d) {
    const o = by[d];
    return { tanggal: d, bruto: Math.round(o.bruto), netto: Math.round(o.netto), qty: o.qty, trx: Object.keys(o.inv).length };
  });
}

/* ===================== Gabung unggahan (anti-dobel per invoice) ===================== */

function mergeDsr_(existing, rows, id) {
  const N = DSR_FIELDS.length;
  const norm = function (v) { return v == null ? '' : String(v); };
  const sig = function (arr) { return arr.map(function (r) { return r.slice(0, N).map(norm).join('\u0001'); }).sort().join('\u0002'); };

  const incoming = {};
  rows.forEach(function (r) { (incoming[r[0]] = incoming[r[0]] || []).push(r); });
  const exByInv = {};
  existing.forEach(function (o) {
    const k = String(o.invoice);
    (exByInv[k] = exByInv[k] || []).push(DSR_FIELDS.map(function (f) { return o[f]; }));
  });

  let baru = 0, diperbarui = 0, sama = 0;
  const changed = {};
  Object.keys(incoming).forEach(function (inv) {
    if (!exByInv[inv]) { baru++; changed[inv] = 1; }
    else if (sig(exByInv[inv]) === sig(incoming[inv])) sama++;
    else { diperbarui++; changed[inv] = 1; }
  });

  let dari = null, sampai = null;
  rows.forEach(function (r) { const d = String(r[2]); if (!dari || d < dari) dari = d; if (!sampai || d > sampai) sampai = d; });

  const out = { id: id, baru: baru, diperbarui: diperbarui, sama: sama, dari: dari, sampai: sampai, changed: Object.keys(changed).length > 0, all: null };
  if (out.changed) {
    const keep = existing.filter(function (o) { return !changed[String(o.invoice)]; });
    const add = [];
    Object.keys(changed).forEach(function (inv) {
      incoming[inv].forEach(function (r) {
        const o = {};
        DSR_FIELDS.forEach(function (f, i) { o[f] = r[i]; });
        o.upload_id = id;
        add.push(o);
      });
    });
    out.all = keep.concat(add).sort(function (a, b) {
      const ka = String(a.tanggal) + ' ' + String(a.jam) + ' ' + String(a.invoice);
      const kb = String(b.tanggal) + ' ' + String(b.jam) + ' ' + String(b.invoice);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
  }
  return out;
}

/* ===================== Target & bobot dari sheet Jateng 01 ===================== */

function hariDalamBulan_(bulan) { return new Date(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)), 0).getDate(); }
/** Bobot harian cadangan untuk bulan yang belum ada di tab Target Jateng 01: pola rata-rata per hari (Senin..Minggu)
 *  dari bulan-bulan yang sudah ada; kalau belum ada riwayat, dibagi rata. Akan tertimpa otomatis begitu Jateng 01 terbit. */
function bobotCadangan_(bulan) {
  const semua = read_('bobot');
  if (semua.some(function (x) { return String(x.tanggal).slice(0, 7) === bulan; })) return 0;
  const jum = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0], perBulan = {};
  semua.forEach(function (x) { const m = String(x.tanggal).slice(0, 7); (perBulan[m] = perBulan[m] || []).push(x); });
  Object.keys(perBulan).forEach(function (m) {
    const rows = perBulan[m], nh = hariDalamBulan_(m);
    if (rows.length < nh - 1) return;
    rows.forEach(function (x) {
      const d = String(x.tanggal), w = new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).getDay();
      const h = Number(x.harian); if (!(h > 0)) return;
      jum[w] += h * nh; cnt[w]++;
    });
  });
  const nh = hariDalamBulan_(bulan), y = Number(bulan.slice(0, 4)), mo = Number(bulan.slice(5, 7)) - 1;
  const w = [];
  for (let i = 1; i <= nh; i++) { const g = new Date(y, mo, i).getDay(); w.push(cnt[g] ? jum[g] / cnt[g] : 1); }
  const tot = w.reduce(function (a, b) { return a + b; }, 0);
  let kum = 0;
  const baru = w.map(function (x, i) { const h = x / tot; kum += h; return { tanggal: bulan + '-' + ('0' + (i + 1)).slice(-2), harian: Math.round(h * 1e6) / 1e6, kumulatif: Math.round(Math.min(1, kum) * 1e6) / 1e6 }; });
  withLock_(function () {
    const b = read_('bobot').filter(function (x) { return String(x.tanggal).slice(0, 7) !== bulan; }).concat(baru)
      .sort(function (a, c) { return String(a.tanggal) < String(c.tanggal) ? -1 : 1; });
    writeAll_('bobot', b);
  });
  return baru.length;
}

function syncTargetIfNeeded_(bulan) {
  const cache = CacheService.getScriptCache();
  const key = 'sync_' + bulan;
  if (cache.get(key)) return;
  try { syncTarget_(); } catch (e) { Logger.log('Sync target gagal: ' + e); }
  cache.put(key, '1', 3600);
}

/** Membaca tab Target: total target toko ini + tabel bobot (Daily Ratio, Cumm. Ratio) bulan berjalan. */
function syncTarget_() {
  const sh = SpreadsheetApp.openById(CFG.TARGET_SHEET_ID).getSheetByName('Target');
  if (!sh) throw new Error('Tab Target tidak ditemukan');
  const v = sh.getDataRange().getValues();
  const head = v[0].map(function (x) { return String(x).trim().toLowerCase(); });
  const iTotal = head.indexOf('total');
  let target = null;
  v.forEach(function (r) { if (String(r[0]).trim() === CFG.STORE && iTotal >= 0) target = num_(r[iTotal]); });

  const bobot = [];
  for (let i = 0; i < v.length; i++) {
    if (String(v[i][0]).trim().toLowerCase() === 'date' && /cumm/i.test(String(v[i][3]))) {
      for (let j = i + 1; j < v.length; j++) {
        const d = toIsoDate_(v[j][0]);
        if (!d) break;
        bobot.push({ tanggal: d, harian: pct_(v[j][2]), kumulatif: pct_(v[j][3]) });
      }
      break;
    }
  }
  if (!bobot.length) throw new Error('Tabel bobot (Date / Daily Ratio / Cumm. Ratio) tidak ditemukan di tab Target');
  const bulan = bobot[0].tanggal.slice(0, 7);

  const sebelum = JSON.stringify([read_('bobot').filter(function (x) { return String(x.tanggal).slice(0, 7) === bulan; }).map(function (x) { return [String(x.tanggal), Number(x.harian), Number(x.kumulatif)]; }),
    read_('targets').filter(function (x) { return String(x.bulan) === bulan; }).map(function (x) { return Number(x.target); })]);
  withLock_(function () {
    const b = read_('bobot').filter(function (x) { return String(x.tanggal).slice(0, 7) !== bulan; }).concat(bobot)
      .sort(function (a, c) { return String(a.tanggal) < String(c.tanggal) ? -1 : 1; });
    writeAll_('bobot', b);
    if (target != null) {
      const ts = read_('targets');
      const ex = ts.filter(function (x) { return String(x.bulan) === bulan; })[0];
      if (!ex) ts.push({ bulan: bulan, target: target, sumber: 'Target Jateng 01', diperbarui: now_() });
      else if (String(ex.sumber) !== 'manual') { ex.target = target; ex.sumber = 'Target Jateng 01'; ex.diperbarui = now_(); }
      ts.sort(function (a, c) { return String(a.bulan) < String(c.bulan) ? -1 : 1; });
      writeAll_('targets', ts);
    }
  });
  const sesudah = JSON.stringify([read_('bobot').filter(function (x) { return String(x.tanggal).slice(0, 7) === bulan; }).map(function (x) { return [String(x.tanggal), Number(x.harian), Number(x.kumulatif)]; }),
    read_('targets').filter(function (x) { return String(x.bulan) === bulan; }).map(function (x) { return Number(x.target); })]);
  if (sebelum !== sesudah) bumpVersion_(); // target/bobot berubah → Monitoring langsung pakai angka baru
  return { bulan: bulan, target: target, hari: bobot.length };
}

/* ===================== Jadwal ===================== */

const MON_ = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MEI: 5, MAY: 5, JUN: 6, JUL: 7, AGS: 8, AGU: 8, AUG: 8, SEP: 9, OKT: 10, OCT: 10, NOV: 11, DES: 12, DEC: 12 };
const WD_ = { MG: 0, SN: 1, SL: 2, RB: 3, KM: 4, JM: 5, SB: 6 };

function monthsFromName_(name) {
  const parts = String(name).toUpperCase().replace(/[^A-Z0-9\- ]/g, ' ').split(/[-\s]+/).filter(Boolean);
  const ms = [];
  parts.forEach(function (p) { const m = MON_[p.slice(0, 3)]; if (m && /^[A-Z]/.test(p)) ms.push(m); });
  return ms.slice(0, 2);
}

function parseJadwal_(v, months, name, today) {
  const days = v[0] || [], hari = v[2] || [];
  const nowY = Number(today.slice(0, 4));
  const yMatch = String(name).match(/20\d\d/);
  let year = yMatch ? Number(yMatch[0]) : nowY;
  const d1 = Number(days[1]), wd = WD_[String(hari[1] || '').trim().toUpperCase()];
  if (!yMatch && wd != null && d1) {
    const c = [];
    for (let y = nowY - 3; y <= nowY + 1; y++) if (new Date(Date.UTC(y, months[0] - 1, d1)).getUTCDay() === wd) c.push(y);
    if (c.length) year = c.sort(function (a, b) { return Math.abs(a - nowY) - Math.abs(b - nowY); })[0];
  }
  const dates = [], hariList = [];
  let mi = 0, prev = 0;
  for (let c = 1; c < days.length; c++) {
    const d = Number(String(days[c]).trim());
    if (!d || d > 31) { dates.push(null); hariList.push(null); continue; }
    if (d < prev && mi < months.length - 1) mi++;
    prev = d;
    let y = year;
    if (mi > 0 && months[mi] < months[0]) y = year + 1;
    dates.push(y + '-' + pad_(months[mi]) + '-' + pad_(d));
    hariList.push(String(hari[c] || '').trim());
  }
  const staff = [];
  for (let r = 3; r < v.length; r++) {
    const nama = String(v[r][0] || '').trim();
    if (!nama) break;
    const shifts = [];
    dates.forEach(function (t, i) { if (t) shifts.push(String(v[r][i + 1] || '').trim().toUpperCase()); });
    staff.push({ nama: nama, shift: shifts });
  }
  return { tab: name, tanggal: dates.filter(Boolean), hari: hariList.filter(function (x, i) { return dates[i]; }), staf: staff };
}

function readJadwal_(today) {
  const ss = SpreadsheetApp.openById(CFG.JADWAL_SHEET_ID);
  const sheets = ss.getSheets().slice().reverse();
  let first = null, checked = 0;
  for (let i = 0; i < sheets.length && checked < 5; i++) {
    const s = sheets[i];
    const months = monthsFromName_(s.getName());
    if (!months.length) continue;
    checked++;
    const v = s.getRange('B2:AJ16').getDisplayValues();
    const p = parseJadwal_(v, months, s.getName(), today);
    if (!p.staf.length || !p.tanggal.length) continue;
    if (p.tanggal.indexOf(today) >= 0) { p.hariIni = today; return p; }
    if (!first) first = p;
  }
  if (first) first.hariIni = today;
  return first || { tab: null, tanggal: [], hari: [], staf: [], hariIni: today };
}

/* ===================== Helpers ===================== */

function auth_(req, needAdmin) {
  const t = String(req.token || '');
  if (!t) throw new Error('AUTH: Silakan masuk dulu');
  const ses = readCached_('sessions', 30).filter(function (s) { return s.token === t; })[0];
  if (!ses || String(ses.kedaluwarsa) < now_()) throw new Error('AUTH: Sesi berakhir, silakan masuk lagi');
  const u = readCached_('users', 60).filter(function (x) { return x.username === ses.username; })[0];
  if (!u || u.status !== 'aktif') throw new Error('AUTH: Akun tidak aktif');
  if (needAdmin && u.role !== 'admin') throw new Error('Menu ini khusus admin');
  return u;
}

function publicUser_(u) { return { username: u.username, nama: u.nama, role: u.role }; }
function namaUser_(username) { const u = readCached_('users', 60).filter(function (x) { return x.username === username; })[0]; return u ? u.nama : username; }
function cleanUser_(u) { return String(u || '').trim().toLowerCase(); }
function now_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss'); }
function pad_(n) { return (n < 10 ? '0' : '') + n; }
function uploadId_(username) { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMdd-HHmmss') + '-' + username; }

function hash_(pw, salt) {
  let h = salt + '|' + pw;
  for (let i = 0; i < CFG.HASH_ROUNDS; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h, Utilities.Charset.UTF_8));
  }
  return h;
}

function randomPassword_() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

function num_(x) {
  if (typeof x === 'number') return x;
  const s = String(x).replace(/[^0-9.\-]/g, '');
  return s ? Number(s) : null;
}
function pct_(x) {
  if (typeof x === 'number') return x;
  const s = String(x).trim();
  const n = Number(s.replace('%', '').replace(',', '.'));
  return isNaN(n) ? null : (s.indexOf('%') >= 0 ? n / 100 : n);
}
function toIsoDate_(x) {
  if (x instanceof Date) return Utilities.formatDate(x, CFG.TZ, 'yyyy-MM-dd');
  const m = String(x).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + pad_(Number(m[1])) + '-' + pad_(Number(m[2]));
  const m2 = String(x).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m2 ? m2[0] : null;
}

function latestDate_() {
  const s = sh_('dsr');
  const last = s.getLastRow();
  if (last < 2) return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd');
  // data disimpan urut tanggal, jadi baris terakhir = tanggal terbaru
  return String(s.getRange(last, TABS.dsr.indexOf('tanggal') + 1).getDisplayValue());
}

function withLock_(fn, ms) {
  const lock = LockService.getScriptLock();
  lock.waitLock(ms || 30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function sh_(n) {
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName(n);
  if (!s) {
    if (!TABS[n]) throw new Error('Tab "' + n + '" tidak dikenal');
    // tab baru (mis. setelah pembaruan kode) dibuat otomatis
    s = ss.insertSheet(n);
    const h = TABS[n];
    s.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#0B1F5C').setFontColor('#FFFFFF');
    s.setFrozenRows(1);
    formatCols_(s, n, 1, s.getMaxRows());
  } else if (!HEADER_OK_[n] && TABS[n]) {
    // kolom baru ditambahkan di ujung setelah pembaruan kode: perbarui baris judul
    const h = TABS[n];
    const cur = s.getRange(1, 1, 1, h.length).getValues()[0].map(String);
    if (cur.join('|') !== h.join('|')) {
      if (s.getMaxColumns() < h.length) s.insertColumnsAfter(s.getMaxColumns(), h.length - s.getMaxColumns());
      s.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#0B1F5C').setFontColor('#FFFFFF');
      formatCols_(s, n, 2, Math.max(1, s.getMaxRows() - 1));
    }
  }
  HEADER_OK_[n] = true;
  return s;
}
const HEADER_OK_ = {};

function formatCols_(sh, name, startRow, count) {
  if (count < 1) return;
  const h = TABS[name];
  const nums = NUM_COLS[name] || [];
  h.forEach(function (k, i) {
    sh.getRange(startRow, i + 1, count, 1).setNumberFormat(nums.indexOf(k) >= 0 ? '0.########' : '@');
  });
}

function read_(n) {
  const s = sh_(n), h = TABS[n];
  const last = s.getLastRow();
  if (last < 2) return [];
  const v = s.getRange(2, 1, last - 1, h.length).getValues();
  return v.map(function (r) {
    const o = {};
    h.forEach(function (k, i) { o[k] = r[i]; });
    return o;
  });
}

/* Baca sheet dengan cache pendek — untuk tab yang sering dibaca & jarang berubah
 * (sessions, users). Otomatis batal saat tab itu ditulis (lihat bump di
 * writeAll_/append_/updateRow_). */
function readCached_(n, seconds) {
  const c = CacheService.getScriptCache();
  const k = 'rc_' + n + '_v' + (PropertiesService.getScriptProperties().getProperty('ver_rc') || '0');
  const hit = c.get(k);
  if (hit) { try { return JSON.parse(hit); } catch (e) { /* lanjut baca sheet */ } }
  const out = read_(n);
  try { c.put(k, JSON.stringify(out), seconds || 60); } catch (e) { /* terlalu besar */ }
  return out;
}

function invalidateReadCache_(n) {
  // hanya membatalkan cache akun/sesi — cache lain (monitoring, jadwal, dll.) tetap utuh saat ada yang login
  if (n === 'users' || n === 'sessions') {
    const p = PropertiesService.getScriptProperties();
    p.setProperty('ver_rc', String(Number(p.getProperty('ver_rc') || 0) + 1));
  }
  if (NF_TABS_[n]) bumpNf_();
  if (KAS_TABS_[n]) { const p = PropertiesService.getScriptProperties(); p.setProperty('ver_kas', String(Number(p.getProperty('ver_kas') || 0) + 1)); }
}
const KAS_TABS_ = { bap: 1, setoran: 1, pos_recv: 1, petty_log: 1, petty_care: 1, safe_care: 1, settings: 1 };
/* Tab yang memengaruhi isi lonceng notifikasi: ditulis → hitung ulang lonceng semua orang. */
const NF_TABS_ = { notifikasi: 1, request_jadwal: 1, tukar_shift: 1, users: 1, bin_upload: 1, handover: 1, handover_baca: 1,
  pengumuman: 1, pengumuman_baca: 1, feedback: 1, dsr: 1, settings: 1, bap: 1, setoran: 1, pos_recv: 1, petty_log: 1, petty_care: 1, safe_care: 1 };
function bumpNf_() {
  const p = PropertiesService.getScriptProperties();
  p.setProperty('ver_nf', String(Number(p.getProperty('ver_nf') || 0) + 1));
}

function writeAll_(n, objs) {
  const s = sh_(n), h = TABS[n];
  const last = s.getLastRow();
  if (last > 1) s.getRange(2, 1, last - 1, h.length).clearContent();
  if (!objs.length) { invalidateReadCache_(n); return; }
  const need = objs.length + 1;
  if (s.getMaxRows() < need) s.insertRowsAfter(s.getMaxRows(), need - s.getMaxRows());
  formatCols_(s, n, 2, objs.length);
  s.getRange(2, 1, objs.length, h.length).setValues(objs.map(function (o) {
    return h.map(function (k) { return o[k] == null ? '' : o[k]; });
  }));
  invalidateReadCache_(n);
}

function append_(n, o) {
  const s = sh_(n), h = TABS[n];
  const r = s.getLastRow() + 1;
  if (s.getMaxRows() < r) s.insertRowsAfter(s.getMaxRows(), 1);
  formatCols_(s, n, r, 1);
  s.getRange(r, 1, 1, h.length).setValues([h.map(function (k) { return o[k] == null ? '' : o[k]; })]);
  invalidateReadCache_(n);
}

function updateRow_(n, keyCol, keyVal, patch) {
  const s = sh_(n), h = TABS[n];
  const rows = read_(n);
  const i = rows.findIndex(function (r) { return String(r[keyCol]) === String(keyVal); });
  if (i < 0) return false;
  Object.keys(patch).forEach(function (k) { rows[i][k] = patch[k]; });
  s.getRange(i + 2, 1, 1, h.length).setValues([h.map(function (k) { return rows[i][k] == null ? '' : rows[i][k]; })]);
  invalidateReadCache_(n);
  return true;
}

/* =====================================================================
 * TAHAP 2: laporan sales, customer, stok, jadwal (request / tukar /
 * simpanan OFF), aktivitas, cadangan
 * ===================================================================== */

Object.assign(API, {
  /* ---------- laporan sales per bulan ---------- */
  laporan: function (req) {
    auth_(req);
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : latestDate_().slice(0, 7);
    return cached_('lap_' + bulan, 600, function () {
      const rows = dsrBulan_(bulan);
      const out = laporan_(rows);
      try { out.raHO = raHO_(rows, raToko_(bulan, rows)); } catch (e) { out.raHO = null; }
      out.bulan = bulan;
      out.dataSampai = latestDate_();
      out.bulanTersedia = bulanTersedia_();
      return out;
    });
  },

  customer: function (req) {
    auth_(req);
    return cached_('cust', 900, function () { return customer_(read_('dsr'), latestDate_()); });
  },

  stok: function (req) {
    auth_(req);
    const c = CacheService.getScriptCache();
    const hit = c.get('stok');
    if (hit && !req.segar) return JSON.parse(hit);
    const out = readSoh_();
    try { c.put('stok', JSON.stringify(out), 1800); } catch (e) {}
    return out;
  },

  /* ---------- aktivitas ---------- */
  aktivitas: function (req) {
    auth_(req, true);
    const names = namesMap_();
    return read_('aktivitas').slice(-300).reverse().map(function (r) {
      return { waktu: String(r.waktu), username: r.username, nama: names[r.username] || r.username, aksi: r.aksi, detail: String(r.detail || '') };
    });
  },

  /* ---------- nama di jadwal ---------- */
  tim: function (req) {
    const u = auth_(req);
    const j = readJadwal_(today_());
    const staf = j.staf.map(function (s) { return s.nama; });
    return {
      namaJadwal: staf,
      users: read_('users').filter(function (x) { return x.status === 'aktif'; }).map(function (x) {
        return { username: x.username, nama: x.nama, namaJadwal: resolveNamaJadwal_(x, staf) };
      }),
      saya: u.username
    };
  },

  setNamaJadwal: function (req) {
    const a = auth_(req, true);
    const target = cleanUser_(req.username);
    const nj = String(req.namaJadwal || '').trim();
    return withLock_(function () {
      if (!updateRow_('users', 'username', target, { nama_jadwal: nj })) throw new Error('User tidak ditemukan');
      log_(a.username, 'nama jadwal', target + ' → ' + (nj || '(otomatis)'));
      return true;
    });
  },

  /* ---------- request jadwal ---------- */
  reqList: function (req) {
    const u = auth_(req);
    const all = read_('request_jadwal').map(reqOut_);
    const today = today_();
    const cur = periodOf_(today);
    const next = periodOf_(addDays_(cur.end, 1));
    const sisa = simpananSaldo_(u.username);
    return {
      saya: all.filter(function (r) { return r.username === u.username; }).reverse(),
      semua: u.role === 'admin' ? all.slice().reverse() : null,
      // semua orang bisa melihat request tim (tanpa alasan) supaya tahu tanggal yang sudah diminta
      tim: (function () {
        const terbit = {};
        return all.filter(function (r) { return (r.status === 'menunggu' || r.status === 'disetujui') && String(r.tanggal) >= addDays_(cur.start, 0); })
          .map(function (r) {
            const o = { username: r.username, nama: r.nama, tanggal: r.tanggal, jenis: r.jenis, status: r.status };
            if (u.role === 'admin') {
              const pr = periodOf_(String(r.tanggal));
              if (!(pr.start in terbit)) { try { terbit[pr.start] = !jdMasihDraf_(pr); } catch (e) { terbit[pr.start] = true; } }
              o.id = r.id; o.terbit = terbit[pr.start]; o.pakaiSimpanan = r.pakaiSimpanan; o.alasan = r.alasan;
            }
            return o;
          });
      })(),
      periode: { sekarang: periodInfo_(cur), berikut: periodInfo_(next) },
      simpananSaya: sisa,
      bolehKapanSaja: u.role === 'admin'
    };
  },

  reqCreate: function (req) {
    const u = auth_(req);
    const tgl = String(req.tanggal || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) throw new Error('Tanggal tidak valid');
    const jenis = String(req.jenis || '').toUpperCase();
    if (JENIS_REQUEST.indexOf(jenis) < 0) throw new Error('Jenis request tidak dikenal');
    const alasan = String(req.alasan || '').trim().slice(0, 200);
    if (!alasan) throw new Error('Alasan wajib diisi');
    const p = periodOf_(tgl);
    if (p.start < CFG.JADWAL_MIN_START) throw new Error('Periode ini sudah ditutup dan tidak bisa diubah');
    if (tgl < today_()) throw new Error('Tanggal sudah lewat');
    if (u.role !== 'admin' && now_() > deadlineOf_(p)) throw new Error('Batas request periode ' + p.label + ' sudah lewat (tanggal ' + CFG.REQUEST_DEADLINE_DAY + ' pukul 23.59)');
    const pakai = !!req.pakaiSimpanan && jenis === 'OFF';
    if (pakai && simpananSaldo_(u.username) < 1) throw new Error('Simpanan OFF Anda kosong');
    return withLock_(function () {
      const all = read_('request_jadwal');
      if (all.some(function (r) { return r.username === u.username && String(r.tanggal) === tgl && (r.status === 'menunggu' || r.status === 'disetujui'); })) {
        throw new Error('Anda sudah punya request di tanggal itu');
      }
      const rec = {
        id: Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMddHHmmss') + '-' + u.username,
        dibuat: now_(), username: u.username, nama: u.nama, tanggal: tgl, jenis: jenis, alasan: alasan,
        pakai_simpanan: pakai ? 'ya' : '', status: 'menunggu', diputus_oleh: '', diputus_pada: '', catatan_admin: '', tertulis: ''
      };
      append_('request_jadwal', rec);
      log_(u.username, 'request jadwal', jenis + ' ' + tgl);
      return { request: reqOut_(rec), peringatan: reqWarnings_(all.concat([rec]), rec, p) };
    });
  },

  reqCancel: function (req) {
    const u = auth_(req);
    return withLock_(function () {
      const r = read_('request_jadwal').filter(function (x) { return String(x.id) === String(req.id); })[0];
      if (!r) throw new Error('Request tidak ditemukan');
      if (r.username !== u.username) throw new Error('Hanya pemilik yang bisa membatalkan');
      if (r.status !== 'menunggu') throw new Error('Request yang sudah diputuskan tidak bisa dibatalkan');
      updateRow_('request_jadwal', 'id', r.id, { status: 'dibatalkan', diputus_pada: now_() });
      log_(u.username, 'batal request', r.jenis + ' ' + r.tanggal);
      notif_('admin', 'info', 'batal', u.nama + ' membatalkan request', r.jenis + ' · ' + tglPendek_(r.tanggal), '#/request');
      return true;
    });
  },

  reqDecide: function (req) {
    const a = auth_(req, true);
    const setuju = req.keputusan === 'setuju';
    return withLock_(function () {
      const r = read_('request_jadwal').filter(function (x) { return String(x.id) === String(req.id); })[0];
      if (!r) throw new Error('Request tidak ditemukan');
      if (r.status !== 'menunggu') throw new Error('Request ini sudah diputuskan');
      const patch = { status: setuju ? 'disetujui' : 'ditolak', diputus_oleh: a.username, diputus_pada: now_(), catatan_admin: String(req.catatan || '').slice(0, 200) };
      let info = '', keDraf = null;
      if (setuju) {
        const pr = periodOf_(String(r.tanggal));
        if (jdMasihDraf_(pr)) {
          keDraf = pr;
          patch.tertulis = 'draf ' + pr.label;
          info = 'Masuk ke draf jadwal ' + pr.label + '. Draf disusun ulang otomatis; cek di menu Susun Jadwal lalu terbitkan.';
        } else try {
          const user = read_('users').filter(function (x) { return x.username === r.username; })[0];
          const w = writeShift_(user, String(r.tanggal), String(r.jenis));
          patch.tertulis = 'ya · tab ' + w.tab;
          info = 'Ditulis ke tab ' + w.tab + (w.tabBaru ? ' (tab baru dibuat)' : '');
        } catch (e) {
          patch.tertulis = 'gagal: ' + e.message;
          info = 'Disetujui, tapi belum tertulis ke sheet: ' + e.message;
        }
        if (String(r.pakai_simpanan) === 'ya') pakaiSimpanan_(r.username, String(r.tanggal));
      }
      updateRow_('request_jadwal', 'id', r.id, patch);
      log_(a.username, setuju ? 'setujui request' : 'tolak request', r.nama + ' ' + r.jenis + ' ' + r.tanggal);
      const lbl = (String(r.pakai_simpanan) === 'ya' ? 'OFF (simpanan)' : r.jenis) + ' ' + tglPendek_(r.tanggal);
      if (r.username !== a.username) notif_(r.username, setuju ? 'ok' : 'tolak', 'request', 'Request ' + lbl + (setuju ? ' disetujui' : ' ditolak'),
        patch.catatan_admin ? 'Catatan admin: ' + patch.catatan_admin : (setuju ? (keDraf ? 'Sudah masuk jadwal ' + keDraf.label + ' (terbit setelah disahkan admin).' : 'Jadwal kamu sudah diperbarui.') : ''), '#/request');
      if (setuju && keDraf) {
        try { jdBuat_(keDraf, a.username, 'request ' + r.nama + ' ' + r.jenis + ' ' + tglPendek_(r.tanggal)); }
        catch (e) { info += ' (Draf belum bisa disusun: ' + e.message + ')'; }
      } else if (setuju) {
        if (String(patch.tertulis).indexOf('gagal') === 0) notif_('admin', 'cek', 'sheet', 'Gagal menulis ke sheet jadwal', r.nama + ' · ' + lbl + ' · ' + String(patch.tertulis).replace(/^gagal:\s*/, ''), '#/request');
        else notif_('admin', 'info', 'sheet', 'Jadwal tertulis ke sheet', r.nama + ' · ' + lbl + ' · ' + String(patch.tertulis).replace(/^ya · /, ''), '#/jadwal');
      }
      return { info: info };
    });
  },

  /** Admin mengubah atau membatalkan request yang SUDAH disetujui.
   *  req: id, batal (bool) | tanggal + jenis baru, shiftLama (kode pengganti di tanggal lama bila jadwalnya sudah terbit), catatan. */
  reqUbah: function (req) {
    const a = auth_(req, true);
    return withLock_(function () {
      const all = read_('request_jadwal');
      const r = all.filter(function (x) { return String(x.id) === String(req.id); })[0];
      if (!r) throw new Error('Request tidak ditemukan');
      if (r.status !== 'disetujui') throw new Error('Hanya request yang sudah disetujui yang bisa diubah di sini');
      const batal = !!req.batal;
      const lama = String(r.tanggal), jenisLama = String(r.jenis);
      const baru = batal ? lama : String(req.tanggal || lama), jenis = batal ? jenisLama : String(req.jenis || jenisLama).toUpperCase();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(baru)) throw new Error('Tanggal tidak valid');
      if (JENIS_REQUEST.indexOf(jenis) < 0) throw new Error('Jenis request tidak dikenal');
      if (!batal && baru === lama && jenis === jenisLama) throw new Error('Tidak ada yang diubah');
      if (!batal && baru !== lama && all.some(function (x) { return x.username === r.username && String(x.tanggal) === baru && String(x.id) !== String(r.id) && (x.status === 'menunggu' || x.status === 'disetujui'); }))
        throw new Error(r.nama + ' sudah punya request lain di tanggal itu');
      const p0 = periodOf_(lama), p1 = periodOf_(baru);
      if (p1.start < CFG.JADWAL_MIN_START) throw new Error('Periode ' + p1.label + ' sudah ditutup');
      const draf0 = jdMasihDraf_(p0), draf1 = p1.start === p0.start ? draf0 : jdMasihDraf_(p1);
      const kosongLama = batal || baru !== lama; // tanggal lama harus diisi shift lain
      const shiftLama = String(req.shiftLama || '').toUpperCase();
      if (kosongLama && !draf0 && JD_KODE_.indexOf(shiftLama) < 0) throw new Error('Jadwal ' + p0.label + ' sudah terbit: pilih shift pengganti untuk ' + r.nama + ' di tanggal ' + tglPendek_(lama));
      const user = read_('users').filter(function (x) { return x.username === r.username; })[0];
      const info = [];
      // tulis ke sheet untuk periode yang sudah terbit
      if (kosongLama && !draf0) { const w = writeShift_(user, lama, shiftLama, true); info.push(tglPendek_(lama) + ' → ' + shiftLama + ' (tab ' + w.tab + ')'); }
      let tertulis = String(r.tertulis || '');
      if (!batal) {
        if (draf1) tertulis = 'draf ' + p1.label;
        else { const w = writeShift_(user, baru, jenis); tertulis = 'ya · tab ' + w.tab; info.push(tglPendek_(baru) + ' → ' + jenis + ' (tab ' + w.tab + ')'); }
      }
      // simpanan OFF
      if (String(r.pakai_simpanan) === 'ya') {
        const sm = read_('simpanan_off').filter(function (x) { return x.username === r.username && x.status === 'diambil' && String(x.diambil_tanggal) === lama; })[0];
        if (sm) {
          if (batal || jenis !== 'OFF') updateRow_('simpanan_off', 'id', sm.id, { status: 'tersedia', diambil_tanggal: '' });
          else if (baru !== lama) updateRow_('simpanan_off', 'id', sm.id, { diambil_tanggal: baru });
        }
      }
      const cat = String(req.catatan || '').slice(0, 200);
      const patch = batal ? { status: 'dibatalkan', diputus_oleh: a.username, diputus_pada: now_(), catatan_admin: cat || 'Dibatalkan admin' }
        : { tanggal: baru, jenis: jenis, diputus_oleh: a.username, diputus_pada: now_(), tertulis: tertulis, catatan_admin: cat || ('Diubah admin dari ' + jenisLama + ' ' + tglPendek_(lama)),
            pakai_simpanan: String(r.pakai_simpanan) === 'ya' && jenis === 'OFF' ? 'ya' : '' };
      updateRow_('request_jadwal', 'id', r.id, patch);
      const ket = batal ? 'dibatalkan' : 'diubah jadi ' + jenis + ' ' + tglPendek_(baru);
      log_(a.username, 'ubah request', r.nama + ' ' + jenisLama + ' ' + lama + ' ' + ket);
      if (r.username !== a.username) notif_(r.username, batal ? 'tolak' : 'ok', 'request', 'Request ' + jenisLama + ' ' + tglPendek_(lama) + ' ' + ket, cat ? 'Catatan admin: ' + cat : '', '#/request');
      // susun ulang draf yang terdampak
      const ulang = {};
      if (draf0) ulang[p0.start] = p0;
      if (!batal && draf1) ulang[p1.start] = p1;
      Object.keys(ulang).forEach(function (k) {
        try { jdBuat_(ulang[k], a.username, 'ubah request ' + r.nama); info.push('draf ' + ulang[k].label + ' disusun ulang'); }
        catch (e) { info.push('draf ' + ulang[k].label + ' belum bisa disusun: ' + e.message); }
      });
      return { info: info.join(' · ') };
    });
  },

  /* ---------- tukar shift ---------- */
  tukarList: function (req) {
    const u = auth_(req);
    const all = read_('tukar_shift').map(tukarOut_).reverse();
    return {
      saya: all.filter(function (t) { return t.pemohon === u.username || t.rekan === u.username; }),
      semua: u.role === 'admin' ? all : null
    };
  },

  tukarCreate: function (req) {
    const u = auth_(req);
    const tgl = String(req.tanggal || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) throw new Error('Tanggal tidak valid');
    if (tgl < today_()) throw new Error('Tanggal sudah lewat');
    const p = periodOf_(tgl);
    if (p.start < CFG.JADWAL_MIN_START) throw new Error('Periode ini sudah ditutup dan tidak bisa diubah');
    const rekanU = cleanUser_(req.rekan);
    if (rekanU === u.username) throw new Error('Pilih rekan lain');
    const users = read_('users');
    const rekan = users.filter(function (x) { return x.username === rekanU && x.status === 'aktif'; })[0];
    if (!rekan) throw new Error('Rekan tidak ditemukan');
    const alasan = String(req.alasan || '').trim().slice(0, 200);
    if (!alasan) throw new Error('Alasan wajib diisi');
    const sh1 = shiftOn_(u, tgl), sh2 = shiftOn_(rekan, tgl);
    if (!sh1 || !sh2) throw new Error('Shift di tanggal itu belum ada di jadwal');
    if (sh1 === sh2) throw new Error('Shift Anda dan rekan sama (' + sh1 + '), tidak perlu ditukar');
    return withLock_(function () {
      const rec = {
        id: Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMddHHmmss') + '-' + u.username,
        dibuat: now_(), pemohon: u.username, nama_pemohon: u.nama, rekan: rekan.username, nama_rekan: rekan.nama,
        tanggal: tgl, shift_pemohon: sh1, shift_rekan: sh2, alasan: alasan, status: 'menunggu_rekan',
        diputus_oleh: '', diputus_pada: '', tertulis: ''
      };
      append_('tukar_shift', rec);
      log_(u.username, 'ajukan tukar shift', tgl + ' dengan ' + rekan.username);
      return tukarOut_(rec);
    });
  },

  tukarRespond: function (req) {
    const u = auth_(req);
    return withLock_(function () {
      const t = read_('tukar_shift').filter(function (x) { return String(x.id) === String(req.id); })[0];
      if (!t) throw new Error('Pengajuan tidak ditemukan');
      if (t.rekan !== u.username) throw new Error('Hanya rekan yang diajak yang bisa menjawab');
      if (t.status !== 'menunggu_rekan') throw new Error('Pengajuan ini sudah dijawab');
      updateRow_('tukar_shift', 'id', t.id, { status: req.terima ? 'menunggu_admin' : 'ditolak_rekan', diputus_pada: req.terima ? '' : now_() });
      log_(u.username, req.terima ? 'terima tukar shift' : 'tolak tukar shift', t.tanggal + ' dari ' + t.pemohon);
      notif_(t.pemohon, req.terima ? 'ok' : 'tolak', 'tukar', u.nama + (req.terima ? ' menerima' : ' menolak') + ' tukar shift',
        tglPendek_(t.tanggal) + (req.terima ? ' · menunggu persetujuan admin' : ''), '#/tukar');
      return true;
    });
  },

  tukarCancel: function (req) {
    const u = auth_(req);
    return withLock_(function () {
      const t = read_('tukar_shift').filter(function (x) { return String(x.id) === String(req.id); })[0];
      if (!t) throw new Error('Pengajuan tidak ditemukan');
      if (t.pemohon !== u.username) throw new Error('Hanya pemohon yang bisa membatalkan');
      if (['menunggu_rekan', 'menunggu_admin'].indexOf(t.status) < 0) throw new Error('Pengajuan ini sudah selesai');
      updateRow_('tukar_shift', 'id', t.id, { status: 'dibatalkan', diputus_pada: now_() });
      notif_('admin', 'info', 'batal', u.nama + ' membatalkan tukar shift', 'Dengan ' + t.nama_rekan + ' · ' + tglPendek_(t.tanggal), '#/tukar');
      if (t.status === 'menunggu_rekan') notif_(t.rekan, 'info', 'batal', u.nama + ' membatalkan ajakan tukar shift', tglPendek_(t.tanggal), '#/tukar');
      return true;
    });
  },

  tukarDecide: function (req) {
    const a = auth_(req, true);
    const setuju = req.keputusan === 'setuju';
    return withLock_(function () {
      const t = read_('tukar_shift').filter(function (x) { return String(x.id) === String(req.id); })[0];
      if (!t) throw new Error('Pengajuan tidak ditemukan');
      if (t.status !== 'menunggu_admin') throw new Error(t.status === 'menunggu_rekan' ? 'Rekan belum menerima pengajuan ini' : 'Pengajuan ini sudah diputuskan');
      const patch = { status: setuju ? 'disetujui' : 'ditolak', diputus_oleh: a.username, diputus_pada: now_() };
      let info = '';
      if (setuju) {
        const users = read_('users');
        const up = users.filter(function (x) { return x.username === t.pemohon; })[0];
        const ur = users.filter(function (x) { return x.username === t.rekan; })[0];
        const d = String(t.tanggal);
        const n1 = shiftOn_(up, d), n2 = shiftOn_(ur, d);
        if (n1 !== String(t.shift_pemohon) || n2 !== String(t.shift_rekan)) {
          throw new Error('Jadwal di sheet sudah berubah sejak diajukan (sekarang ' + n1 + ' / ' + n2 + '). Tolak lalu minta diajukan ulang.');
        }
        const w = writeShift_(up, d, String(t.shift_rekan));
        writeShift_(ur, d, String(t.shift_pemohon));
        patch.tertulis = 'ya · tab ' + w.tab;
        info = 'Shift ditukar di tab ' + w.tab;
      }
      updateRow_('tukar_shift', 'id', t.id, patch);
      log_(a.username, setuju ? 'setujui tukar shift' : 'tolak tukar shift', t.nama_pemohon + ' ↔ ' + t.nama_rekan + ' ' + t.tanggal);
      [t.pemohon, t.rekan].forEach(function (un) {
        if (un !== a.username) notif_(un, setuju ? 'ok' : 'tolak', 'tukar', 'Tukar shift ' + tglPendek_(t.tanggal) + (setuju ? ' disetujui' : ' ditolak'),
          t.nama_pemohon + ' (' + t.shift_pemohon + ') ↔ ' + t.nama_rekan + ' (' + t.shift_rekan + ')', '#/tukar');
      });
      if (setuju) notif_('admin', 'info', 'sheet', 'Tukar shift tertulis ke sheet', t.nama_pemohon + ' ↔ ' + t.nama_rekan + ' · ' + tglPendek_(t.tanggal), '#/jadwal');
      return { info: info };
    });
  },

  /* ---------- simpanan OFF ---------- */
  simpananList: function (req) {
    const u = auth_(req);
    const all = read_('simpanan_off').map(simpananOut_).reverse();
    return { saya: all.filter(function (s) { return s.username === u.username; }), semua: u.role === 'admin' ? all : null, saldo: simpananSaldo_(u.username) };
  },

  simpananAdd: function (req) {
    const a = auth_(req, true);
    const target = cleanUser_(req.username);
    const user = read_('users').filter(function (x) { return x.username === target; })[0];
    if (!user) throw new Error('User tidak ditemukan');
    const tgl = String(req.tanggalMasuk || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) throw new Error('Tanggal tidak valid');
    const ket = String(req.keterangan || '').trim().slice(0, 200);
    if (!ket) throw new Error('Keterangan wajib diisi');
    return withLock_(function () {
      const rec = { id: Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMddHHmmss') + '-' + target, dibuat: now_(), username: target, nama: user.nama,
        tanggal_masuk: tgl, keterangan: ket, status: 'tersedia', diambil_tanggal: '', dicatat_oleh: a.username };
      append_('simpanan_off', rec);
      log_(a.username, 'tambah simpanan OFF', user.nama + ' ' + tgl);
      if (target !== a.username) notif_(target, 'ok', 'simpanan', 'Simpanan OFF bertambah', 'Dari ' + tglPendek_(tgl) + ' · ' + ket, '#/simpanan');
      return simpananOut_(rec);
    });
  },

  simpananSet: function (req) {
    const a = auth_(req, true);
    return withLock_(function () {
      const s = read_('simpanan_off').filter(function (x) { return String(x.id) === String(req.id); })[0];
      if (!s) throw new Error('Data tidak ditemukan');
      const patch = req.status === 'diambil'
        ? { status: 'diambil', diambil_tanggal: /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : today_() }
        : req.status === 'batal' ? { status: 'batal' } : { status: 'tersedia', diambil_tanggal: '' };
      updateRow_('simpanan_off', 'id', s.id, patch);
      log_(a.username, 'simpanan OFF ' + patch.status, s.nama + ' ' + s.tanggal_masuk);
      return true;
    });
  }
});

const JENIS_REQUEST = ['OFF', 'CT', 'PD', 'SB', 'MD', 'MC', 'SC', 'NS'];
const JD_KODE_ = ['PD', 'SB', 'MD', 'MC', 'OFF', 'CT', 'SC', 'NS'];
const BULAN_PENDEK = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGS', 'SEP', 'OKT', 'NOV', 'DES'];
const BULAN_PANJANG = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
const HARI_KODE = ['MG', 'SN', 'SL', 'RB', 'KM', 'JM', 'SB'];

/* ---------- laporan ---------- */
function laporan_(rows) {
  const jam = {}, ra = {}, kat = {}, prod = {}, promo = {}, retur = [], vr = {};
  rows.forEach(function (r) {
    if (!isSalesLine_(r)) return;
    const d = String(r.tanggal), h = Number(String(r.jam).slice(0, 2)) || 0;
    const g = Number(r.gross) || 0, n = Number(r.net) || 0, q = Number(r.qty) || 0, inv = String(r.invoice);
    const J = jam[d + '|' + h] || (jam[d + '|' + h] = { t: d, h: h, b: 0, n: 0, inv: {} });
    J.b += g; J.n += n; J.inv[inv] = 1;
    const sp = String(r.sales_person || '').trim() || '(tanpa nama)';
    if (!DILEBUR_TIPE.test(String(r.tipe || ''))) {
      const R = ra[sp + '|' + d] || (ra[sp + '|' + d] = { p: sp, t: d, b: 0, n: 0, q: 0, inv: {} });
      R.b += g; R.n += n; R.q += q; R.inv[inv] = 1;
    }
    const k3 = String(r.kat3 || '').trim() || 'LAINNYA', k4 = String(r.kat4 || '').trim() || '-';
    const K = kat[k3 + '|' + k4] || (kat[k3 + '|' + k4] = { k3: k3, k4: k4, b: 0, n: 0, q: 0 });
    K.b += g; K.n += n; K.q += q;
    const sku = String(r.sku);
    const P = prod[sku] || (prod[sku] = { sku: sku, nama: String(r.nama_sku), k3: k3, k4: k4, b: 0, n: 0, q: 0 });
    P.b += g; P.n += n; P.q += q;
    const vk = varianKey_(sku, r.nama_sku);
    const V = vr[vk] || (vr[vk] = { b: 0, n: 0, q: 0 });
    V.b += g; V.n += n; V.q += q;
    const pn = String(r.promo_name || '').trim() || '(tanpa promo)';
    const M = promo[pn] || (promo[pn] = { b: 0, n: 0, q: 0, inv: {} });
    M.b += g; M.n += n; M.q += q; M.inv[inv] = 1;
    if (q < 0) retur.push([d, String(r.jam).slice(0, 5), inv, String(r.nama_sku), q, Math.round(g), Math.round(n), sp, String(r.status || '')]);
  });
  const R0 = function (x) { return Math.round(x); };
  const prods = Object.keys(prod).map(function (k) { return prod[k]; });
  const pareto = function (key) {
    const list = prods.map(function (p) { return p[key]; }).filter(function (v) { return v > 0; }).sort(function (a, b) { return b - a; });
    const total = list.reduce(function (s, v) { return s + v; }, 0);
    let acc = 0, i = 0;
    while (i < list.length && acc < total * 0.8) { acc += list[i]; i++; }
    return { n80: i, total: list.length };
  };
  return {
    jam: Object.keys(jam).map(function (k) { const x = jam[k]; return [x.t, x.h, R0(x.b), R0(x.n), Object.keys(x.inv).length]; }),
    ra: Object.keys(ra).map(function (k) { const x = ra[k]; return [x.p, x.t, R0(x.b), R0(x.n), x.q, Object.keys(x.inv).length]; }),
    kategori: Object.keys(kat).map(function (k) { const x = kat[k]; return [x.k3, x.k4, R0(x.b), R0(x.n), x.q]; }),
    produk: prods.sort(function (a, b) { return b.n - a.n; }).slice(0, 100).map(function (x) { return [x.sku, x.nama, x.k3, x.k4, x.q, R0(x.b), R0(x.n)]; }),
    pareto: { netto: pareto('n'), bruto: pareto('b') },
    promo: Object.keys(promo).map(function (k) { const x = promo[k]; return [k, R0(x.b), R0(x.n), x.q, Object.keys(x.inv).length]; }),
    retur: retur,
    varian: Object.keys(vr).map(function (k) { const x = vr[k]; return [k, x.q, R0(x.b), R0(x.n)]; })
  };
}

function customer_(rows, latest) {
  const by = {};
  rows.forEach(function (r) {
    const key = String(r.cust_key || '');
    if (!key || !isSalesLine_(r)) return;
    const o = by[key] || (by[key] = { nama: '', n: 0, b: 0, inv: {}, first: '', last: '' });
    const nm = String(r.cust_name || '').trim();
    if (nm) o.nama = nm;
    o.n += Number(r.net) || 0; o.b += Number(r.gross) || 0;
    o.inv[String(r.invoice)] = 1;
    const d = String(r.tanggal);
    if (!o.first || d < o.first) o.first = d;
    if (!o.last || d > o.last) o.last = d;
  });
  const list = Object.keys(by).map(function (k) {
    const o = by[k];
    return [o.nama || '(tanpa nama)', Math.round(o.n), Math.round(o.b), Object.keys(o.inv).length, o.first, o.last];
  });
  const cutoff = addDays_(latest, -60);
  return {
    dataSampai: latest,
    jumlah: list.length,
    berulang: list.filter(function (x) { return x[3] >= 2; }).length,
    top: list.slice().sort(function (a, b) { return b[1] - a[1]; }).slice(0, 100),
    lama: list.filter(function (x) { return x[3] >= 2 && x[5] < cutoff; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 60),
    batasLama: cutoff
  };
}

function bulanTersedia_() {
  const m = {};
  ringkasan_().forEach(function (r) { m[r.tanggal.slice(0, 7)] = 1; });
  return Object.keys(m).sort().reverse();
}

/* ---------- ringkasan harian (supaya cepat) ---------- */
function ringkasan_() {
  let rows = read_('ringkasan');
  const p = PropertiesService.getScriptProperties();
  if ((!rows.length || p.getProperty('rumus_sales') !== RUMUS_SALES) && sh_('dsr').getLastRow() > 1) {
    rows = rebuildRingkasan_();
    p.setProperty('rumus_sales', RUMUS_SALES);
  }
  return rows.map(function (r) { return { tanggal: String(r.tanggal), bruto: Number(r.bruto), netto: Number(r.netto), qty: Number(r.qty), trx: Number(r.trx) }; });
}
function rebuildRingkasan_() {
  const agg = aggregateDaily_(read_('dsr'));
  writeAll_('ringkasan', agg);
  bumpVersion_();
  return agg;
}

/* ---------- cache ---------- */
function bumpVersion_() {
  const p = PropertiesService.getScriptProperties();
  p.setProperty('ver', String(Number(p.getProperty('ver') || 0) + 1));
}
function cached_(key, seconds, fn) {
  const ver = PropertiesService.getScriptProperties().getProperty('ver') || '0';
  const c = CacheService.getScriptCache();
  const k = key + '_v' + ver;
  const hit = c.get(k);
  if (hit) return JSON.parse(hit);
  const out = fn();
  try { c.put(k, JSON.stringify(out), seconds); } catch (e) { /* terlalu besar untuk cache */ }
  return out;
}

/* ---------- stok SOH ---------- */
function numId_(s) {
  s = String(s == null ? '' : s).trim();
  if (!s || /[a-z]/i.test(s) || s.charAt(0) === '#') return null;
  const n = Number(s.replace('%', '').replace(/\./g, '').replace(',', '.'));
  return isNaN(n) ? null : n;
}
function readSoh_() {
  const sh = SpreadsheetApp.openById(CFG.SOH_SHEET_ID).getSheetByName('SOH');
  if (!sh) throw new Error('Tab SOH tidak ditemukan di sheet stok');
  const top = sh.getRange('B2:AE9').getDisplayValues();
  const det = sh.getRange('B13:AE' + Math.max(14, sh.getLastRow())).getDisplayValues();
  if (String(top[0][1]).trim() !== 'MC Lv. 3') throw new Error('Susunan tab SOH berubah (judul MC Lv. 3 tidak ditemukan)');
  const bulan = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
  const row = function (r, withMc4) {
    const o = withMc4 ? { mc3: String(r[0]).trim(), mc4: String(r[1]).trim() } : { mc3: String(r[1]).trim() };
    o.qty = numId_(r[2]); o.varian = numId_(r[3]); o.sku = numId_(r[4]); o.generic = numId_(r[5]);
    o.display = numId_(r[9]); o.rasio = numId_(r[17]);
    o.sales = bulan.map(function (b, i) { return numId_(r[18 + i]) || 0; });
    return o;
  };
  return {
    update: String(top[0][0]).trim(),
    kategori: top.slice(1).filter(function (r) { return String(r[1]).trim(); }).map(function (r) { return row(r, false); }),
    detail: det.slice(1).filter(function (r) { return String(r[0]).trim() && String(r[1]).trim(); }).map(function (r) { return row(r, true); })
  };
}

/* ---------- aktivitas ---------- */
function log_(username, aksi, detail) {
  try { append_('aktivitas', { waktu: now_(), username: username || 'sistem', aksi: aksi, detail: String(detail || '').slice(0, 300) }); } catch (e) {}
}
function namesMap_() {
  const m = {};
  read_('users').forEach(function (u) { m[u.username] = u.nama; });
  return m;
}

/* ---------- cadangan: DB harian (30 hari), sheet JADWAL mingguan ---------- */
function folderCadangan_() { return subFolder_('Cadangan', CFG.BACKUP_FOLDER); }

/* ---------- folder Drive: 01 Eiger / Basecamp 2299 / {Cadangan, Handover, Sistem} ---------- */
function folderBasecamp_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('BASECAMP_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* cari ulang */ } }
  let parent;
  try { parent = DriveApp.getFolderById(CFG.EIGER_FOLDER_ID); } catch (e) { parent = DriveApp.getRootFolder(); }
  const it = parent.getFoldersByName(CFG.BASECAMP_FOLDER);
  const f = it.hasNext() ? it.next() : parent.createFolder(CFG.BASECAMP_FOLDER);
  p.setProperty('BASECAMP_FOLDER_ID', f.getId());
  return f;
}
/** Subfolder di Basecamp 2299. Folder bernama lama (dulu di halaman utama Drive) dipindah & diganti nama. */
function subFolder_(nama, namaLama) {
  const bc = folderBasecamp_();
  const it = bc.getFoldersByName(nama);
  if (it.hasNext()) return it.next();
  if (namaLama) {
    const old = DriveApp.getFoldersByName(namaLama);
    while (old.hasNext()) { const f = old.next(); if (!f.isTrashed()) { f.moveTo(bc); f.setName(nama); return f; } }
  }
  return bc.createFolder(nama);
}
function folderSistem_() { return subFolder_('Sistem (jangan diubah)', CFG.MASTER_CACHE_FOLDER); }
/** Sekali jalan: kumpulkan database & folder lama ke 01 Eiger / Basecamp 2299. */
function rapikanDrive_() {
  const p = PropertiesService.getScriptProperties();
  if (p.getProperty('drive_rapi') === '2') return false;
  const bc = folderBasecamp_();
  const db = DriveApp.getFileById(SpreadsheetApp.getActive().getId());
  let di = false; const par = db.getParents(); while (par.hasNext()) if (par.next().getId() === bc.getId()) di = true;
  if (!di) db.moveTo(bc);
  folderCadangan_(); subFolder_('Handover', 'Handover Basecamp 2299'); folderSistem_();
  p.setProperty('drive_rapi', '2');
  log_('sistem', 'rapikan drive', 'database & folder Basecamp dipindah ke 01 Eiger / ' + CFG.BASECAMP_FOLDER);
  return true;
}
function rapikanCadangan_(folder, awalan, simpan) {
  const files = [];
  const fi = folder.getFiles();
  while (fi.hasNext()) { const f = fi.next(); if (f.getName().indexOf(awalan) === 0) files.push(f); }
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(simpan).forEach(function (f) { f.setTrashed(true); }); // ke Sampah Drive, bukan hapus permanen
  return files.length ? files[0].getDateCreated() : null;
}
function cadangan(e) {
  // dipanggil pemicu (ada objek event) & sudah dicadangkan hari ini → lewati
  if (e && PropertiesService.getScriptProperties().getProperty('cadangan_tgl') === today_()) return 'sudah';
  const folder = folderCadangan_();
  const stamp = Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HHmm');
  const name = 'Cadangan DB Hub 2299 ' + stamp;
  DriveApp.getFileById(SpreadsheetApp.getActive().getId()).makeCopy(name, folder);
  rapikanCadangan_(folder, 'Cadangan DB Hub 2299', CFG.BACKUP_KEEP);
  const p = PropertiesService.getScriptProperties();
  p.setProperty('cadangan_tgl', today_());
  let info = name;
  // sheet JADWAL: seminggu sekali
  try {
    const lastJ = p.getProperty('cadangan_jadwal_tgl') || '';
    if (!lastJ || lastJ <= addDays_(today_(), -7)) {
      DriveApp.getFileById(CFG.JADWAL_SHEET_ID).makeCopy('Cadangan JADWAL 2299 ' + stamp, folder);
      rapikanCadangan_(folder, 'Cadangan JADWAL 2299', CFG.BACKUP_JADWAL_KEEP);
      p.setProperty('cadangan_jadwal_tgl', today_());
      info += ' + JADWAL';
    }
  } catch (e) { info += ' (JADWAL gagal: ' + e.message + ')'; }
  log_('sistem', 'cadangan', info);
  return info;
}
/** Dipanggil pemicu tiap jam: cadangan sekali sehari setelah pukul 03.00. */
function cadanganHarian_() {
  const p = PropertiesService.getScriptProperties();
  const jam = Number(Utilities.formatDate(new Date(), CFG.TZ, 'H'));
  if (jam < 3 || p.getProperty('cadangan_tgl') === today_()) return;
  cadangan();
}
/** Bersihkan sesi login yang sudah kedaluwarsa (sekali sehari). */
function bersihSesi_() {
  const p = PropertiesService.getScriptProperties();
  if (p.getProperty('bersih_sesi_tgl') === today_()) return;
  withLock_(function () {
    const all = read_('sessions'), now = now_();
    const keep = all.filter(function (x) { return String(x.kedaluwarsa) >= now; });
    if (keep.length < all.length) writeAll_('sessions', keep);
    p.setProperty('bersih_sesi_tgl', today_());
    if (keep.length < all.length) log_('sistem', 'bersih sesi', (all.length - keep.length) + ' sesi kedaluwarsa dihapus');
  });
}
function pasangCadanganMingguan_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'cadangan') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('cadangan').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(3).create();
}

/* ---------- periode jadwal (24 s/d 23) ---------- */
function today_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd'); }
function addDays_(iso, n) {
  const p = iso.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.getUTCFullYear() + '-' + pad_(d.getUTCMonth() + 1) + '-' + pad_(d.getUTCDate());
}
function periodOf_(iso) {
  const p = iso.split('-').map(Number);
  let y = p[0], m = p[1];
  if (p[2] < 24) { m--; if (m < 1) { m = 12; y--; } }
  let y2 = y, m2 = m + 1;
  if (m2 > 12) { m2 = 1; y2++; }
  return {
    start: y + '-' + pad_(m) + '-24', end: y2 + '-' + pad_(m2) + '-23', m1: m, m2: m2, y1: y, y2: y2,
    label: BULAN_PENDEK[m - 1] + '-' + BULAN_PENDEK[m2 - 1] + ' ' + y2
  };
}
function deadlineOf_(p) { return p.start.slice(0, 8) + pad_(CFG.REQUEST_DEADLINE_DAY) + ' 23:59:59'; }
function periodInfo_(p) {
  return { mulai: p.start, selesai: p.end, label: p.label, batas: deadlineOf_(p), terbuka: now_() <= deadlineOf_(p) && p.start >= CFG.JADWAL_MIN_START, bisaDiubah: p.start >= CFG.JADWAL_MIN_START };
}

/* ---------- baca / tulis sheet jadwal ---------- */
function normName_(s) { return String(s || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function resolveNamaJadwal_(user, staf) {
  if (!user) return '';
  if (String(user.nama_jadwal || '').trim()) return String(user.nama_jadwal).trim();
  const n = normName_(user.nama);
  if (!n) return '';
  const exact = staf.filter(function (s) { return normName_(s) === n; })[0];
  if (exact) return exact;
  const part = staf.filter(function (s) { const x = normName_(s); return x.indexOf(n) === 0 || n.indexOf(x) === 0; });
  return part.length === 1 ? part[0] : '';
}

function findTab_(ss, p) {
  const sheets = ss.getSheets();
  for (let i = sheets.length - 1; i >= 0; i--) {
    const s = sheets[i];
    const ms = monthsFromName_(s.getName());
    if (ms.length < 2 || ms[0] !== p.m1 || ms[1] !== p.m2) continue;
    const v = s.getRange('B2:AJ6').getDisplayValues();
    const parsed = parseJadwal_(v, ms, s.getName(), p.start);
    if (parsed.tanggal[0] === p.start) return s;
  }
  return null;
}

function dayCols_(sh) {
  const row = sh.getRange(2, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  const cols = [];
  for (let c = 2; c < row.length; c++) {
    const d = Number(String(row[c]).trim());
    if (d >= 1 && d <= 31 && String(row[c]).trim() !== '') cols.push(c + 1); else if (cols.length) break;
  }
  return cols; // nomor kolom (1-based)
}

function createTab_(ss, p) {
  if (p.start < CFG.JADWAL_MIN_START) throw new Error('Periode ' + p.label + ' sudah ditutup');
  const prev = periodOf_(addDays_(p.start, -1));
  const src = findTab_(ss, prev);
  if (!src) throw new Error('Tab periode sebelumnya (' + prev.label + ') tidak ditemukan untuk dijadikan contoh');
  const days = [];
  for (let d = p.start; d <= p.end; d = addDays_(d, 1)) days.push(d);
  let name = BULAN_PENDEK[p.m1 - 1] + '-' + BULAN_PENDEK[p.m2 - 1];
  if (ss.getSheetByName(name)) name += ' ' + p.y2;
  const sh = src.copyTo(ss).setName(name);
  ss.setActiveSheet(sh);
  ss.moveActiveSheet(ss.getNumSheets());
  let cols = dayCols_(sh);
  if (!cols.length) throw new Error('Baris tanggal di tab contoh tidak terbaca');
  const diff = days.length - cols.length;
  const last = cols[cols.length - 1];
  if (diff > 0) sh.insertColumnsBefore(last, diff);          // di dalam rentang, rumus total ikut melebar
  if (diff < 0) sh.deleteColumns(last + diff + 1, -diff);
  cols = [];
  for (let i = 0; i < days.length; i++) cols.push(3 + i);
  sh.getRange(1, 1).setValue(BULAN_PANJANG[p.m1 - 1] + '-' + BULAN_PANJANG[p.m2 - 1] + ' ' + p.y2);
  sh.getRange(2, 3, 1, days.length).setValues([days.map(function (d) { return Number(d.slice(8)); })]);
  sh.getRange(4, 3, 1, days.length).setValues([days.map(function (d) {
    const q = d.split('-').map(Number);
    return HARI_KODE[new Date(Date.UTC(q[0], q[1] - 1, q[2])).getUTCDay()];
  })]);
  const names = sh.getRange(5, 2, Math.max(1, sh.getLastRow() - 4), 1).getDisplayValues();
  let n = 0;
  while (n < names.length && String(names[n][0]).trim()) n++;
  if (n) sh.getRange(5, 3, n, days.length).clearContent().setBackground(null);
  return sh;
}

function writeShift_(user, iso, code, polos) {
  const p = periodOf_(iso);
  if (p.start < CFG.JADWAL_MIN_START) throw new Error('Periode ' + p.label + ' sudah ditutup');
  const ss = SpreadsheetApp.openById(CFG.JADWAL_SHEET_ID);
  let sh = findTab_(ss, p), baru = false;
  if (!sh) { sh = createTab_(ss, p); baru = true; }
  const names = sh.getRange(5, 2, Math.max(1, sh.getLastRow() - 4), 1).getDisplayValues().map(function (r) { return String(r[0]).trim(); });
  const staf = [];
  for (let i = 0; i < names.length && names[i]; i++) staf.push(names[i]);
  const nj = resolveNamaJadwal_(user, staf);
  const ri = nj ? staf.map(normName_).indexOf(normName_(nj)) : -1;
  if (ri < 0) throw new Error('Nama ' + (user ? user.nama : '?') + ' tidak ada di tab ' + sh.getName() + '. Atur "Nama di jadwal" di menu Admin.');
  const cols = dayCols_(sh);
  const dayRow = sh.getRange(2, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  const want = Number(iso.slice(8));
  const ci = cols.filter(function (c) { return Number(dayRow[c - 1]) === want; })[0];
  if (!ci) throw new Error('Tanggal ' + iso + ' tidak ada di tab ' + sh.getName());
  sh.getRange(5 + ri, ci).setValue(code).setBackground(polos ? null : CFG.REQUEST_COLOR);
  return { tab: sh.getName(), tabBaru: baru };
}

function shiftOn_(user, iso) {
  const j = readJadwalPeriode_(iso);
  if (!j) return '';
  const nj = resolveNamaJadwal_(user, j.staf.map(function (s) { return s.nama; }));
  const s = j.staf.filter(function (x) { return normName_(x.nama) === normName_(nj); })[0];
  const i = j.tanggal.indexOf(iso);
  return s && i >= 0 ? String(s.shift[i] || '') : '';
}

function readJadwalPeriode_(iso) {
  const p = periodOf_(iso);
  const ss = SpreadsheetApp.openById(CFG.JADWAL_SHEET_ID);
  const sh = findTab_(ss, p);
  if (!sh) return null;
  return parseJadwal_(sh.getRange('B2:AJ16').getDisplayValues(), monthsFromName_(sh.getName()), sh.getName(), p.start);
}

/* ---------- request helpers ---------- */
function reqOut_(r) {
  return { id: String(r.id), dibuat: String(r.dibuat), username: r.username, nama: r.nama, tanggal: String(r.tanggal), jenis: r.jenis,
    alasan: r.alasan, pakaiSimpanan: String(r.pakai_simpanan) === 'ya', status: r.status, diputusOleh: r.diputus_oleh,
    diputusPada: String(r.diputus_pada || ''), catatanAdmin: String(r.catatan_admin || ''), tertulis: String(r.tertulis || '') };
}
function reqWarnings_(all, rec, p) {
  const w = [];
  const inP = function (r) { return String(r.tanggal) >= p.start && String(r.tanggal) <= p.end && (r.status === 'menunggu' || r.status === 'disetujui'); };
  if (rec.jenis === 'OFF') {
    const mine = all.filter(function (r) { return inP(r) && r.username === rec.username && r.jenis === 'OFF'; }).length;
    if (mine > 4) w.push('Ini request OFF ke-' + mine + ' di periode ' + p.label + ' (jatah biasanya 4).');
    const same = all.filter(function (r) { return inP(r) && String(r.tanggal) === String(rec.tanggal) && r.jenis === 'OFF' && r.username !== rec.username; }).length;
    if (same >= 1) w.push(same + ' orang lain juga minta OFF di tanggal ini.');
  }
  try { reqCekAdil_(all, rec, p).forEach(function (x) { w.push(x); }); } catch (e) {}
  return w;
}
/** Peringatan keadilan: OFF weekend lebih dari 1x, dan apakah sisa jatah OFF cukup menjaga maks 7 hari kerja beruntun (disambung dari periode lalu). */
function reqCekAdil_(all, rec, p) {
  const w = [];
  const REST = { OFF: 1, CT: 1 };
  if (!REST[rec.jenis]) return w;
  const mine = all.filter(function (r) { return r.username === rec.username && String(r.tanggal) >= p.start && String(r.tanggal) <= p.end && (r.status === 'menunggu' || r.status === 'disetujui') && REST[String(r.jenis).toUpperCase()]; });
  const u = read_('users').filter(function (x) { return x.username === rec.username; })[0];
  if (u && u.role === 'admin') return w;
  const wk = mine.filter(function (r) { const d = jdDow_(String(r.tanggal)); return d === 0 || d === 6; }).length;
  if (wk > 1) w.push('Ini OFF/cuti weekend ke-' + wk + ' di periode ' + p.label + '. Jatah OFF weekend 1× per RA supaya adil, perlu persetujuan admin.');
  const prevJ = readJadwalPeriode_(addDays_(p.start, -1));
  let tail = 0;
  if (prevJ && u) {
    const nm = resolveNamaJadwal_(u, prevJ.staf.map(function (x) { return x.nama; }));
    const s = prevJ.staf.filter(function (x) { return normName_(x.nama) === normName_(nm); })[0];
    if (s) for (let i = s.shift.length - 1; i >= 0; i--) { const x = String(s.shift[i] || '').toUpperCase(); if (!x || REST[x]) break; tail++; }
  }
  const istirahat = {};
  mine.forEach(function (r) { istirahat[String(r.tanggal)] = 1; });
  const jatah = 4 + mine.filter(function (r) { return String(r.pakai_simpanan) === 'ya'; }).length - mine.filter(function (r) { return String(r.jenis).toUpperCase() === 'OFF'; }).length;
  // OFF tambahan paling sedikit agar tidak lebih dari 7 hari beruntun (OFF diletakkan selambat mungkin)
  let run = tail, perlu = 0, pertama = '';
  for (let d = p.start; d <= p.end; d = addDays_(d, 1)) {
    if (istirahat[d]) { run = 0; continue; }
    if (run + 1 > JD_MAKS_RUN) { perlu++; if (!pertama) pertama = d; run = 0; continue; }
    run++;
  }
  if (tail >= JD_MAKS_RUN) w.push('Kamu sudah kerja ' + tail + ' hari beruntun sampai akhir periode lalu, jadi perlu OFF di hari pertama periode (' + tglPendek_(p.start) + ').');
  if (perlu > jatah) w.push('Dengan request ini, sisa jatah OFF (' + Math.max(0, jatah) + ') tidak cukup untuk menjaga maksimal ' + JD_MAKS_RUN + ' hari kerja beruntun' + (pertama ? ' (paling lambat butuh OFF ' + tglPendek_(pertama) + ')' : '') + '.');
  return w;
}
function tukarOut_(t) {
  return { id: String(t.id), dibuat: String(t.dibuat), pemohon: t.pemohon, namaPemohon: t.nama_pemohon, rekan: t.rekan, namaRekan: t.nama_rekan,
    tanggal: String(t.tanggal), shiftPemohon: t.shift_pemohon, shiftRekan: t.shift_rekan, alasan: t.alasan, status: t.status,
    diputusOleh: t.diputus_oleh, diputusPada: String(t.diputus_pada || ''), tertulis: String(t.tertulis || '') };
}
function simpananOut_(s) {
  return { id: String(s.id), dibuat: String(s.dibuat), username: s.username, nama: s.nama, tanggalMasuk: String(s.tanggal_masuk),
    keterangan: s.keterangan, status: s.status, diambilTanggal: String(s.diambil_tanggal || ''), dicatatOleh: s.dicatat_oleh };
}
function simpananSaldo_(username) {
  return read_('simpanan_off').filter(function (s) { return s.username === username && s.status === 'tersedia'; }).length;
}
function pakaiSimpanan_(username, tanggal) {
  const s = read_('simpanan_off').filter(function (x) { return x.username === username && x.status === 'tersedia'; })
    .sort(function (a, b) { return String(a.tanggal_masuk) < String(b.tanggal_masuk) ? -1 : 1; })[0];
  if (s) updateRow_('simpanan_off', 'id', s.id, { status: 'diambil', diambil_tanggal: tanggal });
}

/* =====================================================================
 * TAHAP 3: traffic dari SOH (untuk CR), data harian untuk WA, area
 * ===================================================================== */

Object.assign(API, {
  /** Data satu hari untuk laporan WA dan PICA. */
  hari: function (req) {
    auth_(req);
    const tgl = /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : latestDate_();
    syncTrafficIfNeeded_();
    return cached_('hari_' + tgl, 600, function () {
      const rows = dsrRange_(tgl, tgl);
      const out = hari_(rows);
      out.tanggal = tgl;
      const tr = read_('traffic').filter(function (x) { return String(x.tanggal) === tgl; })[0];
      out.traffic = tr && tr.traffic !== '' ? Number(tr.traffic) : null;
      return out;
    });
  },

  /** Posisi toko di laporan regional Jateng 01. */
  area: function (req) {
    auth_(req);
    const c = CacheService.getScriptCache();
    const hit = c.get('area');
    if (hit) return JSON.parse(hit);
    const out = readArea_();
    try { c.put('area', JSON.stringify(out), 1800); } catch (e) {}
    return out;
  }
});

function hari_(rows) {
  const o = { bruto: 0, netto: 0, qty: 0, inv: {}, ea: [0, 0], wholesale: [0, 0], empDisc: 0, promo: 0, coupon: 0, prod: {}, ra: {}, vr: {} };
  rows.forEach(function (r) {
    if (!isSalesLine_(r)) return;
    const g = Number(r.gross) || 0, n = Number(r.net) || 0, q = Number(r.qty) || 0;
    const tipe = String(r.tipe || '').toLowerCase();
    o.bruto += g; o.netto += n; o.qty += q; o.inv[String(r.invoice)] = 1;
    if (tipe.indexOf('endless') >= 0) { o.ea[0] += g; o.ea[1] += n; }
    if (tipe.indexOf('wholesale') >= 0) { o.wholesale[0] += g; o.wholesale[1] += n; }
    o.empDisc += Number(r.emp_disc) || 0;
    o.promo += Number(r.promo_value) || 0;
    o.coupon += Number(r.coupon) || 0;
    const P = o.prod[String(r.sku)] || (o.prod[String(r.sku)] = { nama: String(r.nama_sku), q: 0, b: 0, n: 0 });
    P.q += q; P.b += g; P.n += n;
    const vk = varianKey_(r.sku, r.nama_sku), parts = String(r.nama_sku).split(',');
    const V = o.vr[vk] || (o.vr[vk] = { nama: (parts.length >= 3 ? parts.slice(0, parts.length - 2).join(',').trim() + ' ' + parts[parts.length - 2].trim() : String(r.nama_sku)), q: 0, b: 0, n: 0 });
    V.q += q; V.b += g; V.n += n;
    const sp = String(r.sales_person || '').trim() || '(tanpa nama)';
    const R = o.ra[sp] || (o.ra[sp] = { b: 0, n: 0, inv: {} });
    R.b += g; R.n += n; R.inv[String(r.invoice)] = 1;
  });
  const R0 = Math.round;
  return {
    bruto: R0(o.bruto), netto: R0(o.netto), qty: o.qty, trx: Object.keys(o.inv).length,
    ea: { bruto: R0(o.ea[0]), netto: R0(o.ea[1]) }, wholesale: { bruto: R0(o.wholesale[0]), netto: R0(o.wholesale[1]) },
    empDisc: R0(o.empDisc), promo: R0(o.promo), coupon: R0(o.coupon),
    produk: Object.keys(o.prod).map(function (k) { const x = o.prod[k]; return [x.nama, x.q, R0(x.b), R0(x.n)]; })
      .sort(function (a, b) { return b[3] - a[3]; }).slice(0, 5),
    ra: Object.keys(o.ra).map(function (k) { const x = o.ra[k]; return [k, R0(x.b), R0(x.n), Object.keys(x.inv).length]; })
      .sort(function (a, b) { return b[2] - a[2]; }),
    varian: Object.keys(o.vr).map(function (k) { const x = o.vr[k]; return [k, x.nama, x.q, R0(x.b), R0(x.n)]; })
      .sort(function (a, b) { return b[4] - a[4]; }).slice(0, 15)
  };
}

/* ---------- traffic ---------- */
function trafficMap_(bulan) {
  const m = {};
  read_('traffic').forEach(function (r) {
    const d = String(r.tanggal);
    if ((!bulan || d.slice(0, 7) === bulan) && r.traffic !== '') m[d] = Number(r.traffic);
  });
  return m;
}
function syncTrafficIfNeeded_() {
  const c = CacheService.getScriptCache();
  if (c.get('trafsync')) return;
  try { syncTraffic_(); } catch (e) { Logger.log('Traffic gagal: ' + e); }
  c.put('trafsync', '1', 1800);
}
/** Baca traffic hari berjalan di tab DAILY REPORT sheet SOH lalu simpan per tanggal. */
function syncTraffic_() {
  const sh = SpreadsheetApp.openById(CFG.SOH_SHEET_ID).getSheetByName('DAILY REPORT');
  if (!sh) throw new Error('Tab DAILY REPORT tidak ditemukan');
  const v = sh.getRange('A5:W9').getDisplayValues();
  const m = String(v[0][0]).match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (!m) throw new Error('Tanggal di DAILY REPORT tidak terbaca: ' + v[0][0]);
  const mi = BULAN_PANJANG.indexOf(m[2].toUpperCase());
  if (mi < 0) throw new Error('Nama bulan tidak dikenal: ' + m[2]);
  const tgl = m[3] + '-' + pad_(mi + 1) + '-' + pad_(Number(m[1]));
  const head = v[2].map(function (x) { return String(x).trim().toLowerCase(); });
  const it = head.indexOf('traffic');
  if (it < 0) throw new Error('Kolom Traffic tidak ditemukan di DAILY REPORT');
  const traffic = numId_(v[4][it]);
  if (traffic == null) return { tanggal: tgl, traffic: null };
  withLock_(function () {
    const rows = read_('traffic');
    const ex = rows.filter(function (r) { return String(r.tanggal) === tgl; })[0];
    if (ex) { ex.traffic = traffic; ex.diperbarui = now_(); }
    else rows.push({ tanggal: tgl, traffic: traffic, diperbarui: now_() });
    rows.sort(function (a, b) { return String(a.tanggal) < String(b.tanggal) ? -1 : 1; });
    writeAll_('traffic', rows);
  });
  return { tanggal: tgl, traffic: traffic };
}
/** Dipanggil pemicu per jam supaya traffic tiap hari tetap tercatat walau web tidak dibuka. */
function catatTraffic() { try { rapikanDrive_(); } catch (e) { Logger.log('drive: ' + e); } try { cadanganHarian_(); } catch (e) { Logger.log('cadangan: ' + e); } try { bersihSesi_(); } catch (e) { Logger.log('sesi: ' + e); } try { cekDokumentasi_(); } catch (e) { Logger.log('dok: ' + e); } try { promoWebSync_(false); } catch (e) { Logger.log('promo web: ' + e); } try { kirimFeedback_(); } catch (e) { Logger.log('fb: ' + e); } return syncTraffic_(); }
function pasangCatatTraffic_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'catatTraffic') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('catatTraffic').timeBased().everyHours(1).create();
}

/* ---------- area Jateng 01 ---------- */
function readArea_() {
  const sh = SpreadsheetApp.openById(CFG.TARGET_SHEET_ID).getSheetByName('Report');
  if (!sh) throw new Error('Tab Report tidak ditemukan');
  const v = sh.getRange('A4:P45').getDisplayValues();
  const us = function (s) { s = String(s).trim(); if (!s || /[a-z]/i.test(s)) return null; const p = s.indexOf('%') >= 0; const n = Number(s.replace(/[%,]/g, '')); return isNaN(n) ? null : (p ? n / 100 : n); };
  const rows = v.slice(4).filter(function (r) { return String(r[0]).trim(); }).map(function (r) {
    return { site: String(r[0]).trim(), store: String(r[1]).trim(), achBulan: us(r[4]), achKum: us(r[9]), achHarian: us(r[14]) };
  });
  const stores = rows.filter(function (r) { return r.site !== 'TOTAL' && r.achKum != null; }).sort(function (a, b) { return b.achKum - a.achKum; });
  const me = stores.filter(function (r) { return r.site === CFG.STORE; })[0] || null;
  return {
    tanggal: String(v[0][1] || '').trim(),
    total: rows.filter(function (r) { return r.site === 'TOTAL'; })[0] || null,
    toko: me, peringkat: me ? stores.indexOf(me) + 1 : null, jumlah: stores.length
  };
}


/* =====================================================================
 * TAHAP 4: notifikasi (lonceng)
 *  - "Perlu keputusan" dihitung langsung dari data (selalu sesuai keadaan).
 *  - Kejadian lain dicatat di tab notifikasi; untuk = username atau 'admin'.
 * ===================================================================== */

Object.assign(API, {
  notif: function (req) {
    return notifCached_(auth_(req));
  },

  notifRead: function (req) {
    const u = auth_(req);
    const ids = req.semua ? null : (req.ids || []).map(String);
    return withLock_(function () {
      const all = read_('notifikasi');
      let n = 0;
      all.forEach(function (x) {
        const to = String(x.untuk);
        if (!(to === u.username || to === 'semua' || (u.role === 'admin' && to === 'admin'))) return;
        if (ids && ids.indexOf(String(x.id)) < 0) return;
        const list = String(x.dibaca || '').split(',').filter(String);
        if (list.indexOf(u.username) >= 0) return;
        list.push(u.username);
        x.dibaca = list.join(',');
        n++;
      });
      if (n) writeAll_('notifikasi', all);
      return { ditandai: n };
    });
  }
});


/** Lonceng notifikasi dengan cache 2 menit per orang; batal otomatis saat ada data baru (lihat NF_TABS_).
 *  2 menit juga menjaga pengingat berbasis jam (video, DSR, By Bin) tetap tepat waktu. */
function notifCached_(u) {
  const ver = PropertiesService.getScriptProperties().getProperty('ver_nf') || '0';
  const c = CacheService.getScriptCache(), k = 'nf_' + u.username + '_v' + ver + '_' + Math.floor(Date.now() / 120000);
  const hit = c.get(k);
  if (hit) { try { return JSON.parse(hit); } catch (e) { /* hitung ulang */ } }
  const out = notifFor_(u);
  try { c.put(k, JSON.stringify(out), 150); } catch (e) { /* terlalu besar */ }
  return out;
}

/** Isi lonceng notifikasi untuk satu user (dipakai web & push). */
function notifFor_(u) {
    const admin = u.role === 'admin';
  const today = today_();
  const items = [];
  const badges = { admin: 0, request: 0, tukar: 0 };

  const reqs = read_('request_jadwal');
  const tukar = read_('tukar_shift');

  if (admin) {
    const users = read_('users').filter(function (x) { return x.status === 'menunggu'; });
    reqs.filter(function (r) { return r.status === 'menunggu'; }).forEach(function (r) {
      const simp = String(r.pakai_simpanan) === 'ya';
      items.push({ id: 'live-req-' + r.id, live: true, level: 'aksi', jenis: simp ? 'simpanan' : 'request', waktu: String(r.dibuat),
        judul: r.nama + (simp ? ' pakai simpanan OFF' : ' minta ' + r.jenis), isi: tglPendek_(r.tanggal) + ' · ' + String(r.alasan || ''),
        link: '#/request', aksi: { tipe: 'req', id: String(r.id) } });
    });
    tukar.filter(function (t) { return t.status === 'menunggu_admin'; }).forEach(function (t) {
      items.push({ id: 'live-tukar-' + t.id, live: true, level: 'aksi', jenis: 'tukar', waktu: String(t.dibuat),
        judul: 'Tukar shift ' + t.nama_pemohon + ' ↔ ' + t.nama_rekan, isi: tglPendek_(t.tanggal) + ' · ' + t.shift_pemohon + ' ↔ ' + t.shift_rekan + ' · sudah diterima rekan',
        link: '#/tukar', aksi: { tipe: 'tukar', id: String(t.id) } });
    });
    users.forEach(function (x) {
      items.push({ id: 'live-user-' + x.username, live: true, level: 'aksi', jenis: 'akun', waktu: String(x.dibuat),
        judul: 'Akun baru: ' + x.nama, isi: '@' + x.username + ' menunggu disetujui', link: '#/admin', aksi: { tipe: 'akun', id: x.username } });
    });
    badges.admin = users.length;
    badges.request = reqs.filter(function (r) { return r.status === 'menunggu'; }).length;
    badges.tukar = tukar.filter(function (t) { return t.status === 'menunggu_admin'; }).length;

    // batas request periode berikutnya sudah dekat
    const nx = periodOf_(addDays_(periodOf_(today).end, 1));
    const batas = deadlineOf_(nx).slice(0, 10);
    const pend = reqs.filter(function (r) { return r.status === 'menunggu' && String(r.tanggal) >= nx.start && String(r.tanggal) <= nx.end; }).length;
    if (pend && today >= addDays_(batas, -4) && today < nx.start) {
      const sisa = Math.round((Date.parse(batas) - Date.parse(today)) / 864e5);
      items.push({ id: 'live-batas-' + nx.start, live: true, level: 'cek', jenis: 'batas', waktu: today + ' 00:00:00',
        judul: pend + ' request ' + nx.label + ' belum diputuskan',
        isi: sisa > 0 ? 'Batas request ' + tglPendek_(batas) + ' (' + sisa + ' hari lagi)' : sisa === 0 ? 'Batas request hari ini' : 'Batas request sudah lewat, periode mulai ' + tglPendek_(nx.start),
        link: '#/request' });
    }

    // DSR kemarin belum masuk (setelah jam 11)
    const mnt = menitNow_(), bData = Number(settings_().data_batas) || 660;
    const jamB = pad_(Math.floor(bData / 60)) + ':' + pad_(bData % 60);
    const kemarin = addDays_(today, -1);
    const latest = latestDate_();
    if (mnt >= bData && latest < kemarin) {
      items.push({ id: 'live-dsr-' + today, live: true, level: 'cek', jenis: 'dsr', waktu: today + ' ' + jamB + ':00',
        judul: 'DSR kemarin belum diunggah', isi: 'Data terakhir sampai ' + tglPendek_(latest), link: '#/unggah' });
    }
    if (mnt >= bData) {
      const bu = read_('bin_upload'), lb = bu.length ? String(bu[bu.length - 1].waktu).slice(0, 10) : '';
      if (lb < today) items.push({ id: 'live-bin-' + today, live: true, level: 'cek', jenis: 'bin', waktu: today + ' ' + jamB + ':00',
        judul: 'By Bin hari ini belum diunggah', isi: lb ? 'Unggahan terakhir ' + tglPendek_(lb) : 'Belum pernah diunggah', link: '#/unggahbin' });
    }
  } else {
    tukar.filter(function (t) { return t.status === 'menunggu_rekan' && t.rekan === u.username; }).forEach(function (t) {
      items.push({ id: 'live-ajak-' + t.id, live: true, level: 'aksi', jenis: 'tukar', waktu: String(t.dibuat),
        judul: t.nama_pemohon + ' mengajak tukar shift', isi: tglPendek_(t.tanggal) + ' · kamu ' + t.shift_rekan + ' → ' + t.shift_pemohon + ' · ' + String(t.alasan || ''),
        link: '#/tukar', aksi: { tipe: 'ajak', id: String(t.id) } });
    });
    badges.tukar = items.length;
  }

  // tugas video opening/closing sesuai shift hari ini
  try { dokTugas_(u, today).forEach(function (x) { items.push(x); }); } catch (e) { /* jadwal/Drive belum siap */ }
  try { // to-do harian: tugas shift-ku yang sudah lewat 30 menit tapi belum dicentang
    const H = todoHari_(today, u), me = H.orang.filter(function (p) { return p.key === H.saya; })[0];
    if (me && !me.off) {
      const lewat = H.tpl.concat(todoUntuk_(H.tpl, me.kode, settings_())).filter(function (t, i, arr) { return me.ids.indexOf(t.id) >= 0 && arr.findIndex(function (y) { return y.id === t.id; }) === i; })
        .filter(function (t) { const dn = H.done[t.id] || {}; return !t.kondisional && t.selesai + 30 <= H.menit && !(t.tipe === 'semua' ? dn[me.key] : (Object.keys(dn).length || H.auto[t.auto])); });
      if (lewat.length) items.push({ id: 'live-todo-' + today + '-' + lewat.length, live: true, level: 'cek', jenis: 'tim', waktu: today + ' ' + hhmm_(lewat[lewat.length - 1].selesai).replace('.', ':') + ':00',
        judul: lewat.length + ' tugas to-do belum dicentang', isi: lewat.slice(0, 3).map(function (t) { return t.tugas.toLowerCase(); }).join(' · '), link: '#/todo' });
    }
  } catch (e) {}
  // BAP kas: closing belum diisi, laporan POS, setoran terlambat, petty cash
  try { bapNotif_(u, today).forEach(function (x) { items.push(x); }); } catch (e) { Logger.log('notif kas: ' + e); }
  try { badges.fb = fbMasuk_(u).filter(function (x) { return !x.dibaca; }).length; } catch (e) { badges.fb = 0; }
  try {
    const hb = {}; read_('handover_baca').forEach(function (x) { if (x.username === u.username) hb[String(x.id)] = 1; });
    const lastHo = read_('handover').filter(function (x) { return String(x.tanggal) >= addDays_(today, -1) && x.username !== u.username; }).pop();
    badges.ho = lastHo && !hb[String(lastHo.id)] ? 1 : 0;
  } catch (e) { badges.ho = 0; }

  // catatan kejadian (60 hari terakhir, maks 60)
  const batasLama = addDays_(today, -60);
  const log = read_('notifikasi').filter(function (n) {
    const to = String(n.untuk);
    return (to === u.username || to === 'semua' || (admin && to === 'admin')) && String(n.waktu).slice(0, 10) >= batasLama;
  }).slice(-60).reverse().map(function (n) {
    const dib = String(n.dibaca || '').split(',').indexOf(u.username) >= 0;
    return { id: String(n.id), live: false, level: String(n.level), jenis: String(n.jenis), waktu: String(n.waktu),
      judul: String(n.judul), isi: String(n.isi), link: String(n.link), dibaca: dib };
  });

  try {
    const sudah = {};
    read_('pengumuman_baca').forEach(function (x) { if (x.username === u.username) sudah[String(x.id)] = 1; });
    badges.peng = read_('pengumuman').filter(function (p) { return p.aktif !== 'tidak' && !sudah[String(p.id)]; }).length;
  } catch (e) { badges.peng = 0; }
  try { badges.kb = kabariSiap_(); } catch (e) { badges.kb = 0; }
  const live = items.sort(function (a, b) { return a.level === b.level ? (a.waktu < b.waktu ? 1 : -1) : (a.level === 'aksi' ? -1 : 1); });
  const unread = live.length + log.filter(function (n) { return !n.dibaca && n.level !== 'info'; }).length;
  return { items: live.concat(log), unread: unread, badges: badges, waktu: now_() };
}

/** Catat notifikasi. Dipanggil di dalam withLock_ yang sudah berjalan. */
function notif_(untuk, level, jenis, judul, isi, link) {
  if (level !== 'info') PUSH_SEGERA[String(untuk)] = 1;
  try {
    append_('notifikasi', {
      id: Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMddHHmmss') + '-' + Math.random().toString(36).slice(2, 7),
      waktu: now_(), untuk: untuk, level: level, jenis: jenis,
      judul: String(judul || '').slice(0, 140), isi: String(isi || '').slice(0, 300), link: link || '', dibaca: ''
    });
    const s = sh_('notifikasi');
    if (s.getLastRow() > 1500) s.deleteRows(2, 500); // simpan yang terbaru saja
  } catch (e) { Logger.log('notif gagal: ' + e); }
}
function tglPendek_(iso) {
  const p = String(iso).slice(0, 10).split('-').map(Number);
  if (p.length < 3 || !p[0]) return String(iso);
  return p[2] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][p[1] - 1];
}
function rupiah_(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }


/* =====================================================================
 * TAHAP 5: stok by bin, cek display, master artikel, New Arrival
 * ===================================================================== */

/** Kunci varian = generic + warna, mis. 910010286.BLK (sama dengan kolom Cross-Site master artikel). */
function varianKey_(sku, nama) {
  const s = String(sku || '').trim();
  const g = s.length > 9 ? s.slice(0, 9) : s;
  const parts = String(nama || '').split(',');
  const w = parts.length >= 3 ? parts[parts.length - 2].trim().toUpperCase() : '';
  return g + (w ? '.' + w : '');
}
function prop_(k, v) {
  const p = PropertiesService.getScriptProperties();
  if (v === undefined) { const x = p.getProperty(k); try { return x ? JSON.parse(x) : null; } catch (e) { return null; } }
  if (v === null) p.deleteProperty(k); else p.setProperty(k, JSON.stringify(v));
}
function appendRows_(n, objs) {
  if (!objs.length) return;
  const s = sh_(n), h = TABS[n];
  const r = s.getLastRow() + 1;
  const need = r + objs.length - 1;
  if (s.getMaxRows() < need) s.insertRowsAfter(s.getMaxRows(), need - s.getMaxRows());
  formatCols_(s, n, r, objs.length);
  s.getRange(r, 1, objs.length, h.length).setValues(objs.map(function (o) { return h.map(function (k) { return o[k] == null ? '' : o[k]; }); }));
}

Object.assign(API, {
  /* ---------- by bin ---------- */
  binUpload: function (req) {
    const u = auth_(req);
    const rows = req.rows || [];
    if (!rows.length) throw new Error('File tidak berisi data');
    const lokasi = String(req.lokasi || '');
    if (lokasi && lokasi.indexOf(CFG.STORE) < 0) throw new Error('File ini bukan stok toko ' + CFG.STORE + ' (' + lokasi + ')');
    const F = TABS.bin;
    const objs = rows.map(function (r, i) {
      if (!Array.isArray(r) || r.length !== F.length) throw new Error('Format baris ke-' + (i + 1) + ' tidak sesuai. Muat ulang halaman lalu coba lagi.');
      const o = {};
      F.forEach(function (k, j) { o[k] = r[j]; });
      ['total', 'available', 'allocated', 'proses'].forEach(function (k) { o[k] = Number(o[k]) || 0; });
      o.sku = String(o.sku); o.generic = String(o.generic || '');
      return o;
    });
    return simpanBin_(objs, u, req.fileName);
  },

  binData: function (req) {
    auth_(req);
    const ups = read_('bin_upload');
    const last = ups.length ? ups[ups.length - 1] : null;
    const F = TABS.bin;
    const rows = read_('bin').map(function (o) { return F.map(function (k) { return o[k]; }); });
    const pertama = {};
    read_('varian_pertama').forEach(function (x) { pertama[String(x.varian)] = x.baseline === 'ya' ? '' : String(x.pertama); });
    return {
      upload: last ? { waktu: String(last.waktu), nama: last.username === 'email' ? 'Email CARE (otomatis)' : namaUser_(last.username), file: String(last.nama_file), pcs: Number(last.pcs), sku: Number(last.sku) } : null,
      kolom: F, rows: rows, pertama: pertama, today: today_(), naHari: Number(settings_().na_hari) || CFG.NA_HARI
    };
  },

  /** Pastikan stok by bin paling baru: cek email export By Bin dari CARE sekarang (maks. sekali per menit). */
  binSegarkan: function (req) {
    auth_(req);
    const p = PropertiesService.getScriptProperties(), lalu = Number(p.getProperty('BIN_CEK_AKHIR') || 0);
    let pesan = 'baru saja dicek';
    if (Date.now() - lalu > 60000) {
      p.setProperty('BIN_CEK_AKHIR', String(Date.now()));
      try { pesan = cekEmailBin_() || 'tidak ada export By Bin baru di email'; } catch (e) { pesan = 'GAGAL: ' + (e.message || e); }
    }
    const ups = read_('bin_upload'), l = ups.length ? ups[ups.length - 1] : null;
    return { pesan: pesan, upload: l ? { waktu: String(l.waktu), file: String(l.nama_file), oleh: l.username === 'email' ? 'Email CARE (otomatis)' : namaUser_(l.username) } : null };
  },

  binUploads: function (req) {
    auth_(req);
    const names = namesMap_();
    return read_('bin_upload').slice(-15).reverse().map(function (r) {
      return { waktu: String(r.waktu), nama: r.username === 'email' ? 'Email CARE (otomatis)' : (names[r.username] || r.username), file: String(r.nama_file), baris: Number(r.baris), sku: Number(r.sku), pcs: Number(r.pcs) };
    });
  },

  /* ---------- master artikel ---------- */
  masterMap: function (req) {
    auth_(req);
    const F = TABS.master;
    const out = {};
    read_('master').forEach(function (o) { out[String(o.varian)] = F.slice(1).map(function (k) { return o[k]; }); });
    return { kolom: F.slice(1), map: out, info: prop_('master_loaded'), today: today_(), naHari: Number(settings_().na_hari) || CFG.NA_HARI };
  },

  masterStatus: function (req) {
    const u = auth_(req);
    const cek = prop_('master_cek');
    const pend0 = prop_('master_pending');
    if (req.cekSekarang || !cek || Date.now() - Number(cek) > 12 * 3600e3 || (pend0 && !pend0.ready)) { try { cekMaster(); } catch (e) { Logger.log(e); } }
    const proc = prop_('master_proc');
    return {
      loaded: prop_('master_loaded'), pending: prop_('master_pending'), error: prop_('master_error'),
      proses: proc && Date.now() - proc.at < 15 * 60e3 ? proc : null, admin: u.role === 'admin'
    };
  },

  masterClaim: function (req) {
    const u = auth_(req, true);
    return withLock_(function () {
      const pend = prop_('master_pending');
      if (!pend) throw new Error('Tidak ada master artikel baru untuk dimuat');
      if (!pend.ready) throw new Error('File master sedang disiapkan, coba lagi beberapa menit lagi');
      const proc = prop_('master_proc');
      if (proc && proc.by !== u.username && Date.now() - proc.at < 15 * 60e3) throw new Error('Sedang dimuat oleh ' + proc.nama);
      prop_('master_proc', { by: u.username, nama: u.nama, at: Date.now(), id: pend.id });
      const set = {};
      read_('bin').forEach(function (o) { set[String(o.generic || String(o.sku).slice(0, 9))] = 1; });
      const sh = sh_('dsr'), last = sh.getLastRow();
      if (last > 1) sh.getRange(2, TABS.dsr.indexOf('sku') + 1, last - 1, 1).getValues().forEach(function (r) { const k = String(r[0]); if (k) set[k.slice(0, 9)] = 1; });
      return { file: pend, chunks: pend.parts.length, generics: Object.keys(set), naHari: CFG.NA_HARI };
    });
  },

  masterChunk: function (req) {
    auth_(req, true);
    const pend = prop_('master_pending');
    if (!pend || pend.id !== req.id) throw new Error('File master sudah berganti, muat ulang halaman');
    const i = Number(req.i) || 0;
    if (!pend.parts || !pend.parts[i]) throw new Error('Potongan file tidak ditemukan');
    return { i: i, data: DriveApp.getFileById(pend.parts[i]).getBlob().getDataAsString() };
  },

  masterSave: function (req) {
    const u = auth_(req, true);
    const pend = prop_('master_pending');
    if (!pend || pend.id !== req.id) throw new Error('File master sudah berganti, muat ulang halaman');
    const F = TABS.master;
    const objs = (req.rows || []).map(function (r) { const o = {}; F.forEach(function (k, j) { o[k] = r[j]; }); o.harga = Number(o.harga) || 0; return o; });
    return withLock_(function () {
      if (Number(req.part) === 0) writeAll_('master', objs); else appendRows_('master', objs);
      if (!req.selesai) return { ok: true };
      const n = sh_('master').getLastRow() - 1;
      prop_('master_loaded', { id: pend.id, nama: pend.nama, folder: pend.folder, modified: pend.modified, waktu: now_(), oleh: u.nama, varian: n, sig: pend.sig, artikel: Number(req.artikel) || 0, sku: Number(req.sku) || 0, skuV: 2 });
      prop_('master_pending', null); prop_('master_proc', null); prop_('master_error', null);
      hapusCacheMaster_();
      bumpVersion_();
      katalogBaru_();
      log_(u.username, 'muat master artikel', pend.nama + ' · ' + n + ' varian');
      notif_('admin', 'info', 'master', 'Master artikel diperbarui', pend.nama + ' · ' + rupiah_(n) + ' varian dimuat', '#/stokart');
      return { varian: n };
    }, 120000);
  },

  /** Indeks SKU master (sku → varian & ukuran) untuk putaway. Dikirim sebelum masterSave terakhir. */
  masterSkuSave: function (req) {
    auth_(req, true);
    const pend = prop_('master_pending');
    if (!pend || pend.id !== req.id) throw new Error('File master sudah berganti, muat ulang halaman');
    const objs = (req.rows || []).filter(function (r) { return Array.isArray(r) && r[0]; }).map(function (r) { return { sku: String(r[0]), varian: String(r[1] || ''), ukuran: String(r[2] || ''), nama: String(r[3] || '').slice(0, 80), lv2: String(r[4] || ''), lv3: String(r[5] || ''), lv4: String(r[6] || '') }; });
    return withLock_(function () {
      if (Number(req.part) === 0) { sh_('master_sku').getRange(1, 1, 1, TABS.master_sku.length).setValues([TABS.master_sku]); writeAll_('master_sku', objs); } else appendRows_('master_sku', objs);
      return { ok: true };
    }, 120000);
  },

  masterFail: function (req) {
    const u = auth_(req, true);
    const msg = String(req.pesan || '').slice(0, 200);
    prop_('master_proc', null);
    prop_('master_error', { waktu: now_(), pesan: msg });
    notif_('admin', 'cek', 'master', 'Master artikel gagal dimuat', msg, '#/unggahbin');
    log_(u.username, 'gagal muat master', msg);
    return true;
  }
});

/* ===================== Putaway barang datang ===================== */
Object.assign(API, {
  /** Data untuk menentukan bin putaway: varian, warna, ukuran & MC level per SKU, plus penjualan per ukuran (golden size). */
  putawayInfo: function (req) {
    auth_(req);
    const minta = {};
    (req.skus || []).forEach(function (k) { k = String(k).trim(); if (/^\d{6,13}$/.test(k)) minta[k] = 1; });
    const skus = Object.keys(minta);
    if (!skus.length) throw new Error('Tidak ada SKU');
    if (skus.length > 3000) throw new Error('Maksimal 3.000 SKU sekali proses');
    const sp = function (nama) {
      const p = String(nama || '').split(',');
      return p.length >= 3 ? { nama: p.slice(0, p.length - 2).join(',').trim(), warna: p[p.length - 2].trim().toUpperCase(), ukuran: p[p.length - 1].trim() } : { nama: String(nama || '').trim(), warna: '', ukuran: '' };
    };
    const out = {};
    // 1. indeks SKU master
    const IX = skuIndex_();
    skus.forEach(function (k) {
      const r = IX[k]; if (!r) return;
      out[k] = { varian: r[0], ukuran: r[1], nama: r[2], lv: r[5] ? { lv2: r[3], lv3: r[4], lv4: r[5] } : null, sumber: 'master' };
    });
    // 2. cadangan: nama SKU di By Bin, DSR, list New Arrival
    const isi = function (k, nama, sumber) {
      if (!minta[k] || (out[k] && out[k].nama)) return;
      const x = sp(nama), g = k.length > 9 ? k.slice(0, 9) : k;
      const o = out[k] || (out[k] = { varian: g + (x.warna ? '.' + x.warna : ''), ukuran: x.ukuran, sumber: sumber });
      o.nama = x.nama; if (!o.ukuran) o.ukuran = x.ukuran;
    };
    const BL = {}; // MC level dari By Bin per generic (cadangan bila master tidak punya)
    read_('bin').forEach(function (r) {
      isi(String(r.sku), r.nama, 'bybin');
      const g = String(r.sku).slice(0, 9); if (!BL[g] && r.lv4) BL[g] = { lv2: String(r.lv2), lv3: String(r.lv3), lv4: String(r.lv4) };
    });
    const P = promoBaca_();
    if (P && P.na) P.na.forEach(function (r) { isi(String(r[0]), r[2], 'listpromo'); const o = out[String(r[0])]; if (o && !o.lv && r[5]) o.lv = { lv2: String(r[3]), lv3: String(r[4]), lv4: String(r[5]) }; });
    // 3. atribut varian dari master (MC level)
    const M = {}, MG = {};
    read_('master').forEach(function (m) { M[String(m.varian)] = m; if (!MG[String(m.generic)]) MG[String(m.generic)] = m; });
    // penjualan per ukuran (golden size): per generic & per Lv4, 12 bulan terakhir
    const DA = dsrUkuran_(), golden = {};
    skus.forEach(function (k) { const g = k.slice(0, 9); if (DA.golden[g]) golden[g] = DA.golden[g]; if (DA.nama[k]) isi(k, DA.nama[k], 'dsr'); });
    const kat = DA.kat;
    const hasil = {};
    skus.forEach(function (k) {
      const o = out[k], g = k.slice(0, 9);
      if (!o) { // SKU tidak ada di indeks: pakai data generic (warna & ukuran tidak diketahui)
        const mg = MG[g] || BL[g];
        hasil[k] = mg ? { varian: g, generic: g, ukuran: '', warna: '', nama: mg.nama || '', lv2: String(mg.lv2), lv3: String(mg.lv3), lv4: String(mg.lv4), sumber: 'generic' } : null;
        return;
      }
      const m = M[o.varian] || o.lv || MG[g] || BL[g];
      hasil[k] = {
        varian: o.varian, generic: g, ukuran: o.ukuran, warna: o.varian.indexOf('.') > 0 ? o.varian.split('.').slice(1).join('.') : '',
        nama: (m && m.nama) || o.nama || '', lv2: m ? String(m.lv2) : '', lv3: m ? String(m.lv3) : '', lv4: m ? String(m.lv4) : '', sumber: o.sumber
      };
    });
    const ml = prop_('master_loaded');
    return { info: hasil, golden: golden, kat: kat, tpl: putawayTpl_(), master: ml ? { nama: ml.nama, waktu: ml.waktu, sku: ml.sku || 0 } : null };
  }
});

/** Template penempatan bin per kategori MC: {KATEGORI: [binSell, binWa]}. */
function putawayTpl_() {
  const o = {};
  read_('putaway_tpl').forEach(function (r) { const k = String(r.kategori).trim().toUpperCase(); if (k) o[k] = [String(r.bin_sell || '').trim().toUpperCase(), String(r.bin_wa || '').trim().toUpperCase()]; });
  return o;
}
Object.assign(API, {
  putawayTpl: function (req) { auth_(req); return putawayTpl_(); },
  /** Simpan template (admin): rows [[kategori, binSell, binWa]] — menggantikan seluruh template. */
  putawayTplSave: function (req) {
    const a = auth_(req, true);
    const rows = (req.rows || []).filter(function (r) { return Array.isArray(r) && String(r[0] || '').trim() && (String(r[1] || '').trim() || String(r[2] || '').trim()); })
      .map(function (r) { return { kategori: String(r[0]).trim().toUpperCase().slice(0, 60), bin_sell: String(r[1] || '').trim().toUpperCase().slice(0, 30), bin_wa: String(r[2] || '').trim().toUpperCase().slice(0, 30), diubah: now_(), oleh: a.username }; });
    withLock_(function () { writeAll_('putaway_tpl', rows); });
    log_(a.username, 'template putaway', rows.length + ' kategori');
    return putawayTpl_();
  }
});
/** Indeks SKU master {sku: [varian, ukuran, nama, lv2, lv3, lv4]} — disimpan di cache (dibaca ulang tiap master berganti). */
function skuIndex_() {
  const ml = prop_('master_loaded'), k = 'msku_' + String((ml && ml.sig) || '').replace(/\W/g, '').slice(-24);
  const hit = cacheAmbilBesar_(k);
  if (hit) return hit;
  const IX = {};
  read_('master_sku').forEach(function (r) { IX[String(r.sku)] = [String(r.varian), String(r.ukuran), String(r.nama || ''), String(r.lv2 || ''), String(r.lv3 || ''), String(r.lv4 || '')]; });
  cacheSimpanBesar_(k, IX, 21600);
  return IX;
}
/** Penjualan per ukuran 12 bulan (per generic & per Lv4) + nama SKU yang pernah terjual — untuk golden size putaway. */
function dsrUkuran_() {
  const ver = PropertiesService.getScriptProperties().getProperty('ver') || '0', k = 'padsr_' + today_() + '_' + ver;
  const hit = cacheAmbilBesar_(k);
  if (hit) return hit;
  const dari = addDays_(today_(), -365), golden = {}, kat = {}, nama = {};
  read_('dsr').forEach(function (r) {
    if (!isSalesLine_(r) || String(r.tanggal) < dari) return;
    const sku = String(r.sku), q = Number(r.qty) || 0, p = String(r.nama_sku || '').split(',');
    nama[sku] = String(r.nama_sku || '');
    const u = p.length >= 3 ? p[p.length - 1].trim() : ''; if (!u || !q) return;
    const g = sku.slice(0, 9), o = golden[g] || (golden[g] = {}); o[u] = (o[u] || 0) + q;
    const k4 = String(r.kat4 || '').trim().toUpperCase();
    if (k4) { const o2 = kat[k4] || (kat[k4] = {}); o2[u] = (o2[u] || 0) + q; }
  });
  const D = { golden: golden, kat: kat, nama: nama };
  cacheSimpanBesar_(k, D, 21600);
  return D;
}

/** Cari file master artikel terbaru di folder MASTER ARTIKEL (subfolder bulan dengan nomor terbesar). */
function masterLatest_() {
  const root = DriveApp.getFolderById(CFG.MASTER_FOLDER_ID);
  let best = null;
  const it = root.getFolders();
  while (it.hasNext()) {
    const f = it.next();
    const m = String(f.getName()).match(/^(\d+)/);
    const n = m ? Number(m[1]) : 0;
    const t = f.getDateCreated().getTime();
    if (!best || n > best.n || (n === best.n && t > best.t)) best = { f: f, n: n, t: t };
  }
  const folders = best ? [best.f, root] : [root];
  for (let i = 0; i < folders.length; i++) {
    let file = null;
    const fi = folders[i].getFiles();
    while (fi.hasNext()) {
      const x = fi.next();
      if (!/\.xlsx?$/i.test(x.getName()) && x.getMimeType() !== MimeType.MICROSOFT_EXCEL) continue;
      if (!file || x.getLastUpdated() > file.getLastUpdated()) file = x;
    }
    if (file) {
      const mod = Utilities.formatDate(file.getLastUpdated(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss');
      return { id: file.getId(), nama: file.getName(), folder: folders[i].getName(), modified: mod, size: file.getSize(), sig: file.getId() + '|' + mod };
    }
  }
  return null;
}

/** Dijalankan tiap hari (dan saat web dibuka bila sudah > 12 jam): tandai bila ada master baru. */
function cekMaster() {
  prop_('master_cek', Date.now());
  const f = masterLatest_();
  if (!f) return null;
  const loaded = prop_('master_loaded');
  if (loaded && loaded.sig === f.sig && loaded.sku && loaded.skuV === 2) { prop_('master_pending', null); return f; } // master lama tanpa indeks SKU dimuat ulang
  const pend = prop_('master_pending');
  if (!pend || pend.sig !== f.sig) {
    f.ready = false;
    prop_('master_pending', f);
    // file besar disiapkan di latar (pemicu sekali jalan) supaya web tidak menunggu lama
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'siapkanMaster') ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('siapkanMaster').timeBased().after(30 * 1000).create();
  } else if (!pend.ready && Date.now() - Number(prop_('master_siap_mulai') || 0) > 15 * 60e3 &&
    !ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'siapkanMaster'; })) {
    ScriptApp.newTrigger('siapkanMaster').timeBased().after(30 * 1000).create();
  }
  return f;
}

/** Pemicu latar: ubah file master jadi potongan teks kecil di folder cache Drive. */
function siapkanMaster() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'siapkanMaster') ScriptApp.deleteTrigger(t); });
  const pend = prop_('master_pending');
  if (!pend || pend.ready) return;
  prop_('master_siap_mulai', Date.now());
  try {
    hapusCacheMaster_();
    const b64 = Utilities.base64Encode(DriveApp.getFileById(pend.id).getBlob().getBytes());
    const folder = folderCacheMaster_();
    const parts = [];
    for (let a = 0, i = 0; a < b64.length; a += CFG.MASTER_CHUNK, i++) {
      parts.push(folder.createFile('master_' + i + '.txt', b64.slice(a, a + CFG.MASTER_CHUNK), MimeType.PLAIN_TEXT).getId());
    }
    const cur = prop_('master_pending');
    if (!cur || cur.sig !== pend.sig) return;
    cur.ready = true; cur.parts = parts;
    prop_('master_pending', cur);
    prop_('master_error', null);
    withLock_(function () {
      notif_('admin', 'info', 'master', 'Master artikel baru siap dimuat', cur.folder + ' · ' + cur.nama + ' · dimuat otomatis saat admin membuka web di komputer', '#/unggahbin');
    });
  } catch (e) {
    prop_('master_error', { waktu: now_(), pesan: 'Gagal menyiapkan file: ' + e.message });
    withLock_(function () { notif_('admin', 'cek', 'master', 'Master artikel gagal disiapkan', String(e.message || e).slice(0, 200), '#/unggahbin'); });
  }
}
function folderCacheMaster_() { return folderSistem_(); }
function hapusCacheMaster_() {
  try {
    const it = folderCacheMaster_().getFiles();
    while (it.hasNext()) { const f = it.next(); if (/^master_\d+\.txt$/.test(f.getName())) f.setTrashed(true); } // file lain di folder Sistem (mis. list promo) jangan ikut terhapus
  } catch (e) { Logger.log('cache master: ' + e); }
}
function pasangCekMaster_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'cekMaster') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('cekMaster').timeBased().everyDays(1).atHour(6).create();
}


/* =====================================================================
 * TAHAP 6: Briefing pagi (sales kemarin, posisi bulan, fokus otomatis)
 * ===================================================================== */
const PARTAI_MIN_QTY = 15; // invoice ≥ 15 pcs / wholesale tidak dihitung untuk UPT & basket

Object.assign(API, {
  briefing: function (req) {
    auth_(req);
    const today = today_();
    const kemarin = /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : addDays_(today, -1);
    const latest = latestDate_();
    syncTrafficIfNeeded_();
    const out = briefingData_(kemarin);
    const tr = read_('traffic').filter(function (x) { return String(x.tanggal) === kemarin; })[0];
    out.hari.traffic = tr && tr.traffic !== '' ? Number(tr.traffic) : null;
    out.kemarin = kemarin; out.today = today; out.dataSampai = latest;
    out.target = { upt: settings_().target_upt, basket: settings_().target_basket };
    return out;
  }
});

/** UPT & basket bulan berjalan (1..tgl), bulan lalu periode sama, dan rekor bulanan; tanpa pembelian partai/wholesale. */
function kpiBriefing_(rows, tgl) {
  const inv = {};
  rows.forEach(function (r) {
    if (!isSalesLine_(r)) return;
    const k = String(r.invoice);
    const o = inv[k] || (inv[k] = { t: String(r.tanggal), q: 0, b: 0, n: 0, ws: false });
    o.q += Number(r.qty) || 0; o.b += Number(r.gross) || 0; o.n += Number(r.net) || 0;
    if (String(r.tipe || '').toLowerCase().indexOf('wholesale') >= 0) o.ws = true;
  });
  const d = Number(tgl.slice(8, 10));
  const ym = tgl.slice(0, 7);
  const p = ym.split('-').map(Number);
  const lm = (p[1] === 1 ? (p[0] - 1) + '-12' : p[0] + '-' + pad_(p[1] - 1));
  const acc = function () { return { q: 0, b: 0, n: 0, t: 0, partai: 0 }; };
  const cur = acc(), last = acc(), months = {};
  Object.keys(inv).forEach(function (k) {
    const o = inv[k];
    const m = o.t.slice(0, 7), day = Number(o.t.slice(8, 10));
    const partai = o.ws || o.q >= PARTAI_MIN_QTY;
    const add = function (A) { if (partai) { A.partai++; return; } A.q += o.q; A.b += o.b; A.n += o.n; A.t++; };
    if (m === ym && day <= d) add(cur);
    if (m === lm && day <= d) add(last);
    if (m <= ym) { months[m] = months[m] || acc(); if (m < ym || day <= d) add(months[m]); }
  });
  const fin = function (A) { return { upt: A.t ? A.q / A.t : null, basketB: A.t ? A.b / A.t : null, basketN: A.t ? A.n / A.t : null, trx: A.t, partai: A.partai }; };
  const best = { upt: null, basketB: null, basketN: null };
  Object.keys(months).forEach(function (m) {
    const f = fin(months[m]);
    if (f.trx < 50) return; // bulan dengan data terlalu sedikit diabaikan
    ['upt', 'basketB', 'basketN'].forEach(function (k) { if (f[k] != null && (!best[k] || f[k] > best[k].nilai)) best[k] = { nilai: f[k], bulan: m }; });
  });
  return { bulanIni: fin(cur), bulanLalu: fin(last), bulanLaluKey: lm, rekor: best, partaiMin: PARTAI_MIN_QTY };
}


/* =====================================================================
 * TAHAP 7: Dokumentasi video opening/closing
 * Video diunggah lewat "mesin upload" di akun pemilik folder (lihat Upload.gs).
 * Basecamp memberi tiket bertanda tangan, lalu membaca isi folder untuk daftar & status.
 * Kunci & alamat mesin upload disimpan di Script Properties: UPLOAD_URL, UPLOAD_SECRET.
 * ===================================================================== */
const DOK_FOLDER_ID = '1qlwAdXg_liYKpyXrOLMwa5NohxpK8xZy';
const DOK_MUNDUR_HARI = 3650; // semua anggota tim boleh mengunggah untuk tanggal berapa pun yang sudah lewat (bukan masa depan)
const DOK_RE = /^(\d{4}-\d{2}-\d{2}) (OPENING|CLOSING) - (.+?) (\d{4})\.(\w+)$/;

Object.assign(API, {
  dokTiket: function (req) {
    const u = auth_(req);
    const p = PropertiesService.getScriptProperties();
    const url = p.getProperty('UPLOAD_URL'), key = p.getProperty('UPLOAD_SECRET');
    if (!url || !key) throw new Error('Mesin upload belum disambungkan. Hubungi admin.');
    const jenis = String(req.jenis || '').toUpperCase();
    if (!/^(OPENING|CLOSING)$/.test(jenis)) throw new Error('Pilih Opening atau Closing');
    const set = settings_();
    const now = new Date(), today = today_();
    let tgl = String(req.tanggal || today);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) throw new Error('Tanggal tidak valid');
    if (tgl > today) throw new Error('Tanggal tidak boleh di masa depan');
    const batasMundur = DOK_MUNDUR_HARI;
    if (tgl < addDays_(today, -batasMundur)) throw new Error('Tanggal paling lama ' + batasMundur + ' hari ke belakang');
    const payload = { id: Utilities.getUuid(), u: u.username, n: u.nama, j: jenis, max: Math.round(Number(set.dok_max_mb || 300) * 1048576),
      exp: Date.now() + 6 * 3600e3, t: tgl, h: Utilities.formatDate(now, CFG.TZ, 'HHmm') };
    const b = Utilities.base64EncodeWebSafe(JSON.stringify(payload)).replace(/=+$/, '');
    const sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(b, key)).replace(/=+$/, '');
    return { url: url, tiket: b + '.' + sig, max: payload.max };
  },

  dokSelesai: function (req) {
    const u = auth_(req);
    const jenis = String(req.jenis || '').toUpperCase();
    const tg = /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : today_();
    CacheService.getScriptCache().removeAll(['dok_' + tg.slice(0, 7), 'dok_' + today_().slice(0, 7), 'dok_bulan']);
    bumpNf_(); // tugas video di lonceng langsung hilang
    log_(u.username, 'unggah video ' + jenis.toLowerCase(), String(req.nama || '').slice(0, 120));
    withLock_(function () {
      if (u.role !== 'admin') notif_('admin', 'info', 'video', 'Video ' + jenis.toLowerCase() + ' diunggah oleh ' + u.nama,
        String(req.nama || '') + (req.size ? ' · ' + Math.round(req.size / 1048576) + ' MB' : ''), '#/dokumentasi');
    });
    return true;
  },

  dokList: function (req) {
    auth_(req);
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : today_().slice(0, 7);
    const c = CacheService.getScriptCache();
    const hit = c.get('dok_' + bulan);
    const items = hit ? JSON.parse(hit) : dokBaca_(bulan);
    if (!hit) { try { c.put('dok_' + bulan, JSON.stringify(items), 120); } catch (e) {} }
    let bl = c.get('dok_bulan');
    if (!bl) {
      const list = [];
      const it = DriveApp.getFolderById(DOK_FOLDER_ID).getFolders();
      while (it.hasNext()) { const m = String(it.next().getName()).match(/^(\d{4}-\d{2})/); if (m) list.push(m[1]); }
      bl = JSON.stringify(list.sort().reverse());
      try { c.put('dok_bulan', bl, 600); } catch (e) {}
    }
    const set = settings_();
    const p = PropertiesService.getScriptProperties();
    const kirim = dokTerkirim_(), antre = {};
    read_('dok_antre').forEach(function (r) { antre[String(r.file_id)] = String(r.didaftar || ''); });
    items.forEach(function (x) { const k = kirim[x.id]; x.fany = k ? { ok: true, waktu: k.waktu, link: k.link } : x.size > DOK_PA_MAKS ? { ok: false, besar: true } : antre[x.id] ? { ok: false, antre: antre[x.id] } : { ok: false }; });
    return { bulan: bulan, items: items, bulanTersedia: JSON.parse(bl), today: today_(), sekarang: Utilities.formatDate(new Date(), CFG.TZ, 'HH:mm'),
      mundur: DOK_MUNDUR_HARI,
      batasOpen: Number(set.dok_batas_open), batasClose: Number(set.dok_batas_close), maxMb: Number(set.dok_max_mb),
      siap: !!(p.getProperty('UPLOAD_URL') && p.getProperty('UPLOAD_SECRET')), fanyLink: p.getProperty('FANY_LINK') || '' };
  },

  /** Admin: susun ulang antrean kiriman ke OneDrive Pak Fany (semua bulan). */
  dokAntreSemua: function (req) { auth_(req, true); return dokAntre_(true); },
  /** Admin: ID file antrean & folder penanda untuk alur Power Automate. */
  dokPaInfo: function (req) { auth_(req, true); const r = dokAntre_(false); const n = dokPaBaca_(); return { antreFile: dokPaFile_().getId(), tandaFolder: dokPaTanda_().getId(), tandaUrl: dokPaTanda_().getUrl(), antre: r.antre, dibaca: n }; },

  /** Petugas menandai video sudah diunggah manual ke folder Pak Fany (opsi semi-otomatis). */
  /** Ganti video lama dengan yang baru diunggah: video lama dibuang ke sampah lewat mesin upload (akun pemilik folder).
   *  Bila mesin upload belum mendukung, video lama disembunyikan dari Basecamp & antrean, admin diberi tahu untuk menghapus manual. */
  dokGanti: function (req) {
    const u = auth_(req);
    const lama = (req.lama || []).map(String).filter(function (x) { return /^[\w-]{10,}$/.test(x); }).slice(0, 5);
    const baru = String(req.baru || '');
    if (!lama.length) throw new Error('Video lama tidak ada');
    const kirim = dokTerkirim_(), info = [];
    lama.forEach(function (id) {
      const f = DriveApp.getFileById(id), m = String(f.getName()).match(DOK_RE);
      if (!m) throw new Error('Bukan video dokumentasi');
      if (u.role !== 'admin' && String(f.getDescription() || '').indexOf('(' + u.username + ')') < 0) throw new Error('Hanya pengunggah atau admin yang bisa mengganti video ' + f.getName());
      info.push({ id: id, nama: f.getName() });
    });
    let dibuang = false, alasan = '';
    try { dokMesin_('buang', u, { g: lama }); dibuang = true; } catch (e) { alasan = String(e.message || e); }
    withLock_(function () {
      appendRows_('dok_ganti', info.map(function (x) { return { file_id: x.id, nama: x.nama, waktu: now_(), oleh: u.nama, baru: baru, status: dibuang ? 'dibuang ke sampah' : 'hapus manual' }; }));
      const antre = read_('dok_antre').filter(function (r) { return lama.indexOf(String(r.file_id)) < 0; });
      writeAll_('dok_antre', antre);
    });
    try { dokAntre_(false); } catch (e) {}
    const c = CacheService.getScriptCache();
    c.removeAll(info.map(function (x) { return 'dok_' + x.nama.slice(0, 7); }).concat(['dok_' + today_().slice(0, 7)]));
    const diFany = info.filter(function (x) { return kirim[x.id]; });
    const pesan = [];
    pesan.push(dibuang ? 'Video lama dibuang ke sampah Drive.' : 'Video lama disembunyikan; admin akan menghapusnya manual dari Drive toko.');
    if (diFany.length) pesan.push('Video lama sudah terlanjur di folder Pak Fany, hapus manual di OneDrive: ' + diFany.map(function (x) { return x.nama; }).join(', '));
    if (!dibuang || diFany.length) notif_('admin', 'info', 'video', 'Video diganti oleh ' + u.nama + (dibuang ? '' : ' · perlu dihapus manual'),
      info.map(function (x) { return x.nama; }).join(', ') + (diFany.length ? ' · sudah di folder Pak Fany, hapus juga di OneDrive' : '') + (alasan && !dibuang ? ' · ' + alasan : ''), '#/dokumentasi');
    log_(u.username, 'ganti video', info.map(function (x) { return x.nama; }).join(', ') + (dibuang ? '' : ' (manual)'));
    return { dibuang: dibuang, diFany: diFany.length, pesan: pesan.join(' ') };
  },

  dokFanyTandai: function (req) {
    const u = auth_(req);
    const ids = (req.ids || []).map(String).filter(function (x) { return /^[\w-]{10,}$/.test(x); }).slice(0, 50);
    if (!ids.length) throw new Error('Pilih video');
    const sudah = dokTerkirim_(), nama = {};
    (req.nama || []).forEach(function (n, i) { nama[ids[i]] = String(n || '').slice(0, 150); });
    const baru = ids.filter(function (id) { return !sudah[id]; }).map(function (id) { return { file_id: id, nama: nama[id] || '', waktu: now_(), link: '', catatan: 'manual · ' + u.nama }; });
    if (baru.length) withLock_(function () { appendRows_('dok_terkirim', baru); });
    CacheService.getScriptCache().removeAll(['dok_' + today_().slice(0, 7)]);
    log_(u.username, 'video ke folder Pak Fany', baru.length + ' video (manual)');
    return { ditandai: baru.length };
  },
  /** Admin: link folder OneDrive Pak Fany (tidak disimpan di GitHub). */
  setFanyLink: function (req) {
    const a = auth_(req, true), url = String(req.url || '').trim();
    if (url && !/^https:\/\/[\w.-]+\.(sharepoint\.com|onedrive\.live\.com|1drv\.ms)\//.test(url)) throw new Error('Link harus dari SharePoint / OneDrive');
    PropertiesService.getScriptProperties().setProperty('FANY_LINK', url);
    log_(a.username, 'link folder Pak Fany', url ? 'diubah' : 'dihapus');
    return true;
  },

  /** Admin: sambungkan mesin upload (alamat Web App + kunci dari Upload.gs). */
  setUpload: function (req) {
    const a = auth_(req, true);
    const url = String(req.url || '').trim(), key = String(req.kunci || '').trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) throw new Error('Alamat Web App tidak valid');
    if (key.length < 32) throw new Error('Kunci tidak valid');
    PropertiesService.getScriptProperties().setProperties({ UPLOAD_URL: url, UPLOAD_SECRET: key });
    log_(a.username, 'sambungkan mesin upload', url.slice(0, 60));
    return true;
  }
});

/* ---------- Salinan video ke folder OneDrive Pak Fany ----------
 * Basecamp menaruh video yang belum terkirim di tab dok_antre (paling banyak DOK_ANTRE_MAKS sekaligus).
 * Alur Power Automate (akun Microsoft toko) membaca dok_antre, menyalin file dari Google Drive ke folder
 * OneDrive Pak Fany, lalu menambah baris di dok_terkirim. Basecamp merapikan antrean tiap 15 menit. */
const DOK_ANTRE_MAKS = 15;
const DOK_PA_MAKS = 50 * 1048576; // batas "Get file content" Google Drive di Power Automate; lebih besar → unggah manual
/** Panggil mesin upload (Upload.gs di akun pemilik folder) dengan tiket bertanda tangan. */
function dokMesin_(action, u, extra) {
  const p = PropertiesService.getScriptProperties();
  const url = p.getProperty('UPLOAD_URL'), key = p.getProperty('UPLOAD_SECRET');
  if (!url || !key) throw new Error('Mesin upload belum disambungkan');
  const payload = Object.assign({ id: Utilities.getUuid(), u: u.username, n: u.nama, j: 'OPENING', max: 0, exp: Date.now() + 600e3, t: today_(), h: '0000' }, extra || {});
  const b = Utilities.base64EncodeWebSafe(JSON.stringify(payload)).replace(/=+$/, '');
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(b, key)).replace(/=+$/, '');
  const r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'text/plain', payload: JSON.stringify({ action: action, tiket: b + '.' + sig }), muteHttpExceptions: true, followRedirects: true });
  let j = null;
  try { j = JSON.parse(r.getContentText()); } catch (e) { throw new Error('Mesin upload tidak menjawab (' + r.getResponseCode() + ')'); }
  if (!j.ok) throw new Error(j.error || 'Mesin upload menolak');
  return j.data;
}
function dokTerkirim_() {
  const o = {};
  read_('dok_terkirim').forEach(function (r) { if (r.file_id) o[String(r.file_id)] = { waktu: String(r.waktu || ''), link: String(r.link || '') }; });
  return o;
}
/** semua = true: periksa seluruh bulan (kiriman video lama); false: bulan ini & bulan lalu. */
function dokAntre_(semua) {
  const kirim = dokTerkirim_(), bulanIni = today_().slice(0, 7), bulanLalu = addDays_(bulanIni + '-01', -1).slice(0, 7);
  const bulan = [];
  const it = DriveApp.getFolderById(DOK_FOLDER_ID).getFolders();
  while (it.hasNext()) { const m = String(it.next().getName()).match(/^(\d{4}-\d{2})/); if (m && (semua || m[1] === bulanIni || m[1] === bulanLalu)) bulan.push(m[1]); }
  let semuaVid = [];
  bulan.forEach(function (b) { semuaVid = semuaVid.concat(dokBaca_(b)); });
  const besar = semuaVid.filter(function (x) { return !kirim[x.id] && x.size > DOK_PA_MAKS; }).length;
  const belum = semuaVid.filter(function (x) { return !kirim[x.id] && x.size <= DOK_PA_MAKS; })
    .sort(function (a, b) { return a.tanggal === b.tanggal ? (a.jam < b.jam ? -1 : 1) : (a.tanggal < b.tanggal ? -1 : 1); }); // yang lama dulu
  const lama = {}; read_('dok_antre').forEach(function (r) { lama[String(r.file_id)] = String(r.didaftar || ''); });
  const rows = belum.slice(0, DOK_ANTRE_MAKS).map(function (x) {
    return { file_id: x.id, nama: x.nama, tanggal: x.tanggal, jenis: x.jenis, mb: Math.round(x.size / 1048576), didaftar: lama[x.id] || now_() };
  });
  const sebelum = Object.keys(lama).sort().join(','), sesudah = rows.map(function (r) { return r.file_id; }).sort().join(',');
  if (sebelum !== sesudah) withLock_(function () { writeAll_('dok_antre', rows); });
  if (semua) PropertiesService.getScriptProperties().setProperty('DOK_SISA', String(belum.length));
  try { dokPaTulis_(rows); } catch (e) { Logger.log('dok pa tulis: ' + e); }
  return { antre: rows.length, belum: belum.length, besar: besar, terkirim: Object.keys(kirim).length };
}

/* ---------- Jalur Power Automate lewat Google Drive (tanpa konektor Google Sheets yang sering kena 429) ----------
 * Basecamp menulis antrean ke file teks  Sistem (jangan diubah)/Pak Fany (Power Automate)/antrean.txt
 * (satu baris per video: file_id|nama). Alur Power Automate membaca file itu, menyalin tiap video ke folder
 * OneDrive Pak Fany, lalu membuat file penanda <file_id>.txt di subfolder "terkirim". Tiap 15 menit Basecamp
 * memindahkan penanda ke tab dok_terkirim dan membuang file penanda ke sampah Drive. */
function dokPaFolder_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('DOK_PA_FOLDER');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* buat ulang */ } }
  const sis = folderSistem_(), it = sis.getFoldersByName('Pak Fany (Power Automate)');
  const f = it.hasNext() ? it.next() : sis.createFolder('Pak Fany (Power Automate)');
  p.setProperty('DOK_PA_FOLDER', f.getId());
  return f;
}
function dokPaTanda_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('DOK_PA_TANDA');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* buat ulang */ } }
  const pa = dokPaFolder_(), it = pa.getFoldersByName('terkirim');
  const f = it.hasNext() ? it.next() : pa.createFolder('terkirim');
  p.setProperty('DOK_PA_TANDA', f.getId());
  return f;
}
function dokPaFile_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('DOK_PA_ANTRE');
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (e) { /* buat ulang */ } }
  const f = dokPaFolder_().createFile('antrean.txt', '', MimeType.PLAIN_TEXT);
  p.setProperty('DOK_PA_ANTRE', f.getId());
  return f;
}
function dokPaTulis_(rows) {
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  // baris: file_id|nama|subfolder (tahun/bulan, mis. 2026/11 - November) — dipakai alur Power Automate
  const isi = rows.map(function (r) {
    const t = String(r.tanggal || String(r.nama).slice(0, 10)), y = t.slice(0, 4), m = Number(t.slice(5, 7)) || 1;
    return String(r.file_id) + '|' + String(r.nama).replace(/[|\r\n]/g, ' ') + '|' + y + '/' + pad_(m) + ' - ' + BLN[m - 1];
  }).join('\n');
  const f = dokPaFile_();
  if (f.getBlob().getDataAsString() !== isi) f.setContent(isi);
}
/** Penanda dari Power Automate -> dok_terkirim. */
function dokPaBaca_() {
  const it = dokPaTanda_().getFiles(), sudah = dokTerkirim_(), baru = [], buang = [];
  while (it.hasNext()) {
    const f = it.next(), m = String(f.getName()).match(/^([\w-]{10,})\.txt$/);
    if (!m) continue;
    buang.push(f);
    if (sudah[m[1]] || baru.some(function (b) { return b.file_id === m[1]; })) continue;
    let isi = ''; try { isi = f.getBlob().getDataAsString().slice(0, 300); } catch (e) {}
    baru.push({ file_id: m[1], nama: isi.split('\n')[0].replace(/^.*\//, ''), waktu: Utilities.formatDate(f.getDateCreated(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss'), link: '', catatan: 'otomatis Power Automate' });
  }
  if (baru.length) withLock_(function () { appendRows_('dok_terkirim', baru); });
  buang.forEach(function (f) { try { f.setTrashed(true); } catch (e) {} });
  if (baru.length) { try { CacheService.getScriptCache().remove('dok_' + today_().slice(0, 7)); } catch (e) {} }
  return baru.length;
}

function dokBaca_(bulan) {
  const root = DriveApp.getFolderById(DOK_FOLDER_ID);
  const out = [], diganti = {};
  try { read_('dok_ganti').forEach(function (r) { diganti[String(r.file_id)] = 1; }); } catch (e) {}
  const ambil = function (folder, depth) {
    const fi = folder.getFiles();
    while (fi.hasNext()) {
      const x = fi.next(), m = String(x.getName()).match(DOK_RE);
      if (m && !diganti[x.getId()]) out.push({ id: x.getId(), nama: x.getName(), tanggal: m[1], jenis: m[2], oleh: m[3], jam: m[4].slice(0, 2) + ':' + m[4].slice(2), size: x.getSize(), dibuat: Utilities.formatDate(x.getDateCreated(), CFG.TZ, 'yyyy-MM-dd HH:mm') });
    }
    if (depth > 0) { const sub = folder.getFolders(); while (sub.hasNext()) ambil(sub.next(), depth - 1); }
  };
  const it = root.getFolders();
  while (it.hasNext()) {
    const f = it.next();
    if (String(f.getName()).indexOf(bulan) === 0) ambil(f, 1); // folder bulan + subfolder harian
  }
  return out.sort(function (a, b) { return a.tanggal === b.tanggal ? (a.jam < b.jam ? -1 : 1) : (a.tanggal < b.tanggal ? 1 : -1); });
}

/** Dipanggil tiap jam: beri tahu admin bila video opening/closing belum ada lewat jam batas. */
function cekDokumentasi_() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('UPLOAD_URL')) return;
  const set = settings_();
  const now = new Date(), today = today_();
  const menit = Number(Utilities.formatDate(now, CFG.TZ, 'H')) * 60 + Number(Utilities.formatDate(now, CFG.TZ, 'm'));
  const cek = [['OPENING', Number(set.dok_batas_open)], ['CLOSING', Number(set.dok_batas_close)]];
  let items = null;
  cek.forEach(function (c) {
    if (!c[1] || menit < c[1]) return;
    const key = 'dok_notif_' + c[0];
    if (p.getProperty(key) === today) return;
    items = items || dokBaca_(today.slice(0, 7));
    if (items.some(function (x) { return x.tanggal === today && x.jenis === c[0]; })) return;
    p.setProperty(key, today);
    const jam = pad_(Math.floor(c[1] / 60)) + '.' + pad_(c[1] % 60);
    withLock_(function () { notif_('admin', 'cek', 'video', 'Video ' + c[0].toLowerCase() + ' hari ini belum diunggah', 'Batas pukul ' + jam + ' sudah lewat', '#/dokumentasi'); });
  });
}

/* =====================================================================
 * TAHAP 8: performa produk, target RA, laporan mingguan, pengumuman, handover
 * ===================================================================== */

Object.assign(API, {
  /** Data penjualan per generic untuk kriteria laku & saran request. */
  perfData: function (req) {
    auth_(req);
    const today = today_();
    return cached_('perf_' + today, 1800, function () {
      const d180 = addDays_(today, -182), d30 = addDays_(today, -30), d90 = addDays_(today, -90);
      const G = {}, V = {}, V90 = {};
      read_('dsr').forEach(function (r) {
        if (!isSalesLine_(r)) return;
        const t = String(r.tanggal), q = Number(r.qty) || 0, sku = String(r.sku);
        const g = sku.length > 9 ? sku.slice(0, 9) : sku;
        const o = G[g] || (G[g] = { q6: 0, q30: 0, q90: 0, first: t, last: t });
        if (t >= d90) { o.q90 += q; const vk9 = varianKey_(sku, r.nama_sku); V90[vk9] = (V90[vk9] || 0) + q; }
        if (t < o.first) o.first = t;
        if (t > o.last) o.last = t;
        if (t >= d180) o.q6 += q;
        if (t >= d30) {
          o.q30 += q;
          const vk = varianKey_(sku, r.nama_sku);
          V[vk] = (V[vk] || 0) + q;
        }
      });
      const firstBin = {};
      read_('varian_pertama').forEach(function (x) {
        const g = String(x.generic), t = String(x.pertama);
        if (t && (!firstBin[g] || t < firstBin[g])) firstBin[g] = t;
      });
      return {
        today: today, dari6: d180,
        gen: Object.keys(G).map(function (k) { const o = G[k]; return [k, o.q6, o.q30, o.first, o.last, o.q90]; }),
        firstBin: firstBin,
        var30: V, var90: V90
      };
    });
  },

  /* ---------- target bulanan toko (manual bila Jateng 01 belum ada) ---------- */
  targetToko: function (req) {
    auth_(req, true);
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : today_().slice(0, 7);
    let jateng = null;
    try { jateng = syncTarget_(); } catch (e) { jateng = { error: String(e.message || e) }; }
    const t = read_('targets').filter(function (x) { return String(x.bulan) === bulan; })[0];
    const nBobot = read_('bobot').filter(function (x) { return String(x.tanggal).slice(0, 7) === bulan; }).length;
    const riwayat = read_('targets').slice().sort(function (a, c) { return String(a.bulan) < String(c.bulan) ? 1 : -1; }).slice(0, 8)
      .map(function (x) { return { bulan: String(x.bulan), target: Number(x.target) || 0, sumber: String(x.sumber || '') }; });
    return { bulan: bulan, target: t ? Number(t.target) : null, sumber: t ? String(t.sumber || '') : null, diperbarui: t ? String(t.diperbarui || '') : null,
      jatengBulan: jateng && jateng.bulan || null, jatengTarget: jateng && jateng.bulan === bulan ? jateng.target : null, jatengError: jateng && jateng.error || null,
      bobotHari: nBobot, hariBulan: hariDalamBulan_(bulan), riwayat: riwayat };
  },
  targetTokoSet: function (req) {
    const a = auth_(req, true);
    const bulan = String(req.bulan || '');
    if (!/^\d{4}-\d{2}$/.test(bulan)) throw new Error('Bulan tidak valid');
    const n = Math.round(Number(req.target) || 0);
    if (n < 0 || n > 1e11) throw new Error('Target tidak valid');
    const sumber = req.mode === 'tetap' ? 'manual' : 'manual (sementara)';
    withLock_(function () {
      const ts = read_('targets').filter(function (x) { return String(x.bulan) !== bulan; });
      if (n > 0) ts.push({ bulan: bulan, target: n, sumber: sumber, diperbarui: now_() });
      ts.sort(function (x, c) { return String(x.bulan) < String(c.bulan) ? -1 : 1; });
      writeAll_('targets', ts);
    });
    let bobotDibuat = 0;
    if (n > 0) bobotDibuat = bobotCadangan_(bulan);
    else { CacheService.getScriptCache().remove('sync_' + bulan); try { syncTarget_(); } catch (e) { /* Jateng 01 belum bisa dibaca */ } }
    bumpVersion_();
    log_(a.username, 'target toko', bulan + ' → ' + (n > 0 ? n + ' (' + sumber + ')' : 'ikut Jateng 01'));
    return Object.assign(API.targetToko(req), { bobotDibuat: bobotDibuat });
  },

  /* ---------- target per RA ---------- */
  raTarget: function (req) {
    const u = auth_(req);
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : today_().slice(0, 7);
    const targets = {};
    read_('target_ra').filter(function (x) { return String(x.bulan) === bulan; }).forEach(function (x) { targets[String(x.ra)] = Number(x.target) || 0; });
    const ras = raNames_(bulan);
    const t = read_('targets').filter(function (x) { return String(x.bulan) === bulan; })[0];
    const users = u.role === 'admin' ? read_('users').filter(function (x) { return x.status === 'aktif'; }).map(function (x) {
      return { username: x.username, nama: x.nama, namaDsr: resolveNamaDsr_(x, ras), manual: String(x.nama_dsr || '') };
    }) : null;
    let toko = [], auto = null;
    try {
      const rowsM = dsrBulan_(bulan);
      auto = raTargetAuto_(bulan, rowsM); toko = auto.list.map(function (x) { return x.ra; });
      const ot = omniToko_(rowsM), n = auto.list.length || 1;
      auto.omniAct = Math.round(ot.total);
      auto.list.forEach(function (x) { x.omniAct = Math.round(ot.total / n); });
    } catch (e) { toko = []; }
    return { bulan: bulan, targets: targets, ras: ras, raToko: toko, targetToko: t ? Number(t.target) : null, users: users, auto: auto };
  },

  raTargetSet: function (req) {
    const a = auth_(req, true);
    const bulan = String(req.bulan || '');
    if (!/^\d{4}-\d{2}$/.test(bulan)) throw new Error('Bulan tidak valid');
    const list = (req.list || []).map(function (x) {
      const n = Number(x.target);
      if (!isFinite(n) || n < 0) throw new Error('Target ' + x.ra + ' tidak valid');
      return { bulan: bulan, ra: String(x.ra || '').trim(), target: Math.round(n), diubah: now_(), oleh: a.username };
    }).filter(function (x) { return x.ra && x.target > 0; }); // 0 / kosong = pakai target otomatis
    return withLock_(function () {
      const keep = read_('target_ra').filter(function (x) { return String(x.bulan) !== bulan; });
      writeAll_('target_ra', keep.concat(list));
      log_(a.username, 'target RA', bulan + ' · ' + list.length + ' orang');
      return true;
    });
  },

  setNamaDsr: function (req) {
    const a = auth_(req, true);
    const target = cleanUser_(req.username);
    const nd = String(req.namaDsr || '').trim();
    return withLock_(function () {
      if (!updateRow_('users', 'username', target, { nama_dsr: nd })) throw new Error('User tidak ditemukan');
      log_(a.username, 'nama di DSR', target + ' → ' + (nd || '(otomatis)'));
      return true;
    });
  },

  /** Pencapaian pribadi bulan ini untuk Beranda. */
  saya: function (req) {
    const u = auth_(req);
    const today = today_(), bulan = today.slice(0, 7);
    const ras = raNames_(bulan);
    const nama = resolveNamaDsr_(u, ras);
    const rowsM = dsrBulan_(bulan);
    const H = raHO_(rowsM, raToko_(bulan, rowsM));
    const list = H.list.map(function (x) { return { ra: x.nama, b: x.b, n: x.n, q: x.q, trx: x.trx, ownB: x.ownB, ownN: x.ownN, shareB: H.share.b, shareN: H.share.n }; });
    const A = raTargetAuto_(bulan, rowsM);
    const mine = A.list.filter(function (x) { return sameName_(x.ra, nama); })[0];
    const ot = omniToko_(rowsM), nRa = A.list.length || 1;
    const p = today.split('-').map(Number), dim = new Date(Date.UTC(p[0], p[1], 0)).getUTCDate();
    return { bulan: bulan, nama: nama, list: list, target: mine ? mine.target : null, targetInfo: mine ? { manual: !!mine.manual, mulai: mine.mulai, bobot: mine.bobot, jumlahRa: A.list.length, targetToko: A.targetToko } : null,
      omni: mine ? { target: mine.omni, actual: Math.round(ot.total / nRa), tokoActual: Math.round(ot.total), targetToko: A.omniToko, jumlahRa: nRa,
        rinci: OMNI_JENIS.map(function (j) { return [j[1], Math.round(ot[j[0]] || 0)]; }) } : null,
      dataSampai: latestDate_(), sisaHari: dim - p[2] + 1 };
  },

  /* ---------- laporan mingguan ---------- */
  mingguan: function (req) {
    auth_(req);
    const dari = String(req.dari || ''), sampai = String(req.sampai || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dari) || !/^\d{4}-\d{2}-\d{2}$/.test(sampai) || dari > sampai) throw new Error('Rentang tanggal tidak valid');
    return cached_('ming_' + dari + '_' + sampai, 600, function () {
      const rows = dsrRange_(dari, sampai);
      const H = {}, inv = {}, vr = {}, ra = {};
      rows.forEach(function (r) {
        if (!isSalesLine_(r)) return;
        const t = String(r.tanggal), g = Number(r.gross) || 0, n = Number(r.net) || 0, q = Number(r.qty) || 0, k = String(r.invoice);
        const h = H[t] || (H[t] = { b: 0, n: 0, q: 0, inv: {} });
        h.b += g; h.n += n; h.q += q; h.inv[k] = 1;
        const I = inv[k] || (inv[k] = { q: 0, b: 0, n: 0, ws: false });
        I.q += q; I.b += g; I.n += n; if (String(r.tipe || '').toLowerCase().indexOf('wholesale') >= 0) I.ws = true;
        const vk = varianKey_(r.sku, r.nama_sku), parts = String(r.nama_sku).split(',');
        const V = vr[vk] || (vr[vk] = { nama: parts.length >= 3 ? parts.slice(0, parts.length - 2).join(',').trim() + ' ' + parts[parts.length - 2].trim() : String(r.nama_sku), q: 0, b: 0, n: 0 });
        V.q += q; V.b += g; V.n += n;
      });
      const HO = raHO_(rows, raToko_(sampai.slice(0, 7), rows));
      HO.list.forEach(function (x) { ra[x.nama] = { b: x.b, n: x.n, q: x.q, inv: null, t: x.trx }; });
      // target harian = target bulan × bobot hari itu
      const tg = {}; read_('targets').forEach(function (x) { tg[String(x.bulan)] = Number(x.target); });
      const bb = {}; read_('bobot').forEach(function (x) { bb[String(x.tanggal)] = Number(x.harian); });
      const tr = {}; read_('traffic').forEach(function (x) { if (x.traffic !== '') tr[String(x.tanggal)] = Number(x.traffic); });
      const hari = [];
      for (let t = dari; t <= sampai; t = addDays_(t, 1)) {
        const h = H[t] || { b: 0, n: 0, q: 0, inv: {} };
        const target = tg[t.slice(0, 7)] && bb[t] != null ? Math.round(tg[t.slice(0, 7)] * bb[t]) : null;
        hari.push({ tanggal: t, bruto: Math.round(h.b), netto: Math.round(h.n), qty: h.q, trx: Object.keys(h.inv).length, target: target, traffic: tr[t] != null ? tr[t] : null });
      }
      let kp = { q: 0, b: 0, n: 0, t: 0, partai: 0 };
      Object.keys(inv).forEach(function (k) { const o = inv[k]; if (o.ws || o.q >= PARTAI_MIN_QTY) { kp.partai++; return; } kp.q += o.q; kp.b += o.b; kp.n += o.n; kp.t++; });
      const KB = kasBaca_(), SB = setoranHitung_(KB);
      const kas = KB.bap.filter(function (x) { return x.tanggal >= dari && x.tanggal <= sampai; }).map(function (x) { return bapOut_(x, KB, SB); });
      const kasSum = { hitung: kas.length, selisih: 0, kurang: 0, lebih: 0, list: [] };
      kas.forEach(function (x) {
        [['Modal kembalian', x.selisihModal], ['Cash at Till vs nota', x.selisihNota], ['Cash at Till vs laporan POS', x.selisihPos], ['Store Safe', x.selisihSafe], ['Cash at Till vs brankas CARE', Math.abs(x.selisihCare || 0) > 1000 ? x.selisihCare : 0], ['Petty Cash vs CARE', Math.abs(x.selisihPetty || 0) >= 1000 ? x.selisihPetty : 0]].forEach(function (c) {
          if (!c[1]) return;
          kasSum.selisih++;
          if (c[1] < 0) kasSum.kurang += -c[1]; else kasSum.lebih += c[1];
          kasSum.list.push([x.tanggal, x.nama || 'BAP lama', c[0], c[1], x.catatan]);
        });
      });
      let dok = null;
      try {
        const items = dokBaca_(dari.slice(0, 7)).concat(dari.slice(0, 7) !== sampai.slice(0, 7) ? dokBaca_(sampai.slice(0, 7)) : []);
        const d = {}; items.forEach(function (x) { if (x.tanggal >= dari && x.tanggal <= sampai) (d[x.tanggal] = d[x.tanggal] || {})[x.jenis] = 1; });
        let lengkap = 0; Object.keys(d).forEach(function (k) { if (d[k].OPENING && d[k].CLOSING) lengkap++; });
        dok = { lengkap: lengkap, hari: hari.length, ada: Object.keys(d).length };
      } catch (e) { dok = null; }
      return {
        dari: dari, sampai: sampai, hari: hari,
        kpi: { upt: kp.t ? kp.q / kp.t : null, basketB: kp.t ? kp.b / kp.t : null, basketN: kp.t ? kp.n / kp.t : null, trx: kp.t, partai: kp.partai },
        varian: Object.keys(vr).map(function (k) { const x = vr[k]; return [k, x.nama, x.q, Math.round(x.b), Math.round(x.n)]; }).sort(function (a, b) { return b[4] - a[4]; }),
        ra: Object.keys(ra).map(function (k) { const x = ra[k]; return [k, Math.round(x.b), Math.round(x.n), x.q, x.t]; }).sort(function (a, b) { return b[2] - a[2]; }),
        raDilebur: { b: HO.dilebur.b, n: HO.dilebur.n, ra: HO.ras.length },
        kas: kasSum, dok: dok, dokRA: (function () { try { return dokRekap_(dari, sampai).list; } catch (e) { return []; } })(), dataSampai: latestDate_()
      };
    });
  },

  /* ---------- pengumuman ---------- */
  pengList: function (req) {
    const u = auth_(req);
    const baca = read_('pengumuman_baca');
    const users = read_('users').filter(function (x) { return x.status === 'aktif'; });
    const list = read_('pengumuman').filter(function (p) { return p.aktif !== 'tidak' || u.role === 'admin'; }).reverse().map(function (p) {
      const b = baca.filter(function (x) { return String(x.id) === String(p.id); });
      const o = { id: String(p.id), dibuat: String(p.dibuat), nama: String(p.nama), judul: String(p.judul), isi: String(p.isi), penting: p.penting === 'ya', aktif: p.aktif !== 'tidak', diubah: String(p.diubah || ''),
        dibaca: b.some(function (x) { return x.username === u.username; }), jumlahBaca: b.length, jumlahTim: users.length };
      if (u.role === 'admin') {
        const sudah = {}; b.forEach(function (x) { sudah[x.username] = String(x.waktu); });
        o.pembaca = users.map(function (x) { return { nama: x.nama, waktu: sudah[x.username] || '' }; });
      }
      return o;
    });
    return { list: list };
  },

  pengSave: function (req) {
    const a = auth_(req, true);
    const judul = String(req.judul || '').trim().slice(0, 120), isi = String(req.isi || '').trim().slice(0, 3000);
    if (!judul) throw new Error('Judul wajib diisi');
    if (!isi) throw new Error('Isi pengumuman wajib diisi');
    return withLock_(function () {
      if (req.id) {
        if (!updateRow_('pengumuman', 'id', String(req.id), { judul: judul, isi: isi, penting: req.penting ? 'ya' : '', diubah: now_() })) throw new Error('Pengumuman tidak ditemukan');
        if (req.ulangBaca) writeAll_('pengumuman_baca', read_('pengumuman_baca').filter(function (x) { return String(x.id) !== String(req.id); }));
        log_(a.username, 'ubah pengumuman', judul);
        return { id: String(req.id) };
      }
      const id = Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMddHHmmss');
      append_('pengumuman', { id: id, dibuat: now_(), oleh: a.username, nama: a.nama, judul: judul, isi: isi, penting: req.penting ? 'ya' : '', aktif: 'ya', diubah: '' });
      append_('pengumuman_baca', { id: id, username: a.username, waktu: now_() });
      notif_('semua', req.penting ? 'cek' : 'info', 'pengumuman', '📢 ' + judul, isi.slice(0, 140), '#/pengumuman');
      log_(a.username, 'pengumuman baru', judul);
      return { id: id };
    });
  },

  pengArsip: function (req) {
    const a = auth_(req, true);
    return withLock_(function () {
      if (!updateRow_('pengumuman', 'id', String(req.id), { aktif: req.aktif ? 'ya' : 'tidak' })) throw new Error('Pengumuman tidak ditemukan');
      log_(a.username, req.aktif ? 'aktifkan pengumuman' : 'arsipkan pengumuman', String(req.id));
      return true;
    });
  },

  pengBaca: function (req) {
    const u = auth_(req);
    return withLock_(function () {
      const ada = read_('pengumuman_baca').some(function (x) { return String(x.id) === String(req.id) && x.username === u.username; });
      if (!ada) append_('pengumuman_baca', { id: String(req.id), username: u.username, waktu: now_() });
      return true;
    });
  },

  /* ---------- handover dari foto buku ---------- */
  hoOcr: function (req) {
    const u = auth_(req);
    const b64 = String(req.gambar || '');
    if (!b64 || b64.length > 8 * 1024 * 1024) throw new Error('Foto tidak valid atau terlalu besar');
    const tgl = today_();
    const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', tgl + ' handover ' + u.username + ' ' + Utilities.formatDate(new Date(), CFG.TZ, 'HHmmss') + '.jpg');
    const foto = folderHandover_(tgl).createFile(blob);
    try { foto.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    let teks = '';
    try { teks = ocr_(blob); } catch (e) { teks = ''; Logger.log('OCR: ' + e); }
    return { teks: teks, foto: foto.getId() };
  },

  hoSave: function (req) {
    const u = auth_(req);
    const isi = String(req.isi || '').trim().slice(0, 5000);
    const tgl = /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : today_();
    const shift = ['Pagi → Siang', 'Siang → Closing', 'Closing → Pagi', 'Lainnya'].indexOf(req.shift) >= 0 ? req.shift : 'Lainnya';
    const foto = (req.foto || []).map(String).filter(function (x) { return /^[\w-]{20,}$/.test(x); }).slice(0, 6).join(',');
    if (!isi && !foto) throw new Error('Isi handover atau foto wajib ada');
    return withLock_(function () {
      const id = Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMddHHmmss') + '-' + u.username;
      append_('handover', { id: id, waktu: now_(), tanggal: tgl, shift: shift, username: u.username, nama: u.nama, isi: isi, foto: foto });
      notif_('semua', 'info', 'handover', 'Handover ' + shift + ' dari ' + u.nama, isi.slice(0, 140) || '(foto)', '#/handover');
      log_(u.username, 'handover', shift + ' ' + tgl);
      return { id: id };
    });
  },

  hoList: function (req) {
    const u = auth_(req);
    const baca = read_('handover_baca'), names = namesMap_();
    return read_('handover').slice(-60).reverse().map(function (x) {
      const b = baca.filter(function (r) { return String(r.id) === String(x.id); });
      return { id: String(x.id), waktu: String(x.waktu), tanggal: String(x.tanggal), shift: String(x.shift), nama: String(x.nama), username: String(x.username), isi: String(x.isi), foto: String(x.foto || '').split(',').filter(String),
        dibaca: x.username === u.username || b.some(function (r) { return r.username === u.username; }),
        pembaca: b.map(function (r) { return names[r.username] || r.username; }) };
    });
  }
});

function normDsr_(s) { return String(s || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
/** Nama sales person (RA) di DSR bulan ini & bulan lalu. */
function raNames_(bulan) {
  const p = bulan.split('-').map(Number);
  const lm = p[1] === 1 ? (p[0] - 1) + '-12' : p[0] + '-' + pad_(p[1] - 1);
  const set = {};
  dsrBulan_(lm).concat(dsrBulan_(bulan)).forEach(function (r) {
    const sp = String(r.sales_person || '').trim();
    if (sp) set[sp] = 1;
  });
  return Object.keys(set).sort();
}
function resolveNamaDsr_(user, ras) {
  if (!user) return '';
  if (String(user.nama_dsr || '').trim()) return String(user.nama_dsr).trim();
  const n = normDsr_(user.nama);
  if (!n) return '';
  const exact = ras.filter(function (s) { return normDsr_(s) === n; })[0];
  if (exact) return exact;
  const w = n.split(' ');
  const part = ras.filter(function (s) { const x = normDsr_(s); return x.indexOf(n) === 0 || n.indexOf(x) === 0 || (w.length > 1 && x.indexOf(w[0] + ' ' + w[1]) === 0); });
  if (part.length === 1) return part[0];
  const first = ras.filter(function (s) { return normDsr_(s).split(' ')[0] === w[0]; });
  return first.length === 1 ? first[0] : '';
}

function folderHandover_(tgl) {
  const root = subFolder_('Handover', 'Handover Basecamp 2299');
  const name = tgl.slice(0, 7);
  const s = root.getFoldersByName(name);
  return s.hasNext() ? s.next() : root.createFolder(name);
}

/** Baca teks dari gambar memakai OCR Google Drive (gambar → Google Docs → teks). */
function ocr_(blob) {
  const boundary = 'bc2299' + Date.now();
  const meta = { name: 'ocr-tmp-' + Date.now(), mimeType: 'application/vnd.google-apps.document', parents: [folderSistem_().getId()] };
  const head = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + boundary + '\r\nContent-Type: image/jpeg\r\n\r\n';
  const tail = '\r\n--' + boundary + '--';
  const payload = Utilities.newBlob(head).getBytes().concat(blob.getBytes()).concat(Utilities.newBlob(tail).getBytes());
  const tok = ScriptApp.getOAuthToken();
  const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&ocrLanguage=id&fields=id', {
    method: 'post', contentType: 'multipart/related; boundary=' + boundary, payload: payload, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + tok }
  });
  if (r.getResponseCode() !== 200) throw new Error('OCR gagal (' + r.getResponseCode() + ')');
  const id = JSON.parse(r.getContentText()).id;
  try {
    const t = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=text/plain', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
    return t.getResponseCode() === 200 ? t.getContentText().replace(/^﻿/, '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim() : '';
  } finally {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {}
  }
}

/* =====================================================================
 * TAHAP 9: tugas video per shift, rekap kepatuhan, feedback anonim,
 * papan apresiasi, handover dibaca
 * ===================================================================== */
const SHIFT_OPEN = 'PD', SHIFT_CLOSE = 'SB';
function menitNow_() { const n = new Date(); return Number(Utilities.formatDate(n, CFG.TZ, 'H')) * 60 + Number(Utilities.formatDate(n, CFG.TZ, 'm')); }
function hhmm_(m) { return pad_(Math.floor(m / 60)) + '.' + pad_(m % 60); }

/** Peta shift semua tab jadwal terbaru: { 'yyyy-MM-dd': { 'NAMA': 'PD' } }. */
function jadwalMap_() {
  return cached_('jadwalmap_' + today_(), 600, function () {
    const ss = SpreadsheetApp.openById(CFG.JADWAL_SHEET_ID);
    const sheets = ss.getSheets().slice().reverse();
    const out = {}; let n = 0;
    for (let i = 0; i < sheets.length && n < 4; i++) {
      const months = monthsFromName_(sheets[i].getName());
      if (!months.length) continue;
      n++;
      const p = parseJadwal_(sheets[i].getRange('B2:AJ16').getDisplayValues(), months, sheets[i].getName(), today_());
      p.tanggal.forEach(function (t, k) {
        if (out[t]) return; // tab yang lebih baru menang
        const m = {}; p.staf.forEach(function (s) { m[s.nama] = s.shift[k] || ''; }); out[t] = m;
      });
    }
    return out;
  });
}
function dokItems_(bulan) {
  const c = CacheService.getScriptCache(), hit = c.get('dok_' + bulan);
  if (hit) return JSON.parse(hit);
  const items = dokBaca_(bulan);
  try { c.put('dok_' + bulan, JSON.stringify(items), 120); } catch (e) {}
  return items;
}
/** Notifikasi langsung untuk RA yang bertugas opening (PD) / closing (SB) hari ini. */
function dokTugas_(u, today) {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('UPLOAD_URL')) return [];
  const set = settings_(), mnt = menitNow_();
  const tugas = [['OPENING', SHIFT_OPEN, Number(set.dok_ingat_open), Number(set.dok_batas_open)], ['CLOSING', SHIFT_CLOSE, Number(set.dok_ingat_close), Number(set.dok_batas_close)]]
    .filter(function (t) { return t[2] && mnt >= t[2]; });
  if (!tugas.length) return [];
  const map = jadwalMap_()[today];
  if (!map) return [];
  const nama = resolveNamaJadwal_(u, Object.keys(map));
  if (!nama) return [];
  const out = [];
  let items = null;
  tugas.forEach(function (t) {
    if (map[nama] !== t[1]) return;
    items = items || dokItems_(today.slice(0, 7));
    if (items.some(function (x) { return x.tanggal === today && x.jenis === t[0]; })) return;
    const telat = mnt >= t[3], j = t[0] === 'OPENING' ? 'opening' : 'closing';
    out.push({ id: 'live-dok-' + j + '-' + today, live: true, level: telat ? 'aksi' : 'cek', jenis: 'video', waktu: today + ' ' + hhmm_(t[2]).replace('.', ':') + ':00',
      judul: (telat ? 'Terlambat: ' : '') + 'Video ' + j + ' hari ini belum diunggah',
      isi: 'Kamu shift ' + (t[1] === 'PD' ? 'pagi' : 'siang') + ' · batas ' + hhmm_(t[3]) + (telat ? ' sudah lewat' : ''),
      link: '#/dokumentasi?jenis=' + t[0] });
  });
  return out;
}

/** Rekap kepatuhan video per RA (berdasarkan shift PD = opening, SB = closing). */
function dokRekap_(dari, sampai) {
  const set = settings_(), today = today_(), mnt = menitNow_();
  const map = jadwalMap_();
  const bulan = {}; let t = dari;
  while (t <= sampai) { bulan[t.slice(0, 7)] = 1; t = addDays_(t, 1); }
  let items = [];
  Object.keys(bulan).forEach(function (b) { items = items.concat(dokItems_(b)); });
  const vid = {};
  items.forEach(function (x) {
    const k = x.tanggal + '|' + x.jenis, created = String(x.dibuat || (x.tanggal + ' ' + x.jam));
    if (!vid[k] || created < vid[k]) vid[k] = created;
  });
  const ra = {}, hariList = [];
  for (let d = dari; d <= sampai && d <= today; d = addDays_(d, 1)) {
    const m = map[d]; if (!m) continue;
    hariList.push(d);
    [['OPENING', SHIFT_OPEN, Number(set.dok_batas_open)], ['CLOSING', SHIFT_CLOSE, Number(set.dok_batas_close)]].forEach(function (c) {
      if (d === today && mnt < c[2]) return; // belum jatuh tempo
      const batas = d + ' ' + hhmm_(c[2]).replace('.', ':');
      const v = vid[d + '|' + c[0]];
      const st = !v ? 'kosong' : v <= batas ? 'tepat' : 'telat';
      Object.keys(m).forEach(function (nama) {
        if (m[nama] !== c[1]) return;
        const o = ra[nama] = ra[nama] || { nama: nama, OPENING: { tugas: 0, tepat: 0, telat: 0, kosong: 0 }, CLOSING: { tugas: 0, tepat: 0, telat: 0, kosong: 0 } };
        o[c[0]].tugas++; o[c[0]][st]++;
      });
    });
  }
  const list = Object.keys(ra).map(function (k) { return ra[k]; }).sort(function (a, b) { return a.nama < b.nama ? -1 : 1; });
  return { dari: dari, sampai: sampai, hari: hariList.length, list: list };
}

/* ---------- feedback anonim ---------- */
function fbTerkirim_(x, today, mnt) { const k = String(x.kirim); return k < today || (k === today && mnt >= 480); }
function fbMasuk_(u) {
  const today = today_(), mnt = menitNow_(), admin = u.role === 'admin';
  return read_('feedback').filter(function (x) {
    const to = String(x.untuk);
    return (to === u.username || (admin && to === 'toko')) && fbTerkirim_(x, today, mnt);
  }).map(function (x) {
    return { id: String(x.id), kirim: String(x.kirim), untuk: String(x.untuk), jenis: String(x.jenis), isi: String(x.isi),
      dibaca: String(x.dibaca || '').split(',').indexOf(u.username) >= 0, dilaporkan: String(x.dilaporkan) === 'ya' };
  }).sort(function (a, b) { return a.kirim < b.kirim ? 1 : a.kirim > b.kirim ? -1 : 0; });
}
/** Dipanggil tiap jam: jam 08.00 kirim notifikasi feedback yang terkumpul. */
function kirimFeedback_() {
  const p = PropertiesService.getScriptProperties(), today = today_();
  if (menitNow_() < 480 || p.getProperty('fb_kirim') === today) return;
  p.setProperty('fb_kirim', today);
  const per = {};
  read_('feedback').forEach(function (x) { if (String(x.kirim) === today) per[x.untuk] = (per[x.untuk] || 0) + 1; });
  const keys = Object.keys(per);
  if (!keys.length) return;
  withLock_(function () {
    keys.forEach(function (to) {
      notif_(to === 'toko' ? 'admin' : to, 'info', 'feedback', per[to] + ' feedback anonim baru' + (to === 'toko' ? ' untuk toko' : ' untukmu'), 'Buka untuk membaca', '#/feedback');
    });
  });
}

Object.assign(API, {
  dokRekap: function (req) {
    auth_(req);
    const b = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : today_().slice(0, 7);
    const y = Number(b.slice(0, 4)), m = Number(b.slice(5));
    const akhir = addDays_((m === 12 ? (y + 1) + '-01' : y + '-' + pad_(m + 1)) + '-01', -1);
    const r = dokRekap_(b + '-01', akhir < today_() ? akhir : today_());
    r.bulan = b;
    return r;
  },

  fbTujuan: function (req) {
    const u = auth_(req);
    return read_('users').filter(function (x) { return x.status === 'aktif' && x.username !== u.username; })
      .map(function (x) { return { username: x.username, nama: x.nama }; });
  },
  fbKirim: function (req) {
    const u = auth_(req);
    const untuk = String(req.untuk || ''), jenis = String(req.jenis || ''), isi = String(req.isi || '').trim().slice(0, 1500);
    if (!/^(apresiasi|saran)$/.test(jenis)) throw new Error('Pilih jenis feedback');
    if (isi.length < 10) throw new Error('Tulis minimal 10 huruf ya');
    if (untuk !== 'toko') {
      if (untuk === u.username) throw new Error('Tidak bisa mengirim ke diri sendiri');
      if (!read_('users').some(function (x) { return x.username === untuk && x.status === 'aktif'; })) throw new Error('Penerima tidak ditemukan');
    }
    const today = today_();
    // kuota harian disimpan sementara di cache (tanpa nama, tidak masuk sheet)
    const c = CacheService.getScriptCache();
    const kk = 'fbq_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, u.username + '|' + today + '|' + ScriptApp.getScriptId()));
    const n = Number(c.get(kk) || 0);
    if (n >= 3) throw new Error('Batas 3 feedback per hari sudah tercapai. Lanjut besok ya');
    const kirim = menitNow_() < 480 ? today : addDays_(today, 1);
    return withLock_(function () {
      const all = read_('feedback');
      const row = { id: Utilities.getUuid().slice(0, 8), tanggal: kirim, kirim: kirim, untuk: untuk, jenis: jenis, isi: isi, dibaca: '', dilaporkan: '', alasan_lapor: '' };
      all.splice(Math.floor(Math.random() * (all.length + 1)), 0, row); // posisi acak supaya urutan baris tidak membuka pengirim
      writeAll_('feedback', all);
      c.put(kk, String(n + 1), 21600);
      return { kirim: kirim, sisa: 2 - n };
    });
  },
  fbMasuk: function (req) {
    const u = auth_(req);
    const list = fbMasuk_(u);
    const un = list.filter(function (x) { return !x.dibaca; }).map(function (x) { return x.id; });
    if (un.length) withLock_(function () {
      const all = read_('feedback');
      all.forEach(function (x) { if (un.indexOf(String(x.id)) >= 0) { const l = String(x.dibaca || '').split(',').filter(String); l.push(u.username); x.dibaca = l.join(','); } });
      writeAll_('feedback', all);
    });
    const out = { list: list };
    if (u.role === 'admin') {
      const all = read_('feedback'), today = today_(), mnt = menitNow_(), d30 = addDays_(today, -30);
      const kirim = all.filter(function (x) { return fbTerkirim_(x, today, mnt) && String(x.kirim) >= d30; });
      out.ringkas = { apresiasi: kirim.filter(function (x) { return x.jenis === 'apresiasi'; }).length, saran: kirim.filter(function (x) { return x.jenis === 'saran'; }).length,
        antarRekan: kirim.filter(function (x) { return x.untuk !== 'toko'; }).length, menunggu: all.filter(function (x) { return !fbTerkirim_(x, today, mnt); }).length };
      const names = namesMap_();
      out.laporan = all.filter(function (x) { return String(x.dilaporkan) === 'ya'; }).map(function (x) {
        return { id: String(x.id), kirim: String(x.kirim), untuk: x.untuk === 'toko' ? 'Toko' : (names[x.untuk] || x.untuk), jenis: String(x.jenis), isi: String(x.isi), alasan: String(x.alasan_lapor || '') };
      });
    }
    return out;
  },
  fbLapor: function (req) {
    const u = auth_(req);
    return withLock_(function () {
      const all = read_('feedback');
      const x = all.filter(function (r) { return String(r.id) === String(req.id); })[0];
      if (!x || (x.untuk !== u.username && !(u.role === 'admin' && x.untuk === 'toko'))) throw new Error('Feedback tidak ditemukan');
      x.dilaporkan = 'ya'; x.alasan_lapor = String(req.alasan || '').slice(0, 300);
      writeAll_('feedback', all);
      notif_('admin', 'cek', 'feedback', 'Ada feedback anonim yang dilaporkan', 'Cek di menu Feedback Anonim', '#/feedback');
      return true;
    });
  },

  /* ---------- papan apresiasi (terbuka) ---------- */
  apList: function (req) {
    auth_(req);
    return read_('apresiasi').filter(function (x) { return x.aktif !== 'tidak'; }).slice(-40).reverse().map(function (x) {
      return { id: String(x.id), waktu: String(x.waktu), username: String(x.username), nama: String(x.nama), untuk: String(x.untuk), untukNama: String(x.untuk_nama), isi: String(x.isi) };
    });
  },
  apKirim: function (req) {
    const u = auth_(req);
    const isi = String(req.isi || '').trim().slice(0, 500), untuk = String(req.untuk || 'tim');
    if (isi.length < 5) throw new Error('Tulis apresiasinya dulu');
    let untukNama = 'Seluruh tim';
    if (untuk !== 'tim') {
      const t = read_('users').filter(function (x) { return x.username === untuk && x.status === 'aktif'; })[0];
      if (!t) throw new Error('Rekan tidak ditemukan');
      if (untuk === u.username) throw new Error('Pilih rekan lain ya');
      untukNama = t.nama;
    }
    return withLock_(function () {
      append_('apresiasi', { id: Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMddHHmmss') + '-' + u.username, waktu: now_(), username: u.username, nama: u.nama, untuk: untuk, untuk_nama: untukNama, isi: isi, aktif: 'ya' });
      notif_(untuk === 'tim' ? 'semua' : untuk, 'info', 'apresiasi', u.nama + ' mengapresiasi ' + (untuk === 'tim' ? 'tim' : 'kamu'), isi.slice(0, 100), '#/apresiasi');
      return true;
    });
  },
  apHapus: function (req) {
    const u = auth_(req);
    return withLock_(function () {
      const all = read_('apresiasi');
      const x = all.filter(function (r) { return String(r.id) === String(req.id); })[0];
      if (!x || (x.username !== u.username && u.role !== 'admin')) throw new Error('Tidak bisa menghapus');
      x.aktif = 'tidak'; writeAll_('apresiasi', all);
      return true;
    });
  },

  /* ---------- handover dibaca ---------- */
  hoBaca: function (req) {
    const u = auth_(req);
    return withLock_(function () {
      const ada = read_('handover_baca').some(function (x) { return String(x.id) === String(req.id) && x.username === u.username; });
      if (!ada) append_('handover_baca', { id: String(req.id), username: u.username, waktu: now_() });
      return true;
    });
  }
});

/* =====================================================================
 * TAHAP 10: sales RA cara HO (sales dilebur) & Monitoring OmniChannel
 * ===================================================================== */
// Jenis transaksi yang penjualannya dilebur & dibagi rata ke RA toko (cara HO).
const DILEBUR_TIPE = /endless\s*aisle|b2b2g|tour\s*&?\s*travel|wholesale/i;
// [id, label, aturan, % dari target bulanan]
const OMNI_JENIS = [
  ['ea', 'Endless Aisle', function (r) { return /endless\s*aisle/i.test(String(r.tipe)); }, 0.025],
  ['voucher', 'Eigerindo Voucher', function (r) { return String(r.kat4).trim().toUpperCase() === 'VOUCHER'; }, 0.01],
  ['tax', 'Tax Invoice', function (r) { return /b2b2g/i.test(String(r.tipe)); }, 0.01],
  ['easap', 'EASAP', function (r) { return /tour\s*&?\s*travel/i.test(String(r.tipe)); }, 0.01]
];
function sameName_(a, b) {
  const x = normDsr_(a), y = normDsr_(b);
  if (!x || !y) return false;
  if (x === y || x.indexOf(y) === 0 || y.indexOf(x) === 0) return true;
  const wa = x.split(' '), wb = y.split(' ');
  return wa.length > 1 && wb.length > 1 && wa[0] === wb[0] && wa[1] === wb[1];
}
/** Nama-nama Store Leader/admin (tidak dihitung sebagai RA). */
function slNames_() {
  const out = [];
  read_('users').forEach(function (u) {
    if (u.role !== 'admin') return;
    [u.nama_dsr, u.nama_jadwal, u.nama].forEach(function (x) { if (String(x || '').trim()) out.push(String(x).trim()); });
  });
  return out;
}
/** RA toko bulan itu: dari jadwal (tanpa Store Leader); bila jadwal tidak ada, dari penjual Walk In di DSR. */
/** Target omnichannel toko per jenis (manual bila diisi admin, kalau tidak % dari target bulanan). */
function omniTarget_(bulan) {
  const manual = {};
  read_('omni_target').forEach(function (x) { if (String(x.bulan) === bulan) manual[String(x.jenis)] = Number(x.target) || 0; });
  const tb = read_('targets').filter(function (x) { return String(x.bulan) === bulan; })[0];
  const tBulan = tb ? Number(tb.target) || 0 : 0;
  let total = 0;
  OMNI_JENIS.forEach(function (j) { total += manual[j[0]] || Math.round(tBulan * j[3]); });
  return { manual: manual, tBulan: tBulan, total: total };
}
/** Target otomatis per RA: target toko (dan target omnichannel gabungan) dibagi ke RA di jadwal bulan itu.
 *  Store Head/Leader & HL tidak dihitung (raToko_). RA yang baru muncul di jadwal di tengah bulan mendapat bagian
 *  proporsional: (hari sejak tanggal pertama di jadwal s/d akhir bulan) / jumlah hari sebulan. Target manual admin menang. */
function raTargetAuto_(bulan, rows) {
  const ras = raToko_(bulan, rows);
  const p = bulan.split('-').map(Number), dim = new Date(Date.UTC(p[0], p[1], 0)).getUTCDate();
  const first = {};
  try {
    const map = jadwalMap_();
    Object.keys(map).sort().forEach(function (t) {
      if (t.slice(0, 7) !== bulan) return;
      Object.keys(map[t]).forEach(function (nm) {
        if (!String(map[t][nm] || '').trim()) return;
        const ra = ras.filter(function (x) { return sameName_(x, nm); })[0];
        if (ra && !first[ra]) first[ra] = t;
      });
    });
  } catch (e) { /* tanpa jadwal: bagi rata */ }
  const manual = {};
  read_('target_ra').filter(function (x) { return String(x.bulan) === bulan; }).forEach(function (x) { if (Number(x.target) > 0) manual[String(x.ra)] = Number(x.target); });
  const tb = read_('targets').filter(function (x) { return String(x.bulan) === bulan; })[0];
  const tToko = tb ? Number(tb.target) || 0 : 0, oToko = omniTarget_(bulan).total;
  const bobot = {}; let W = 0;
  ras.forEach(function (ra) { const d = first[ra] ? Number(first[ra].slice(8, 10)) : 1; bobot[ra] = (dim - d + 1) / dim; W += bobot[ra]; });
  W = W || 1;
  const rnd = function (x) { return Math.round(x / 1000) * 1000; };
  return { targetToko: tToko, omniToko: oToko, hari: dim,
    list: ras.map(function (ra) {
      const auto = rnd(tToko * bobot[ra] / W);
      // omnichannel = tanggungan bersama: target dibagi sama rata ke semua RA (tidak proporsional)
      return { ra: ra, mulai: first[ra] || '', bobot: Math.round(bobot[ra] * 1000) / 1000, auto: auto, manual: manual[ra] || 0, target: manual[ra] || auto, omni: rnd(oToko / (ras.length || 1)) };
    }) };
}
/** Pencapaian omnichannel toko (bruto) per jenis — dilebur & dibagi rata ke RA. */
function omniToko_(rows) {
  const o = { total: 0 };
  rows.forEach(function (r) { OMNI_JENIS.forEach(function (j) { if (!j[2](r)) return; const g = Number(r.gross) || 0; o.total += g; o[j[0]] = (o[j[0]] || 0) + g; }); });
  return o;
}
/** Pencapaian omnichannel (bruto) per sales person bulan itu. */
function omniPerRa_(rows) {
  const out = {};
  rows.forEach(function (r) {
    const sp = String(r.sales_person || '').trim(); if (!sp) return;
    OMNI_JENIS.forEach(function (j) {
      if (!j[2](r)) return;
      const o = out[sp] || (out[sp] = { total: 0 }); const g = Number(r.gross) || 0;
      o.total += g; o[j[0]] = (o[j[0]] || 0) + g;
    });
  });
  return out;
}
function omniRaCari_(per, ra) {
  const o = { total: 0 };
  Object.keys(per).forEach(function (sp) { if (sameName_(sp, ra)) Object.keys(per[sp]).forEach(function (k) { o[k] = (o[k] || 0) + per[sp][k]; }); });
  Object.keys(o).forEach(function (k) { o[k] = Math.round(o[k]); });
  return o;
}

function raToko_(bulan, rows) {
  const sl = slNames_();
  const isSl = function (n) { return sl.some(function (s) { return sameName_(s, n); }); };
  const dsrNames = {};
  rows.forEach(function (r) {
    if (!isSalesLine_(r) || DILEBUR_TIPE.test(String(r.tipe || ''))) return;
    const sp = String(r.sales_person || '').trim(); if (sp) dsrNames[sp] = 1;
  });
  const D = Object.keys(dsrNames);
  let jad = {};
  try {
    const map = jadwalMap_();
    Object.keys(map).forEach(function (t) {
      if (t.slice(0, 7) !== bulan) return;
      Object.keys(map[t]).forEach(function (nm) { if (String(map[t][nm] || '').trim()) jad[nm] = 1; });
    });
  } catch (e) { jad = {}; }
  const J = Object.keys(jad);
  const base = J.length ? J : D;
  const out = [];
  base.forEach(function (nm) {
    if (isSl(nm) || /^HL\b/i.test(String(nm).trim())) return; // Store Leader & tenaga harian lepas (HL) bukan RA
    const d = D.filter(function (x) { return sameName_(x, nm); })[0];
    const name = d || nm;
    if (out.indexOf(name) < 0) out.push(name);
  });
  return out.sort();
}
/** Sales per RA cara HO. Sales = Walk In atas nama sendiri + bagian rata sales dilebur.
 *  Dilebur = Endless Aisle, B2B2G (Tax Invoice), Tour & Travel (EASAP), Wholesale, dan penjualan
 *  yang bukan atas nama RA toko. UPT/qty/basket hanya dari transaksi sendiri. */
function raHO_(rows, ras) {
  const per = {}; ras.forEach(function (n) { per[n] = { b: 0, n: 0, q: 0, inv: {} }; });
  const dil = { b: 0, n: 0, inv: {}, rinci: {} };
  rows.forEach(function (r) {
    if (!isSalesLine_(r)) return;
    const g = Number(r.gross) || 0, n = Number(r.net) || 0, q = Number(r.qty) || 0;
    const tipe = String(r.tipe || ''), sp = String(r.sales_person || '').trim();
    const owner = ras.filter(function (x) { return sameName_(x, sp); })[0];
    if (DILEBUR_TIPE.test(tipe) || !owner) {
      dil.b += g; dil.n += n; dil.inv[String(r.invoice)] = 1;
      const k = DILEBUR_TIPE.test(tipe) ? tipe : 'Bukan atas nama RA toko';
      const o = dil.rinci[k] || (dil.rinci[k] = { b: 0, n: 0 }); o.b += g; o.n += n;
      return;
    }
    const o = per[owner]; o.b += g; o.n += n; o.q += q; o.inv[String(r.invoice)] = 1;
  });
  const cnt = ras.length || 1;
  const sb = dil.b / cnt, sn = dil.n / cnt;
  return {
    ras: ras,
    dilebur: { b: Math.round(dil.b), n: Math.round(dil.n), trx: Object.keys(dil.inv).length,
      rinci: Object.keys(dil.rinci).map(function (k) { return [k, Math.round(dil.rinci[k].b), Math.round(dil.rinci[k].n)]; }) },
    share: { b: Math.round(sb), n: Math.round(sn) },
    list: ras.map(function (nm) {
      const o = per[nm];
      return { nama: nm, ownB: Math.round(o.b), ownN: Math.round(o.n), b: Math.round(o.b + sb), n: Math.round(o.n + sn), q: o.q, trx: Object.keys(o.inv).length };
    }).sort(function (a, b) { return b.b - a.b; })
  };
}

Object.assign(API, {
  /** Monitoring OmniChannel: actual = gross sales bulan berjalan per jenis. */
  omni: function (req) {
    const u = auth_(req);
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : latestDate_().slice(0, 7);
    const act = {}, trx = [];
    OMNI_JENIS.forEach(function (j) { act[j[0]] = 0; });
    dsrBulan_(bulan).forEach(function (r) {
      OMNI_JENIS.forEach(function (j) {
        if (!j[2](r)) return;
        const g = Number(r.gross) || 0;
        act[j[0]] += g;
        trx.push([String(r.tanggal), String(r.invoice), j[1], String(r.sales_person || ''), String(r.nama_sku), Number(r.qty) || 0, Math.round(g)]);
      });
    });
    const OT = omniTarget_(bulan), tg = OT.manual, tBulan = OT.tBulan;
    return { bulan: bulan, dataSampai: latestDate_(), bulanTersedia: bulanTersedia_(), admin: u.role === 'admin', targetBulan: tBulan,
      jenis: OMNI_JENIS.map(function (j) {
        const auto = Math.round(tBulan * j[3]);
        return { id: j[0], label: j[1], pct: j[3], actual: Math.round(act[j[0]]), target: tg[j[0]] || auto, auto: auto, manual: !!tg[j[0]] };
      }),
      trx: trx.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; }) };
  },
  omniTargetSet: function (req) {
    const a = auth_(req, true);
    const bulan = String(req.bulan || '');
    if (!/^\d{4}-\d{2}$/.test(bulan)) throw new Error('Bulan tidak valid');
    const list = req.list || {};
    return withLock_(function () {
      const keep = read_('omni_target').filter(function (x) { return String(x.bulan) !== bulan; });
      OMNI_JENIS.forEach(function (j) {
        const v = Number(list[j[0]]) || 0;
        if (v > 0) keep.push({ bulan: bulan, jenis: j[0], target: v, diubah: now_(), oleh: a.username });
      });
      writeAll_('omni_target', keep);
      log_(a.username, 'target omnichannel', bulan);
      return true;
    });
  }
});

/* ===================== Jadwal Blind Counting ===================== */
/* File export BC dari WMS dibaca & dibagi di browser admin (assets/bc.js). Mesin menyediakan bahan:
 * peserta (RA di jadwal bulan itu, tanpa Store Leader), NIK (kolom A sheet JADWAL / isian admin) dan shift per tanggal
 * (tab jadwal yang sudah terbit; bila belum ada, dari draf Susun Jadwal). */
const BC_REST_ = { OFF: 1, CT: 1, CUTI: 1 };
/** NIK per nama dari kolom A tab-tab jadwal terbaru. */
function jadwalNik_() {
  return cached_('jadwalnik_' + today_(), 3600, function () {
    const ss = SpreadsheetApp.openById(CFG.JADWAL_SHEET_ID);
    const sheets = ss.getSheets().slice().reverse(), out = {};
    let n = 0;
    for (let i = 0; i < sheets.length && n < 4; i++) {
      if (!monthsFromName_(sheets[i].getName()).length) continue;
      n++;
      sheets[i].getRange('A5:B16').getDisplayValues().forEach(function (r) {
        const nik = String(r[0]).replace(/\D/g, ''), nm = String(r[1]).trim();
        if (nm && nik.length >= 5 && !out[nm]) out[nm] = nik;
      });
    }
    return out;
  });
}
function bcBaca_(bulan) {
  const r = read_('bc_jadwal').filter(function (x) { return String(x.bulan) === bulan; })[0];
  if (!r) return null;
  let d = null;
  try { d = JSON.parse(String(r.data || '')); } catch (e) { d = null; }
  return d ? { data: d, file: String(r.file || ''), diubah: String(r.diubah || ''), oleh: namaUser_(String(r.oleh || '')) } : null;
}
/** Shift per tanggal di bulan itu: { shift: {tgl: {nama: kode}}, sumber: {tgl: 'terbit'|'draf'} }. */
function bcShift_(bulan) {
  const map = jadwalMap_(), shift = {}, sumber = {};
  const q = bulan.split('-').map(Number), dim = new Date(Date.UTC(q[0], q[1], 0)).getUTCDate();
  const draf = {};
  for (let d = 1; d <= dim; d++) {
    const t = bulan + '-' + pad_(d);
    const m = map[t];
    if (m && Object.keys(m).some(function (n) { return String(m[n] || '').trim(); })) { shift[t] = m; sumber[t] = 'terbit'; continue; }
    const p = periodOf_(t);
    if (!(p.start in draf)) { const x = jdBaca_(p.start); draf[p.start] = x && x.data && x.data.tanggal ? x.data : null; }
    const D = draf[p.start];
    if (!D) continue;
    const i = D.tanggal.indexOf(t);
    if (i < 0) continue;
    const mm = {}; (D.staf || []).forEach(function (s) { mm[s.nama] = String((s.shift || [])[i] || ''); });
    shift[t] = mm; sumber[t] = 'draf';
  }
  return { shift: shift, sumber: sumber };
}
Object.assign(API, {
  /** Bahan & hasil jadwal BC satu bulan. Semua tim boleh melihat; hanya admin yang menyusun. */
  bcData: function (req) {
    const u = auth_(req);
    let bulan = String(req.bulan || '');
    const tersimpan = read_('bc_jadwal').map(function (x) { return String(x.bulan); }).filter(function (b) { return /^\d{4}-\d{2}$/.test(b); }).sort().reverse();
    if (!/^\d{4}-\d{2}$/.test(bulan)) bulan = tersimpan.indexOf(today_().slice(0, 7)) >= 0 || !tersimpan.length ? today_().slice(0, 7) : tersimpan[0];
    const simpan = bcBaca_(bulan);
    const out = { admin: u.role === 'admin', bulan: bulan, bulanList: tersimpan, jadwal: simpan, saya: '' };
    const sh = bcShift_(bulan);
    out.shift = sh.shift; out.sumber = sh.sumber;
    // nama saya di jadwal (untuk menandai tugas sendiri)
    const namaJ = {}; Object.keys(sh.shift).forEach(function (t) { Object.keys(sh.shift[t]).forEach(function (n) { namaJ[n] = 1; }); });
    if (simpan && simpan.data && simpan.data.peserta) simpan.data.peserta.forEach(function (p) { namaJ[p.nama] = 1; });
    out.saya = resolveNamaJadwal_(u, Object.keys(namaJ)) || '';
    if (u.role !== 'admin') return out;
    const sl = slNames_(), atur = {};
    read_('bc_atur').forEach(function (x) { atur[String(x.nama)] = x; });
    const nik = jadwalNik_();
    out.peserta = Object.keys(namaJ).filter(function (n) { return !/^HL\b/i.test(n); }).map(function (n) {
      const a = atur[n] || {}, sl1 = sl.some(function (s) { return sameName_(s, n); });
      const nk = String(a.nik || '').trim() || nik[n] || '';
      const ikut = a.ikut === '' || a.ikut == null ? !sl1 : String(a.ikut) === 'ya';
      return { nama: n, nik: nk, nikSumber: String(a.nik || '').trim() ? 'admin' : nik[n] ? 'jadwal' : '', ikut: ikut, sl: sl1 };
    }).sort(function (a, b) { return a.nama < b.nama ? -1 : 1; });
    return out;
  },
  /** Atur peserta BC (admin): NIK dan ikut/tidak. */
  bcAtur: function (req) {
    const a = auth_(req, true);
    const nama = String(req.nama || '').trim();
    if (!nama) throw new Error('Nama kosong');
    const nik = String(req.nik == null ? '' : req.nik).replace(/\D/g, '');
    return withLock_(function () {
      const ada = read_('bc_atur').some(function (x) { return String(x.nama) === nama; });
      const rec = { nama: nama, nik: nik, ikut: req.ikut ? 'ya' : 'tidak', diubah: now_(), oleh: a.username };
      if (ada) updateRow_('bc_atur', 'nama', nama, rec); else append_('bc_atur', rec);
      log_(a.username, 'atur peserta BC', nama + ' · ' + (req.ikut ? 'ikut' : 'tidak ikut') + (nik ? ' · NIK ' + nik : ''));
      return { ok: true };
    });
  },
  /** Simpan jadwal BC satu bulan (admin). data: { header, tugas[], nama{id: nama}, peserta[] } */
  bcSimpan: function (req) {
    const a = auth_(req, true);
    const bulan = String(req.bulan || '');
    if (!/^\d{4}-\d{2}$/.test(bulan)) throw new Error('Bulan tidak valid');
    const d = req.data || {};
    if (!Array.isArray(d.tugas) || !d.tugas.length) throw new Error('Tidak ada tugas');
    const json = JSON.stringify({ header: d.header || [], tugas: d.tugas, nama: d.nama || {}, peserta: d.peserta || [], kunci: d.kunci || {}, disimpan: now_() });
    if (json.length > 48000) throw new Error('Jadwal BC terlalu besar untuk disimpan (' + json.length + ' karakter)');
    return withLock_(function () {
      const rec = { bulan: bulan, data: json, file: String(req.file || '').slice(0, 120), diubah: now_(), oleh: a.username };
      if (read_('bc_jadwal').some(function (x) { return String(x.bulan) === bulan; })) updateRow_('bc_jadwal', 'bulan', bulan, rec); else append_('bc_jadwal', rec);
      log_(a.username, 'simpan jadwal BC', bulan + ' · ' + d.tugas.length + ' tugas');
      return { bulan: bulan, diubah: rec.diubah };
    });
  }
});

/* ===================== IPM & KPI bulanan ===================== */
/* File KPI bulanan dibaca di browser admin (assets/ipm.js); yang disimpan hanya angka toko ini dalam JSON per bulan. */
const IPM_BAGIAN = ['mpp', 'dash', 'cashless', 'omni', 'eac', 'defect', 'rk', 'ess', 'culture', 'site'];
const IPM_KPI_ID = ['mpp', 'ess', 'eac', 'cashless', 'rk', 'defect'];
function ipmBaca_() {
  return read_('ipm').map(function (x) {
    return { bulan: String(x.bulan), data: jsonOr_(String(x.data || ''), {}), pica: jsonOr_(String(x.pica || ''), {}), diubah: String(x.diubah || ''), oleh: String(x.oleh || '') };
  }).filter(function (x) { return /^\d{4}-\d{2}$/.test(x.bulan); });
}
function ipmTulis_(list) {
  writeAll_('ipm', list.sort(function (a, b) { return a.bulan < b.bulan ? -1 : 1; }).map(function (x) {
    const d = JSON.stringify(x.data || {}), p = JSON.stringify(x.pica || {});
    if (d.length > 48000) throw new Error('Data IPM ' + x.bulan + ' terlalu besar untuk disimpan (' + d.length + ' karakter)');
    return { bulan: x.bulan, data: d, pica: p, diubah: x.diubah, oleh: x.oleh };
  }));
}
Object.assign(API, {
  /** Data IPM satu bulan (semua tim boleh melihat). */
  ipm: function (req) {
    const u = auth_(req);
    const list = ipmBaca_();
    const bulanList = list.map(function (x) { return x.bulan; }).sort().reverse();
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) && bulanList.indexOf(String(req.bulan)) >= 0 ? String(req.bulan) : (bulanList[0] || '');
    const x = list.filter(function (r) { return r.bulan === bulan; })[0];
    return { admin: u.role === 'admin', nama: u.nama, bulanList: bulanList, bulan: bulan,
      data: x ? x.data : null, pica: x ? x.pica : {}, diubah: x ? x.diubah : '', oleh: x ? namaUser_(x.oleh) : '' };
  },
  /** Simpan hasil baca file (admin). Bagian yang diunggah menimpa bagian yang sama; bagian lain tetap. */
  ipmSimpan: function (req) {
    const a = auth_(req, true);
    const bulan = String(req.bulan || '');
    if (!/^\d{4}-\d{2}$/.test(bulan)) throw new Error('Bulan tidak valid');
    const bagian = req.bagian || {}, sumber = req.sumber || {};
    const ids = Object.keys(bagian).filter(function (k) { return IPM_BAGIAN.indexOf(k) >= 0; });
    if (!ids.length) throw new Error('Tidak ada data yang dikenali');
    return withLock_(function () {
      const list = ipmBaca_();
      let x = list.filter(function (r) { return r.bulan === bulan; })[0];
      if (!x) { x = { bulan: bulan, data: {}, pica: {} }; list.push(x); }
      x.data._sumber = x.data._sumber || {};
      ids.forEach(function (k) {
        x.data[k] = bagian[k];
        x.data._sumber[k] = { file: String(sumber[k] || '').slice(0, 120), waktu: now_(), oleh: a.username };
      });
      x.diubah = now_(); x.oleh = a.username;
      ipmTulis_(list);
      log_(a.username, 'unggah IPM', bulan + ': ' + ids.join(', '));
      return { bulan: bulan, bagian: ids };
    });
  },
  /** PICA per KPI form IPM (admin). */
  ipmPica: function (req) {
    const a = auth_(req, true);
    const bulan = String(req.bulan || '');
    const p = req.pica || {}, bersih = {};
    IPM_KPI_ID.forEach(function (k) {
      const v = p[k] || {};
      const o = { problem: String(v.problem || '').slice(0, 1500), aksi: String(v.aksi || '').slice(0, 1500), indikator: String(v.indikator || '').slice(0, 800) };
      if (o.problem || o.aksi || o.indikator) bersih[k] = o;
    });
    return withLock_(function () {
      const list = ipmBaca_();
      const x = list.filter(function (r) { return r.bulan === bulan; })[0];
      if (!x) throw new Error('Data IPM ' + bulan + ' belum diunggah');
      x.pica = bersih; x.diubah = now_(); x.oleh = a.username;
      ipmTulis_(list);
      log_(a.username, 'PICA IPM', bulan);
      return true;
    });
  }
});

/* =====================================================================
 * TAHAP 11: DSR otomatis dari email CARE Omni
 * CARE mengirim email "Export ItemDSRReport_….xlsx selesai diproses" berisi link unduhan.
 * Tiap 15 menit Basecamp mengambil file dari link itu, membaca, lalu mengimpornya.
 * ===================================================================== */
/** Simpan stok by bin (dipakai unggah manual & otomatis dari email). objs = baris sesuai TABS.bin. */
function simpanBin_(objs, u, fileName) {
  const req = { fileName: fileName };
  return withLock_(function () {
    writeAll_('bin', objs);
    katalogBaru_();
    const today = today_();
    const first = read_('varian_pertama');
    const baseline = first.length === 0;
    const have = {};
    first.forEach(function (x) { have[String(x.varian)] = 1; });
    const add = [];
    objs.forEach(function (o) {
      if (!(o.total > 0) || o.zona === 'Damage') return;
      const k = varianKey_(o.sku, o.nama);
      if (have[k]) return;
      have[k] = 1;
      add.push({ varian: k, generic: k.split('.')[0], pertama: today, baseline: baseline ? 'ya' : '' });
    });
    appendRows_('varian_pertama', add);
    const skus = {};
    let pcs = 0;
    objs.forEach(function (o) { skus[o.sku] = 1; pcs += o.total; });
    append_('bin_upload', { id: uploadId_(u.username), waktu: now_(), username: u.username, nama_file: String(req.fileName || '').slice(0, 120),
      baris: objs.length, sku: Object.keys(skus).length, pcs: pcs });
    log_(u.username, 'unggah by bin', objs.length + ' baris, ' + pcs + ' pcs' + (baseline ? '' : ', ' + add.length + ' varian baru di toko'));
    if (u.role !== 'admin' && u.username !== 'email') notif_('admin', 'info', 'dsr', 'Stok by bin diunggah oleh ' + u.nama,
      rupiah_(pcs) + ' pcs · ' + Object.keys(skus).length + ' SKU' + (baseline ? '' : ' · ' + add.length + ' varian baru masuk toko'), '#/stokart');
    return { baris: objs.length, sku: Object.keys(skus).length, pcs: pcs, varianBaru: baseline ? 0 : add.length, awal: baseline };
  }, 120000);
}

/* ---------- By Bin otomatis dari email CARE ("Export Inventory View By Bin selesai diproses") ---------- */
const BIN_HEAD_ = { nama: 'SKU Name', sku: 'SKU Code', generic: 'Generic Code', bin: 'Bin Code', zona: 'Zone Code', lv2: 'MC LV 2', lv3: 'MC LV 3', lv4: 'MC LV 4',
  brand: 'Brand', kategori: 'Bin Category', total: 'Total Qty', available: 'Available Qty', allocated: 'Allocated Qty', proses: 'In Process Qty', lokasi: 'Location' };
function parseBinAoa_(aoa) {
  const norm = function (x) { return String(x == null ? '' : x).trim().toLowerCase(); };
  let hi = -1;
  for (let i = 0; i < Math.min(aoa.length, 30); i++) { const r = (aoa[i] || []).map(norm); if (r.indexOf('sku code') >= 0 && r.indexOf('bin code') >= 0) { hi = i; break; } }
  if (hi < 0) throw new Error('Kolom "SKU Code" dan "Bin Code" tidak ditemukan');
  const head = aoa[hi].map(norm), idx = {};
  Object.keys(BIN_HEAD_).forEach(function (k) { idx[k] = head.indexOf(norm(BIN_HEAD_[k])); });
  ['sku', 'nama', 'bin', 'zona', 'total'].forEach(function (k) { if (idx[k] < 0) throw new Error('Kolom "' + BIN_HEAD_[k] + '" tidak ada di file'); });
  const objs = []; let lokasi = '';
  for (let j = hi + 1; j < aoa.length; j++) {
    const r = aoa[j] || [];
    const sku = String(r[idx.sku] == null ? '' : r[idx.sku]).trim();
    if (!sku) continue;
    if (!lokasi && idx.lokasi >= 0 && r[idx.lokasi]) lokasi = String(r[idx.lokasi]).replace(/\s+/g, ' ').trim();
    const o = {};
    TABS.bin.forEach(function (k) {
      const v = idx[k] >= 0 ? r[idx[k]] : '';
      o[k] = ['total', 'available', 'allocated', 'proses'].indexOf(k) >= 0 ? (Number(String(v == null ? 0 : v).replace(/,/g, '')) || 0) : (v == null ? '' : String(v).trim());
    });
    objs.push(o);
  }
  return { objs: objs, lokasi: lokasi };
}
/** Ambil export By Bin terbaru dari email (dipanggil tiap 15 menit). Hanya email paling baru yang diproses. */
function cekEmailBin_() {
  const p = PropertiesService.getScriptProperties();
  const akhir = Number(p.getProperty('BIN_EMAIL_AKHIR') || 0);
  const threads = GmailApp.search('from:' + DSR_EMAIL.FROM + ' subject:"Inventory View By Bin" newer_than:2d', 0, 10);
  let pilih = null;
  threads.forEach(function (th) {
    th.getMessages().forEach(function (m) {
      const t = m.getDate().getTime();
      if (t > akhir && /By\s*Bin/i.test(m.getSubject()) && (!pilih || t > pilih.getDate().getTime())) pilih = m;
    });
  });
  if (!pilih) return '';
  const waktuEmail = pilih.getDate().getTime();
  const tglEmail = Utilities.formatDate(pilih.getDate(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss');
  const ups = read_('bin_upload'), last = ups.length ? ups[ups.length - 1] : null;
  if (last && last.username !== 'email' && String(last.waktu) > tglEmail) { p.setProperty('BIN_EMAIL_AKHIR', String(waktuEmail)); return 'By Bin dilewati (unggahan manual lebih baru)'; }
  const body = pilih.getBody() + ' ' + pilih.getPlainBody();
  const mm = body.match(/https:\/\/[A-Za-z0-9.\-]+\/export\/(export_by_bin_[A-Za-z0-9_\-]+\.xlsx)/i);
  try {
    if (!mm) throw new Error('Link unduhan tidak ditemukan di email');
    const r = UrlFetchApp.fetch(mm[0], { muteHttpExceptions: true, followRedirects: true });
    if (r.getResponseCode() !== 200) throw new Error('File tidak bisa diunduh (' + r.getResponseCode() + ')');
    const x = parseBinAoa_(xlsxAoa_(r.getBlob()));
    if (x.lokasi && x.lokasi.indexOf(CFG.STORE) < 0) throw new Error('Bukan stok toko ' + CFG.STORE + ' (' + x.lokasi + ')');
    if (!x.objs.length) throw new Error('File tidak berisi baris stok');
    const res = simpanBin_(x.objs, { username: 'email', nama: 'Email CARE', role: 'sistem' }, mm[1]);
    p.setProperty('BIN_EMAIL_AKHIR', String(waktuEmail));
    return 'By Bin ' + mm[1] + ': ' + res.baris + ' baris, ' + res.pcs + ' pcs';
  } catch (e) {
    p.setProperty('BIN_EMAIL_AKHIR', String(waktuEmail));
    withLock_(function () { notif_('admin', 'cek', 'dsr', 'Stok by bin otomatis dari email gagal', (mm ? mm[1] + ': ' : '') + String(e.message || e).slice(0, 180), '#/unggahbin'); });
    return 'GAGAL By Bin: ' + (e.message || e);
  }
}

const DSR_EMAIL = { FROM: 'noreplyinfo@pos-eigerindo.com', LABEL: 'Basecamp-DSR', LABEL_GAGAL: 'Basecamp-DSR-gagal' };

/** Simpan baris DSR (array sesuai DSR_FIELDS). Dipakai unggah manual & otomatis dari email. */
function simpanDsr_(rows, u, fileName) {
  return withLock_(function () {
    const res = mergeDsr_(read_('dsr'), rows, uploadId_(u.username));
    if (res.changed) {
      writeAll_('dsr', res.all);
      writeAll_('ringkasan', aggregateDaily_(res.all));
      bumpVersion_();
      try { dsrCachePut_(res.all, null); } catch (e) { Logger.log('cache dsr: ' + e); } // rekap bulan terbaru langsung siap
    }
    log_(u.username, 'unggah DSR', res.dari + ' s/d ' + res.sampai + ': ' + res.baru + ' baru, ' + res.diperbarui + ' diperbarui');
    if (u.role !== 'admin') notif_('admin', 'info', 'dsr', u.username === 'email' ? 'DSR otomatis masuk dari email CARE' : 'DSR diunggah oleh ' + u.nama,
      'Data ' + res.dari + ' s/d ' + res.sampai + ' · ' + res.baru + ' invoice baru, ' + res.diperbarui + ' diperbarui', '#/unggah');
    append_('uploads', {
      id: res.id, waktu: now_(), username: u.username, nama_file: String(fileName || '').slice(0, 120),
      dari: res.dari, sampai: res.sampai, baris: rows.length,
      invoice_baru: res.baru, invoice_diperbarui: res.diperbarui, invoice_sama: res.sama
    });
    return { baru: res.baru, diperbarui: res.diperbarui, sama: res.sama, baris: rows.length, dari: res.dari, sampai: res.sampai };
  }, 120000);
}

/** Baca file xlsx → array baris (lewat konversi sementara ke Google Sheet). */
function xlsxAoa_(blob) {
  const boundary = 'bc2299x' + Date.now();
  const meta = { name: 'dsr-tmp-' + Date.now(), mimeType: 'application/vnd.google-apps.spreadsheet', parents: [folderSistem_().getId()] };
  const head = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + boundary + '\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n';
  const tail = '\r\n--' + boundary + '--';
  const payload = Utilities.newBlob(head).getBytes().concat(blob.getBytes()).concat(Utilities.newBlob(tail).getBytes());
  const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'post', contentType: 'multipart/related; boundary=' + boundary, payload: payload, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }
  });
  if (r.getResponseCode() !== 200) throw new Error('Gagal membaca file Excel (' + r.getResponseCode() + ')');
  const id = JSON.parse(r.getContentText()).id;
  try {
    const ss = SpreadsheetApp.openById(id), tz = ss.getSpreadsheetTimeZone();
    const sh = ss.getSheets()[0];
    return sh.getDataRange().getValues().map(function (row) {
      return row.map(function (v) { return v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm:ss') : v; });
    });
  } finally {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {}
  }
}

/** Sama dengan DSR.parse di web (assets/dsr.js). */
function parseDsrAoa_(aoa) {
  const HEAD = {
    invoice: 'Invoice No', order_no: 'Order No', date: 'Order Date', status: 'Bill Status', tipe: 'Transaction Type',
    sku: 'SKU Code', nama_sku: 'Sku Name', kat3: 'Category Lv.3', kat4: 'Category Lv.4', brand: 'Brand',
    lokasi: 'Location', qty: 'Quantity', harga: 'Sale Price', sales_person: 'Sales Person', gross: 'Gross Amount',
    promo_value: 'Promotion Value', promo_name: 'Promotion Name', coupon: 'Coupon Value', discount: 'Discount Amount',
    net: 'Net Amount', emp_disc: 'Employee Discount', phone: 'Customer Phone', email: 'Customer Email', cust_name: 'Customer Name'
  };
  const REQ = ['invoice', 'date', 'brand', 'nama_sku', 'qty', 'gross', 'net'];
  const norm = function (x) { return String(x == null ? '' : x).trim().toLowerCase().replace(/\s+/g, ' '); };
  const num = function (x) { if (x == null || x === '') return 0; if (typeof x === 'number') return x; const v = Number(String(x).replace(/,/g, '').trim()); return isNaN(v) ? 0 : v; };
  let hi = -1;
  for (let i = 0; i < Math.min(aoa.length, 50); i++) { const r = (aoa[i] || []).map(norm); if (r.indexOf('invoice no') >= 0 && r.indexOf('order date') >= 0) { hi = i; break; } }
  if (hi < 0) throw new Error('Kolom "Invoice No" dan "Order Date" tidak ditemukan');
  const head = aoa[hi].map(norm), idx = {};
  Object.keys(HEAD).forEach(function (k) { idx[k] = head.indexOf(norm(HEAD[k])); });
  const miss = REQ.filter(function (k) { return idx[k] < 0; });
  if (miss.length) throw new Error('Kolom tidak ada: ' + miss.map(function (k) { return HEAD[k]; }).join(', '));
  let lokasi = '';
  for (let j = 0; j < hi; j++) { const m = String((aoa[j] || [])[0] || '').match(/^\s*Location:\s*(.+)$/i); if (m) lokasi = m[1].replace(/\s+/g, ' ').trim(); }
  const keyCache = {};
  const custKey = function (src) {
    if (!src) return '';
    if (keyCache[src] == null) {
      const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'hub2299|' + src, Utilities.Charset.UTF_8);
      keyCache[src] = b.slice(0, 8).map(function (x) { return ('0' + ((x + 256) % 256).toString(16)).slice(-2); }).join('');
    }
    return keyCache[src];
  };
  const out = [];
  for (let k = hi + 1; k < aoa.length; k++) {
    const row = aoa[k] || [];
    const inv = String(row[idx.invoice] == null ? '' : row[idx.invoice]).trim();
    if (!inv) continue;
    const ds = String(row[idx.date] == null ? '' : row[idx.date]).trim();
    const m = ds.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) continue;
    const g = function (key) { return idx[key] >= 0 ? row[idx[key]] : null; };
    const t = function (key) { const x = g(key); return x == null ? '' : String(x).trim(); };
    if (!lokasi && idx.lokasi >= 0) lokasi = t('lokasi').replace(/\s+/g, ' ');
    const src = [norm(t('cust_name')), norm(t('phone')), norm(t('email'))];
    const o = {
      invoice: inv, order_no: t('order_no'), tanggal: m[1] + '-' + m[2] + '-' + m[3], jam: m[4] != null ? pad_(Number(m[4])) + ':' + m[5] + ':' + (m[6] || '00') : '00:00:00',
      status: t('status'), tipe: t('tipe'), sku: t('sku'), nama_sku: t('nama_sku'), kat3: t('kat3'), kat4: t('kat4'), brand: t('brand'),
      qty: num(g('qty')), harga: num(g('harga')), sales_person: t('sales_person'), gross: num(g('gross')),
      promo_value: num(g('promo_value')), promo_name: t('promo_name'), coupon: num(g('coupon')), discount: num(g('discount')), net: num(g('net')),
      cust_key: custKey(src.join('').length ? src.join('|') : ''), cust_name: t('cust_name'), emp_disc: num(g('emp_disc'))
    };
    out.push(DSR_FIELDS.map(function (f) { return o[f] == null ? '' : o[f]; }));
  }
  return { lokasi: lokasi, rows: out };
}

function labelOf_(name) { return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name); }

/** Dijalankan tiap 15 menit oleh pemicu waktu. */
function cekEmailDsr() {
  try { hangatkanDsr_(); } catch (e) { Logger.log('hangat dsr: ' + e); }
  try { siapkanBriefing_(); } catch (e) { Logger.log('briefing: ' + e); }
  try { dokPaBaca_(); } catch (e) { Logger.log('dok pa baca: ' + e); }
  try { const hb = cekEmailBin_(); if (hb) Logger.log(hb); } catch (e) { Logger.log('bin email: ' + e); }
  try { dokAntre_(false); } catch (e) { Logger.log('dok antre: ' + e); }
  try { todoSheetSync_(); } catch (e) { Logger.log('todo sheet: ' + e); }
  try { const pp = PropertiesService.getScriptProperties(); if (pp.getProperty('REKAP_ANTRE') && Date.now() - Number(pp.getProperty('REKAP_PEMICU') || 0) > 5 * 60 * 1000) prosesRekap(); } catch (e) { Logger.log('rekap antre: ' + e); }
  const lab = labelOf_(DSR_EMAIL.LABEL), labGagal = labelOf_(DSR_EMAIL.LABEL_GAGAL);
  const threads = GmailApp.search('from:' + DSR_EMAIL.FROM + ' -label:' + DSR_EMAIL.LABEL + ' -label:' + DSR_EMAIL.LABEL_GAGAL + ' newer_than:3d', 0, 30);
  const msgs = [], prr = [];
  threads.forEach(function (th) {
    th.getMessages().forEach(function (m) {
      if (/ItemDSRReport/i.test(m.getSubject())) msgs.push({ th: th, m: m });
      else if (/POS\s*Receivable/i.test(m.getSubject())) prr.push({ th: th, m: m });
    });
  });
  msgs.sort(function (a, b) { return a.m.getDate() - b.m.getDate(); });
  const bot = { username: 'email', nama: 'Email CARE', role: 'sistem' };
  const hasil = [];
  // email yang lebih lama dari unggahan manual terakhir dilewati, supaya tidak menimpa data yang lebih baru
  let manualTerakhir = '';
  read_('uploads').forEach(function (u) { if (u.username !== 'email' && String(u.waktu) > manualTerakhir) manualTerakhir = String(u.waktu); });
  msgs.forEach(function (x) {
    const tglEmail = Utilities.formatDate(x.m.getDate(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss');
    if (manualTerakhir && tglEmail < manualTerakhir) { x.th.addLabel(lab); hasil.push('Dilewati (sudah ada unggahan manual lebih baru): ' + x.m.getSubject()); return; }
    const body = x.m.getBody() + ' ' + x.m.getPlainBody();
    const mm = body.match(/https:\/\/[A-Za-z0-9.\-]+\/export\/(ItemDSRReport_[A-Za-z0-9_\-]+\.xlsx)/);
    try {
      if (!mm) throw new Error('Link unduhan tidak ditemukan di email');
      const r = UrlFetchApp.fetch(mm[0], { muteHttpExceptions: true, followRedirects: true });
      if (r.getResponseCode() !== 200) throw new Error('File tidak bisa diunduh (' + r.getResponseCode() + ')');
      const p = parseDsrAoa_(xlsxAoa_(r.getBlob()));
      if (p.lokasi && p.lokasi.indexOf(CFG.STORE) < 0) throw new Error('Bukan DSR toko ' + CFG.STORE + ' (' + p.lokasi + ')');
      if (!p.rows.length) throw new Error('File tidak berisi transaksi');
      const res = simpanDsr_(p.rows, bot, mm[1]);
      x.th.addLabel(lab);
      hasil.push(mm[1] + ': ' + res.dari + ' s/d ' + res.sampai + ', ' + res.baru + ' baru, ' + res.diperbarui + ' diperbarui');
    } catch (e) {
      x.th.addLabel(labGagal);
      withLock_(function () { notif_('admin', 'cek', 'dsr', 'DSR otomatis dari email gagal', (mm ? mm[1] + ': ' : '') + String(e.message || e).slice(0, 180), '#/unggah'); });
      hasil.push('GAGAL ' + (mm ? mm[1] : '') + ': ' + (e.message || e));
    }
  });
  // Laporan POS Receivable (tunai/QRIS per hari) untuk BAP kas
  prr.sort(function (a, b) { return a.m.getDate() - b.m.getDate(); }).forEach(function (x) {
    const body = x.m.getBody() + ' ' + x.m.getPlainBody();
    const mm = body.match(/https:\/\/[A-Za-z0-9.\-]+\/export\/(POSReceivableReport_[A-Za-z0-9_\-]+\.xlsx)/);
    try {
      if (!mm) throw new Error('Link unduhan tidak ditemukan di email');
      const r = UrlFetchApp.fetch(mm[0], { muteHttpExceptions: true, followRedirects: true });
      if (r.getResponseCode() !== 200) throw new Error('File tidak bisa diunduh (' + r.getResponseCode() + ')');
      const res = posSimpan_(prrParse_(xlsxAoa_(r.getBlob())), bot, mm[1]);
      x.th.addLabel(lab);
      hasil.push(mm[1] + ': laporan POS ' + res.tanggal.join(', '));
    } catch (e) {
      x.th.addLabel(labGagal);
      withLock_(function () { notif_('admin', 'cek', 'kas', 'Laporan POS dari email gagal dibaca', (mm ? mm[1] + ': ' : '') + String(e.message || e).slice(0, 180), '#/kas-rekap'); });
      hasil.push('GAGAL ' + (mm ? mm[1] : '') + ': ' + (e.message || e));
    }
  });
  Logger.log(hasil.join('\n') || 'Tidak ada email DSR baru');
  try { pushTick_(); } catch (e) { Logger.log('push: ' + e); }
  return hasil;
}

/** Jalankan sekali dari editor: minta izin Gmail & pasang pemicu tiap 15 menit. */
function pasangDsrEmail() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'cekEmailDsr') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('cekEmailDsr').timeBased().everyMinutes(15).create();
  const h = cekEmailDsr();
  Logger.log('Pemicu DSR email terpasang. ' + (h.length ? h.join(' | ') : ''));
  return 'ok';
}

/* =====================================================================
 * TAHAP 12: notifikasi push ke HP (Web Push + VAPID, tanpa Firebase)
 * Push dikirim tanpa isi; HP lalu mengambil isi notifikasi dari API (aman, tanpa enkripsi payload).
 * ===================================================================== */
/* ---------- ECDSA P-256 (ES256) murni JS untuk VAPID Web Push ---------- */
const EC_ = (function () {
  const _B0 = BigInt(0), _B1 = BigInt(1), _B2 = BigInt(2), _B3 = BigInt(3), _B4 = BigInt(4), _B8 = BigInt(8);
  const P = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  const N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  const A = P - _B3;
  const G = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
  const mod = function (a, m) { const r = a % m; return r >= _B0 ? r : r + m; };
  const inv = function (a, m) { let t = _B0, nt = _B1, r = m, nr = mod(a, m); while (nr) { const q = r / nr; [t, nt] = [nt, t - q * nt]; [r, nr] = [nr, r - q * nr]; } return mod(t, m); };
  // titik Jacobian [X,Y,Z]
  const dbl = function (p) {
    if (!p[2]) return p;
    const [X, Y, Z] = p;
    const YY = mod(Y * Y, P), S = mod(_B4 * X * YY, P), ZZ = mod(Z * Z, P);
    const M = mod(_B3 * X * X + A * ZZ * ZZ, P);
    const X3 = mod(M * M - _B2 * S, P);
    return [X3, mod(M * (S - X3) - _B8 * YY * YY, P), mod(_B2 * Y * Z, P)];
  };
  const add = function (p, q) {
    if (!p[2]) return q; if (!q[2]) return p;
    const Z1Z1 = mod(p[2] * p[2], P), Z2Z2 = mod(q[2] * q[2], P);
    const U1 = mod(p[0] * Z2Z2, P), U2 = mod(q[0] * Z1Z1, P);
    const S1 = mod(p[1] * q[2] * Z2Z2, P), S2 = mod(q[1] * p[2] * Z1Z1, P);
    if (U1 === U2) return S1 === S2 ? dbl(p) : [_B0, _B1, _B0];
    const H = mod(U2 - U1, P), R = mod(S2 - S1, P), HH = mod(H * H, P), HHH = mod(H * HH, P), V = mod(U1 * HH, P);
    const X3 = mod(R * R - HHH - _B2 * V, P);
    return [X3, mod(R * (V - X3) - S1 * HHH, P), mod(p[2] * q[2] * H, P)];
  };
  const mul = function (k, pt) {
    let r = [_B0, _B1, _B0], q = [pt[0], pt[1], _B1];
    while (k > _B0) { if (k & _B1) r = add(r, q); q = dbl(q); k >>= _B1; }
    const zi = inv(r[2], P), zi2 = mod(zi * zi, P);
    return [mod(r[0] * zi2, P), mod(r[1] * zi2 * zi, P)];
  };
  const toHex = function (n, len) { let h = n.toString(16); while (h.length < len * 2) h = '0' + h; return h; };
  const hexToBytes = function (h) { const out = []; for (let i = 0; i < h.length; i += 2) { const v = parseInt(h.substr(i, 2), 16); out.push(v > 127 ? v - 256 : v); } return out; };
  const bytesToHex = function (b) { return b.map(function (x) { return ('0' + ((x + 256) % 256).toString(16)).slice(-2); }).join(''); };
  return {
    N: N,
    /** kunci baru: {d: hex32, pub: hex65 (04|X|Y)} */
    keygen: function (randHex) {
      let d = mod(BigInt('0x' + randHex), N - _B1) + _B1;
      const Q = mul(d, G);
      return { d: toHex(d, 32), pub: '04' + toHex(Q[0], 32) + toHex(Q[1], 32) };
    },
    /** tanda tangan hash (hex32) → hex64 r||s. randHex: angka acak 32 byte hex */
    sign: function (hashHex, dHex, randHex) {
      const z = BigInt('0x' + hashHex), d = BigInt('0x' + dHex);
      for (let i = 0; i < 8; i++) {
        const k = mod(BigInt('0x' + randHex) + BigInt(i), N - _B1) + _B1;
        const R = mul(k, G), r = mod(R[0], N);
        if (!r) continue;
        let s = mod(inv(k, N) * (z + r * d), N);
        if (!s) continue;
        if (s > N / _B2) s = N - s;
        return toHex(r, 32) + toHex(s, 32);
      }
      throw new Error('ECDSA gagal');
    },
    hexToBytes: hexToBytes, bytesToHex: bytesToHex
  };
})();

function b64u_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }
function randHex_() { return EC_.bytesToHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now() + Math.random())); }
/** Kunci VAPID dibuat sekali oleh server & disimpan di Script Properties. */
function vapid_() {
  const p = PropertiesService.getScriptProperties();
  let d = p.getProperty('VAPID_D'), pub = p.getProperty('VAPID_PUB');
  if (!d || !pub) { const k = EC_.keygen(randHex_()); d = k.d; pub = k.pub; p.setProperties({ VAPID_D: d, VAPID_PUB: pub }); }
  return { d: d, pub: pub, pubB64: b64u_(EC_.hexToBytes(pub)) };
}
function vapidJwt_(aud) {
  const v = vapid_();
  const enc = function (o) { return b64u_(Utilities.newBlob(JSON.stringify(o)).getBytes()); };
  const input = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://alishobrun.github.io/hub-toko-2299/' });
  const h = EC_.bytesToHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8));
  return { jwt: input + '.' + b64u_(EC_.hexToBytes(EC_.sign(h, v.d, randHex_()))), k: v.pubB64 };
}
/** Kirim satu push kosong. true = terkirim, false = langganan sudah tidak berlaku. */
function kirimPush_(endpoint) {
  const aud = endpoint.match(/^https:\/\/[^/]+/)[0];
  const t = vapidJwt_(aud);
  const r = UrlFetchApp.fetch(endpoint, { method: 'post', muteHttpExceptions: true, payload: '',
    headers: { Authorization: 'vapid t=' + t.jwt + ', k=' + t.k, TTL: '86400', Urgency: 'high' } });
  const c = r.getResponseCode();
  if (c === 404 || c === 410) return false;
  if (c >= 400) throw new Error('Push ' + c + ': ' + r.getContentText().slice(0, 120));
  PUSH_OK_[endpoint] = 1;
  return true;
}
var PUSH_OK_ = {}; // endpoint yang berhasil dikirimi pada eksekusi ini
function idsNotif_(u) {
  const n = notifCached_(u);
  return n.items.filter(function (x) { return x.live || (!x.dibaca); }).map(function (x) { return x.id; });
}
/** Tiap 15 menit: kirim push ke user yang punya notifikasi baru sejak push terakhir. */
function pushTick_() {
  const subs = read_('push_sub');
  if (!subs.length) return;
  const p = PropertiesService.getScriptProperties();
  const users = {}; read_('users').forEach(function (x) { if (x.status === 'aktif') users[x.username] = x; });
  const byUser = {}; subs.forEach(function (s) { (byUser[s.username] = byUser[s.username] || []).push(s); });
  const mati = {};
  Object.keys(byUser).forEach(function (un) { pushUser_(users[un], byUser[un], p, mati); });
  buangLangganan_(mati);
  p.setProperty('push_tick', now_());
  try { rapikanLangganan_(); } catch (e) { Logger.log('rapi push: ' + e); }
}
function pushUser_(u, subs, p, mati) {
  if (!u || !subs || !subs.length) return;
  let ids; try { ids = idsNotif_(u); } catch (e) { return; }
  const key = 'push_seen_' + u.username;
  const seen = JSON.parse(p.getProperty(key) || '[]');
  const baru = ids.filter(function (id) { return seen.indexOf(id) < 0; });
  p.setProperty(key, JSON.stringify(ids.slice(0, 150)));
  if (!baru.length) return;
  subs.forEach(function (s) {
    try { if (!kirimPush_(String(s.endpoint))) mati[s.endpoint] = 1; } catch (e) { Logger.log(e); }
  });
}
/** Buang langganan mati, catat waktu terakhir berhasil (kolom "terakhir"), dan rapikan duplikat lama. */
function buangLangganan_(mati) {
  mati = mati || {};
  const ok = Object.keys(PUSH_OK_);
  if (!Object.keys(mati).length && !ok.length) return;
  const now = now_();
  const all = read_('push_sub').filter(function (s) { return !mati[s.endpoint]; });
  all.forEach(function (s) { if (PUSH_OK_[s.endpoint]) s.terakhir = now; });
  writeAll_('push_sub', all);
  PUSH_OK_ = {};
}
/** Sekali sehari: hapus langganan berumur > 14 hari yang tidak pernah/tidak lagi berhasil menerima,
 *  bila akun yang sama punya perangkat lain yang masih berhasil (jadi perangkat aktif tidak ikut terhapus). */
function rapikanLangganan_() {
  const p = PropertiesService.getScriptProperties();
  if (p.getProperty('push_rapi_tgl') === today_()) return;
  p.setProperty('push_rapi_tgl', today_());
  const batas = addDays_(today_(), -14);
  const all = read_('push_sub');
  const terbaik = {};
  all.forEach(function (s) { const t = String(s.terakhir || ''); if (t > (terbaik[s.username] || '')) terbaik[s.username] = t; });
  const keep = all.filter(function (s) {
    const t = String(s.terakhir || ''), lama = String(s.dibuat || '').slice(0, 10) < batas;
    const mati = !t || t.slice(0, 10) < batas || t === String(s.dibuat || '');
    return !(lama && mati && terbaik[s.username] && terbaik[s.username] > t);
  });
  if (keep.length < all.length) { writeAll_('push_sub', keep); log_('sistem', 'rapikan notifikasi', (all.length - keep.length) + ' perangkat lama dihapus'); }
}
/** Kirim push sekarang untuk target: 'admin', 'semua', atau username. */
function pushUntuk_(targets) {
  const subs = read_('push_sub');
  if (!subs.length) return;
  const users = {}; read_('users').forEach(function (x) { if (x.status === 'aktif') users[x.username] = x; });
  const byUser = {}; subs.forEach(function (s) { (byUser[s.username] = byUser[s.username] || []).push(s); });
  const pilih = {};
  targets.forEach(function (t) {
    Object.keys(byUser).forEach(function (un) {
      const u = users[un]; if (!u) return;
      if (t === 'semua' || t === un || (t === 'admin' && u.role === 'admin')) pilih[un] = 1;
    });
  });
  const p = PropertiesService.getScriptProperties(), mati = {};
  Object.keys(pilih).forEach(function (un) { pushUser_(users[un], byUser[un], p, mati); });
  buangLangganan_(mati);
}

Object.assign(API, {
  pushKunci: function (req) { auth_(req); return { pub: vapid_().pubB64 }; },
  pushDaftar: function (req) {
    const u = auth_(req);
    const sub = req.sub || {};
    const ep = String(sub.endpoint || '');
    if (!/^https:\/\//.test(ep)) throw new Error('Langganan notifikasi tidak valid');
    return withLock_(function () {
      const ua = String(req.ua || '').slice(0, 120);
      // langganan lama akun ini dengan jenis perangkat sama (mis. setelah aplikasi dihapus & dipasang ulang) diganti
      const all = read_('push_sub').filter(function (s) { return s.endpoint !== ep && !(s.username === u.username && ua && String(s.ua) === ua); });
      all.push({ username: u.username, endpoint: ep, p256dh: String((sub.keys || {}).p256dh || ''), auth: String((sub.keys || {}).auth || ''),
        ua: ua, dibuat: now_(), terakhir: '' });
      writeAll_('push_sub', all);
      // tandai notifikasi yang sudah ada supaya tidak dikirim ulang
      try { PropertiesService.getScriptProperties().setProperty('push_seen_' + u.username, JSON.stringify(idsNotif_(u).slice(0, 150))); } catch (e) {}
      return { perangkat: all.filter(function (s) { return s.username === u.username; }).length };
    });
  },
  pushHapus: function (req) {
    const u = auth_(req);
    const ep = String(req.endpoint || ''), akhir = String(req.akhiran || ''), kecuali = String(req.kecuali || '');
    return withLock_(function () {
      const all = read_('push_sub');
      const keep = all.filter(function (s) {
        if (s.username !== u.username) return true;
        const e = String(s.endpoint);
        if (req.semuaKecuali) return kecuali && e.slice(-24) === kecuali;      // hapus semua kecuali perangkat ini
        if (ep) return e !== ep;
        if (akhir) return e.slice(-24) !== akhir;
        return true;
      });
      writeAll_('push_sub', keep);
      return { dihapus: all.length - keep.length };
    });
  },
  pushStatus: function (req) {
    const u = auth_(req);
    return { perangkat: read_('push_sub').filter(function (s) { return s.username === u.username; }).map(function (s) {
      return { ua: String(s.ua), dibuat: String(s.dibuat), terakhir: String(s.terakhir || ''), ep: String(s.endpoint).slice(-24) };
    }) };
  },
  /** Kirim push percobaan ke perangkat sendiri. */
  pushTes: function (req) {
    const u = auth_(req);
    const subs = read_('push_sub').filter(function (s) { return s.username === u.username; });
    if (!subs.length) throw new Error('Belum ada perangkat yang mengaktifkan notifikasi');
    withLock_(function () { notif_(u.username, 'info', 'info', 'Tes notifikasi Basecamp 2299', 'Notifikasi di HP sudah aktif 👍', '#/akun'); });
    let ok = 0; const galat = [];
    const mati = {};
    subs.forEach(function (s) { try { if (kirimPush_(String(s.endpoint))) ok++; else { mati[s.endpoint] = 1; galat.push('langganan kedaluwarsa (dihapus)'); } } catch (e) { galat.push(String(e.message || e)); } });
    try { withLock_(function () { buangLangganan_(mati); }); } catch (e) {}
    try { PropertiesService.getScriptProperties().setProperty('push_seen_' + u.username, JSON.stringify(idsNotif_(u).slice(0, 150))); } catch (e) {}
    return { terkirim: ok, perangkat: subs.length, galat: galat };
  }
});

/* ---------- penerima push segera ---------- */
var PUSH_SEGERA = {};
const PUSH_SEGERA_AKSI = {
  reqCreate: function () { return ['admin']; },
  register: function () { return ['admin']; },
  tukarCreate: function (req) { return [cleanUser_(req.rekan)]; },
  tukarRespond: function (req) { return req.terima ? ['admin'] : []; },
  pengSave: function (req) { return req.penting ? ['semua'] : []; }
};

/* =====================================================================
 * TAHAP 13: halaman Kesehatan Data (admin)
 * ===================================================================== */
Object.assign(API, {
  kesehatan: function (req) {
    auth_(req, true);
    try { rapikanDrive_(); } catch (e) { Logger.log('drive: ' + e); }
    const today = today_(), p = PropertiesService.getScriptProperties();
    const lag = function (d) { return d ? Math.round((Date.parse(today) - Date.parse(String(d).slice(0, 10))) / 864e5) : null; };
    const out = [];
    const add = function (grup, nama, status, nilai, ket, link) { out.push({ grup: grup, nama: nama, status: status, nilai: nilai, ket: ket || '', link: link || '' }); };
    // DSR
    const latest = latestDate_(), up = read_('uploads'), lu = up[up.length - 1];
    const dL = lag(latest);
    add('Data penjualan', 'DSR sampai tanggal', dL == null ? 'bad' : dL <= 1 ? 'ok' : dL <= 2 ? 'warn' : 'bad', latest ? tglPendek_(latest) : 'belum ada',
      dL == null ? '' : dL <= 1 ? 'sudah terbaru' : 'tertinggal ' + dL + ' hari', '#/unggah');
    if (lu) add('Data penjualan', 'Unggahan DSR terakhir', 'ok', String(lu.waktu).slice(0, 16).replace(' ', ' · '), (lu.username === 'email' ? 'otomatis dari email CARE' : 'manual oleh ' + namaUser_(lu.username)) + ' · ' + String(lu.nama_file || '').slice(0, 40), '#/unggah');
    // email CARE
    try {
      const gagal = GmailApp.search('label:' + DSR_EMAIL.LABEL_GAGAL + ' newer_than:7d', 0, 10);
      const sukses = GmailApp.search('label:' + DSR_EMAIL.LABEL + ' newer_than:7d', 0, 50);
      add('Data penjualan', 'DSR otomatis dari email (7 hari)', gagal.length ? 'bad' : 'ok', sukses.length + ' diproses · ' + gagal.length + ' gagal',
        gagal.length ? 'Gagal: ' + gagal.slice(0, 3).map(function (t) { return t.getFirstMessageSubject().replace(/^Export\s+|\s+selesai diproses$/g, ''); }).join(', ') : 'tidak ada yang gagal');
    } catch (e) { add('Data penjualan', 'DSR otomatis dari email', 'warn', 'tidak bisa dicek', String(e.message || e).slice(0, 80)); }
    // target & traffic
    const bulan = today.slice(0, 7);
    const tg = read_('targets').filter(function (x) { return String(x.bulan) === bulan; })[0];
    add('Data penjualan', 'Target bulan ini', tg ? 'ok' : 'bad', tg ? 'Rp ' + rupiah_(Number(tg.target)) : 'belum ada', tg ? 'dari sheet Target Jateng 01' : 'cek sheet Target Jateng 01', '#/monitoring');
    const tr = read_('traffic').filter(function (x) { return x.traffic !== ''; }).map(function (x) { return String(x.tanggal); }).sort().pop();
    const tL = lag(tr);
    add('Data penjualan', 'Traffic pengunjung sampai', tL == null ? 'warn' : tL <= 1 ? 'ok' : 'warn', tr ? tglPendek_(tr) : 'belum ada', tL > 1 ? 'tertinggal ' + tL + ' hari' : '');
    // stok
    const bu = read_('bin_upload'), lb = bu[bu.length - 1];
    const bL = lb ? lag(lb.waktu) : null;
    add('Stok', 'By Bin terakhir', bL == null ? 'bad' : bL === 0 ? 'ok' : bL <= 2 ? 'warn' : 'bad', lb ? String(lb.waktu).slice(0, 16) : 'belum ada',
      lb ? namaUser_(lb.username) + ' · ' + rupiah_(Number(lb.sku)) + ' SKU' + (bL ? ' · ' + bL + ' hari lalu' : ' · hari ini') : '', '#/unggahbin');
    const ml = prop_('master_loaded'), me = prop_('master_error'), mp = prop_('master_pending');
    const mBulan = ml && ml.folder ? String(ml.folder) : '';
    const blnNow = Number(bulan.slice(5));
    const mOk = ml && Number((mBulan.match(/^(\d{1,2})_/) || [])[1]) === blnNow;
    add('Stok', 'Master artikel', me ? 'bad' : mOk ? 'ok' : 'warn', ml ? ml.nama : 'belum dimuat',
      me ? 'Galat: ' + String(me.pesan || me).slice(0, 80) : mp ? 'Ada file baru menunggu dimuat' : mOk ? 'master bulan ini' : 'belum master bulan ini', '#/unggahbin');
    // kas
    try {
      const K = kasBaca_(), lb = K.bap[K.bap.length - 1], lp = Object.keys(K.pos).sort().pop();
      const bL = lb ? lag(lb.tanggal) : null, pL = lag(lp);
      add('Kas', 'BAP kas terakhir', bL == null ? 'warn' : bL <= 1 ? 'ok' : 'warn', lb ? tglPendek_(lb.tanggal) : 'belum ada', lb ? (lb.nama || 'BAP lama') + (bL > 1 ? ' · ' + bL + ' hari lalu' : '') : '', '#/kas');
      add('Kas', 'Laporan POS (tunai) sampai', pL == null ? 'warn' : pL <= 1 ? 'ok' : 'warn', lp ? tglPendek_(lp) : 'belum ada', lp ? (K.pos[lp].sumber === 'email' ? 'otomatis dari email CARE' : 'diunggah manual') : 'ekspor POS Receivable Report dari CARE', '#/kas-rekap');
      const tt = bapTautan_();
      add('Kas', 'Sheet rekap BAP', tt.rekap ? 'ok' : 'warn', tt.rekap ? 'tersedia' : 'belum dibuat', tt.rekap ? 'terbarui otomatis tiap BAP/setoran' : 'tekan "Bangun ulang rekap" di Pengaturan', '#/pengaturan');
    } catch (e) { add('Kas', 'Data kas', 'warn', 'tidak bisa dibaca', String(e.message || e).slice(0, 80)); }
    // jadwal
    try {
      const jm = jadwalMap_()[today];
      add('Tim', 'Jadwal hari ini', jm ? 'ok' : 'bad', jm ? Object.keys(jm).length + ' orang' : 'tidak ada', jm ? '' : 'tab jadwal periode ini belum ada di sheet', '#/jadwal');
    } catch (e) { add('Tim', 'Jadwal hari ini', 'bad', 'tidak bisa dibaca', String(e.message || e).slice(0, 80)); }
    // video
    const upOk = !!(p.getProperty('UPLOAD_URL') && p.getProperty('UPLOAD_SECRET'));
    add('Tim', 'Mesin upload video', upOk ? 'ok' : 'bad', upOk ? 'tersambung' : 'belum tersambung', '', '#/dokumentasi');
    // otomatisasi
    const trg = {}; ScriptApp.getProjectTriggers().forEach(function (t) { trg[t.getHandlerFunction()] = 1; });
    [['catatTraffic', 'Pengecekan tiap jam (traffic, pengingat video, feedback, cadangan harian)'], ['cekEmailDsr', 'Pengecekan tiap 15 menit (DSR email & notifikasi HP)']].forEach(function (x) {
      add('Otomatisasi', x[1], trg[x[0]] ? 'ok' : 'bad', trg[x[0]] ? 'aktif' : 'tidak aktif', trg[x[0]] ? '' : 'pemicu ' + x[0] + ' belum terpasang');
    });
    const pt = p.getProperty('push_tick');
    add('Otomatisasi', 'Notifikasi HP terakhir dicek', pt ? 'ok' : 'warn', pt ? pt.slice(0, 16) : 'belum pernah', '');
    try {
      let last = null;
      { const fi = folderCadangan_().getFiles(); while (fi.hasNext()) { const f = fi.next(); if (f.getName().indexOf('Cadangan DB Hub 2299') === 0 && (!last || f.getDateCreated() > last)) last = f.getDateCreated(); } }
      const cL = last ? Math.round((Date.now() - last.getTime()) / 864e5) : null;
      add('Keamanan', 'Cadangan database terakhir', cL == null ? 'bad' : cL <= 1 ? 'ok' : 'warn', last ? Utilities.formatDate(last, CFG.TZ, 'yyyy-MM-dd HH:mm') : 'belum ada', (cL != null ? cL + ' hari lalu · ' : '') + 'harian, disimpan ' + CFG.BACKUP_KEEP + ' hari');
      const jt = p.getProperty('cadangan_jadwal_tgl');
      add('Keamanan', 'Cadangan sheet JADWAL', jt ? 'ok' : 'warn', jt || 'belum ada', 'mingguan · folder 01 Eiger / ' + CFG.BASECAMP_FOLDER + ' / Cadangan');
    } catch (e) {}
    try {
      const gh = versiGithub_();
      add('Keamanan', 'Versi kode mesin', gh.versi === KODE_VERSI ? 'ok' : 'bad', KODE_VERSI,
        gh.versi === KODE_VERSI ? 'sama dengan GitHub' : gh.galat ? 'GitHub tidak terbaca: ' + gh.galat : 'BEDA dengan GitHub (' + (gh.versi || 'tanpa versi') + '). Ada kode yang dipasang di luar GitHub — samakan dulu sebelum mengubah lagi.');
    } catch (e) { add('Keamanan', 'Versi kode mesin', 'warn', KODE_VERSI, String(e.message || e).slice(0, 80)); }
    // notifikasi HP per orang
    const subs = read_('push_sub'), dev = {};
    subs.forEach(function (s) { dev[s.username] = (dev[s.username] || 0) + 1; });
    const tim = read_('users').filter(function (x) { return x.status === 'aktif'; }).map(function (x) { return { nama: x.nama, username: x.username, perangkat: dev[x.username] || 0 }; });
    return { waktu: now_(), cek: out, tim: tim };
  }
});

/* ===================== Penyusun jadwal ===================== */
/**
 * Penyusun draf jadwal (simulated annealing di seluruh tabel).
 * inp = {
 *   tanggal: ['yyyy-MM-dd'...], dow: [0..6] (0 = Minggu),
 *   nama: ['YERIKO ...', ...], admin: indeks Store Leader (-1 bila tidak ada),
 *   prev: { nama: [kode periode lalu...] }, tetap: { nama: { idx: kode } },
 *   jatahOff: { nama: n }, ramai: [0..1 per tanggal] (1 = paling ramai), seed
 * }
 */
const JD_REST = { OFF: 1, CT: 1 };
const JD_MID = { MD: 1, MC: 1 };
const JD_H = 1000;
// middle diusahakan di Sabtu & Minggu: weekend sebaiknya 5 orang masuk (ada middle), hari biasa cukup 4 (tanpa middle)
const JD_WKEND4 = 150, JD_HK5 = 80;
// kerja berturut-turut: maks 7 hari; 7 boleh tapi dihindari, 5-6 sedikit dihindari supaya OFF tersebar rata
// keadilan: tiap RA dapat OFF weekend 1x (Sabtu/Minggu digilir, yang periode lalu paling sedikit didahulukan) dan middle minimal 1x
const JD_MID0 = 250;
/** Bonus middle untuk yang sedang kerja beruntun (hari ke-5 sedikit, ke-6/7 diprioritaskan). */
function jdRunMid_(run) { return run >= 6 ? 18 : run === 5 ? 6 : 0; }
function jdWk0_(P, p) { return 1200 - 60 * Math.min(3, (P.wkLalu && P.wkLalu[p]) || 0); }
const JD_MAKS_RUN = 7, JD_RUN7_ULANG = 120; // 7 hari beruntun lebih dari sekali per orang dihindari
function jdRunCost_(run) { return run >= 7 ? 90 : run === 6 ? 14 : run === 5 ? 4 : 0; }

function jdRng_(seed) {
  let s = (seed >>> 0) || 1;
  return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function jdPrep_(inp) {
  const N = inp.nama.length, T = inp.tanggal.length;
  const tail = [], last = [], fixed = [];
  for (let p = 0; p < N; p++) {
    const pv = (inp.prev && inp.prev[inp.nama[p]]) || [];
    let n = 0;
    for (let i = pv.length - 1; i >= 0; i--) { if (JD_REST[pv[i]] || !pv[i]) break; n++; }
    tail.push(n);
    last.push(pv.length ? pv[pv.length - 1] : '');
    const f = [];
    const tp = (inp.tetap && inp.tetap[inp.nama[p]]) || {};
    for (let t = 0; t < T; t++) f.push(tp[t] != null ? tp[t] : (tp[String(t)] != null ? tp[String(t)] : null));
    fixed.push(f);
  }
  const wkend = inp.dow.map(function (d) { return d === 0 || d === 6; });
  const jatah = inp.nama.map(function (n) { return inp.jatahOff && inp.jatahOff[n] != null ? inp.jatahOff[n] : 4; });
  const wkLalu = inp.nama.map(function (n) { return (inp.wkLalu && inp.wkLalu[n]) || 0; });
  const wkPref = inp.nama.map(function (n) { return inp.wkPref && inp.wkPref[n] != null ? inp.wkPref[n] : -1; });
  return { N: N, T: T, tail: tail, last: last, fixed: fixed, wkend: wkend, jatah: jatah, dow: inp.dow, admin: inp.admin, ramai: inp.ramai, wkLalu: wkLalu, wkPref: wkPref };
}

/** Biaya total + (opsional) daftar catatan. */
function jdCost_(G, P, notes) {
  const N = P.N, T = P.T;
  let c = 0;
  const add = function (v, p, t, msg, lvl) { c += v; if (notes && msg) notes.push({ p: p, t: t, msg: msg, lvl: lvl || 'merah' }); };
  // per hari
  for (let t = 0; t < T; t++) {
    let pd = 0, sb = 0, mid = 0, w = 0, midP = -1;
    for (let p = 0; p < N; p++) {
      const x = G[p][t];
      if (JD_REST[x]) continue;
      w++;
      if (x === 'PD') pd++; else if (x === 'SB') sb++; else if (JD_MID[x]) { mid++; midP = p; }
    }
    if (pd < 2) add(JD_H * (2 - pd), -1, t, 'Shift pagi kurang dari 2 orang');
    if (sb < 2) add(JD_H * (2 - sb), -1, t, 'Shift siang kurang dari 2 orang');
    if (w >= 5 && mid !== 1) add(200, -1, t, w + ' orang masuk tetapi ' + (mid ? mid + ' orang middle' : 'tidak ada MC/MD'), 'kuning');
    if (w <= 4 && mid > 0) add(150, -1, t, 'Middle dipakai saat hanya ' + w + ' orang', 'kuning');
    if (P.wkend[t]) { if (w < 5) add(JD_WKEND4, -1, t, null); if (mid && midP !== P.admin && P.admin >= 0 && !JD_REST[G[P.admin][t]]) add(10, -1, t, null); }
    else if (w >= 5) add(JD_HK5 + 30 * (1 - (P.ramai[t] || 0)), -1, t, 'Hari biasa ' + w + ' orang masuk, middle jatuh di hari biasa', 'kuning');
  }
  // per orang
  const midCnt = [];
  for (let p = 0; p < N; p++) {
    const g = G[p], f = P.fixed[p];
    let off = 0, run = P.tail[p], wkOff = 0, wkBebas = 0, mids = 0, k7 = 0;
    for (let t = 0; t < T; t++) {
      const x = g[t];
      const prevX = t > 0 ? g[t - 1] : P.last[p];
      const nextX = t < T - 1 ? g[t + 1] : null;
      if (x === 'OFF') off++;
      if (JD_MID[x]) mids++;
      if (JD_REST[x]) {
        run = 0;
        // H-1 harus PD
        if (prevX && !JD_REST[prevX] && prevX !== 'PD' && !(t > 0 && f[t - 1])) add(JD_H, p, t > 0 ? t - 1 : t, t > 0 ? 'Sehari sebelum ' + x + ' bukan PD' : x + ' di hari pertama, padahal shift terakhir periode lalu bukan PD');
        if (x === 'OFF' && t < T - 1 && nextX === 'OFF' && !f[t] && !f[t + 1]) add(30, p, t, null);
        if (p === P.admin && P.dow[t] === 1 && !f[t]) add(JD_H, p, t, 'Store Leader libur di hari Senin (seharusnya PD)');
        if (P.wkend[t] && p !== P.admin) { wkOff++; if (!f[t]) { wkBebas++; if (P.wkPref[p] >= 0 && P.dow[t] !== P.wkPref[p]) add(15, p, t, null); } }
        if (x === 'OFF' && P.wkend[t] && !f[t] && p === P.admin) add(JD_H, p, t, 'Store Leader OFF di weekend');
      } else {
        run++;
        if (run > JD_MAKS_RUN) add(JD_H * (run - JD_MAKS_RUN), p, t, 'Hari kerja ke-' + run + ' berturut-turut (maks ' + JD_MAKS_RUN + ')', 'merah');
        else { add(jdRunCost_(run), p, t, null); if (run === JD_MAKS_RUN) k7++; }
        // H+1 tidak boleh PD
        if (x === 'PD' && prevX && JD_REST[prevX] && !f[t]) add(JD_H, p, t, 'PD sehari setelah ' + prevX);
        if (x === 'PD' && prevX === 'SB') add(8, p, t, null);
        if (p === P.admin && P.dow[t] === 1 && x !== 'PD' && !f[t]) add(JD_H, p, t, 'Store Leader bukan PD di hari Senin');
        if (p === P.admin && JD_MID[x] && !P.wkend[t]) add(4, p, t, null);
      }
    }
    if (run > 4) add(20 * (run - 4), p, -1, null);
    if (off !== P.jatah[p]) add(JD_H * Math.abs(off - P.jatah[p]), p, -1, 'Jumlah OFF ' + off + ' (seharusnya ' + P.jatah[p] + ')');
    if (p !== P.admin) {
      if (!wkOff) add(jdWk0_(P, p), p, -1, 'Belum dapat OFF weekend periode ini', 'kuning');
      else if (wkOff > 1 && wkBebas) add(400 * Math.min(wkBebas, wkOff - 1), p, -1, 'OFF weekend ' + wkOff + '× dalam satu periode', 'kuning');
      if (!mids && off < T) add(JD_MID0, p, -1, 'Belum dapat middle periode ini', 'kuning');
    }
    if (k7 > 1) add(JD_RUN7_ULANG * (k7 - 1), p, -1, 'Kerja 7 hari beruntun ' + k7 + '× dalam satu periode', 'kuning');
    // keseimbangan PD/SB per minggu
    for (let s = 0; s < T; s += 7) {
      let a = 0, b = 0;
      for (let t = s; t < Math.min(T, s + 7); t++) { if (g[t] === 'PD') a++; else if (g[t] === 'SB') b++; }
      const d = Math.abs(a - b); if (d > 1) add(3 * (d - 1), p, -1, null);
    }
    let tpd = 0, tsb = 0; g.forEach(function (x) { if (x === 'PD') tpd++; else if (x === 'SB') tsb++; });
    if (Math.abs(tpd - tsb) > 2) add(4 * (Math.abs(tpd - tsb) - 2), p, -1, null);
    if (p !== P.admin) midCnt.push(mids);
  }
  if (midCnt.length) {
    const m = midCnt.reduce(function (a, b) { return a + b; }, 0) / midCnt.length;
    midCnt.forEach(function (x) { c += 4 * (x - m) * (x - m); });
  }
  return c;
}

/* ---- tahap 1: letak OFF ---- */
function jdForced_(P, R, p, t) {
  // bit 1 = wajib PD, bit 2 = tidak boleh PD, 3 = bentrok, 6 = middle tetap (bukan PD/SB)
  const f = P.fixed[p][t];
  if (f) return f === 'PD' ? 1 : f === 'SB' ? 2 : 6;
  const prevRest = t > 0 ? R[p][t - 1] : !!JD_REST[P.last[p]];
  const nextRest = t < P.T - 1 ? R[p][t + 1] : false;
  let m = 0;
  if (nextRest) m |= 1;
  if (p === P.admin && P.dow[t] === 1) m |= 1;
  if (prevRest) m |= 2;
  return m;
}
function jdOffCost_(R, P) {
  const N = P.N, T = P.T;
  let c = 0;
  for (let t = 0; t < T; t++) {
    let w = 0, fPD = 0, fNo = 0, fMid = 0, bentrok = 0;
    for (let p = 0; p < N; p++) {
      if (R[p][t]) continue;
      w++;
      const m = jdForced_(P, R, p, t);
      if (m === 3) bentrok++; else if (m === 1) fPD++; else if (m === 2) fNo++; else if (m === 6) fMid++;
    }
    if (w - fMid < 4) c += JD_H * (4 - w + fMid);
    c += JD_H * bentrok;
    if (w - fNo - fMid - bentrok < 2) c += JD_H;   // tidak cukup orang untuk PD
    if (w - fPD - fMid - bentrok < 2) c += JD_H;   // tidak cukup orang untuk SB
    if (fMid > 1) c += 200;
    if (w >= 5 && fPD > w - 3) c += 200;           // 5 orang tapi tidak bisa ada middle
    if (w <= 4 && fMid) c += 150;
    if (P.wkend[t]) { if (w < 5) c += JD_WKEND4; }
    else if (w >= 5) c += JD_HK5 + 30 * (1 - (P.ramai[t] || 0));
  }
  for (let p = 0; p < N; p++) {
    const r = R[p], f = P.fixed[p];
    let run = P.tail[p], wkOff = 0, wkBebas = 0, k7 = 0;
    for (let t = 0; t < T; t++) {
      if (r[t]) {
        run = 0;
        if (P.wkend[t] && p !== P.admin) { wkOff++; if (!f[t]) { wkBebas++; if (P.wkPref[p] >= 0 && P.dow[t] !== P.wkPref[p]) c += 15; } }
        if (!f[t]) {
          if (t === 0 && P.last[p] && !JD_REST[P.last[p]] && P.last[p] !== 'PD') c += JD_H;
          if (P.wkend[t] && p === P.admin) c += JD_H;
          if (p === P.admin && P.dow[t] === 1) c += JD_H;
          if (t < T - 1 && r[t + 1] && !f[t + 1]) c += 30;
        }
      } else { run++; c += run > JD_MAKS_RUN ? JD_H * (run - JD_MAKS_RUN) : jdRunCost_(run); if (run === JD_MAKS_RUN) k7++; }
    }
    if (run > 4) c += 20 * (run - 4); // jangan wariskan rangkaian panjang ke periode berikutnya
    if (p !== P.admin) { if (!wkOff) c += jdWk0_(P, p); else if (wkOff > 1 && wkBebas) c += 400 * Math.min(wkBebas, wkOff - 1); }
    if (k7 > 1) c += JD_RUN7_ULANG * (k7 - 1);
  }
  return c;
}
function jdOffAnneal_(P, rnd, iters) {
  const N = P.N, T = P.T;
  const R = [], offs = [], need = [];
  for (let p = 0; p < N; p++) {
    const r = [];
    let fixedOff = 0;
    for (let t = 0; t < T; t++) { const f = P.fixed[p][t]; r.push(!!(f && JD_REST[f])); if (f === 'OFF') fixedOff++; }
    R.push(r); offs.push([]); need.push(Math.max(0, P.jatah[p] - fixedOff));
  }
  // awal: yang rangkaian kerjanya paling panjang dapat OFF paling awal, sisanya berjarak rata
  const used = []; for (let t = 0; t < T; t++) used.push(0);
  for (let p = 0; p < N; p++) for (let t = 0; t < T; t++) if (R[p][t]) used[t]++;
  const ord = []; for (let p = 0; p < N; p++) ord.push(p);
  ord.sort(function (a, b) { return P.tail[b] - P.tail[a] + (rnd() - 0.5) * 0.5; });
  const okDay = function (p, t) {
    if (P.fixed[p][t] || R[p][t] || P.wkend[t]) return false;
    if (p === P.admin && P.dow[t] === 1) return false;
    if (t === 0 && P.last[p] && !JD_REST[P.last[p]] && P.last[p] !== 'PD') return false;
    return true;
  };
  ord.forEach(function (p) {
    let pos = Math.max(0, 6 - P.tail[p]);
    while (need[p] > 0) {
      let t = -1;
      for (let d = 0; d < T; d++) {
        const cand = [pos - d, pos + d];
        for (let k = 0; k < 2; k++) { const x = cand[k]; if (x >= 0 && x < T && okDay(p, x) && used[x] === 0) { t = x; break; } }
        if (t >= 0) break;
      }
      if (t < 0) for (let x = 0; x < T; x++) if (okDay(p, x)) { t = x; break; }
      if (t < 0) break;
      R[p][t] = true; offs[p].push(t); used[t]++; need[p]--;
      pos = t + 7;
    }
  });
  let c = jdOffCost_(R, P), best = c, bestR = R.map(function (x) { return x.slice(); });
  let Tmp = 80;
  const people = []; for (let p = 0; p < N; p++) if (offs[p].length) people.push(p);
  if (!people.length) return bestR;
  for (let it = 0; it < iters; it++) {
    const p = people[Math.floor(rnd() * people.length)];
    const k = Math.floor(rnd() * offs[p].length), from = offs[p][k];
    if (rnd() < 0.25) { // tukar hari OFF dengan orang lain
      const q = people[Math.floor(rnd() * people.length)];
      if (q === p) continue;
      const kq = Math.floor(rnd() * offs[q].length), b = offs[q][kq];
      if (b === from || R[p][b] || R[q][from] || P.fixed[p][b] || P.fixed[q][from]) continue;
      R[p][from] = false; R[p][b] = true; R[q][b] = false; R[q][from] = true; offs[p][k] = b; offs[q][kq] = from;
      const c3 = jdOffCost_(R, P);
      if (c3 <= c || rnd() < Math.exp((c - c3) / Tmp)) {
        c = c3;
        if (c < best) { best = c; bestR = R.map(function (x) { return x.slice(); }); }
      } else { R[p][b] = false; R[p][from] = true; R[q][from] = false; R[q][b] = true; offs[p][k] = from; offs[q][kq] = b; }
      Tmp = Math.max(0.5, Tmp * 0.9998);
      continue;
    }
    let to;
    if (rnd() < 0.5) to = from + (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * 3)); else to = Math.floor(rnd() * T);
    if (to < 0 || to >= T || R[p][to] || P.fixed[p][to]) continue;
    R[p][from] = false; R[p][to] = true; offs[p][k] = to;
    const c2 = jdOffCost_(R, P);
    if (c2 <= c || rnd() < Math.exp((c - c2) / Tmp)) {
      c = c2;
      if (c < best) { best = c; bestR = R.map(function (x) { return x.slice(); }); }
    } else { R[p][to] = false; R[p][from] = true; offs[p][k] = from; }
    Tmp = Math.max(0.5, Tmp * 0.9998);
  }
  return bestR;
}

/* ---- tahap 2: shift per hari ---- */
function jdShifts_(P, R, rnd) {
  const N = P.N, T = P.T;
  const G = [];
  for (let p = 0; p < N; p++) { const g = []; for (let t = 0; t < T; t++) g.push(R[p][t] ? (P.fixed[p][t] || 'OFF') : ''); G.push(g); }
  const midCnt = []; for (let p = 0; p < N; p++) midCnt.push(0);
  const wk = [], tot = []; for (let p = 0; p < N; p++) { wk.push({ pd: 0, sb: 0 }); tot.push({ pd: 0, sb: 0 }); }
  // hari kerja ke-berapa berturut-turut (disambung periode lalu): yang sedang kerja beruntun diprioritaskan dapat middle
  const runAt = [];
  for (let p = 0; p < N; p++) { let r = P.tail[p]; const a = []; for (let t = 0; t < T; t++) { r = R[p][t] ? 0 : r + 1; a.push(r); } runAt.push(a); }
  for (let t = 0; t < T; t++) {
    if (t % 7 === 0) wk.forEach(function (x) { x.pd = 0; x.sb = 0; });
    const W = [];
    for (let p = 0; p < N; p++) if (!R[p][t]) W.push(p);
    const w = W.length;
    let bestS = null, bestA = null;
    const total = Math.pow(3, w), opt = ['PD', 'SB', 'MD'];
    for (let code = 0; code < total; code++) {
      let x = code, pd = 0, sb = 0, mid = 0, ok = true, sc = 0;
      const a = [];
      for (let i = 0; i < w; i++) {
        const p = W[i];
        let v = opt[x % 3]; x = Math.floor(x / 3);
        const f = P.fixed[p][t];
        if (f) { if (v !== (f === 'PD' ? 'PD' : f === 'SB' ? 'SB' : 'MD')) { ok = false; break; } v = f; }
        else {
          const m = jdForced_(P, R, p, t);
          if (m === 1 && v !== 'PD') { ok = false; break; }
          if ((m & 2) && v === 'PD') { ok = false; break; }
        }
        a.push(v);
        if (v === 'PD') pd++; else if (v === 'SB') sb++; else mid++;
      }
      if (!ok || pd < 2 || sb < 2) continue;
      if (mid > 1) continue;
      if (w >= 5 && mid !== 1) sc += 200;
      for (let i = 0; i < w; i++) {
        const p = W[i], v = a[i];
        const prev = t > 0 ? G[p][t - 1] : P.last[p];
        if (v === 'PD' && prev === 'SB') sc += 8;
        if (v === 'PD') sc += 5 * Math.max(0, wk[p].pd - wk[p].sb) + 2 * Math.max(0, tot[p].pd - tot[p].sb); else if (v === 'SB') sc += 5 * Math.max(0, wk[p].sb - wk[p].pd) + 2 * Math.max(0, tot[p].sb - tot[p].pd);
        if (JD_MID[v]) {
          if (p === P.admin) sc += P.wkend[t] ? 0 : 4;
          else sc += (P.wkend[t] && P.admin >= 0 && !R[P.admin][t] ? 10 : 0) + 4 * midCnt[p] - (midCnt[p] ? 0 : 8);
          sc -= jdRunMid_(runAt[p][t]);
        }
      }
      sc += rnd() * 0.5;
      if (bestS === null || sc < bestS) { bestS = sc; bestA = a; }
    }
    if (!bestA) { // tidak ada susunan sah: isi bergiliran
      bestA = W.map(function (p, i) { return P.fixed[p][t] || (i % 2 ? 'SB' : 'PD'); });
    }
    W.forEach(function (p, i) {
      const v = bestA[i]; G[p][t] = v;
      if (v === 'PD') { wk[p].pd++; tot[p].pd++; } else if (v === 'SB') { wk[p].sb++; tot[p].sb++; }
      if (JD_MID[v]) midCnt[p]++;
    });
  }
  return G;
}

/** RA yang belum dapat middle: coba tukar shift dengan pemegang middle di hari yang sama, dipakai bila skor membaik. */
function jdBagiMiddle_(G, P) {
  let c = jdCost_(G, P);
  for (let p = 0; p < P.N; p++) {
    if (p === P.admin || G[p].some(function (x) { return JD_MID[x]; })) continue;
    for (let t = 0; t < P.T; t++) {
      const x = G[p][t];
      if (JD_REST[x] || P.fixed[p][t]) continue;
      let q = -1;
      for (let k = 0; k < P.N; k++) if (k !== p && JD_MID[G[k][t]] && !P.fixed[k][t]) q = k;
      if (q < 0) continue;
      const y = G[q][t];
      G[p][t] = y; G[q][t] = x;
      const c2 = jdCost_(G, P);
      if (c2 < c) { c = c2; break; }
      G[p][t] = x; G[q][t] = y;
    }
  }
}

/** Hasil: { shift: {nama: [kode]}, skor, catatan: [{nama, tanggal, pesan, level}] } */
function susunJadwal_(inp) {
  const P = jdPrep_(inp);
  const ulang = inp.ulang || 6, iters = inp.iters || 25000;
  const rnd = jdRng_((inp.seed || 7) * 7919 + 13);
  let best = null;
  for (let r = 0; r < ulang; r++) {
    const R = jdOffAnneal_(P, rnd, iters);
    for (let k = 0; k < 3; k++) {
      const G = jdShifts_(P, R, rnd);
      jdBagiMiddle_(G, P);
      const c = jdCost_(G, P);
      if (!best || c < best.c) best = { G: G, c: c };
    }
  }
  const G = best.G;
  // middle di weekend = MC, hari biasa = MD (kecuali dari request)
  for (let p = 0; p < P.N; p++) for (let t = 0; t < P.T; t++) {
    if (!P.fixed[p][t] && JD_MID[G[p][t]]) G[p][t] = P.wkend[t] ? 'MC' : 'MD';
  }
  const out = {};
  inp.nama.forEach(function (n, p) { out[n] = G[p]; });
  return { shift: out, skor: Math.round(best.c), catatan: jdCatatan_(P, G, inp) };
}

/** Catatan pelanggaran aturan untuk tabel jadi (dipakai juga setelah diubah manual). */
function jdCatatan_(P, G, inp) {
  const notes0 = [];
  jdCost_(G, P, notes0);
  const seen = {};
  return notes0.filter(function (x) { const k = x.p + '|' + x.t + '|' + x.msg; if (seen[k]) return false; seen[k] = 1; return true; })
    .map(function (x) { return { nama: x.p >= 0 ? inp.nama[x.p] : '', tanggal: x.t >= 0 ? inp.tanggal[x.t] : '', pesan: x.msg, level: x.lvl }; });
}
/** Ringkasan keadilan per orang: OFF weekend (kini & periode lalu), 7 hari beruntun, rangkaian terpanjang, PD/SB/middle. */
function jdAdil_(inp, shift) {
  const P = jdPrep_(inp);
  return inp.nama.map(function (n, p) {
    const g = shift[n] || [];
    let run = P.tail[p], maks = run, k7 = 0, wk = 0, pd = 0, sb = 0, mid = 0, off = 0, ct = 0;
    g.forEach(function (x, t) {
      if (JD_REST[x]) { run = 0; if (P.wkend[t]) wk++; if (x === 'OFF') off++; else ct++; return; }
      run++; if (run > maks) maks = run; if (run === 7) k7++;
      if (x === 'PD') pd++; else if (x === 'SB') sb++; else if (JD_MID[x]) mid++;
    });
    return { nama: n, sl: p === P.admin, wk: wk, wkLalu: P.wkLalu[p], tail: P.tail[p], k7: k7, maks: maks, pd: pd, sb: sb, mid: mid, off: off, ct: ct };
  });
}
function nilaiJadwal_(inp, shift) {
  const P = jdPrep_(inp);
  const G = inp.nama.map(function (n) { return shift[n].slice(); });
  return jdCatatan_(P, G, inp);
}


/* ===================== Draf jadwal otomatis ===================== */

const JD_KODE_SAH = ['PD', 'SB', 'MD', 'MC', 'OFF', 'CT', 'SC', 'NS'];

function jdTgl_(p) { const out = []; for (let d = p.start; d <= p.end; d = addDays_(d, 1)) out.push(d); return out; }
function jdDow_(iso) { const q = iso.split('-').map(Number); return new Date(Date.UTC(q[0], q[1] - 1, q[2])).getUTCDay(); }

function jdBaca_(mulai) {
  const r = read_('jadwal_draf').filter(function (x) { return String(x.periode) === mulai; })[0];
  if (!r) return null;
  let data = null;
  try { data = JSON.parse(String(r.data || '')); } catch (e) { data = null; }
  return { periode: String(r.periode), status: String(r.status), dibuat: String(r.dibuat), diubah: String(r.diubah), oleh: String(r.oleh), data: data };
}
function jdSimpan_(mulai, status, data, oleh) {
  const rows = read_('jadwal_draf');
  const i = rows.findIndex(function (x) { return String(x.periode) === mulai; });
  const rec = { periode: mulai, status: status, dibuat: i >= 0 ? rows[i].dibuat : now_(), diubah: now_(), oleh: oleh || '', data: JSON.stringify(data) };
  if (i >= 0) updateRow_('jadwal_draf', 'periode', mulai, rec); else append_('jadwal_draf', rec);
}

/** Seberapa ramai tiap hari (0 = paling sepi, 1 = paling ramai) dari median sales per hari 120 hari terakhir. */
function jdRamai_(tanggal) {
  const by = [[], [], [], [], [], [], []];
  const dari = addDays_(today_(), -120);
  ringkasan_().forEach(function (r) { if (r.tanggal >= dari && r.bruto > 0) by[jdDow_(r.tanggal)].push(r.bruto); });
  const med = by.map(function (a) { if (!a.length) return null; a.sort(function (x, y) { return x - y; }); const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; });
  const def = [1, 0.2, 0.2, 0.2, 0.5, 0.5, 0.9]; // cadangan bila data kurang (Minggu..Sabtu)
  const v = med.filter(function (x) { return x != null; });
  const mn = Math.min.apply(null, v.length ? v : [0]), mx = Math.max.apply(null, v.length ? v : [1]);
  return tanggal.map(function (t) { const m = med[jdDow_(t)]; return m == null || mx === mn ? def[jdDow_(t)] : (m - mn) / (mx - mn); });
}

/** Bahan penyusun: staf, sisa periode lalu, request yang disetujui, kunci manual. */
function jdBahan_(p, kunci) {
  const tanggal = jdTgl_(p);
  const prevJ = readJadwalPeriode_(addDays_(p.start, -1));
  if (!prevJ || !prevJ.staf.length) throw new Error('Tab jadwal periode sebelumnya tidak ditemukan, staf tidak bisa ditentukan');
  const staf = prevJ.staf.filter(function (s) { return !/^HL\b/i.test(String(s.nama).trim()); });
  const nama = staf.map(function (s) { return s.nama; });
  const prev = {};
  staf.forEach(function (s) { prev[s.nama] = s.shift.slice(-10); });
  const wkLalu = {}, wkPref = {};
  staf.forEach(function (s) {
    let n = 0, akhir = -1;
    (prevJ.tanggal || []).forEach(function (t, i) {
      const d = jdDow_(t);
      if ((d === 0 || d === 6) && JD_REST[String(s.shift[i] || '').toUpperCase()]) { n++; akhir = d; }
    });
    wkLalu[s.nama] = n;
    wkPref[s.nama] = akhir === 0 ? 6 : akhir === 6 ? 0 : -1; // Sabtu/Minggu digilir
  });
  const users = read_('users').filter(function (u) { return u.status === 'aktif'; });
  const admins = users.filter(function (u) { return u.role === 'admin'; }).map(function (u) { return resolveNamaJadwal_(u, nama); }).filter(Boolean);
  const admin = admins.length ? nama.map(normName_).indexOf(normName_(admins[0])) : -1;
  const tetap = {}, jatah = {}, req = {};
  nama.forEach(function (n) { tetap[n] = {}; jatah[n] = 4; req[n] = []; });
  // kunci manual admin dulu, lalu request (request menang bila bentrok)
  Object.keys(kunci || {}).forEach(function (n) {
    if (!tetap[n]) return;
    Object.keys(kunci[n]).forEach(function (i) { tetap[n][Number(i)] = kunci[n][i]; });
  });
  read_('request_jadwal').forEach(function (r) {
    if (r.status !== 'disetujui') return;
    const t = String(r.tanggal), i = tanggal.indexOf(t);
    if (i < 0) return;
    const u = users.filter(function (x) { return x.username === r.username; })[0] || { nama: r.nama };
    const nj = resolveNamaJadwal_(u, nama);
    const n = nama.filter(function (x) { return normName_(x) === normName_(nj); })[0];
    if (!n) return;
    tetap[n][i] = String(r.jenis).toUpperCase();
    req[n].push(i);
    if (String(r.pakai_simpanan) === 'ya' && String(r.jenis).toUpperCase() === 'OFF') jatah[n]++;
  });
  return {
    inp: { tanggal: tanggal, dow: tanggal.map(jdDow_), nama: nama, admin: admin, prev: prev, tetap: tetap, jatahOff: jatah, ramai: jdRamai_(tanggal), wkLalu: wkLalu, wkPref: wkPref },
    req: req, tabLalu: prevJ.tab
  };
}

function jdBuat_(p, oleh, alasan) {
  const lama = jdBaca_(p.start);
  const kunci = lama && lama.data ? (lama.data.kunci || {}) : {};
  const B = jdBahan_(p, kunci);
  const hasil = susunJadwal_(Object.assign({ seed: Math.floor(Math.random() * 1e6) + 1, ulang: 8, iters: 25000 }, B.inp));
  const data = {
    mulai: p.start, selesai: p.end, label: p.label, tanggal: B.inp.tanggal,
    hari: B.inp.tanggal.map(function (t) { return HARI_KODE[jdDow_(t)]; }),
    staf: B.inp.nama.map(function (n) { return { nama: n, shift: hasil.shift[n], req: B.req[n] }; }),
    kunci: kunci, catatan: hasil.catatan, adil: jdAdil_(B.inp, hasil.shift), skor: hasil.skor, dibuat: now_(), alasan: alasan || '', tabLalu: B.tabLalu
  };
  jdSimpan_(p.start, 'draf', data, oleh);
  return data;
}

/** Periode yang belum terbit (tab belum ada atau drafnya masih draf) → request disetujui masuk draf. */
function jdMasihDraf_(p) {
  const d = jdBaca_(p.start);
  if (d && d.status === 'draf') return true;
  if (d && d.status === 'terbit') return false;
  try { return !findTab_(SpreadsheetApp.openById(CFG.JADWAL_SHEET_ID), p); } catch (e) { return false; }
}

function jdTerbitkan_(p, oleh) {
  const d = jdBaca_(p.start);
  if (!d || !d.data) throw new Error('Draf periode ' + p.label + ' belum ada');
  const data = d.data;
  const ss = SpreadsheetApp.openById(CFG.JADWAL_SHEET_ID);
  let sh = findTab_(ss, p), baru = false;
  if (!sh) { sh = createTab_(ss, p); baru = true; }
  const names = sh.getRange(5, 2, Math.max(1, sh.getLastRow() - 4), 1).getDisplayValues().map(function (r) { return String(r[0]).trim(); });
  const staf = [];
  for (let i = 0; i < names.length && names[i]; i++) staf.push(names[i]);
  const cols = dayCols_(sh);
  const dayRow = sh.getRange(2, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  const colOf = {};
  cols.forEach(function (c) { colOf[Number(dayRow[c - 1])] = c; });
  const c0 = cols[0], n = cols.length;
  const hilang = [];
  data.staf.forEach(function (s) {
    const ri = staf.map(normName_).indexOf(normName_(s.nama));
    if (ri < 0) { hilang.push(s.nama); return; }
    const row = [], bg = [];
    for (let k = 0; k < n; k++) {
      const day = Number(dayRow[c0 - 1 + k]);
      const i = data.tanggal.findIndex(function (t) { return Number(t.slice(8)) === day; });
      row.push(i >= 0 ? s.shift[i] : '');
      bg.push(i >= 0 && (s.req || []).indexOf(i) >= 0 ? CFG.REQUEST_COLOR : null);
    }
    sh.getRange(5 + ri, c0, 1, n).setValues([row]).setBackgrounds([bg]);
  });
  if (hilang.length) throw new Error('Nama tidak ada di tab ' + sh.getName() + ': ' + hilang.join(', '));
  jdSimpan_(p.start, 'terbit', data, oleh);
  bumpVersion_();
  return { tab: sh.getName(), tabBaru: baru };
}

Object.assign(API, {
  /** Draf jadwal periode (default: periode berikutnya). Admin. */
  jdDraf: function (req) {
    const a = auth_(req, true);
    const cur = periodOf_(today_());
    const p = req.mulai ? periodOf_(String(req.mulai)) : periodOf_(addDays_(cur.end, 1));
    if (p.start < CFG.JADWAL_MIN_START || p.end < today_()) throw new Error('Periode ' + p.label + ' sudah lewat');
    let d = jdBaca_(p.start);
    let tabAda = false;
    try { tabAda = !!findTab_(SpreadsheetApp.openById(CFG.JADWAL_SHEET_ID), p); } catch (e) {}
    if (!d && !tabAda && req.buat) {
      withLock_(function () { jdBuat_(p, a.username, 'dibuat pertama'); });
      d = jdBaca_(p.start);
    }
    return { periode: periodInfo_(p), tabAda: tabAda, draf: d };
  },

  jdSusun: function (req) {
    const a = auth_(req, true);
    const p = periodOf_(String(req.mulai || ''));
    if (p.start < CFG.JADWAL_MIN_START || p.end < today_()) throw new Error('Periode ' + p.label + ' sudah lewat');
    const d = jdBaca_(p.start);
    if (d && d.status === 'terbit' && !req.paksa) throw new Error('Jadwal periode ini sudah terbit. Susun ulang akan mengganti jadwal yang sudah dibagikan.');
    const data = withLock_(function () { return jdBuat_(p, a.username, 'disusun ulang'); }, 60000);
    log_(a.username, 'susun jadwal', p.label + ' · skor ' + data.skor);
    return { draf: jdBaca_(p.start) };
  },

  /** Ubah satu sel draf secara manual (dikunci saat disusun ulang). kode '' = buka kunci. */
  jdUbah: function (req) {
    const a = auth_(req, true);
    const p = periodOf_(String(req.mulai || ''));
    const kode = String(req.kode || '').toUpperCase();
    if (kode && JD_KODE_SAH.indexOf(kode) < 0) throw new Error('Kode shift tidak dikenal');
    return withLock_(function () {
      const d = jdBaca_(p.start);
      if (!d || !d.data) throw new Error('Draf belum ada');
      if (d.status !== 'draf') throw new Error('Jadwal sudah terbit; ubah lewat Request atau Tukar Shift');
      const data = d.data, i = data.tanggal.indexOf(String(req.tanggal));
      const s = data.staf.filter(function (x) { return x.nama === req.nama; })[0];
      if (!s || i < 0) throw new Error('Sel tidak ditemukan');
      data.kunci = data.kunci || {};
      data.kunci[s.nama] = data.kunci[s.nama] || {};
      if (kode) { data.kunci[s.nama][i] = kode; s.shift[i] = kode; } else delete data.kunci[s.nama][i];
      const B = jdBahan_(p, data.kunci);
      const shift = {}; data.staf.forEach(function (x) { shift[x.nama] = x.shift; });
      data.catatan = nilaiJadwal_(B.inp, shift);
      data.adil = jdAdil_(B.inp, shift);
      jdSimpan_(p.start, 'draf', data, a.username);
      return { draf: jdBaca_(p.start) };
    });
  },

  jdTerbit: function (req) {
    const a = auth_(req, true);
    const p = periodOf_(String(req.mulai || ''));
    if (p.start < CFG.JADWAL_MIN_START) throw new Error('Periode ' + p.label + ' sudah ditutup');
    const w = withLock_(function () { return jdTerbitkan_(p, a.username); }, 60000);
    log_(a.username, 'terbitkan jadwal', p.label + ' → tab ' + w.tab);
    notif_('semua', 'ok', 'jadwal', 'Jadwal ' + p.label + ' sudah terbit', 'Cek shift kamu ' + tglPendek_(p.start) + ' – ' + tglPendek_(p.end) + '.', '#/jadwal');
    return w;
  },

  /** Jadwal satu periode dari sheet (untuk lihat & unduh). */
  jadwalPeriode: function (req) {
    auth_(req);
    const p = periodOf_(String(req.mulai || today_()));
    const j = readJadwalPeriode_(p.start);
    return { periode: periodInfo_(p), jadwal: j };
  }
});

/** Versi Code.gs di GitHub (cabang main), di-cache 10 menit. */
function versiGithub_() {
  return cached_('versi_github', 600, function () {
    try {
      const r = UrlFetchApp.fetch('https://raw.githubusercontent.com/alishobrun/hub-toko-2299/main/apps-script/Code.gs', { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) return { versi: null, galat: 'HTTP ' + r.getResponseCode() };
      const m = r.getContentText().match(/const KODE_VERSI = '([^']+)'/);
      return { versi: m ? m[1] : null };
    } catch (e) { return { versi: null, galat: String(e.message || e).slice(0, 60) }; }
  });
}

/* ===================== Cache DSR per bulan =====================
 * Membaca seluruh tab dsr (±14 ribu baris) butuh beberapa detik. Baris tiap bulan disimpan
 * di CacheService (dipotong per ~80 KB, 6 jam) dan langsung disiapkan ulang setiap DSR masuk,
 * jadi menu RA, Saya, Target, Laporan, Mingguan & Omni tidak perlu membaca sheet lagi. */
const DSR_CACHE_DETIK = 21600, DSR_POTONG = 80000;
var DSR_MEMO_ = {};
function dsrKunci_(bulan) { return 'dsrm_' + bulan + '_v' + (PropertiesService.getScriptProperties().getProperty('ver') || '0'); }
function bulanIni_(iso) { return iso.slice(0, 7); }
function geserBulan_(bulan, k) { const p = bulan.split('-').map(Number); let y = p[0], m = p[1] + k; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + '-' + pad_(m); }
/** Simpan baris DSR ke cache untuk bulan-bulan tertentu (null = 3 bulan terakhir dari data). */
function dsrCachePut_(all, months) {
  if (!months) {
    let mx = '';
    all.forEach(function (r) { const t = String(r.tanggal); if (t > mx) mx = t; });
    if (!mx) return;
    const b = bulanIni_(mx); months = [geserBulan_(b, -2), geserBulan_(b, -1), b];
  }
  const by = {}; months.forEach(function (m) { by[m] = []; });
  const H = TABS.dsr, NUM = NUM_COLS.dsr || [];
  const val = function (r, k) { const v = r[k]; if (v == null || v === '') return ''; if (NUM.indexOf(k) >= 0) { const n = Number(v); return isNaN(n) ? v : n; } return v instanceof Date ? v : String(v); };
  all.forEach(function (r) { const m = String(r.tanggal).slice(0, 7); if (by[m]) by[m].push(H.map(function (k) { return val(r, k); })); });
  const c = CacheService.getScriptCache();
  months.forEach(function (m) {
    const key = dsrKunci_(m), txt = JSON.stringify(by[m]), put = {};
    let n = 0;
    for (let i = 0; i < txt.length; i += DSR_POTONG) put[key + '_' + (n++)] = txt.slice(i, i + DSR_POTONG);
    put[key + '_n'] = String(n);
    try { c.putAll(put, DSR_CACHE_DETIK); } catch (e) { Logger.log('cache dsr ' + m + ': ' + e); }
    DSR_MEMO_[key] = by[m].map(function (a) { const o = {}; H.forEach(function (k, i) { o[k] = a[i]; }); return o; });
  });
}
/** Baris DSR satu bulan (yyyy-MM), dari cache bila ada. */
function dsrBulan_(bulan) {
  const key = dsrKunci_(bulan);
  if (DSR_MEMO_[key]) return DSR_MEMO_[key];
  const c = CacheService.getScriptCache();
  const n = Number(c.get(key + '_n') || 0);
  if (n > 0) {
    const keys = []; for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    const got = c.getAll(keys);
    if (keys.every(function (k) { return got[k] != null; })) {
      try {
        const H = TABS.dsr;
        const rows = JSON.parse(keys.map(function (k) { return got[k]; }).join('')).map(function (a) { const o = {}; H.forEach(function (k, i) { o[k] = a[i]; }); return o; });
        DSR_MEMO_[key] = rows;
        return rows;
      } catch (e) { /* rusak → baca ulang */ }
    }
  }
  // tidak ada di cache: baca sheet sekali, sekaligus siapkan bulan ini & 2 bulan terakhir
  const all = read_('dsr');
  const months = [bulan];
  let mx = ''; all.forEach(function (r) { const t = String(r.tanggal); if (t > mx) mx = t; });
  if (mx) { const b = bulanIni_(mx); [geserBulan_(b, -2), geserBulan_(b, -1), b].forEach(function (m) { if (months.indexOf(m) < 0) months.push(m); }); }
  dsrCachePut_(all, months);
  return DSR_MEMO_[key] || [];
}
/** Baris DSR dalam rentang tanggal (inklusif). */
function dsrRange_(dari, sampai) {
  const out = [];
  for (let m = dari.slice(0, 7); m <= sampai.slice(0, 7); m = geserBulan_(m, 1)) {
    dsrBulan_(m).forEach(function (r) { const t = String(r.tanggal); if (t >= dari && t <= sampai) out.push(r); });
  }
  return out;
}
/** Dipanggil pemicu 15 menit: pastikan cache bulan berjalan selalu siap. */
function hangatkanDsr_() {
  const b = bulanIni_(latestDate_());
  const c = CacheService.getScriptCache();
  if (!c.get(dsrKunci_(b) + '_n')) dsrBulan_(b);
}

/** Data Briefing Pagi untuk satu tanggal (kemarin). Disimpan 6 jam; batal otomatis saat DSR berubah. */
function briefingData_(kemarin) {
  return cached_('brief_' + kemarin, 21600, function () {
    const all = read_('dsr');
    const rowsK = all.filter(function (r) { return String(r.tanggal) === kemarin; });
    const h = hari_(rowsK);
    return { hari: h, kpi: kpiBriefing_(all, kemarin) };
  });
}
/** Dipanggil pemicu 15 menit: Briefing Pagi untuk hari ini sudah jadi sebelum dibuka. */
function siapkanBriefing_() {
  const jam = Number(Utilities.formatDate(new Date(), CFG.TZ, 'H'));
  if (jam < 5 || jam > 13) return;
  briefingData_(addDays_(today_(), -1));
}

/* =====================================================================
 * TAHAP 15: BAP Kas harian (closing)
 * Satu BAP per tanggal berisi 5 pos: Floating Cash + Float to Till (modal kembalian, total 3 jt),
 * Cash at Till (penjualan tunai hari itu → masuk brankas, disetor besok), Store Safe (uang yang
 * belum disetor), Petty Cash (plafon 6 jt). Dicocokkan dengan nota (RA) & POS Receivable Report (CARE).
 * Rekap otomatis ke Google Sheet "BAP Kas 2299 – Rekap" (lihat siapa saja yang punya link).
 * ===================================================================== */
const BAP_POS = ['floating', 'float_till', 'cash_till', 'safe', 'petty'];
const BAP_POS_NAMA = { floating: 'Floating Cash', float_till: 'Float to Till', cash_till: 'Cash at Till', safe: 'Store Safe', petty: 'Petty Cash' };
const BAP_ARSIP_SUMBER = '1uz0tvhTVAIZdBN_Lo44k8_Qq11dKBJC0'; // file lama "BAP KAS.xlsx"
const BAP_REKAP_NAMA = 'BAP Kas 2299 – Rekap';
const BAP_ARSIP_NAMA = 'BAP KAS 2299 – Arsip lama';
const HARI_ID_ = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function nOrNull_(v) { return v === '' || v == null ? null : Number(v); }
function jsonOr_(s, d) { try { const v = JSON.parse(String(s || '')); return v == null ? d : v; } catch (e) { return d; } }

/** Baris BAP → objek rapi (angka sebagai Number). */
function bapNorm_(r) {
  return {
    tanggal: String(r.tanggal), waktu: String(r.waktu || ''), username: String(r.username || ''), nama: String(r.nama || ''),
    floating: Number(r.floating) || 0, float_till: Number(r.float_till) || 0, cash_till: Number(r.cash_till) || 0,
    safe: Number(r.safe) || 0, petty: Number(r.petty) || 0, pecahan: r.pecahan,
    tunai_nota: nOrNull_(r.tunai_nota), modal_total: nOrNull_(r.modal_total), float_std: nOrNull_(r.float_std),
    safe_seharusnya: nOrNull_(r.safe_seharusnya), catatan: String(r.catatan || ''), sumber: String(r.sumber || ''),
    ref: String(r.ref || ''), cek: String(r.cek || ''), koreksi: r.koreksi, diubah: String(r.diubah || '')
  };
}
/** Semua data kas (dibaca sekali per permintaan). */
function kasBaca_() {
  if (kasBaca_.c) return kasBaca_.c;
  const kunci = 'kasdata_v' + (PropertiesService.getScriptProperties().getProperty('ver_kas') || '0');
  const hit = cacheAmbilBesar_(kunci);
  if (hit) { kasBaca_.c = hit; return hit; }
  const K = kasBacaSheet_();
  cacheSimpanBesar_(kunci, K, 21600);
  return K;
}
/** Simpan objek besar di CacheService: gzip + base64, dipotong per 90 rb karakter. */
function cacheSimpanBesar_(k, obj, detik) {
  try {
    const z = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(obj), 'application/json')).getBytes());
    const n = Math.ceil(z.length / 90000), m = {};
    if (n > 40) return;
    for (let i = 0; i < n; i++) m[k + '_' + i] = z.slice(i * 90000, (i + 1) * 90000);
    m[k + '_n'] = String(n);
    CacheService.getScriptCache().putAll(m, detik);
  } catch (e) { Logger.log('cache besar: ' + e); }
}
function cacheAmbilBesar_(k) {
  try {
    const c = CacheService.getScriptCache(), n = Number(c.get(k + '_n') || 0);
    if (!n) return null;
    const keys = []; for (let i = 0; i < n; i++) keys.push(k + '_' + i);
    const got = c.getAll(keys); let z = '';
    for (let i = 0; i < n; i++) { if (got[keys[i]] == null) return null; z += got[keys[i]]; }
    return JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(z), 'application/x-gzip')).getDataAsString());
  } catch (e) { return null; }
}
function kasBacaSheet_() {
  const bap = read_('bap').filter(function (r) { return /^\d{4}-\d{2}-\d{2}$/.test(String(r.tanggal)); }).map(bapNorm_)
    .sort(function (a, b) { return a.tanggal < b.tanggal ? -1 : 1; });
  const pos = {};
  read_('pos_recv').forEach(function (r) {
    pos[String(r.tanggal)] = { tunai: Number(r.tunai) || 0, nonTunai: Number(r.non_tunai) || 0, total: Number(r.total) || 0,
      bankCharge: Number(r.bank_charge) || 0, detail: jsonOr_(r.detail, {}), sumber: String(r.sumber || ''), diperbarui: String(r.diperbarui || '') };
  });
  const setoran = read_('setoran').filter(function (s) { return String(s.batal || '') !== 'ya'; }).map(function (s) {
    return { id: String(s.id), tanggal: String(s.tanggal), waktu: String(s.waktu), username: String(s.username), nama: String(s.nama),
      nominal: Number(s.nominal) || 0, cara: String(s.cara || ''), alokasi: jsonOr_(s.alokasi, {}), catatan: String(s.catatan || '') };
  });
  const petty = read_('petty_log').map(function (x) {
    return { id: String(x.id), tanggal: String(x.tanggal), waktu: String(x.waktu), username: String(x.username), nama: String(x.nama),
      jenis: String(x.jenis), nominal: Number(x.nominal) || 0, catatan: String(x.catatan || ''), status: String(x.status || '') };
  });
  const care = read_('petty_care').map(function (x) {
    return { id: Number(x.id), kode: String(x.kode || ''), waktu: String(x.waktu || ''), debit: Number(x.debit) || 0, kredit: Number(x.kredit) || 0,
      saldo: Number(x.saldo) || 0, akun: String(x.akun || ''), status: String(x.status || ''), ket: String(x.ket || ''), oleh: String(x.oleh || '') };
  }).sort(function (a, b) { return a.id - b.id; });
  const safe = read_('safe_care').map(function (x) {
    return { kode: String(x.kode), waktu: String(x.waktu || ''), debit: Number(x.debit) || 0, kredit: Number(x.kredit) || 0, saldo: Number(x.saldo) || 0,
      dari: String(x.dari || ''), akun: String(x.akun || ''), status: String(x.status || ''), jenis: String(x.jenis || ''), mesin: String(x.mesin || ''),
      alamat: String(x.alamat || ''), ket: String(x.ket || ''), tglJual: String(x.tgl_jual || ''), oleh: String(x.oleh || '') };
  }).filter(function (x) { return x.waktu; }).sort(function (a, b) { return a.waktu < b.waktu ? -1 : a.waktu > b.waktu ? 1 : (a.kode < b.kode ? -1 : 1); });
  const K0 = { bap: bap, pos: pos, setoran: setoran, petty: petty, care: care, safe: safe };
  if (safe.length) K0.setoran = safeSetoran_(K0);
  kasBaca_.c = K0;
  return K0;
}
function kasBacaUlang_() { kasBaca_.c = null; return kasBacaSheet_(); }

/** Tanggal pertama BAP yang diisi lewat Basecamp (mulai pelacakan setoran). */
function bapMulai_(K) {
  const w = K.bap.filter(function (b) { return b.sumber === 'web'; });
  return w.length ? w[0].tanggal : '';
}
/** Batas setor uang tanggal t: besoknya; bila besok Sabtu/Minggu (bank tutup) → Senin. */
function batasSetor_(t) {
  let d = addDays_(t, 1);
  const w = jdDow_(d);
  if (w === 6) d = addDays_(d, 2); else if (w === 0) d = addDays_(d, 1);
  return d;
}
/** Baca script property sekali per eksekusi (dipakai berulang saat menghitung banyak BAP). */
function propMemo_(k) { const m = propMemo_.m || (propMemo_.m = {}); if (!(k in m)) m[k] = PropertiesService.getScriptProperties().getProperty(k) || ''; return m[k]; }
/** Tanggal closing untuk waktu transaksi (lewat tengah malam s.d. jam 05 dihitung hari sebelumnya). */
function tglClosing_(w) { const t = w.slice(0, 10); return Number(w.slice(11, 13)) < 5 ? addDays_(t, -1) : t; }
/** Data Store Safe CARE sampai waktu tertentu: uang masuk per tanggal closing & saldo brankas. null bila laporan belum mencakup waktu itu. */
function safeSampai_(K, cutoff) {
  const s = K.safe;
  if (!s.length || cutoff < s[0].waktu) return null;
  const unggah = propMemo_('SAFE_UNGGAH');
  if (cutoff > unggah && cutoff > s[s.length - 1].waktu) return null;
  const masuk = {}; let saldo = 0;
  s.forEach(function (x) {
    if (x.waktu > cutoff) return;
    if (x.status !== 'Reversed' && x.debit > 0) { const d = tglClosing_(x.waktu); masuk[d] = (masuk[d] || 0) + x.debit; }
    saldo = x.saldo;
  });
  return { masuk: masuk, saldo: saldo };
}
/** Setoran dari CARE (uang keluar brankas ke bank), uang dibagi ke tanggal penjualan paling lama dulu. */
function safeSetoran_(K) {
  const sisa = {}, urut = [], out = [];
  K.safe.forEach(function (x) {
    if (x.status === 'Reversed') return;
    if (x.debit > 0) { const d = tglClosing_(x.waktu); if (sisa[d] == null) { sisa[d] = 0; urut.push(d); } sisa[d] += x.debit; }
    if (x.kredit > 0) {
      let k = x.kredit; const al = {};
      urut.forEach(function (d) { if (k <= 0 || sisa[d] <= 0) return; const a = Math.min(k, sisa[d]); sisa[d] -= a; k -= a; al[d] = a; });
      if (k > 0) al.luar = k;
      const bank = /bank/i.test(x.dari);
      out.push({ id: x.kode, tanggal: x.waktu.slice(0, 10), waktu: x.waktu, username: x.oleh, nama: x.oleh ? 'NIK ' + x.oleh : '', nominal: x.kredit,
        cara: !bank ? 'internal' : x.jenis === 'atm' ? 'atm' : x.jenis === 'brankas' ? 'brankas' : 'teller', alokasi: al, catatan: x.ket,
        tglJual: x.tglJual, mesin: [x.akun, x.mesin, x.alamat].filter(String).join(' · '), care: true });
    }
  });
  return out;
}
/** Uang Cash at Till per tanggal yang belum disetor.
 *  Dengan laporan Store Safe CARE: saldo brankas CARE dibagi ke tanggal closing terbaru (yang paling baru belum disetor).
 *  Tanpa laporan CARE: dari BAP Basecamp dikurangi setoran yang dicatat manual. */
function setoranHitung_(K) {
  const today = today_();
  if (K.safe.length) {
    const masuk = {}; K.safe.forEach(function (x) { if (x.status !== 'Reversed' && x.debit > 0) { const d = tglClosing_(x.waktu); masuk[d] = (masuk[d] || 0) + x.debit; } });
    const hari = Object.keys(masuk).sort();
    let saldo = Math.max(0, K.safe[K.safe.length - 1].saldo);
    const sisa = {}, disetor = {};
    hari.slice().reverse().forEach(function (d) { const a = Math.min(saldo, masuk[d]); sisa[d] = a; disetor[d] = masuk[d] - a; saldo -= a; });
    const belum = hari.filter(function (d) { return sisa[d] > 0; }).map(function (d) {
      const batas = batasSetor_(d);
      return { tanggal: d, cash: masuk[d], disetor: disetor[d], sisa: sisa[d], batas: batas, telat: today > batas };
    });
    return { mulai: hari[0] || '', care: true, sisa: sisa, disetor: disetor, belum: belum, total: belum.reduce(function (s, x) { return s + x.sisa; }, 0) };
  }
  const mulai = bapMulai_(K);
  const hari = K.bap.filter(function (b) { return b.sumber === 'web' && mulai && b.tanggal >= mulai && b.cash_till > 0; });
  const sisa = {}, disetor = {};
  hari.forEach(function (b) { sisa[b.tanggal] = b.cash_till; disetor[b.tanggal] = 0; });
  K.setoran.forEach(function (s) {
    Object.keys(s.alokasi).forEach(function (t) {
      if (sisa[t] == null) return;
      sisa[t] -= Number(s.alokasi[t]) || 0; disetor[t] += Number(s.alokasi[t]) || 0;
    });
  });
  const belum = hari.filter(function (b) { return sisa[b.tanggal] > 0; }).map(function (b) {
    const batas = batasSetor_(b.tanggal);
    return { tanggal: b.tanggal, cash: b.cash_till, disetor: disetor[b.tanggal], sisa: sisa[b.tanggal], batas: batas, telat: today > batas };
  });
  return { mulai: mulai, sisa: sisa, disetor: disetor, belum: belum, total: belum.reduce(function (s, x) { return s + x.sisa; }, 0) };
}
/** Isi Store Safe yang seharusnya saat closing tanggal t (di luar Cash at Till hari itu).
 *  Pakai saldo brankas CARE sampai waktu BAP; tanpa CARE pakai hitungan Basecamp. */
function safeSeharusnya_(K, t, waktu) {
  if (K.safe.length) {
    const ss = safeSampai_(K, waktu || t + ' 23:59:59');
    if (!ss) return null;
    return Math.max(0, ss.saldo - (ss.masuk[t] || 0));
  }
  const S = setoranHitung_(K);
  if (!S.mulai || S.mulai >= t) return null;
  return Object.keys(S.sisa).filter(function (d) { return d < t; }).reduce(function (s, d) { return s + Math.max(0, S.sisa[d]); }, 0);
}
/** Saldo petty cash di CARE pada waktu tertentu ('yyyy-MM-dd HH:mm:ss'). null bila belum ada data yang mencakup waktu itu. */
function saldoCare_(K, waktu) {
  const c = K.care;
  if (!c.length || !waktu || waktu < c[0].waktu) return null;
  const unggah = propMemo_('CARE_UNGGAH');
  if (waktu > unggah && waktu > c[c.length - 1].waktu) return null; // laporan diunggah sebelum waktu itu: transaksi sesudahnya belum terlihat
  let lo = 0, hi = c.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m].waktu <= waktu) lo = m; else hi = m - 1; }
  return { saldo: c[lo].saldo, waktu: c[lo].waktu };
}
/** Ringkasan buku petty cash CARE untuk halaman Petty Cash. */
function careStatus_(K, bulan) {
  const c = K.care, p = PropertiesService.getScriptProperties();
  const last = c[c.length - 1] || null;
  const bulanAda = {};
  c.forEach(function (x) { bulanAda[x.waktu.slice(0, 7)] = 1; });
  bulan = /^\d{4}-\d{2}$/.test(String(bulan || '')) ? String(bulan) : (last ? last.waktu.slice(0, 7) : today_().slice(0, 7));
  const lalu = geserBulan_(bulan, -1);
  const kat = {};
  const isRegional = function (x) { return /KAS REGIONAL/i.test(x.akun); };
  const isOpname = function (x) { return /SELISIH CASH OPNAME/i.test(x.akun); };
  c.forEach(function (x) {
    const b = x.waktu.slice(0, 7);
    if ((b !== bulan && b !== lalu) || isRegional(x) || isOpname(x)) return;
    const k = kat[x.akun] || (kat[x.akun] = { akun: x.akun, ini: 0, lalu: 0, n: 0 });
    const v = x.kredit - x.debit; // pembalikan (reversal) otomatis saling meniadakan
    if (b === bulan) { k.ini += v; if (x.kredit && x.status !== 'Reversed') k.n++; } else k.lalu += v;
  });
  const kategori = Object.keys(kat).map(function (k) { return kat[k]; }).filter(function (k) { return Math.round(k.ini) || Math.round(k.lalu); })
    .sort(function (a, b) { return b.ini - a.ini; });
  const ganti = c.filter(function (x) { return isRegional(x) && x.debit > 0 && x.status !== 'Reversed'; })
    .map(function (x) { return { waktu: x.waktu, nominal: x.debit, ket: x.ket, saldo: x.saldo }; }).reverse();
  const lastBap = K.bap.filter(function (b) { return b.petty > 0; }).pop();
  let cek = null;
  if (lastBap) { const sc = saldoCare_(K, lastBap.waktu || lastBap.tanggal + ' 23:59:59'); cek = { tanggal: lastBap.tanggal, petty: lastBap.petty, care: sc ? sc.saldo : null, selisih: sc ? lastBap.petty - sc.saldo : null }; }
  const trx = c.filter(function (x) { return x.waktu.slice(0, 7) === bulan; }).reverse();
  return { saldo: last ? last.saldo : null, waktu: last ? last.waktu : null, unggah: p.getProperty('CARE_UNGGAH') || '', bulan: bulan,
    bulanTersedia: Object.keys(bulanAda).sort().reverse(), kategori: kategori,
    totalIni: kategori.reduce(function (s, k) { return s + k.ini; }, 0), totalLalu: kategori.reduce(function (s, k) { return s + k.lalu; }, 0),
    penggantian: ganti.slice(0, 12), bap: cek, trx: trx };
}
/** Baca laporan PettyCash.xlsx dari CARE → baris transaksi. */
function pettyParse_(aoa) {
  const norm = function (x) { return String(x == null ? '' : x).trim().toLowerCase().replace(/\s+/g, ' '); };
  const num = function (x) { if (x == null || x === '') return 0; if (typeof x === 'number') return x; const v = Number(String(x).replace(/,/g, '').trim()); return isNaN(v) ? 0 : v; };
  let hi = -1;
  for (let i = 0; i < Math.min(aoa.length, 20); i++) { const r = (aoa[i] || []).map(norm); if (r.indexOf('id code') >= 0 && r.indexOf('balance') >= 0) { hi = i; break; } }
  if (hi < 0) throw new Error('Ini bukan laporan Petty Cash CARE (kolom "ID Code" dan "Balance" tidak ditemukan)');
  const h = aoa[hi].map(norm), ix = function (n) { return h.indexOf(n); };
  const I = { id: ix('id'), kode: ix('id code'), lok: ix('location code'), debit: ix('debit'), kredit: ix('credit'), saldo: ix('balance'),
    akun: ix('cost item/gl account'), status: ix('status'), ket: ix('remarks'), oleh: ix('created by'), waktu: ix('created at'), diubah: ix('updated at') };
  if (I.id < 0 || I.waktu < 0) throw new Error('Kolom "ID" atau "Created At" tidak ditemukan');
  const out = [];
  for (let k = hi + 1; k < aoa.length; k++) {
    const r = aoa[k] || [];
    const id = num(r[I.id]); if (!id) continue;
    const lok = I.lok >= 0 ? String(r[I.lok] == null ? '' : r[I.lok]).trim() : CFG.STORE;
    if (lok && lok !== CFG.STORE) throw new Error('Laporan berisi toko ' + lok + ', bukan ' + CFG.STORE);
    const w = String(r[I.waktu] == null ? '' : r[I.waktu]).trim().replace('T', ' ').slice(0, 19);
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(w)) continue;
    const t = function (i) { return i >= 0 && r[i] != null ? String(r[i]).trim() : ''; };
    out.push({ id: id, kode: t(I.kode), waktu: w.length === 16 ? w + ':00' : w, debit: num(r[I.debit]), kredit: num(r[I.kredit]), saldo: num(r[I.saldo]),
      akun: t(I.akun), status: t(I.status), ket: t(I.ket).slice(0, 200), oleh: t(I.oleh), diubah: t(I.diubah).slice(0, 19) });
  }
  if (!out.length) throw new Error('Laporan tidak berisi transaksi');
  return out;
}

/** Baca laporan StoreSafe.xlsx dari CARE. Catatan: di file CARE urutan kolom Created At/Updated By tertukar,
 *  jadi waktu dicari dari isi sel (format tanggal-jam), bukan dari judul kolom. */
/* ---------- Serah terima setoran (dari laporan Store Safe CARE) ---------- */
/** Satu baris per setoran ke bank di CARE: PV = kode SSC, penyetor = NIK pembuat transaksi (= username Basecamp).
 *  Setoran RA perlu "Mengetahui (SL)"; setoran oleh SL/admin cukup info. Transaksi reverse tidak ikut. */
const SERAH_MULAI = '2026-11-01'; // setoran sebelum tanggal ini dianggap arsip (tidak perlu Mengetahui SL)
function serahData_(K) {
  const U = {}; read_('users').forEach(function (u) { U[String(u.username)] = u; });
  const T = {}; read_('serah_terima').forEach(function (r) { T[String(r.kode)] = r; });
  const balik = function (x) { return /X$/i.test(String(x.kode)) || /revers/i.test(String(x.ket)); };
  const masuk = {};
  K.safe.forEach(function (x) { if (x.status !== 'Reversed' && !balik(x) && x.debit > 0) { const d = tglClosing_(x.waktu); masuk[d] = (masuk[d] || 0) + x.debit; } });
  const rows = [];
  K.safe.forEach(function (x) {
    if (!(x.kredit > 0) || x.status === 'Reversed' || balik(x) || !/bank/i.test(x.dari)) return;
    let tj = x.tglJual || '';
    if (!tj) { const m = String(x.ket).match(/(\d{2})\/(\d{2})\/(\d{4})/); if (m) tj = m[3] + '-' + m[2] + '-' + m[1]; }
    // penyetor = yang menandatangani di Basecamp ("Saya yang setor") / dipilih admin / dari sheet lama — BUKAN NIK penginput CARE
    const t = T[String(x.kode)] || {}, nik = String(t.penyetor_user || ''), u = nik ? U[nik] : null;
    const adaPenyetor = !!(u || t.penyetor_nama);
    const pihak = String(t.pihak || '') || (u ? (u.role === 'admin' ? 'SL' : 'RA') : 'RA');
    rows.push({ kode: x.kode, waktu: x.waktu, tanggal: x.waktu.slice(0, 10), tglJual: tj, sisa: /SISA/i.test(x.ket), nominal: x.kredit,
      bank: [x.akun, x.jenis === 'atm' ? 'ATM' : x.jenis === 'brankas' ? 'dari brankas' : 'teller'].filter(String).join(' · '),
      username: nik, nama: t.penyetor_nama || (u ? u.nama : ''), pihak: adaPenyetor ? pihak : '', ket: x.ket, ttd: String(t.ttd_waktu || ''),
      tahu: t.tahu_user ? { username: String(t.tahu_user), nama: String(t.tahu_nama), waktu: String(t.tahu_waktu) } : null,
      nik: String(x.oleh || ''), penginput: U[String(x.oleh)] ? String(U[String(x.oleh)].nama) : 'NIK ' + String(x.oleh || '?'),
      status: !adaPenyetor ? (x.waktu.slice(0, 10) < SERAH_MULAI ? 'arsip' : 'ttd') : pihak === 'SL' ? 'info' : t.tahu_user ? 'diketahui' : x.waktu.slice(0, 10) < SERAH_MULAI ? 'arsip' : 'menunggu' });
  });
  const jual = {};
  rows.forEach(function (r) { if (!r.tglJual) return; const o = jual[r.tglJual] || (jual[r.tglJual] = { tanggal: r.tglJual, closing: masuk[r.tglJual] || 0, setor: 0, n: 0 }); o.setor += r.nominal; o.n++; });
  Object.keys(jual).forEach(function (d) { jual[d].sisa = Math.max(0, jual[d].closing - jual[d].setor); });
  return { rows: rows, jual: jual };
}
Object.assign(API, {
  serahList: function (req) {
    const u = auth_(req);
    const K = kasBaca_(), D = serahData_(K);
    const bulanAda = {}; D.rows.forEach(function (r) { bulanAda[r.tanggal.slice(0, 7)] = 1; });
    const daftar = Object.keys(bulanAda).sort().reverse();
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : (daftar[0] || today_().slice(0, 7));
    const rows = D.rows.filter(function (r) { return r.tanggal.slice(0, 7) === bulan; }).reverse();
    const jual = {}; rows.forEach(function (r) { if (r.tglJual && D.jual[r.tglJual]) jual[r.tglJual] = D.jual[r.tglJual]; });
    const last = K.safe[K.safe.length - 1];
    const users = u.role === 'admin' ? read_('users').filter(function (x) { return String(x.status) === 'aktif'; }).map(function (x) { return { username: String(x.username), nama: String(x.nama) }; }) : [];
    return { bulan: bulan, bulanAda: daftar, rows: rows, jual: jual, menunggu: D.rows.filter(function (r) { return r.status === 'menunggu' || r.status === 'ttd'; }).length,
      sampai: last ? last.waktu : null, bisaTahu: u.role === 'admin', users: users, tautan: bapTautan_(), sheet: serahTautan_() };
  },
  /** SL / admin: "Mengetahui" setoran RA (batal = true untuk membatalkan). */
  serahTahu: function (req) {
    const a = auth_(req, true);
    const kodes = (Array.isArray(req.kode) ? req.kode : [req.kode]).map(String).filter(Boolean).slice(0, 60);
    if (!kodes.length) throw new Error('Pilih setoran');
    withLock_(function () {
      const all = read_('serah_terima'), idx = {};
      all.forEach(function (r, i) { idx[String(r.kode)] = i; });
      kodes.forEach(function (k) {
        const v = req.batal ? { tahu_user: '', tahu_nama: '', tahu_waktu: '' } : { tahu_user: a.username, tahu_nama: a.nama, tahu_waktu: now_() };
        const o = Object.assign(idx[k] != null ? all[idx[k]] : { kode: k }, v, { diubah: now_(), oleh: a.username });
        if (idx[k] != null) all[idx[k]] = o; else all.push(o);
      });
      writeAll_('serah_terima', all);
      log_(a.username, req.batal ? 'batal mengetahui setoran' : 'mengetahui setoran', kodes.join(', ').slice(0, 200));
    });
    rekapAman_([], true);
    return true;
  },
  /** Penyetor menandatangani: "Saya yang setor" (siapa saja yang login; admin boleh memilih nama orang lain). */
  serahSaya: function (req) {
    const u = auth_(req), k = String(req.kode || '');
    let target = u;
    if (req.username && String(req.username) !== u.username) {
      if (u.role !== 'admin') throw new Error('Hanya admin yang bisa memilih penyetor lain');
      target = read_('users').filter(function (x) { return String(x.username) === String(req.username); })[0];
      if (!target) throw new Error('Akun tidak ditemukan');
    }
    if (!k) throw new Error('Pilih setoran');
    withLock_(function () {
      const all = read_('serah_terima'); let o = all.filter(function (r) { return String(r.kode) === k; })[0];
      if (!o) { o = { kode: k }; all.push(o); }
      if (o.penyetor_user && String(o.penyetor_user) !== String(target.username) && u.role !== 'admin') throw new Error('Setoran ini sudah ditandatangani ' + o.penyetor_nama);
      if (req.hapus) { if (u.role !== 'admin') throw new Error('Hanya admin'); o.penyetor_user = ''; o.penyetor_nama = ''; o.pihak = ''; o.ttd_waktu = ''; }
      else { o.penyetor_user = String(target.username); o.penyetor_nama = String(target.nama); o.pihak = String(target.role) === 'admin' ? 'SL' : 'RA'; o.ttd_waktu = now_(); }
      o.diubah = now_(); o.oleh = u.username;
      writeAll_('serah_terima', all);
      log_(u.username, 'tanda tangan setoran', k + ' · ' + (req.hapus ? 'dihapus' : target.nama));
    });
    rekapAman_([], true);
    return true;
  }
});

function safeParse_(aoa) {
  const norm = function (x) { return String(x == null ? '' : x).trim().toLowerCase().replace(/\s+/g, ' '); };
  const num = function (x) { if (x == null || x === '') return 0; if (typeof x === 'number') return x; const v = Number(String(x).replace(/,/g, '').trim()); return isNaN(v) ? 0 : v; };
  let hi = -1;
  for (let i = 0; i < Math.min(aoa.length, 20); i++) { const r = (aoa[i] || []).map(norm); if (r.indexOf('id code') >= 0 && r.indexOf('balance') >= 0 && r.indexOf('deposit type') >= 0) { hi = i; break; } }
  if (hi < 0) throw new Error('Ini bukan laporan Store Safe CARE (kolom "ID Code", "Balance" dan "Deposit Type" tidak ditemukan)');
  const h = aoa[hi].map(norm), ix = function (n) { return h.indexOf(n); };
  const I = { kode: ix('id code'), lok: ix('location code'), debit: ix('debit'), kredit: ix('credit'), saldo: ix('balance'), dari: ix('from to'),
    akun: ix('cost item/gl account'), status: ix('status'), jenis: ix('deposit type'), mesin: ix('atm machine'), alamat: ix('atm address'),
    ket: ix('remarks'), tgl: ix('sales date'), oleh: ix('created by') };
  const out = [];
  for (let k = hi + 1; k < aoa.length; k++) {
    const r = aoa[k] || [];
    const kode = String(r[I.kode] == null ? '' : r[I.kode]).trim(); if (!kode) continue;
    const lok = I.lok >= 0 ? String(r[I.lok] == null ? '' : r[I.lok]).trim() : CFG.STORE;
    if (lok && lok !== CFG.STORE) throw new Error('Laporan berisi toko ' + lok + ', bukan ' + CFG.STORE);
    const waktu = [];
    for (let j = Math.max(0, I.oleh); j < r.length; j++) { const v = String(r[j] == null ? '' : r[j]).trim().replace('T', ' '); if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(v)) waktu.push(v.length === 16 ? v + ':00' : v.slice(0, 19)); }
    if (!waktu.length) continue;
    const t = function (i) { return i >= 0 && r[i] != null ? String(r[i]).trim() : ''; };
    const tg = t(I.tgl).match(/^(\d{4}-\d{2}-\d{2})/);
    out.push({ kode: kode, waktu: waktu[0], debit: num(r[I.debit]), kredit: num(r[I.kredit]), saldo: num(r[I.saldo]), dari: t(I.dari), akun: t(I.akun),
      status: t(I.status), jenis: t(I.jenis).toLowerCase(), mesin: t(I.mesin), alamat: t(I.alamat).slice(0, 120), ket: t(I.ket).slice(0, 200),
      tgl_jual: tg ? tg[1] : '', oleh: t(I.oleh), diubah: waktu[1] || '' });
  }
  if (!out.length) throw new Error('Laporan tidak berisi transaksi');
  return out;
}

/** BAP untuk web: angka + selisih lengkap. */
function bapOut_(b, K, S) {
  const p = K.pos[b.tanggal] || null;
  const modal = b.floating + b.float_till;
  const out = {
    tanggal: b.tanggal, waktu: b.waktu, username: b.username, nama: b.nama, sumber: b.sumber, ref: b.ref, cek: b.cek,
    floating: b.floating, floatTill: b.float_till, cashTill: b.cash_till, safe: b.safe, petty: b.petty,
    pecahan: jsonOr_(b.pecahan, {}), tunaiNota: b.tunai_nota, modalTotal: b.modal_total, floatStd: b.float_std,
    safeSeharusnya: b.safe_seharusnya, catatan: b.catatan, koreksi: jsonOr_(b.koreksi, []), diubah: b.diubah,
    selisihModal: b.modal_total == null ? null : modal - b.modal_total,
    selisihNota: b.tunai_nota == null ? null : b.cash_till - b.tunai_nota,
    tunaiPos: p ? p.tunai : null, selisihPos: p ? b.cash_till - p.tunai : null,
    selisihSafe: b.safe_seharusnya == null ? null : b.safe - b.safe_seharusnya,
    tambahTill: b.float_std == null ? 0 : b.float_till - b.float_std
  };
  if (K.safe.length && b.tanggal >= tglClosing_(K.safe[0].waktu)) {
    const cut = b.waktu || b.tanggal + ' 23:59:59';
    const ssEnd = safeSampai_(K, b.tanggal + ' 23:59:59') || safeSampai_(K, cut);
    if (ssEnd) {
      out.cashCare = ssEnd.masuk[b.tanggal] || 0;
      out.selisihCare = b.cash_till - out.cashCare;
      if (Math.abs(out.selisihCare) > 1000) {
        const all = safeSampai_(K, K.safe[K.safe.length - 1].waktu);
        [-1, 1].forEach(function (k) { const d = addDays_(b.tanggal, k), m = all && all.masuk[d]; if (!out.cekCare && m && Math.abs(m - b.cash_till) <= 1000) out.cekCare = 'Cash at Till BAP ini cocok dengan closing CARE ' + tglPendek_(d) + ' — kemungkinan tanggal BAP salah'; });
      }
    }
    const sh = safeSeharusnya_(K, b.tanggal, cut);
    if (sh != null) { out.safeSeharusnya = sh; out.selisihSafe = b.safe - sh; }
  }
  const sc = saldoCare_(K, b.waktu || b.tanggal + ' 23:59:59');
  out.pettyCare = sc ? sc.saldo : null;
  out.selisihPetty = sc && b.petty ? b.petty - sc.saldo : null;
  if (S && S.sisa[b.tanggal] != null) { out.disetor = S.disetor[b.tanggal]; out.sisaSetor = Math.max(0, S.sisa[b.tanggal]); }
  return out;
}
function tglBap_(req, u) {
  const now = new Date(), today = today_();
  const dflt = Number(Utilities.formatDate(now, CFG.TZ, 'H')) < 5 ? addDays_(today, -1) : today;
  const t = /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : dflt;
  if (t > today) throw new Error('Tanggal BAP tidak boleh setelah hari ini');
  if (u.role !== 'admin' && t < addDays_(today, -1)) throw new Error('BAP hanya bisa diisi untuk hari ini atau kemarin. Minta admin untuk tanggal lain.');
  return t;
}
/** Hitung total per pos dari jumlah lembar. */
function bapHitung_(req) {
  const pec = req.pecahan || {}, clean = {}, tot = {};
  BAP_POS.forEach(function (pos) {
    const c = pec[pos] || {}, o = {}; let s = 0;
    PECAHAN.forEach(function (p) {
      const n = Number(c[p] || 0);
      if (!isFinite(n) || n < 0 || Math.floor(n) !== n || n > 100000) throw new Error('Jumlah lembar ' + BAP_POS_NAMA[pos] + ' pecahan ' + rupiah_(p) + ' tidak valid');
      if (n) o[p] = n; s += n * p;
    });
    clean[pos] = o; tot[pos] = s;
  });
  // rincian tambahan (tidak memengaruhi total): isi laci saat closing & tukar dengan Floating
  const lembar = function (c) {
    const o = {}; c = c || {};
    PECAHAN.forEach(function (p) { const n = Number(c[p] || 0); if (isFinite(n) && n > 0 && Math.floor(n) === n && n <= 100000) o[p] = n; });
    return o;
  };
  if (pec.laci && typeof pec.laci === 'object') {
    clean.laci = lembar(pec.laci);
    const tk = pec.tukar || {};
    clean.tukar = { dari: lembar(tk.dari), ke: lembar(tk.ke), balik: lembar(tk.balik) };
  }
  if (!tot.floating) throw new Error('Floating Cash belum dihitung');
  if (!tot.float_till) throw new Error('Float to Till belum dihitung');
  const nota = req.tunaiNota;
  if (nota === '' || nota == null || !isFinite(Number(nota)) || Number(nota) < 0) throw new Error('Isi penjualan tunai dari nota (isi 0 bila tidak ada penjualan tunai)');
  return { pecahan: clean, tot: tot, nota: Math.round(Number(nota)) };
}

Object.assign(API, {
  /** Data untuk form BAP (tanggal, standar, isian kemarin, status setoran & petty). */
  bapForm: function (req) {
    const u = auth_(req);
    const t = tglBap_(req, u);
    const K = kasBaca_(), set = settings_(), S = setoranHitung_(K);
    const ini = K.bap.filter(function (b) { return b.tanggal === t; })[0] || null;
    const lalu = K.bap.filter(function (b) { return b.tanggal < t && b.sumber === 'web'; }).pop() ||
      K.bap.filter(function (b) { return b.tanggal < t; }).pop() || null;
    const cash = K.bap.filter(function (b) { return b.tanggal < t && b.cash_till > 0; }).slice(-30).map(function (b) { return b.cash_till; });
    return {
      tanggal: t, today: today_(),
      set: { modal_total: set.modal_total, modal_till: set.modal_till,
        komposisi: PECAHAN.reduce(function (o, p) { const n = Number(set['ftt_' + p]) || 0; if (n) o[p] = n; return o; }, {}) },
      sudah: ini ? bapOut_(ini, K, S) : null,
      lalu: lalu ? { tanggal: lalu.tanggal, pecahan: jsonOr_(lalu.pecahan, {}), floating: lalu.floating, float_till: lalu.float_till, safe: lalu.safe, petty: lalu.petty } : null,
      rataCash: cash.length ? Math.round(cash.reduce(function (s, x) { return s + x; }, 0) / cash.length) : 0,
      safeSeharusnya: safeSeharusnya_(K, t, t === today_() ? now_() : t + ' 23:59:59'),
      cashCare: (function () { const ss = K.safe.length ? safeSampai_(K, t === today_() ? now_() : t + ' 23:59:59') : null; return ss && ss.masuk[t] != null ? ss.masuk[t] : null; })(),
      safeAda: K.safe.length > 0, safeSampai: K.safe.length ? K.safe[K.safe.length - 1].waktu : null,
      belumSetor: S.belum, pos: K.pos[t] || null, mulai: S.mulai,
      care: (function () { const w = t === today_() ? now_() : t + ' 23:59:59', sc = saldoCare_(K, w), c = K.care[K.care.length - 1]; return { saldo: sc ? sc.saldo : null, sampai: c ? c.waktu : null, unggah: PropertiesService.getScriptProperties().getProperty('CARE_UNGGAH') || '' }; })()
    };
  },

  bapSave: function (req) {
    const u = auth_(req);
    const t = tglBap_(req, u);
    const h = bapHitung_(req), set = settings_();
    const catatan = String(req.catatan || '').trim().slice(0, 400);
    let rec;
    withLock_(function () {
      const K = kasBacaUlang_();
      const ada = K.bap.filter(function (b) { return b.tanggal === t; })[0];
      if (ada) throw new Error('BAP ' + tglPendek_(t) + ' sudah disimpan oleh ' + (ada.nama || 'BAP lama') + '. Kalau ada yang salah, minta admin mengoreksi.');
      const sh = safeSeharusnya_(K, t, now_());
      const sModal = h.tot.floating + h.tot.float_till - Number(set.modal_total);
      const sNota = h.tot.cash_till - h.nota;
      const tambah = h.tot.float_till !== Number(set.modal_till);
      const sSafe = sh == null ? 0 : h.tot.safe - sh;
      if ((sModal || sNota || tambah || sSafe) && !catatan) throw new Error(tambah && !sModal && !sNota && !sSafe ? 'Float to Till bukan ' + rupiah_(set.modal_till) + ', tulis keterangannya di catatan' : 'Ada selisih, tulis penjelasannya di catatan');
      rec = { tanggal: t, waktu: now_(), username: u.username, nama: u.nama,
        floating: h.tot.floating, float_till: h.tot.float_till, cash_till: h.tot.cash_till, safe: h.tot.safe, petty: h.tot.petty,
        pecahan: JSON.stringify(h.pecahan), tunai_nota: h.nota, modal_total: Number(set.modal_total), float_std: Number(set.modal_till),
        safe_seharusnya: sh == null ? '' : sh, catatan: catatan, sumber: 'web', ref: '', cek: '', koreksi: '', diubah: '' };
      append_('bap', rec);
      log_(u.username, 'BAP kas', t + ': cash ' + h.tot.cash_till + ', nota ' + h.nota + (sModal ? ', selisih modal ' + sModal : '') + (sNota ? ', selisih nota ' + sNota : ''));
      const pesan = [];
      if (sModal) pesan.push('modal ' + (sModal > 0 ? '+' : '−') + rupiah_(Math.abs(sModal)));
      if (sNota) pesan.push('Cash at Till vs nota ' + (sNota > 0 ? '+' : '−') + rupiah_(Math.abs(sNota)));
      if (sSafe) pesan.push('Store Safe ' + (sSafe > 0 ? '+' : '−') + rupiah_(Math.abs(sSafe)));
      const scP = saldoCare_(K, rec.waktu), sPetty = scP ? h.tot.petty - scP.saldo : 0;
      if (Math.abs(sPetty) >= 1000) pesan.push('Petty Cash vs CARE ' + (sPetty > 0 ? '+' : '−') + rupiah_(Math.abs(sPetty)));
      if (pesan.length) notif_('admin', 'cek', 'kas', 'Selisih BAP ' + tglPendek_(t) + ': ' + pesan.join(', '), u.nama + (catatan ? ' · ' + catatan : ''), '#/kas-rekap?bulan=' + t.slice(0, 7));
      else if (u.role !== 'admin') notif_('admin', 'info', 'kas', 'BAP ' + tglPendek_(t) + ' diisi ' + u.nama, 'Semua pas · Cash at Till Rp' + rupiah_(h.tot.cash_till), '#/kas-rekap?bulan=' + t.slice(0, 7));
    });
    rekapAman_([t.slice(0, 7)]);
    const K2 = kasBacaUlang_();
    return bapOut_(K2.bap.filter(function (b) { return b.tanggal === t; })[0], K2, setoranHitung_(K2));
  },

  /** Admin: koreksi BAP yang sudah tersimpan (jejak perubahan disimpan). */
  bapKoreksi: function (req) {
    const a = auth_(req, true);
    const t = String(req.tanggal || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new Error('Tanggal tidak valid');
    const alasan = String(req.alasan || '').trim().slice(0, 300);
    if (!alasan) throw new Error('Tulis alasan koreksi');
    const h = bapHitung_(req);
    withLock_(function () {
      const rows = read_('bap');
      const i = rows.findIndex(function (r) { return String(r.tanggal) === t; });
      if (i < 0) throw new Error('BAP ' + tglPendek_(t) + ' belum ada');
      const r = rows[i];
      const log = jsonOr_(r.koreksi, []);
      log.push({ waktu: now_(), oleh: a.nama, alasan: alasan, lama: { floating: Number(r.floating) || 0, float_till: Number(r.float_till) || 0,
        cash_till: Number(r.cash_till) || 0, safe: Number(r.safe) || 0, petty: Number(r.petty) || 0, tunai_nota: r.tunai_nota === '' ? null : Number(r.tunai_nota), catatan: String(r.catatan || '') } });
      const patch = { floating: h.tot.floating, float_till: h.tot.float_till, cash_till: h.tot.cash_till, safe: h.tot.safe, petty: h.tot.petty,
        pecahan: JSON.stringify(h.pecahan), tunai_nota: h.nota, koreksi: JSON.stringify(log), diubah: now_() };
      if (req.catatan != null) patch.catatan = String(req.catatan).trim().slice(0, 400);
      if (String(r.modal_total) === '') { const set = settings_(); patch.modal_total = Number(set.modal_total); patch.float_std = Number(set.modal_till); }
      Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
      const s = sh_('bap'), hd = TABS.bap;
      s.getRange(i + 2, 1, 1, hd.length).setValues([hd.map(function (k) { return r[k] == null ? '' : r[k]; })]);
      invalidateReadCache_('bap');
      log_(a.username, 'koreksi BAP', t + ': ' + alasan);
    });
    rekapAman_([t.slice(0, 7)]);
    const K = kasBacaUlang_();
    return bapOut_(K.bap.filter(function (b) { return b.tanggal === t; })[0], K, setoranHitung_(K));
  },

  /** Rekap BAP per bulan. */
  bapList: function (req) {
    auth_(req);
    const K = kasBaca_(), S = setoranHitung_(K);
    const bulanAda = {};
    K.bap.forEach(function (b) { bulanAda[b.tanggal.slice(0, 7)] = 1; });
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : today_().slice(0, 7);
    const list = K.bap.filter(function (b) { return b.tanggal.slice(0, 7) === bulan; }).map(function (b) { return bapOut_(b, K, S); }).reverse();
    const setor = K.setoran.filter(function (s) { return s.tanggal.slice(0, 7) === bulan; }).reverse();
    const posBulan = Object.keys(K.pos).filter(function (t) { return t.slice(0, 7) === bulan; }).sort().reverse().map(function (t) { return Object.assign({ tanggal: t }, K.pos[t]); });
    const p = PropertiesService.getScriptProperties();
    return { bulan: bulan, bulanTersedia: Object.keys(bulanAda).sort().reverse(), list: list, setoran: setor, pos: posBulan,
      belumSetor: S.belum, totalBelum: S.total, tautan: bapTautan_(), gid: list.some(function (b) { return b.ref; }) ? jsonOr_(p.getProperty('BAP_ARSIP_GID'), {}) : {} };
  },

  /** Ringkas untuk kartu Beranda. */
  kasStatus: function (req) {
    const u = auth_(req);
    return kasRingkas_(u);
  },

  setoranSave: function (req) {
    const u = auth_(req);
    const nominal = Math.round(Number(req.nominal));
    if (!isFinite(nominal) || nominal <= 0) throw new Error('Nominal setoran tidak valid');
    const cara = req.cara === 'atm' ? 'atm' : 'teller';
    const t = /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : today_();
    if (t > today_()) throw new Error('Tanggal setor tidak boleh setelah hari ini');
    const catatan = String(req.catatan || '').trim().slice(0, 300);
    let rec, bulan = {};
    withLock_(function () {
      const K = kasBacaUlang_(), S = setoranHitung_(K);
      let sisa = nominal; const al = {};
      S.belum.forEach(function (b) {
        if (sisa <= 0) return;
        const x = Math.min(sisa, b.sisa); al[b.tanggal] = x; sisa -= x; bulan[b.tanggal.slice(0, 7)] = 1;
      });
      if (sisa > 0) {
        if (!catatan) throw new Error('Nominal melebihi uang yang tercatat belum disetor (Rp ' + rupiah_(S.total) + '). Tulis keterangannya di catatan.');
        al.luar = sisa;
      }
      rec = { id: Utilities.formatDate(new Date(), CFG.TZ, 'yyyyMMdd-HHmmss') + '-' + u.username, tanggal: t, waktu: now_(), username: u.username, nama: u.nama,
        nominal: nominal, cara: cara, alokasi: JSON.stringify(al), catatan: catatan, batal: '' };
      append_('setoran', rec);
      log_(u.username, 'setoran bank', t + ' Rp' + rupiah_(nominal) + ' (' + cara + ')');
      if (u.role !== 'admin') notif_('admin', 'info', 'kas', 'Setoran Rp' + rupiah_(nominal) + ' (' + (cara === 'atm' ? 'ATM' : 'teller') + ')', u.nama + ' · uang ' + Object.keys(al).filter(function (k) { return k !== 'luar'; }).map(tglPendek_).join(', '), '#/kas-setor');
    });
    bulan[t.slice(0, 7)] = 1;
    rekapAman_(Object.keys(bulan), true);
    return kasRingkas_(u, true);
  },

  setoranList: function (req) {
    auth_(req);
    const K = kasBaca_(), S = setoranHitung_(K);
    const last = K.safe[K.safe.length - 1];
    return { belum: S.belum, total: S.total, mulai: S.mulai, care: !!S.care, saldo: last ? last.saldo : null, sampai: last ? last.waktu : null,
      unggah: PropertiesService.getScriptProperties().getProperty('SAFE_UNGGAH') || '', list: K.setoran.slice(-60).reverse(), tautan: bapTautan_() };
  },

  /** Admin: batalkan setoran yang salah catat (baris tetap ada, ditandai batal). */
  setoranBatal: function (req) {
    const a = auth_(req, true);
    const id = String(req.id || '');
    let t = '';
    withLock_(function () {
      const r = read_('setoran').filter(function (x) { return String(x.id) === id; })[0];
      if (!r) throw new Error('Setoran tidak ditemukan');
      t = String(r.tanggal);
      updateRow_('setoran', 'id', id, { batal: 'ya', catatan: (String(r.catatan || '') + ' [dibatalkan ' + a.nama + ']').trim() });
      log_(a.username, 'batalkan setoran', id);
    });
    const al = jsonOr_((read_('setoran').filter(function (x) { return String(x.id) === id; })[0] || {}).alokasi, {});
    const bulan = {}; bulan[t.slice(0, 7)] = 1; Object.keys(al).forEach(function (k) { if (k !== 'luar') bulan[k.slice(0, 7)] = 1; });
    rekapAman_(Object.keys(bulan), true);
    return true;
  },

  pettyList: function (req) {
    auth_(req);
    return careStatus_(kasBaca_(), req.bulan);
  },

  /** Unggah laporan StoreSafe.xlsx dari CARE: uang masuk brankas saat closing & setoran ke bank. */
  safeUpload: function (req) {
    const u = auth_(req);
    if (!Array.isArray(req.aoa) || !req.aoa.length) throw new Error('File kosong');
    const rows = safeParse_(req.aoa);
    let baru = 0, ubah = 0, awal = '';
    withLock_(function () {
      const all = read_('safe_care'), idx = {};
      all.forEach(function (r, i) { idx[String(r.kode)] = i; });
      rows.forEach(function (r) {
        const i = idx[r.kode];
        if (i == null) { all.push(r); baru++; if (!awal || r.waktu < awal) awal = r.waktu; return; }
        const o = all[i];
        if (String(o.status) !== r.status || Number(o.saldo) !== r.saldo || Number(o.debit) !== r.debit || Number(o.kredit) !== r.kredit || String(o.waktu) !== r.waktu) {
          all[i] = r; ubah++; if (!awal || r.waktu < awal) awal = r.waktu;
        }
      });
      all.sort(function (a, b) { return String(a.waktu) < String(b.waktu) ? -1 : String(a.waktu) > String(b.waktu) ? 1 : (String(a.kode) < String(b.kode) ? -1 : 1); });
      writeAll_('safe_care', all);
      PropertiesService.getScriptProperties().setProperty('SAFE_UNGGAH', now_()); propMemo_.m = null;
      log_(u.username, 'laporan Store Safe CARE', baru + ' baru, ' + ubah + ' berubah' + (req.fileName ? ' · ' + req.fileName : ''));
      // BAP Basecamp yang Cash at Till-nya beda dengan uang masuk brankas versi CARE
      const K = kasBacaUlang_(), S = setoranHitung_(K);
      K.bap.forEach(function (b) {
        if (b.sumber !== 'web' || (awal && b.tanggal < awal.slice(0, 10))) return;
        const o = bapOut_(b, K, S);
        if (o.selisihCare != null && Math.abs(o.selisihCare) >= 1000) notif_('admin', 'cek', 'kas', 'Cash at Till ' + tglPendek_(b.tanggal) + ' beda dengan brankas CARE',
          'Dihitung Rp' + rupiah_(b.cash_till) + ' · CARE Rp' + rupiah_(o.cashCare) + ' · ' + b.nama, '#/kas-rekap?bulan=' + b.tanggal.slice(0, 7));
      });
    }, 60000);
    const bln = {}, mulai = (awal || now_()).slice(0, 7);
    kasBaca_().bap.forEach(function (b) { const m = b.tanggal.slice(0, 7); if (m >= mulai) bln[m] = 1; });
    bln[today_().slice(0, 7)] = 1;
    rekapAman_(Object.keys(bln), true);
    const K = kasBaca_(), S = setoranHitung_(K), last = K.safe[K.safe.length - 1];
    return { baru: baru, ubah: ubah, total: K.safe.length, saldo: last ? last.saldo : null, sampai: last ? last.waktu : null, belum: S.total };
  },

  /** Unggah laporan PettyCash.xlsx dari CARE (isi file dibaca di browser jadi array baris). */
  pettyUpload: function (req) {
    const u = auth_(req);
    if (!Array.isArray(req.aoa) || !req.aoa.length) throw new Error('File kosong');
    const rows = pettyParse_(req.aoa);
    let baru = 0, ubah = 0, awal = '';
    withLock_(function () {
      const all = read_('petty_care'), idx = {};
      all.forEach(function (r, i) { idx[String(r.id)] = i; });
      rows.forEach(function (r) {
        const i = idx[String(r.id)];
        if (i == null) { all.push(r); baru++; if (!awal || r.waktu < awal) awal = r.waktu; return; }
        const o = all[i];
        if (String(o.status) !== r.status || Number(o.saldo) !== r.saldo || Number(o.debit) !== r.debit || Number(o.kredit) !== r.kredit) {
          all[i] = r; ubah++; if (!awal || r.waktu < awal) awal = r.waktu;
        }
      });
      all.sort(function (a, b) { return Number(a.id) - Number(b.id); });
      writeAll_('petty_care', all);
      PropertiesService.getScriptProperties().setProperty('CARE_UNGGAH', now_()); propMemo_.m = null;
      log_(u.username, 'laporan petty cash CARE', baru + ' baru, ' + ubah + ' berubah' + (req.fileName ? ' · ' + req.fileName : ''));
    }, 60000);
    // bulan BAP yang perbandingan petty-nya berubah: sejak transaksi baru paling awal (minimal bulan ini)
    const bln = {}, mulai = (awal || now_()).slice(0, 7);
    kasBacaUlang_().bap.forEach(function (b) { const m = b.tanggal.slice(0, 7); if (m >= mulai) bln[m] = 1; });
    bln[today_().slice(0, 7)] = 1;
    rekapAman_(Object.keys(bln), true);
    const K = kasBaca_(), last = K.care[K.care.length - 1];
    return { baru: baru, ubah: ubah, total: K.care.length, saldo: last ? last.saldo : null, sampai: last ? last.waktu : null };
  },

  /** Unggah manual POS Receivable Report (isi file sudah dibaca di browser jadi array baris). */
  posUpload: function (req) {
    const u = auth_(req);
    const aoa = req.aoa;
    if (!Array.isArray(aoa) || !aoa.length) throw new Error('File kosong');
    return posSimpan_(prrParse_(aoa), u, String(req.fileName || ''));
  },

  /** Admin: bangun ulang sheet rekap / perbarui arsip BAP lama. */
  bapAdmin: function (req) {
    const a = auth_(req, true);
    if (req.aksi === 'serah') { const r = serahSheet_(kasBacaUlang_()); log_(a.username, 'bangun sheet serah terima', r.bulan + ' bulan'); return r; }
    if (req.aksi === 'arsip') { const r = bapArsip_(); log_(a.username, 'perbarui arsip BAP lama', r.tab + ' tab'); return r; }
    if (req.aksi === 'impor') { const r = bapImpor_(!!req.cobaSaja); if (!req.cobaSaja) log_(a.username, 'impor BAP lama', r.baris + ' hari'); return r; }
    const r = rekapBangun_();
    log_(a.username, 'bangun ulang rekap BAP', r.bulan + ' bulan');
    return r;
  }
});

/** Ringkasan kas (Beranda & notifikasi); cache per versi data kas. */
function kasRingkas_(u, segar) {
  const ver = PropertiesService.getScriptProperties().getProperty('ver_kas') || '0';
  const c = CacheService.getScriptCache(), k = 'kasr_v' + ver + '_' + today_();
  let r = segar ? null : c.get(k);
  if (r) r = JSON.parse(r);
  else {
    const K = segar ? kasBacaUlang_() : kasBaca_(), set = settings_(), S = setoranHitung_(K), t = today_();
    const ini = K.bap.filter(function (b) { return b.tanggal === t; })[0];
    const kemarin = addDays_(t, -1);
    r = { tanggal: t, bap: ini ? { nama: ini.nama, waktu: ini.waktu } : null,
      bapKemarin: !!K.bap.filter(function (b) { return b.tanggal === kemarin; })[0],
      belum: S.belum, totalBelum: S.total, mulai: S.mulai, care: !!S.care,
      petty: (function () { const c = K.care[K.care.length - 1], lb = K.bap.filter(function (b) { return b.petty > 0; }).pop(); const sc = lb ? saldoCare_(K, lb.waktu || lb.tanggal + ' 23:59:59') : null;
        return { saldo: c ? c.saldo : null, sampai: c ? c.waktu : null, fisik: lb ? lb.petty : null, tanggal: lb ? lb.tanggal : null, selisih: sc && lb ? lb.petty - sc.saldo : null }; })(),
      posKemarin: !!K.pos[kemarin], posAda: Object.keys(K.pos).length > 0, ingat: Number(set.bap_ingat) || 1320 };
    try { c.put(k, JSON.stringify(r), 600); } catch (e) {}
  }
  return r;
}

/** Item lonceng (live) terkait kas untuk satu user. */
function bapNotif_(u, today) {
  const admin = u.role === 'admin', mnt = menitNow_(), set = settings_();
  const R = kasRingkas_(u), out = [];
  let sh = '';
  try {
    const map = jadwalMap_()[today];
    if (map) { const nama = resolveNamaJadwal_(u, Object.keys(map)); if (nama) sh = map[nama] || ''; }
  } catch (e) {}
  const ingat = Number(set.bap_ingat) || 1320;
  if (!R.bap && mnt >= ingat && (admin || sh === 'SB' || sh === 'SC')) {
    out.push({ id: 'live-bap-' + today, live: true, level: 'cek', jenis: 'kas', waktu: today + ' ' + hhmm_(ingat).replace('.', ':') + ':00',
      judul: 'BAP kas hari ini belum diisi', isi: (sh === 'SB' || sh === 'SC' ? 'Kamu shift closing · ' : '') + 'isi saat closing', link: '#/kas' });
  }
  if (R.belum.length && (admin || sh === 'PD' || sh === 'NS')) {
    const telat = R.belum.filter(function (b) { return b.telat; });
    if (telat.length) out.push({ id: 'live-setor-' + today + '-' + telat.length, live: true, level: 'aksi', jenis: 'kas', waktu: today + ' 08:00:00',
      judul: 'Uang ' + telat.map(function (b) { return tglPendek_(b.tanggal); }).join(', ') + ' belum disetor',
      isi: 'Rp ' + rupiah_(telat.reduce(function (s, b) { return s + b.sisa; }, 0)) + ' · tekan Sudah disetor setelah setor', link: '#/kas-setor' });
  }
  if (admin) {
    try {
      const nunggu = serahData_(kasBaca_()).rows.filter(function (r) { return r.status === 'menunggu' || r.status === 'ttd'; });
      if (nunggu.length) out.push({ id: 'live-serah-' + nunggu.length + '-' + nunggu[0].kode, live: true, level: 'cek', jenis: 'kas', waktu: nunggu[0].waktu,
        judul: nunggu.length + ' setoran belum lengkap serah terimanya', isi: nunggu.slice(0, 3).map(function (r) { return tglPendek_(r.tanggal) + ' ' + (r.nama || 'penyetor?') + ' Rp ' + rupiah_(r.nominal); }).join(' · '), link: '#/kas-setor' });
    } catch (e) {}
    const bData = Number(set.data_batas) || 660;
    if (R.posAda && !R.posKemarin && mnt >= bData) out.push({ id: 'live-pos-' + today, live: true, level: 'cek', jenis: 'kas', waktu: today + ' ' + hhmm_(bData).replace('.', ':') + ':00',
      judul: 'Laporan POS kemarin belum masuk', isi: 'Ekspor POS Receivable Report ' + tglPendek_(addDays_(today, -1)) + ' dari CARE', link: '#/kas-rekap' });
  }
  return out;
}

/* ---------- POS Receivable Report ---------- */
/** Baca array baris POS Receivable Report → per tanggal { tunai, nonTunai, total, bankCharge, detail }. */
function prrParse_(aoa) {
  const norm = function (x) { return String(x == null ? '' : x).trim().toLowerCase().replace(/\s+/g, ' '); };
  const num = function (x) { if (x == null || x === '') return 0; if (typeof x === 'number') return x; const v = Number(String(x).replace(/,/g, '').trim()); return isNaN(v) ? 0 : v; };
  let hi = -1;
  for (let i = 0; i < Math.min(aoa.length, 40); i++) { const r = (aoa[i] || []).map(norm); if (r.indexOf('site code') >= 0 && r.indexOf('description') >= 0) { hi = i; break; } }
  if (hi < 0) throw new Error('Ini bukan POS Receivable Report (kolom "Site Code" dan "Description" tidak ditemukan)');
  const head = aoa[hi].map(norm), sub = (aoa[hi + 1] || []).map(norm);
  const iTot = head.lastIndexOf('total');
  if (iTot < 0) throw new Error('Kolom "Total" tidak ditemukan');
  let iAmt = -1, iBc = -1;
  for (let j = iTot; j < sub.length; j++) { if (iAmt < 0 && sub[j] === 'amount') iAmt = j; if (iBc < 0 && sub[j] === 'bank charge') iBc = j; }
  if (iAmt < 0) throw new Error('Kolom "Amount" di bagian Total tidak ditemukan');
  const iSite = head.indexOf('site code'), iDate = head.indexOf('date'), iDesc = head.indexOf('description'), iPay = head.indexOf('payment type');
  let lokasi = '';
  for (let j = 0; j < hi; j++) { const m = String((aoa[j] || [])[0] || '').match(/^\s*Location:\s*(.+)$/i); if (m) lokasi = m[1].replace(/\s+/g, ' ').trim(); }
  if (lokasi && !/kerta?sur|2299/i.test(lokasi)) throw new Error('Laporan ini untuk ' + lokasi + ', bukan toko ' + CFG.STORE);
  const by = {};
  for (let k = hi + 2; k < aoa.length; k++) {
    const row = aoa[k] || [];
    const site = String(row[iSite] == null ? '' : row[iSite]).trim();
    const m = String(row[iDate] == null ? '' : row[iDate]).match(/^(\d{4}-\d{2}-\d{2})/);
    const desc = String(row[iDesc] == null ? '' : row[iDesc]).trim();
    if (!m || !site || !desc || /^subtotal$/i.test(desc)) continue;
    if (site !== CFG.STORE) throw new Error('Laporan berisi toko ' + site + ', bukan ' + CFG.STORE);
    const o = by[m[1]] || (by[m[1]] = { tanggal: m[1], tunai: 0, total: 0, bankCharge: 0, detail: {} });
    const amt = num(row[iAmt]), bc = iBc >= 0 ? num(row[iBc]) : 0;
    const pay = iPay >= 0 ? String(row[iPay] == null ? '' : row[iPay]).trim() : '';
    const lab = /^cash$/i.test(desc) ? 'Cash' : (pay || desc);
    if (lab === 'Cash') o.tunai += amt;
    o.total += amt; o.bankCharge += bc;
    o.detail[lab] = (o.detail[lab] || 0) + amt;
  }
  const hari = Object.keys(by).sort().map(function (t) { const o = by[t]; o.nonTunai = o.total - o.tunai; return o; });
  if (!hari.length) throw new Error('Laporan tidak berisi transaksi');
  return { lokasi: lokasi, hari: hari };
}
function posSimpan_(p, u, fileName) {
  const tgl = [], bulan = {};
  withLock_(function () {
    const all = read_('pos_recv'), idx = {};
    all.forEach(function (r, i) { idx[String(r.tanggal)] = i; });
    p.hari.forEach(function (h) {
      const rec = { tanggal: h.tanggal, tunai: Math.round(h.tunai), non_tunai: Math.round(h.nonTunai), total: Math.round(h.total),
        bank_charge: Math.round(h.bankCharge * 100) / 100, detail: JSON.stringify(h.detail), sumber: u.username === 'email' ? 'email' : 'unggah ' + u.username, diperbarui: now_() };
      if (idx[h.tanggal] != null) all[idx[h.tanggal]] = rec; else all.push(rec);
      tgl.push(h.tanggal); bulan[h.tanggal.slice(0, 7)] = 1;
    });
    all.sort(function (a, b) { return String(a.tanggal) < String(b.tanggal) ? -1 : 1; });
    writeAll_('pos_recv', all);
    log_(u.username, 'laporan POS', tgl.join(', ') + (fileName ? ' · ' + fileName : ''));
    // bandingkan dengan BAP yang sudah ada
    const K = kasBacaUlang_();
    p.hari.forEach(function (h) {
      const b = K.bap.filter(function (x) { return x.tanggal === h.tanggal; })[0];
      if (!b || b.sumber !== 'web') return;
      const s = b.cash_till - Math.round(h.tunai);
      if (s) notif_('admin', 'cek', 'kas', 'Cash at Till ' + tglPendek_(h.tanggal) + ' beda dengan laporan POS', 'Dihitung Rp' + rupiah_(b.cash_till) + ' · POS Rp' + rupiah_(h.tunai) + ' · ' + (s > 0 ? 'lebih' : 'kurang') + ' Rp' + rupiah_(Math.abs(s)) + ' · ' + b.nama, '#/kas-rekap?bulan=' + h.tanggal.slice(0, 7));
    });
  }, 60000);
  rekapAman_(Object.keys(bulan));
  const K = kasBaca_();
  return { tanggal: tgl, hari: p.hari.map(function (h) {
    const b = K.bap.filter(function (x) { return x.tanggal === h.tanggal; })[0];
    return { tanggal: h.tanggal, tunai: Math.round(h.tunai), total: Math.round(h.total), cashTill: b ? b.cash_till : null };
  }) };
}

/* ---------- Google Sheet rekap & arsip ---------- */
function bapTautan_() {
  const p = PropertiesService.getScriptProperties();
  const r = p.getProperty('BAP_REKAP_ID'), a = p.getProperty('BAP_ARSIP_ID');
  return { rekap: r ? 'https://docs.google.com/spreadsheets/d/' + r + '/edit' : '', arsip: a ? 'https://docs.google.com/spreadsheets/d/' + a + '/edit' : '' };
}
function rekapFile_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('BAP_REKAP_ID');
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return SpreadsheetApp.openById(id); } catch (e) { /* buat ulang */ } }
  const ss = SpreadsheetApp.create(BAP_REKAP_NAMA);
  ss.setSpreadsheetTimeZone(CFG.TZ);
  const f = DriveApp.getFileById(ss.getId());
  f.moveTo(folderBasecamp_());
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { Logger.log('share rekap: ' + e); }
  ss.getSheets()[0].setName('Ringkasan');
  ss.insertSheet('Setoran'); ss.insertSheet('Petty Cash');
  p.setProperty('BAP_REKAP_ID', ss.getId());
  return ss;
}
const BLN_ = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function namaTabBulan_(b) { return BLN_[Number(b.slice(5)) - 1] + ' ' + b.slice(0, 4); }
function tulisTab_(ss, nama, rows, opt) {
  opt = opt || {};
  let sh = ss.getSheetByName(nama), baru = false;
  if (!sh) {
    sh = ss.insertSheet(nama, opt.index == null ? ss.getSheets().length : opt.index);
    baru = true;
  }
  sh.clear();
  if (!rows.length) return sh;
  const w = rows[0].length;
  if (sh.getMaxRows() < rows.length + 2) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 2 - sh.getMaxRows());
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  sh.getRange(1, 1, rows.length, w).setValues(rows.map(function (r) { return r.map(function (v) { return v == null ? '' : v; }); }));
  sh.getRange(1, 1, 1, w).setFontWeight('bold').setBackground('#0B1F5C').setFontColor('#FFFFFF').setWrap(true).setVerticalAlignment('middle');
  sh.setFrozenRows(1);
  (opt.uang || []).forEach(function (c) { if (rows.length > 1) sh.getRange(2, c, rows.length - 1, 1).setNumberFormat('#,##0;[Red]-#,##0'); });
  if (opt.total && rows.length > 1) sh.getRange(rows.length, 1, 1, w).setFontWeight('bold').setBackground('#EEF2F8');
  if (opt.lebar) {
    const pp = PropertiesService.getScriptProperties(), k = 'BAP_LEBAR3_' + ss.getId().slice(-6), sudah = jsonOr_(pp.getProperty(k), {});
    if (baru || !sudah[nama]) { opt.lebar.forEach(function (x, i) { if (x) sh.setColumnWidth(i + 1, x); }); sudah[nama] = 1; pp.setProperty(k, JSON.stringify(sudah)); }
  }
  return sh;
}
function tabBulan_(ss, b, K, S) {
  const head = ['Tanggal', 'Hari', 'Penghitung', 'Floating Cash', 'Float to Till', 'Selisih modal (vs total modal)', 'Cash at Till', 'Tunai dari nota', 'Selisih nota',
    'Tunai laporan POS', 'Selisih POS', 'Masuk brankas CARE', 'Selisih CARE', 'Store Safe', 'Safe seharusnya', 'Selisih safe', 'Petty Cash', 'Saldo petty CARE', 'Selisih petty', 'Sudah disetor', 'Belum disetor', 'Catatan', 'Sumber'];
  const rows = [head];
  const tot = { cash: 0, nota: 0, pos: 0, setor: 0 };
  K.bap.filter(function (x) { return x.tanggal.slice(0, 7) === b; }).forEach(function (x) {
    const o = bapOut_(x, K, S);
    tot.cash += o.cashTill; tot.nota += o.tunaiNota || 0; tot.pos += o.tunaiPos || 0; tot.setor += o.disetor || 0;
    rows.push([o.tanggal, HARI_ID_[jdDow_(o.tanggal)], o.nama, o.floating, o.floatTill, o.selisihModal, o.cashTill, o.tunaiNota, o.selisihNota,
      o.tunaiPos, o.selisihPos, o.cashCare, o.selisihCare, o.safe, o.safeSeharusnya, o.selisihSafe, o.petty, o.pettyCare, o.selisihPetty, o.disetor == null ? '' : o.disetor, o.sisaSetor == null ? '' : o.sisaSetor,
      [o.catatan, o.cekCare || '', o.tambahTill ? 'Modal till ' + (o.tambahTill > 0 ? '+' : '') + rupiah_(o.tambahTill) : '', o.cek, o.koreksi.length ? 'Dikoreksi ' + o.koreksi.length + '×' : ''].filter(String).join(' · '),
      o.sumber === 'impor' ? 'BAP lama (' + o.ref + ')' : 'Basecamp']);
  });
  rows.push(['TOTAL', '', '', '', '', '', tot.cash, tot.nota, '', tot.pos, '', '', '', '', '', '', '', '', '', tot.setor, '', '', '']);
  tulisTab_(ss, namaTabBulan_(b), rows, { uang: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21], total: true,
    lebar: [92, 62, 150, 105, 95, 110, 105, 105, 95, 110, 95, 120, 95, 95, 105, 95, 100, 110, 95, 100, 100, 320, 150], index: posisiBulan_(ss, b) });
}
/** Satu kotak tabel per BAP: jumlah lembar per pecahan per pos (untuk audit). Dipakai juga oleh unduhan per hari. */
function blokPecahan_(o) {
  const pos = ['floating', 'float_till', 'cash_till', 'safe', 'petty'];
  const pec = o.pecahan || {};
  const rows = [];
  rows.push([HARI_ID_[jdDow_(o.tanggal)] + ', ' + tglPendek_(o.tanggal) + ' ' + o.tanggal.slice(0, 4) + ' · ' + (o.nama ? 'dihitung ' + o.nama + (o.waktu ? ' · ' + o.waktu.slice(11, 16) : '') : 'BAP lama (tab ' + o.ref + ')'), '', '', '', '', '', '', '']);
  rows.push(['Pecahan', 'Floating Cash', 'Float to Till', 'Cash at Till', 'Store Safe', 'Petty Cash', 'Total lembar', 'Total Rp']);
  PECAHAN.forEach(function (p) {
    let n = 0;
    const r = [p];
    pos.forEach(function (k) { const v = Number((pec[k] || {})[p] || 0); n += v; r.push(v || '–'); });
    r.push(n || '–'); r.push(n ? n * p : '–');
    rows.push(r);
  });
  const tot = [o.floating, o.floatTill, o.cashTill, o.safe, o.petty];
  rows.push(['Total Rp'].concat(tot).concat(['', tot.reduce(function (s, x) { return s + x; }, 0)]));
  const sel = function (x) { return x == null ? '' : x === 0 ? ' ✓' : ' (' + (x > 0 ? '+' : '−') + rupiah_(Math.abs(x)) + ')'; };
  rows.push(['Pembanding',
    o.modalTotal ? 'Modal ' + rupiah_(o.floating + o.floatTill) + ' / ' + rupiah_(o.modalTotal) + sel(o.selisihModal) : '',
    o.tambahTill ? 'Standar ' + rupiah_(o.floatStd) : '',
    [o.tunaiNota != null ? 'Nota ' + rupiah_(o.tunaiNota) + sel(o.selisihNota) : '', o.tunaiPos != null ? 'POS ' + rupiah_(o.tunaiPos) + sel(o.selisihPos) : '', o.cashCare != null ? 'Brankas CARE ' + rupiah_(o.cashCare) + (Math.abs(o.selisihCare) <= 1000 ? ' ✓' : sel(o.selisihCare)) : ''].filter(String).join(' · '),
    o.safeSeharusnya != null ? 'Seharusnya ' + rupiah_(o.safeSeharusnya) + sel(o.selisihSafe) : '',
    o.pettyCare != null ? 'CARE ' + rupiah_(o.pettyCare) + (o.selisihPetty != null && Math.abs(o.selisihPetty) < 1000 ? (o.selisihPetty ? ' (receh ' + rupiah_(o.selisihPetty) + ')' : ' ✓') : sel(o.selisihPetty)) : '',
    '', [o.catatan ? 'Catatan: ' + o.catatan : '', o.cekCare || ''].filter(String).join(' · ')]);
  return rows;
}
/** Tab "Pecahan <bulan>": kotak per hari, terbaru di atas. */
function tabPecahan_(ss, b, K, S) {
  const list = K.bap.filter(function (x) { return x.tanggal.slice(0, 7) === b; }).map(function (x) { return bapOut_(x, K, S); }).reverse();
  const nama = 'Pecahan ' + namaTabBulan_(b);
  let sh = ss.getSheetByName(nama), baru = false;
  if (!sh) {
    const bt = ss.getSheetByName(namaTabBulan_(b));
    sh = ss.insertSheet(nama, bt ? bt.getIndex() : ss.getSheets().length);
    baru = true;
  }
  sh.clear();
  const rows = [], judul = [], kepala = [], total = [], banding = [];
  list.forEach(function (o) {
    const blk = blokPecahan_(o), r0 = rows.length + 1;
    judul.push('A' + r0 + ':H' + r0); kepala.push('A' + (r0 + 1) + ':H' + (r0 + 1));
    total.push('A' + (r0 + 12) + ':H' + (r0 + 12)); banding.push('A' + (r0 + 13) + ':H' + (r0 + 13));
    blk.forEach(function (r) { rows.push(r); });
    rows.push(['', '', '', '', '', '', '', '']);
  });
  if (!rows.length) { sh.getRange(1, 1).setValue('Belum ada BAP di bulan ini'); return; }
  if (sh.getMaxRows() < rows.length + 2) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 2 - sh.getMaxRows());
  if (sh.getMaxColumns() < 8) sh.insertColumnsAfter(sh.getMaxColumns(), 8 - sh.getMaxColumns());
  sh.getRange(1, 1, rows.length, 8).setValues(rows).setVerticalAlignment('middle').setFontSize(10);
  sh.getRange(1, 1, rows.length, 8).setNumberFormat('#,##0');
  sh.getRange(1, 2, rows.length, 6).setHorizontalAlignment('center');
  sh.getRange(1, 8, rows.length, 1).setHorizontalAlignment('right');
  sh.getRangeList(judul).setFontWeight('bold').setFontSize(12).setFontColor('#0B1F5C').setHorizontalAlignment('left');
  sh.getRangeList(kepala).setFontWeight('bold').setBackground('#0B1F5C').setFontColor('#FFFFFF').setWrap(true);
  sh.getRangeList(total).setFontWeight('bold').setBackground('#EEF2F8');
  sh.getRangeList(banding).setFontSize(9).setFontColor('#5E6A85').setWrap(true).setHorizontalAlignment('left').setVerticalAlignment('top');
  // garis tabel per kotak
  sh.getRangeList(list.map(function (o, i) { const r0 = i * 15 + 2; return 'A' + r0 + ':H' + (r0 + 12); })).setBorder(true, true, true, true, true, true, '#C9D2E3', SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(1, 1, rows.length, 1).setFontWeight('bold');
  sh.setFrozenRows(0);
  if (baru) { [90, 100, 100, 110, 100, 100, 90, 120].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); }); }
}

/** Tab bulan diurutkan terbaru dulu, setelah Ringkasan/Setoran/Petty Cash. */
function posisiBulan_(ss, b) {
  const tabs = ss.getSheets().map(function (s) { return s.getName(); });
  let i = 3;
  for (let k = 3; k < tabs.length; k++) {
    const m = tabs[k].match(/^(\w{3}) (\d{4})$/);
    if (!m) continue;
    const kb = m[2] + '-' + pad_(BLN_.indexOf(m[1]) + 1);
    if (kb > b) i = /^Pecahan /.test(tabs[k + 1] || '') ? k + 2 : k + 1;
  }
  return i;
}
function tabRingkasan_(ss, K, S) {
  const by = {};
  K.bap.forEach(function (x) {
    const b = x.tanggal.slice(0, 7), o = bapOut_(x, K, S);
    const r = by[b] || (by[b] = { hari: 0, cash: 0, pos: 0, sNota: 0, hariSelisih: 0, setor: 0, cair: 0 });
    r.hari++; r.cash += o.cashTill; r.pos += o.tunaiPos || 0; r.sNota += o.selisihNota || 0;
    if (o.selisihNota || o.selisihModal || o.selisihPos || o.selisihSafe || Math.abs(o.selisihPetty || 0) >= 1000 || Math.abs(o.selisihCare || 0) > 1000) r.hariSelisih++;
  });
  K.setoran.forEach(function (s) { const b = s.tanggal.slice(0, 7); (by[b] = by[b] || { hari: 0, cash: 0, pos: 0, sNota: 0, hariSelisih: 0, setor: 0, cair: 0 }).setor += s.nominal; });
  K.care.forEach(function (x) { if (!/KAS REGIONAL/i.test(x.akun) || !x.debit || x.status === 'Reversed') return; const b = x.waktu.slice(0, 7); (by[b] = by[b] || { hari: 0, cash: 0, pos: 0, sNota: 0, hariSelisih: 0, setor: 0, cair: 0 }).cair += x.debit; });
  const rows = [['Bulan', 'Hari ada BAP', 'Total Cash at Till', 'Total tunai laporan POS', 'Total selisih nota', 'Hari ada selisih', 'Total disetor', 'Penggantian petty cash (CARE)']];
  Object.keys(by).sort().reverse().forEach(function (b) { const r = by[b]; rows.push([namaTabBulan_(b), r.hari, r.cash, r.pos, r.sNota, r.hariSelisih, r.setor, r.cair]); });
  const sh = tulisTab_(ss, 'Ringkasan', rows, { uang: [3, 4, 5, 7, 8], lebar: [110, 95, 140, 160, 130, 110, 120, 130], index: 0 });
  sh.getRange(rows.length + 2, 1).setValue('Diperbarui otomatis oleh Basecamp 2299 · ' + now_() + ' · Belum disetor saat ini: Rp ' + rupiah_(S.total)).setFontColor('#5E6A85');
}
function tabSetoran_(ss, K) {
  const CARA = { atm: 'ATM', teller: 'Teller', brankas: 'Brankas', internal: 'Internal' };
  const rows = [['Tanggal setor', 'Dicatat', 'Oleh', 'Nominal', 'Cara', 'Tanggal penjualan (CARE)', 'Untuk uang closing', 'Bank / mesin', 'Keterangan']];
  K.setoran.slice().reverse().forEach(function (s) {
    rows.push([s.tanggal, s.waktu, s.nama, s.nominal, CARA[s.cara] || s.cara, s.tglJual || '', Object.keys(s.alokasi).map(function (k) { return (k === 'luar' ? 'lainnya' : k) + ': ' + rupiah_(s.alokasi[k]); }).join(' · '), s.mesin || '', s.catatan]);
  });
  tulisTab_(ss, 'Setoran', rows, { uang: [4], lebar: [100, 140, 110, 110, 80, 130, 260, 220, 300], index: 1 });
}
/* ---------- Sheet terpisah "SERAH TERIMA SETORAN 2299" (format sama dengan sheet lama, satu tab per bulan) ---------- */
const SERAH_NAMA = 'SERAH TERIMA SETORAN 2299';
const BULAN_BESAR_ = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
function serahFile_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('SERAH_SHEET_ID');
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return SpreadsheetApp.openById(id); } catch (e) { /* buat ulang */ } }
  const ss = SpreadsheetApp.create(SERAH_NAMA);
  ss.setSpreadsheetTimeZone(CFG.TZ);
  const f = DriveApp.getFileById(ss.getId());
  f.moveTo(folderBasecamp_());
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { Logger.log('share serah: ' + e); }
  p.setProperty('SERAH_SHEET_ID', ss.getId());
  return ss;
}
function serahTautan_() { const id = PropertiesService.getScriptProperties().getProperty('SERAH_SHEET_ID'); return id ? 'https://docs.google.com/spreadsheets/d/' + id + '/edit' : ''; }
const tglId_ = function (t) { return t ? t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4) : ''; };
const namaPendek_ = function (n) { n = String(n || '').trim(); return /^NIK /.test(n) ? n : n.split(/\s+/)[0].toUpperCase(); };
/** Baris sheet serah terima satu bulan: tanggal | Pihak | Nama | penjualan | Nominal | Tanda Tangan | Mengetahui (SL) | PV */
function serahBaris_(rows) {
  return rows.map(function (r) {
    return [tglId_(r.tanggal), r.pihak, r.nama ? namaPendek_(r.nama) : '', r.tglJual ? tglId_(r.tglJual) + (r.sisa ? ' (sisa)' : '') : '', 'Rp' + Number(r.nominal).toLocaleString('en-US'),
      r.ttd ? '✓ ' + namaPendek_(r.nama) + ' ' + r.ttd.slice(11, 16) : r.nama ? '' : (r.status === 'arsip' ? '' : 'BELUM'),
      r.status === 'info' ? '— (setor SL)' : r.tahu ? '✓ ' + namaPendek_(r.tahu.nama) + ' ' + tglId_(r.tahu.waktu.slice(0, 10)) : r.status === 'arsip' ? '' : 'BELUM',
      r.kode];
  });
}
function serahSheet_(K) {
  const D = serahData_(K), ss = serahFile_(), per = {};
  D.rows.forEach(function (r) { if (r.tanggal >= '2026-08-01') (per[r.tanggal.slice(0, 7)] = per[r.tanggal.slice(0, 7)] || []).push(r); });
  const bulan = Object.keys(per).sort().reverse();
  bulan.forEach(function (b, i) {
    const nama = BULAN_BESAR_[Number(b.slice(5)) - 1] + ' ' + b.slice(0, 4);
    let sh = ss.getSheetByName(nama);
    if (!sh) sh = ss.insertSheet(nama, i);
    sh.clear(); sh.clearConditionalFormatRules();
    const data = serahBaris_(per[b]);
    const need = data.length + 4;
    if (sh.getMaxRows() < need) sh.insertRowsAfter(sh.getMaxRows(), need - sh.getMaxRows());
    try { sh.getRange(1, 1, 2, 8).breakApart(); } catch (e) {}
    sh.getRange(1, 1, 2, 8).merge().setValue('SERAH TERIMA SETORAN ').setFontWeight('bold').setFontSize(14).setHorizontalAlignment('center').setVerticalAlignment('middle');
    sh.getRange(3, 1, 1, 8).setValues([['tanggal', 'Pihak', 'Nama', 'penjualan', 'Nominal', 'Tanda Tangan', 'Mengetahui (SL)', 'PV']])
      .setFontWeight('bold').setHorizontalAlignment('center').setBackground('#D9E1F2');
    if (data.length) {
      sh.getRange(4, 1, data.length, 8).setNumberFormat('@').setValues(data).setVerticalAlignment('middle');
      sh.getRange(4, 1, data.length, 2).setHorizontalAlignment('center');
      sh.getRange(4, 4, data.length, 1).setHorizontalAlignment('center');
      sh.getRange(4, 5, data.length, 1).setHorizontalAlignment('right');
      sh.getRange(4, 6, data.length, 2).setHorizontalAlignment('center');
      const belum = data.map(function (r, k) { return r[6] === 'BELUM' ? k : -1; }).filter(function (k) { return k >= 0; });
      belum.forEach(function (k) { sh.getRange(4 + k, 7).setBackground('#FFF2CC').setFontColor('#9C5700'); });
    }
    sh.getRange(3, 1, Math.max(1, data.length + 1), 8).setBorder(true, true, true, true, true, true, '#000000', SpreadsheetApp.BorderStyle.SOLID);
    [100, 60, 110, 150, 120, 140, 150, 150].forEach(function (w, c) { sh.setColumnWidth(c + 1, w); });
    sh.setFrozenRows(3);
  });
  // tab kosong bawaan / bulan tanpa data dihapus
  ss.getSheets().forEach(function (sh) { if (ss.getSheets().length > 1 && bulan.map(function (b) { return BULAN_BESAR_[Number(b.slice(5)) - 1] + ' ' + b.slice(0, 4); }).indexOf(sh.getName()) < 0) ss.deleteSheet(sh); });
  return { url: serahTautan_(), bulan: bulan.length };
}
function tabPetty_(ss, K) {
  const rows = [['Waktu', 'Kode', 'Akun / kategori', 'Masuk (debit)', 'Keluar (kredit)', 'Saldo CARE', 'Status', 'Keterangan']];
  K.care.slice().reverse().forEach(function (x) { rows.push([x.waktu, x.kode, x.akun, x.debit || '', x.kredit || '', x.saldo, x.status, x.ket]); });
  if (rows.length === 1) rows.push(['Laporan petty cash CARE belum diunggah', '', '', '', '', '', '', '']);
  tulisTab_(ss, 'Petty Cash', rows, { uang: [4, 5, 6], lebar: [140, 130, 230, 110, 110, 110, 80, 300], index: 2 });
}
/** Catat bulan yang perlu diperbarui di sheet rekap, lalu kerjakan di belakang layar (±1 menit lagi)
 *  supaya simpan BAP / unggah laporan tidak menunggu Google Sheet ditulis ulang. */
function rekapAman_(bulan, semuaTab) {
  try {
    withLock_(function () {
      const p = PropertiesService.getScriptProperties();
      const d = jsonOr_(p.getProperty('REKAP_ANTRE'), { bulan: {}, semua: false });
      (bulan || []).forEach(function (b) { if (/^\d{4}-\d{2}$/.test(b)) d.bulan[b] = 1; });
      if (semuaTab) d.semua = true;
      p.setProperty('REKAP_ANTRE', JSON.stringify(d));
      const t = Number(p.getProperty('REKAP_PEMICU') || 0);
      if (Date.now() - t > 10 * 60 * 1000) {
        ScriptApp.newTrigger('prosesRekap').timeBased().after(60 * 1000).create();
        p.setProperty('REKAP_PEMICU', String(Date.now()));
      }
    }, 10000);
  } catch (e) { Logger.log('antre rekap: ' + e); }
}
/** Dijalankan pemicu sekali-jalan (atau pemicu 15 menit sebagai cadangan): perbarui sheet rekap yang antre. */
function prosesRekap() {
  const p = PropertiesService.getScriptProperties();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'prosesRekap') { try { ScriptApp.deleteTrigger(t); } catch (e) {} } });
  let d = null;
  withLock_(function () { d = jsonOr_(p.getProperty('REKAP_ANTRE'), null); p.deleteProperty('REKAP_ANTRE'); p.deleteProperty('REKAP_PEMICU'); });
  if (!d) return 'kosong';
  rekapSekarang_(Object.keys(d.bulan || {}), !!d.semua);
  return Object.keys(d.bulan || {}).join(',');
}
function rekapSekarang_(bulan, semuaTab) {
  try {
    const ss = rekapFile_(), K = kasBacaUlang_(), S = setoranHitung_(K);
    (bulan || []).forEach(function (b) { if (/^\d{4}-\d{2}$/.test(b)) { tabBulan_(ss, b, K, S); tabPecahan_(ss, b, K, S); } });
    tabRingkasan_(ss, K, S);
    if (semuaTab) { tabSetoran_(ss, K); tabPetty_(ss, K); try { const t = ss.getSheetByName('Serah Terima'); if (t) ss.deleteSheet(t); serahSheet_(K); } catch (e) { Logger.log('serah sheet: ' + e); } }
  } catch (e) { Logger.log('rekap BAP: ' + e); }
}
function rekapBangun_() {
  const ss = rekapFile_(), K = kasBacaUlang_(), S = setoranHitung_(K);
  const bulan = {};
  K.bap.forEach(function (b) { bulan[b.tanggal.slice(0, 7)] = 1; });
  // hapus tab bulan lama yang tidak ada datanya
  ss.getSheets().forEach(function (s) { const m = s.getName().match(/^(\w{3}) (\d{4})$/); if (m && !bulan[m[2] + '-' + pad_(BLN_.indexOf(m[1]) + 1)] && ss.getSheets().length > 1) ss.deleteSheet(s); });
  tabRingkasan_(ss, K, S); tabSetoran_(ss, K); tabPetty_(ss, K);
  try { const t = ss.getSheetByName('Serah Terima'); if (t) ss.deleteSheet(t); serahSheet_(K); } catch (e) { Logger.log('serah sheet: ' + e); }
  Object.keys(bulan).sort().forEach(function (b) { tabBulan_(ss, b, K, S); tabPecahan_(ss, b, K, S); });
  return { bulan: Object.keys(bulan).length, url: bapTautan_().rekap };
}
/** Salin file BAP KAS.xlsx lama menjadi Google Sheet (lihat dengan link) + peta tab → gid. */
function bapArsip_() {
  const p = PropertiesService.getScriptProperties();
  const src = DriveApp.getFileById(BAP_ARSIP_SUMBER);
  const boundary = 'bc2299a' + Date.now();
  const meta = { name: BAP_ARSIP_NAMA, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [folderBasecamp_().getId()] };
  const head = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + boundary + '\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n';
  const tail = '\r\n--' + boundary + '--';
  const payload = Utilities.newBlob(head).getBytes().concat(src.getBlob().getBytes()).concat(Utilities.newBlob(tail).getBytes());
  const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'post', contentType: 'multipart/related; boundary=' + boundary, payload: payload, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }
  });
  if (r.getResponseCode() !== 200) throw new Error('Gagal menyalin BAP lama (' + r.getResponseCode() + ')');
  const id = JSON.parse(r.getContentText()).id;
  const f = DriveApp.getFileById(id);
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { Logger.log('share arsip: ' + e); }
  const gid = {};
  SpreadsheetApp.openById(id).getSheets().forEach(function (s) { gid[s.getName()] = s.getSheetId(); });
  const lama = p.getProperty('BAP_ARSIP_ID');
  if (lama && lama !== id) { try { DriveApp.getFileById(lama).setTrashed(true); } catch (e) {} }
  p.setProperty('BAP_ARSIP_ID', id);
  p.setProperty('BAP_ARSIP_GID', JSON.stringify(gid));
  return { tab: Object.keys(gid).length, url: bapTautan_().arsip };
}

/** Tanggal untuk nama tab di file BAP lama (Agu 2025 – Okt 2026). Urutan & saldo petty dipakai untuk menentukan tahun. */
function tglTabLama_(nama) {
  const t = String(nama).trim(), u = t.toUpperCase(), d = function (y, m, x) { return y + '-' + pad_(m) + '-' + pad_(Number(x)); };
  const BL = { JAN: 1, FEB: 2, MAR: 3, APR: 4, APRIL: 4, MAY: 5 };
  let m;
  if (/^(TEMPLATE|COPY OF .*|APR 6)$/i.test(t)) return null;
  if (/^\d{2}$/.test(t)) return { t: d(2025, 8, t), cek: [] };
  if (/^0\d\d$/.test(t)) return { t: d(2025, 9, t), cek: [] };
  if ((m = u.match(/^(\d+)\s*OKTO$/))) return { t: d(2026, 10, m[1]), cek: [] };
  if ((m = u.match(/^(\d+)\s*OKT$/))) return { t: d(2025, 10, m[1]), cek: [] };
  if ((m = u.match(/^(\d+)\s*NOV$/))) return { t: d(2025, 11, m[1]), cek: [] };
  if ((m = u.match(/^0*(\d+)\s*DES$/))) return { t: d(2025, 12, m[1]), cek: [] };
  if ((m = u.match(/^(JAN|FEB|MAR|APRIL|APR|MAY)\s*(\d+)$/))) return { t: d(2026, BL[m[1]], m[2]), cek: [] };
  if ((m = u.match(/^JULI\s*(\d+)$/) || u.match(/^(\d+)\s*JULI$/))) return { t: d(2026, 7, m[1]), cek: [] };
  if ((m = u.match(/^(\d+)\s*JUNI$/))) return { t: d(2026, 7, m[1]), cek: ['nama tab "' + t + '" dianggap Juli 2026 (letaknya di deretan tab Juli)'] };
  if ((m = u.match(/^(\d+)\s*SEPT$/))) return Number(m[1]) > 30 ? null : { t: d(2026, 9, m[1]), cek: [] };
  return { t: null, cek: ['nama tab tidak dikenali'] };
}
/** Impor semua tab BAP lama (dari arsip Google Sheet) ke tab bap. Tanggal yang sudah ada tidak ditimpa. */
function bapImpor_(cobaSaja) {
  const id = PropertiesService.getScriptProperties().getProperty('BAP_ARSIP_ID');
  if (!id) throw new Error('Arsip BAP lama belum ada. Tekan "Perbarui arsip BAP lama" dulu.');
  const ss = SpreadsheetApp.openById(id);
  const urut = ['safe', 'floating', 'float_till', 'cash_till', 'petty'];
  const num = function (v) { if (typeof v === 'number') return v; const x = Number(String(v || '').replace(/[^0-9.\-]/g, '')); return isNaN(x) ? 0 : x; };
  const hasil = [], lewat = [], seen = {};
  ss.getSheets().forEach(function (sh) {
    const nama = sh.getName(), tg = tglTabLama_(nama);
    if (!tg || !tg.t) { lewat.push(nama + (tg ? ' (' + tg.cek.join('') + ')' : '')); return; }
    if (sh.getLastRow() < 15) { lewat.push(nama + ' (kosong)'); return; }
    const v = sh.getRange(6, 1, 10, 5).getValues();
    const pec = {}, tot = {};
    urut.forEach(function (pos, j) {
      const o = {}; let s = 0;
      PECAHAN.forEach(function (p, i) { const k = num(v[i][j]); if (k) { o[p] = k; s += k * p; } });
      pec[pos] = o; tot[pos] = Math.round(s);
    });
    if (!(tot.safe + tot.floating + tot.float_till + tot.cash_till + tot.petty)) { lewat.push(nama + ' (kosong)'); return; }
    const cek = tg.cek.slice();
    if (tot.floating === 600000 || tot.float_till >= 2000000) cek.push('Floating Cash & Float to Till tampaknya tertukar kolom di file lama');
    if (!tot.floating || !tot.float_till || !tot.cash_till) cek.push('data di tab lama tidak lengkap (ada pos bernilai 0)');
    if (tot.cash_till > 20000000) cek.push('Cash at Till sangat besar, mungkin salah ketik di file lama');
    if (seen[tg.t]) { lewat.push(nama + ' (tanggal ' + tg.t + ' sudah dari tab ' + seen[tg.t] + ')'); return; }
    seen[tg.t] = nama;
    hasil.push({ tanggal: tg.t, waktu: '', username: '', nama: '', floating: tot.floating, float_till: tot.float_till, cash_till: tot.cash_till,
      safe: tot.safe, petty: tot.petty, pecahan: JSON.stringify(pec), tunai_nota: '', modal_total: 3000000, float_std: 600000, safe_seharusnya: '',
      catatan: '', sumber: 'impor', ref: nama, cek: cek.join('; '), koreksi: '', diubah: '' });
  });
  let baru = 0;
  if (!cobaSaja) withLock_(function () {
    const ada = read_('bap'), punya = {};
    ada.forEach(function (r) { punya[String(r.tanggal)] = 1; });
    const tambah = hasil.filter(function (h) { return !punya[h.tanggal]; });
    baru = tambah.length;
    const all = ada.concat(tambah).sort(function (a, b) { return String(a.tanggal) < String(b.tanggal) ? -1 : 1; });
    writeAll_('bap', all);
  });
  const cek = hasil.filter(function (h) { return h.cek; }).map(function (h) { return h.tanggal + ' (' + h.ref + '): ' + h.cek; });
  return { baris: hasil.length, baru: baru, dari: hasil.map(function (h) { return h.tanggal; }).sort()[0], sampai: hasil.map(function (h) { return h.tanggal; }).sort().pop(),
    total: hasil.reduce(function (s, h) { return s + h.cash_till; }, 0), lewat: lewat, cek: cek };
}

/* =====================================================================
 * TAHAP 16: List promo bulanan (New Arrival resmi + Store Selected)
 * File LIST_PROMO_<bulan>.xlsb dibaca di browser; disimpan sebagai JSON di Drive "Sistem".
 * ===================================================================== */
const PROMO_FILE = 'promo_bulanan.json';
function promoFile_() {
  const it = folderSistem_().getFilesByName(PROMO_FILE);
  return it.hasNext() ? it.next() : null;
}
function promoBaca_() {
  const ver = PropertiesService.getScriptProperties().getProperty('PROMO_VER') || '0';
  const k = 'promo_v' + ver;
  const hit = cacheAmbilBesar_(k);
  if (hit) return hit;
  const f = promoFile_();
  if (!f) return null;
  const P = JSON.parse(f.getBlob().getDataAsString());
  cacheSimpanBesar_(k, P, 21600);
  return P;
}
Object.assign(API, {
  /** Simpan list promo bulanan. na: [[sku, crossSite, nama, lv2, lv3, lv4, harga]], sel: [[sku, disc, netto, harga, remark]]. */
  promoUpload: function (req) {
    const u = auth_(req);
    const bulan = /^\d{4}-\d{2}$/.test(String(req.bulan || '')) ? String(req.bulan) : today_().slice(0, 7);
    const na = (req.na || []).filter(function (r) { return Array.isArray(r) && /^\d{9,13}$/.test(String(r[0])); }).map(function (r) {
      return [String(r[0]), String(r[1] || ''), String(r[2] || '').slice(0, 120), String(r[3] || ''), String(r[4] || ''), String(r[5] || ''), Number(r[6]) || 0];
    });
    const sel = {};
    (req.sel || []).forEach(function (r) { if (Array.isArray(r) && /^\d{9,13}$/.test(String(r[0]))) sel[String(r[0])] = [Number(r[1]) || 0, Number(r[2]) || 0, Number(r[3]) || 0, String(r[4] || '')]; });
    if (!na.length && !Object.keys(sel).length) throw new Error('Tidak ada data New Arrival / Store Selected di file ini');
    const P = { bulan: bulan, file: String(req.fileName || '').slice(0, 120), waktu: now_(), oleh: u.nama, na: na, sel: sel };
    withLock_(function () {
      const blob = Utilities.newBlob(JSON.stringify(P), 'application/json', PROMO_FILE);
      const f = promoFile_();
      if (f) f.setContent(blob.getDataAsString()); else folderSistem_().createFile(blob);
      const p = PropertiesService.getScriptProperties();
      p.setProperty('PROMO_VER', String(Number(p.getProperty('PROMO_VER') || 0) + 1));
      katalogBaru_();
      log_(u.username, 'list promo ' + bulan, na.length + ' New Arrival, ' + Object.keys(sel).length + ' Store Selected');
      if (u.role !== 'admin') notif_('admin', 'info', 'stok', 'List promo ' + bulan + ' diunggah ' + u.nama, na.length + ' SKU New Arrival · ' + Object.keys(sel).length + ' SKU Store Selected', '#/newarrival');
    }, 60000);
    return { bulan: bulan, na: na.length, sel: Object.keys(sel).length };
  },
  /** Data promo untuk SKU yang ada di toko: New Arrival lengkap + Store Selected hanya untuk SKU yang diminta + status tag. */
  promoData: function (req) {
    auth_(req);
    const P = promoBaca_();
    if (!P) return { ada: false };
    const ask = {}; (req.skus || []).forEach(function (k) { ask[String(k)] = 1; });
    const sel = {};
    Object.keys(ask).forEach(function (k) { if (P.sel[k]) sel[k] = P.sel[k]; });
    const tag = {};
    read_('tag_na').forEach(function (t) { if (String(t.bulan) === P.bulan) tag[String(t.sku)] = [String(t.nama), String(t.waktu)]; });
    return { ada: true, bulan: P.bulan, file: P.file, waktu: P.waktu, oleh: P.oleh, na: P.na, sel: sel, selTotal: Object.keys(P.sel).length, tag: tag };
  },
  /** Centang / batal centang "sudah dipasang tag NEW ARRIVAL" untuk beberapa SKU sekaligus. */
  naTag: function (req) {
    const u = auth_(req);
    const P = promoBaca_();
    if (!P) throw new Error('List promo belum diunggah');
    const skus = (req.skus || []).map(String).filter(function (k) { return /^\d{9,13}$/.test(k); });
    if (!skus.length) throw new Error('Tidak ada SKU');
    let n = 0;
    withLock_(function () {
      const all = read_('tag_na'), ada = {};
      all.forEach(function (t, i) { if (String(t.bulan) === P.bulan) ada[String(t.sku)] = i; });
      let rows = all;
      if (req.on) {
        skus.forEach(function (k) { if (ada[k] == null) { rows.push({ sku: k, bulan: P.bulan, username: u.username, nama: u.nama, waktu: now_() }); n++; } });
      } else {
        const buang = {}; skus.forEach(function (k) { if (ada[k] != null) { buang[ada[k]] = 1; n++; } });
        rows = all.filter(function (t, i) { return !buang[i]; });
      }
      if (n) writeAll_('tag_na', rows);
    });
    return { diubah: n };
  }
});


/* =====================================================================
 * KATALOG PELANGGAN (halaman publik katalog/ di GitHub Pages)
 * - Aksi `katalog` TANPA login: hanya nama artikel, kategori, warna,
 *   ukuran tersedia/kosong, harga & foto. TIDAK ada jumlah stok,
 *   lokasi bin, data sales atau data pelanggan.
 * - Foto dicari otomatis di eigeradventure.com: halaman /d/{nama-artikel}
 *   dipakai hanya bila kode generic-nya tercantum di halaman itu.
 * ===================================================================== */
const KATALOG = {
  WA: '6281120022574',           // nomor WhatsApp toko untuk tombol "Tanya di WhatsApp"
  WEB: 'https://www.eigeradventure.com/d/',
  CDN_RE: /https:\/\/d1yutv2xslo29o\.cloudfront\.net\/product\/variant\/media\/web\/(?!small\/|thumbnail\/)[A-Za-z0-9_\-\/]+\.(?:webp|jpe?g|png)/g,
  ULANG_HARI: 14,                // artikel yang belum ketemu fotonya dicoba lagi setelah 14 hari
  BATCH: 8,                      // permintaan bersamaan (dibuat kecil supaya sopan ke situs eigeradventure)
  WAKTU_MS: 4.5 * 60e3,          // batas satu putaran (Apps Script maks 6 menit)
  CACHE_DETIK: 21600,
  METODE: 'otomatis3',            // dinaikkan bila cara pencarian berubah → artikel yang belum ketemu dicoba lagi
  LOG_HARI: 90,                  // jejak lihat/tanya disimpan 90 hari
  LOG_MAKS_MENIT: 400,           // batas kiriman jejak per menit (cegah spam)
  TUNGGU_MAKS_JAM: 40,           // batas permintaan "kabari saya" per jam (cegah spam)
  // info toko di beranda katalog (jam buka dari Google Maps, Nov 2026 — ubah di sini bila berubah)
  INFO: { alamat: 'Jl. A. Yani Km 7, Banaran, Pabelan, Kartasura, Sukoharjo', jam: 'Setiap hari 08.30–21.45',
    maps: 'https://www.google.com/maps/search/?api=1&query=EIGER%20STORE%20A.YANI%20KARTASURA%20SUKOHARJO&query_place_id=ChIJ6bf1AHkVei4RSA6CwOUUCqA',
    ulasan: 'https://search.google.com/local/reviews?placeid=ChIJ6bf1AHkVei4RSA6CwOUUCqA',
    rating: '4,9', jmlUlasan: '180+' /* dari Google Maps, Nov 2026 — perbarui sesekali */ }
};
const KAT3_OK_ = { ACCESSORIES: 1, APPAREL: 1, BAGS: 1, EQUIPMENT: 1, FOOTWEAR: 1, HEADWEAR: 1 };

/** Panggil saat stok, master atau foto berubah → katalog dihitung ulang. */
function katalogBaru_() {
  const p = PropertiesService.getScriptProperties();
  p.setProperty('ver_katalog', String(Number(p.getProperty('ver_katalog') || 0) + 1));
}
function katalogKunci_() { return 'katalog_v' + (PropertiesService.getScriptProperties().getProperty('ver_katalog') || '0') + '_' + today_(); } // status promo berubah tiap hari

function urutUkuran_(a, b) {
  const O = ['XXXS', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL'];
  const ia = O.indexOf(a), ib = O.indexOf(b), na = parseFloat(a), nb = parseFloat(b);
  if (ia >= 0 && ib >= 0) return ia - ib;
  if (!isNaN(na) && !isNaN(nb)) return na - nb;
  if (ia >= 0) return -1; if (ib >= 0) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Baris stok yang boleh tampil di katalog (barang jual EIGER, bukan damage/bahan/paper bag). */
function binKatalogOk_(o) {
  const sku = String(o.sku || '').trim(), g = String(o.generic || '').trim() || sku.slice(0, 9);
  if (!/^9\d{8}$/.test(g) || /^98/.test(sku)) return false;
  if (!/saleable/i.test(String(o.kategori || ''))) return false;
  if (/damage|reject|repair/i.test(String(o.zona || ''))) return false;
  if (!KAT3_OK_[String(o.lv3 || '').trim().toUpperCase()]) return false;
  if (/PAPER\s*BAG|VOUCHER|STUFFING|HANGER|SHOPPING\s*BAG/i.test(String(o.nama || ''))) return false;
  return true;
}

/** Susun data katalog per generic. fotoIkut=false dipakai pencari foto (tidak perlu foto). */
function katalogSusun_(fotoIkut) {
  const M = {};
  read_('master').forEach(function (m) { M[String(m.varian)] = m; });
  let IX = {};
  try { IX = skuIndex_(); } catch (e) { Logger.log('katalog skuIndex: ' + e); }
  const G = {}, varianDipakai = {};
  // harga promo per SKU dari LIST PROMO bulanan (sheet STORE-SELECTED): hanya bila list bulan ini (berlaku s/d akhir bulan)
  let PS = {}, promoSampai = '';
  try {
    const P = promoBaca_(), bulanIni = today_().slice(0, 7);
    if (P && P.bulan === bulanIni && P.sel) {
      PS = P.sel;
      const q = bulanIni.split('-').map(Number);
      promoSampai = bulanIni + '-' + pad_(new Date(Date.UTC(q[0], q[1], 0)).getUTCDate());
    }
  } catch (e) { Logger.log('katalog promo: ' + e); }
  read_('bin').forEach(function (o) {
    if (!binKatalogOk_(o)) return;
    const sku = String(o.sku).trim(), g = String(o.generic || '').trim() || sku.slice(0, 9);
    const p = String(o.nama || '').split(',');
    const ix = IX[sku];
    const vk = (ix && ix[0]) || varianKey_(sku, o.nama);
    const warna = vk.indexOf('.') > 0 ? vk.split('.').slice(1).join('.') : (p.length >= 3 ? p[p.length - 2].trim().toUpperCase() : '');
    const ukuran = String((ix && ix[1]) || (p.length >= 3 ? p[p.length - 1] : '') || 'NOS').trim().toUpperCase();
    const m = M[vk] || {};
    const a = G[g] || (G[g] = { g: g, n: String(m.nama || (p.length >= 3 ? p.slice(0, p.length - 2).join(',') : p[0]) || '').trim(),
      k3: String(o.lv3 || '').trim().toUpperCase(), k4: String(o.lv4 || '').trim().toUpperCase(), gd: '', ac: '', h: 0, hMin: 0, baru: '', W: {} });
    if (!a.gd && m.gender) a.gd = String(m.gender).trim();
    if (!a.ac && m.activity) a.ac = String(m.activity).trim();
    if (!a.ac && o.lv2 && !/^\d+$/.test(String(o.lv2))) a.ac = String(o.lv2).trim();
    const hg = Number(m.harga) || 0;
    if (hg) { a.h = Math.max(a.h, hg); a.hMin = a.hMin ? Math.min(a.hMin, hg) : hg; }
    const db = String(m.dibuat_terbaru || m.dibuat || '');
    if (db > a.baru) a.baru = db;
    const w = a.W[warna] || (a.W[warna] = { vk: vk, U: {}, h: 0 });
    if (hg > w.h) w.h = hg;
    if ((Number(o.available) || 0) > 0) {
      w.U[ukuran] = 1;
      const ps = PS[sku]; // [disc 0–1, netto, harga normal, remark]
      if (ps && Number(ps[1]) > 0 && Number(ps[0]) > 0) {
        if (!w.P || Number(ps[1]) < w.P[1]) w.P = [Number(ps[0]), Number(ps[1]), Number(ps[2]) || w.h || 0];
      }
    } else if (!w.U[ukuran]) w.U[ukuran] = 0;
    varianDipakai[vk] = warna;
  });
  // ukuran lengkap per varian dari indeks SKU master → ukuran yang tidak ada di toko tampil "kosong"
  const run = {};
  Object.keys(IX).forEach(function (sku) {
    const r = IX[sku]; if (!r || varianDipakai[r[0]] == null || !r[1]) return;
    (run[r[0]] || (run[r[0]] = {}))[String(r[1]).trim().toUpperCase()] = 1;
  });
  const F = {};
  const FM = {}; // foto dari model serupa (nama sama, kode artikel lain)
  const PG = {}; // panduan ukuran per generic (gambar resmi eigeradventure)
  if (fotoIkut) read_('katalog_foto').forEach(function (f) {
    if (f.foto) F[String(f.generic)] = String(f.foto).split(/\s+/).map(fotoRingkas_).filter(String);
    if (f.foto && String(f.sumber) === 'mirip') FM[String(f.generic)] = 1;
    if (/^https:\/\//.test(String(f.panduan || ''))) PG[String(f.generic)] = String(f.panduan);
  });
  let INF = {};
  if (fotoIkut) try { INF = infoKatalogPeta_(); } catch (e) { Logger.log('katalog info: ' + e); }
  const naHari = Number(settings_().na_hari) || CFG.NA_HARI, batasBaru = addDays_(today_(), -naHari);
  // "Baru" juga untuk artikel yang pertama kali ada stok di toko ≤ BARU_TOKO_HARI (bukan stok awal/baseline)
  const batasToko = addDays_(today_(), -CFG.BARU_TOKO_HARI), masukToko = {};
  read_('varian_pertama').forEach(function (x) {
    if (x.baseline === 'ya') return;
    const g = String(x.generic), t = String(x.pertama).slice(0, 10);
    if (t >= batasToko && (!masukToko[g] || t > masukToko[g])) masukToko[g] = t;
  });
  const items = [];
  Object.keys(G).forEach(function (g) {
    const a = G[g], w = [];
    Object.keys(a.W).forEach(function (kode) {
      const x = a.W[kode];
      Object.keys(run[x.vk] || {}).forEach(function (u) { if (x.U[u] == null) x.U[u] = 0; });
      const uk = Object.keys(x.U).sort(urutUkuran_);
      if (!uk.some(function (u) { return x.U[u]; })) return; // warna tanpa ukuran tersedia tidak ditampilkan
      const row = [kode, uk.map(function (u) { return [u, x.U[u]]; }), x.h]; // [warna, [[ukuran, tersedia 1/0]], harga warna ini, promo?]
      if (x.P) row.push([Math.round(x.P[0] * 100), x.P[1], x.P[2] || x.h]); // [diskon %, harga promo, harga normal]
      w.push(row);
    });
    if (!w.length) return;
    w.sort(function (p, q) { return p[0] < q[0] ? -1 : 1; });
    const it = { g: g, n: a.n, k3: a.k3, k4: a.k4, gd: a.gd, ac: a.ac, h: a.h, hm: a.hMin && a.hMin < a.h ? a.hMin : 0, b: (a.baru && a.baru >= batasBaru) || masukToko[g] ? 1 : 0, w: w };
    if (fotoIkut && F[g]) { it.f = F[g]; if (FM[g]) it.fm = 1; }
    if (fotoIkut && PG[g]) it.sg = PG[g];
    if (fotoIkut && INF[g]) { it.i = 1; if (INF[g].w) it.wg = 1; } // ada info resmi / garansi seumur hidup
    const pw = w.filter(function (r) { return r[3]; });
    if (pw.length) {
      const murah = pw.reduce(function (m, r) { return !m || r[3][1] < m[3][1] ? r : m; }, null);
      it.pr = { d: pw.reduce(function (m, r) { return Math.max(m, r[3][0]); }, 0), n: murah[3][1], h: murah[3][2] };
    }
    items.push(it);
  });
  items.sort(function (p, q) { return (q.b - p.b) || (p.n < q.n ? -1 : 1); });
  // panduan ukuran: kirim sebagai kamus (indeks) supaya data ringan; artikel tanpa panduan sendiri
  // memakai panduan yang paling sering dipakai sub-kategori yang sama (ditandai "umum")
  const panduan = [];
  if (fotoIkut) {
    const idx = {}, perK4 = {};
    const no = function (u) { if (idx[u] == null) { idx[u] = panduan.length; panduan.push(u); } return idx[u]; };
    items.forEach(function (it) { if (it.sg) { const c = perK4[it.k3 + '|' + it.k4] || (perK4[it.k3 + '|' + it.k4] = {}); c[it.sg] = (c[it.sg] || 0) + 1; } });
    items.forEach(function (it) {
      if (it.sg) { it.sg = no(it.sg); return; }
      const c = perK4[it.k3 + '|' + it.k4];
      if (!c) return;
      const top = Object.keys(c).sort(function (x, y) { return c[y] - c[x]; })[0];
      it.sg = no(top); it.sgu = 1;
    });
  }
  const ups = read_('bin_upload'), last = ups.length ? ups[ups.length - 1] : null;
  return { toko: CFG.STORE_NAME, wa: KATALOG.WA, diperbarui: last ? String(last.waktu) : '', items: items,
    promoSampai: promoSampai, promoToko: fotoIkut ? promoTokoAktif_() : [], banner: fotoIkut ? bannerEiger_() : [], panduan: panduan,
    koleksi: fotoIkut ? koleksiAktif_(items) : [],
    populer: fotoIkut ? populerKatalog_(items) : [],
    terlaris: fotoIkut ? terlarisKatalog_(items) : [],
    infoToko: KATALOG.INFO };
}

function katalogData_() {
  const k = katalogKunci_();
  const hit = cacheAmbilBesar_(k);
  if (hit) return hit;
  const d = katalogSusun_(true);
  cacheSimpanBesar_(k, d, KATALOG.CACHE_DETIK);
  return d;
}

/** Ubah link Google Drive menjadi link gambar langsung; link lain dibiarkan. */
function fotoLink_(u) {
  u = String(u || '').trim();
  const m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/);
  if (m) return 'https://lh3.googleusercontent.com/d/' + m[1];
  return /^https:\/\/\S+$/.test(u) ? u : '';
}

/** Tebakan alamat halaman produk dari nama artikel, mis. "HIMALAYAS 1.0" → himalayas-1-0, himalayas-10. */
function slugKandidat_(nama) {
  const n = String(nama || '').toLowerCase().replace(/&/g, ' and ').trim();
  const slug = function (s) { return s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); };
  const out = [slug(n), slug(n.replace(/[.'’]/g, '')), slug(n.replace(/^(eiger|ws|eiger ws)\s+/, ''))];
  return out.filter(function (s, i) { return s && out.indexOf(s) === i; });
}


/** Kata pencarian: r=0 nama lengkap, r=1 dua kata pertama (tanpa awalan EIGER/WS). */
/** Nama artikel toko → nama gaya eigeradventure: singkatan dibuka (JR→JUNIOR, WS→WOMEN, MENS→MEN, JKT→JACKET). */
function namaEiger_(nama) {
  return (' ' + String(nama || '').toUpperCase().replace(/[^A-Z0-9.]+/g, ' ') + ' ')
    .replace(/ JR /g, ' JUNIOR ').replace(/ WS /g, ' WOMEN ').replace(/ (MENS?|MS) /g, ' MEN ').replace(/ K\. ?/g, ' ').replace(/^ K /, ' ')
    .replace(/ JKT /g, ' JACKET ').replace(/ TEES? /g, ' TEE ').replace(/ T SHIRT /g, ' TEE ').replace(/\s+/g, ' ').trim();
}
/** Nama tanpa nomor versi di belakang (mis. "2.0") untuk mencocokkan model serupa. */
function namaInti_(nama) { return namaEiger_(nama).replace(/ \d+\.\d+$/, '').trim(); }
/** Daftar kata pencarian foto berdasarkan nama artikel (dicoba berurutan sampai ketemu). */
function kataCariFoto_(nama) {
  const n = String(nama || '').replace(/["']/g, ' ').replace(/\s+/g, ' ').trim();
  const inti = namaInti_(n);
  const pendek = inti.split(' ').filter(function (w) { return w.length > 1 && !/^(JUNIOR|WOMEN|MEN|EIGER)$/.test(w); }).slice(0, 3).join(' ');
  const out = [n, namaEiger_(n), inti, pendek, cariKata_(n, 1)];
  return out.filter(function (q, i) { return q && q.length > 2 && out.indexOf(q) === i; }).slice(0, 5);
}
function cariKata_(nama, r) {
  const n = String(nama || '').replace(/["']/g, ' ').replace(/\s+/g, ' ').trim();
  if (r === 0) return n;
  const w = n.replace(/^(EIGER|WS)\s+/i, '').split(' ').filter(function (x) { return x.length > 1; });
  const pendek = w.slice(0, 2).join(' ');
  return pendek && pendek !== n ? pendek : '';
}
/** buildId Next.js situs eigeradventure (berubah tiap situs mereka diperbarui). */
function buildIdEiger_(baru) {
  const c = CacheService.getScriptCache();
  if (!baru) { const hit = c.get('eiger_build'); if (hit) return hit; }
  const html = UrlFetchApp.fetch('https://www.eigeradventure.com/', { muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0 (Basecamp 2299 katalog toko)' } }).getContentText();
  const m = html.match(/"buildId":"([^"]+)"/);
  if (!m) throw new Error('Format situs eigeradventure berubah (buildId tidak ditemukan)');
  c.put('eiger_build', m[1], 21600);
  return m[1];
}
/** Banner kampanye di beranda eigeradventure.com untuk katalog pelanggan.
 *  Diambil otomatis paling banyak sekali sehari (disimpan di properti), jadi tidak perlu diurus.
 *  Banner cara bayar / promo online dilewati supaya pelanggan tidak mengira itu promo toko.
 *  Kalau situsnya sedang tidak bisa dibaca, daftar terakhir tetap dipakai. → [{d, m, u, n}] */
function bannerEiger_(paksa) {
  const lama = prop_('katalog_banner');
  if (!paksa && lama && lama.tgl === today_()) return lama.list || [];
  const CDN = /^https:\/\/d1yutv2xslo29o\.cloudfront\.net\/banner\/photo\/[\w-]+\.(?:webp|jpe?g|png)$/i;
  const LEWATI_URL = /^\/products\/?(?:\?|$)|discount|payment|promo|voucher|flash|sale|deal|diskon|cicil|kredit/i;
  const LEWATI_NAMA = /payment|bayar|cicil|kredit|voucher|promo|sale|deal|diskon|ongkir|11\.11|12\.12/i;
  try {
    const html = UrlFetchApp.fetch('https://www.eigeradventure.com/', { muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0 (Basecamp 2299 katalog toko)' } }).getContentText();
    const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) throw new Error('data beranda tidak ditemukan');
    const qs = ((JSON.parse(m[1]).props || {}).pageProps || {}).dehydratedState || {};
    const q = (qs.queries || []).filter(function (x) { return x.queryKey && x.queryKey[0] === 'home' && x.queryKey[1] === 'banner'; })[0];
    const data = q && q.state && q.state.data && q.state.data.data;
    if (!Array.isArray(data)) throw new Error('daftar banner tidak ditemukan');
    const bersih = function (u) { return String(u || '').split('?')[0]; };
    const list = data.map(function (x) { return x.attributes || {}; })
      .filter(function (a) {
        return CDN.test(bersih(a.fileWeb)) && CDN.test(bersih(a.fileWebResponsive)) &&
          !LEWATI_URL.test(String(a.urlWeb || '')) && !LEWATI_NAMA.test(String(a.name || ''));
      })
      .sort(function (a, b) { return (Number(a.sequenceNumber) || 99) - (Number(b.sequenceNumber) || 99); })
      .slice(0, 6)
      .map(function (a) { return { d: bersih(a.fileWeb), m: bersih(a.fileWebResponsive), u: String(a.urlWeb || ''), n: String(a.name || '').replace(/[`'"]/g, '').trim() }; });
    if (!list.length && lama && lama.list && lama.list.length) throw new Error('banner kosong');
    prop_('katalog_banner', { tgl: today_(), list: list, at: now_() });
    return list;
  } catch (e) {
    const sisa = (lama && lama.list) || [];
    prop_('katalog_banner', { tgl: today_(), list: sisa, at: lama ? lama.at : '', galat: String(e.message || e) });
    return sisa;
  }
}
/** Pencarian produk di eigeradventure untuk beberapa kata sekaligus → [{produk:[attributes], blokir}]. */
function cariEiger_(kata) {
  function sekali(bid) {
    return UrlFetchApp.fetchAll(kata.map(function (q) {
      return { url: 'https://www.eigeradventure.com/_next/data/' + bid + '/id/products.json?search=' + encodeURIComponent(q), muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0 (Basecamp 2299 katalog toko)' } };
    }));
  }
  let res = sekali(buildIdEiger_(false));
  if (res.some(function (r) { return r.getResponseCode() === 404; })) res = sekali(buildIdEiger_(true)); // buildId kedaluwarsa
  return res.map(function (r) {
    const code = r.getResponseCode();
    if (code !== 200) return { produk: [], blokir: code === 403 || code === 429 };
    try {
      const j = JSON.parse(r.getContentText()), qs = (((j.pageProps || {}).dehydratedState || {}).queries || []);
      let produk = [];
      qs.forEach(function (x) { const d = x.state && x.state.data; if (d && Array.isArray(d.data)) produk = produk.concat(d.data.map(function (p) { return p.attributes || {}; })); });
      return { produk: produk };
    } catch (e) { return { produk: [] }; }
  });
}
/** Foto produk dari hasil pencarian: foto utama lalu foto per warna, tanpa dobel, maks 6. */
function fotoProduk_(a) {
  const out = [];
  const tambah = function (u) { u = String(u || ''); if (/^https:\/\/\S+\.(webp|jpe?g|png)$/i.test(u) && !/\/(small|thumbnail)\//.test(u) && out.indexOf(u) < 0) out.push(u); };
  tambah(a.imageWeb || a.image);
  (a.variantImages || []).forEach(function (v) { tambah(v.imageWeb || v.image); });
  return out.slice(0, 6);
}

/** Ambil semua link foto produk dari halaman eigeradventure (urutan asli, tanpa dobel). */
function fotoDariHalaman_(html) {
  const t = String(html).replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
  const all = t.match(KATALOG.CDN_RE) || [], out = [];
  all.forEach(function (u) { if (out.indexOf(u) < 0) out.push(u); });
  return out.slice(0, 5);
}

/** Pemicu (harian & lanjutan): cari foto untuk artikel katalog yang belum punya foto. */
function cariFotoKatalog() {
  hapusPemicuLanjut_();
  try { bannerEiger_(); } catch (e) { /* banner tidak wajib */ }
  const jalan = prop_('katalog_cari');
  if (jalan && jalan.jalan && Date.now() - jalan.at < 6 * 60e3) return; // putaran lain masih berjalan
  const mulai = Date.now();
  const st = { jalan: true, at: mulai, mulai: now_(), cek: 0, ketemu: 0, sisa: 0, galat: '' };
  prop_('katalog_cari', st);
  try {
    const items = katalogSusun_(false).items;
    const ada = {};
    read_('katalog_foto').forEach(function (f) { ada[String(f.generic)] = f; });
    const batasUlang = addDays_(today_(), -KATALOG.ULANG_HARI);
    const antre = items.filter(function (it) {
      const f = ada[it.g];
      if (!f) return true;
      if (f.foto) return false; // sudah ada foto (otomatis atau manual)
      if (String(f.oleh) !== KATALOG.METODE) return true; // dicek dengan cara lama → coba cara baru
      return String(f.dicek).slice(0, 10) < batasUlang;
    });
    const hasil = {};
    let i = 0, blokir = 0;
    while (i < antre.length && Date.now() - mulai < KATALOG.WAKTU_MS) {
      const batch = antre.slice(i, i + KATALOG.BATCH);
      i += batch.length;
      // putaran per kandidat alamat: hanya artikel yang belum ketemu yang dicoba alamat berikutnya
      const sisa = batch.map(function (it) { return { it: it, slugs: slugKandidat_(it.n), kata: kataCariFoto_(it.n), ok: null, url: '', mirip: null }; });
      // 1) pencarian situs eigeradventure memakai nama artikel (nama asli, singkatan dibuka, tanpa versi, nama pendek).
      //    Cocok lewat kode artikel (skuProduct); bila kode tidak ada di web, nama yang sama persis (tanpa nomor versi)
      //    dipakai sebagai foto model serupa.
      for (let r = 0; r < 5; r++) {
        const coba = sisa.filter(function (x) { return !x.ok && x.kata[r]; });
        if (!coba.length || st.galat) break;
        let res;
        try { res = cariEiger_(coba.map(function (x) { return x.kata[r]; })); } catch (e) { st.galat = String(e.message || e).slice(0, 150); break; }
        res.forEach(function (h, k) {
          if (h.blokir) blokir++;
          const x = coba[k], produk = h.produk || [];
          const p = produk.filter(function (a) { return String(a.skuProduct || '').slice(0, 9) === x.it.g; })[0];
          if (p) { const foto = fotoProduk_(p); if (foto.length) { x.ok = foto; x.url = KATALOG.WEB + (p.slug || ''); } return; }
          if (x.mirip) return;
          const sama = produk.filter(function (a) { return namaEiger_(a.name) === namaEiger_(x.it.n) || namaInti_(a.name) === namaInti_(x.it.n); })[0];
          if (sama && fotoProduk_(sama).length) x.mirip = fotoProduk_(sama);
        });
      }
      // 3) cadangan: tebak alamat halaman dari nama artikel
      for (let r = 0; r < 3; r++) {
        const coba = sisa.filter(function (x) { return !x.ok && x.slugs[r]; });
        if (!coba.length) break;
        let res;
        try {
          res = UrlFetchApp.fetchAll(coba.map(function (x) {
            return { url: KATALOG.WEB + x.slugs[r], muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (Basecamp 2299 katalog toko)' } };
          }));
        } catch (e) { st.galat = String(e.message || e).slice(0, 150); break; }
        res.forEach(function (rp, j) {
          const x = coba[j], code = rp.getResponseCode();
          if (code === 403 || code === 429) blokir++;
          if (code !== 200) return;
          const html = rp.getContentText();
          if (html.indexOf(x.it.g) < 0) return; // halaman bukan artikel ini
          const foto = fotoDariHalaman_(html);
          if (foto.length) { x.ok = foto; x.url = KATALOG.WEB + x.slugs[r]; }
        });
      }
      sisa.forEach(function (x) {
        st.cek++;
        if (x.ok || x.mirip) st.ketemu++;
        // foto model serupa (nama sama, kode lain): alamat produk tidak disimpan supaya deskripsi & panduan ukuran
        // model lain tidak ikut terambil
        hasil[x.it.g] = x.ok ? { generic: x.it.g, foto: x.ok.join(' '), sumber: 'otomatis', url: x.url, status: 'ketemu', dicek: now_(), oleh: KATALOG.METODE }
          : x.mirip ? { generic: x.it.g, foto: x.mirip.join(' '), sumber: 'mirip', url: '', status: 'ketemu (model serupa)', dicek: now_(), oleh: KATALOG.METODE }
            : { generic: x.it.g, foto: '', sumber: '', url: '', status: 'tidak ketemu', dicek: now_(), oleh: KATALOG.METODE };
      });
      if (blokir >= KATALOG.BATCH * 2) { st.galat = 'eigeradventure.com menolak akses otomatis (403/429). Isi foto manual.'; break; }
    }
    st.sisa = Math.max(0, antre.length - i);
    if (!st.sisa && !st.galat) {
      try { st.panduanSisa = cariPanduanKatalog_(mulai); } catch (e) { Logger.log('panduan ukuran: ' + e); }
      try { if (!st.panduanSisa) st.infoSisa = cariInfoKatalog_(mulai); } catch (e) { Logger.log('info produk: ' + e); }
      try { rapikanLogKatalog_(); } catch (e) { Logger.log('rapikan log katalog: ' + e); }
    }
    if (Object.keys(hasil).length) withLock_(function () {
      const rows = read_('katalog_foto').filter(function (f) {
        const h = hasil[String(f.generic)];
        return !h || f.foto && f.sumber === 'manual'; // isian manual admin tidak pernah ditimpa
      });
      Object.keys(hasil).forEach(function (g) { if (!rows.some(function (f) { return String(f.generic) === g; })) rows.push(hasil[g]); });
      writeAll_('katalog_foto', rows);
      katalogBaru_();
    }, 60000);
    if ((st.sisa || st.panduanSisa || st.infoSisa) && !st.galat) ScriptApp.newTrigger('cariFotoKatalogLanjut').timeBased().after(60 * 1000).create();
  } catch (e) {
    st.galat = String(e.message || e).slice(0, 200);
  }
  st.jalan = false; st.selesai = now_(); st.at = Date.now();
  // total satu rangkaian pencarian (putaran lanjutan dijumlahkan)
  const lalu = prop_('katalog_cari_total') || {}, terus = lalu.sisa ? lalu : {};
  prop_('katalog_cari', st);
  prop_('katalog_cari_total', { selesai: st.selesai, cek: (terus.cek || 0) + st.cek, ketemu: (terus.ketemu || 0) + st.ketemu, sisa: st.sisa, galat: st.galat });
  if (st.ketemu || st.galat) log_('otomatis', 'cari foto katalog', st.cek + ' artikel dicek, ' + st.ketemu + ' foto ketemu' + (st.sisa ? ', ' + st.sisa + ' lanjut' : '') + (st.galat ? ' · ' + st.galat : ''));
}
function cariFotoKatalogLanjut() { cariFotoKatalog(); }
function hapusPemicuLanjut_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'cariFotoKatalogLanjut') ScriptApp.deleteTrigger(t); });
}
function pasangCariFoto_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'cariFotoKatalog') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('cariFotoKatalog').timeBased().everyDays(1).atHour(3).create();
}


/** Panduan ukuran resmi (gambar "sizeGuide") dari halaman produk eigeradventure untuk artikel yang sudah ketemu
 *  alamatnya. Dicek sekali per artikel ('-' = tidak ada). Mengembalikan jumlah artikel yang belum sempat dicek. */
function cariPanduanKatalog_(mulai) {
  const rows = read_('katalog_foto');
  const antre = rows.filter(function (f) { return !f.panduan && String(f.url || '').indexOf(KATALOG.WEB) === 0; });
  if (!antre.length) return 0;
  const bid = buildIdEiger_();
  const isi = {};
  let i = 0;
  while (i < antre.length && Date.now() - mulai < KATALOG.WAKTU_MS) {
    const batch = antre.slice(i, i + KATALOG.BATCH);
    i += batch.length;
    const res = UrlFetchApp.fetchAll(batch.map(function (f) {
      const slug = String(f.url).slice(KATALOG.WEB.length).split(/[?#]/)[0];
      return { url: 'https://www.eigeradventure.com/_next/data/' + bid + '/id/d/' + encodeURIComponent(slug) + '.json', muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0 (Basecamp 2299 katalog toko)' } };
    }));
    let tolak = 0;
    res.forEach(function (r, k) {
      const code = r.getResponseCode();
      if (code === 403 || code === 429) { tolak++; return; }
      if (code !== 200) { isi[String(batch[k].generic)] = '-'; return; }
      const m = r.getContentText().match(/"sizeGuide":"(https:\/\/d1yutv2xslo29o\.cloudfront\.net\/[^"?]+\.(?:jpe?g|png|webp))"/i);
      isi[String(batch[k].generic)] = m ? m[1] : '-';
    });
    if (tolak) break;
  }
  if (Object.keys(isi).length) withLock_(function () {
    const semua = read_('katalog_foto');
    semua.forEach(function (f) { const v = isi[String(f.generic)]; if (v && !f.panduan) f.panduan = v; });
    writeAll_('katalog_foto', semua);
    katalogBaru_();
  }, 60000);
  return Math.max(0, antre.length - i);
}

/** Alamat foto dipendekkan supaya data katalog ringan: awalan CDN eigeradventure dibuang, folder foto varian
 *  ditulis '~'. Versi thumbnail/small tidak dikirim (halaman katalog memilih ukuran sendiri). Dibalik di katalog.js & app.js. */
function fotoRingkas_(u) {
  u = String(u || '').trim();
  if (!u || /\/(thumbnail|small)\//.test(u)) return '';
  const CDN = 'https://d1yutv2xslo29o.cloudfront.net/';
  return u.indexOf(CDN) === 0 ? u.slice(CDN.length).replace(/^product\/variant\/media\/web\//, '~') : u;
}
/** HTML deskripsi eigeradventure → teks polos per baris (poin '•' dipertahankan sebagai baris). */
function teksBersih_(html) {
  return String(html || '')
    .replace(/<\s*(br|\/p|\/li|\/div|\/h\d)\s*\/?>/gi, '\n').replace(/<li[^>]*>/gi, '\n• ').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&reg;/g, '®').replace(/&trade;/g, '™').replace(/&deg;/g, '°').replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(Number(n)); })
    .split('\n').map(function (b) { return b.replace(/[ \t]+/g, ' ').trim(); }).filter(String).join('\n').slice(0, 4000);
}
/** Info produk resmi (deskripsi, fitur, material, teknologi, dll.) dari halaman produk eigeradventure untuk artikel
 *  yang alamat produknya sudah ketemu. Disimpan di tab katalog_info. Mengembalikan jumlah artikel yang belum sempat diambil. */
function cariInfoKatalog_(mulai) {
  const sudah = {};
  read_('katalog_info').forEach(function (r) { sudah[String(r.generic)] = 1; });
  const antre = read_('katalog_foto').filter(function (f) { return !sudah[String(f.generic)] && String(f.url || '').indexOf(KATALOG.WEB) === 0; });
  if (!antre.length) return 0;
  const bid = buildIdEiger_();
  const baru = [];
  let i = 0;
  while (i < antre.length && Date.now() - mulai < KATALOG.WAKTU_MS) {
    const batch = antre.slice(i, i + KATALOG.BATCH);
    i += batch.length;
    const res = UrlFetchApp.fetchAll(batch.map(function (f) {
      const slug = String(f.url).slice(KATALOG.WEB.length).split(/[?#]/)[0];
      return { url: 'https://www.eigeradventure.com/_next/data/' + bid + '/id/d/' + encodeURIComponent(slug) + '.json', muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0 (Basecamp 2299 katalog toko)' } };
    }));
    let tolak = 0;
    res.forEach(function (r, k) {
      const g = String(batch[k].generic), code = r.getResponseCode();
      if (code === 403 || code === 429) { tolak++; return; }
      let a = null;
      if (code === 200) {
        try {
          const qs = ((JSON.parse(r.getContentText()).pageProps || {}).dehydratedState || {}).queries || [];
          qs.forEach(function (q) { const d = q.state && q.state.data && q.state.data.data; if (!a && d && d.attributes && (d.attributes.description || d.attributes.features || d.attributes.material)) a = d.attributes; });
        } catch (e) { a = null; }
      }
      if (!a) { baru.push({ generic: g, sumber: '-', dicek: now_() }); return; }
      const tek = (a.technology || []).filter(function (t) { return t && t.title; }).slice(0, 8).map(function (t) {
        return { t: String(t.title).slice(0, 60), d: teksBersih_(t.description).slice(0, 300), i: /^https:\/\/d1yutv2xslo29o\.cloudfront\.net\//.test(String(t.iconUrl || '')) ? String(t.iconUrl) : '' };
      });
      baru.push({ generic: g, deskripsi: teksBersih_(a.description || a.shortDescription), fitur: teksBersih_(a.features), material: teksBersih_(a.material),
        dimensi: teksBersih_(a.dimension), berat: String(a.weight || '').replace(/[^\d.]/g, '').slice(0, 8), perawatan: teksBersih_(a.careInstruction),
        teknologi: tek.length ? JSON.stringify(tek) : '', garansi: a.isLifetimeWarranty ? 'seumur hidup' : '',
        aktivitas: (a.activity && a.activity.name) || '', tipe: (a.type && a.type.name) || '', sumber: String(a.url || batch[k].url), dicek: now_() });
    });
    if (tolak) break;
  }
  if (baru.length) withLock_(function () { appendRows_('katalog_info', baru); katalogBaru_(); }, 60000);
  return Math.max(0, antre.length - i);
}
/** Peta info produk per generic (di-cache gzip 6 jam, ikut versi katalog). */
function infoKatalogPeta_() {
  const k = 'katalog_info_peta_' + (PropertiesService.getScriptProperties().getProperty('ver_katalog') || '0');
  const hit = cacheAmbilBesar_(k);
  if (hit) return hit;
  const peta = {};
  read_('katalog_info').forEach(function (r) {
    if (String(r.sumber) === '-') return;
    peta[String(r.generic)] = { d: String(r.deskripsi || ''), f: String(r.fitur || ''), m: String(r.material || ''), dm: String(r.dimensi || ''),
      b: String(r.berat || ''), p: String(r.perawatan || ''), t: String(r.teknologi || ''), w: String(r.garansi || ''), a: String(r.aktivitas || ''), y: String(r.tipe || '') };
  });
  cacheSimpanBesar_(k, peta, KATALOG.CACHE_DETIK);
  return peta;
}

/** Artikel terlaris di toko 30 hari terakhir (dari DSR), hanya yang masih ada di katalog.
 *  Yang dikirim ke katalog publik HANYA urutan kode artikel — jumlah terjual tidak pernah keluar. */
function terlarisKatalog_(items) {
  const ada = {};
  items.forEach(function (it) { ada[it.g] = 1; });
  const qty = {};
  try {
    const akhir = latestDate_();
    if (!akhir) return [];
    dsrRange_(addDays_(akhir, -29), akhir).forEach(function (r) {
      if (!isSalesLine_(r)) return;
      const g = String(r.sku || '').slice(0, 9);
      if (ada[g]) qty[g] = (qty[g] || 0) + (Number(r.qty) || 0);
    });
  } catch (e) { Logger.log('terlaris katalog: ' + e); }
  return Object.keys(qty).filter(function (g) { return qty[g] > 0; }).sort(function (a, b) { return qty[b] - qty[a]; }).slice(0, 40);
}
/** Artikel paling banyak dilihat/ditanya pelanggan 7 hari terakhir (jejak anonim). Ditanya = 3 kali bobot dilihat. */
function populerKatalog_(items) {
  const ada = {};
  items.forEach(function (it) { ada[it.g] = 1; });
  const batas = addDays_(today_(), -7), skor = {};
  try {
    read_('katalog_log').forEach(function (r) {
      if (String(r.waktu).slice(0, 10) < batas) return;
      const g = String(r.generic), j = String(r.jenis);
      if (!ada[g] || (j !== 'lihat' && j !== 'tanya')) return;
      skor[g] = (skor[g] || 0) + (j === 'tanya' ? 3 : 1);
    });
  } catch (e) { Logger.log('populer katalog: ' + e); }
  return Object.keys(skor).filter(function (g) { return skor[g] >= 2; }).sort(function (a, b) { return skor[b] - skor[a]; }).slice(0, 16);
}
/** Hapus jejak lihat/tanya yang lebih tua dari LOG_HARI. */
function rapikanLogKatalog_() {
  const batas = addDays_(today_(), -KATALOG.LOG_HARI);
  const rows = read_('katalog_log');
  const sisa = rows.filter(function (r) { return String(r.waktu).slice(0, 10) >= batas; });
  if (sisa.length < rows.length) withLock_(function () { writeAll_('katalog_log', sisa); });
}

/** Penghitung sederhana per jendela waktu (cache) untuk membatasi kiriman publik. true = masih boleh. */
function kuotaPublik_(kunci, maks, detik, tambah) {
  const c = CacheService.getScriptCache();
  const k = 'kuota_' + kunci + '_' + Math.floor(Date.now() / (detik * 1000));
  const n = Number(c.get(k)) || 0;
  if (n + (tambah || 1) > maks) return false;
  c.put(k, String(n + (tambah || 1)), detik + 30);
  return true;
}

/** Artikel katalog saat ini per generic (dari cache katalog publik). */
/** Asal pengunjung katalog yang dicatat (parameter ?dari=). */
const KATALOG_ASAL_ = { qr: 1, wa: 1, ig: 1, tiktok: 1, maps: 1, fb: 1, bagi: 1, aplikasi: 1, langsung: 1 };

/** Jumlah stok tersedia (pcs) per generic dari By Bin, hanya untuk staf. */
function stokPerGeneric_() {
  const S = {};
  read_('bin').forEach(function (o) {
    if (!binKatalogOk_(o)) return;
    const sku = String(o.sku).trim(), g = String(o.generic || '').trim() || sku.slice(0, 9);
    S[g] = (S[g] || 0) + (Number(o.available) || 0);
  });
  return S;
}

/** Jumlah pelanggan "Kabari saya" yang ukurannya sudah tersedia tapi belum dikabari (untuk angka merah di menu). */
function kabariSiap_() {
  const rows = read_('katalog_tunggu').filter(function (r) { return String(r.status) === 'menunggu'; });
  if (!rows.length) return 0;
  const G = katalogPerGeneric_();
  return rows.filter(function (r) {
    const it = G[String(r.generic)];
    const w = it && it.w.filter(function (x) { return x[0] === String(r.warna); })[0];
    const u = w && w[1].filter(function (x) { return x[0] === String(r.ukuran); })[0];
    return !!(u && u[1]);
  }).length;
}

function katalogPerGeneric_() {
  const d = katalogData_(), G = {};
  d.items.forEach(function (it) { G[it.g] = it; });
  return G;
}

/* ---------- koleksi pilihan toko (tab katalog_koleksi) ---------- */
const LATAR_KOLEKSI = ['merbabu', 'awan', 'senja', 'hijau', 'puncak', 'malam'];
function koleksiOut_(r) {
  return { id: String(r.id), judul: String(r.judul || ''), sub: String(r.sub || ''), latar: String(r.latar || 'merbabu'),
    artikel: String(r.artikel || '').split(/[\s,]+/).filter(function (g) { return /^9\d{8}$/.test(g); }),
    urut: Number(r.urut) || 0, aktif: r.aktif === true || String(r.aktif).toUpperCase() === 'TRUE' };
}
/** Koleksi aktif untuk katalog publik: hanya artikel yang masih ada di toko; koleksi < 2 artikel disembunyikan. */
function koleksiAktif_(items) {
  const ada = {};
  items.forEach(function (it) { ada[it.g] = 1; });
  return read_('katalog_koleksi').map(koleksiOut_).filter(function (k) { return k.aktif && k.judul; })
    .map(function (k) { return { id: k.id, j: k.judul, s: k.sub, bg: k.latar, g: k.artikel.filter(function (g) { return ada[g]; }), u: k.urut }; })
    .filter(function (k) { return k.g.length >= 2; })
    .sort(function (a, b) { return a.u - b.u; });
}

/* ---------- Sinkron otomatis dari web Promo Eigerindo (promo-eigerindo.github.io/Promo) ----------
 * Tiap jam: masuk sebagai toko (No Site, tanpa kata sandi), baca promo & list artikel bulan berjalan.
 * Hasil: (1) promo yang berlaku untuk toko ini & layak dilihat pelanggan → tab katalog_promo (sumber 'promoweb'),
 *        (2) harga promo per SKU (Store Selected, Outlive, dst.) + list New Arrival → promo_bulanan.json (dipakai katalog & New Arrival). */
const PROMOWEB_API = 'https://script.google.com/macros/s/AKfycbxBIjchCsEycRPe3Omk5MZ9Jcfn5li98ccXjCFeRUR_6GTXxL60ziPXoil5XhlWimfMaA/exec';
const PROMOWEB_INTERNAL = /ongkir|endless\s*aisle|kupon|coupon|karyawan|employee|affiliat|easap|tax\s*invoice|voucher\s*eigerindo|reward\s*ra|insentif/i;
function promoWebJson_(r) {
  let j = null;
  try { j = JSON.parse(r.getContentText()); } catch (e) { throw new Error('Web promo tidak menjawab (' + r.getResponseCode() + ')'); }
  if (j && j.error) throw new Error('Web promo: ' + (j.message || j.error));
  return j;
}
function promoWebGet_(a, token, extra) {
  const q = ['a=' + encodeURIComponent(a), 't=' + encodeURIComponent(token)];
  Object.keys(extra || {}).forEach(function (k) { q.push(k + '=' + encodeURIComponent(extra[k])); });
  return promoWebJson_(UrlFetchApp.fetch(PROMOWEB_API + '?' + q.join('&'), { muteHttpExceptions: true, followRedirects: true }));
}
/** Promo ini berlaku untuk toko kita? Hasil: null (tidak) atau { ranges } (periode khusus toko bila ada di tabel toko terpilih).
 *  tipe = jenis toko kita (mis. 'Store', 'Flagship', 'EAS', 'Showroom') untuk promo yang hanya berlaku di jenis toko tertentu. */
function promoWebBerlaku_(p, tipe) {
  const site = String(p.site || 'reguler').toLowerCase(), bl = String(p.berlaku || '');
  const ranges = (p.ranges || []).filter(function (r) { return r && /^\d{4}-\d{2}-\d{2}$/.test(r[0]) && /^\d{4}-\d{2}-\d{2}$/.test(r[1]); });
  let baris = null;
  (p.extra || []).forEach(function (x) { (x && x.table || []).forEach(function (row) { if (String(row[0]).trim() === CFG.STORE) baris = row; }); });
  if (baris) return { ranges: ranges, periodeToko: site === 'selected' ? String(baris[baris.length - 1] || '') : '' };
  if (site === 'selected') return null;
  const UMUM = /store\s*reguler|toko\s*reguler|all\s*site|all\s*store|semua\s*toko|seluruh\s*toko/i;
  if (/flagship/i.test(bl) && /\beas\b/i.test(bl) && /showroom/i.test(bl) && !/sesuai\s*list|terpilih/i.test(bl)) return { ranges: ranges }; // "All Flagship, EAS, Showroom" = semua toko reguler
  if (site === 'bazaar' && !UMUM.test(bl)) return null;
  if (/hanya\s+(untuk\s+)?(bazaar|factory|fs\b)/i.test(bl)) return null;
  if (/sesuai\s*list|toko\s*terpilih|\b\d+\s*toko\b/i.test(bl) && !UMUM.test(bl)) return null; // daftar toko tidak memuat toko kita
  if (/flagship|\beas\b|showroom|factory|\bfs\b|bazaar|outlet/i.test(bl) && !UMUM.test(bl)) {
    if (!tipe || bl.toLowerCase().indexOf(String(tipe).toLowerCase()) < 0) return null;
  }
  return { ranges: ranges };
}
function promoWebMin_(v) {
  if (v === '' || v == null) return '';
  const n = Number(v);
  if (n > 0) return 'Min. belanja Rp' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const t = String(v).trim();
  return !t || /tidak\s*ada|^-$/i.test(t) ? '' : 'Min. belanja ' + t.slice(0, 60);
}
/** Kata penting untuk mencocokkan nama folder materi dengan judul promo. */
function promoWebKata_(t) {
  const BUANG = { promo: 1, disc: 1, diskon: 1, up: 1, to: 1, the: 1, all: 1, item: 1, items: 1, min: 1, trans: 1, trx: 1, dan: 1, untuk: 1, spesial: 1, harga: 1, digital: 1, print: 1 };
  return String(t || '').toLowerCase().replace(/(\d+)\s*%/g, '$1').split(/[^a-z0-9]+/).filter(function (w) { return w && !BUANG[w] && (w.length >= 3 || /\d/.test(w)); });
}
/** Foto KV resmi tiap promo dari folder Materi Promo (web Promo Eigerindo): salinan publik di Drive Basecamp.
 *  Hasil: { idBarisKatalog: { m: url mobile (1024x512), d: url desktop (1192x460), n: nama folder } } */
function promoWebKv_(D, rows) {
  const bulan = today_().slice(0, 7), L = D.materi || [];
  const mat = L.filter(function (x) { return x.key === bulan; })[0] || L.filter(function (x) { return x.key === bulan.slice(0, 4); })[0];
  const fid = mat && (String(mat.url).match(/folders\/([\w-]{10,})/) || [])[1];
  if (!fid) return {};
  let root = DriveApp.getFolderById(fid);
  if (String(mat.key).length === 4) { // folder setahun → cari folder bulan ("12 DES - RETAIL")
    const nb = Number(bulan.slice(5)), it = root.getFolders();
    let ketemu = null;
    while (it.hasNext()) { const f = it.next(); if (new RegExp('^0?' + nb + '\\b').test(f.getName())) ketemu = f; }
    if (!ketemu) return {};
    root = ketemu;
  }
  const props = PropertiesService.getScriptProperties();
  let cache = {}; try { cache = JSON.parse(props.getProperty('PROMOWEB_KVCACHE') || '{}'); } catch (e) {}
  const tujuan = (function () { const s = folderSistem_(), it = s.getFoldersByName('Promo KV'); return it.hasNext() ? it.next() : s.createFolder('Promo KV'); })();
  const publik = function (src) {
    const c = cache[src.getId()], upd = String(src.getLastUpdated().getTime());
    if (c && c.upd === upd) { try { if (!DriveApp.getFileById(c.id).isTrashed()) return c.id; } catch (e) {} }
    const f = src.makeCopy(src.getName(), tujuan);
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    cache[src.getId()] = { id: f.getId(), upd: upd };
    return f.getId();
  };
  const url = function (id) { return 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1280'; };
  const hasil = {}, dipakai = {}, sudah = {};
  const it = root.getFolders();
  while (it.hasNext()) {
    const k = it.next(), kata = promoWebKata_(k.getName());
    if (!kata.length) continue;
    // promo paling cocok (semua kata penting folder ada di judul)
    let best = null, skor = 0;
    rows.forEach(function (r) {
      const jk = promoWebKata_(r.judul).join(' ');
      const n = kata.filter(function (w) { return (' ' + jk + ' ').indexOf(' ' + w + ' ') >= 0; }).length / kata.length;
      if (n > skor) { skor = n; best = r; }
    });
    if (!best || skor < 0.99) continue;
    let dig = k; const sub = k.getFolders();
    while (sub.hasNext()) { const f = sub.next(); if (/digital/i.test(f.getName())) dig = f; }
    let m = null, d = null; const fi = dig.getFiles();
    while (fi.hasNext()) {
      const f = fi.next();
      if (!/^image\//.test(f.getMimeType())) continue;
      const n = f.getName();
      if (/1024\s*x\s*512|app\s*push/i.test(n)) m = f;
      else if (/1192\s*x\s*460|web\s*eac/i.test(n)) d = f;
    }
    if (!m && !d) continue;
    const base = String(best.id).replace(/-\d+$/, '');
    if (sudah[base]) continue;
    sudah[base] = 1;
    const mId = publik(m || d), dId = d ? publik(d) : mId;
    dipakai[mId] = 1; dipakai[dId] = 1;
    rows.forEach(function (r) { if (String(r.id).replace(/-\d+$/, '') === base) hasil[r.id] = { m: url(mId), d: url(dId), n: k.getName() }; });
  }
  // salinan yang sudah tidak dipakai dibuang ke sampah (folder milik Basecamp)
  const lama = tujuan.getFiles();
  while (lama.hasNext()) { const f = lama.next(); if (!dipakai[f.getId()]) f.setTrashed(true); }
  Object.keys(cache).forEach(function (k) { if (!dipakai[cache[k].id]) delete cache[k]; });
  props.setProperty('PROMOWEB_KVCACHE', JSON.stringify(cache));
  return hasil;
}

/** Judul ramah pelanggan: buang istilah internal (SMDS, Nasional & On Branch). */
function promoWebJudul_(t) {
  return String(t || '').replace(/^SMDS\b/i, 'Harga Spesial Produk Pilihan').replace(/\s*\((nasional|on branch)[^)]*\)/ig, '').replace(/\s{2,}/g, ' ').trim().slice(0, 120);
}
function promoWebRingkas_(p) {
  const ket = (p.ket || []).map(String).filter(function (k) { return k && !/TIPS KASIR|^List:|💡|kasir|SAP|POS\b|kode promo|promo code/i.test(k); });
  return ket.slice(0, 3).join(' · ').slice(0, 600);
}
function promoWebSync_(paksa) {
  const props = PropertiesService.getScriptProperties();
  const login = promoWebJson_(UrlFetchApp.fetch(PROMOWEB_API, { method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true, followRedirects: true,
    payload: JSON.stringify({ a: 'login', site: CFG.STORE, pw: '', ua: 'Basecamp 2299 (sinkron promo otomatis)' }) }));
  if (!login.token) throw new Error('Web promo: gagal masuk sebagai toko ' + CFG.STORE);
  const boot = promoWebGet_('boot', login.token);
  const D = boot.data || {}, bulan = today_().slice(0, 7), hari = today_();
  const tanda = String(boot.rev || '') + '|' + hari;
  if (!paksa && props.getProperty('PROMOWEB_TANDA') === tanda) return { berubah: false, cek: now_() };
  const promos = (D.promos || []).filter(function (p) { return String(p.month || '').slice(0, 7) === bulan || String(p.id || '').indexOf(bulan) === 0; });
  const tipe = props.getProperty('PROMOWEB_TIPE') || '';
  let dibuang = {}; try { dibuang = JSON.parse(props.getProperty('PROMOWEB_BUANG') || '{}'); } catch (e) {}
  // 1) promo untuk katalog pelanggan
  const pakai = {}, untukKatalog = [], dilewati = [];
  promos.forEach(function (p) {
    const b = promoWebBerlaku_(p, tipe);
    if (!b) dilewati.push(String(p.title || '').slice(0, 60));
    if (!b) return;
    pakai[String(p.id)] = { p: p, ranges: b.ranges };
    if (PROMOWEB_INTERNAL.test(String(p.title || ''))) return;
    b.ranges.forEach(function (r, i) {
      if (r[1] < hari) return;
      const id = 'pw' + String(p.id).replace(/[^\w-]/g, '').slice(-18) + (b.ranges.length > 1 ? '-' + i : '');
      if (dibuang[id]) return;
      const min = promoWebMin_(p.minTrx);
      untukKatalog.push({ id: id,
        judul: promoWebJudul_(p.title), jenis: String(p.cat || 'Reguler').slice(0, 20),
        mulai: r[0], selesai: r[1], syarat: [min, b.periodeToko ? 'Periode toko: ' + b.periodeToko : ''].filter(String).join(' · '),
        produk: /sheet|list\b|^artikel/i.test(String(p.produk || '')) ? 'Produk pilihan bertanda harga promo' : String(p.produk || '').slice(0, 200), ket: promoWebRingkas_(p), aktif: 'ya', diubah: now_(), oleh: 'otomatis', sumber: 'promoweb' });
    });
  });
  // 1b) foto KV resmi (folder Materi Promo → bulan → kampanye → DIGITAL) untuk banner katalog
  let kv = {};
  try { kv = promoWebKv_(D, untukKatalog); } catch (e) { Logger.log('promo kv: ' + e); }
  // 2) list artikel → harga promo per SKU & New Arrival
  const art = promoWebGet_('art', login.token, { m: bulan, v: Date.now() });
  const lists = art.lists || [], sel = {}, naRaw = [], pakaiList = [];
  const aktifHariIni = function (id) { const x = pakai[id]; return x && x.ranges.some(function (r) { return r[0] <= hari && hari <= r[1]; }); };
  lists.forEach(function (l) {
    const cols = (l.cols || []).map(function (c) { return String(c).toLowerCase(); }), rows = l.rows || [];
    const off = 2; // baris = [sku, nama, ...kolom]
    if (/new\s*prod|new\s*arrival/i.test(String(l.name || ''))) {
      const iC = cols.indexOf('cross-site'), i2 = cols.indexOf('lv2-description'), i3 = cols.indexOf('lv3-description'), i4 = cols.indexOf('lv4-description');
      rows.forEach(function (r) { if (/^\d{9,13}$/.test(String(r[0]))) naRaw.push([String(r[0]), iC >= 0 ? String(r[iC + off] || '') : '', String(r[1] || '').slice(0, 120), i2 >= 0 ? String(r[i2 + off] || '') : '', i3 >= 0 ? String(r[i3 + off] || '') : '', i4 >= 0 ? String(r[i4 + off] || '') : '']); });
      pakaiList.push(l.name + ' (' + rows.length + ')');
      return;
    }
    if (!l.promoId || !aktifHariIni(String(l.promoId))) return;
    const pc = Number(l.pc), dc = Number(l.dc), iN = cols.indexOf('netto'), iR = cols.indexOf('remark');
    if (!(pc >= 0) || !(dc >= 0 || Number(l.dfix) > 0)) return;
    let n = 0;
    rows.forEach(function (r) {
      const sku = String(r[0]);
      if (!/^\d{9,13}$/.test(sku)) return;
      const harga = Number(r[pc + off]) || 0;
      let disc = dc >= 0 ? Number(r[dc + off]) || 0 : Number(l.dfix) || 0;
      if (disc > 1) disc = disc / 100;
      if (!harga || !(disc > 0) || disc >= 1) return;
      const netto = iN >= 0 && Number(r[iN + off]) > 0 ? Number(r[iN + off]) : Math.round(harga * (1 - disc));
      if (!sel[sku] || netto < sel[sku][1]) { sel[sku] = [disc, netto, harga, iR >= 0 ? String(r[iR + off] || '') : '']; n++; }
    });
    pakaiList.push(l.name + ' (' + n + ')');
  });
  // harga New Arrival dari master artikel
  const M = {}; read_('master').forEach(function (m) { M[String(m.varian)] = Number(m.harga) || 0; });
  const na = naRaw.map(function (r) { return r.concat([M[r[1]] || 0]); });
  props.setProperty('PROMOWEB_KV', JSON.stringify(kv));
  const hasil = { kv: Object.keys(kv).length, promoKatalog: untukKatalog.length, berlaku: Object.keys(pakai).length, total: promos.length, sel: Object.keys(sel).length, na: na.length, list: pakaiList, dilewati: dilewati, tipe: tipe };
  withLock_(function () {
    if (na.length || Object.keys(sel).length) {
      const P = { bulan: bulan, file: 'Web Promo Eigerindo (otomatis)', waktu: now_(), oleh: 'Sinkron otomatis', na: na, sel: sel, sumber: 'promoweb' };
      const isi = JSON.stringify(P), f = promoFile_();
      if (f) f.setContent(isi); else folderSistem_().createFile(Utilities.newBlob(isi, 'application/json', PROMO_FILE));
      props.setProperty('PROMO_VER', String(Number(props.getProperty('PROMO_VER') || 0) + 1));
    }
    if (untukKatalog.length || promos.length) {
      const tetap = read_('katalog_promo').filter(function (r) { return String(r.sumber) === 'manual'; });
      const adaManual = {}; tetap.forEach(function (r) { adaManual[String(r.id)] = 1; }); // promo otomatis yang sudah diubah admin tidak ditimpa
      writeAll_('katalog_promo', tetap.concat(untukKatalog.filter(function (r) { return !adaManual[r.id]; })));
    }
    katalogBaru_();
  }, 60000);
  props.setProperty('PROMOWEB_TANDA', tanda);
  props.setProperty('PROMOWEB_INFO', JSON.stringify(Object.assign({ waktu: now_(), rev: String(boot.rev || '') }, hasil)));
  return Object.assign({ berubah: true }, hasil);
}

/** Bisa dijalankan manual dari editor Apps Script (Run → sinkronPromoWeb). */
function sinkronPromoWeb() { const r = promoWebSync_(true); Logger.log(JSON.stringify(r)); return r; }

/* ---------- promo umum toko (tab katalog_promo) ---------- */
function promoTokoOut_(r) {
  return { id: String(r.id), sumber: String(r.sumber || ''), judul: String(r.judul || ''), jenis: String(r.jenis || ''), mulai: toIsoDate_(r.mulai) || String(r.mulai || ''),
    selesai: toIsoDate_(r.selesai) || String(r.selesai || ''), syarat: String(r.syarat || ''), produk: String(r.produk || ''), ket: String(r.ket || ''), aktif: String(r.aktif || 'ya') };
}
/** Promo yang ditampilkan ke pelanggan: aktif dan belum berakhir (yang akan datang ikut, status dihitung di halaman). */
function promoTokoAktif_() {
  const t = today_();
  let kv = {}; try { kv = JSON.parse(PropertiesService.getScriptProperties().getProperty('PROMOWEB_KV') || '{}'); } catch (e) {}
  return read_('katalog_promo').map(promoTokoOut_).map(function (p) { if (kv[p.id]) p.kv = { m: kv[p.id].m, d: kv[p.id].d }; return p; })
    .filter(function (p) { return p.judul && p.aktif !== 'tidak' && (!p.selesai || p.selesai >= t); })
    .sort(function (a, b) { return (a.mulai > t ? 1 : 0) - (b.mulai > t ? 1 : 0) || (a.selesai < b.selesai ? -1 : 1); });
}

Object.assign(API, {
  /** Admin: semua promo toko (termasuk yang sudah lewat / dinonaktifkan). */
  katalogPromoList: function (req) {
    auth_(req, true);
    return read_('katalog_promo').map(promoTokoOut_).sort(function (a, b) { return a.selesai < b.selesai ? 1 : -1; });
  },
  /** Admin: status sinkron web Promo Eigerindo. */
  promoWebInfo: function (req) {
    auth_(req, true);
    const props = PropertiesService.getScriptProperties();
    let x = null; try { x = JSON.parse(props.getProperty('PROMOWEB_INFO') || 'null'); } catch (e) {}
    return { info: x, tipe: props.getProperty('PROMOWEB_TIPE') || '' };
  },
  /** Admin: jenis toko kita untuk promo yang hanya berlaku di jenis toko tertentu (Flagship/EAS/Showroom). */
  promoWebTipe: function (req) {
    const u = auth_(req, true), t = String(req.tipe || '');
    if (['', 'Store', 'Flagship', 'EAS', 'Showroom'].indexOf(t) < 0) throw new Error('Jenis toko tidak dikenal');
    PropertiesService.getScriptProperties().setProperty('PROMOWEB_TIPE', t);
    log_(u.username, 'jenis toko promo', t || '(kosong)');
    return promoWebSync_(true);
  },
  /** Admin: sinkron sekarang dari web Promo Eigerindo. */
  promoWebSegarkan: function (req) {
    const u = auth_(req, true);
    const r = promoWebSync_(true);
    log_(u.username, 'sinkron promo web', r.promoKatalog + ' promo katalog · ' + r.sel + ' SKU harga promo · ' + r.na + ' New Arrival');
    return r;
  },
  /** Admin: tambah / ubah satu promo toko. */
  katalogPromoSimpan: function (req) {
    const u = auth_(req, true), p = req.promo || {};
    const judul = String(p.judul || '').trim().slice(0, 120);
    const mulai = toIsoDate_(p.mulai), selesai = toIsoDate_(p.selesai);
    if (!judul) throw new Error('Nama promo wajib diisi');
    if (!mulai || !selesai) throw new Error('Tanggal mulai dan selesai wajib diisi');
    if (selesai < mulai) throw new Error('Tanggal selesai tidak boleh sebelum tanggal mulai');
    const id = String(p.id || '') || Utilities.getUuid().slice(0, 8);
    const row = { id: id, judul: judul, jenis: String(p.jenis || 'Reguler').slice(0, 20), mulai: mulai, selesai: selesai,
      syarat: String(p.syarat || '').slice(0, 200), produk: String(p.produk || '').slice(0, 200), aktif: p.aktif === 'tidak' ? 'tidak' : 'ya', diubah: now_(), oleh: u.username, sumber: 'manual' };
    withLock_(function () {
      if (!updateRow_('katalog_promo', 'id', id, row)) append_('katalog_promo', row);
      katalogBaru_();
    });
    log_(u.username, 'promo katalog', judul + ' · ' + mulai + ' s/d ' + selesai);
    return promoTokoOut_(row);
  },
  /** Admin: impor promo dari menu Info Promo (Juknis) Integrated Hub lewat bookmark "Kirim promo ke katalog".
   *  Semua promo hasil impor sebelumnya diganti; promo yang diisi manual tidak disentuh. */
  katalogPromoImpor: function (req) {
    const u = auth_(req, true);
    const list = (req.promos || []).slice(0, 60).map(function (p) {
      return { judul: String(p.judul || '').trim().slice(0, 120), jenis: String(p.jenis || 'Reguler').slice(0, 20), mulai: toIsoDate_(p.mulai), selesai: toIsoDate_(p.selesai),
        syarat: String(p.syarat || '').slice(0, 200), produk: String(p.produk || '').slice(0, 200), ket: String(p.ket || '').slice(0, 600) };
    }).filter(function (p) { return p.judul && p.mulai && p.selesai && p.selesai >= p.mulai; });
    if (!list.length) throw new Error('Tidak ada promo yang terbaca. Pastikan halaman Info Promo (Juknis) sudah terbuka.');
    const sumber = req.sumber === 'juknis' ? 'juknis' : 'hub';
    withLock_(function () {
      const tetap = read_('katalog_promo').filter(function (r) { return String(r.sumber) === 'manual'; });
      const baru = list.map(function (p, i) {
        return { id: 'hub' + Utilities.formatDate(new Date(), CFG.TZ, 'yyMMddHHmm') + i, judul: p.judul, jenis: p.jenis, mulai: p.mulai, selesai: p.selesai,
          syarat: p.syarat, produk: p.produk, ket: p.ket, aktif: 'ya', diubah: now_(), oleh: u.username, sumber: sumber };
      });
      writeAll_('katalog_promo', tetap.concat(baru));
      katalogBaru_();
    });
    log_(u.username, 'impor promo katalog', list.length + ' promo dari ' + (sumber === 'juknis' ? 'Juknis PDF' + (req.file ? ' ' + String(req.file).slice(0, 80) : '') : 'Integrated Hub'));
    return { jumlah: list.length, promos: list };
  },

  /** Admin: hapus satu promo toko. */
  katalogPromoHapus: function (req) {
    const u = auth_(req, true), id = String(req.id || '');
    if (/^pw/.test(id)) {
      const props = PropertiesService.getScriptProperties();
      let b = {}; try { b = JSON.parse(props.getProperty('PROMOWEB_BUANG') || '{}'); } catch (e) {}
      b[id] = today_(); props.setProperty('PROMOWEB_BUANG', JSON.stringify(b));
    }
    withLock_(function () {
      writeAll_('katalog_promo', read_('katalog_promo').filter(function (r) { return String(r.id) !== id; }));
      katalogBaru_();
    });
    log_(u.username, 'hapus promo katalog', id);
    return true;
  },

  /** PUBLIK (tanpa login): data katalog untuk pelanggan. Tanpa jumlah stok. */
  katalog: function () { return katalogData_(); },

  /** PUBLIK: info resmi satu produk (deskripsi, fitur, material, teknologi, perawatan). */
  katalogInfo: function (req) {
    const g = String(req.g || '');
    if (!/^9\d{8}$/.test(g)) throw new Error('Kode artikel tidak valid.');
    const x = infoKatalogPeta_()[g];
    if (!x) return null;
    let t = [];
    try { t = x.t ? JSON.parse(x.t) : []; } catch (e) { t = []; }
    return { d: x.d, f: x.f, m: x.m, dm: x.dm, b: x.b, p: x.p, t: t, w: x.w, a: x.a, y: x.y };
  },

  /** PUBLIK: semua info produk sekaligus — dipakai workflow situs katalog untuk membuat salinan statis per artikel. */
  katalogInfoSemua: function () {
    const P = infoKatalogPeta_(), out = {};
    Object.keys(P).forEach(function (g) {
      const x = P[g]; let t = [];
      try { t = x.t ? JSON.parse(x.t) : []; } catch (e) { t = []; }
      out[g] = { d: x.d, f: x.f, m: x.m, dm: x.dm, b: x.b, p: x.p, t: t, w: x.w, a: x.a, y: x.y };
    });
    return out;
  },

  /** PUBLIK: jejak anonim dari katalog. e = [[generic, 'l'|'t'], ...] (maks 25 per kiriman). Tanpa data pribadi. */
  katalogCatat: function (req) {
    const e = Array.isArray(req.e) ? req.e.slice(0, 25) : [];
    const bersihKata = function (k) { return String(k || '').toLowerCase().replace(/[^a-z0-9 .\-\/]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); };
    const kodeUk = function (k) { return String(k || '').toUpperCase().replace(/[^A-Z0-9.\/\-]/g, '').slice(0, 10); };
    const ok = e.filter(function (x) {
      return Array.isArray(x) && ((/^9\d{8}$/.test(String(x[0])) && (x[1] === 'l' || x[1] === 't')) || (x[0] === 'qr' && x[1] === 's') || (x[1] === 'c' && bersihKata(x[0]).length >= 2) ||
        (x[1] === 'k' && /^9\d{8}$/.test(String(x[0])) && kodeUk(x[2]) && kodeUk(x[3])) || (x[1] === 'd' && KATALOG_ASAL_[String(x[0])]));
    }).map(function (x) {
      if (x[1] === 'k') return [String(x[0]) + '|' + kodeUk(x[2]) + '|' + kodeUk(x[3]), 'k'];
      if (x[1] === 's') return ['qr', 'd']; // scan QR = asal "qr"
      return x;
    });
    if (!ok.length) return 0;
    if (!kuotaPublik_('catat', KATALOG.LOG_MAKS_MENIT, 60, ok.length)) return 0; // diam-diam diabaikan bila banjir
    const w = now_();
    withLock_(function () { appendRows_('katalog_log', ok.map(function (x) {
      if (x[1] === 'c') return { waktu: w, generic: bersihKata(x[0]), jenis: 'cari kosong' };
      if (x[1] === 'd') return { waktu: w, generic: String(x[0]), jenis: x[0] === 'qr' ? 'scan qr' : 'datang' };
      return { waktu: w, generic: String(x[0]), jenis: x[1] === 't' ? 'tanya' : x[1] === 'k' ? 'ukuran kosong' : 'lihat' };
    })); }, 10000);
    return ok.length;
  },

  /** PUBLIK: pelanggan minta dikabari saat ukuran yang kosong tersedia lagi. */
  katalogTunggu: function (req) {
    if (req.situs) throw new Error('Permintaan ditolak'); // kolom jebakan bot (disembunyikan di halaman)
    const nama = String(req.nama || '').replace(/[<>\n\r\t]/g, ' ').trim().slice(0, 40);
    let wa = String(req.wa || '').replace(/[^\d+]/g, '');
    if (/^\+?62/.test(wa)) wa = '0' + wa.replace(/^\+?62/, '');
    if (nama.length < 2) throw new Error('Isi nama Anda.');
    if (!/^08\d{8,12}$/.test(wa)) throw new Error('Nomor WhatsApp tidak valid. Contoh: 0812xxxxxxx');
    const g = String(req.g || ''), warna = String(req.warna || '').slice(0, 30), ukuran = String(req.ukuran || '').slice(0, 10);
    const it = katalogPerGeneric_()[g];
    if (!it) throw new Error('Artikel tidak ditemukan.');
    const w = it.w.filter(function (x) { return x[0] === warna; })[0];
    const u = w && w[1].filter(function (x) { return x[0] === ukuran; })[0];
    if (!u) throw new Error('Pilihan warna/ukuran tidak ditemukan.');
    if (u[1]) throw new Error('Ukuran ini sedang tersedia. Silakan tanya langsung lewat WhatsApp.');
    const batas = addDays_(today_(), -30);
    const dobel = read_('katalog_tunggu').some(function (r) {
      return String(r.wa) === wa && String(r.generic) === g && String(r.warna) === warna && String(r.ukuran) === ukuran && String(r.status) === 'menunggu' && String(r.waktu).slice(0, 10) >= batas;
    });
    if (dobel) return { sudah: true };
    if (!kuotaPublik_('tunggu', KATALOG.TUNGGU_MAKS_JAM, 3600)) throw new Error('Sedang banyak permintaan. Coba lagi nanti atau hubungi toko lewat WhatsApp.');
    withLock_(function () {
      appendRows_('katalog_tunggu', [{ id: 'tg' + Date.now().toString(36), waktu: now_(), nama: nama, wa: "'" + wa, generic: g, artikel: it.n, warna: warna, ukuran: ukuran, status: 'menunggu', diubah: '', oleh: '' }]);
    });
    return { ok: true };
  },

  /** Staf: daftar pelanggan yang menunggu ukuran, ditandai bila ukurannya sudah tersedia lagi. */
  katalogTungguList: function (req) {
    auth_(req);
    const G = katalogPerGeneric_();
    const rows = read_('katalog_tunggu').filter(function (r) { return String(r.status) === 'menunggu'; }).map(function (r) {
      const it = G[String(r.generic)];
      const w = it && it.w.filter(function (x) { return x[0] === String(r.warna); })[0];
      const u = w && w[1].filter(function (x) { return x[0] === String(r.ukuran); })[0];
      return { id: String(r.id), waktu: String(r.waktu), nama: String(r.nama), wa: String(r.wa).replace(/^'/, ''), generic: String(r.generic), artikel: String(r.artikel),
        warna: String(r.warna), ukuran: String(r.ukuran), tersedia: !!(u && u[1]) };
    });
    rows.sort(function (a, b) { return (b.tersedia - a.tersedia) || (a.waktu < b.waktu ? -1 : 1); });
    return rows;
  },

  /** Staf: tandai permintaan sudah dihubungi / dibatalkan. */
  katalogTungguSelesai: function (req) {
    const u = auth_(req), id = String(req.id || ''), st = req.status === 'batal' ? 'batal' : 'dihubungi';
    withLock_(function () {
      const rows = read_('katalog_tunggu');
      rows.forEach(function (r) { if (String(r.id) === id) { r.status = st; r.diubah = now_(); r.oleh = u.username; } });
      writeAll_('katalog_tunggu', rows);
    });
    log_(u.username, 'katalog kabari pelanggan', id + ' ' + st);
    return true;
  },

  /** Admin: daftar koleksi pilihan toko. */
  katalogKoleksiList: function (req) {
    auth_(req, true);
    return read_('katalog_koleksi').map(koleksiOut_).sort(function (a, b) { return a.urut - b.urut; });
  },

  /** Admin: tambah / ubah koleksi. */
  katalogKoleksiSimpan: function (req) {
    const u = auth_(req, true), k = req.koleksi || {};
    const judul = String(k.judul || '').trim().slice(0, 50);
    if (!judul) throw new Error('Judul koleksi wajib diisi.');
    const artikel = (Array.isArray(k.artikel) ? k.artikel : String(k.artikel || '').split(/[\s,]+/)).map(String).filter(function (g) { return /^9\d{8}$/.test(g); });
    const unik = artikel.filter(function (g, i) { return artikel.indexOf(g) === i; }).slice(0, 60);
    if (unik.length < 2) throw new Error('Pilih minimal 2 artikel.');
    const latar = LATAR_KOLEKSI.indexOf(String(k.latar)) >= 0 ? String(k.latar) : 'merbabu';
    let id = String(k.id || '');
    withLock_(function () {
      const rows = read_('katalog_koleksi');
      const baris = { judul: judul, sub: String(k.sub || '').trim().slice(0, 80), latar: latar, artikel: unik.join(' '),
        urut: Number(k.urut) || 0, aktif: k.aktif !== false, diubah: now_(), oleh: u.username };
      const ada = id && rows.filter(function (r) { return String(r.id) === id; })[0];
      if (ada) Object.keys(baris).forEach(function (x) { ada[x] = baris[x]; });
      else { id = 'kol' + Date.now().toString(36); baris.id = id; if (!baris.urut) baris.urut = rows.length + 1; rows.push(baris); }
      writeAll_('katalog_koleksi', rows);
      katalogBaru_();
    });
    log_(u.username, 'simpan koleksi katalog', judul);
    return { id: id };
  },

  /** Admin: hapus koleksi (baris di tab katalog_koleksi). */
  katalogKoleksiHapus: function (req) {
    const u = auth_(req, true), id = String(req.id || '');
    withLock_(function () {
      writeAll_('katalog_koleksi', read_('katalog_koleksi').filter(function (r) { return String(r.id) !== id; }));
      katalogBaru_();
    });
    log_(u.username, 'hapus koleksi katalog', id);
    return true;
  },

  /** Staf: gambar produk / foto alam sebagai data URL agar bisa digambar di kanvas poster (hanya dari sumber yang diizinkan). */
  katalogGambar: function (req) {
    auth_(req);
    const url = String(req.url || '');
    if (!/^https:\/\/(d1yutv2xslo29o\.cloudfront\.net|images\.unsplash\.com|lh3\.googleusercontent\.com)\//.test(url)) throw new Error('Sumber gambar tidak diizinkan.');
    const c = CacheService.getScriptCache(), k = 'img_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, url)).slice(0, 22);
    const lama = c.get(k);
    if (lama) return lama;
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Gambar tidak bisa diambil (' + r.getResponseCode() + ').');
    const b = r.getBlob();
    const tipe = b.getContentType() || 'image/jpeg';
    const data = 'data:' + tipe + ';base64,' + Utilities.base64Encode(b.getBytes());
    if (data.length < 95000) c.put(k, data, 21600);
    return data;
  },

  /** Admin: artikel paling sering dilihat dan ditanya di katalog (hari = 7/30/90). */
  katalogStatistik: function (req) {
    auth_(req, true);
    const hari = [7, 30, 90].indexOf(Number(req.hari)) >= 0 ? Number(req.hari) : 30;
    const batas = addDays_(today_(), -hari + 1);
    const H = {}, perHari = {}, CK = {}, UK = {}, ASAL = {};
    let lihat = 0, tanya = 0, scan = 0;
    read_('katalog_log').forEach(function (r) {
      const t = String(r.waktu).slice(0, 10);
      if (t < batas) return;
      const j = String(r.jenis), k = String(r.generic);
      const ph = perHari[t] || (perHari[t] = { l: 0, t: 0, d: 0 });
      if (j === 'scan qr') { scan++; ASAL.qr = (ASAL.qr || 0) + 1; ph.d++; return; }
      if (j === 'datang') { ASAL[k] = (ASAL[k] || 0) + 1; ph.d++; return; }
      if (j === 'cari kosong') { CK[k] = (CK[k] || 0) + 1; return; }
      if (j === 'ukuran kosong') { UK[k] = (UK[k] || 0) + 1; return; }
      const x = H[k] || (H[k] = { l: 0, t: 0 });
      if (j === 'tanya') { x.t++; tanya++; ph.t++; } else { x.l++; lihat++; ph.l++; }
    });
    const G = katalogPerGeneric_(), STOK = stokPerGeneric_();
    const daftar = Object.keys(H).map(function (g) {
      const it = G[g] || {};
      return { g: g, n: it.n || '(tidak ada di toko)', k4: it.k4 || '', lihat: H[g].l, tanya: H[g].t, ada: !!G[g], stok: STOK[g] || 0 };
    });
    const top = function (k) { return daftar.filter(function (x) { return x[k]; }).sort(function (a, b) { return b[k] - a[k]; }).slice(0, 20); };
    const cariKosong = Object.keys(CK).sort(function (a, b) { return CK[b] - CK[a]; }).slice(0, 30).map(function (k) { return { kata: k, n: CK[k] }; });
    const ukuranKosong = Object.keys(UK).map(function (k) {
      const p = k.split('|'), it = G[p[0]] || {};
      const w = (it.w || []).filter(function (x) { return x[0] === p[1]; })[0];
      const u = w && w[1].filter(function (x) { return x[0] === p[2]; })[0];
      return { g: p[0], n: it.n || '(tidak ada di toko)', warna: p[1], ukuran: p[2], n2: UK[k], datang: !!(u && u[1]), stok: STOK[p[0]] || 0 };
    }).sort(function (a, b) { return b.n2 - a.n2; }).slice(0, 40);
    const asal = Object.keys(ASAL).sort(function (a, b) { return ASAL[b] - ASAL[a]; }).map(function (k) { return { asal: k, n: ASAL[k] }; });
    // isi hari yang kosong supaya grafik tidak bolong
    const hariList = [];
    for (let d = batas; d <= today_(); d = addDays_(d, 1)) hariList.push(d);
    return { hari: hari, lihat: lihat, tanya: tanya, scan: scan, artikel: daftar.length, cariKosong: cariKosong, topLihat: top('lihat'), topTanya: top('tanya'),
      ukuranKosong: ukuranKosong, asal: asal,
      perHari: hariList.map(function (t) { const x = perHari[t] || { l: 0, t: 0, d: 0 }; return [t, x.l, x.t, x.d]; }) };
  },

  /** Admin: daftar artikel katalog + status foto. */
  katalogFotoList: function (req) {
    auth_(req, true);
    const d = katalogSusun_(false), F = {};
    read_('katalog_foto').forEach(function (f) { F[String(f.generic)] = f; });
    if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'cariFotoKatalog'; })) { try { pasangCariFoto_(); } catch (e) { Logger.log(e); } }
    return {
      items: d.items.map(function (it) {
        const f = F[it.g] || {};
        return { g: it.g, n: it.n, k3: it.k3, k4: it.k4, f: f.foto ? String(f.foto).split(/\s+/) : [], sumber: String(f.sumber || ''), status: String(f.status || 'belum dicek'), dicek: String(f.dicek || ''), url: String(f.url || '') };
      }),
      cari: prop_('katalog_cari'), total: prop_('katalog_cari_total'), diperbarui: d.diperbarui, banner: prop_('katalog_banner')
    };
  },

  /** Admin: isi / hapus foto manual satu artikel. foto = satu atau beberapa link (pisah spasi/baris). */
  katalogFotoSimpan: function (req) {
    const u = auth_(req, true);
    const g = String(req.generic || '').trim();
    if (!/^\d{9}$/.test(g)) throw new Error('Kode generic harus 9 angka');
    const links = String(req.foto || '').split(/[\s,]+/).map(fotoLink_).filter(String).slice(0, 5);
    if (String(req.foto || '').trim() && !links.length) throw new Error('Link foto harus diawali https://');
    withLock_(function () {
      const rows = read_('katalog_foto').filter(function (f) { return String(f.generic) !== g; });
      // dikosongkan → baris dihapus, jadi pencarian otomatis mencoba lagi
      if (links.length) rows.push({ generic: g, foto: links.join(' '), sumber: 'manual', url: '', status: 'manual', dicek: now_(), oleh: u.username });
      writeAll_('katalog_foto', rows);
      katalogBaru_();
    });
    log_(u.username, 'foto katalog', g + (links.length ? ' · ' + links.length + ' foto' : ' · dihapus'));
    return { generic: g, f: links };
  },

  /** Admin: jalankan pencarian foto otomatis sekarang (di latar). */
  katalogCariFoto: function (req) {
    auth_(req, true);
    const st = prop_('katalog_cari');
    if (st && st.jalan && Date.now() - st.at < 6 * 60e3) return { sudah: true };
    if (req.ulangSemua) withLock_(function () {
      writeAll_('katalog_foto', read_('katalog_foto').filter(function (f) { return f.foto; }));
    });
    try { bannerEiger_(true); katalogBaru_(); } catch (e) { /* banner tidak wajib */ }
    hapusPemicuLanjut_();
    ScriptApp.newTrigger('cariFotoKatalogLanjut').timeBased().after(10 * 1000).create();
    return { dijadwalkan: true };
  }
});

/* ===================== To-Do Harian: endpoint ===================== */
Object.assign(API, {
  todoHari: function (req) {
    const u = auth_(req);
    const t = /^\d{4}-\d{2}-\d{2}$/.test(String(req.tanggal || '')) ? String(req.tanggal) : today_();
    return todoHari_(t, u);
  },
  /** Centang / batal centang. Anggota hanya untuk dirinya; admin boleh untuk siapa saja (key = username / "jadwal:NAMA"). */
  todoCek: function (req) {
    const u = auth_(req), t = String(req.tanggal || today_()), id = String(req.id || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || !id) throw new Error('Data tidak lengkap');
    if (t > today_()) throw new Error('Belum bisa mencentang hari yang akan datang');
    if (t < addDays_(today_(), -3) && u.role !== 'admin') throw new Error('Hanya admin yang bisa mengubah lebih dari 3 hari ke belakang');
    let key = String(req.key || u.username), nama = u.nama;
    if (key !== u.username) {
      const roster = todoRoster_(t), p = roster.filter(function (x) { return (x.username || 'jadwal:' + x.jadwal) === key; })[0];
      if (!p) throw new Error('Orang tidak ada di jadwal hari itu');
      const self = resolveNamaJadwal_(u, roster.map(function (x) { return x.jadwal; }));
      if (u.role !== 'admin' && p.jadwal !== self) throw new Error('Kamu hanya bisa mencentang tugasmu sendiri');
      nama = p.nama;
    }
    withLock_(function () {
      const all = read_('todo_cek');
      const ada = all.filter(function (r) { return String(r.tanggal) === t && String(r.tugas_id) === id && String(r.username) === key; })[0];
      if (req.on && !ada) appendRows_('todo_cek', [{ tanggal: t, tugas_id: id, username: key, nama: nama, waktu: now_(), oleh: u.username }]);
      if (!req.on && ada) writeAll_('todo_cek', all.filter(function (r) { return r !== ada; }));
    });
    todoTandai_(t);
    return true;
  },
  todoKet: function (req) {
    const u = auth_(req), t = String(req.tanggal || today_());
    let key = String(req.key || u.username);
    if (key !== u.username && u.role !== 'admin') {
      const roster = todoRoster_(t), self = resolveNamaJadwal_(u, roster.map(function (x) { return x.jadwal; }));
      if (key !== 'jadwal:' + self) throw new Error('Hanya untuk dirimu sendiri');
    }
    const isi = String(req.ket || '').trim().slice(0, 500);
    withLock_(function () {
      const all = read_('todo_ket').filter(function (r) { return !(String(r.tanggal) === t && String(r.username) === key); });
      if (isi) all.push({ tanggal: t, username: key, ket: isi, waktu: now_(), oleh: u.username });
      writeAll_('todo_ket', all);
    });
    todoTandai_(t);
    return true;
  },
  /** Rekap kepatuhan to-do per orang (admin). */
  todoRekap: function (req) {
    auth_(req, true);
    const sampai = String(req.sampai || today_()), dari = String(req.dari || addDays_(sampai, -6));
    const out = {}, hari = [];
    for (let d = dari; d <= sampai; d = addDays_(d, 1)) {
      const H = todoHari_(d, null); hari.push(d);
      const tplMap = {}; H.tpl.forEach(function (x) { tplMap[x.id] = x; });
      H.orang.forEach(function (p) {
        if (p.off) return;
        const o = out[p.nama] || (out[p.nama] = { nama: p.nama, wajib: 0, selesai: 0, hari: 0, lewat: {} });
        o.hari++;
        p.ids.forEach(function (id) {
          const t = tplMap[id]; if (!t || t.kondisional) return;
          const dn = H.done[id] || {}, ok = t.tipe === 'semua' ? !!dn[p.key] : (Object.keys(dn).length > 0 || !!H.auto[t.auto]);
          o.wajib++; if (ok) o.selesai++; else o.lewat[t.tugas] = (o.lewat[t.tugas] || 0) + 1;
        });
      });
    }
    return { dari: dari, sampai: sampai, orang: Object.keys(out).map(function (k) { const o = out[k]; o.persen = o.wajib ? Math.round(o.selesai / o.wajib * 100) : 0; o.lewat = Object.keys(o.lewat).map(function (t) { return [t, o.lewat[t]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5); return o; }).sort(function (a, b) { return b.persen - a.persen; }) };
  },
  todoTplGet: function (req) { auth_(req); return todoTemplate_(); },
  /** Admin: simpan template (rows: {shift, jam, tugas, tipe, auto, kondisional}). */
  todoTplSave: function (req) {
    const a = auth_(req, true), rows = (req.rows || []).filter(function (r) { return r && String(r.tugas || '').trim() && /^(PD|SB)$/.test(String(r.shift)); });
    if (!rows.length) throw new Error('Template kosong');
    const ada = {}; read_('todo_tpl').forEach(function (r) { ada[String(r.id)] = 1; });
    let n = 0;
    const out = rows.map(function (r, i) {
      const jam = String(r.jam || '').split('-'), mulai = todoMenit_(jam[0]), selesai = todoMenit_(jam[1] || jam[0]);
      if (mulai == null || selesai == null) throw new Error('Jam tidak valid: ' + r.jam);
      let id = String(r.id || ''); if (!id) { do { n++; id = r.shift + '-N' + Date.now().toString(36) + n; } while (ada[id]); }
      return { id: id, shift: String(r.shift), jam: String(r.jam).trim(), mulai: mulai, selesai: selesai, tugas: String(r.tugas).trim().toUpperCase().slice(0, 120), tipe: r.tipe === 'semua' ? 'semua' : 'satu', auto: String(r.auto || ''), kondisional: r.kondisional ? 1 : 0, urut: i + 1, aktif: 1 };
    });
    withLock_(function () { writeAll_('todo_tpl', out); });
    log_(a.username, 'template to-do', out.length + ' tugas');
    return todoTemplate_();
  },
  /** Admin: tulis ulang sheet hari tertentu sekarang. */
  todoSheet: function (req) { auth_(req, true); const t = String(req.tanggal || today_()); todoSheetHari_(t); return { url: todoSheetUrl_() }; }
});
