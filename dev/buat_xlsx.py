import json, sys, datetime
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.utils import get_column_letter as L

# Pakai: python3 dev/buat_xlsx.py dev/db_contoh.json database/Pekanan_Database_Contoh.xlsx
db = json.load(open(sys.argv[1])); OUT = sys.argv[2]
F = 'Arial'
HEAD = PatternFill('solid', fgColor='14532D')
NOTE = Font(name=F, italic=True, size=9, color='595959')
def conv(v):
    if isinstance(v, str) and v.startswith('D:'): return datetime.date.fromisoformat(v[2:])
    return v

wb = openpyxl.Workbook()
pg = wb.active; pg.title = 'Panduan'
P = [
 ('DATABASE PEKANAN — MULTI GRUP (DATA CONTOH, SEMUA NAMA FIKTIF)', 'title'),
 ('File ini adalah "gudang data" untuk halaman web pekanan. Ketua & SDM tidak perlu membuka file ini; mereka memakai halaman web.', 'note'),
 ('', None),
 ('ISI TIAP SHEET', 'h'),
 ('Grup — satu baris per grup: id singkat (A, B, C…), nama, nama di pengumuman, jam, tanggal pertemuan pertama (menentukan HARI), peran petugas dipisah koma, teks susunan acara.', None),
 ('Anggota — satu baris per orang. Kolom grup_id menunjuk ke id di sheet Grup. Jangan hapus baris; anggota keluar cukup Status = Nonaktif + tanggal keluar (bisa lewat halaman web).', None),
 ('Pekanan — satu baris per pertemuan per grup: libur, halaman tilawah, judul kultum, ustadz, materi. Diisi lewat halaman web. Tilawah 1 pertemuan = 1 halaman mushaf Madinah (604 halaman); kolom halaman cukup diisi di satu pertemuan sebagai patokan, pertemuan berikutnya otomatis halaman selanjutnya. Kolom sumber = "riwayat" untuk pertemuan sebelum sistem dipakai.', None),
 ('Tugas — petugas tiap pertemuan (rencana & pengganti). Disusun otomatis oleh script.', None),
 ('Absensi — satu baris per orang per pertemuan: H hadir, I izin, S sakit, D dinas, A tanpa kabar.', None),
 ('Riwayat — tempat sementara data petugas lama (kolom nama = yang dijadwalkan, pengganti = yang benar-benar bertugas). Menu 🕌 Pekanan → Masukkan riwayat ke jadwal memindahkannya ke sheet Pekanan & Tugas.', None),
 ('Pengguna — akun yang boleh masuk: ADMIN (semua grup, ubah), SDM (semua grup, lihat saja), KETUA (grup_id miliknya, ubah). PIN diatur lewat menu, bukan diketik di sini.', None),
 ('Log — catatan otomatis siapa mengubah apa dan kapan.', None),
 ('Ustadz — daftar ustadz pengisi materi (dipakai semua grup). Kolom aktif = Ya/Tidak. Dikelola lewat menu Daftar Ustadz di halaman web.', None),
 ('', None),
 ('CARA MENAMBAH GRUP BARU (misal Grup C)', 'h'),
 ('1. Sheet Grup: tambah baris, misal id = C, nama = Grup C, nama_pengumuman = PENGAJIAN PEKANAN GRUP C, jam = 13.30 wib, mulai = tanggal pertemuan pertama (harinya otomatis jadi hari pekanan grup itu), peran = MC,Tilawah 1,Tilawah 2,Kultum, aktif = Ya.', None),
 ('2. Sheet Anggota: tambahkan anggotanya dengan grup_id = C (id anggota bebas tapi unik, misal M101, M102…). Atau biarkan ketua grup menambah sendiri lewat halaman web.', None),
 ('3. Sheet Pengguna: tambah akun ketua grup itu (login singkat tanpa spasi, peran = KETUA, grup_id = C).', None),
 ('4. Menu 🕌 Pekanan → Setup awal (jadwal grup baru langsung disusun) → Atur PIN pengguna untuk akun baru.', None),
 ('', None),
 ('PEMASANGAN PERTAMA', 'h'),
 ('1. Unggah file ini ke Google Drive → buka dengan Google Sheets → File → Simpan sebagai Google Spreadsheet.', None),
 ('2. Ekstensi → Apps Script: tempel Code.gs, lalu tambah file HTML bernama Index dan tempel Index.html. Simpan.', None),
 ('3. Muat ulang spreadsheet → menu 🕌 Pekanan → 1. Setup awal → 2. Atur PIN pengguna (untuk tiap akun di sheet Pengguna).', None),
 ('4. Apps Script → Terapkan → Deployment baru → Aplikasi web → Jalankan sebagai: Saya → Akses: Siapa saja → salin link.', None),
 ('5. Bagikan link ke grup WA anggota. Ketua & SDM memakai link yang sama, lalu tekan "Masuk Pengurus".', None),
 ('', None),
 ('PENTING: jangan bagikan spreadsheet ini dengan akses edit ke orang lain; semua perubahan sebaiknya lewat halaman web supaya tercatat di Log.', 'note'),
]
for i, (t, k) in enumerate(P, start=1):
    c = pg.cell(i, 1, t); c.alignment = Alignment(wrap_text=True, vertical='top')
    c.font = (Font(name=F, bold=True, size=14, color='14532D') if k == 'title' else Font(name=F, bold=True, size=11, color='14532D') if k == 'h'
              else NOTE if k == 'note' else Font(name=F, size=10))
