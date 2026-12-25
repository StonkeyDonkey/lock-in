// The whole server on fake Google services.
const assert = require('node:assert'), crypto = require('node:crypto');
const { createContext } = require('./fakeAppsScript');
let n = 0; const check = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };

const NOW = Date.parse('2026-12-25T08:00:00Z'), MIN = 6e4, DAY = 864e5; // 10:00 in Cairo
const iso = (daysAgo) => new Date(NOW - daysAgo * DAY).toISOString();
const post = (id, title, more = {}) => ({ id, title, creationTime: iso(2), materials: [{ driveFile: { driveFile: { id: 'f' + id, title: title + '.pdf' } } }], ...more });
const cls = (id, name, more = {}) => ({ id, name, creationTime: iso(60), topics: [], work: [], materials: [post(id + '1', 'Cells'), post(id + '2', 'Forces'), post(id + '3', 'Acids')], ...more });

function start(classes = [cls('11', 'Science A'), cls('22', 'English B')]) {
  const gs = createContext(); gs._now = NOW; gs._classes = classes; gs.console.error = () => {};
  gs.turnOn(); gs.newLink();
  const key = gs._alert.split('#key=')[1];
  const ask = (body, k = key) => gs.post({ key: k, action: 'sync', ...body });
  const get = (body) => { const r = ask(body); assert.ok(r.ok, r.error); return r.data; };
  const later = (ms) => { gs._now += ms; delete gs._cache.reading; };
  return { gs, key, ask, get, later };
}
const ids = (d, c) => d.items.filter((i) => i.c === c).map((i) => i.id).sort();
const val = (d) => Object.fromEntries(d.rows.map((r) => [r[0], r[2]]));

check('only the current private link gets in, and only its hash is kept', () => {
  const { gs, key, ask } = start();
  assert.ok(ask({}).ok);
  for (const k of ['', 'x', key.slice(1), key + 'a', null, 5, undefined]) assert.strictEqual(gs.post({ action: 'sync', key: k }).error, 'signed_out');
  assert.ok(!JSON.stringify([gs._props, gs._sheets.State._rows]).includes(key));
  gs.newLink();
  assert.strictEqual(ask({}).error, 'signed_out');
  for (const bad of ['', 'nonsense', 'null', '[]']) assert.strictEqual(gs.post(bad).ok, false);
  delete gs._props.KEY_HASH;
  assert.strictEqual(gs.post({ action: 'sync', key: '' }).error, 'signed_out');
});

check('every page is read, and an unchanged copy is not sent twice', () => {
  const { get, later, gs } = start();
  const a = get({});
  assert.strictEqual(a.items.length, 6); assert.deepStrictEqual(a.courses.map((c) => c.name), ['Science A', 'English B']); assert.strictEqual(a.synced, NOW);
  assert.strictEqual(get({ version: a.version }).items, undefined);
  later(15 * MIN); gs.tick();
  const b = get({ version: a.version });
  assert.deepStrictEqual([b.items, b.synced], [undefined, NOW + 15 * MIN]);
  gs._classes[0].materials.push(post('new', 'Waves')); later(15 * MIN); gs.tick();
  assert.strictEqual(get({ version: a.version }).items.length, 7);
});

check('a post a teacher deletes goes, and what she did to it stays', () => {
  const { get, later, gs } = start();
  get({ changes: [['done:m:111:f111', NOW, true]] });
  gs._classes[0].materials.shift(); later(15 * MIN); gs.tick();
  const d = get({});
  assert.strictEqual(ids(d, '11').length, 2); assert.strictEqual(val(d)['done:m:111:f111'], true);
});

check("Google failing halfway empties nothing, and the other classes still update", () => {
  const { get, later, gs } = start();
  gs._classes[0].materials.shift(); gs._classes[1].materials.shift();
  gs._fail = (id, part) => id === '11' && part === 'submissions'; later(15 * MIN); gs.tick();
  let d = get({});
  assert.deepStrictEqual([ids(d, '11').length, ids(d, '22').length, d.synced], [3, 2, NOW]);
  gs._fail = () => true; later(15 * MIN); gs.tick();
  d = get({}); assert.strictEqual(d.items.length, 5);
  const keep = gs._classes; gs._fail = null; gs._classes = []; later(15 * MIN); gs.tick(); // an empty answer is a fault, not the truth
  d = get({}); assert.deepStrictEqual([d.items.length, d.courses.some((c) => c.old)], [5, false]);
  gs._classes = keep; later(15 * MIN); gs.tick();
  d = get({}); assert.deepStrictEqual([d.items.length, d.synced], [4, NOW + 60 * MIN]);
});

