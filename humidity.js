const dialog = document.querySelector('#humidity-dialog');
const thaiZone = { timeZone: 'Asia/Bangkok' };
const isoDate = new Intl.DateTimeFormat('sv-SE', thaiZone);
const thaiDate = new Intl.DateTimeFormat('th-TH', { ...thaiZone, day: 'numeric', month: 'short', year: 'numeric' });
// ThaiWater humidity levels, from lowest to highest.
const humidityUpperBounds = [5, 10, 40, 70, 85, 100, Infinity];
const shortThaiDate = new Intl.DateTimeFormat('th-TH', { ...thaiZone, day: 'numeric', month: 'short' });
let currentRequest;

async function loadStation(station, days, endDate, signal, snapshot) {
  const cells = Array.from(station.cells).slice(1);
  for (const cell of cells) cell.textContent = 'รอข้อมูล…';
  const query = new URLSearchParams({
    station_id: station.dataset.station, start_date: days.at(-1), end_date: endDate
  });
  try {
    let values;
    try {
      const response = await fetch('https://api-v3.thaiwater.net/api/v1/thaiwater30/public/humid_graph?' + query,
        { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]), cache: 'no-store', credentials: 'omit' });
      if (!response.ok) throw new Error('ThaiWater HTTP ' + response.status);
      const payload = await response.json();
      if (payload.result !== 'OK') throw new Error('ThaiWater data unavailable');
      values = days.map(day => payload.data.graph_data.find(row => row.datetime === day + ' 05:00')?.value ?? null);
    } catch (error) {
      if (signal.aborted) return;
      console.warn('ThaiWater station ' + station.dataset.station, error);
      const saved = (await snapshot)?.stations?.[station.dataset.station];
      if (!saved) throw error;
      values = days.map(day => Object.hasOwn(saved, day) ? saved[day] : undefined);
    }
    if (signal.aborted) return;
    values = values.map(value => Number.isFinite(value) && value >= 0 && value <= 100 ? value : value === undefined ? undefined : null);
    const previous = values[1] == null ? null : Number(values[1].toFixed(2));
    cells.forEach((cell, index) => {
      const value = values[index];
      if (value == null) {
        cell.textContent = value === undefined ? 'โหลดไม่ได้' : 'ไม่มีข้อมูล';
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
        const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        arrow.setAttribute('viewBox', '0 0 16 16');
        arrow.setAttribute('class', increased ? 'humidity-rise' : 'humidity-fall');
        arrow.setAttribute('role', 'img');
        arrow.setAttribute('aria-label', increased ? 'เพิ่มขึ้น' : 'ลดลง');
        const path = document.createElementNS(arrow.namespaceURI, 'path');
        path.setAttribute('d', increased ? 'M8 13V3M3 8l5-5 5 5' : 'M8 3v10M3 8l5 5 5-5');
        arrow.append(path);
        const difference = document.createElement('span');
        difference.className = 'humidity-difference ' + arrow.getAttribute('class');
        difference.textContent = Math.abs(latest - previous).toFixed(2);
        badge.append(' ', arrow, ' ', difference);
      }
      cell.replaceChildren(badge);
    });
  } catch {
    if (signal.aborted) return;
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
  dialog.querySelectorAll('[data-humidity-date]').forEach((heading, index) => {
    const formatter = index === 0 ? thaiDate : shortThaiDate;
    heading.textContent = formatter.format(dates[index]).replaceAll('.', '');
  });
  dialog.showModal();
  currentRequest?.abort();
  currentRequest = new AbortController();
  const signal = currentRequest.signal;
  const snapshot = fetch('humidity-data.json', { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) })
    .then(response => response.ok ? response.json() : null)
    .catch(() => null);
  for (const output of dialog.querySelectorAll('[data-station]')) {
    loadStation(output, days, endDate, signal, snapshot);
  }
});
dialog.addEventListener('close', () => {
  if (!dialog.open) currentRequest?.abort();
});

