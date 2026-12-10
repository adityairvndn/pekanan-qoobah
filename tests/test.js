// Tes perilaku penting Pekanan Qoobah. Jalankan: npm test   (atau: node tests/test.js)
// Memakai data contoh (dev/db_contoh.json, nama fiktif) dan waktu tiruan, jadi hasilnya selalu sama.
// Grup A bertemu tiap Jumat 13.30 (MC, Tilawah 1, Tilawah 2, Kultum); Grup B tiap Senin (MC, Tilawah, Kultum).
const fs = require('fs'), path = require('path');
const { makeGas } = require('../dev/fakegas');

const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, '../dev/db_contoh.json'), 'utf8'));
// Grup A di data contoh punya 12 anggota untuk 4 peran: tiap orang HARUS bertugas tepat tiap 3 pekan, tanpa ruang
// sama sekali, jadi setiap penggantian pasti membuat seseorang bertugas berdekatan. Grup asli punya 16 anggota.
// Untuk tes penggantian & keadilan setahun dipakai DATA16: Grup A + 4 anggota (masuk 2 Nov 2026) = 16 anggota.
const DATA16 = JSON.parse(JSON.stringify(DATA));
['Rahmat Hidayat', 'Teguh Santoso', 'Wahyu Prasetyo', 'Zainal Arifin'].forEach((n, i) => DATA16.Anggota.push(['M1' + String(i).padStart(2, '0'), 'A', n, 'Anggota', 'Aktif', 'D:2026-11-02', '', '']));
const LINK = 'https://contoh.link/info';
const CFG = { LINK_INFO: LINK, LINK_SPREADSHEET: '' };

let lulus = 0, gagal = 0;
function ok(cond, pesan) {
  if (cond) { lulus++; console.log('  ✓ ' + pesan); }
  else { gagal++; console.log('  ✗ ' + pesan); }
}
function bagian(judul) { console.log('\n' + judul); }
function harus_gagal(fn) { try { fn(); return false; } catch (e) { return e.message || true; } }

/** Sistem baru di atas data (default: data contoh) pada waktu tertentu (ISO UTC). */
function sistem(waktu, data = DATA, config = CFG) { return makeGas(JSON.parse(JSON.stringify(data)), waktu, { config }); }
/** Masuk sebagai akun (PIN tes 123456). PIN tersimpan di Script Properties tiruan, jadi diatur ulang tiap sistem baru. */
function masuk(g, login = 'ketua_a') { g.tbl_('Pengguna').rows.forEach(u => g.pinSimpan_(u.login, '123456')); return g.apiLogin(login, '123456').token; }
const pekan = (g, grup, tgl) => g.model_(grup).weeks.find(w => w.tgl === tgl);
const petugas = (g, grup, tgl) => pekan(g, grup, tgl).tugas.map(t => t.pelaksana);
const tambahHari = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** Keseimbangan peran: selisih terbesar anggota aktif dari bagian adilnya di satu jenis peran (Tilawah 1 & 2 = Tilawah),
 *  dan persen tugas (mulai `sejak`) yang jenisnya sama dengan tugas orang itu sebelumnya. */
function keseimbanganPeran(g, M, sejak) {
  const pj = g.peranOrang_(M), last = {}; let sama = 0, n = 0;
  const maks = Math.max(...M.members.filter(m => m.status === 'Aktif').map(m => {
    const p = pj[m.nama.toLowerCase()] || { cnt: {}, exp: {} };
    return Math.max(0, ...Object.keys(p.exp).map(j => Math.abs(g.lebihJenis_(p, j))));
  }));
  M.weeks.filter(w => !w.libur).forEach(w => w.tugas.forEach(t => {
    const p = t.pelaksana, j = g.jenisPeran_(t.peran); if (!p) return;
    if (w.tgl >= sejak && last[p]) { n++; if (last[p] === j) sama++; }
    last[p] = j;
  }));
  return { maks, persen: Math.round(100 * sama / n) };
}

// ======================================================================
bagian('Keamanan & akses');
{
  const g = sistem('2026-11-05T05:00:00Z');
  const tk = masuk(g);
  const baris = g.tbl_('Pengguna').rows.map(u => String(u.pin_hash) + String(u.salt)).join('');
  ok(!/[A-Za-z0-9+/]{30,}/.test(baris), 'hash PIN tidak tersimpan di sheet Pengguna (yang bisa dilihat anggota)');
  ok(harus_gagal(() => g.apiKelola('token-palsu', 'A')), 'tanpa login yang sah, data ketua tidak bisa diambil');
  ok(harus_gagal(() => g.apiKelola(tk, 'B')), 'ketua Grup A tidak bisa membuka data Grup B');
  const g2 = sistem('2026-11-05T05:00:00Z'); masuk(g2);
  for (let i = 0; i < 5; i++) harus_gagal(() => g2.apiLogin('ketua_a', '000000'));
  ok(/Terlalu banyak/.test(harus_gagal(() => g2.apiLogin('ketua_a', '123456'))), 'salah PIN 5 kali → akun dikunci sementara, PIN benar pun ditolak');
  const sdm = masuk(g, 'sdm');
  ok(g.apiKelola(sdm, 'A') && harus_gagal(() => g.apiUbahPetugas(sdm, 'A', '2026-11-13', 0, 'Imam Syafii', 'ubah')), 'SDM bisa melihat, tetapi tidak bisa mengubah jadwal');
}

