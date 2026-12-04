/**
 * PEKANAN QOOBAH — SISTEM MULTI-GRUP (Google Apps Script)
 * ---------------------------------------------------------------
 * Spreadsheet = database (satu tab per tabel). Halaman web (Index.html) = tampilan.
 *
 * Peran pengguna (sheet "Pengguna"):
 *   ADMIN  : semua grup, lihat + ubah (Anda)
 *   SDM    : semua grup, lihat saja (absensi, tilawah, kultum, materi ustadz, laporan)
 *   KETUA  : grup sendiri (kolom grup_id, boleh lebih dari satu dipisah koma), lihat + ubah
 *   Anggota: tanpa login, hanya melihat jadwal, rekap tugas & kegiatan grupnya.
 *
 * Login memakai akun + PIN pribadi (PIN disimpan sebagai hash, bukan teks asli).
 *
 * Pasang:
 *   1. Buka file database di Google Sheets → Ekstensi → Apps Script.
 *   2. Tempel file ini sebagai Code.gs, tambah file HTML bernama "Index", simpan.
 *   3. Muat ulang spreadsheet → menu "🕌 Pekanan" → Setup awal → Atur PIN pengguna.
 *   4. Terapkan → Deployment baru → Aplikasi web (Jalankan sebagai: Saya, Akses: Siapa saja).
 */

// PEKAN_KE_DEPAN: petugas disusun sekitar 1 bulan (4 pekan) ke depan (diperpanjang tiap Senin).
// KALENDER_PEKAN: tanggal pertemuan disiapkan setahun ke depan supaya libur bisa ditandai jauh hari.
// BERUNTUN: "biaya" jenis peran yang sama dengan tugas sebelumnya, dalam 1/100 tugas (50 = setara kelebihan ½ tugas di peran itu).
const APP = { TZ: 'Asia/Jakarta', SESI_DETIK: 6 * 3600, PEKAN_KE_DEPAN: 4, KALENDER_PEKAN: 52, CACHE_DETIK: 300, STABIL: 0.6, BERUNTUN: 50 };

/** Pengaturan pribadi tiap pemasangan (link) ada di Config.gs, yang tidak ikut git. Dibaca saat dipakai, bukan saat file dimuat. */
function cfg_(k) { return (typeof CONFIG !== 'undefined' && CONFIG && CONFIG[k]) || ''; }
const T = { GRUP: 'Grup', ANGGOTA: 'Anggota', PEKANAN: 'Pekanan', TUGAS: 'Tugas', ABSENSI: 'Absensi',
            RIWAYAT: 'Riwayat', PENGGUNA: 'Pengguna', LOG: 'Log', USTADZ: 'Ustadz' };
const HEAD = {
  Grup: ['id', 'nama', 'nama_pengumuman', 'jam', 'mulai', 'peran', 'susunan_acara', 'aktif'],
  Anggota: ['id', 'grup_id', 'nama', 'jabatan', 'status', 'masuk', 'keluar', 'keterangan'],
  Pekanan: ['grup_id', 'tanggal', 'libur', 'keterangan', 'kunci', 'halaman', 'judul_kultum', 'ustadz', 'materi_tema', 'catatan', 'sumber'],
  Tugas: ['grup_id', 'tanggal', 'urut', 'peran', 'rencana', 'pengganti', 'alasan'],
  Absensi: ['grup_id', 'tanggal', 'anggota_id', 'nama', 'kode'],
  Riwayat: ['grup_id', 'tanggal', 'urut', 'peran', 'nama', 'pengganti'],
  Pengguna: ['login', 'nama', 'peran', 'grup_id', 'aktif', 'pin_hash', 'salt'],
  Log: ['waktu', 'oleh', 'aksi', 'grup_id', 'tanggal', 'detail'],
  Ustadz: ['id', 'nama', 'aktif', 'keterangan'],
};
const KODE = ['H', 'I', 'S', 'D', 'C']; // hadir, izin, sakit, dinas, cuti
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const SURAT = [["Al-Fatihah",7],["Al-Baqarah",286],["Ali 'Imran",200],["An-Nisa'",176],["Al-Ma'idah",120],["Al-An'am",165],["Al-A'raf",206],["Al-Anfal",75],["At-Taubah",129],["Yunus",109],["Hud",123],["Yusuf",111],["Ar-Ra'd",43],["Ibrahim",52],["Al-Hijr",99],["An-Nahl",128],["Al-Isra'",111],["Al-Kahf",110],["Maryam",98],["Taha",135],["Al-Anbiya'",112],["Al-Hajj",78],["Al-Mu'minun",118],["An-Nur",64],["Al-Furqan",77],["Asy-Syu'ara'",227],["An-Naml",93],["Al-Qasas",88],["Al-'Ankabut",69],["Ar-Rum",60],["Luqman",34],["As-Sajdah",30],["Al-Ahzab",73],["Saba'",54],["Fatir",45],["Yasin",83],["As-Saffat",182],["Sad",88],["Az-Zumar",75],["Gafir",85],["Fussilat",54],["Asy-Syura",53],["Az-Zukhruf",89],["Ad-Dukhan",59],["Al-Jasiyah",37],["Al-Ahqaf",35],["Muhammad",38],["Al-Fath",29],["Al-Hujurat",18],["Qaf",45],["Az-Zariyat",60],["At-Tur",49],["An-Najm",62],["Al-Qamar",55],["Ar-Rahman",78],["Al-Waqi'ah",96],["Al-Hadid",29],["Al-Mujadalah",22],["Al-Hasyr",24],["Al-Mumtahanah",13],["As-Saff",14],["Al-Jumu'ah",11],["Al-Munafiqun",11],["At-Tagabun",18],["At-Talaq",12],["At-Tahrim",12],["Al-Mulk",30],["Al-Qalam",52],["Al-Haqqah",52],["Al-Ma'arij",44],["Nuh",28],["Al-Jinn",28],["Al-Muzzammil",20],["Al-Muddassir",56],["Al-Qiyamah",40],["Al-Insan",31],["Al-Mursalat",50],["An-Naba'",40],["An-Nazi'at",46],["'Abasa",42],["At-Takwir",29],["Al-Infitar",19],["Al-Mutaffifin",36],["Al-Insyiqaq",25],["Al-Buruj",22],["At-Tariq",17],["Al-A'la",19],["Al-Gasyiyah",26],["Al-Fajr",30],["Al-Balad",20],["Asy-Syams",15],["Al-Lail",21],["Ad-Duha",11],["Asy-Syarh",8],["At-Tin",8],["Al-'Alaq",19],["Al-Qadr",5],["Al-Bayyinah",8],["Az-Zalzalah",8],["Al-'Adiyat",11],["Al-Qari'ah",11],["At-Takasur",8],["Al-'Asr",3],["Al-Humazah",9],["Al-Fil",5],["Quraisy",4],["Al-Ma'un",7],["Al-Kausar",3],["Al-Kafirun",6],["An-Nasr",3],["Al-Lahab",5],["Al-Ikhlas",4],["Al-Falaq",5],["An-Nas",6]];
/** Mushaf Madinah 604 halaman: nomor urut ayat (1–6236) yang mengawali tiap halaman; angka terakhir = penutup. */
const HALAMAN = [1,8,13,24,32,37,45,56,65,69,77,84,91,96,101,109,113,120,127,134,142,149,153,161,171,177,184,189,194,198,204,210,218,223,227,232,238,241,245,253,256,260,264,267,272,277,282,289,290,294,303,309,316,323,331,339,346,355,364,371,377,385,394,402,409,415,426,434,442,447,451,459,467,474,480,488,494,500,505,508,513,517,520,527,531,538,545,553,559,568,573,580,585,588,595,599,607,615,621,628,634,641,648,656,664,669,672,675,679,683,687,693,701,706,711,715,720,727,734,740,746,752,759,765,773,778,783,790,798,808,817,825,834,842,849,858,863,871,880,884,891,900,908,914,921,927,932,936,941,947,955,966,977,985,992,998,1006,1012,1022,1028,1036,1042,1050,1059,1075,1085,1092,1098,1104,1110,1114,1118,1125,1133,1142,1150,1161,1169,1177,1186,1194,1201,1206,1213,1222,1230,1236,1242,1249,1256,1262,1267,1272,1276,1283,1290,1297,1304,1308,1315,1322,1329,1335,1342,1347,1353,1358,1365,1371,1379,1385,1390,1398,1407,1418,1426,1435,1443,1453,1462,1471,1479,1486,1493,1502,1511,1519,1527,1536,1545,1555,1562,1571,1582,1591,1601,1611,1619,1627,1634,1640,1649,1660,1666,1675,1683,1692,1700,1708,1713,1721,1726,1736,1742,1750,1756,1761,1769,1775,1784,1793,1803,1818,1834,1854,1873,1893,1908,1916,1928,1936,1944,1956,1966,1974,1981,1989,1995,2004,2012,2020,2030,2037,2047,2057,2068,2079,2088,2096,2105,2116,2126,2134,2145,2156,2161,2168,2175,2186,2194,2202,2215,2224,2238,2251,2262,2276,2289,2302,2315,2327,2346,2361,2386,2400,2413,2425,2436,2447,2462,2474,2484,2494,2508,2519,2528,2541,2556,2565,2574,2585,2596,2601,2611,2619,2626,2634,2642,2651,2660,2668,2674,2691,2701,2716,2733,2748,2763,2778,2792,2802,2812,2819,2823,2828,2835,2845,2850,2853,2858,2867,2876,2888,2899,2911,2923,2933,2952,2972,2993,3016,3044,3069,3092,3116,3139,3160,3173,3182,3195,3204,3215,3223,3236,3248,3258,3266,3274,3281,3288,3296,3303,3312,3323,3330,3337,3347,3355,3364,3371,3379,3386,3393,3404,3415,3425,3434,3442,3451,3460,3470,3481,3489,3498,3504,3515,3524,3534,3540,3549,3556,3564,3569,3577,3584,3588,3596,3607,3614,3621,3629,3638,3646,3655,3664,3672,3679,3691,3699,3705,3718,3733,3746,3760,3776,3789,3813,3840,3865,3891,3915,3942,3971,3987,3997,4013,4032,4054,4064,4069,4080,4090,4099,4106,4115,4126,4133,4141,4150,4159,4167,4174,4183,4192,4200,4211,4219,4230,4239,4248,4257,4265,4273,4283,4288,4295,4304,4317,4324,4336,4348,4359,4373,4386,4399,4415,4433,4454,4474,4487,4496,4506,4516,4525,4531,4539,4546,4557,4565,4575,4584,4593,4599,4607,4612,4617,4624,4631,4646,4666,4682,4706,4727,4750,4767,4785,4811,4829,4853,4874,4896,4918,4942,4969,4996,5030,5056,5079,5087,5094,5100,5105,5111,5116,5126,5130,5136,5143,5151,5156,5162,5169,5178,5186,5193,5200,5209,5218,5223,5230,5237,5242,5254,5268,5287,5314,5332,5358,5386,5415,5430,5448,5461,5476,5495,5513,5543,5571,5597,5617,5642,5673,5703,5728,5759,5801,5830,5855,5883,5910,5932,5964,5994,6017,6044,6073,6099,6126,6138,6156,6177,6194,6208,6222,6237];

/* ======================================================================
 *  UTILITAS
 * ====================================================================== */
const ss_ = () => SpreadsheetApp.getActive();
const str_ = v => (v === null || v === undefined) ? '' : String(v).trim();
const sama_ = (a, b) => str_(a).toLowerCase() === str_(b).toLowerCase();
const bool_ = v => v === true || /^(ya|true|1|y)$/i.test(str_(v));
const num_ = v => { const n = Number(v); return (v === '' || v === null || v === undefined || isNaN(n)) ? null : n; };
function ymd_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, APP.TZ, 'yyyy-MM-dd');
  const s = str_(v); const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : '';
}
const dt_ = s => new Date(s + 'T00:00:00+07:00');
const hariKe_ = s => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5);
const tambahHari_ = (s, n) => new Date((hariKe_(s) + n) * 864e5).toISOString().slice(0, 10);
const hariIni_ = () => Utilities.formatDate(new Date(), APP.TZ, 'yyyy-MM-dd');
const namaHari_ = s => HARI[new Date(s + 'T00:00:00Z').getUTCDay()];
function tglIndo_(s) { const p = s.split('-'); return Number(p[2]) + ' ' + BULAN[Number(p[1]) - 1] + ' ' + p[0]; }
const tglPanjang_ = s => namaHari_(s) + ', ' + tglIndo_(s);
const peranList_ = g => str_(g.peran || 'MC,Tilawah 1,Tilawah 2,Kultum').split(',').map(str_).filter(Boolean);
const suratIdx_ = n => SURAT.findIndex(x => sama_(x[0], n));

