# Pekanan Qoobah

Aplikasi web untuk mengatur **jadwal petugas** dan **mencatat kegiatan pengajian pekanan**: siapa yang jadi MC, tilawah, dan kultum; kehadiran; bacaan tilawah; materi ustadz; sampai laporan mingguan ke SDM.

Dibangun di atas **Google Sheets + Google Apps Script**, jadi gratis, tidak perlu server, dan datanya tetap di spreadsheet milik sendiri.

> Semua data di repositori ini adalah **data contoh dengan nama fiktif**.

| Beranda | Jadwal saya | Jumlah tugas | Menu ketua |
|---|---|---|---|
| ![Beranda](docs/screenshots/1-beranda.png) | ![Jadwal](docs/screenshots/2-jadwal.png) | ![Jumlah tugas](docs/screenshots/3-jumlah-tugas.png) | ![Menu ketua](docs/screenshots/4-menu-ketua.png) |
| **Kehadiran** | **Pengumuman WA** | **Laporan SDM** | **Saran pengganti** |
| ![Kehadiran](docs/screenshots/5-kehadiran.png) | ![Pengumuman](docs/screenshots/6-pengumuman-wa.png) | ![Laporan](docs/screenshots/7-laporan-sdm.png) | ![Pengganti](docs/screenshots/8-saran-pengganti.png) |

## Fitur

**Untuk anggota** (tanpa login, cukup buka link)
- Petugas pertemuan ini & berikutnya, lengkap dengan bacaan tilawah
- Jadwal lengkap ke depan; pilih nama sendiri untuk melihat giliran
- Jumlah tugas tiap orang dan kapan giliran berikutnya
- Catatan tiap pertemuan (tilawah, kultum, materi)

**Untuk ketua grup** (login dengan PIN)
- Jadwal disusun otomatis dan **adil**: semua kebagian sama banyak, termasuk ketua; jeda minimal ±3 pekan; peran dibagi merata
- Isi kehadiran dengan sekali tekan per orang (Hadir / Izin / Sakit / Dinas / Cuti)
- Tilawah **1 halaman mushaf per pertemuan** (mushaf Madinah 604 halaman), otomatis menyambung
- Ada yang izin? Muncul **saran pengganti** paling adil beserta alasannya
- Ganti petugas mendadak setelah pengumuman H-1? Langsung tersedia **teks ralat** untuk grup WA, dan alasan (izin/sakit/dinas) otomatis terisi di kehadiran
- Pengumuman petugas + susunan acara dalam satu pesan WhatsApp, dikirim H-1
- Laporan pekanan untuk SDM (teks WhatsApp) langsung setelah acara
- Kelola anggota (tambah, ganti nama, resign, pindah grup) dan daftar ustadz
- Pekan libur, tukar jadwal, dan jadwal yang otomatis diperpanjang tiap pekan

**Untuk SDM**
- Melihat semua grup (hanya baca) dan laporan bulanan yang bisa dicetak

**Multi grup**: tiap grup punya hari, jam, peran petugas, dan susunan acara sendiri.

## Struktur

```
apps-script/
  Code.gs          # server (Google Apps Script): data, penyusun jadwal, login, API
  Index.html       # tampilan web (satu halaman, ramah HP)
  Config.gs        # pengaturan pribadi (link) — TIDAK ikut git, dibuat dari config/Config.example.gs
  appsscript.json  # manifest Apps Script (zona waktu, aplikasi web)
config/
  Config.example.gs
database/
  Pekanan_Database_Contoh.xlsx   # template database berisi data contoh
dev/
  server.js        # pratinjau lokal tanpa akun Google
  fakegas.js       # tiruan SpreadsheetApp/CacheService/dll. untuk menjalankan Code.gs di Node
  buat_contoh.js   # membuat ulang data contoh (dev/db_contoh.json)
  buat_xlsx.py     # mengubah data contoh menjadi file .xlsx
  xlsx_ke_json.py  # mengubah unduhan .xlsx database menjadi JSON untuk pratinjau/tes
tests/test.js      # tes perilaku (npm test)
docs/screenshots/
```

Spreadsheet berfungsi sebagai database, satu sheet per tabel:
`Grup`, `Anggota`, `Pekanan`, `Tugas`, `Absensi`, `Riwayat`, `Pengguna`, `Ustadz`, `Log`.
Penjelasan tiap kolom ada di sheet **Panduan** pada file database.

## Pemasangan