// ======================================================================
bagian('Jadwal ±1 bulan ke depan');
{
  const g = sistem('2026-11-05T05:00:00Z');
  const M = g.model_('A');
  ok(g.akhirTerjadwal_(M) <= tambahHari('2026-11-05', 28), 'petugas disusun paling jauh 4 pekan ke depan (sampai ' + g.akhirTerjadwal_(M) + ')');
  ok(M.weeks.some(w => w.tgl >= '2027-10-01'), 'tanggal pertemuan tetap tersedia setahun ke depan (supaya bisa ditandai libur)');
  const gs = sistem('2026-11-09T02:00:00Z'); // Senin, pemicu otomatis
  gs.perpanjangJadwalOtomatis();
  ok(gs.akhirTerjadwal_(gs.model_('A')) === '2026-12-04', 'perpanjangan Senin menambah jadwal sampai 4 pekan ke depan (4 Des)');
  ok(gs.perpanjangJadwalOtomatis().length === 0, 'dijalankan dua kali: yang kedua tidak mengubah apa-apa');
}

// ======================================================================
bagian('Ganti petugas mendadak (pengumuman Jumat sesudah acara + pengingat Kamis)');
let simpanan; // dipakai bagian berikutnya
{
  const g = sistem('2026-11-05T05:00:00Z', DATA16); // Kamis 5 Nov, acara besok
  const tk = masuk(g);
  const sebelum6 = petugas(g, 'A', '2026-11-06'), sebelum13 = petugas(g, 'A', '2026-11-13');
  const kand = g.kandidat_(g.model_('A'), '2026-11-06', 3);
  ok(kand.length && kand[0].jarakPekan >= 2 && g.apiKandidat(tk, 'A', '2026-11-06', 3)[0].nama === kand[0].nama, 'saran pengganti teratas tidak bertugas berdekatan (' + kand[0].nama + ')');
  const r = g.apiUbahPetugas(tk, 'A', '2026-11-06', 3, kand[0].nama, 'pengganti', 'D');
  ok(petugas(g, 'A', '2026-11-06').slice(0, 3).join() === sebelum6.slice(0, 3).join() && petugas(g, 'A', '2026-11-06')[3] === kand[0].nama, 'hanya petugas yang berhalangan yang berganti');
  ok(petugas(g, 'A', '2026-11-13').join() === sebelum13.join(), 'Jumat depan (13 Nov, diumumkan besok di acara) tidak diubah');
  ok(r.perubahan.every(x => x.tgl >= '2026-11-20'), 'penyeimbangan jumlah tugas baru mulai 20 Nov (' + r.perubahan.length + ' tugas bergeser)');
  ok(r.perubahan.length <= 8, 'yang bergeser sedikit saja (' + r.perubahan.length + ' tugas)');
  ok(r.ralat && /besok/.test(r.ralat) && r.ralat.includes('menggantikan ' + sebelum6[3]) && r.ralat.endsWith('Informasi selengkapnya bisa cek di ' + LINK), 'teks ralat WA siap kirim, diakhiri link informasi');
  const kw = g.apiKelola(tk, 'A').weeks.find(w => w.tgl === '2026-11-06');
  ok(kw.tugas[3].alasan === 'D', 'alasan berhalangan (dinas) tersimpan untuk ketua');
  ok(!('alasan' in g.apiPublik('A').weeks.find(w => w.tgl === '2026-11-06').tugas[3]), 'alasan (mis. sakit) tidak tampil di halaman anggota');

  const gj = sistem('2026-11-06T01:00:00Z', g._dump()); const tj = masuk(gj); // Jumat pagi
  const s13 = petugas(gj, 'A', '2026-11-13');
  const r2 = gj.apiUbahPetugas(tj, 'A', '2026-11-06', 1, gj.apiKandidat(tj, 'A', '2026-11-06', 1)[0].nama, 'pengganti', 'S');
  ok(/hari ini/.test(r2.ralat) && (r2.ralat.match(/🔄/g) || []).length === 2, 'Jumat pagi: ralat "hari ini" memuat kedua perubahan');
  ok(petugas(gj, 'A', '2026-11-13').join() === s13.join(), 'Jumat: petugas 13 Nov (diumumkan hari ini) tidak diubah');

  const gs = sistem('2026-11-07T03:00:00Z', gj._dump()); const ts = masuk(gs); // Sabtu
  const a13 = petugas(gs, 'A', '2026-11-13');
  const r3 = gs.apiUbahPetugas(ts, 'A', '2026-11-13', 2, gs.apiKandidat(ts, 'A', '2026-11-13', 2)[0].nama, 'pengganti', 'I');
  ok(r3.ralat && r3.ralat.includes('*Jumat, 13 November 2026*'), 'Sabtu: ganti petugas Jumat depan (sudah diumumkan) → ada teks ralat');
  ok(petugas(gs, 'A', '2026-11-13').every((n, i) => i === 2 || n === a13[i]), 'Sabtu: petugas lain 13 Nov tetap');
  const r4 = gs.apiUbahPetugas(ts, 'A', '2026-11-27', 0, gs.apiKandidat(ts, 'A', '2026-11-27', 0)[0].nama, 'pengganti', 'I');
  ok(!r4.ralat, 'ganti untuk pekan yang belum diumumkan: tidak perlu ralat');
  const isi = pekan(gs, 'A', '2026-11-20').tugas.map(t => t.pelaksana).join();
  const bebas = gs.model_('A').members.find(m => m.status === 'Aktif' && !isi.split(',').includes(m.nama)).nama;
  const r5 = gs.apiUbahPetugas(ts, 'A', '2026-11-20', 0, bebas, 'ubah');
  ok(!r5.perubahan || !r5.perubahan.length, 'tukar jadwal (mode ubah) tidak menyusun ulang pekan lain');
  ok(pekan(gs, 'A', '2026-11-20').tugas.map(t => t.pelaksana).join() !== isi, 'tukar jadwal tersimpan');
  simpanan = gs._dump();
}

