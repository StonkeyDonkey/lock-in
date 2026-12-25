/**
 * Lock-in: Apps Script web app, attached to one private Google Sheet and able to open only that sheet.
 * Rules live in core.js and remind.js; reading Classroom in classroom.js; notifications in push.js.
 * First time: open the sheet and choose Lock-in > Turn on, then Lock-in > New private link.
 */
var APP_URL = 'https://stonkeydonkey.github.io/lock-in/'; // the app's address

function doGet() { return json_({ ok: true, data: 'Lock-in is running' }); }

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return json_({ ok: true, data: route_(req) });
  } catch (err) {
    if (!err || !err.code) console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, error: err && err.code ? err.code : 'server_error' });
  }
}

function route_(req) {
  var hash = PropertiesService.getScriptProperties().getProperty('KEY_HASH');
  if (!hash || !req || typeof req.key !== 'string' || !safeEqual(sha256_(req.key), hash)) throw apiErr('signed_out');
  switch (req.action) {
    case 'sync': return sync_(req);
    case 'refresh': readClassroom_(); return sync_(req);
    case 'notify': return { key: pushKeys_().pub };
    case 'notifyOn': return notifyOn_(req.sub);
    case 'notifyOff': return notifyOff_(String(req.endpoint));
    case 'notifyTest': return sendPush_('Lock-in', 'Reminders work on this device.');
    default: throw apiErr('unknown_action');
  }
}

/**
 * Saves this device's changes, then returns every change it hasn't seen (seq > after), plus what won for each
 * key it just sent. The class copy goes along only when it differs from the one the device has.
 */
function sync_(req) {
  var now = Date.now(), changes = checkChanges(req.changes || [], now), after = Number(req.after) || 0, sent = {}, rows;
  changes.forEach(function (c) { sent[c.key] = 1; });
  if (changes.length) rows = withLock_(function () { return saveChanges_(changes); });
  else rows = rows_('State', 4);
  var last = 0, out = { rows: [], now: now };
  rows.forEach(function (r) {
    var seq = Number(r[3]);
    last = Math.max(last, seq);
    if (seq > after || sent[r[0]]) out.rows.push([r[0], Number(r[1]), JSON.parse(r[2])]);
  });
  // A device that has seen more than there is (the sheet was put back to an older version) gets everything again.
  if (after > last) out.rows = rows.map(function (r) { return [r[0], Number(r[1]), JSON.parse(r[2])]; });
  out.last = last;
  var props = PropertiesService.getScriptProperties(), version = props.getProperty('VERSION') || '';
  out.synced = Number(props.getProperty('SYNCED')) || 0;
  if (version !== req.version) { var copy = withLock_(copy_); out.courses = copy.courses; out.items = copy.items; version = props.getProperty('VERSION') || ''; }
  out.version = version;
  return out;
}

/** One row per key: key, time, value, seq. seq grows with every saved change, so a device can ask for "the rest". */
function saveChanges_(changes) {
  var rows = rows_('State', 4), at = {}, seq = 0, old = rows.length;
  rows.forEach(function (r, i) { at[r[0]] = i; seq = Math.max(seq, Number(r[3])); });
  var changed = {};
  changes.forEach(function (c) {
    var i = at[c.key], r = rows[i];
    if (r && !isNewer(c.t, c.json, Number(r[1]), r[2])) return;
    if (i === undefined) i = at[c.key] = rows.length;
    rows[i] = [c.key, c.t, c.json, ++seq]; changed[i] = 1;
  });
  var sheet = sheet_('State'), cells = function (r) { return ["'" + r[0], r[1], "'" + r[2], r[3]]; };
  var again = Object.keys(changed).map(Number).filter(function (i) { return i < old; });
  if (again.length > 20) sheet.getRange(2, 1, old, 4).setValues(rows.slice(0, old).map(cells)); // a new exam plan: one write instead of hundreds
  else again.forEach(function (i) { sheet.getRange(i + 2, 1, 1, 4).setValues([cells(rows[i])]); });
  if (rows.length > old) sheet.getRange(old + 2, 1, rows.length - old, 4).setValues(rows.slice(old).map(cells));
  return rows;
}

function state_() {
  var out = {};
  rows_('State', 4).forEach(function (r) { out[r[0]] = JSON.parse(r[2]); });
  return out;
}

/** Runs by itself every 5 minutes (see turnOn). Google runs the newest pushed code here, not the released version. */
function tick() {
  var props = PropertiesService.getScriptProperties(), now = Date.now();
  if (now - (Number(props.getProperty('TRIED')) || 0) > 14 * 6e4) readClassroom_();
  try { alarms_(now); } catch (e) { console.error('Alarms: ' + (e && e.message)); } // tried again in 5 minutes
  remind_(now);
}

/**
 * Keeps her "Lock-in alarms" calendar equal to what is ahead. Google Calendar has no real alarm, so its app sounds three
 * times: 10 and 5 minutes before an event, and when it starts. Ticking the homework in between stops the rest.
 * Only events marked as ours are touched. Deleting the calendar turns this off, and Lock-in > Turn on makes it again.
 */