1. Unggah `database/Pekanan_Database_Contoh.xlsx` ke Google Drive, buka dengan Google Sheets, lalu **File → Simpan sebagai Google Spreadsheet**.
2. Ganti data contoh dengan data grup Anda (sheet `Grup`, `Anggota`, `Pengguna`). Kosongkan sheet `Pekanan`, `Tugas`, dan `Absensi` (sisakan baris judul) bila ingin mulai dari nol.
3. **Ekstensi → Apps Script**: tempel `apps-script/Code.gs` sebagai `Code.gs`, tambah file HTML bernama `Index` lalu tempel `apps-script/Index.html`, dan tambah file skrip `Config` berisi salinan `config/Config.example.gs` (isi link-nya). Simpan. Atau pakai clasp (lihat di bawah).
4. Muat ulang spreadsheet → menu **🕌 Pekanan → 1. Setup awal**, lalu **2. Atur PIN pengguna** untuk setiap akun.
5. **Terapkan → Deployment baru → Aplikasi web** · Jalankan sebagai: *Saya* · Akses: *Siapa saja*. Bagikan link-nya ke grup.
6. (Opsional) Di `Config.gs`: isi `LINK_SPREADSHEET` agar anggota bisa melihat spreadsheet (atur akses spreadsheet ke **Pelihat**), dan `LINK_INFO` untuk footer "Informasi selengkapnya…" di setiap pengumuman WhatsApp.

Setiap kali kode diperbarui: **Terapkan → Kelola deployment → Edit → Versi baru**. Link tidak berubah.

Punya catatan petugas sebelum aplikasi dipakai? Isi sheet `Riwayat`, lalu jalankan menu **🕌 Pekanan → Masukkan riwayat ke jadwal**. Riwayat ikut dihitung dalam pembagian yang adil.

## Pengembangan lokal (tanpa Google)

Butuh Node.js 18+ (Python + `openpyxl` hanya untuk mengolah file .xlsx).

```bash
npm test          # tes perilaku: adil, jadwal yang sudah diumumkan tidak berubah, ganti mendadak, libur, keamanan
npm run dev       # pratinjau di http://localhost:8099 dengan data contoh
```

Akun contoh: `admin`, `ketua_a`, `ketua_b`, `sdm`. Semuanya memakai PIN **123456**.
Waktu tiruan diatur lewat `NOW`, misalnya `NOW=2026-11-06T09:00:00Z npm run dev`.

Pratinjau dengan data sendiri: unduh spreadsheet (**File → Download → Microsoft Excel**), simpan sebagai `_private/Pekanan_Qoobah_Database.xlsx`, lalu `npm run data:live` dan `npm run dev:live`. Folder `_private/` tidak ikut git.

Membuat ulang data contoh: `npm run contoh`.

## Kirim kode ke Apps Script dengan clasp (opsional)

```bash
npm i -g @google/clasp      # sekali saja
clasp login                 # sekali saja
cp .clasp.json.example .clasp.json   # isi scriptId: Apps Script → Setelan proyek → ID Skrip
clasp push                  # mengirim Code.gs, Config.gs, Index.html, appsscript.json
```
Lalu di Apps Script: **Terapkan → Kelola deployment → Edit → Versi baru**, atau `clasp deploy -i <ID_DEPLOYMENT> -d "keterangan"`.
`clasp push` menimpa file di proyek Apps Script dengan isi folder `apps-script/`.

## Cara kerja pembagian tugas

- Tiap orang punya **jatah** sejak tanggal masuk grup: jumlah slot tugas dibagi jumlah anggota aktif tiap pekan.
- Tugas yang sudah pasti (pekan lalu, pekan yang dikunci, pekan yang ada penggantinya) dikurangkan dari jatah. Sisanya disebar merata ke pekan yang masih disusun, jadi yang dulu kurang bertugas dikejar pelan-pelan, bukan ditumpuk.
- Yang menggantikan dihitung sudah bertugas; yang digantikan mendapat giliran tambahan.
- Satu orang hanya satu tugas per pekan, dengan jeda minimal 3 pekan bila memungkinkan, dan peran dibagi merata. Jeda 3 pekan butuh anggota aktif lebih dari 3 × jumlah peran (mis. 4 peran → lebih dari 12 orang).
- Petugas hanya disusun **±1 bulan ke depan** (4 pekan) dan diperpanjang otomatis tiap Senin, jadi tiap ada perubahan hanya sedikit tugas yang ikut bergeser.
- Saat ada pengganti atau pekan libur, jumlah tugas langsung diseimbangkan lagi, tapi **jadwal yang sudah diumumkan tidak pernah diubah** (pertemuan terdekat, dan mulai H-1 juga pertemuan sesudahnya karena diumumkan di acara). Bila susunan yang sudah diumumkan berganti, tersedia teks ralat untuk grup.
- Bila sama-sama adil, petugas yang sudah dijadwalkan dipertahankan di tempatnya.

## Keamanan

- PIN disimpan sebagai hash di **Script Properties**, tidak di spreadsheet. Salah PIN 5 kali → akun dikunci 15 menit.
- Jangan bagikan spreadsheet dengan akses **edit**; perubahan sebaiknya lewat halaman web supaya tercatat di sheet `Log`.