// ======================================================================
bagian('Adil per jenis peran (Tilawah 1 & 2 dihitung satu jenis)');
{
  // Kamis 5 Nov, ganti Tilawah 2 pada 20 Nov. Semua calon sama-sama 4 tugas (jatah 4) dan sama-sama berdekatan
  // (12 anggota / 4 peran), jadi urutannya ditentukan jumlah Tilawah-nya. Versi lama menyarankan orang yang
  // 3 dari 4 tugasnya Tilawah di urutan 2, karena Tilawah 1 dan Tilawah 2 dihitung terpisah.
  const g = sistem('2026-11-05T05:00:00Z'), M = g.model_('A');
  const l = g.kandidat_(M, '2026-11-20', 2), til = c => c.pr.cnt.Tilawah || 0, akhir = l[l.length - 1];
  const tilawah = nama => M.weeks.filter(w => !w.libur).reduce((s, w) => s + [1, 2].filter(r => w.tugas[r].pelaksana === nama).length, 0);
  ok(l.length && l.every(c => til(c) === tilawah(c.nama)), 'jumlah Tilawah tiap calon = Tilawah 1 + Tilawah 2');
  ok(l.every((c, i) => !i || til(l[i - 1]) <= til(c)) && til(l[0]) < til(akhir),
    'calon diurutkan dari yang paling jarang Tilawah: ' + l.map(til).join(', ') + ' kali (saran: ' + l[0].nama + ')');
  const sejenis = c => c.alasan.some(a => /^Tugas (sebelumnya|berikutnya|sebelum & sesudahnya) juga Tilawah$/.test(a));
  ok(l.some(sejenis) && l.every((c, i) => !i || !sejenis(l[i - 1]) || sejenis(c)),
    'yang tugas sebelum/sesudahnya juga Tilawah ditaruh sesudah yang bukan (' + l.filter(sejenis).map(c => c.nama).join(', ') + ')');
  ok(akhir.alasan.some(a => /^Peran: MC \d+ · Tilawah \d+ · Kultum \d+; Tilawah adilnya [\d,]+ \(sudah lebih\)$/.test(a)), 'alasan menampilkan jumlah tiap peran dan bagian adilnya');
}

