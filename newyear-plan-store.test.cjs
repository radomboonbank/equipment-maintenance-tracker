const {test} = require('node:test');
const assert = require('node:assert/strict');
const store = import('./newyear-plan-store.js');

test('the main plan inserts circuit 1 beside circuit 3 without changing stored line IDs', async () => {
  const {planGroups, planLineNames} = await store;
  const [main, reserve] = planGroups;
  assert.deepEqual(main.lines.map(([id]) => id), [0, 1, 2, 15, 3, 4, 5, 6, 7]);
  assert.deepEqual(reserve.lines.map(([id]) => id), [8, 9, 10, 11, 12, 13, 14]);
  assert.equal(planLineNames.get(15), '500 kV ฉะเชิงเทรา2-ปลวกแดง วงจร 1');
  assert.equal(planLineNames.get(3), '500 kV ฉะเชิงเทรา2-ปลวกแดง วงจร 3');
  assert.equal(planLineNames.get(8), '500 kV อยุธยา4-ภาชี2 วงจร 1');
});

test('the bridge saves, listens and deletes by circuit ID, ignoring unknown lines', async () => {
  const {createPlanBridge, planMessage} = await store;
  const origin = 'https://example.com';
  const user = {uid: 'editor'};
  const messages = [];
  const page = {postMessage: message => messages.push(message)};
  const period = {id: 'new', start: 60, end: 120};
  const existing = {periods: [{...period, id: 'existing'}], revision: 1};
  const docs = new Map([['3', existing], ['16', existing]]);
  const cloud = {
    auth: {currentUser: user},
    collection: (_, name) => name,
    doc: (_, name, id) => id,
    serverTimestamp: () => 'now',
    runTransaction: (_, execute) => execute({
      get: async ref => ({exists: () => docs.has(ref), data: () => docs.get(ref)}),
      set: (ref, value) => docs.set(ref, value)
    }),
    onSnapshot(_, options, next) {
      next({metadata: {}, docs: Array.from(docs, ([id, data]) => ({id, data: () => data}))});
    }
  };
  const session = {user, cloud, role: 'editor', duty: 'cac term'};
  const bridge = createPlanBridge({origin, getSession: () => session, onActivity() {}});
  bridge.register(page);
  async function send(action, line, previous) {
    await bridge.handle({origin, source: page, data: {type: planMessage, action, line, period, previous}});
    return messages.pop();
  }
  assert.equal((await send('save', 15)).result, true);
  assert.deepEqual(docs.get('15').periods, [period]);
  assert.deepEqual((await send('listen')).periods.map(p => p.line), [3, 15]);
  assert.equal((await send('save', 16)).error, 'Invalid operation');
  assert.equal((await send('delete', 15, period)).result, true);
  assert.deepEqual(docs.get('15').periods, []);
  assert.equal(docs.get('3'), existing);
});
