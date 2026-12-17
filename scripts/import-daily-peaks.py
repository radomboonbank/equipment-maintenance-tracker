"""Read the supplied NCC workbook without modifying it; export typed daily records."""
import datetime as dt
import json
import math
import sys
from pathlib import Path
import openpyxl

source = Path(sys.argv[1])
target = Path(__file__).resolve().parents[1] / 'daily-peaks-data.json'
book = openpyxl.load_workbook(source, read_only=True, data_only=True)
sheets = []
for sheet in book:
    rows = []
    for cells in sheet.iter_rows(min_row=8, values_only=True):
        if not isinstance(cells[1], (dt.datetime, dt.date)):
            continue
        date, evening, mw, system, peak = cells[1:6]
        assert mw is None or isinstance(mw, (int, float)) and math.isfinite(mw)
        assert peak is None or isinstance(peak, (int, float)) and math.isfinite(peak)
        def time_value(value):
            if value is None:
                return None
            return value.strftime('%H:%M') if isinstance(value, (dt.time, dt.datetime)) else str(value)
        rows.append(dict(date=date.strftime('%Y-%m-%d'), eveningTime=time_value(evening),
                         mw=mw, systemTime=time_value(system), peak=peak))
    assert len({row['date'] for row in rows}) == len(rows)
    sheets.append(dict(year=int(sheet.title), title=sheet['B2'].value,
                       period=sheet['B5'].value, rows=rows))
result = dict(sourceFile=source.name, sheets=sheets)
target.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
saved = json.loads(target.read_text(encoding='utf-8'))
for original, exported in zip(sheets, saved['sheets']):
    assert original == exported
    assert math.isclose(math.fsum(row['mw'] or 0 for row in original['rows']),
                        math.fsum(row['mw'] or 0 for row in exported['rows']), abs_tol=1e-6)
    print(original['year'], len(original['rows']), 'rows; MW values reconciled')
