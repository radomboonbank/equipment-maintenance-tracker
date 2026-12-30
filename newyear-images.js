import {imageReports, reportDates, reportDateLabel} from './newyear-images-store.js?v=1';
import {isAttachmentUrl, reportImageTypes} from './attachment-store.js?v=2';

const report = imageReports[document.body.dataset.report];
const title = document.querySelector('h1').textContent;
document.querySelector('main').innerHTML = `
<section class="card">
  <table>
    <thead><tr><th scope="col">2568–2569</th><th scope="col">2569–2570</th></tr></thead>
    <tbody id="dates"></tbody>
  </table>
</section>
<section class="card">
  <h2 id="selected"></h2>
  <div class="toolbar">
    <button class="primary" id="upload" type="button" hidden disabled>+ Upload รูป</button>
    <input id="file" type="file" hidden>
    <a class="action" id="open" target="_blank" rel="noopener" hidden>เปิดภาพขนาดเต็ม</a>
  </div>
  <div id="empty">ยังไม่มีรูปของวันที่นี้</div>
  <a id="preview-link" target="_blank" rel="noopener"><img id="preview" hidden alt=""></a>
</section>`;

const byId = id => document.getElementById(id);
const status = byId('status');
const upload = byId('upload');
const fileInput = byId('file');
const preview = byId('preview');
const images = new Map();
const buttons = new Map();
let selected = '2026-12-28';
let writable = null;
let busy = false;

function send(action, extra = {}) {
  window.opener?.postMessage({type: report.message, action, ...extra}, location.origin);
}

function buildTable() {
  const table = byId('dates');
  for (let i = 0; i < reportDates[0].length; i++) {
    const row = table.insertRow();
    for (const column of reportDates) {
      const date = column[i];
      const button = document.createElement('button');
      button.type = 'button';
      button.onclick = () => {
        selected = date;
        if (writable !== null && !busy) status.textContent = 'เลือกวันที่เพื่อดูรูป';
        renderSelection();
        send('activity');
      };
      buttons.set(date, button);
      row.insertCell().append(button);
    }
  }
}

function updateImages(items) {
  images.clear();
  for (const image of items) {
    if (isAttachmentUrl(image.url)) images.set(image.date, image);
  }
  for (const [date, button] of buttons) {
    const available = images.has(date);
    button.classList.toggle('available', available);
    button.textContent = (available ? '● ' : '○ ') + reportDateLabel(date);
  }
  renderSelection();
}

function renderSelection() {
  for (const [date, button] of buttons) {
    button.setAttribute('aria-pressed', String(date === selected));
  }
  const label = reportDateLabel(selected);
  const url = images.get(selected)?.url;
  byId('selected').textContent = label;
  byId('empty').hidden = Boolean(url);
  preview.hidden = !url;
  for (const link of [byId('open'), byId('preview-link')]) {
    link.hidden = !url;
    if (url) link.href = url;
    else link.removeAttribute('href');
  }
  if (!url) {
    preview.removeAttribute('src');
    return;
  }
  preview.alt = title + ' ' + label;
  if (preview.src !== url) preview.src = url;
}

function renderUpload() {
  upload.hidden = !writable;
  upload.disabled = busy || !writable;
  upload.textContent = busy ? 'กำลังอัปโหลด…' : '+ Upload รูป';
}

byId('close').onclick = () => window.close();
fileInput.accept = reportImageTypes.join(',');
upload.onclick = () => {
  const date = selected;
  const previous = images.get(date)?.path ?? null;
  fileInput.onchange = () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file || busy || !writable) return;
    busy = true;
    status.textContent = 'กำลังอัปโหลดรูป ' + reportDateLabel(date);
    renderUpload();
    send('upload', {date, file, previous});
  };
  fileInput.click();
};

function receive(event) {
  const message = event.data;
  if (event.origin !== location.origin || event.source !== window.opener || message?.type !== report.message) return;
  switch (message.event) {
    case 'snapshot':
      if (writable === null) status.textContent = 'เลือกวันที่เพื่อดูรูป';
      writable = message.writable;
      updateImages(message.images);
      break;
    case 'uploaded':
      busy = false;
      status.textContent = message.warning || 'อัปโหลดรูปสำเร็จ';
      break;
    case 'error':
      busy = false;
      status.textContent = message.error;
      break;
    case 'ended':
      window.removeEventListener('message', receive);
      writable = null;
      busy = false;
      updateImages([]);
      status.textContent = 'เซสชันสิ้นสุด กรุณาเปิดจาก Dashboard ใหม่';
      break;
  }
  renderUpload();
}

buildTable();
updateImages([]);
if (window.opener) {
  window.addEventListener('message', receive);
  window.addEventListener('pageshow', () => send('listen'));
  window.addEventListener('pagehide', () => send('stop'));
} else {
  status.textContent = 'กรุณาเปิดหน้านี้ผ่าน Dashboard หลังเข้าสู่ระบบ';
}
