/**
 * Membuat data contoh (semua nama fiktif) untuk pratinjau lokal & file database contoh.
 * Jalankan: node dev/buat_contoh.js   → menulis dev/db_contoh.json
 */
const fs = require('fs'), path = require('path'); const { makeGas } = require('./fakegas');
const H = {
  Grup: ['id', 'nama', 'nama_pengumuman', 'jam', 'mulai', 'peran', 'susunan_acara', 'aktif'],
  Anggota: ['id', 'grup_id', 'nama', 'jabatan', 'status', 'masuk', 'keluar', 'keterangan'],
  Pekanan: ['grup_id', 'tanggal', 'libur', 'keterangan', 'kunci', 'halaman', 'judul_kultum', 'ustadz', 'materi_tema', 'catatan', 'sumber'],
  Tugas: ['grup_id', 'tanggal', 'urut', 'peran', 'rencana', 'pengganti'],
  Absensi: ['grup_id', 'tanggal', 'anggota_id', 'nama', 'kode'],
  Riwayat: ['grup_id', 'tanggal', 'urut', 'peran', 'nama', 'pengganti'],
  Pengguna: ['login', 'nama', 'peran', 'grup_id', 'aktif', 'pin_hash', 'salt'],
  Log: ['waktu', 'oleh', 'aksi', 'grup_id', 'tanggal', 'detail'],
  Ustadz: ['id', 'nama', 'aktif', 'keterangan'],
};
const susunan = 'Pembukaan\nTilawah (dipandu Pak Ustadz)\nKultum\nMateri dari Pak Ustadz\nPengumuman\nPenutup (doa penutup majelis bersama)';
const A = ['Ahmad Fauzan', 'Bagus Pratama', 'Dimas Saputra', 'Eko Wahyudi', 'Fajar Nugroho', 'Hendra Kurniawan', 'Imam Syafii', 'Joko Susilo', 'Kurniawan Hadi', 'Lukman Hakim', 'Rizky Maulana', 'Yusuf Ramadhan'];
const B = ['Agus Salim', 'Budi Hartono', 'Candra Wijaya', 'Dedi Firmansyah', 'Fikri Aziz', 'Galih Permana', 'Hasan Basri', 'Irfan Hidayat'];
const db = Object.fromEntries(Object.entries(H).map(([k, h]) => [k, [h]]));
db.Grup.push(['A', 'Grup A', 'PENGAJIAN PEKANAN GRUP A', '13.30 wib', 'D:2026-09-04', 'MC,Tilawah 1,Tilawah 2,Kultum', susunan, 'Ya']);
db.Grup.push(['B', 'Grup B', 'PENGAJIAN PEKANAN GRUP B', '13.00 wib', 'D:2026-09-07', 'MC,Tilawah,Kultum', susunan, 'Ya']);
let no = 0;
A.forEach(n => db.Anggota.push(['M' + String(++no).padStart(3, '0'), 'A', n, n === 'Yusuf Ramadhan' ? 'Ketua' : 'Anggota', 'Aktif', '', '', '']));
B.forEach(n => db.Anggota.push(['M' + String(++no).padStart(3, '0'), 'B', n, n === 'Hasan Basri' ? 'Ketua' : 'Anggota', 'Aktif', '', '', '']));
db.Pengguna.push(['admin', 'Admin Contoh', 'ADMIN', '', 'Ya', '', ''], ['ketua_a', 'Yusuf Ramadhan', 'KETUA', 'A', 'Ya', '', ''],
  ['ketua_b', 'Hasan Basri', 'KETUA', 'B', 'Ya', '', ''], ['sdm', 'Bagian SDM', 'SDM', '', 'Ya', '', '']);
db.Ustadz.push(['U001', 'Ust. Abdullah', 'Ya', ''], ['U002', 'Ust. Hamzah', 'Ya', ''], ['U003', 'Ust. Zainal', 'Tidak', 'Sudah tidak mengisi']);

const g = makeGas(db, '2026-11-05T05:00:00Z');
g.susunUlang_('A', '', 'contoh'); g.susunUlang_('B', '', 'contoh');
const tp = g.tbl_('Pengguna'); tp.rows.forEach(u => g.pinSimpan_(u.login, '123456'));
const T = g.apiLogin('admin', '123456').token;
g.apiLibur(T, 'A', '2026-10-16', true, 'Libur kegiatan kantor');
const kultum = ['Keutamaan sholat berjamaah', 'Menjaga lisan', 'Sabar dalam bekerja', 'Adab kepada orang tua', 'Pentingnya sedekah', 'Jujur dalam muamalah', 'Menjaga amanah', 'Syukur nikmat'];
const materi = ['Tafsir Al-Fatihah', 'Fiqih thaharah', 'Sirah: hijrah ke Madinah', 'Akhlak seorang muslim', 'Fiqih sholat jamak & qashar', 'Tazkiyatun nafs', 'Adab menuntut ilmu', 'Muamalah yang halal'];
const ust = ['Ust. Abdullah', 'Ust. Hamzah'];
const KD = ['I', 'S', 'D', 'A'];
['A', 'B'].forEach((gid, gi) => {
  const K = g.apiKelola(T, gid);
  const lewat = K.weeks.filter(w => !w.libur && w.tgl < '2026-11-05');
  lewat.forEach((w, wi) => {
    if (gid === 'A' && w.tgl === '2026-10-09') g.apiUbahPetugas(T, gid, w.tgl, 0, 'Lukman Hakim', 'pengganti');
    const absen = {}; K.anggota.forEach((m, i) => { absen[m.id] = (i * 7 + wi * 3 + gi) % 11 === 0 ? KD[(i + wi) % 4] : 'H'; });
    g.apiSimpanCatatan(T, gid, w.tgl, Object.assign({ absen, judul_kultum: kultum[wi % 8], ustadz: ust[wi % 2], materi_tema: materi[(wi + gi * 3) % 8] }, wi === 0 ? { halaman: gid === 'A' ? '2' : '282' } : {}));
  });
});
const out = g._dump(); out.Log = out.Log.slice(0, 1);
out.Pengguna = out.Pengguna.map((r, i) => i ? r.map((v, j) => j >= 5 ? '' : v) : r); // PIN tidak ikut disimpan
fs.writeFileSync(path.join(__dirname, 'db_contoh.json'), JSON.stringify(out));
console.log('db_contoh.json:', Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length - 1])));