/* ---------- tabel ---------- */
function tbl_(name) {
  let sh = ss_().getSheetByName(name);
  if (!sh && HEAD[name]) { sh = ss_().insertSheet(name); sh.getRange(1, 1, 1, HEAD[name].length).setValues([HEAD[name]]); } // sheet baru (versi lebih baru)
  if (!sh) throw new Error('Sheet "' + name + '" tidak ditemukan. Jalankan menu Setup awal.');
  const v = sh.getDataRange().getValues();
  const h = (v[0] || HEAD[name]).map(str_);
  // kolom baru (versi lebih baru) ditambahkan otomatis di ujung kanan
  const kurang = (HEAD[name] || []).filter(k => h.indexOf(k) < 0);
  if (v[0] && str_(v[0][0]) && kurang.length) { sh.getRange(1, h.length + 1, 1, kurang.length).setValues([kurang]); kurang.forEach(k => h.push(k)); }
  const rows = [];
  for (let i = 1; i < v.length; i++) {
    const o = { _row: i + 1 };
    let isi = false;
    h.forEach((k, j) => { o[k] = v[i][j]; if (v[i][j] !== '' && v[i][j] !== null) isi = true; });
    if (isi) rows.push(o);
  }
  return { sh, h, rows, name };
}
const nilai_ = (t, o) => t.h.map(k => (o[k] === undefined || o[k] === null) ? '' : o[k]);
function simpanBaris_(t, o) { t.sh.getRange(o._row, 1, 1, t.h.length).setValues([nilai_(t, o)]); }
function tambahBaris_(t, list) {
  if (!list.length) return;
  const r = t.sh.getLastRow() + 1;
  t.sh.getRange(r, 1, list.length, t.h.length).setValues(list.map(o => nilai_(t, o)));
  formatTanggal_(t, r, list.length);
}
function tulisUlang_(t, list) {
  const n = Math.max(t.sh.getLastRow() - 1, 0);
  if (n) t.sh.getRange(2, 1, n, t.h.length).clearContent();
  if (list.length) { t.sh.getRange(2, 1, list.length, t.h.length).setValues(list.map(o => nilai_(t, o))); formatTanggal_(t, 2, list.length); }
}
/** Kolom tanggal selalu tampil yyyy-mm-dd (baris baru tidak ikut format lokal seperti 7/23/2027). */
function formatTanggal_(t, r, n) {
  ['tanggal', 'masuk', 'keluar', 'mulai'].forEach(k => { const c = t.h.indexOf(k); if (c >= 0) t.sh.getRange(r, c + 1, n, 1).setNumberFormat('yyyy-mm-dd'); });
}
function catatLog_(oleh, aksi, grupId, tgl, detail) {
  try { tambahBaris_(tbl_(T.LOG), [{ waktu: new Date(), oleh, aksi, grup_id: grupId || '', tanggal: /^\d{4}-\d{2}-\d{2}$/.test(str_(tgl)) ? dt_(tgl) : '', detail: detail || '' }]); }
  catch (e) { console.warn('Log gagal: ' + e.message); }
}
function kunciTulis_(fn) {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ======================================================================
 *  MODEL SATU GRUP
 * ====================================================================== */
function grupList_() {
  return tbl_(T.GRUP).rows.filter(g => str_(g.id) && (str_(g.aktif) === '' || bool_(g.aktif)))
    .map(g => ({ id: str_(g.id), nama: str_(g.nama), jam: str_(g.jam), hari: g.mulai ? namaHari_(ymd_(g.mulai)) : '' }));
}

function anggotaAktif_(m, tgl) {
  if (m.masuk && tgl < m.masuk) return false;
  if (m.keluar && tgl >= m.keluar) return false;
  if (m.status === 'Nonaktif' && !m.keluar) return false;
  return true;
}

function model_(grupId) {
  const g = tbl_(T.GRUP).rows.find(x => sama_(x.id, grupId));
  if (!g) throw new Error('Grup tidak ditemukan.');
  const roles = peranList_(g);
  const members = tbl_(T.ANGGOTA).rows.filter(m => sama_(m.grup_id, grupId)).map((m, i) => ({
    id: str_(m.id), nama: str_(m.nama), jabatan: str_(m.jabatan) || 'Anggota', status: str_(m.status) || 'Aktif',
    masuk: ymd_(m.masuk), keluar: ymd_(m.keluar), keterangan: str_(m.keterangan), urut: i,
  }));
  const tugasMap = {};
  tbl_(T.TUGAS).rows.filter(t => sama_(t.grup_id, grupId)).forEach(t => {
    const d = ymd_(t.tanggal); (tugasMap[d] = tugasMap[d] || [])[Number(t.urut)] = { rencana: str_(t.rencana), pengganti: str_(t.pengganti), alasan: str_(t.alasan).toUpperCase() };
  });
  const absMap = {};
  tbl_(T.ABSENSI).rows.filter(a => sama_(a.grup_id, grupId)).forEach(a => {
    const d = ymd_(a.tanggal); (absMap[d] = absMap[d] || {})[str_(a.anggota_id)] = str_(a.kode).toUpperCase();
  });
  const weeks = tbl_(T.PEKANAN).rows.filter(p => sama_(p.grup_id, grupId)).map(p => {
    const tgl = ymd_(p.tanggal);
    const tg = tugasMap[tgl] || [];
    const tugas = roles.map((peran, k) => {
      const x = tg[k] || { rencana: '', pengganti: '', alasan: '' };
      return { peran, rencana: x.rencana, pengganti: x.pengganti, alasan: x.pengganti ? x.alasan : '', pelaksana: x.pengganti || x.rencana };
    });
    return {
      tgl, libur: bool_(p.libur), kunci: bool_(p.kunci), keterangan: str_(p.keterangan), tugas, absen: absMap[tgl] || {},
      halaman: num_(p.halaman), sumber: str_(p.sumber),
      judul_kultum: str_(p.judul_kultum), ustadz: str_(p.ustadz), materi_tema: str_(p.materi_tema),
      catatan: str_(p.catatan),
    };
  }).sort((a, b) => a.tgl < b.tgl ? -1 : a.tgl > b.tgl ? 1 : 0);
  const grup = { id: str_(g.id), nama: str_(g.nama), nama_pengumuman: str_(g.nama_pengumuman) || str_(g.nama), jam: str_(g.jam),
    mulai: ymd_(g.mulai), susunan_acara: str_(g.susunan_acara),
    hari: g.mulai ? namaHari_(ymd_(g.mulai)) : '' };
  // saldo penggantian dari riwayat sebelum sistem dipakai (pengganti +1, yang digantikan -1)
  const saldoAwal = {};
  tbl_(T.RIWAYAT).rows.filter(r => sama_(r.grup_id, grupId) && str_(r.pengganti) && !sama_(r.pengganti, r.nama)).forEach(r => {
    const a = str_(r.nama).toLowerCase(), b = str_(r.pengganti).toLowerCase();
    saldoAwal[a] = (saldoAwal[a] || 0) - 1; saldoAwal[b] = (saldoAwal[b] || 0) + 1;
  });
  const M = { grup, roles, members, weeks, saldoAwal };
  hitungTilawah_(M);
  return M;
}

/* ---------- tilawah: 1 pertemuan = 1 halaman mushaf ---------- */
function ayatDari_(id) { let i = 0; while (i < SURAT.length - 1 && id > SURAT[i][1]) { id -= SURAT[i][1]; i++; } return [i, id]; }
function halamanAyat_(sIdx, ayat) {
  let id = ayat; for (let i = 0; i < sIdx; i++) id += SURAT[i][1];
  let p = 1; while (p < 604 && HALAMAN[p] <= id) p++;
  return p;
}
/** Isi satu halaman: surat & ayat awal-akhir, plus teks siap tampil, misal "Ali 'Imran 71–77". */
function bacaanHalaman_(p) {
  const a = ayatDari_(HALAMAN[p - 1]), b = ayatDari_(HALAMAN[p] - 1);
  const sa = SURAT[a[0]][0], sb = SURAT[b[0]][0];
  return { halaman: p, surat: sa, mulai: a[1], suratSelesai: a[0] !== b[0] ? sb : '', selesai: b[1],
    teks: a[0] === b[0] ? sa + ' ' + a[1] + (b[1] !== a[1] ? '–' + b[1] : '') : sa + ' ' + a[1] + ' – ' + sb + ' ' + b[1] };
}
/**
 * Halaman tilawah tiap pekan. Pekan yang kolom "halaman"-nya diisi menjadi patokan; pertemuan berikutnya
 * otomatis halaman selanjutnya (libur tidak dihitung). Setelah halaman 604 kembali ke halaman 1.
 */
function hitungTilawah_(M) {
  let lanjut = null;
  M.weeks.forEach(w => {
    w.tilawah = null;
    if (w.libur) return;
    const manual = w.halaman >= 1 && w.halaman <= 604;
    const p = manual ? Math.round(w.halaman) : lanjut;
    if (!p) return;
    w.tilawah = bacaanHalaman_(p); w.tilawah.manual = manual;
    lanjut = p % 604 + 1;
  });
}

/** Rekap per anggota: tugas (sudah/sisa/per peran), penggantian, kehadiran. */
function rekap_(M, sampai) {
  const today = sampai || hariIni_();
  const r = {};
  M.members.forEach(m => {
    r[m.nama.toLowerCase()] = { id: m.id, nama: m.nama, jabatan: m.jabatan, status: m.status, total: 0, sudah: 0,
      perPeran: M.roles.map(() => 0), digantikan: 0, menggantikan: 0, H: 0, I: 0, S: 0, D: 0, C: 0, terakhir: '', berikut: '' };
  });
  const cari = n => r[str_(n).toLowerCase()];
  M.weeks.forEach(w => {
    if (w.libur) return;
    w.tugas.forEach((t, k) => {
      const p = cari(t.pelaksana);
      if (p) {
        p.total++;
        if (w.tgl <= today) { p.sudah++; p.perPeran[k]++; p.terakhir = w.tgl; } else if (!p.berikut) p.berikut = w.tgl;
      }
      if (t.pengganti) { const g = cari(t.pengganti); if (g) g.menggantikan++; const a = cari(t.rencana); if (a) a.digantikan++; }
    });
    M.members.forEach(m => { const k = w.absen[m.id]; if (k && KODE.indexOf(k) >= 0) r[m.nama.toLowerCase()][k]++; });
  });
  return M.members.map(m => {
    const x = r[m.nama.toLowerCase()];
    x.saldoAwal = (M.saldoAwal && M.saldoAwal[m.nama.toLowerCase()]) || 0;
    x.sisa = x.total - x.sudah; x.saldo = x.menggantikan - x.digantikan;
    const n = x.H + x.I + x.S + x.D + x.C; x.persen = n ? Math.round(x.H / n * 100) : null;
    return x;
  });
}

/* ======================================================================
 *  PENYUSUN JADWAL ADIL
 *  Tiap pekan dipilih anggota aktif yang bebannya paling kecil dibanding jatahnya
 *  (jatah dihitung sejak tanggal masuk), tidak bertugas 2 pekan terakhir, lalu peran
 *  dibagi supaya tiap orang merata di semua peran.
 * ====================================================================== */
function permutasi_(k) {
  const out = [];
  (function rec(pre, rest) {
    if (!rest.length) { out.push(pre); return; }
    rest.forEach((x, i) => rec(pre.concat([x]), rest.slice(0, i).concat(rest.slice(i + 1))));
  })([], Array.from({ length: k }, (_, i) => i));
  return out;
}

/* ---------- keadilan per jenis peran: "Tilawah 1" & "Tilawah 2" sama-sama Tilawah ---------- */
function jenisPeran_(p) { return str_(p).replace(/\s*\d+$/, ''); }
/** Porsi tiap jenis peran di satu pertemuan, dari slot yang terisi: 4 peran → Tilawah ½, MC & Kultum ¼; 5 peran → Tilawah ⅖, lainnya ⅕. */
function porsiJenis_(isi, jenis) {
  const n = isi.filter(Boolean).length, p = {};
  isi.forEach((x, r) => { if (x) p[jenis[r]] = (p[jenis[r]] || 0) + 1 / n; });
  return p;
}
/** Satu tugas: jumlah jenis itu (cnt) +1, bagian adil tiap jenis (exp) bertambah sebesar porsinya di pertemuan itu. */
function catatJenis_(s, j, porsi) {
  s.cnt[j] = (s.cnt[j] || 0) + 1; s.lastJenis = j;
  Object.keys(porsi).forEach(x => { s.exp[x] = (s.exp[x] || 0) + porsi[x]; });
}
/** Kelebihan (+) / kekurangan (−) seseorang di satu jenis peran dibanding bagian adilnya. */
function lebihJenis_(s, j) { return (s.cnt[j] || 0) - (s.exp[j] || 0); }
/** Per orang (kunci: nama huruf kecil): jumlah per jenis peran & bagian adilnya, dari seluruh jadwal (lalu dan yang sudah disusun). */
function peranOrang_(M) {
  const jenis = M.roles.map(jenisPeran_), out = {};
  M.weeks.forEach(w => {
    if (w.libur) return;
    const isi = w.tugas.map(t => t.pelaksana), po = porsiJenis_(isi, jenis);
    isi.forEach((n, r) => { if (n) catatJenis_(out[n.toLowerCase()] = out[n.toLowerCase()] || { cnt: {}, exp: {} }, jenis[r], po); });
  });
  return out;
}

function susunCore_(weeks, members, seed, roles) {
  const k = roles.length, jenis = roles.map(jenisPeran_), penuh = porsiJenis_(roles, jenis);
  const perms = permutasi_(k);
  const st = {}, order = {};
  members.forEach((m, i) => {
    const s = seed[m.nama] || {};
    const hist = Array.from({ length: k }, (_, j) => (s.hist && s.hist[j]) || 0);
    st[m.nama] = { t: 0, E: 0, f: 1, off: s.offset || 0, cnt: {}, exp: {}, last: s.last != null ? s.last : -1e9, lastJenis: jenis[s.lastRole] || '', hist };
    order[m.nama] = i;
  });
  // Jatah adil tiap orang selama seluruh periode (F) dikurangi tugas yang sudah pasti (pekan lalu, pekan terkunci,
  // pekan yang sudah ada penggantinya). Sisanya dibagi rata ke pekan yang masih disusun, sehingga yang dulu
  // kurang/lebih bertugas dikejar pelan-pelan, bukan ditumpuk di pekan-pekan terdekat.
  // Pekan tetap dihitung sebanyak tugas yang benar-benar terisi: pekan sebelum ada peran baru (mis. Doa) tetap 4 tugas, bukan 5.
  const F = {}, tetap = {}, Q = {};
  weeks.forEach(w => {
    if (w.libur) return;
    const act = members.filter(m => anggotaAktif_(m, w.tgl)).map(m => m.nama);
    const slot = w.fixed ? w.fixed.filter(Boolean).length : k;
    act.forEach(n => { F[n] = (F[n] || 0) + slot / act.length; if (!w.fixed) Q[n] = (Q[n] || 0) + k / act.length; });
    if (w.fixed) w.fixed.forEach(n => { if (st[n]) tetap[n] = (tetap[n] || 0) + 1; });
  });
  Object.keys(st).forEach(n => {
    const sisa = (F[n] || 0) - (tetap[n] || 0) - st[n].off;
    st[n].f = Q[n] ? Math.max(0, sisa / Q[n]) : 1;
  });
  const out = [];
  weeks.forEach(w => {
    const d = w.d;
    if (w.libur) { out.push(null); return; }
    if (w.fixed) {
      const po = porsiJenis_(w.fixed, jenis);
      w.fixed.forEach((n, r) => { if (st[n]) { catatJenis_(st[n], jenis[r], po); st[n].last = d; } });
      out.push(w.fixed.slice()); return;
    }
    const act = members.filter(m => anggotaAktif_(m, w.tgl)).map(m => m.nama);
    act.forEach(n => { st[n].E += st[n].f * k / act.length; }); // target adil termasuk pekan ini, baru memilih
    let el = act.filter(n => d - st[n].last >= 21);
    if (el.length < k) el = act.filter(n => d - st[n].last >= 14);
    if (el.length < k) el = act.slice();
    const lama = w.prev || [], bonus = n => lama.indexOf(n) >= 0 ? (APP.STABIL || 0) : 0;
    const key = n => [Math.floor((st[n].t - st[n].E - bonus(n)) * 1e6 + 0.5), lama.indexOf(n) >= 0 ? 0 : 1, st[n].last, order[n]];
    el.sort((a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
    const ch = el.slice(0, k);
    if (ch.length < k) { out.push(null); return; }
    // peran: tiap orang ke jenis yang paling kurang dari bagian adilnya; hindari jenis yang sama dengan tugas sebelumnya
    let best = null, bc = null;
    perms.forEach(p => {
      let c = 0;
      ch.forEach((n, i) => { const r = p[i], s = st[n], j = jenis[r]; c += lebihJenis_(s, j) * 100 + (s.lastJenis === j ? APP.BERUNTUN : 0) + s.hist[r] - (lama[r] === n ? 150 : 0); });
      if (bc === null || c < bc - 1e-9) { best = p; bc = c; }
    });
    const res = Array(k).fill(null);
    ch.forEach((n, i) => { const r = best[i]; res[r] = n; const s = st[n]; s.t++; catatJenis_(s, jenis[r], penuh); s.last = d; });
    out.push(res);
  });
  return out;
}

function seedRiwayat_(grupId) {
  const seed = {};
  tbl_(T.RIWAYAT).rows.filter(r => sama_(r.grup_id, grupId)).forEach(r => {
    const d = hariKe_(ymd_(r.tanggal)), n = str_(r.pengganti) || str_(r.nama), k = Number(r.urut);
    if (!n) return;
    const x = seed[n] || (seed[n] = { last: null, lastRole: -1, hist: [] });
    x.hist[k] = (x.hist[k] || 0) + 1;
    if (x.last === null || d >= x.last) { x.last = d; x.lastRole = k; }
    // penggantian lama: yang menggantikan dianggap sudah "lebih" bertugas, yang digantikan "kurang"
    if (str_(r.pengganti) && !sama_(r.pengganti, r.nama)) {
      const a = str_(r.nama);
      x.offset = (x.offset || 0) + 1;
      const y = seed[a] || (seed[a] = { last: null, lastRole: -1, hist: [] });
      y.offset = (y.offset || 0) - 1;
    }
  });
  return seed;
}

/**
 * Susun ulang jadwal grup mulai `dari`. Pekan sebelum `dari`, pekan yang dikunci (diubah manual
 * oleh ketua), dan pekan yang sudah punya pengganti TIDAK diubah. Baris pekanan dibuat otomatis
 * sampai minimal APP.PEKAN_KE_DEPAN pekan dari hari ini.
 */
function susunUlang_(grupId, dari, oleh, tetapTgl) {
  return kunciTulis_(() => {
    const M = model_(grupId);
    // pastikan baris pekanan (kalender) tersedia setahun ke depan
    const tp = tbl_(T.PEKANAN);
    const ada = {}; M.weeks.forEach(w => { ada[w.tgl] = true; });
    const target = tambahHari_(hariIni_(), 7 * APP.KALENDER_PEKAN);
    const baru = [];
    for (let d = M.grup.mulai; d <= target; d = tambahHari_(d, 7)) if (!ada[d]) baru.push({ grup_id: grupId, tanggal: dt_(d), libur: '', kunci: '' });
    if (baru.length) { tambahBaris_(tp, baru); }
    const M2 = baru.length ? model_(grupId) : M;
    // petugas hanya disusun sampai cakrawala (±1 bulan); pekan sesudahnya dikosongkan dulu
    const cakrawala = tambahHari_(hariIni_(), 7 * APP.PEKAN_KE_DEPAN);
    const ws = M2.weeks.map(w => {
      const tetap = w.tgl < dari || w.kunci || w.tugas.some(t => t.pengganti) || w.tgl === tetapTgl;
      const fixed = (tetap && !w.libur) ? w.tugas.map(t => t.pelaksana) : null;
      const ikut = w.tgl <= cakrawala || (fixed && fixed.some(Boolean));
      // susunan lama dipakai sebagai acuan: bila sama-sama adil, petugas yang sudah dijadwalkan tetap di tempatnya
      const prev = (!tetap && !w.libur && w.tugas.some(t => t.pelaksana)) ? w.tugas.map(t => t.pelaksana) : null;
      return { tgl: w.tgl, d: hariKe_(w.tgl), libur: w.libur, fixed, prev, _tetap: tetap, _ikut: ikut };
    });
    const wsSusun = ws.filter(w => w._ikut);
    const hasil = susunCore_(wsSusun, M2.members, seedRiwayat_(grupId), M2.roles);
    const plan = {}; wsSusun.forEach((w, i) => { plan[w.tgl] = hasil[i]; });
    const tt = tbl_(T.TUGAS);
    const ubahTgl = {};
    ws.forEach(w => { if (!w._tetap) ubahTgl[w.tgl] = true; });
    let berubah = 0;
    const lama = {};
    tt.rows.forEach(r => { if (sama_(r.grup_id, grupId)) { const d = ymd_(r.tanggal); (lama[d] = lama[d] || [])[Number(r.urut)] = str_(r.rencana); } });
    const sisa = tt.rows.filter(r => !(sama_(r.grup_id, grupId) && ubahTgl[ymd_(r.tanggal)]));
    ws.forEach(w => {
      if (w._tetap || !w._ikut) return;
      const p = plan[w.tgl];
      if ((lama[w.tgl] || []).join('|') !== (p || []).map(x => x || '').join('|')) berubah++;
      if (!p) return;
      p.forEach((n, r) => sisa.push({ grup_id: grupId, tanggal: dt_(w.tgl), urut: r, peran: M2.roles[r], rencana: n || '', pengganti: '' }));
    });
    sisa.sort((a, b) => (str_(a.grup_id) + ymd_(a.tanggal) + String(a.urut).padStart(2, '0')) < (str_(b.grup_id) + ymd_(b.tanggal) + String(b.urut).padStart(2, '0')) ? -1 : 1);
    tulisUlang_(tt, sisa);
    hapusCache_(grupId);
    catatLog_(oleh || 'sistem', 'Susun ulang jadwal', grupId, dari, berubah + ' pekan berubah');
    return berubah;
  });
}

/** Pertemuan terakhir yang petugasnya sudah disusun. */
function akhirTerjadwal_(M) {
  const w = M.weeks.filter(x => !x.libur && x.tugas.some(t => t.pelaksana)).pop();
  return w ? w.tgl : '';
}
/**
 * Pertemuan terakhir yang petugasnya sudah (atau sebentar lagi) diumumkan.
 * Kebiasaan grup: Jumat sesudah ngaji diumumkan petugas Jumat depan, Kamis (H-1) diingatkan lagi.
 * Jadi pertemuan terdekat selalu sudah diumumkan; mulai H-1 pertemuan terdekat, pertemuan sesudahnya juga dianggap diumumkan.
 */
function batasDiumumkan_(M) {
  const hi = hariIni_();
  const up = M.weeks.filter(w => !w.libur && w.tgl > hi).map(w => w.tgl);
  if (!up.length) return hi;
  return (tambahHari_(up[0], -1) <= hi && up[1]) ? up[1] : up[0];
}
/** Susun ulang dimulai sesudah pertemuan yang sudah diumumkan, supaya pengumuman yang sudah dikirim tidak perlu diralat. */
function dariAman_(M) { return tambahHari_(batasDiumumkan_(M), 1); }
/** Pertemuan yang sudah diumumkan ke grup (perlu ralat bila petugasnya berubah). */
function sudahDiumumkan_(M, tgl) {
  const hi = hariIni_();
  const up = M.weeks.filter(w => !w.libur && w.tgl > hi).map(w => w.tgl);
  return tgl >= hi && (!up.length || tgl <= up[0]);
}

/**
 * Memasukkan data sheet Riwayat menjadi pekan biasa (sheet Pekanan + Tugas) supaya tampil di jadwal,
 * catatan acara, dan ikut dihitung keadilannya. Tanggal di antara riwayat yang tidak ada datanya
 * dicatat sebagai libur. Setelah itu baris riwayat grup tersebut dikosongkan dan jadwal mulai
 * pertemuan berikutnya disusun ulang (pekan terkunci tetap).
 */
function imporRiwayat_(grupId, oleh) {
  const hasil = kunciTulis_(() => {
    const tr = tbl_(T.RIWAYAT);
    const rows = tr.rows.filter(r => sama_(r.grup_id, grupId) && ymd_(r.tanggal));
    if (!rows.length) return null;
    const g = tbl_(T.GRUP), grup = g.rows.find(x => sama_(x.id, grupId));
    const roles = peranList_(grup);
    const tp = tbl_(T.PEKANAN), tt = tbl_(T.TUGAS);
    const adaP = {}, adaT = {};
    tp.rows.filter(x => sama_(x.grup_id, grupId)).forEach(x => { adaP[ymd_(x.tanggal)] = true; });
    tt.rows.filter(x => sama_(x.grup_id, grupId)).forEach(x => { adaT[ymd_(x.tanggal)] = true; });
    const perTgl = {};
    rows.forEach(r => { const d = ymd_(r.tanggal); (perTgl[d] = perTgl[d] || [])[Number(r.urut)] = r; });
    const tgl = Object.keys(perTgl).sort();
    const awal = tgl[0];
    const pertamaLama = Object.keys(adaP).sort()[0] || tambahHari_(tgl[tgl.length - 1], 7);
    const pBaru = [], tBaru = [];
    let libur = 0;
    for (let d = awal; d < pertamaLama; d = tambahHari_(d, 7)) {
      if (adaP[d]) continue;
      if (perTgl[d]) {
        pBaru.push({ grup_id: grupId, tanggal: dt_(d), sumber: 'riwayat' });
        if (!adaT[d]) roles.forEach((peran, k) => {
          const r = perTgl[d][k]; if (!r) return;
          const pg = str_(r.pengganti) && !sama_(r.pengganti, r.nama) ? str_(r.pengganti) : '';
          tBaru.push({ grup_id: grupId, tanggal: dt_(d), urut: k, peran, rencana: str_(r.nama), pengganti: pg });
        });
      } else { pBaru.push({ grup_id: grupId, tanggal: dt_(d), libur: 'Ya', keterangan: 'Tidak ada pertemuan', sumber: 'riwayat' }); libur++; }
    }
    // tanggal riwayat yang tidak sejalur dengan hari pekanan tetap dimasukkan apa adanya
    tgl.filter(d => d >= pertamaLama && !adaP[d]).forEach(d => pBaru.push({ grup_id: grupId, tanggal: dt_(d), sumber: 'riwayat' }));
    tambahBaris_(tp, pBaru);
    const semuaT = tt.rows.concat(tBaru);
    semuaT.sort((a, b) => (str_(a.grup_id) + ymd_(a.tanggal) + String(a.urut).padStart(2, '0')) < (str_(b.grup_id) + ymd_(b.tanggal) + String(b.urut).padStart(2, '0')) ? -1 : 1);
    tulisUlang_(tt, semuaT);
    if (!grup.mulai || awal < ymd_(grup.mulai)) { grup.mulai = dt_(awal); simpanBaris_(g, grup); }
    tulisUlang_(tr, tr.rows.filter(r => !sama_(r.grup_id, grupId)));
    return { pekan: pBaru.length - libur, libur };
  });
  if (!hasil) return null;
  hasil.berubah = susunUlang_(grupId, tambahHari_(hariIni_(), 1), oleh || 'impor riwayat');
  catatLog_(oleh || 'pemilik', 'Impor riwayat', grupId, '', hasil.pekan + ' pekan, ' + hasil.libur + ' libur; ' + hasil.berubah + ' pekan disusun ulang');
  return hasil;
}

/**
 * Perpanjang jadwal semua grup supaya selalu tersedia minimal APP.PEKAN_KE_DEPAN pekan ke depan.
 * Jadwal yang sudah ada TIDAK diubah; hanya pekan baru di ujung yang ditambahkan, dan perhitungan
 * keadilan tetap menyambung dari semua tugas sebelumnya. Dijalankan otomatis tiap Senin pagi.
 */
/** Mengosongkan petugas pekan-pekan yang lebih jauh dari ±1 bulan (kecuali yang dikunci / ada penggantinya). Jadwal dekat tidak berubah. */
function rapikanCakrawala_(grupId) {
  return kunciTulis_(() => {
    const cakrawala = tambahHari_(hariIni_(), 7 * APP.PEKAN_KE_DEPAN);
    const jauh = {};
    model_(grupId).weeks.forEach(w => { if (w.tgl > cakrawala && !w.kunci && !w.tugas.some(t => t.pengganti) && w.tugas.some(t => t.pelaksana)) jauh[w.tgl] = true; });
    const n = Object.keys(jauh).length;
    if (!n) return 0;
    const tt = tbl_(T.TUGAS);
    tulisUlang_(tt, tt.rows.filter(r => !(sama_(r.grup_id, grupId) && jauh[ymd_(r.tanggal)])));
    hapusCache_(grupId);
    catatLog_('sistem', 'Rapikan jadwal', grupId, cakrawala, n + ' pekan sesudah ' + cakrawala + ' dikosongkan (disusun lagi saat diperpanjang)');
    return n;
  });
}

function perpanjangJadwalOtomatis() {
  const batas = tambahHari_(hariIni_(), 7 * (APP.PEKAN_KE_DEPAN - 1));
  const hasil = [];
  grupList_().forEach(g => {
    const rapi = rapikanCakrawala_(g.id);
    if (rapi) hasil.push(g.nama + ': ' + rapi + ' pekan jauh dikosongkan');
    const akhir = akhirTerjadwal_(model_(g.id));
    if (akhir && akhir >= batas) return;
    const n = susunUlang_(g.id, akhir ? tambahHari_(akhir, 1) : '', 'otomatis');
    hasil.push(g.nama + ': +' + n + ' pekan');
  });
  return hasil;
}

/**
 * Urutan calon pengganti untuk satu peran di satu pekan. Prioritas:
 *  1. jarak ke tugasnya sendiri: paling aman tidak bertugas 3 pekan sebelum & sesudahnya
 *  2. tugas sebelum/sesudahnya bukan jenis peran yang sama (Tilawah 1 & 2 satu jenis): tidak "Tilawah lagi"
 *  3. paling kurang dibanding bagian adilnya: (total tugas − jatah) + (jumlah jenis peran ini − bagian adilnya),
 *     sejak masuk grup sampai ujung jadwal
 *  4. paling sedikit kelebihan di jenis peran ini
 *  5. paling lama tidak bertugas
 * Penggantian lama TIDAK dihitung dua kali: kelebihan/kekurangan tugas akibat penggantian sudah tercermin di
 * jumlah tugas, dan dikompensasi oleh penyusun jadwal (saat jadwal disusun ulang atau diperpanjang).
 * Yang terjadwal di pekan itu (termasuk yang berhalangan) dan anggota tidak aktif tidak ditampilkan.
 */
const tglPendek_ = s => { const p = s.split('-'); return Number(p[2]) + ' ' + BULAN[Number(p[1]) - 1].slice(0, 3); };
function tugasOrang_(M, nama, kecuali) {
  const out = [];
  M.weeks.forEach(w => { if (!w.libur) w.tugas.forEach((t, r) => { if (sama_(t.pelaksana, nama) && !(kecuali && w.tgl === kecuali.tgl && r === kecuali.urut)) out.push({ tgl: w.tgl, peran: t.peran, urut: r }); }); });
  return out;
}
function kandidat_(M, tgl, urut) {
  const i = M.weeks.findIndex(w => w.tgl === tgl);
  if (i < 0) throw new Error('Pekan tidak ditemukan.');
  const w = M.weeks[i];
  urut = (urut === undefined || urut === null || urut === '') ? -1 : Number(urut);
  const d0 = hariKe_(tgl);
  // jatah adil tiap orang sejak masuk grup sampai ujung jadwal (tiap pekan: tugas yang terisi ÷ anggota aktif)
  const jatah = {};
  M.members.forEach(m => { jatah[m.id] = 0; });
  M.weeks.forEach(wk => {
    const isi = wk.tugas.filter(t => t.pelaksana).length;
    if (wk.libur || !isi) return; // pekan yang petugasnya belum disusun tidak dihitung
    const akt = M.members.filter(m => anggotaAktif_(m, wk.tgl));
    akt.forEach(m => { jatah[m.id] += isi / akt.length; });
  });
  const J = urut >= 0 ? jenisPeran_(M.roles[urut]) : '', pj = peranOrang_(M);
  const rek = rekap_(M);
  const list = M.members.map((m, idx) => {
    const x = rek.find(r => r.id === m.id);
    const tg = tugasOrang_(M, m.nama);
    const seb = tg.filter(t => t.tgl < tgl).pop() || null, ses = tg.find(t => t.tgl > tgl) || null;
    const jarakPekan = Math.min(seb ? (d0 - hariKe_(seb.tgl)) / 7 : 99, ses ? (hariKe_(ses.tgl) - d0) / 7 : 99);
    const terjadwal = w.tugas.some(t => sama_(t.pelaksana, m.nama) || sama_(t.rencana, m.nama));
    const beban = x.total - jatah[m.id];
    const pr = pj[m.nama.toLowerCase()] || { cnt: {}, exp: {} }, lebih = J ? lebihJenis_(pr, J) : 0;
    const samaSeb = !!(J && seb && jenisPeran_(seb.peran) === J), samaSes = !!(J && ses && jenisPeran_(ses.peran) === J);
    return { nama: m.nama, saldo: x.saldo, total: x.total, saldoAwal: x.saldoAwal, jatah: Math.round(jatah[m.id]), jatahPas: jatah[m.id],
      dekat: jarakPekan <= 1 ? 1 : 0, jarakPekan, sebelum: seb, sesudah: ses, pr, lebih, samaSeb, samaSes, terakhir: seb ? seb.tgl : '',
      terjadwal, aktif: anggotaAktif_(m, tgl), idx, beban,
      key: [jarakPekan >= 3 ? 0 : jarakPekan >= 2 ? 1 : 2, samaSeb + samaSes, Math.round((beban + lebih) * 10), Math.round(lebih * 10), seb ? seb.tgl : '0000', idx] };
  }).filter(c => c.aktif && !c.terjadwal);
  list.sort((a, b) => { for (let j = 0; j < a.key.length; j++) if (a.key[j] !== b.key[j]) return a.key[j] < b.key[j] ? -1 : 1; return 0; });
  const semuaJenis = M.roles.map(jenisPeran_).filter((x, j, a) => a.indexOf(x) === j);
  const koma = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
  const kapan = t => t ? tglPendek_(t.tgl) + ' jadi ' + t.peran : '-';
  list.forEach(c => {
    const al = [];
    const sb = kapan(c.sebelum), ss = kapan(c.sesudah);
    if (c.jarakPekan >= 3) al.push('Aman: tidak bertugas 3 pekan sebelum & sesudahnya (terakhir ' + sb + ', berikutnya ' + ss + ')');
    else if (c.jarakPekan >= 2) al.push('Cukup aman: tugas terdekatnya 2 pekan dari tanggal ini (terakhir ' + sb + ', berikutnya ' + ss + ')');
    else al.push('Kurang ideal: bertugas juga ' + (c.sebelum && d0 - hariKe_(c.sebelum.tgl) <= 7 ? 'pekan sebelumnya (' + sb + ')' : 'pekan berikutnya (' + ss + ')'));
    if (c.samaSeb || c.samaSes) al.push('Tugas ' + (c.samaSeb && c.samaSes ? 'sebelum & sesudahnya' : c.samaSeb ? 'sebelumnya' : 'berikutnya') + ' juga ' + J);
    al.push('Total tugasnya ' + c.total + ' kali; jatah adilnya ' + koma(c.jatahPas) + (c.beban <= -0.5 ? ' (masih kurang)' : c.beban >= 0.5 ? ' (sudah lebih)' : ''));
    if (J) al.push('Peran: ' + semuaJenis.map(f => f + ' ' + (c.pr.cnt[f] || 0)).join(' · ') + '; ' + J + ' adilnya ' + koma(c.pr.exp[J] || 0) +
      (c.lebih <= -0.5 ? ' (masih kurang)' : c.lebih >= 0.5 ? ' (sudah lebih)' : ''));
    c.alasan = al;
  });
  return list;
}

/* ======================================================================
 *  TEKS PENGUMUMAN WA
 * ====================================================================== */
const SUSUNAN_BAKU = ['Pembukaan', 'Tilawah (dipandu Pak Ustadz)', 'Kultum', 'Materi dari Pak Ustadz', 'Pengumuman', 'Penutup (doa penutup majelis bersama)'];
/** Daftar acara dari kolom susunan_acara: satu baris satu acara (nomor di depan boleh ada, akan dinomori ulang). */
function susunanList_(teks) {
  const t = str_(teks);
  if (!t || /Itulah susunan acara pembinaan/i.test(t)) return SUSUNAN_BAKU.slice(); // teks bawaan versi lama
  const baris = t.split(/\r?\n/).map(str_).filter(Boolean);
  const bernomor = baris.filter(x => /^\d+\s*[.)]/.test(x));
  return (bernomor.length ? bernomor : baris).map(x => x.replace(/^\d+\s*[.)]\s*/, ''));
}
const IKON_PERAN_ = { MC: '🎤', TILAWAH: '📖', KULTUM: '🗣️', DOA: '🤲' };
/** Satu pesan WhatsApp untuk grup ngaji (dikirim H-1): petugas + bacaan tilawah + susunan acara. */
function teksPengumuman_(M, w) {
  const urutan = [], grp = {};
  w.tugas.forEach(t => {
    const base = t.peran.replace(/\s*\d+$/, '').trim();
    if (!grp[base]) { grp[base] = []; urutan.push(base); }
    grp[base].push(str_(t.pelaksana) || '...');
  });
  const jam = str_(M.grup.jam).replace(/\bwib\b/i, 'WIB');
  const L = ["Assalamu'alaikum Warahmatullahi Wabarakatuh 🙏", '', 'Teman-teman shobat Qoobah,',
    '*' + M.grup.nama_pengumuman.toUpperCase() + '* mengingatkan petugas rutin hari *' + tglPanjang_(w.tgl) + '*' + (jam ? ' pukul *' + jam + '*' : '') + ':', ''];
  urutan.forEach(b => {
    L.push((IKON_PERAN_[b.toUpperCase()] || '👤') + ' *' + b + '* : ' + grp[b].join(' & '));
    if (/tilawah/i.test(b) && w.tilawah) {
      const t = w.tilawah;
      L.push('     ↳ QS. ' + (t.suratSelesai ? t.teks : t.surat + ' ayat ' + t.mulai + (t.selesai !== t.mulai ? '–' + t.selesai : '')) + ' (hal. ' + t.halaman + ')');
    }
  });
  L.push('', 'Bagi yang bertugas, mohon mempersiapkan diri. 🙏', '', '📋 *Susunan Acara*');
  susunanList_(M.grup.susunan_acara).forEach((x, i) => L.push((i + 1) + '. ' + x));
  L.push('', "Wassalamu'alaikum Warahmatullahi Wabarakatuh");
  return L.join('\n') + footerInfo_();
}

const footerInfo_ = () => cfg_('LINK_INFO') ? '\n\nInformasi selengkapnya bisa cek di ' + cfg_('LINK_INFO') : '';

/** Ralat singkat untuk grup WA bila petugas berubah setelah pengumuman H-1. */
function teksPerubahan_(M, w, urut) {
  const hi = hariIni_();
  const kapan = w.tgl === hi ? 'hari ini, ' : w.tgl === tambahHari_(hi, 1) ? 'besok, ' : '';
  const L = ['📢 *PERUBAHAN PETUGAS*', 'Pengajian ' + kapan + '*' + tglPanjang_(w.tgl) + '*', ''];
  w.tugas.forEach((t, k) => {
    const base = t.peran.replace(/\s*\d+$/, '').trim();
    const ubah = k === urut || t.pengganti;
    L.push((IKON_PERAN_[base.toUpperCase()] || '👤') + ' *' + t.peran + '* : ' + (str_(t.pelaksana) || '...') +
      (t.pengganti ? ' _(menggantikan ' + t.rencana + ')_' : '') + (ubah ? ' 🔄' : ''));
  });
  L.push('', 'Mohon maaf atas perubahannya. Bagi yang bertugas, mohon mempersiapkan diri. 🙏');
  return L.join('\n') + footerInfo_();
}

/* ======================================================================
 *  LOGIN & HAK AKSES
 * ====================================================================== */
function hashPin_(pin, salt) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pin, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(b);
}
/* PIN disimpan di Script Properties (tidak terlihat oleh siapa pun yang membuka spreadsheet),
   bukan di sheet Pengguna. Kolom pin_hash di sheet hanya berisi tanda bahwa PIN sudah diatur. */
