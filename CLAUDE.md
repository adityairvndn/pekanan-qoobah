# Pekanan Qoobah

Aplikasi jadwal petugas & pencatatan pengajian pekanan kantor (Qoobah). Pemilik & ketua Grup A: pemilik repo.
Grup A: Jumat 13.30 WIB, ±16 anggota, 5 peran per pertemuan: MC, Tilawah 1, Tilawah 2, Kultum, Doa (Doa mulai 4 Des 2026).
Sudah dipakai sungguhan sejak Nov 2026; anggota membuka link web dari HP, ketua mengumumkan lewat grup WhatsApp.

Bahasa: UI, pesan, komentar kode, dan jawaban ke pemilik dalam **Bahasa Indonesia** santai-rapi.

## Arsitektur

- **Google Sheets = database**, satu sheet satu tabel: `Grup, Anggota, Pekanan, Tugas, Absensi, Riwayat, Pengguna, Ustadz, Log` (+ `Panduan`).
  Kolom ada di `HEAD` (Code.gs). `tbl_()` membuat sheet/kolom yang belum ada secara otomatis, jadi kolom baru cukup ditambah di `HEAD`.
- **Apps Script = server** (`apps-script/Code.gs`), di-deploy sebagai aplikasi web (Jalankan sebagai: Saya, Akses: Siapa saja).
  Fungsi yang dipanggil halaman web semuanya berawalan `api…` (lewat `google.script.run`). Helper internal berakhiran `_`.
- **Satu halaman web** (`apps-script/Index.html`): HTML+CSS+JS jadi satu, ramah HP, UI ringkas 14px.
  Disajikan sebagai template (`doGet` → `createTemplateFromFile`), satu-satunya scriptlet: `LINK_SPREADSHEET`.
  Tab anggota (tanpa login, `setTabs`): Beranda, Jadwal, Jumlah Tugas, **Peran** (`VIEWS.peran`: papan peringkat per jenis peran dari `rekap.perPeran`, Tilawah 1+2 digabung; tekan nama → daftar tanggal tugasnya lewat `tugasOrang`, aturan hitungnya sama dengan `rekap_`),
  Catatan Acara, **Cara Kerja** (`VIEWS.cara`: aturan penjadwalan untuk orang awam, dengan gambar & grafik contoh).
  Warna peran tetap di `WARNA_PERAN` (MC biru, Tilawah hijau, Kultum ungu, Doa oranye; lolos validator buta warna untuk urutan bersebelahan, selalu disertai nama peran).
  **Cara Kerja menjelaskan aturan bisnis di bawah dengan bahasa awam: ubah aturan = ubah juga teksnya.**
- **Pengaturan pribadi** di `apps-script/Config.gs` (`var CONFIG = { LINK_SPREADSHEET, LINK_INFO }`), **tidak ikut git**.
  Contohnya `config/Config.example.gs`. Code.gs membacanya lewat `cfg_('KUNCI')` saat dipakai (bukan saat file dimuat).
- Peran akun: anggota (tanpa login, hanya lihat), `KETUA` (grupnya sendiri), `SDM` (lihat semua grup, tidak bisa ubah), `ADMIN`.
  Login pakai PIN; hash+salt PIN di **Script Properties** (`pin_<login>`), **bukan** di sheet. Salah 5x → kunci 15 menit. Sesi 6 jam (CacheService).
- Semua penulisan lewat `kunciTulis_()` (LockService) dan dicatat di sheet `Log` (`catatLog_`).

### Peta Code.gs (kira-kira)
| Bagian | Fungsi |
|---|---|
| Tabel & utilitas | `tbl_`, `simpanBaris_`, `tambahBaris_`, `tulisUlang_`, `formatTanggal_`, `ymd_`, `tambahHari_` |
| Model | `model_(grupId)` → `{grup, roles, members, weeks[{tgl, libur, kunci, tugas[{peran, rencana, pengganti, alasan, pelaksana}], absen, catatan}]}` |
| Tilawah | `HALAMAN` (awal tiap halaman mushaf Madinah, 604 hlm), `bacaanHalaman_`, `hitungTilawah_` |
| Penyusun jadwal | `susunCore_` (inti adil), `susunUlang_`, `perpanjangJadwalOtomatis`, `rapikanCakrawala_`; per jenis peran: `jenisPeran_`, `porsiJenis_`, `peranOrang_`, `lebihJenis_` |
| Batas pengumuman | `batasDiumumkan_`, `dariAman_`, `sudahDiumumkan_` |
| Pengganti | `kandidat_` (urutan saran), `apiKandidat`, `apiUbahPetugas` |
| Teks WA | `teksPengumuman_` (H-1), `teksPerubahan_` (ralat), `teksLaporan_` (laporan SDM), `footerInfo_` |
| Anggota | `apiAnggota` (tambah/keluar/pindah/ubah), `bersihkanNama_`, `gantiNama_` |
| Menu spreadsheet | `onOpen`, `setupAwal` (pasang pemicu Senin 02.00), `menuAturPin`, `menuPerpanjang`, `menuImporRiwayat`, `menuGantiNama` |

