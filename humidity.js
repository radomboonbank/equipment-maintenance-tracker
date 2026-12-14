const dialog = document.querySelector('#humidity-dialog');
const thaiZone = { timeZone: 'Asia/Bangkok' };
const isoDate = new Intl.DateTimeFormat('sv-SE', thaiZone);
const thaiDate = new Intl.DateTimeFormat('th-TH', { ...thaiZone, dateStyle: 'medium' });
let currentRequest;

async function loadStation(station, days, endDate, signal) {
  const cells = Array.from(station.cells).slice(1);
  for (const cell of cells) cell.textContent = 'รอข้อมูล…';
  const query = new URLSearchParams({
    station_id: station.dataset.station, start_date: days[1], end_date: endDate
  });
  try {
    const response = await fetch('https://api-v3.thaiwater.net/api/v1/thaiwater30/public/humid_graph?' + query,
      { signal, cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error('ThaiWater HTTP ' + response.status);
    const payload = await response.json();
    if (payload.result !== 'OK') throw new Error('ThaiWater data unavailable');
    if (signal.aborted) return;
    cells.forEach((cell, index) => {
      const value = payload.data.graph_data.find(row => row.datetime === days[index] + ' 05:00')?.value;
      cell.textContent = Number.isFinite(value) && value >= 0 && value <= 100
        ? value.toFixed(2) + '%'
        : 'ไม่มีข้อมูล';
    });
  } catch {
    if (signal.aborted && signal.reason?.name !== 'TimeoutError') return;
    for (const cell of cells) cell.textContent = 'โหลดไม่ได้';
  }
}

document.querySelector('#humidity-open').addEventListener('click', () => {
  // Each Thai reporting day starts at 05:00 local time.
  const reportDate = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const day = isoDate.format(reportDate);
  const dayMs = 86400000;
  const previous = new Date(reportDate.getTime() - dayMs);
  const endDate = isoDate.format(new Date(reportDate.getTime() + dayMs));
  dialog.querySelector('#humidity-date').textContent = '05.00 น. (เวลาไทย) · (***) วันที่ใช้อ้างอิง';
  dialog.querySelector('#humidity-current').textContent = thaiDate.format(reportDate) + ' (***)';
  dialog.querySelector('#humidity-previous').textContent = thaiDate.format(previous);
  dialog.showModal();
  currentRequest?.abort();
  currentRequest = new AbortController();
  const signal = AbortSignal.any([currentRequest.signal, AbortSignal.timeout(20000)]);
  for (const output of dialog.querySelectorAll('[data-station]')) {
    loadStation(output, [day, isoDate.format(previous)], endDate, signal);
  }
});
dialog.addEventListener('close', () => {
  if (!dialog.open) currentRequest?.abort();
});
