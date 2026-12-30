const {test} = require('node:test');
const assert = require('node:assert/strict');
const reports = import('./newyear-images-store.js');

test('both daily reports cover the twenty New Year dates', async () => {
  const {reportDates, reportDateLabel} = await reports;
  assert.equal(reportDates.flat().length, 20);
  assert.equal(new Set(reportDates.flat()).size, 20);
  assert.deepEqual(reportDates.map(days => [days[0], days.at(-1)]), [
    ['2025-12-27', '2026-01-05'], ['2026-12-27', '2027-01-05']
  ]);
  assert.equal(reportDateLabel('2026-12-28'), '28 ธค 2569');
  assert.equal(reportDateLabel('2027-01-05'), '5 มค 2570');
});

async function openReport(kind, role = 'viewer') {
  const {createImageBridge, imageReports} = await reports;
  const report = imageReports[kind];
  const origin = 'https://example.com';
  const date = '2026-12-28';
  const messages = [];
  const page = {closed: false, postMessage: message => messages.push(message)};
  const saved = new Map();
  const storage = {
    getStorage: () => ({}),
    ref: (_, fullPath) => ({fullPath}),
    uploadBytes: async () => {},
    getDownloadURL: async ref => 'https://example.com/' + ref.fullPath
  };
  const cloud = {
    auth: {currentUser: {uid: role}},
    collection: (_, collection) => collection,
    doc: (_, collection, id) => collection + '/' + id,
    loadStorage: async () => storage,
    serverTimestamp: () => 'now',
    runTransaction: async (_, commit) => commit({
      get: async ref => ({exists: () => saved.has(ref), data: () => saved.get(ref)}),
      set: (ref, value) => saved.set(ref, value)
    }),
    onSnapshot(collection, next) {
      const docs = [date, '2026-12-26'].map(id => ({id, data: () => ({path: collection + '/' + id})}));
      next({docs});
      return () => {};
    }
  };
  const bridge = createImageBridge(report, {
    origin, onActivity() {},
    getSession: () => ({cloud, user: {uid: role}, generation: 1, role, duty: 'super admin'})
  });
  const send = (action, extra = {}) => bridge.handle({
    origin, source: page, data: {type: report.message, action, date, previous: null, ...extra}
  });
  return {page, bridge, messages, send, saved};
}

for (const [kind, collection] of [['voltage', 'NewYearVoltageImages'], ['demand', 'NewYearDemandImages']]) {
  test(kind + ' requires a registered tab and limits viewers to reading supported dates', async () => {
    const {page, bridge, messages, send} = await openReport(kind);
    await send('listen');
    assert.equal(messages.length, 0);
    bridge.register(page);
    await send('listen');
    assert.equal(messages[0].writable, false);
    assert.deepEqual(messages[0].images.map(image => image.path), [collection + '/2026-12-28']);
    await send('upload');
    assert.equal(messages[1].event, 'error');
    bridge.invalidate();
    assert.equal(messages[2].event, 'ended');
  });

  test(kind + ' stores images only under its own collection, folder and date', async () => {
    const {page, bridge, messages, send, saved} = await openReport(kind, 'admin');
    bridge.register(page);
    const file = new File(['test'], 'sample.jpg', {type: 'image/jpeg'});
    const other = kind === 'voltage' ? 'demand' : 'voltage';
    await send('upload', {file, type: 'crod-newyear-' + other});
    assert.equal(messages.length, 0);
    await send('upload', {file, date: '2027-01-06'});
    assert.equal(messages.at(-1).event, 'error');
    assert.equal(saved.size, 0);
    await send('upload', {file});
    assert.equal(messages.at(-1).event, 'uploaded');
    const image = saved.get(collection + '/2026-12-28');
    assert.ok(image.path.startsWith('newyear-' + kind + '/2026-12-28/'));
    assert.equal(image.name, file.name);
  });
}