pg.column_dimensions['A'].width = 130; pg.sheet_view.showGridLines = False

WIDTH = {'Grup': [6, 12, 36, 11, 12, 30, 50, 7], 'Anggota': [8, 8, 16, 10, 10, 12, 12, 24],
         'Pekanan': [8, 12, 7, 24, 7, 9, 28, 16, 28, 40, 10], 'Tugas': [8, 12, 6, 12, 14, 14],
         'Absensi': [8, 12, 11, 14, 6], 'Riwayat': [8, 12, 6, 12, 14, 14], 'Pengguna': [12, 18, 10, 10, 7, 46, 12], 'Log': [18, 12, 22, 8, 12, 50], 'Ustadz': [8, 30, 8, 40]}
DATECOL = {'Grup': ['mulai'], 'Anggota': ['masuk', 'keluar'], 'Pekanan': ['tanggal'], 'Tugas': ['tanggal'], 'Absensi': ['tanggal'],
           'Riwayat': ['tanggal'], 'Log': ['tanggal']}
for name in ['Grup', 'Anggota', 'Pekanan', 'Tugas', 'Absensi', 'Riwayat', 'Pengguna', 'Log', 'Ustadz']:
    ws = wb.create_sheet(name)
    rows = db[name]
    head = rows[0]
    for r, row in enumerate(rows, start=1):
        for c, v in enumerate(row, start=1):
            x = ws.cell(r, c, conv(v) if r > 1 else v)
            x.font = Font(name=F, size=10, bold=(r == 1), color='FFFFFF' if r == 1 else None)
            if r == 1: x.fill = HEAD
            if r > 1 and head[c - 1] in DATECOL.get(name, []): x.number_format = 'yyyy-mm-dd'
            if name == 'Grup' and head[c - 1] == 'susunan_acara': x.alignment = Alignment(wrap_text=True, vertical='top')
    for i, w in enumerate(WIDTH[name], start=1): ws.column_dimensions[L(i)].width = w
    ws.freeze_panes = 'A2'
    if name == 'Log': ws.column_dimensions['A'].width = 18
dv = lambda f: DataValidation(type='list', formula1=f, allow_blank=True)
for sh, col, f in [('Pengguna', 'C', '"ADMIN,SDM,KETUA"'), ('Pengguna', 'E', '"Ya,Tidak"'), ('Anggota', 'D', '"Ketua,Anggota"'),
                   ('Anggota', 'E', '"Aktif,Nonaktif"'), ('Grup', 'H', '"Ya,Tidak"'), ('Ustadz', 'C', '"Ya,Tidak"'), ('Pekanan', 'C', '"Ya"'), ('Absensi', 'E', '"H,I,S,D,A"')]:
    d = dv(f); wb[sh].add_data_validation(d); d.add(f'{col}2:{col}2000')
wb['Pengguna']['H1'] = '← PIN diatur lewat menu 🕌 Pekanan → Atur PIN pengguna (kolom pin_hash & salt terisi otomatis)'
wb['Pengguna']['H1'].font = NOTE
wb['Pengguna']['H2'] = 'Login = nama singkat tanpa spasi. Ganti nama & akun contoh dengan milik Anda.'
wb['Pengguna']['H2'].font = NOTE
wb.save(OUT); print('saved', OUT, {n: len(db[n]) - 1 for n in db})