// ======================================================================
bagian('Anggota baru / keluar');
{
  const gm = sistem('2026-11-09T02:00:00Z'); gm.perpanjangJadwalOtomatis();
  const g = sistem('2026-11-12T04:40:00Z', gm._dump()); const tk = masuk(g); // Kamis 12 Nov
  const umum = () => ['2026-11-13', '2026-11-20'].map(d => petugas(g, 'A', d).join()).join('|');
  const sb = umum();
  const r = g.apiAnggota(tk, 'A', 'tambah', { nama: 'Anggota Baru', masuk: '2026-11-13' });
  ok(r.ok && g.model_('A').members.some(m => m.nama === 'Anggota Baru' && m.status === 'Aktif'), 'anggota baru tersimpan');
  ok(umum() === sb, 'tambah anggota hari Kamis: petugas 13 & 20 Nov yang sudah diumumkan tidak berubah');
  let dump = g._dump();
  for (let d = '2026-11-16'; d <= '2027-01-04'; d = tambahHari(d, 7)) { const gg = sistem(d + 'T02:00:00Z', dump); gg.perpanjangJadwalOtomatis(); dump = gg._dump(); }
  const gz = sistem('2027-01-04T03:00:00Z', dump);
  const tugasBaru = gz.model_('A').weeks.filter(w => w.tugas.some(t => t.pelaksana === 'Anggota Baru')).map(w => w.tgl);
  ok(tugasBaru.length >= 1 && tugasBaru.length <= 4, 'anggota baru kebagian tugas bertahap, tidak ditumpuk (' + tugasBaru.join(', ') + ')');

  const g2 = sistem('2026-11-12T04:40:00Z', gm._dump()); const t2 = masuk(g2);
  const keluar = g2.model_('A').members.find(m => m.nama === petugas(g2, 'A', '2026-11-27')[0]);
  g2.apiAnggota(t2, 'A', 'keluar', { id: keluar.id, tanggal: '2026-11-14', keterangan: 'resign' });
  const masih = g2.model_('A').weeks.filter(w => w.tgl >= '2026-11-14' && w.tugas.some(t => t.pelaksana === keluar.nama));
  ok(masih.length === 0, 'anggota yang keluar (' + keluar.nama + ') hilang dari semua jadwal sesudah tanggal keluar');
}

// ======================================================================
bagian('Libur');
{
  const g = sistem('2026-11-12T04:40:00Z', simpanan); const tk = masuk(g);
  const umum = () => ['2026-11-13', '2026-11-20'].map(d => petugas(g, 'A', d).join()).join('|');
  const sb = umum();
  g.apiLibur(tk, 'A', '2026-11-27', true, 'Libur kantor');
  ok(pekan(g, 'A', '2026-11-27').libur && umum() === sb, 'meliburkan 27 Nov tidak mengubah jadwal yang sudah diumumkan');
  g.apiLibur(tk, 'A', '2026-11-27', false, '');
  ok(!pekan(g, 'A', '2026-11-27').libur && petugas(g, 'A', '2026-11-27').every(Boolean), 'batal libur: 27 Nov dapat petugas lagi');
}

// ======================================================================
bagian('Pengumuman & tilawah');
{
  const g = sistem('2026-11-05T05:00:00Z');
  const M = g.model_('A'), w = pekan(g, 'A', '2026-11-06');
  const teks = g.teksPengumuman_(M, w);
  ok(/🎤 \*MC\* : /.test(teks) && /📖 \*Tilawah\* : .+ & /.test(teks) && /🗣️ \*Kultum\* : /.test(teks), 'pengumuman memuat MC, kedua pembaca tilawah, dan kultum');
  ok(/📋 \*Susunan Acara\*/.test(teks), 'pengumuman memuat susunan acara');
  ok(teks.endsWith("Wassalamu'alaikum Warahmatullahi Wabarakatuh\n\nInformasi selengkapnya bisa cek di " + LINK), 'pengumuman diakhiri link informasi dari Config');
  const g0 = sistem('2026-11-05T05:00:00Z', DATA, { LINK_INFO: '' });
  ok(g0.teksPengumuman_(g0.model_('A'), pekan(g0, 'A', '2026-11-06')).endsWith('Wabarakatuh'), 'LINK_INFO kosong → tanpa footer');
  const h = n => g.bacaanHalaman_(n).teks;
  ok(h(1) === 'Al-Fatihah 1–7' && h(2) === 'Al-Baqarah 1–5' && h(60) === "Ali 'Imran 78–83" && h(604) === 'Al-Ikhlas 1 – An-Nas 6', 'bacaan 1 halaman mushaf benar (hal. 1, 2, 60, 604)');
}