const PIN_AMAN = '✓ tersimpan aman';
const kunciPin_ = login => 'pin_' + str_(login).toLowerCase();
function pinSimpan_(login, pin) {
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  PropertiesService.getScriptProperties().setProperty(kunciPin_(login), JSON.stringify({ s: salt, h: hashPin_(pin, salt) }));
}
function pinData_(u) {
  const p = PropertiesService.getScriptProperties().getProperty(kunciPin_(u.login));
  if (p) return JSON.parse(p);
  const h = str_(u.pin_hash);
  return h && h !== PIN_AMAN ? { s: str_(u.salt), h } : null; // format lama (masih di sheet)
}
/** Memindahkan hash PIN format lama dari sheet ke Script Properties, lalu mengosongkannya di sheet. */
function pindahkanPin_() {
  const tp = tbl_(T.PENGGUNA), props = PropertiesService.getScriptProperties();
  let n = 0;
  tp.rows.forEach(u => {
    const h = str_(u.pin_hash);
    if (!str_(u.login) || !h || h === PIN_AMAN) return;
    if (!props.getProperty(kunciPin_(u.login))) props.setProperty(kunciPin_(u.login), JSON.stringify({ s: str_(u.salt), h }));
    u.pin_hash = PIN_AMAN; u.salt = ''; simpanBaris_(tp, u); n++;
  });
  return n;
}
function sesi_(token) {
  const c = CacheService.getScriptCache();
  const v = token && c.get('s_' + token);
  if (!v) throw new Error('SESI_HABIS');
  c.put('s_' + token, v, APP.SESI_DETIK);
  return JSON.parse(v);
}
const grupSesi_ = s => s.peran === 'KETUA' ? str_(s.grup_id).split(',').map(str_).filter(Boolean) : null; // null = semua
function bolehLihat_(s, grupId) { const g = grupSesi_(s); return !g || g.some(x => sama_(x, grupId)); }
function bolehUbah_(s, grupId) { return s.peran === 'ADMIN' || (s.peran === 'KETUA' && bolehLihat_(s, grupId)); }
function wajibLihat_(token, grupId) { const s = sesi_(token); if (!bolehLihat_(s, grupId)) throw new Error('Anda tidak punya akses ke grup ini.'); return s; }
function wajibUbah_(token, grupId) {
  const s = sesi_(token);
  if (!bolehLihat_(s, grupId)) throw new Error('Anda tidak punya akses ke grup ini.');
  if (!bolehUbah_(s, grupId)) throw new Error('Akun Anda hanya bisa melihat, tidak bisa mengubah.');
  return s;
}