check('an archived class becomes an old one with its files, and comes back', () => {
  const { get, later, gs } = start(), all = gs._classes;
  gs._classes = all.slice(0, 1); later(15 * MIN); gs.tick();
  let d = get({}); assert.deepStrictEqual([d.courses.find((c) => c.id === '22').old, ids(d, '22').length], [true, 3]);
  gs._classes = all; later(15 * MIN); gs.tick();
  d = get({}); assert.strictEqual(d.courses.find((c) => c.id === '22').old, false);
});

check('old classes are read once a day; a class with nothing in it yet is not old', () => {
  const old = cls('33', 'Chemistry', { materials: [post('x', 'Salts', { creationTime: iso(120) })] }), empty = cls('44', 'New one', { materials: [], creationTime: iso(200) });
  const { get, later, gs } = start([cls('11', 'Science A'), old, empty]);
  assert.deepStrictEqual(get({}).courses.map((c) => c.old), [false, true, false]);
  const read = []; gs._fail = (id, part) => { if (part === 'topics') read.push(id); return false; };
  later(15 * MIN); gs.tick(); assert.deepStrictEqual(read, ['11', '44']);
  later(DAY); gs.tick(); assert.deepStrictEqual(read, ['11', '44', '11', '33', '44']);
});

check('newest change wins, whichever arrives first, and the loser is told', () => {
  const { get } = start();
  get({ changes: [['known:t1', NOW - 5000, 'got'], ['done:w:1', NOW - 10, true]] });
  const late = get({ after: 99, changes: [['known:t1', NOW - 9000, 'new']] }); // a tablet that was offline
  assert.strictEqual(val(late)['known:t1'], 'got');
  const next = get({ after: 2, changes: [['known:t1', NOW - 1000, 'some']] });
  assert.deepStrictEqual([val(next), next.last], [{ 'known:t1': 'some' }, 3]);
  assert.deepStrictEqual([val(get({ after: 2 })), get({ after: 3 }).rows], [{ 'known:t1': 'some' }, []]);
  assert.strictEqual(get({ after: 0 }).rows.length, 2);
});

check('a clock that runs ahead does not win forever', () => {
  const { get, later } = start();
  get({ changes: [['me', NOW + 30 * DAY, { name: 'A' }]] }); later(MIN);
  assert.deepStrictEqual(val(get({ changes: [['me', NOW + MIN, { name: 'B' }]] })), { me: { name: 'B' } });
});

check('text that looks like a formula or a number comes back as it was', () => {
  const { get } = start(), changes = [['edit:w:1', NOW, { t: '=1+1' }], ['known:a', NOW, null], ['known:b', NOW, false], ['known:c', NOW, 5], ['known:d', NOW, "'x"], ['own:1', NOW, { t: '<b>hi</b> نص' }]];
  assert.deepStrictEqual(val(get({ changes })), Object.fromEntries(changes.map((c) => [c[0], c[2]])));
});

check('a new exam plan: many changes at once, over old ones', () => {
  const { get } = start(), plan = (v) => Array.from({ length: 200 }, (_, i) => ['card:p:' + i, NOW + v, v]);
  get({ changes: [['me', NOW, 1], ...plan(1)] });
  const d = get({ after: 201, changes: [...plan(2), ['plan', NOW, 'x']] });
  assert.deepStrictEqual([d.rows.length, d.last, new Set(d.rows.map((r) => r[2]))], [201, 402, new Set([2, 'x'])]);
  assert.deepStrictEqual([get({}).rows.length, val(get({})).me], [202, 1]);
});

check('odd changes are refused as a whole', () => {
  const { ask, get } = start(), ok = ['me', NOW, {}];
  for (const bad of [['x', NOW, 1], ['done:', NOW, 1], ['__proto__', NOW, 1], ['me', 'soon', 1], ['me', -1, 1], ['me', NaN, 1], ['me', NOW], ['own:1', NOW, 'x'.repeat(20001)], 'me', null]) assert.strictEqual(ask({ changes: [ok, bad] }).error, 'bad_input');
  assert.strictEqual(ask({ changes: Array(501).fill(ok) }).error, 'bad_input');
  assert.strictEqual(get({}).rows.length, 0);
});

