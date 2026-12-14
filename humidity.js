const dialog = document.querySelector('#humidity-dialog');
const thaiZone = { timeZone: 'Asia/Bangkok' };
const isoDate = new Intl.DateTimeFormat('sv-SE', thaiZone);
const thaiDate = new Intl.DateTimeFormat('th-TH', { ...thaiZone, dateStyle: 'long' });
let currentRequest;

async function loadStation(output, day, tomorrow, signal) {
  output.removeAttribute('data-ready');
  output.textContent = 'กำลังโหลด…';
  const query = new URLSearchParams({
    station_id: output.dataset.station, start_date: day, end_date: tomorrow
  });
  try {
    const response = await fetch('https://api-v3.thaiwater.net/api/v1/thaiwater30/public/humid_graph?' + query,
      { signal, cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error('ThaiWater HTTP ' + response.status);
    const payload = await response.json();
    if (payload.result !== 'OK') throw new Error('ThaiWater data unavailable');
    const value = payload.data.graph_data.find(row => row.datetime === day + ' 05:00')?.value;
    if (signal.aborted) return;
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      output.textContent = 'ยังไม่มีข้อมูลเวลา 05.00 น.';
      return;
    }
    output.textContent = value.toFixed(2) + '%';
    output.setAttribute('data-ready', '');
  } catch {
    if (signal.reason?.name === 'TimeoutError') output.textContent = 'หมดเวลารอข้อมูล';
    else if (!signal.aborted) output.textContent = 'โหลดข้อมูลไม่ได้';
  }
}

document.querySelector('#humidity-open').addEventListener('click', () => {
  // Each Thai reporting day starts at 05:00 local time.
  const reportDate = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const day = isoDate.format(reportDate);
  const tomorrow = isoDate.format(new Date(reportDate.getTime() + 86400000));
  dialog.querySelector('#humidity-date').textContent = thaiDate.format(reportDate) + ' · 05.00 น. (เวลาไทย)';
  dialog.showModal();
  currentRequest?.abort();
  currentRequest = new AbortController();
  const signal = AbortSignal.any([currentRequest.signal, AbortSignal.timeout(20000)]);
  for (const output of dialog.querySelectorAll('[data-station]')) {
    loadStation(output, day, tomorrow, signal);
  }
});
dialog.addEventListener('close', () => {
  if (!dialog.open) currentRequest?.abort();
});
