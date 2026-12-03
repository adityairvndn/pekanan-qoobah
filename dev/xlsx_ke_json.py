"""Ubah file database .xlsx (unduhan Google Sheets: File → Download → .xlsx) menjadi data JSON untuk dev/server.js & tes.

Pakai:  python dev/xlsx_ke_json.py _private/Pekanan_Qoobah_Database.xlsx _private/db_live.json
Butuh:  pip install openpyxl
Tanggal ditulis sebagai "D:yyyy-mm-dd" (format yang dibaca dev/fakegas.js). Sheet Panduan dilewati.
"""
import datetime, json, sys
import openpyxl

def main(src, dst):
    wb = openpyxl.load_workbook(src, data_only=True)
    out = {}
    for ws in wb:
        if ws.title == 'Panduan':
            continue
        rows = []
        for r in ws.iter_rows(values_only=True):
            if not any(v not in (None, '') for v in r):
                continue
            row = []
            for v in r:
                if isinstance(v, datetime.datetime):
                    row.append('D:' + v.strftime('%Y-%m-%d'))
                elif isinstance(v, datetime.date):
                    row.append('D:' + v.isoformat())
                else:
                    row.append('' if v is None else v)
            rows.append(row)
        if not rows:
            continue
        h = rows[0]; n = len(h)
        while n and h[n - 1] in ('', None):
            n -= 1
        out[ws.title] = [r[:n] for r in rows]
    with open(dst, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False)
    print(dst, {k: len(v) - 1 for k, v in out.items()})

if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