function alarms_(now) {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('ALARM_CALENDAR');
  if (!id) return;
  var copy = copy_(), ahead = alarmsAhead(copy.items, copy.courses, state_(), now, local_), sign = sha256_(JSON.stringify(ahead)), missing = {}, there;
  if (props.getProperty('ALARMS') === sign) return;
  ahead.forEach(function (a) { missing[a.at + ' ' + a.title] = a; });
  try { there = Calendar.Events.list(id, { timeMin: new Date(now).toISOString(), privateExtendedProperty: 'lockin=1', singleEvents: true, maxResults: 250 }).items || []; } catch (e) {
    if (/not ?found/i.test(e && e.message)) props.deleteProperty('ALARM_CALENDAR');
    throw e;
  }
  there.forEach(function (e) {
    var at = Date.parse(e.start.dateTime), key = at + ' ' + e.summary;
    if (missing[key]) delete missing[key];
    else if (at > now) Calendar.Events.remove(id, e.id); // one that is ringing now is left alone
  });
  Object.keys(missing).forEach(function (key) {
    var a = missing[key], time = function (ms) { return { dateTime: new Date(ms).toISOString() }; };
    Calendar.Events.insert({ summary: a.title, description: a.body + '\n' + APP_URL + '#todo', start: time(a.at), end: time(a.at + 15 * 6e4), reminders: { useDefault: false, overrides: [10, 5, 0].map(function (m) { return { method: 'popup', minutes: m }; }) }, extendedProperties: { private: { lockin: '1' } } }, id);
  });
  props.setProperty('ALARMS', sign);
}

function remind_(now) {
  if (!pushSubs_().length) return;
  var props = PropertiesService.getScriptProperties(), copy = copy_(), state = state_();
  var today = String(local_(now).day);
  if (isMorning(now, local_) && props.getProperty('MORNING') !== today) {
    var o = overview(copy.items, copy.courses, state, now, local_);
    if (!o || sendPush_(o.title, o.body, 'todo').sent) props.setProperty('MORNING', today);
  }
  var sent = JSON.parse(props.getProperty('RUNG') || '{}');
  Object.keys(sent).forEach(function (k) { if (Number(k.split('@').pop()) < now) delete sent[k]; });
  dueNotices(copy.items, copy.courses, state, now, local_, sent).forEach(function (n) {
    if (!sendPush_(n.title, n.body, 'todo').sent) return; // tried again in 5 minutes
    n.keys.forEach(function (k) { sent[k] = 1; });
    props.setProperty('RUNG', JSON.stringify(sent));
  });
  var synced = Number(props.getProperty('SYNCED')) || 0;
  if (synced && now - synced > DAY && props.getProperty('STALE') !== String(synced) &&
    sendPush_('Your classes stopped updating', 'Nothing new has come from Google Classroom for a day. Please tell whoever looks after this app.').sent) props.setProperty('STALE', String(synced));
}

// ---- small helpers ----

/** Cairo time, summer time included. */
function local_(ms) {
  var p = Utilities.formatDate(new Date(ms), 'Africa/Cairo', 'yyyy-MM-dd-HH-mm').split('-').map(Number);
  return { day: Date.UTC(p[0], p[1] - 1, p[2]) / 864e5, min: p[3] * 60 + p[4] };
}

function sheet_(name) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw apiErr('not_configured');
  return sheet;
}
function rows_(name, width) {
  var sheet = sheet_(name), n = sheet.getLastRow() - 1;
  return n > 0 ? sheet.getRange(2, 1, n, width).getValues() : [];
}
/** Replaces everything under the heading. */
function writeRows_(name, rows) {
  var sheet = sheet_(name), had = sheet.getLastRow() - 1;
  if (rows.length) sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  if (had > rows.length) sheet.getRange(rows.length + 2, 1, had - rows.length, 2).clearContent();
}
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function sha256_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

// ---- setting up, from the sheet's own menu ----

/** Adds whatever tabs are missing. Safe to run again. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), tabs = { State: ['key', 'time', 'value', 'seq'], Courses: ['id', 'class'], Items: ['id', 'item'] };
  Object.keys(tabs).forEach(function (name) {
    if (ss.getSheetByName(name)) return;
    var sheet = ss.insertSheet(name);
    sheet.appendRow(tabs[name]);
    sheet.setFrozenRows(1);
  });
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Lock-in').addItem('Turn on', 'turnOn').addItem('New private link', 'newLink').addToUi();
}

/** The first click makes Google ask for permission. Then it reads Classroom, starts the timer and makes the alarm calendar. */
function turnOn() {
  setup();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
  var ok = readClassroom_(), props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ALARM_CALENDAR')) props.setProperty('ALARM_CALENDAR', Calendar.Calendars.insert({ summary: 'Lock-in alarms', timeZone: 'Africa/Cairo' }).id);
  props.deleteProperty('ALARMS');
  alarms_(Date.now());
  SpreadsheetApp.getUi().alert(ok ? 'Lock-in is on. It read ' + copy_().courses.length + ' classes and will keep them up to date.' : 'Lock-in is on, but not every class could be read. It tries again every 15 minutes.');
}

/** Only a hash of the key is kept, so the link is shown once. The old link stops working. */
function newLink() {
  var key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('KEY_HASH', sha256_(key));
  SpreadsheetApp.getUi().alert('Open this link once on each device. Any older link has stopped working.\n\n' + APP_URL + '#key=' + key);
}
