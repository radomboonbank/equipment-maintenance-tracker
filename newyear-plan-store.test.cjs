const {test} = require('node:test');
const assert = require('node:assert/strict');
const store = import('./newyear-plan-store.js');

test('repeating the 30 Dec 04:05 outage leaves the stored period and revision alone', async () => {
  const {changePeriods} = await store;
  const period = {id: 'stored', start: 3 * 1440 + 4 * 60 + 5, end: null};
  const rows = [period];
  const duplicate = {...period, id: 'another-tab'};
  assert.equal(changePeriods(rows, {action: 'save', period: duplicate}), rows);
  assert.equal(changePeriods(rows, {action: 'save', period, previous: period}), rows);
  assert.throws(() => changePeriods(rows, {action: 'import', period: duplicate}));
  assert.throws(() => changePeriods(rows, {action: 'save', period, previous: {...period, start: 0}}));
  const closed = {...period, end: period.start + 60};
  assert.deepEqual(changePeriods(rows, {action: 'save', period: closed, previous: period}), [closed]);
  assert.equal(changePeriods(rows, {action: 'save', period: {...duplicate, start: 0, end: period.start}}).length, 2);
});

test('true overlaps stay blocked, including edits that collide with a different entry', async () => {
  const {changePeriods, findOverlap} = await store;
  const closed = {id: 'old', start: 120, end: 240};
  const current = {id: 'active', start: 4565, end: null};
  const rows = [closed, current];
  const later = {id: 'new', start: 4600, end: null};
  assert.equal(findOverlap(rows, later), current);
  assert.equal(findOverlap(rows, current), undefined);
  assert.equal(findOverlap(rows, {id: 'new', start: 240, end: 4565}), undefined);
  assert.throws(() => changePeriods(rows, {action: 'save', period: later}));
  assert.throws(() => changePeriods(rows, {action: 'save', period: {...current, id: closed.id}, previous: closed}));
});

test('the main plan orders circuits 1, 2, 3 without changing stored line IDs', async () => {
  const {planGroups, planLineNames} = await store;
  const [main, reserve] = planGroups;
  assert.deepEqual(main.lines.map(([id]) => id), [0, 1, 2, 15, 16, 3, 4, 5, 6, 7]);
  assert.deepEqual(reserve.lines.map(([id]) => id), [8, 9, 10, 11, 12, 13, 14]);
  assert.equal(planLineNames.get(15), '500 kV ฉะเชิงเทรา2-ปลวกแดง วงจร 1');
  assert.equal(planLineNames.get(16), '500 kV ฉะเชิงเทรา2-ปลวกแดง วงจร 2');
  assert.equal(planLineNames.get(3), '500 kV ฉะเชิงเทรา2-ปลวกแดง วงจร 3');
  assert.equal(planLineNames.get(8), '500 kV อยุธยา4-ภาชี2 วงจร 1');
});

async function openPlan(role = 'editor') {
  const {createPlanBridge, planMessage} = await store;
  const origin = 'https://example.com';
  const user = {uid: 'editor'};
  const messages = [];
  const page = {postMessage: message => messages.push(message)};
  const period = {id: 'new', start: 60, end: 120};
  const existing = {periods: [{...period, id: 'existing'}], revision: 1};
  const docs = new Map([['3', existing], ['17', existing]]);
  const cloud = {
    auth: {currentUser: user},
    collection: (_, name) => name,
    doc: (_, name, id) => id,
    serverTimestamp: () => ({toMillis: () => 123}),
    runTransaction: (_, execute) => execute({
      get: async ref => ({exists: () => docs.has(ref), data: () => docs.get(ref)}),
      set: (ref, value, options) => docs.set(ref, options?.merge ? {...docs.get(ref), ...value} : value)
    }),
    onSnapshot(_, options, next) {
      next({metadata: {}, docs: Array.from(docs, ([id, data]) => ({id, data: () => data}))});
    }
  };
  const session = {user, cloud, role, duty: 'cac term'};
  const bridge = createPlanBridge({origin, getSession: () => session, onActivity() {}});
  bridge.register(page);
  async function request(payload) {
    await bridge.handle({origin, source: page, data: {type: planMessage, ...payload}});
    return messages.pop();
  }
  const send = (action, line, previous) => request({action, line, period, previous});
  const add = (group, name) => request({action: 'addLine', group, name});
  return {send, add, docs, existing, period};
}

test('the bridge saves, listens and deletes by circuit ID, ignoring unknown lines', async () => {
  const {send, docs, existing, period} = await openPlan();
  assert.equal((await send('save', 15)).result, true);
  assert.equal((await send('save', 16)).result, true);
  assert.deepEqual(docs.get('16').periods, [period]);
  assert.deepEqual((await send('listen')).periods.map(p => p.line), [3, 15, 16]);
  assert.equal((await send('save', 17)).error, 'Invalid operation');
  assert.equal((await send('delete', 16, period)).result, true);
  assert.deepEqual(docs.get('16').periods, []);
  assert.deepEqual(docs.get('15').periods, [period]);
  assert.deepEqual((await send('listen')).periods.map(p => p.line), [3, 15]);
  assert.equal((await send('delete', 15, period)).result, true);
  assert.deepEqual(docs.get('15').periods, []);
  assert.equal(docs.get('3'), existing);
});

test('new lines persist independently in both plans, including when their last period is removed', async () => {
  const {send, add, docs, period} = await openPlan();
  const name = '500 kV สถานี ก-สถานี ข วงจร 4';
  const main = (await add('main', '   ' + name + '  ')).result;
  const reserve = (await add('reserve', '230 kV สถานี ค-สถานี ง')).result;
  assert.ok(main && reserve && main !== reserve);
  assert.equal(docs.get(main).name, name);
  assert.equal(docs.get(reserve).group, 'reserve');
  assert.equal((await send('save', main)).result, true);
  const snapshot = await send('listen');
  assert.deepEqual(snapshot.lines.map(line => line.id), [main, reserve]);
  assert.equal(snapshot.periods.at(-1).line, main);
  assert.deepEqual(docs.get(reserve).periods, []);
  assert.equal((await send('delete', main, period)).result, true);
  assert.equal(docs.get(main).name, name);
  assert.deepEqual(docs.get(main).periods, []);
  assert.equal((await send('listen')).lines.length, 2);
});

test('a new line needs write access, a valid plan and a unique nonempty name', async () => {
  const {add, docs, send} = await openPlan();
  const name = '500 kV สถานี ก-สถานี ข';
  for (const value of ['', '  ', null, 'ก'.repeat(101)]) assert.ok((await add('main', value)).error);
  assert.ok((await add('unknown', name)).error);
  assert.ok((await add('main', '500 kv ฉะเชิงเทรา2 - ปลวกแดง วงจร 1')).error);
  const id = (await add('main', name)).result;
  assert.ok(id);
  assert.ok((await add('main', '500 KV  สถานี ก - สถานี ข')).error);
  assert.equal(docs.size, 3);
  assert.ok((await send('save', id + 'missing')).error);
  const viewer = await openPlan('viewer');
  assert.ok((await viewer.add('main', name)).error);
  assert.equal(viewer.docs.size, 2);
});