const device = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { endpoint: 'https://fcm.googleapis.com/fcm/send/' + crypto.randomUUID(), keys: { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } }; };
check('reminders go out once, are retried when refused, and stop for a device that is gone', () => {
  const due = new Date(NOW + 3 * 36e5); // 13:00 in Cairo
  const work = [post('w', 'Hw 5', { dueDate: { year: 2026, month: 12, day: 25 }, dueTime: { hours: due.getUTCHours() } })];
  const { gs, get, ask, later } = start([cls('11', 'Science A', { work })]);
  gs.tick(); assert.strictEqual(gs._pushes.length, 0); // no device yet
  const d1 = device(); get({ action: 'notifyOn', sub: d1 }); get({ action: 'notifyOn', sub: d1 });
  gs._codes = [500, 500]; gs.tick(); // refused twice: nothing is marked as sent
  gs.tick(); assert.strictEqual(gs._pushes.length, 3); // the overview, at last
  gs.tick(); assert.strictEqual(gs._pushes.length, 3);
  later(60 * MIN); gs.tick(); later(5 * MIN); gs.tick(); assert.strictEqual(gs._pushes.length, 4); // 2 hours before, once
  gs._codes = [410]; get({ action: 'notifyTest' }); assert.deepStrictEqual(JSON.parse(gs._props.PUSH_SUBS), []);
  assert.strictEqual(ask({ action: 'notifyOn', sub: { ...d1, endpoint: 'https://evil.example/x' } }).error, 'bad_input');
});

check('the alarm calendar follows her homework, and nothing else in it is touched', () => {
  const at = (h) => ({ dueDate: { year: 2026, month: 12, day: 25 }, dueTime: { hours: h } }), work = [post('a', 'Hw 5', at(16)), post('b', 'Quiz', at(16)), post('c', 'Hw 6', at(20))]; // 18:00 and 22:00 in Cairo
  const { gs, get, later } = start([cls('11', 'Science A', { work })]), [id] = Object.keys(gs._events), mine = { id: 'hers', summary: 'Dentist', start: { dateTime: iso(-1) }, end: { dateTime: iso(-2) } };
  const show = () => gs._events[id].filter((e) => e !== mine).map((e) => [e.start.dateTime.slice(11, 16), e.summary]).sort();
  gs._events[id].push(mine);
  assert.deepStrictEqual(show(), [['14:00', '2 things are due at 6:00 PM'], ['18:00', 'Hw 6 is due at 10:00 PM']]);
  assert.deepStrictEqual(gs._events[id].find((e) => e !== mine).reminders, { useDefault: false, overrides: [10, 5, 0].map((minutes) => ({ method: 'popup', minutes })) });
  const calls = gs._calendarCalls; gs.tick(); assert.strictEqual(gs._calendarCalls, calls); // nothing changed: Google isn't asked
  get({ changes: [['done:w:a', NOW, true], ['done:w:c', NOW, true]] }); gs.tick();
  assert.deepStrictEqual(show(), [['14:00', 'Quiz is due at 6:00 PM']]);
  later(6 * 36e5 + MIN); gs.tick(); assert.deepStrictEqual(show(), [['14:00', 'Quiz is due at 6:00 PM']]); // ringing now: it stays
  assert.ok(gs._events[id].includes(mine));
  gs.turnOn(); assert.deepStrictEqual(Object.keys(gs._events), [id]); // a second Turn on makes no second calendar
  delete gs._events[id]; get({ changes: [['done:w:c', gs._now, false]] }); gs.tick(); gs.tick();
  assert.deepStrictEqual([gs._props.ALARM_CALENDAR, Object.keys(gs._events)], [undefined, []]); // she deleted it: it stays off
  gs.turnOn(); assert.strictEqual(Object.values(gs._events)[0].length, 1);
});

check('after a day without a sync she is told once', () => {
  const { gs, get, later } = start(); get({ action: 'notifyOn', sub: device() }); gs._fail = () => true;
  later(DAY + 14 * 36e5); gs.tick(); gs.tick(); // midnight: no overview in the way
  assert.strictEqual(gs._pushes.length, 1);
});
console.log(n + ' server checks passed');
