const {test} = require('node:test');
const assert = require('node:assert/strict');
const store = import('./attachment-store.js');

function fixture() {
  const previous = 'dashboard-attachments/old';
  const file = new File(['test'], 'SPP (เดือนธันวาคม).pdf', {type: 'application/pdf'});
  const events = [];
  const state = {path: previous};
  const storage = {
    getStorage: () => ({}),
    ref: (_, fullPath) => ({fullPath}),
    uploadBytes: async ref => {
      state.staged = ref.fullPath;
      events.push('upload');
    },
    getDownloadURL: async ref => 'https://example.com/' + ref.fullPath,
    deleteObject: async ref => events.push('delete ' + ref.fullPath)
  };
  const snapshot = () => ({exists: () => true, data: () => state});
  const cloud = {
    loadStorage: async () => storage,
    getDocFromServer: async () => snapshot(),
    serverTimestamp: () => 'now',
    runTransaction: async (_, commit) => {
      await commit({
        get: async () => snapshot(),
        set: (ref, value) => {
          assert.equal(ref, 'sppWeekly');
          Object.assign(state, value);
          events.push('publish');
        }
      });
    }
  };
  const options = {
    cloud, file, previous, folder: 'dashboard-attachments',
    uid: 'admin', documentRef: 'sppWeekly', assertAccess() {}
  };
  return {state, storage, options, events};
}

test('attachment replacement publishes before deleting and preserves the original filename', async () => {
  const {replaceAttachment, weeklyFileMetadata} = await store;
  const {state, options, events} = fixture();
  options.metadata = weeklyFileMetadata(options.file);
  assert.equal(options.metadata.contentType, 'application/pdf');
  assert.match(options.metadata.contentDisposition, /^inline; filename\*=UTF-8''SPP%20%28/);
  assert.equal(weeklyFileMetadata({type: 'text/html', name: 'file.html'}).contentType, 'application/octet-stream');
  await replaceAttachment(options);
  assert.equal(state.name, options.file.name);
  assert.equal(state.path, state.staged);
  assert.equal(state.updatedBy, options.uid);
  assert.deepEqual(events, ['upload', 'publish', 'delete ' + options.previous]);
});

test('a concurrent replacement keeps the winner and discards only the staged file', async () => {
  const {replaceAttachment} = await store;
  const {options, state, events} = fixture();
  state.path = 'dashboard-attachments/winner';
  await assert.rejects(replaceAttachment(options), /กรุณาลองใหม่/);
  assert.equal(state.path, 'dashboard-attachments/winner');
  assert.deepEqual(events, ['upload', 'delete ' + state.staged]);
});

test('a lost response after a successful commit never deletes the live attachment', async () => {
  const {replaceAttachment} = await store;
  const {options, state, events} = fixture();
  const commit = options.cloud.runTransaction;
  options.cloud.runTransaction = async (...args) => {
    await commit(...args);
    throw Error('lost response');
  };
  await assert.rejects(replaceAttachment(options), /lost response/);
  assert.equal(state.path, state.staged);
  assert.deepEqual(events, ['upload', 'publish']);
});

test('a change of session prevents publication and deletion', async () => {
  const {replaceAttachment} = await store;
  const {options, state, events} = fixture();
  options.assertAccess = () => {
    if (state.staged) throw Error('session changed');
  };
  await assert.rejects(replaceAttachment(options), /session changed/);
  assert.deepEqual(events, ['upload']);
  assert.equal(state.path, options.previous);
});

test('old-file cleanup failure returns a warning after committing the new file', async () => {
  const {replaceAttachment} = await store;
  const {storage, state, options} = fixture();
  storage.deleteObject = async () => { throw Error('cleanup failed'); };
  assert.equal(await replaceAttachment(options), 'cleanup failed');
  assert.equal(state.path, state.staged);
});

test('empty and oversized attachments are rejected before uploading', async () => {
  const {replaceAttachment} = await store;
  const {options, events} = fixture();
  for (const size of [0, 20 * 1024 * 1024 + 1]) {
    options.file = new File([], 'report.pdf');
    Object.defineProperty(options.file, 'size', {value: size});
    await assert.rejects(replaceAttachment(options), /20 MB/);
  }
  assert.deepEqual(events, []);
});