/* ======================================================================
 *  HALAMAN WEB
 * ====================================================================== */
function doGet() {
  const t = HtmlService.createTemplateFromFile('Index');
  t.linkSheet = cfg_('LINK_SPREADSHEET');
  return t.evaluate()
    .setTitle('Pekanan Qoobah')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

/**
 * Pertemuan yang ditampilkan sebagai "petugas hari ini / berikutnya".
 * Pada hari acara, tampilan pindah ke pertemuan berikutnya begitu acara dianggap selesai:
 * ketua sudah menyimpan kehadiran, ATAU sudah lewat 2 jam dari jam mulai (13.30 → 15.30).
 */
function pekanBerikut_(M) {
  const today = hariIni_();
  const j = str_(M.grup.jam).match(/(\d{1,2})[.:](\d{2})/);
  const batas = j ? String(Math.min(23, Number(j[1]) + 2)).padStart(2, '0') + ':' + j[2] : '23:59';
  const jamNow = Utilities.formatDate(new Date(), APP.TZ, 'HH:mm');
  return M.weeks.find(w => !w.libur && (w.tgl > today || (w.tgl === today && jamNow < batas && !Object.keys(w.absen).length))) || null;
}

function hapusCache_(grupId) { try { CacheService.getScriptCache().remove('pub_' + grupId); } catch (e) { /* abaikan */ } }

function tampilanMinggu_(M, w, lengkap) {
  const o = { tgl: w.tgl, tanggal: tglPanjang_(w.tgl), libur: w.libur, keterangan: w.keterangan, kunci: w.kunci,
    tugas: w.tugas.map(t => ({ peran: t.peran, nama: t.pelaksana, asli: t.pengganti ? t.rencana : '' })),
    tilawah: w.tilawah, judul_kultum: w.judul_kultum, ustadz: w.ustadz, materi_tema: w.materi_tema,
    hadir: Object.keys(w.absen).filter(k => w.absen[k] === 'H').length, tercatat: Object.keys(w.absen).length, riwayat: w.sumber === 'riwayat' };
  if (lengkap) { o.absen = w.absen; o.catatan = w.catatan; o.tugasDetail = w.tugas; o.tugas.forEach((t, k) => { t.alasan = w.tugas[k].alasan; }); }
  return o;
}

/** Data publik (tanpa login): daftar grup, atau jadwal + rekap tugas + kegiatan satu grup. */
function apiPublik(grupId) {
  const grups = grupList_();
  if (!grupId) return { grups };
  const c = CacheService.getScriptCache();
  const hit = c.get('pub_' + grupId);
  if (hit) return JSON.parse(hit);
  const M = model_(grupId);
  const today = hariIni_();
  const next = pekanBerikut_(M);
  const out = {
    grups, grup: { id: M.grup.id, nama: M.grup.nama, jam: M.grup.jam, hari: M.grup.hari, mulai: M.grup.mulai }, roles: M.roles, hariIni: today,
    pekanIni: next ? next.tgl : null,
    weeks: M.weeks.map(w => tampilanMinggu_(M, w, false)),
    rekap: rekap_(M).filter(x => x.status !== 'Nonaktif' || x.total > 0).map(x => ({ nama: x.nama, jabatan: x.jabatan, status: x.status,
      total: x.total, sudah: x.sudah, sisa: x.sisa, perPeran: x.perPeran, saldo: x.saldo, saldoAwal: x.saldoAwal, berikut: x.berikut })),
    diperbarui: Utilities.formatDate(new Date(), APP.TZ, 'HH:mm'),
  };
  try { c.put('pub_' + grupId, JSON.stringify(out), APP.CACHE_DETIK); } catch (e) { /* data terlalu besar untuk cache */ }
  return out;
}

/** Daftar akun untuk dipilih di halaman masuk (tanpa PIN/hash). */
function apiDaftarAkun() {
  const label = { ADMIN: 'Admin', SDM: 'SDM', KETUA: 'Ketua' };
  const grups = {}; grupList_().forEach(g => { grups[g.id.toLowerCase()] = g.nama; });
  try { pindahkanPin_(); } catch (e) { /* abaikan; dicoba lagi lain kali */ }
  return tbl_(T.PENGGUNA).rows.filter(u => str_(u.login) && pinData_(u) && (str_(u.aktif) === '' || bool_(u.aktif))).map(u => {
    const p = str_(u.peran).toUpperCase();
    const g = p === 'KETUA' ? str_(u.grup_id).split(',').map(x => grups[str_(x).toLowerCase()] || str_(x)).join(', ') : '';
    return { login: str_(u.login).toLowerCase(), nama: str_(u.nama) || str_(u.login), ket: (label[p] || p) + (g ? ' ' + g : '') };
  });
}

function apiLogin(login, pin) {
  login = str_(login).toLowerCase(); pin = str_(pin);
  const c = CacheService.getScriptCache();
  const kGagal = 'gagal_' + login;
  const gagal = Number(c.get(kGagal) || 0);
  if (gagal >= 5) throw new Error('Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  const u = tbl_(T.PENGGUNA).rows.find(x => sama_(x.login, login));
  const pd = u && pinData_(u);
  const ok = u && pd && bool_(u.aktif === '' ? 'ya' : u.aktif) && hashPin_(pin, pd.s) === pd.h;
  if (!ok) { c.put(kGagal, String(gagal + 1), 900); throw new Error('Akun atau PIN salah.'); }
  c.remove(kGagal);
  const s = { login, nama: str_(u.nama) || login, peran: str_(u.peran).toUpperCase(), grup_id: str_(u.grup_id) };
  if (['ADMIN', 'SDM', 'KETUA'].indexOf(s.peran) < 0) throw new Error('Peran akun tidak dikenali. Hubungi admin.');
  const token = Utilities.getUuid();
  c.put('s_' + token, JSON.stringify(s), APP.SESI_DETIK);
  catatLog_(login, 'Login', '', '', s.peran);
  const g = grupSesi_(s);
  return { token, nama: s.nama, peran: s.peran, grups: grupList_().filter(x => !g || g.some(y => sama_(y, x.id))) };
}
function apiLogout(token) { try { CacheService.getScriptCache().remove('s_' + token); } catch (e) { /* abaikan */ } return true; }

/** Data lengkap grup untuk ketua/SDM: anggota, absensi, catatan, rekap kehadiran. */
function apiKelola(token, grupId) {
  const s = wajibLihat_(token, grupId);
  const M = model_(grupId);
  const today = hariIni_();
  const next = pekanBerikut_(M);
  const lewat = M.weeks.filter(w => !w.libur && w.tgl <= today);
  return {
    bolehUbah: bolehUbah_(s, grupId), grup: M.grup, roles: M.roles, hariIni: today,
    pekanIni: next ? next.tgl : null, pekanTerakhir: lewat.length ? lewat[lewat.length - 1].tgl : null,
    anggota: M.members, weeks: M.weeks.map(w => tampilanMinggu_(M, w, true)), rekap: rekap_(M), surat: SURAT.map(x => x[0]), mushaf: { surat: SURAT, halaman: HALAMAN },
    grupLain: grupList_().filter(g => !sama_(g.id, grupId)), ustadz: daftarUstadz_(),
  };
}

function apiSimpanCatatan(token, grupId, tgl, d) {
  const s = wajibUbah_(token, grupId);
  d = d || {};
  return kunciTulis_(() => {
    const M = model_(grupId);
    const w = M.weeks.find(x => x.tgl === tgl);
    if (!w) throw new Error('Pekan tidak ditemukan.');
    const tp = tbl_(T.PEKANAN);
    const p = tp.rows.find(x => sama_(x.grup_id, grupId) && ymd_(x.tanggal) === tgl);
    const hal = str_(d.halaman);
    if (hal && !(/^\d{1,3}$/.test(hal) && Number(hal) >= 1 && Number(hal) <= 604)) throw new Error('Halaman harus angka 1 sampai 604.');
    ['judul_kultum', 'ustadz', 'materi_tema', 'catatan'].forEach(k => {
      if (d[k] !== undefined) p[k] = str_(d[k]).slice(0, 300);
    });
    if (d.halaman !== undefined) p.halaman = hal ? Number(hal) : '';
    if (str_(d.ustadz)) tambahUstadz_(str_(d.ustadz).replace(/\s+/g, ' ').slice(0, 100), ''); // ustadz baru otomatis masuk daftar
    simpanBaris_(tp, p);
    // absensi
    let n = 0;
    if (d.absen) {
      const ta = tbl_(T.ABSENSI);
      const sisa = ta.rows.filter(a => !(sama_(a.grup_id, grupId) && ymd_(a.tanggal) === tgl));
      M.members.forEach(m => {
        const k = str_(d.absen[m.id]).toUpperCase();
        if (KODE.indexOf(k) >= 0) { sisa.push({ grup_id: grupId, tanggal: dt_(tgl), anggota_id: m.id, nama: m.nama, kode: k }); n++; }
      });
      tulisUlang_(ta, sisa);
    }
    hapusCache_(grupId);
    catatLog_(s.login, 'Catat pekanan', grupId, tgl, n + ' absen; halaman ' + (hal || 'otomatis') + '; kultum: ' + (d.judul_kultum || '-'));
    return { ok: true, absen: n };
  });
}

function apiKandidat(token, grupId, tgl, urut) {
  wajibLihat_(token, grupId);
  return kandidat_(model_(grupId), tgl, urut).map(k => ({ nama: k.nama, saldo: k.saldo, total: k.total, saldoAwal: k.saldoAwal, dekat: k.dekat, alasan: k.alasan }));
}

/**
 * Ubah petugas satu peran.
 * mode 'pengganti' : yang dijadwalkan berhalangan → dicatat sebagai pengganti (utang tugas).
 * mode 'ubah'      : ketua mengatur ulang jadwal (tanpa utang). Pekan itu dikunci dari susun ulang.
 * nama kosong + mode 'pengganti' : batalkan pengganti.
 */
function apiUbahPetugas(token, grupId, tgl, urut, nama, mode, alasan) {
  const s = wajibUbah_(token, grupId);
  const res = kunciTulis_(() => {
    const M = model_(grupId);
    const w = M.weeks.find(x => x.tgl === tgl);
    if (!w || w.libur) throw new Error('Pekan tidak ditemukan atau libur.');
    urut = Number(urut);
    const t = w.tugas[urut];
    if (!t) throw new Error('Peran tidak ditemukan.');
    nama = str_(nama);
    if (nama) {
      const m = M.members.find(x => sama_(x.nama, nama));
      if (!m) throw new Error(nama + ' bukan anggota grup ini.');
      if (!anggotaAktif_(m, tgl)) throw new Error(nama + ' tidak aktif pada tanggal tersebut.');
      nama = m.nama;
      const lain = w.tugas.some((x, i) => i !== urut && sama_(x.pelaksana, nama));
      if (lain) throw new Error(nama + ' sudah bertugas di peran lain pada pekan ini (satu orang satu tugas).');
    }
    const tt = tbl_(T.TUGAS);
    let row = tt.rows.find(r => sama_(r.grup_id, grupId) && ymd_(r.tanggal) === tgl && Number(r.urut) === urut);
    if (!row) { row = { grup_id: grupId, tanggal: dt_(tgl), urut, peran: t.peran, rencana: '', pengganti: '' }; tambahBaris_(tt, [row]); row = tbl_(T.TUGAS).rows.find(r => sama_(r.grup_id, grupId) && ymd_(r.tanggal) === tgl && Number(r.urut) === urut); }
    const sebelum = t.pelaksana;
    if (mode === 'ubah') {
      if (!nama) throw new Error('Pilih nama.');
      row.rencana = nama; row.pengganti = ''; row.alasan = '';
      const tp = tbl_(T.PEKANAN);
      const p = tp.rows.find(x => sama_(x.grup_id, grupId) && ymd_(x.tanggal) === tgl);
      p.kunci = 'Ya'; simpanBaris_(tp, p);
    } else {
      row.pengganti = (nama && !sama_(nama, row.rencana)) ? nama : '';
      row.alasan = row.pengganti && ['I', 'S', 'D', 'C'].indexOf(str_(alasan).toUpperCase()) >= 0 ? str_(alasan).toUpperCase() : '';
    }
    simpanBaris_(tt, row);
    hapusCache_(grupId);
    catatLog_(s.login, mode === 'ubah' ? 'Ubah jadwal' : (row.pengganti ? 'Pengganti' : 'Batal pengganti'), grupId, tgl,
      t.peran + ': ' + (sebelum || '-') + ' → ' + (row.pengganti || row.rencana || '-') + (row.alasan ? ' (' + ({ I: 'izin', S: 'sakit', D: 'dinas', C: 'cuti' })[row.alasan] + ')' : ''));
    return { ok: true };
  });
  // petugas pertemuan ini sudah diumumkan (Jumat sebelumnya / H-1) → siapkan teks ralat singkat untuk grup
  const M1 = model_(grupId);
  if (sudahDiumumkan_(M1, tgl)) res.ralat = teksPerubahan_(M1, M1.weeks.find(x => x.tgl === tgl), Number(urut));
  if (mode === 'ubah') return res; // tukar jadwal yang sudah disepakati: jadwal lain tidak disentuh
  // berhalangan: jadwal ke depan disusun ulang supaya jumlah tugas kembali seimbang
  const dari = dariAman_(M1);
  const ambil = () => { const o = {}; model_(grupId).weeks.forEach(w => { if (w.tgl >= dari && !w.libur) o[w.tgl] = w.tugas.map(t => ({ peran: t.peran, nama: t.pelaksana })); }); return o; };
  const sebelumnya = ambil();
  res.berubah = susunUlang_(grupId, dari, s.login, tgl); // pekan yang diganti sendiri tidak ikut disusun
  const sesudah = ambil();
  res.perubahan = [];
  Object.keys(sesudah).sort().filter(d => sesudah[d].some(t => t.nama)).forEach(d => sesudah[d].forEach((t, i) => {
    const lama = ((sebelumnya[d] || [])[i] || {}).nama || '';
    if (lama !== t.nama && (lama || t.nama)) res.perubahan.push({ tgl: d, tanggal: tglPanjang_(d), peran: t.peran, dari: lama, ke: t.nama });
  }));
  return res;
}

function apiLibur(token, grupId, tgl, libur, keterangan) {
  const s = wajibUbah_(token, grupId);
  kunciTulis_(() => {
    const tp = tbl_(T.PEKANAN);
    const p = tp.rows.find(x => sama_(x.grup_id, grupId) && ymd_(x.tanggal) === tgl);
    if (!p) throw new Error('Pekan tidak ditemukan.');
    p.libur = libur ? 'Ya' : '';
    if (keterangan !== undefined) p.keterangan = str_(keterangan).slice(0, 200);
    simpanBaris_(tp, p);
    catatLog_(s.login, libur ? 'Tandai libur' : 'Batal libur', grupId, tgl, str_(keterangan));
  });
  const dari = dariAman_(model_(grupId));
  const n = susunUlang_(grupId, (!libur || tgl >= dari) ? tgl : dari, s.login); // batal libur: pekan itu perlu petugas lagi
  return { ok: true, berubah: n };
}

function apiSusun(token, grupId, dari) {
  const s = wajibUbah_(token, grupId);
  return { ok: true, berubah: susunUlang_(grupId, ymd_(dari) || hariIni_(), s.login) };
}

function apiBukaKunci(token, grupId, tgl) {
  const s = wajibUbah_(token, grupId);
  kunciTulis_(() => {
    const tp = tbl_(T.PEKANAN);
    const p = tp.rows.find(x => sama_(x.grup_id, grupId) && ymd_(x.tanggal) === tgl);
    if (p) { p.kunci = ''; simpanBaris_(tp, p); }
    catatLog_(s.login, 'Buka kunci pekan', grupId, tgl, '');
  });
  hapusCache_(grupId);
  return { ok: true };
}

/**
 * Kelola anggota.
 *  'tambah' {nama, jabatan, masuk}      — anggota baru; kalau namanya pernah ada lalu keluar, baris lamanya diaktifkan lagi
 *  'keluar' {id, tanggal, keterangan}   — resign / berhenti
 *  'pindah' {id, tanggal, keGrup}       — keluar dari grup ini dan otomatis masuk ke grup tujuan
 *  'ubah'   {id, jabatan}
 * Setelah keluar/pindah: jadwal disusun ulang, dan pekan yang dikunci / sudah punya pengganti yang
 * masih memuat namanya otomatis diganti dengan pengganti yang paling adil.
 */
/**
 * Ganti nama anggota di semua tempat yang menyimpan nama (Anggota, Tugas, Riwayat, Absensi) untuk satu grup.
 * peta = { namaLama: namaBaru, ... }. Dipakai saat ketua mengubah nama dan menu ganti nama massal.
 */
function gantiNama_(grupId, peta) {
  const cari = n => { const k = Object.keys(peta).find(x => sama_(x, n)); return k ? peta[k] : null; };
  let n = 0;
  [[T.ANGGOTA, ['nama']], [T.TUGAS, ['rencana', 'pengganti']], [T.RIWAYAT, ['nama', 'pengganti']], [T.ABSENSI, ['nama']]].forEach(([nama, kol]) => {
    const t = tbl_(nama);
    let ubah = false;
    t.rows.forEach(r => {
      if (!sama_(r.grup_id, grupId)) return;
      kol.forEach(k => { const b = str_(r[k]) && cari(r[k]); if (b && b !== str_(r[k])) { r[k] = b; ubah = true; if (nama === T.ANGGOTA) n++; } });
    });
    if (ubah) tulisUlang_(t, t.rows);
  });
  hapusCache_(grupId);
  return n;
}

/* ---------- daftar ustadz (dipakai semua grup) ---------- */
function daftarUstadz_() {
  const pakai = {};
  tbl_(T.PEKANAN).rows.forEach(p => { const n = str_(p.ustadz).toLowerCase(); if (n) pakai[n] = (pakai[n] || 0) + 1; });
  return tbl_(T.USTADZ).rows.filter(u => str_(u.nama)).map(u => ({ id: str_(u.id), nama: str_(u.nama), aktif: str_(u.aktif) === '' || bool_(u.aktif),
    keterangan: str_(u.keterangan), dipakai: pakai[str_(u.nama).toLowerCase()] || 0 })).sort((a, b) => a.nama.localeCompare(b.nama));
}
function tambahUstadz_(nama, ket) {
  const t = tbl_(T.USTADZ);
  if (t.rows.some(u => sama_(u.nama, nama))) return false;
  const maxId = t.rows.reduce((mx, u) => Math.max(mx, Number(str_(u.id).replace(/\D/g, '')) || 0), 0);
  tambahBaris_(t, [{ id: 'U' + String(maxId + 1).padStart(3, '0'), nama, aktif: 'Ya', keterangan: ket || '' }]);
  return true;
}
/** Kelola daftar ustadz: aksi = tambah | ubah | hapus. Admin & ketua boleh mengubah; SDM hanya melihat. */
function apiUstadz(token, aksi, d) {
  const s = sesi_(token);
  if (s.peran !== 'ADMIN' && s.peran !== 'KETUA') throw new Error('Akun Anda hanya bisa melihat, tidak bisa mengubah.');
  d = d || {};
  kunciTulis_(() => {
    const t = tbl_(T.USTADZ);
    const nama = str_(d.nama).replace(/\s+/g, ' ').slice(0, 100);
    if (aksi === 'tambah') {
      if (!nama) throw new Error('Nama ustadz wajib diisi.');
      if (!tambahUstadz_(nama, str_(d.keterangan).slice(0, 200))) throw new Error(nama + ' sudah ada di daftar.');
      catatLog_(s.login, 'Tambah ustadz', '', '', nama);
      return;
    }
    const u = t.rows.find(x => str_(x.id) === str_(d.id));
    if (!u) throw new Error('Ustadz tidak ditemukan.');
    if (aksi === 'ubah') {
      const lama = str_(u.nama);
      if (d.nama !== undefined) {
        if (!nama) throw new Error('Nama ustadz wajib diisi.');
        if (t.rows.some(x => x !== u && sama_(x.nama, nama))) throw new Error(nama + ' sudah ada di daftar.');
        u.nama = nama;
      }
      if (d.keterangan !== undefined) u.keterangan = str_(d.keterangan).slice(0, 200);
      if (d.aktif !== undefined) u.aktif = d.aktif ? 'Ya' : 'Tidak';
      simpanBaris_(t, u);
      if (nama && nama !== lama) { // perbaiki juga catatan lama yang memakai nama sebelumnya
        const tp = tbl_(T.PEKANAN); let ada = false;
        tp.rows.forEach(p => { if (sama_(p.ustadz, lama)) { p.ustadz = nama; ada = true; } });
        if (ada) { tulisUlang_(tp, tp.rows); grupList_().forEach(g => hapusCache_(g.id)); }
      }
      catatLog_(s.login, 'Ubah ustadz', '', '', lama + (nama && nama !== lama ? ' → ' + nama : '') + (d.aktif !== undefined ? (d.aktif ? ' (aktif)' : ' (nonaktif)') : ''));
    } else if (aksi === 'hapus') {
      tulisUlang_(t, t.rows.filter(x => x !== u));
      catatLog_(s.login, 'Hapus ustadz', '', '', str_(u.nama));
    } else throw new Error('Aksi tidak dikenal.');
  });
  return daftarUstadz_();
}

function apiAnggota(token, grupId, aksi, d) {
  const s = wajibUbah_(token, grupId);
  d = d || {};
  const susun = [];
  let bersih = null, pesan = '';
  kunciTulis_(() => {
    const ta = tbl_(T.ANGGOTA);
    const milik = ta.rows.filter(m => sama_(m.grup_id, grupId));
    const grupRows = tbl_(T.GRUP).rows;
    const namaGrup = id => str_((grupRows.find(g => sama_(g.id, id)) || {}).nama) || id;
    const masukkan = (gid, nama, tgl, ket, jab) => {
      const lama = ta.rows.filter(m => sama_(m.grup_id, gid) && sama_(m.nama, nama));
      if (lama.some(m => str_(m.status) !== 'Nonaktif')) throw new Error(nama + ' sudah terdaftar aktif di ' + namaGrup(gid) + '.');
      if (lama.length) {
        const m = lama[lama.length - 1];
        m.status = 'Aktif'; m.keluar = ''; m.masuk = dt_(tgl); m.keterangan = ket; if (jab) m.jabatan = jab;
        simpanBaris_(ta, m); return 'aktif-lagi';
      }
      const maxId = ta.rows.reduce((mx, m) => Math.max(mx, Number(str_(m.id).replace(/\D/g, '')) || 0), 0);
      tambahBaris_(ta, [{ id: 'M' + String(maxId + 1).padStart(3, '0'), grup_id: gid, nama, jabatan: jab || 'Anggota',
        status: 'Aktif', masuk: dt_(tgl), keluar: '', keterangan: ket }]);
      return 'baru';
    };
    if (aksi === 'tambah') {
      const nama = str_(d.nama).replace(/\s+/g, ' ');
      if (!nama) throw new Error('Nama wajib diisi.');
      const masuk = ymd_(d.masuk) || hariIni_();
      const hasil = masukkan(grupId, nama, masuk, str_(d.keterangan) || ('Masuk ' + tglIndo_(masuk)), str_(d.jabatan));
      pesan = hasil === 'aktif-lagi' ? nama + ' diaktifkan lagi (data lamanya tetap tersimpan).' : nama + ' ditambahkan.';
      susun.push([grupId, masuk]);
      catatLog_(s.login, hasil === 'aktif-lagi' ? 'Anggota aktif lagi' : 'Anggota masuk', grupId, masuk, nama);
    } else if (aksi === 'keluar' || aksi === 'pindah') {
      const m = milik.find(x => str_(x.id) === str_(d.id));
      if (!m) throw new Error('Anggota tidak ditemukan.');
      if (str_(m.status) === 'Nonaktif') throw new Error(str_(m.nama) + ' sudah tidak aktif.');
      const tgl = ymd_(d.tanggal || d.keluar) || hariIni_();
      if (m.masuk && tgl <= ymd_(m.masuk)) throw new Error('Tanggal harus sesudah tanggal ' + str_(m.nama) + ' mulai ikut (' + tglIndo_(ymd_(m.masuk)) + ').');
      let ket = str_(d.keterangan) || 'Resign / berhenti';
      if (aksi === 'pindah') {
        const tujuan = grupRows.find(g => sama_(g.id, d.keGrup) && (str_(g.aktif) === '' || bool_(g.aktif)));
        if (!tujuan || sama_(tujuan.id, grupId)) throw new Error('Pilih grup tujuan yang lain.');
        ket = 'Pindah ke ' + str_(tujuan.nama);
        masukkan(str_(tujuan.id), str_(m.nama), tgl, 'Pindahan dari ' + namaGrup(grupId), '');
        susun.push([str_(tujuan.id), tgl]);
        catatLog_(s.login, 'Anggota pindah masuk', str_(tujuan.id), tgl, str_(m.nama) + ' dari ' + namaGrup(grupId));
        pesan = str_(m.nama) + ' sudah dipindah ke ' + str_(tujuan.nama) + ' mulai ' + tglIndo_(tgl) + '.';
      } else pesan = str_(m.nama) + ' tidak dijadwalkan lagi mulai ' + tglIndo_(tgl) + '.';
      m.status = 'Nonaktif'; m.keluar = dt_(tgl); m.keterangan = ket;
      simpanBaris_(ta, m);
      susun.push([grupId, tgl]);
      bersih = { nama: str_(m.nama), dari: tgl };
      catatLog_(s.login, aksi === 'pindah' ? 'Anggota pindah keluar' : 'Anggota keluar', grupId, tgl, str_(m.nama) + ' — ' + ket);
    } else if (aksi === 'ubah') {
      const m = milik.find(x => str_(x.id) === str_(d.id));
      if (!m) throw new Error('Anggota tidak ditemukan.');
      const lama = str_(m.nama), baru = str_(d.nama).replace(/\s+/g, ' ').slice(0, 80);
      if (d.nama !== undefined && !baru) throw new Error('Nama wajib diisi.');
      if (baru && baru !== lama && milik.some(x => x !== m && sama_(x.nama, baru) && str_(x.status) !== 'Nonaktif')) throw new Error(baru + ' sudah ada di grup ini.');
      if (d.jabatan) { m.jabatan = str_(d.jabatan); simpanBaris_(ta, m); }
      if (baru && baru !== lama) gantiNama_(grupId, { [lama]: baru });
      pesan = baru && baru !== lama ? 'Nama ' + lama + ' diganti menjadi ' + baru + ' (jadwal & catatan lama ikut diganti).' : 'Data ' + lama + ' disimpan.';
      catatLog_(s.login, 'Ubah anggota', grupId, '', lama + (baru && baru !== lama ? ' → ' + baru : '') + ' · ' + str_(m.jabatan));
    } else throw new Error('Aksi tidak dikenal.');
  });
  let n = 0;
  // jadwal yang sudah diumumkan tidak diubah: susun ulang paling awal sesudahnya
  // (anggota yang keluar dari pekan yang sudah diumumkan tetap diganti lewat bersihkanNama_ di bawah)
  susun.forEach(([gid, tgl]) => { hapusCache_(gid); const min = dariAman_(model_(gid)); n += susunUlang_(gid, tgl > min ? tgl : min, s.login); });
  const diganti = bersih ? kunciTulis_(() => bersihkanNama_(grupId, bersih.nama, bersih.dari, s.login)) : [];
  return { ok: true, berubah: n, diganti, pesan };
}

/** Ganti otomatis nama anggota yang sudah keluar dari pekan yang tidak ikut disusun ulang (dikunci / ada pengganti). */
function bersihkanNama_(grupId, nama, dari, oleh) {
  const diganti = [];
  const kena = t => sama_(t.pelaksana, nama) || (sama_(t.rencana, nama) && !t.pengganti);
  for (let jaga = 0; jaga < 100; jaga++) {
    const M = model_(grupId);
    const w = M.weeks.find(x => !x.libur && x.tgl >= dari && x.tugas.some(kena));
    if (!w) break;
    const k = w.tugas.findIndex(kena), t = w.tugas[k];
    const c = kandidat_(M, w.tgl, k)[0];
    const tt = tbl_(T.TUGAS);
    const row = tt.rows.find(r => sama_(r.grup_id, grupId) && ymd_(r.tanggal) === w.tgl && Number(r.urut) === k);
    if (!row) break;
    if (sama_(t.pengganti, nama)) row.pengganti = c ? c.nama : '';
    else row.rencana = c ? c.nama : '';
    simpanBaris_(tt, row);
    diganti.push({ tgl: w.tgl, tanggal: tglPanjang_(w.tgl), peran: t.peran, ke: c ? c.nama : '' });
    catatLog_(oleh, 'Ganti otomatis (anggota keluar)', grupId, w.tgl, t.peran + ': ' + nama + ' → ' + (c ? c.nama : '-'));
    if (!c) break;
  }
  hapusCache_(grupId);
  return diganti;
}

function apiTeks(token, grupId, tgl) {
  wajibLihat_(token, grupId);
  const M = model_(grupId);
  const w = M.weeks.find(x => x.tgl === tgl) || pekanBerikut_(M);
  if (!w) throw new Error('Tidak ada pekan mendatang.');
  return { tgl: w.tgl, tanggal: tglPanjang_(w.tgl), kirim: tglPanjang_(tambahHari_(w.tgl, -1)), pengumuman: teksPengumuman_(M, w), susunan: susunanList_(M.grup.susunan_acara).join('\n') };
}

/**
 * Laporan pekanan untuk SDM (teks WhatsApp) — dikirim ketua setelah acara selesai.
 * Berisi petugas, bacaan tilawah, kultum, materi ustadz, dan daftar hadir / tidak hadir.
 */
const ALASAN_ = { I: 'Izin', S: 'Sakit', D: 'Dinas luar', C: 'Cuti' };
function teksLaporan_(M, w, pelapor) {
  const L = ['*LAPORAN ' + M.grup.nama_pengumuman.toUpperCase() + '*', tglPanjang_(w.tgl) + (M.grup.jam ? ' · ' + M.grup.jam : ''), ''];
  if (w.libur) { L.push('Pekanan diliburkan' + (w.keterangan ? ': ' + w.keterangan : '') + '.'); return L.join('\n'); }
  const kurang = [];
  // petugas (Tilawah 1 & 2 digabung seperti pengumuman)
  const urutan = [], grp = {};
  w.tugas.forEach(t => {
    if (!t.pelaksana) return; // peran yang belum ada di pekan itu (mis. Doa sebelum dimulai)
    const base = t.peran.replace(/\s*\d+$/, '').trim();
    if (!grp[base]) { grp[base] = []; urutan.push(base); }
    grp[base].push(t.pelaksana + (t.pengganti ? ' (menggantikan ' + t.rencana + ')' : ''));
  });
  L.push('*Petugas*');
  let no = 0;
  urutan.forEach(b => {
    L.push((++no) + '. ' + b + ' : ' + grp[b].join(' & '));
    if (/tilawah/i.test(b)) {
      if (w.tilawah) L.push('    Q.S. ' + w.tilawah.teks + ' (hal. ' + w.tilawah.halaman + ')'); else kurang.push('halaman tilawah');
    }
    if (/kultum/i.test(b)) { if (w.judul_kultum) L.push('    Judul : ' + w.judul_kultum); else kurang.push('judul kultum'); }
  });
  L.push((++no) + '. Materi inti : ' + (w.materi_tema || '-'));
  if (!w.materi_tema) kurang.push('judul materi');
  if (w.ustadz) L.push('    Pemateri : ' + w.ustadz);
  // kehadiran
  const aktif = M.members.filter(m => anggotaAktif_(m, w.tgl)).sort((a, b) => a.nama.localeCompare(b.nama));
  const hadir = aktif.filter(m => w.absen[m.id] === 'H');
  const tidak = aktif.filter(m => w.absen[m.id] && w.absen[m.id] !== 'H');
  const belum = aktif.filter(m => !w.absen[m.id]);
  if (!Object.keys(w.absen).length) kurang.push('kehadiran');
  L.push('', '*Kehadiran : ' + hadir.length + ' dari ' + aktif.length + ' orang' + (aktif.length ? ' (' + Math.round(hadir.length / aktif.length * 100) + '%)' : '') + '*');
  L.push('✅ Hadir (' + hadir.length + '):');
  hadir.forEach((m, i) => L.push((i + 1) + '. ' + m.nama));
  L.push('❌ Tidak hadir (' + tidak.length + ')' + (tidak.length ? ':' : ': -'));
  tidak.forEach((m, i) => L.push((i + 1) + '. ' + m.nama + ' — ' + ALASAN_[w.absen[m.id]]));
  if (belum.length && Object.keys(w.absen).length) L.push('❔ Belum tercatat: ' + belum.map(m => m.nama).join(', '));
  if (w.catatan) L.push('', 'Catatan: ' + w.catatan);
  L.push('', 'Dilaporkan oleh: ' + pelapor);
  return { teks: L.join('\n'), kurang };
}
function apiTeksLaporan(token, grupId, tgl) {
  const s = wajibLihat_(token, grupId);
  const M = model_(grupId);
  const w = M.weeks.find(x => x.tgl === tgl);
  if (!w) throw new Error('Pekan tidak ditemukan.');
  const ketua = M.members.find(m => m.jabatan === 'Ketua' && anggotaAktif_(m, w.tgl));
  const pelapor = s.peran === 'KETUA' || s.peran === 'ADMIN' ? (ketua ? ketua.nama + ' (Ketua ' + M.grup.nama + ')' : s.nama) : s.nama;
  const r = teksLaporan_(M, w, pelapor);
  return typeof r === 'string' ? { tanggal: tglPanjang_(w.tgl), teks: r, kurang: [] } : { tanggal: tglPanjang_(w.tgl), teks: r.teks, kurang: r.kurang };
}

function apiSimpanSusunan(token, grupId, teks) {
  const s = wajibUbah_(token, grupId);
  kunciTulis_(() => {
    const tg = tbl_(T.GRUP);
    const g = tg.rows.find(x => sama_(x.id, grupId));
    const list = str_(teks).split(/\r?\n/).map(x => str_(x).replace(/^\d+\s*[.)]\s*/, '')).filter(Boolean);
    if (!list.length) throw new Error('Susunan acara tidak boleh kosong.');
    g.susunan_acara = list.join('\n').slice(0, 3000); simpanBaris_(tg, g);
  });
  catatLog_(s.login, 'Ubah susunan acara', grupId, '', '');
  return { ok: true };
}

/** Laporan bulanan satu grup atau semua grup yang boleh dilihat ('*'). bulan = 'yyyy-mm'. */
function apiLaporan(token, grupId, bulan) {
  const s = sesi_(token);
  const m = str_(bulan).match(/^(\d{4})-(\d{2})$/);
  if (!m) throw new Error('Format bulan tidak valid.');
  const awal = bulan + '-01';
  const akhir = tambahHari_(new Date(Date.UTC(Number(m[1]), Number(m[2]), 1)).toISOString().slice(0, 10), -1);
  const today = hariIni_();
  const ids = grupId === '*' ? grupList_().map(g => g.id).filter(id => bolehLihat_(s, id)) : [grupId];
  if (!ids.every(id => bolehLihat_(s, id))) throw new Error('Anda tidak punya akses ke grup ini.');
  const grups = ids.map(id => {
    const M = model_(id);
    const ws = M.weeks.filter(w => w.tgl >= awal && w.tgl <= akhir);
    const terlaksana = ws.filter(w => !w.libur && w.tgl <= today);
    const anggota = M.members.filter(mb => ws.some(w => anggotaAktif_(mb, w.tgl))).map(mb => {
      const c = { H: 0, I: 0, S: 0, D: 0, C: 0 };
      ws.forEach(w => { const k = w.absen[mb.id]; if (c[k] !== undefined) c[k]++; });
      const n = c.H + c.I + c.S + c.D + c.C;
      let tugas = 0, digantikan = 0;
      terlaksana.forEach(w => w.tugas.forEach(t => { if (sama_(t.pelaksana, mb.nama)) tugas++; if (t.pengganti && sama_(t.rencana, mb.nama)) digantikan++; }));
      const cat = [];
      if (n && c.H / n < 0.75) cat.push('Kehadiran di bawah 75%');
      if (digantikan) cat.push('Digantikan ' + digantikan + 'x');
      if (mb.status === 'Nonaktif') cat.push('Nonaktif' + (mb.keterangan ? ' (' + mb.keterangan + ')' : ''));
      return { nama: mb.nama, jabatan: mb.jabatan, status: mb.status, H: c.H, I: c.I, S: c.S, D: c.D, C: c.C,
        persen: n ? Math.round(c.H / n * 100) : null, tugas, digantikan, catatan: cat.join('; ') };
    });
    const hadirList = terlaksana.map(w => Object.keys(w.absen).filter(k => w.absen[k] === 'H').length).filter(x => x > 0);
    return {
      grup: { id: M.grup.id, nama: M.grup.nama, hari: M.grup.hari, jam: M.grup.jam }, roles: M.roles,
      ringkasan: { pekanan: ws.filter(w => !w.libur).length, terlaksana: terlaksana.length, libur: ws.filter(w => w.libur).length,
        rataHadir: hadirList.length ? Math.round(hadirList.reduce((a, b) => a + b, 0) / hadirList.length * 10) / 10 : null,
        penggantian: terlaksana.reduce((a, w) => a + w.tugas.filter(t => t.pengganti).length, 0), anggota: anggota.length },
      anggota, kegiatan: ws.map(w => tampilanMinggu_(M, w, false)),
    };
  });
  return { bulan: BULAN[Number(m[2]) - 1] + ' ' + m[1], awal, akhir, grups, dibuat: tglIndo_(today), oleh: s.nama };
}

/* ======================================================================
 *  MENU SPREADSHEET (khusus pemilik file)
 * ====================================================================== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🕌 Pekanan')
    .addItem('1. Setup awal', 'setupAwal')
    .addItem('2. Atur PIN pengguna…', 'menuAturPin')
    .addSeparator()
    .addItem('Susun ulang jadwal grup…', 'menuSusun')
    .addItem('Rapikan & perpanjang jadwal (±1 bulan)', 'menuPerpanjang')
    .addItem('Masukkan riwayat ke jadwal', 'menuImporRiwayat')
    .addItem('Ganti nama anggota (massal)…', 'menuGantiNama')
    .addItem('Link halaman web', 'menuLinkWeb')
    .addToUi();
}

function setupAwal() {
  const ss = ss_();
  ss.setSpreadsheetTimeZone(APP.TZ);
  try { ss.setSpreadsheetLocale('id_ID'); } catch (e) { /* abaikan */ }
  try { pindahkanPin_(); } catch (e) { /* sheet Pengguna belum ada */ }
  Object.keys(HEAD).forEach(n => {
    let sh = ss.getSheetByName(n);
    if (!sh) sh = ss.insertSheet(n);
    if (!str_(sh.getRange(1, 1).getValue())) sh.getRange(1, 1, 1, HEAD[n].length).setValues([HEAD[n]]);
    sh.getRange(1, 1, 1, HEAD[n].length).setFontWeight('bold').setBackground('#14532D').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  });
  ss.getSheetByName(T.LOG).getRange('A:A').setNumberFormat('dd/mm/yyyy HH:mm');
  pasangTrigger_('perpanjangJadwalOtomatis', t => t.timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(2).inTimezone(APP.TZ));
  // susun jadwal untuk grup yang belum punya tugas
  const ada = {}; tbl_(T.TUGAS).rows.forEach(t => { ada[str_(t.grup_id)] = true; });
  const dibuat = grupList_().filter(g => !ada[g.id]).map(g => { susunUlang_(g.id, '', 'setup'); return g.nama; });
  SpreadsheetApp.getUi().alert('Setup selesai ✅' + (dibuat.length ? '\nJadwal dibuat untuk: ' + dibuat.join(', ') : '') +
    '\n• Jadwal otomatis diperpanjang tiap Senin pagi, jadi tidak pernah habis.' +
    '\n\nLangkah berikutnya: menu "2. Atur PIN pengguna" untuk setiap akun di sheet Pengguna, lalu deploy sebagai Aplikasi web.' +
    '\n\nJangan bagikan spreadsheet ini dengan akses edit. Ketua & SDM cukup memakai halaman web.');
}