// Voltage, line endpoints, circuits, and optional note as supplied.
const stationLines = {
  44: [[230,'AT1','AY3','1']],
  58: [
    [230,'AT1','AY3','1, 2'], [230,'AT1','TL3','1, 2'], [230,'AT2','TTK','1, 2'],
    [115,'AT2','TL1','1'], [115,'AT1','TL1','1, 2, 3, 4'], [115,'AT1','SI','1'], [115,'AT1','AY1','1'],
  ],
  492324: [[500,'NCO','WN','1'], [500,'NCO','PH2','1, 2'], [500,'PDG','WN','1, 2']],
  24: [
    [500,'PH2','SNO','1'], [500,'SNO','WN','1, 2'], [500,'SNO','CBG','1, 2, 3'],
    [500,'CBG','PH2','1'], [500,'CHW','SNO','','อปล.'], [500,'BN','SNO','','อปล.'],
    [230,'AT2','SNO','1, 2'], [230,'BP2','SNO','','อปล.'],
  ],
  709: [
    [500,'SNO','CBG','1, 2, 3','อปล.'], [230,'BP2','NCS','','อปล.'], [230,'BP2','SNO','','อปล.'],
    [230,'BP2','SNR','2, 3, 4','อปล.'], [230,'BP2','KB2','','อปล.'], [230,'BP2','RB2','','อปล.'],
    [115,'BP1','RB1','','อปล.'], [115,'BP1','BP2','','อปล.'], [115,'BP2','KS','','อปล.'], [115,'BP2','TM','','อปล.'],
  ],
  109: [
    [500,'CC2','PDG','1, 2'], [230,'BWN','RY2','1, 2'], [230,'AP','BWN','1, 2'],
    [230,'BWN','GLOW','1, 2'], [115,'BBG','BWN','1, 2'],
  ],
  154: [
    [500,'BPK','CC2','1, 2'], [230,'BPK','AP','1, 2'], [230,'BPK','NCO','1, 2, 3, 4'],
    [230,'BPK','KLM','1, 2, 3'], [230,'BPK','PTG','1, 2'], [230,'BPK','PA2','1, 2'],
    [230,'BPK','KLD','1, 2, 3'], [230,'KLM','LLA','1, 2'], [230,'KLM','KLD','1'],
    [115,'BPK','CC','1, 2'], [115,'BPK','CB','1, 2'],
  ],
  1109580: [
    [500,'PDG','BL2','1, 2'], [500,'PDG','WN','1, 2'], [500,'PDG','CC','1, 2, 3'],
    [500,'PDG','GSRC','1'], [500,'PDG','BLCP','1, 2'], [500,'PDG','GPD','1, 2'],
  ],
};

const details = document.querySelector('#humidity-station-details');
const detailsBody = details.querySelector('tbody');
for (const row of dialog.querySelectorAll('[data-station]')) {
  const heading = row.querySelector('th');
  const province = heading.querySelector('.humidity-province');
  const provinceName = province.textContent.trim();
  const stationName = heading.textContent.trim().slice(0, -provinceName.length).trim();
  const area = stationName + ' ' + provinceName;
  const lines = stationLines[row.dataset.station];
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'humidity-line-button';
  button.setAttribute('aria-label', 'ดูสายส่งไฟฟ้าเฝ้าระวังใน ' + area);
  button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = '<img src="assets/humidity-line.png" alt="" width="20" height="20">';
  province.append(' ', button);
  row.classList.add('humidity-line-row');
  row.addEventListener('click', () => {
    detailsBody.replaceChildren();
    const group = document.createElement('th');
    group.scope = 'rowgroup';
    group.rowSpan = lines.length;
    group.append(stationName, document.createElement('br'), provinceName);
    lines.forEach(([voltage, from, to, circuits, note = ''], index) => {
      const detail = detailsBody.insertRow();
      if (index === 0) detail.append(group);
      if (note) detail.classList.add('humidity-line-note');
      for (const value of [index + 1, voltage + ' kV', from, to, circuits, note]) {
        detail.insertCell().textContent = value;
      }
    });
    details.showModal();
  });
}
