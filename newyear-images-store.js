import {canManageAttachments, replaceAttachment, reportImageTypes} from './attachment-store.js?v=2';

// The dashboard chooses the report when it registers the tab. Messages cannot change its destination.
export const imageReports = {
  voltage: {
    message: 'crod-newyear-voltage',
    collection: 'NewYearVoltageImages',
    folder: 'newyear-voltage'
  },
  demand: {
    message: 'crod-newyear-demand',
    collection: 'NewYearDemandImages',
    folder: 'newyear-demand'
  }
};

export const reportDates = [2025, 2026].map(year =>
  Array.from({length: 10}, (_, index) => {
    const day = new Date(Date.UTC(year, 11, 27 + index));
    return day.toISOString().slice(0, 10);
  })
);
const validDates = new Set(reportDates.flat());

export function reportDateLabel(date) {
  const [year, month, day] = date.split('-').map(Number);
  return day + (month === 12 ? ' ธค ' : ' มค ') + (year + 543);
}

async function uploadImage(report, message, assertAccess) {
  const {cloud, user} = assertAccess();
  const {date, file} = message;
  if (!validDates.has(date)) throw Error('วันที่ไม่ถูกต้อง');
  if (!(file instanceof File) || !reportImageTypes.includes(file.type)) {
    throw Error('เลือกภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 20 MB');
  }
  const documentRef = cloud.doc(cloud.db, report.collection, date);
  // Older tabs send only the date and file.
  const previous = message.previous === undefined
    ? (await cloud.getDoc(documentRef)).data()?.path ?? null
    : message.previous;
  const warning = await replaceAttachment({
    cloud, uid: user.uid, file, previous, assertAccess, documentRef,
    folder: report.folder + '/' + date,
    metadata: {contentType: file.type, contentDisposition: 'inline'}
  });
  return warning ? 'อัปโหลดสำเร็จ แต่ลบรูปเดิมไม่สำเร็จ' : '';
}

export function createImageBridge(report, {origin, getSession, onActivity}) {
  const pages = new Map();

  function send(page, data) {
    if (!page.closed) page.postMessage({type: report.message, ...data}, origin);
  }

  function register(page) {
    const {user, generation} = getSession();
    if (!page || !user) return;
    for (const [tab, binding] of pages) {
      if (tab.closed) {
        binding.stop?.();
        pages.delete(tab);
      }
    }
    pages.set(page, {uid: user.uid, generation});
  }

  function invalidate() {
    for (const [page, binding] of pages) {
      binding.stop?.();
      send(page, {event: 'ended'});
    }
    pages.clear();
  }

  function isCurrent(page, binding) {
    const {user, generation, cloud} = getSession();
    return pages.get(page) === binding && binding.generation === generation &&
      binding.uid === user?.uid && binding.uid === cloud?.auth.currentUser?.uid;
  }

  function listen(page, binding, cloud) {
    binding.stop?.();
    binding.stop = cloud.onSnapshot(cloud.collection(cloud.db, report.collection), snapshot => {
      if (page.closed) {
        binding.stop?.();
        pages.delete(page);
        return;
      }
      if (!isCurrent(page, binding)) return;
      const {role, duty} = getSession();
      const images = snapshot.docs.filter(doc => validDates.has(doc.id)).map(doc => {
        const {url, path} = doc.data();
        return {date: doc.id, url, path};
      });
      send(page, {event: 'snapshot', writable: canManageAttachments(role, duty), images});
    }, error => send(page, {event: 'error', error: error.message}));
  }

  async function handle(event) {
    const {source: page, data: message} = event;
    const binding = pages.get(page);
    if (event.origin !== origin || message?.type !== report.message || !binding) return;

    function assertAccess() {
      if (!isCurrent(page, binding)) throw Error('กรุณาเข้าสู่ระบบใหม่');
      const session = getSession();
      if (!canManageAttachments(session.role, session.duty)) throw Error('ไม่มีสิทธิ์อัปโหลดรูป');
      return session;
    }

    try {
      if (!isCurrent(page, binding)) return;
      if (message.action === 'stop') {
        binding.stop?.();
        binding.stop = null;
        return;
      }
      onActivity();
      if (!isCurrent(page, binding)) return;
      if (message.action === 'listen') return listen(page, binding, getSession().cloud);
      if (message.action !== 'upload' || binding.uploading) return;
      binding.uploading = true;
      try {
        const warning = await uploadImage(report, message, assertAccess);
        send(page, {event: 'uploaded', warning});
      } finally {
        binding.uploading = false;
      }
    } catch (error) {
      send(page, {event: 'error', error: error.message});
    }
  }

  return {register, invalidate, handle};
}