function pasangTrigger_(handler, build) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === handler).forEach(t => ScriptApp.deleteTrigger(t));
  build(ScriptApp.newTrigger(handler)).create();
}

function menuAturPin() {
  const ui = SpreadsheetApp.getUi();
  const tp = tbl_(T.PENGGUNA);
  const akun = tp.rows.filter(x => str_(x.login));
  if (!akun.length) return ui.alert('Sheet Pengguna belum berisi akun.\nBaris 1 harus judul kolom: login, nama, peran, grup_id, aktif, pin_hash, salt.\nIsi akunnya mulai baris 2.');
  pindahkanPin_();
  const daftar = akun.map(x => '• ' + str_(x.login) + '  →  ' + (str_(x.nama) || '-') + ' (' + str_(x.peran) + ')' + (pinData_(x) ? '  ✓ sudah ada PIN' : '')).join('\n');
  const r1 = ui.prompt('Atur PIN — langkah 1 dari 2', 'Ketik LOGIN akun yang mau dibuatkan PIN (kata di sebelah kiri tanda →):\n\n' + daftar +
    '\n\nPIN-nya diketik di langkah berikutnya.', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const ketik = str_(r1.getResponseText());
  const u = akun.find(x => sama_(x.login, ketik)) || akun.find(x => sama_(x.nama, ketik));
  if (!u) return ui.alert('Akun "' + ketik + '" tidak ditemukan.\n\nYang tersedia:\n' + daftar + '\n\nKetik persis kata login-nya, misalnya: ' + str_(akun[0].login));
  const r2 = ui.prompt('Atur PIN — langkah 2 dari 2', 'Ketik PIN baru untuk ' + (str_(u.nama) || str_(u.login)) + ' (6–12 angka).\nCatat PIN ini; kalau lupa, cukup buat ulang lewat menu ini.', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const pin = str_(r2.getResponseText());
  if (!/^\d{6,12}$/.test(pin)) return ui.alert('PIN harus 6–12 angka.');
  pinSimpan_(u.login, pin);
  u.pin_hash = PIN_AMAN; u.salt = '';
  if (!str_(u.aktif)) u.aktif = 'Ya';
  simpanBaris_(tp, u);
  catatLog_('pemilik', 'Atur PIN', '', '', str_(u.login));
  ui.alert('PIN untuk ' + str_(u.login) + ' tersimpan ✅');
}

function menuImporRiwayat() {
  const ui = SpreadsheetApp.getUi();
  const ids = {}; tbl_(T.RIWAYAT).rows.forEach(r => { if (str_(r.grup_id)) ids[str_(r.grup_id)] = true; });
  const daftar = Object.keys(ids);
  if (!daftar.length) return ui.alert('Sheet Riwayat sudah kosong. Tidak ada yang perlu dimasukkan.');
  const ok = ui.alert('Masukkan riwayat ke jadwal', 'Data sheet Riwayat untuk grup ' + daftar.join(', ') + ' akan dipindah ke jadwal (sheet Pekanan & Tugas), ' +
    'lalu jadwal mulai pertemuan berikutnya disusun ulang supaya adil. Pekan yang dikunci tidak berubah.\n\nLanjutkan?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  const hasil = daftar.map(id => { const h = imporRiwayat_(id, 'pemilik'); return h ? 'Grup ' + id + ': ' + h.pekan + ' pekan dimasukkan, ' + h.libur + ' libur, ' + h.berubah + ' pekan disusun ulang' : 'Grup ' + id + ': -'; });
  ui.alert('Selesai ✅\n\n' + hasil.join('\n'));
}

function menuGantiNama() {
  const ui = SpreadsheetApp.getUi();
  const r1 = ui.prompt('Ganti nama anggota — langkah 1 dari 2', 'ID grup (kolom "id" di sheet Grup), misalnya: A', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const gid = str_(r1.getResponseText());
  const ada = tbl_(T.ANGGOTA).rows.filter(m => sama_(m.grup_id, gid)).map(m => str_(m.nama));
  if (!ada.length) return ui.alert('Grup "' + gid + '" tidak punya anggota.');
  const r2 = ui.prompt('Ganti nama anggota — langkah 2 dari 2', 'Tempel daftar dengan format  nama lama = nama baru  dipisah titik koma (;).\n' +
    'Contoh: Budi = Budi Santoso; Agus = Agus Salim\n\nNama sekarang: ' + ada.join(', '), ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const peta = {}, salah = [];
  str_(r2.getResponseText()).split(/[;\n]/).map(str_).filter(Boolean).forEach(x => {
    const p = x.split('=').map(str_);
    if (p.length !== 2 || !p[0] || !p[1]) return salah.push(x);
    if (!ada.some(n => sama_(n, p[0]))) return salah.push(p[0] + ' (tidak ada di grup)');
    peta[p[0]] = p[1].replace(/\s+/g, ' ');
  });
  if (salah.length) return ui.alert('Belum diproses. Periksa bagian ini:\n• ' + salah.join('\n• '));
  const n = kunciTulis_(() => gantiNama_(gid, peta));
  catatLog_('pemilik', 'Ganti nama massal', gid, '', Object.keys(peta).map(k => k + ' → ' + peta[k]).join('; '));
  ui.alert('Selesai ✅ ' + n + ' nama anggota diganti. Jadwal, riwayat, dan absensi lama ikut menyesuaikan.');
}

function menuSusun() {
  const ui = SpreadsheetApp.getUi();
  const r1 = ui.prompt('Susun ulang jadwal', 'ID grup (kolom "id" di sheet Grup):', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const id = str_(r1.getResponseText());
  const r2 = ui.prompt('Susun ulang jadwal ' + id, 'Mulai tanggal (yyyy-mm-dd), kosongkan = hari ini:', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const n = susunUlang_(id, ymd_(r2.getResponseText()) || hariIni_(), 'pemilik');
  ui.alert(n + ' pekan diperbarui.');
}

function menuPerpanjang() {
  const h = perpanjangJadwalOtomatis();
  SpreadsheetApp.getUi().alert(h.length ? h.join('\n') : 'Jadwal sudah tersusun ±1 bulan ke depan. Tidak ada yang perlu diubah.');
}

function menuLinkWeb() {
  let url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) { url = ''; }
  SpreadsheetApp.getUi().alert(url ? 'Link halaman web:\n' + url : 'Belum di-deploy. Editor Apps Script → Terapkan → Deployment baru → Aplikasi web.');
}

/* untuk pengujian di luar Google */
if (typeof module !== 'undefined') module.exports = { susunCore_, permutasi_, hitungTilawah_, teksPengumuman_ };
