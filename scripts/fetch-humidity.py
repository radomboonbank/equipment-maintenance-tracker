import json
import re
import sys
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from zoneinfo import ZoneInfo

root = Path(__file__).resolve().parents[1]
station_ids = re.findall(r'data-station="(\d+)"', (root / 'index.html').read_text(encoding='utf-8'))
report_date = (datetime.now(ZoneInfo('Asia/Bangkok')) - timedelta(hours=5)).date()
days = [(report_date - timedelta(days=offset)).isoformat() for offset in range(4)]
endpoint = 'https://api-v3.thaiwater.net/api/v1/thaiwater30/public/humid_graph?'
stations = {}
for station_id in station_ids:
    query = urlencode({'station_id': station_id, 'start_date': days[-1], 'end_date': (report_date + timedelta(days=1)).isoformat()})
    try:
        with urlopen(endpoint + query, timeout=15) as response:
            payload = json.load(response)
        if payload['result'] != 'OK':
            raise ValueError('ThaiWater data unavailable')
        rows = {row['datetime']: row['value'] for row in payload['data']['graph_data']}
        stations[station_id] = {day: rows.get(day + ' 05:00') for day in days}
    except Exception as error:
        print(f'ThaiWater station {station_id}: {error}', file=sys.stderr)

Path(sys.argv[1]).write_text(json.dumps({'stations': stations}, ensure_ascii=False), encoding='utf-8')
print(f'Humidity snapshot: {len(stations)}/{len(station_ids)} stations')
