const dialog = document.querySelector('#humidity-dialog');
const thaiZone = { timeZone: 'Asia/Bangkok' };
const isoDate = new Intl.DateTimeFormat('sv-SE', thaiZone);
const thaiDate = new Intl.DateTimeFormat('th-TH', { ...thaiZone, day: 'numeric', month: 'short', year: 'numeric' });
// ThaiWater humidity levels, from lowest to highest.
const humidityUpperBounds = [5, 10, 40, 70, 85, 100, Infinity];
const shortThaiDate = new Intl.DateTimeFormat('th-TH', { ...thaiZone, day: 'numeric', month: 'short' });
let currentRequest;

async function loadStation(station, days, endDate, signal) {
  const cells = Array.from(station.cells).slice(1);
  for (const cell of cells) cell.textContent = 'รอข้อมูล…';
  const query = new URLSearchParams({
    station_id: station.dataset.station, start_date: days.at(-1), end_date: endDate
  });
  try {
    const response = await fetch('https://api-v3.thaiwater.net/api/v1/thaiwater30/public/humid_graph?' + query,
      { signal, cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error('ThaiWater HTTP ' + response.status);
    const payload = await response.json();
    if (payload.result !== 'OK') throw new Error('ThaiWater data unavailable');
    if (signal.aborted) return;
    const values = days.map(day => {
      const value = payload.data.graph_data.find(row => row.datetime === day + ' 05:00')?.value;
      return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
    });
    const previous = values[1] === null ? null : Number(values[1].toFixed(2));
    cells.forEach((cell, index) => {
      const value = values[index];
      if (value === null) {
        cell.textContent = 'ไม่มีข้อมูล';
        return;
      }
      if (index > 0) {
        cell.textContent = value.toFixed(2) + ' %';
        return;
      }
      const badge = document.createElement('span');
      badge.className = 'humidity-value';
      badge.dataset.level = humidityUpperBounds.findIndex(limit => value < limit) + 1;
      badge.textContent = value.toFixed(2) + ' %';
      const latest = Number(value.toFixed(2));
      if (previous !== null && latest !== previous) {
        const increased = latest > previous;
        const arrow = document.createElement('span');
        arrow.className = increased ? 'humidity-rise' : 'humidity-fall';
        arrow.textContent = increased ? '↑' : '↓';
        badge.append(' ', arrow);
        badge.title = increased ? 'สูงกว่าวันก่อนหน้า' : 'ต่ำกว่าวันก่อนหน้า';
      }
      cell.replaceChildren(badge);
    });
  } catch {
    if (signal.aborted && signal.reason?.name !== 'TimeoutError') return;
    for (const cell of cells) cell.textContent = 'โหลดไม่ได้';
  }
}

document.querySelector('#humidity-open').addEventListener('click', () => {
  // Each Thai reporting day starts at 05:00 local time.
  const reportDate = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const dayMs = 86400000;
  const dates = [0, 1, 2, 3].map(offset => new Date(reportDate.getTime() - offset * dayMs));
  const days = dates.map(date => isoDate.format(date));
  const endDate = isoDate.format(new Date(reportDate.getTime() + dayMs));
  dialog.querySelector('#humidity-date').textContent = '05.00 น. (เวลาไทย)';
  dialog.querySelectorAll('[data-humidity-date]').forEach((heading, index) => {
    const formatter = index === 0 ? thaiDate : shortThaiDate;
    heading.textContent = formatter.format(dates[index]).replaceAll('.', '');
  });
  dialog.showModal();
  currentRequest?.abort();
  currentRequest = new AbortController();
  const signal = AbortSignal.any([currentRequest.signal, AbortSignal.timeout(20000)]);
  for (const output of dialog.querySelectorAll('[data-station]')) {
    loadStation(output, days, endDate, signal);
  }
});
dialog.addEventListener('close', () => {
  if (!dialog.open) currentRequest?.abort();
});