## Aturan bisnis (sudah disepakati dengan pemilik — jangan diubah tanpa bertanya)

**Adil**
- Semua kebagian tugas sama banyak, **termasuk ketua**. Jatah dihitung sejak tanggal masuk: tiap pekan, slot ÷ jumlah anggota aktif.
- Tugas yang sudah pasti (pekan lalu, pekan dikunci, pekan yang ada penggantinya) dikurangkan dari jatah; sisanya disebar merata ke pekan yang masih disusun → yang tertinggal dikejar pelan-pelan, bukan ditumpuk.
- Jatah pekan yang sudah pasti = tugas yang benar-benar terisi ÷ anggota aktif (pekan sebelum ada Doa tetap 4 tugas, bukan 5). Sama di `susunCore_` dan `kandidat_`.
- Peran baru: tambah di ujung kolom `peran` sheet Grup → isi slot kosong pekan yang sudah diumumkan lewat Ganti Petugas ("Isi petugas", mode `ubah`) → Susun ulang mulai `dariAman_()`. Slot kosong di pekan yang sudah diumumkan tidak diisi otomatis.
- `susunCore_`: target `E` ditambah **sebelum** memilih (pernah jadi bug), pilih berdasarkan `t − E`, jeda minimal 21 hari (cadangan 14), peran dibagi lewat biaya permutasi (lihat "adil per jenis peran"). `APP.STABIL` (0.6): bila sama-sama adil, petugas yang sudah terjadwal dipertahankan → perubahan sedikit.
- **Adil per jenis peran** (Des 2026, permintaan pemilik): Tilawah 1 & 2 = satu jenis (`jenisPeran_`: angka di ujung nama dibuang). Bagian adil tiap jenis = porsinya di pertemuan yang ia jalani (5 peran: Tilawah ⅖, MC/Kultum/Doa ⅕; sebelum Doa: Tilawah ½, MC/Kultum ¼), lihat `peranOrang_`. Biaya permutasi: (jumlah jenis − bagian adil) × 100 + `APP.BERUNTUN` (50) bila sama dengan jenis tugas sebelumnya − 150 bila tetap di slot lamanya. Pemicu: 4 Des 2026 pengganti Tilawah disarankan ke orang yang Tilawah-nya sudah lebih dan tugas terakhirnya Tilawah. Simulasi setahun data asli (5 seed): orang×jenis yang meleset ≥1 tugas 30 → 14, jenis sama berturut-turut 12% → 6%, tugas bergeser per penggantian tetap ±4,4, "rapat" (<14 hari) tidak berubah. Pasang kode tidak mengubah jadwal yang sudah tersusun (stabilitas); berlaku untuk saran pengganti & pekan baru.
- Yang menggantikan dihitung sudah bertugas; yang digantikan dapat giliran lagi (otomatis lewat penyeimbangan, bukan "utang").
- Batas matematis: jeda 3 pekan butuh anggota aktif > 3 × jumlah peran. 12 anggota / 4 peran = tanpa ruang (pengganti pasti berdekatan); 16 anggota / 4 peran aman. 16 anggota / 5 peran (sejak Doa) nyaris tanpa ruang: jeda tetap 3 pekan, tetapi yang tertinggal mengejar sangat pelan. Des 2026: opsi "yang tertinggal boleh jeda 2 pekan" sudah disimulasikan dan **ditolak pemilik** (yang tertinggal biasanya karena sering dinas; jadwal rapat malah sering diganti lagi). Jangan usulkan lagi tanpa alasan baru.