// ======================================================================
bagian('Setahun berjalan: tetap adil');
{
  // Tiap Senin jadwal diperpanjang; kadang Kamis/Jumat pagi ada yang berhalangan dan diganti saran teratas.
  let seed = Number(process.env.SEED || 7);
  const acak = n => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor((((t ^ t >>> 14) >>> 0) / 4294967296) * n); };
  let dump = JSON.parse(JSON.stringify(DATA16)), ganti = 0, umumBerubah = 0;
  for (let senin = '2026-11-09'; senin <= '2027-10-25'; senin = tambahHari(senin, 7)) {
    let g = sistem(senin + 'T02:00:00Z', dump); g.perpanjangJadwalOtomatis(); dump = g._dump();
    for (const h of [3, 4]) {
      if (acak(6) !== 0) continue;
      const jum = tambahHari(senin, 4);
      g = sistem(tambahHari(senin, h) + 'T01:00:00Z', dump); const tk = masuk(g);
      const w = pekan(g, 'A', jum);
      if (w && !w.libur && w.tugas[0].pelaksana) {
        const depan = g.model_('A').weeks.filter(x => x.tgl > jum && x.tgl <= tambahHari(jum, 7)).map(x => x.tugas.map(t => t.pelaksana).join()).join('|');
        const u = acak(4), c = g.apiKandidat(tk, 'A', jum, u);
        if (c.length) { g.apiUbahPetugas(tk, 'A', jum, u, c[0].nama, 'pengganti', 'I'); ganti++; }
        if (g.model_('A').weeks.filter(x => x.tgl > jum && x.tgl <= tambahHari(jum, 7)).map(x => x.tugas.map(t => t.pelaksana).join()).join('|') !== depan) umumBerubah++;
      }
      dump = g._dump();
    }
  }
  const gz = sistem('2027-10-25T03:00:00Z', dump), MZ = gz.model_('A'), akhir = gz.akhirTerjadwal_(MZ);
  const sejakAwal = MZ.members.filter(m => m.status === 'Aktif' && !m.masuk).map(m => m.nama);
  const tot = {}, last = {}; let rapat = 0;
  MZ.weeks.filter(w => !w.libur && w.tgl <= akhir).forEach(w => w.tugas.forEach(t => {
    const n = t.pelaksana; if (!n) return; tot[n] = (tot[n] || 0) + 1;
    if (last[n] && w.tgl > '2026-11-06' && (Date.parse(w.tgl) - Date.parse(last[n])) / 864e5 < 14) { rapat++; if (process.env.DEBUG) console.log('    rapat:', n, last[n], w.tgl, t.pengganti ? '(pengganti, asli ' + t.rencana + ')' : ''); }
    last[n] = w.tgl;
  }));
  const v = sejakAwal.map(n => tot[n] || 0);
  ok(umumBerubah === 0, 'setelah ' + ganti + ' kali ganti mendadak, jadwal Jumat depan yang sudah diumumkan tidak pernah berubah');
  ok(Math.max(...v) - Math.min(...v) <= 2, 'jumlah tugas setahun tetap rata: ' + Math.min(...v) + '–' + Math.max(...v) + ' kali (termasuk giliran pengganti yang sudah dijadwalkan)');
  ok(rapat === 0, 'tidak ada yang bertugas dua pekan berturut-turut');
  const kp = keseimbanganPeran(gz, MZ, '2026-11-09');
  ok(kp.maks <= 1.5, 'peran tiap orang tetap merata: selisih terbesar dari bagian adilnya ' + kp.maks.toFixed(2) + ' tugas');
  ok(kp.persen <= 15, 'jarang dapat jenis peran yang sama dengan tugas sebelumnya (' + kp.persen + '%; versi lama 23%)');
}

