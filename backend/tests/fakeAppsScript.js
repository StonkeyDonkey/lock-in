// In-memory stand-ins for the Google services Code.js uses, so the whole router runs in Node.
const { parts } = require('./cairo');
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

function fakeSheet(name) {
  const rows = [];
  const plain = (v) => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v); // as Sheets does
  const sheet = {
    getName: () => name, getLastRow: () => rows.length, setFrozenRows() {},
    appendRow: (v) => { rows.push(v.map(plain)); },
    getDataRange: () => sheet.getRange(1, 1, rows.length, Math.max(1, ...rows.map((r) => r.length))),
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => rows[r - 1 + i]?.[c - 1 + j] ?? '')),
      clearContent() { rows.splice(r - 1, nr); }, // only used on the last rows
      setValue(v) { (rows[r - 1] ||= [])[c - 1] = plain(v); },
      setValues(vs) { vs.forEach((row, i) => row.forEach((v, j) => { (rows[r - 1 + i] ||= [])[c - 1 + j] = plain(v); })); },
    }),
    _rows: rows, _name: name,
  };
  return sheet;
}

/** Google Classroom's lists, two at a time so paging is exercised. A class: { id, name, topics, work, materials, announcements, submissions }. */
function fakeClassroom(classes, fail) {
  const page = (id, part, key, list, token) => {
    if (fail(id, part)) throw new Error('Google said no');
    const at = Number(token || 0), more = at + 2 < list.length;
    return JSON.parse(JSON.stringify({ [key]: list.slice(at, at + 2), nextPageToken: more ? String(at + 2) : undefined }));
  };
  const of = (id) => classes().find((c) => c.id === id);
  const list = (part, key) => ({ list: (id, o) => page(id, part, key, of(id)[part] || [], o.pageToken) });
  return { Courses: {
    list: (o) => page('', 'courses', 'courses', classes().map(({ id, name, creationTime, alternateLink }) => ({ id, name, creationTime, alternateLink })), o.pageToken),
    Topics: list('topics', 'topic'), CourseWorkMaterials: list('materials', 'courseWorkMaterial'), Announcements: list('announcements', 'announcements'),
    CourseWork: { ...list('work', 'courseWork'), StudentSubmissions: { list: (id, _w, o) => page(id, 'submissions', 'studentSubmissions', of(id).submissions || [], o.pageToken) } },
  } };
}

/** Google Calendar, only as much as alarms_ uses. ctx._events: the events in each calendar that exists. */
function fakeCalendar(ctx) {
  let n = 0;
  const of = (id) => { ctx._calendarCalls++; if (!ctx._events[id]) throw new Error('API call to calendar failed with error: Not Found'); return ctx._events[id]; };
  return {
    Calendars: { insert: () => { const id = 'cal' + ++n; ctx._events[id] = []; return { id }; } },
    Events: {
      list: (id, o) => ({ items: of(id).filter((e) => Date.parse(e.end.dateTime) > Date.parse(o.timeMin) && e.extendedProperties?.private?.lockin === '1') }),
      insert: (e, id) => { of(id).push({ ...JSON.parse(JSON.stringify(e)), id: 'e' + ++n }); },
      remove: (id, event) => { ctx._events[id] = of(id).filter((e) => e.id !== event); },
    },
  };
}

function createContext(files = []) {
  const sheets = {}, props = {}, cache = {};
  const ss = {
    getId: () => 'sheet1', getUrl: () => 'https://example/sheet1', getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = fakeSheet(n)), deleteSheet: (s) => { delete sheets[s.getName()]; },
  };
  const ctx = {
    console: { log() {}, error: console.error },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {}, getUi: () => ({ alert: (t) => { ctx._alert = t; } }) },
    ScriptApp: {
      getProjectTriggers: () => [...ctx._triggers], deleteTrigger: (t) => { ctx._triggers = ctx._triggers.filter((x) => x !== t); },
      newTrigger(name) { const t = { getHandlerFunction: () => name, timeBased: () => t, everyMinutes: () => t, create: () => { ctx._triggers.push(t); return t; } }; return t; },
    },
    _triggers: [],
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(), sleep() {}, formatDate: (d) => { const p = parts(d.getTime()), z = (n) => String(n).padStart(2, '0'); return `${p.year}-${z(p.month)}-${z(p.day)}-${z(p.hour)}-${z(p.minute)}`; }, DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
      computeDigest: (_a, text) => Array.from(crypto.createHash('sha256').update(text).digest(), (b) => (b > 127 ? b - 256 : b)),
    },
    UrlFetchApp: {
      fetch(url, opts) {
        const code = ctx._codes.shift() || 201;
        if (code === 'denied') throw new Error('You do not have permission to call UrlFetchApp.fetch');
        ctx._pushes.push({ url, headers: opts.headers, body: Buffer.from(opts.payload) });
        return { getResponseCode: () => code, getContentText: () => 'why' };
      },
    },
    _events: {}, _calendarCalls: 0, _pushes: [], _codes: [], _now: null, _alert: '',
    Classroom: fakeClassroom(() => ctx._classes, (id, part) => ctx._fail?.(id, part)), _classes: [], _fail: null,
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
  };
  ctx.Calendar = fakeCalendar(ctx);
  ctx.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [ctx._now ?? Date.now()])); } static now() { return ctx._now ?? Date.now(); } };
  vm.createContext(ctx);
  for (const f of ['core.js', 'remind.js', 'webPushLib.js', 'push.js', 'classroom.js', 'Code.js', ...files]) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
  ctx.post = (body) => {
    return JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text);
  };
  return Object.assign(ctx, { _props: props, _sheets: sheets, _cache: cache });
}
module.exports = { createContext };