**Jadwal ±1 bulan** (`APP.PEKAN_KE_DEPAN = 4`)
- Petugas hanya disusun 4 pekan ke depan; tanggal pertemuan (sheet `Pekanan`) tersedia 52 pekan agar bisa ditandai libur.
- Pemicu tiap **Senin 02.00** (`perpanjangJadwalOtomatis`): rapikan yang lebih jauh dari 4 pekan, lalu perpanjang. Dipilih 4 pekan karena simulasi: perubahan per penggantian paling sedikit (rata-rata 3–4) dan tetap adil.

**Jadwal yang sudah diumumkan TIDAK PERNAH diubah otomatis**
- Kebiasaan grup: Jumat sesudah acara diumumkan petugas Jumat depan; Kamis (H-1) diingatkan lagi.
- `batasDiumumkan_`: pertemuan terdekat sesudah hari ini selalu dianggap sudah diumumkan; mulai H-1, pertemuan sesudahnya juga.
- Penggantian, libur, tambah/keluar anggota → susun ulang mulai `dariAman_()`. Pengecualian: anggota yang keluar padahal tercantum di pekan yang sudah diumumkan → posisinya saja diganti.
- Bila petugas pekan yang sudah diumumkan berganti → `res.ralat` berisi teks "📢 PERUBAHAN PETUGAS" siap kirim ke grup WA.

**Ganti petugas** (`apiUbahPetugas` mode `pengganti`, alasan `I/S/D/C` = izin/sakit/dinas/cuti)
- Urutan saran (`kandidat_`): jarak dari tugasnya sendiri (≥3 / 2 / ≤1 pekan) → jumlah tugas sebelum/sesudahnya yang sejenis (0/1/2) → (total − jatah) + (jumlah jenis peran ini − bagian adilnya) → kelebihan jenis itu → tugas terakhir. "Sejenis" sengaja kriteria tegas, bukan bobot: dengan bobot ½, orang yang kurang 1,3 tugas tetap disarankan "Tilawah lagi" (kasus 4 Des). Alasan menampilkan "Tugas sebelumnya juga Tilawah" dan "Peran: MC x · Tilawah y · Kultum z · Doa w; Tilawah adilnya …".
- Kode kehadiran `H/I/S/D/C` (Cuti menggantikan Alpa sejak Des 2026; kode `A` tidak diterima lagi).
- Alasan otomatis mengisi kehadiran orang yang digantikan. **Alasan hanya untuk ketua/SDM**, tidak dikirim ke halaman anggota (privasi, mis. sakit).
- Mode `ubah` (tukar jadwal) tidak menyusun ulang pekan lain.