// ======================================================================
bagian('Peran baru (Doa) mulai pertemuan terdekat');
{
  // Kamis 5 Nov (H-1): Doa ditambahkan ke peran Grup A (16 anggota). 6 & 13 Nov sudah diumumkan.
  const data = JSON.parse(JSON.stringify(DATA16));
  data.Grup.find(r => r[0] === 'A')[data.Grup[0].indexOf('peran')] = 'MC,Tilawah 1,Tilawah 2,Kultum,Doa';
  const g = sistem('2026-11-05T05:00:00Z', data), tk = masuk(g);
  const s6 = petugas(g, 'A', '2026-11-06'), s13 = petugas(g, 'A', '2026-11-13');
  ok(s6.length === 5 && !s6[4] && s6.slice(0, 4).every(Boolean), 'peran Doa muncul di pertemuan besok, masih kosong');
  const pilihan = g.apiKandidat(tk, 'A', '2026-11-06', 4)[0].nama; // yang tidak bertugas berdekatan, supaya cek "berturut-turut" di bawah adil
  g.apiUbahPetugas(tk, 'A', '2026-11-06', 4, pilihan, 'ubah');
  ok(petugas(g, 'A', '2026-11-06').join() === s6.slice(0, 4).concat(pilihan).join(), 'Doa besok diisi nama pilihan ketua, 4 petugas lain tetap');
  ok(g.teksPengumuman_(g.model_('A'), pekan(g, 'A', '2026-11-06')).includes('🤲 *Doa* : ' + pilihan), 'pengumuman memuat 🤲 Doa');
  g.apiUbahPetugas(tk, 'A', '2026-11-13', 4, g.apiKandidat(tk, 'A', '2026-11-13', 4)[0].nama, 'ubah');
  const dari = g.dariAman_(g.model_('A'));
  g.susunUlang_('A', dari, 'tes');
  ok(petugas(g, 'A', '2026-11-13').slice(0, 4).join() === s13.slice(0, 4).join() && petugas(g, 'A', '2026-11-13')[4], '13 Nov (sudah diumumkan): 4 petugas lama tetap, Doa terisi');
  const M = g.model_('A'), akhir = g.akhirTerjadwal_(M);
  const baru = M.weeks.filter(w => !w.libur && w.tgl >= dari && w.tgl <= akhir);
  ok(baru.length && baru.every(w => { const n = w.tugas.map(t => t.pelaksana); return n.every(Boolean) && new Set(n).size === 5; }), 'mulai ' + baru[0].tgl + ' tiap pertemuan 5 petugas berbeda');
  ok(!g.apiTeksLaporan(tk, 'A', '2026-10-30').teks.includes('Doa'), 'laporan pekan sebelum ada Doa tidak menulis "Doa : -"');

  // setahun ke depan: jatah pekan lalu tetap 4 tugas (bukan 5), jadi anggota lama tidak "berutang" tugas tambahan
  let dump = g._dump();
  for (let senin = '2026-11-09'; senin <= '2027-10-25'; senin = tambahHari(senin, 7)) { const gs = sistem(senin + 'T02:00:00Z', dump); gs.perpanjangJadwalOtomatis(); dump = gs._dump(); }
  const gz = sistem('2027-10-25T03:00:00Z', dump), MZ = gz.model_('A'), az = gz.akhirTerjadwal_(MZ);
  const jatah = {}, tot = {}, doa = {}, last = {}; let rapat = 0;
  MZ.weeks.filter(w => !w.libur && w.tgl <= az).forEach(w => {
    const akt = MZ.members.filter(m => gz.anggotaAktif_(m, w.tgl)), isi = w.tugas.filter(t => t.pelaksana).length;
    akt.forEach(m => { jatah[m.nama] = (jatah[m.nama] || 0) + isi / akt.length; });
    w.tugas.forEach((t, r) => {
      const n = t.pelaksana; if (!n) return;
      tot[n] = (tot[n] || 0) + 1; if (r === 4) doa[n] = (doa[n] || 0) + 1;
      if (last[n] && (Date.parse(w.tgl) - Date.parse(last[n])) / 864e5 < 14) rapat++;
      last[n] = w.tgl;
    });
  });
  const aktif = MZ.members.filter(m => m.status === 'Aktif').map(m => m.nama);
  const selisih = Math.max(...aktif.map(n => Math.abs((tot[n] || 0) - jatah[n])));
  ok(selisih < 1, 'setahun dengan Doa: tugas tiap orang (termasuk anggota baru) sesuai jatahnya, selisih terbesar ' + selisih.toFixed(2));
  const vd = aktif.map(n => doa[n] || 0);
  ok(Math.max(...vd) - Math.min(...vd) <= 1, 'Doa bergilir merata: ' + Math.min(...vd) + '–' + Math.max(...vd) + ' kali per orang');
  ok(rapat === 0, 'dengan 5 peran pun tidak ada yang bertugas dua pekan berturut-turut');
  const kp = keseimbanganPeran(gz, MZ, '2026-11-14');
  ok(kp.maks < 1, 'setahun dengan Doa: tiap jenis peran sesuai bagian adilnya, selisih terbesar ' + kp.maks.toFixed(2) + ' tugas');
  ok(kp.persen <= 5, 'jenis peran sama dengan tugas sebelumnya hanya ' + kp.persen + '% (versi lama 12%)');
}

// ======================================================================
bagian('Kehadiran: Cuti menggantikan Alpa');
{
  const g = sistem('2026-11-05T05:00:00Z'), tk = masuk(g);
  const [m0, m1] = g.model_('A').members;
  const absen = {}; g.model_('A').members.forEach(m => { absen[m.id] = m.id === m0.id ? 'C' : m.id === m1.id ? 'A' : 'H'; });
  g.apiSimpanCatatan(tk, 'A', '2026-10-30', { absen });
  const w = pekan(g, 'A', '2026-10-30');
  ok(w.absen[m0.id] === 'C' && !w.absen[m1.id], 'Cuti tersimpan; kode Alpa (A) tidak diterima lagi');
  ok(g.apiTeksLaporan(tk, 'A', '2026-10-30').teks.includes(m0.nama + ' — Cuti'), 'laporan SDM menulis "Cuti"');
  ok(g.apiLaporan(tk, 'A', '2026-10').grups[0].anggota.find(a => a.nama === m0.nama).C === 1, 'laporan bulanan menghitung Cuti');
  const c = g.apiKandidat(tk, 'A', '2026-11-20', 0)[0].nama;
  g.apiUbahPetugas(tk, 'A', '2026-11-20', 0, c, 'pengganti', 'C');
  ok(g.apiKelola(tk, 'A').weeks.find(x => x.tgl === '2026-11-20').tugas[0].alasan === 'C', 'Cuti bisa jadi alasan ganti petugas');
}

// ======================================================================
/** Jalankan skrip Index.html di "browser tiruan" (DOM minimal, tanpa Google) dengan data publik grup, untuk menguji tampilan anggota. */
function halaman(pub) {
  const vm = require('vm');
  const js = fs.readFileSync(path.join(__dirname, '../apps-script/Index.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1].replace(/<\?!=[\s\S]*?\?>/g, '""');
  const el = {};
  const node = () => { const c = new Set(); return { innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, cls: c, addEventListener() {}, remove() {},
    classList: { add: x => c.add(x), remove: x => c.delete(x), contains: x => c.has(x), toggle: (x, on) => ((on === undefined ? !c.has(x) : on) ? c.add(x) : c.delete(x)) } }; };
  const document = { querySelector: s => el[s] || (el[s] = node()), querySelectorAll: () => [], createElement: node, body: node() };
  const ctx = vm.createContext({ document, window: { addEventListener() {}, scrollTo() {} }, setTimeout: () => 0, clearTimeout() {}, console });
  vm.runInContext(js, ctx);
  vm.runInContext('S.pub = ' + JSON.stringify(pub) + '; S.grup = S.pub.grup.id;', ctx);
  return {
    buka: (v, tab) => { vm.runInContext((tab ? 'S.peranTab = ' + JSON.stringify(tab) + ';' : '') + 'go(' + JSON.stringify(v) + ')', ctx); return el['#main'].innerHTML; },
    tabTampil: () => !el['#tabs'].cls.has('hide'),
    jalan: kode => vm.runInContext(kode, ctx),
  };
}

bagian('Halaman anggota tanpa login: Papan Peran & Cara Kerja');
{
  const g = sistem('2026-11-05T05:00:00Z'), pub = g.apiPublik('A'), hal = halaman(pub);
  const aktif = pub.rekap.filter(r => r.status !== 'Nonaktif');
  const til = hal.buka('peran', 'Tilawah');
  ok(hal.tabTampil() && aktif.every(r => til.includes(r.nama + ': ' + (r.perPeran[1] + r.perPeran[2]) + ' kali jadi Tilawah')),
    'Papan Peran tampil tanpa login; jumlah Tilawah tiap anggota = Tilawah 1 + Tilawah 2');
  const urut = [...til.matchAll(/: (\d+) kali jadi Tilawah"/g)].map(m => Number(m[1]));
  ok(urut.length === aktif.length && urut.every((v, i) => !i || urut[i - 1] >= v), 'diurutkan dari yang paling sering: ' + urut.join(', '));
  const semua = hal.buka('peran', 'semua');
  const baris = [...semua.matchAll(/<td class="l"><button type="button" class="nmb" data-n="[^"]*" aria-expanded="false">([^<]+)<\/button><\/td>((?:<td>\d+<\/td>)+)<td><b>(\d+)<\/b><\/td>/g)];
  ok(baris.length === aktif.length && baris.every(m => [...m[2].matchAll(/\d+/g)].reduce((s, x) => s + Number(x[0]), 0) === Number(m[3]) &&
    Number(m[3]) === aktif.find(r => r.nama === m[1]).sudah), 'tabel "Semua": tiap baris MC + Tilawah + Kultum = total tugas yang sudah dijalankan');

  ok((til.match(/<button type="button" class="lbr[^"]*" data-n="/g) || []).length === aktif.length && (semua.match(/class="nmb" data-n="/g) || []).length === aktif.length &&
    [til, semua].every(x => x.includes('<div class="tip">👆 Tekan nama untuk melihat tanggal')),
    'tiap nama di papan & tabel "Semua" bisa ditekan (tombol), dengan petunjuk yang selalu terlihat di atasnya');
  const det = JSON.parse(hal.jalan(`JSON.stringify(hitungPeran(S.pub).map(r => {
    const d = tugasOrang(S.pub, r.nama), rk = S.pub.rekap.find(x => x.nama === r.nama), per = {};
    d.sudah.forEach(t => { per[jenisPeran(t.peran)] = (per[jenisPeran(t.peran)] || 0) + 1; });
    return { cocok: d.sudah.length === rk.sudah && d.sudah.length + d.nanti.length === rk.total && Object.keys(r.c).every(j => (per[j] || 0) === r.c[j]),
      urut: d.sudah.every((t, i) => !i || d.sudah[i - 1].tgl > t.tgl) && d.nanti.every((t, i) => !i || d.nanti[i - 1].tgl < t.tgl) };
  }))`));
  ok(det.length === aktif.length && det.every(x => x.cocok && x.urut),
    'tekan nama: jumlah tanggal = angka di papan (per peran & total), terbaru di atas, jadwal berikutnya urut maju');
  const contoh = aktif.find(r => r.sudah > 0 && r.sisa > 0), dc = JSON.parse(hal.jalan('JSON.stringify(tugasOrang(S.pub, ' + JSON.stringify(contoh.nama) + '))'));
  const htm = hal.jalan('tugasOrangHtml(S.pub, ' + JSON.stringify(contoh.nama) + ')');
  ok((htm.match(/<li>/g) || []).length === contoh.total && htm.includes('Sudah bertugas <b>' + contoh.sudah + ' kali</b> (MC ') && htm.includes('Jadwal berikutnya:') &&
    htm.includes('<span class="tg">' + hal.jalan('tglPendek(' + JSON.stringify(dc.sudah[0].tgl) + ')') + '</span>'),
    'daftar ' + contoh.nama + ': ' + contoh.sudah + ' tanggal sudah + ' + contoh.sisa + ' jadwal berikutnya, lengkap dengan peran');
  const g2 = sistem('2026-11-05T05:00:00Z'), tk2 = masuk(g2), asli2 = pekan(g2, 'A', '2026-11-20').tugas[0].pelaksana;
  const calon = g2.apiKandidat(tk2, 'A', '2026-11-20', 0)[0].nama;
  g2.apiUbahPetugas(tk2, 'A', '2026-11-20', 0, calon, 'pengganti', 'S');
  const pub2 = g2.apiPublik('A'), htm2 = halaman(pub2).jalan('tugasOrangHtml(S.pub, ' + JSON.stringify(calon) + ')');
  ok(htm2.includes('menggantikan ' + asli2) && !/sakit/i.test(htm2) && !JSON.stringify(pub2).includes('"alasan"'),
    'pengganti tampil "menggantikan …" tanpa alasan (sakit tidak dikirim ke halaman anggota)');

  const cara = hal.buka('cara');
  ok(hal.tabTampil() && (cara.match(/<span class="no">/g) || []).length === 5 && cara.includes('<b>' + aktif.length + ' anggota aktif</b>') &&
    cara.includes('Setiap ' + pub.grup.hari + ' ada 4 petugas'), 'Cara Kerja: 5 langkah, memakai jumlah anggota aktif (' + aktif.length + ') dan peran grup ini');
  ok(cara.includes('aria-label="MC 1 dari 4, Tilawah 2 dari 4, Kultum 1 dari 4"') && cara.includes('class="fun"') && cara.includes('class="mx"'),
    'Cara Kerja memuat grafik bagian peran, contoh giliran, dan corong saran pengganti');
  const pubB = g.apiPublik('B'), carB = halaman(pubB).buka('cara');
  ok(carB.includes('Setiap ' + pubB.grup.hari + ' ada ' + pubB.roles.length + ' petugas') && !carB.includes('dihitung sama-sama'),
    'grup dengan satu pembaca Tilawah (Grup B) juga tampil benar, tanpa kalimat "Tilawah 1 & 2"');
}

// ======================================================================
bagian('Penjaga kode');
{
  const idx = fs.readFileSync(path.join(__dirname, '../apps-script/Index.html'), 'utf8').split('\n');
  const salah = [];
  idx.forEach((l, i) => { if (/\bloading\(/.test(l)) for (let j = i; j < Math.min(i + 3, idx.length); j++) { const seg = j === i ? l.slice(l.indexOf('loading(')) : idx[j]; if (/\$\('#\w+'\)\.(value|checked)/.test(seg)) salah.push(i + 1); } });
  ok(!salah.length, 'isian formulir dibaca SEBELUM layar berganti ke "memuat" (baris bermasalah: ' + (salah.join(', ') || '-') + ')');
  const kode = fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8') + idx.join('\n');
  ok(!/docs\.google\.com\/spreadsheets\/d\/[\w-]{20,}|s\.id\//.test(kode), 'tidak ada link pribadi di Code.gs/Index.html (taruh di apps-script/Config.gs)');
  const og = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
  ok(/og:image" content="https:\/\/[^"]+\/og\.jpg"/.test(og) && fs.existsSync(path.join(__dirname, '../docs/og.jpg')), 'halaman perantara GitHub Pages punya og:image');
  ok(!/macros\/s\/[\w-]{20,}|s\.id\/|docs\.google\.com\/spreadsheets\/d\/[\w-]{20,}/.test(og), 'halaman perantara tidak memuat link aplikasi/spreadsheet asli (ID dibawa link s.id)');
}

console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal');
process.exit(gagal ? 1 : 0);