**Teks WhatsApp**
- Pengumuman H-1: salam, nama pengumuman grup, tanggal & jam, 🎤 MC / 📖 Tilawah (dua nama + ↳ bacaan & halaman) / 🗣️ Kultum, 📋 susunan acara, salam penutup, lalu footer `Informasi selengkapnya bisa cek di <LINK_INFO>`.
- Footer juga di teks ralat. Laporan SDM (sesudah acara: petugas, bacaan, judul kultum, materi ustadz, hadir/tidak hadir) **tanpa** footer.
- Tilawah: 1 halaman mushaf per pertemuan, berlanjut otomatis (mis. hal. 60 = Ali 'Imran 78–83); bila surat habis di tengah halaman, lanjut surat berikutnya dari ayat 1.

**Tampilan beranda**: "petugas hari ini" pindah ke pertemuan berikutnya setelah kehadiran disimpan atau 2 jam setelah jam mulai (`pekanBerikut_`).

## Privasi & keamanan (wajib)
- **Jangan pernah** memasukkan data asli ke file yang ikut git: nama anggota asli, link spreadsheet asli, PIN/hash, isi Log, nomor HP.
  Data asli hanya di `_private/` dan `apps-script/Config.gs` (keduanya di `.gitignore`). Repo publik memakai data contoh bernama fiktif (`dev/db_contoh.json`).
- Tes "Penjaga kode" gagal bila ada link spreadsheet / s.id di Code.gs atau Index.html.
- Spreadsheet dibagikan ke anggota sebagai **Pelihat**, bukan Editor. Jangan simpan rahasia di sheet mana pun.
- Jangan mengubah spreadsheet asli secara langsung dari sini; perubahan sampai ke sana lewat deploy kode + menu, atau oleh pemilik.

## Perintah
```bash
npm test                 # tes perilaku (data contoh, waktu tiruan); wajib lulus sebelum deploy
npm run dev              # pratinjau lokal http://localhost:8099 dengan data contoh (PIN semua akun: 123456)
npm run dev:live         # pratinjau dengan salinan data asli (_private/db_live.json)
npm run data:live        # ubah _private/Pekanan_Qoobah_Database.xlsx (unduhan Sheets) → _private/db_live.json
npm run contoh           # buat ulang data contoh + database/Pekanan_Database_Contoh.xlsx (butuh: pip install openpyxl)
npx clasp push           # kirim apps-script/ ke proyek Apps Script (perlu .clasp.json, lihat README)
```
Waktu tiruan pratinjau: env `NOW` (ISO UTC), mis. `NOW=2026-11-05T05:00:00Z` (Kamis 12.00 WIB).
`dev/fakegas.js` meniru SpreadsheetApp, CacheService, PropertiesService, LockService, Utilities di Node (vm) — cukup untuk Code.gs, tidak untuk UI/menu spreadsheet.
Tampilan anggota diuji lewat `halaman(pub)` di `tests/test.js`: skrip Index.html dijalankan dengan DOM tiruan, lalu isi `#main` diperiksa.

## Deploy
1. `npm test` lulus.
2. `npx clasp push` (atau salin-tempel `Code.gs`, `Config.gs`, `Index.html` ke editor Apps Script).
3. Apps Script: **Terapkan → Kelola deployment → Edit (pensil) → Versi: Versi baru → Terapkan.** Link tidak berubah.
   Atau: `npx clasp deploy -i <DEPLOYMENT_ID> -d "keterangan"`.
4. Menu spreadsheet & pemicu Senin memakai kode terbaru tanpa deploy; halaman web baru berubah setelah versi baru di-deploy.
5. Fungsi menu baru / pemicu baru: minta pemilik muat ulang spreadsheet atau jalankan `🕌 Pekanan → 1. Setup awal`.

## Jebakan yang pernah terjadi
- **Baca isian formulir sebelum `loading()`**. `loading()` mengganti isi `#main`, jadi `$('#x').value` sesudahnya `null` → layar memuat selamanya (bug tambah anggota & liburkan, Nov 2026). Tes "Penjaga kode" memeriksa pola ini. `api()` juga punya batas 90 detik dan ada penangkap error global.
- `google.script.run` tidak bisa mengirim objek `Date`; kirim string `yyyy-mm-dd`.
- Di Apps Script semua file .gs berbagi satu cakupan global, dimuat berurutan: pakai `var` di Config.gs dan baca lewat `cfg_()` saat runtime (jangan di level atas).
- Baris baru di sheet tidak ikut format kolom → tanggal tampil `7/23/2027`; `formatTanggal_` memaksa `yyyy-mm-dd`.
- Kolom `masuk` (sheet Anggota) kosong = dianggap ikut sejak grup mulai → jatahnya besar dan ia tampak "tertinggal" lalu dikejar terus. Anggota yang ditambah langsung di sheet wajib diisi tanggal masuknya (lewat web otomatis terisi).
- Nama di sheet `Tugas` disimpan sebagai teks nama lengkap. Ganti nama harus lewat `gantiNama_` (Anggota, Tugas, Riwayat, Absensi sekaligus).
- `const` di Code.gs tidak terlihat sebagai properti konteks vm di tes; uji lewat fungsi.
- Pemilik membaca jadwal dari pengumuman, bukan dari aplikasi; perubahan pada pekan yang sudah diumumkan = masalah nyata, bukan kosmetik.
- Laptop pemilik: Windows dengan `core.autocrlf=true`, jadi file yang disentuh git ber-CRLF. Kode yang mencari teks di Index.html/Code.gs harus memakai `\r?\n` (Des 2026: `dev/server.js` gagal menyisipkan jembatan, `npm run dev` selalu "Tidak terhubung ke server").

## Cara kerja dengan pemilik
- Tunjukkan dampak ke jadwal nyata (berapa tugas bergeser, pekan mana) sebelum/ sesudah perubahan aturan; pakai `npm run dev:live` / `_private/db_live.json` untuk simulasi, jangan pernah tulis balik ke spreadsheet.
- Setiap perubahan Code.gs/Index.html: tambah/perbarui tes di `tests/test.js`, jalankan `npm test`, lalu beri langkah pasang singkat (file mana yang diganti + versi baru deployment).
- Repo publik (GitHub `adityairvndn`) hanya berisi data contoh. Sebelum commit, pastikan `git status` tidak memuat `_private/` atau `apps-script/Config.gs`.
