// Reads Google Classroom (view only) into the Courses and Items tabs. Never touches State, which is hers.

/** Every page of a list. */
function all_(fetchPage, key) {
  var out = [], token;
  do {
    var page = fetchPage(token) || {};
    out = out.concat(page[key] || []);
    token = page.nextPageToken;
  } while (token);
  return out;
}

function readCourse_(id) {
  var C = Classroom.Courses;
  return {
    topics: all_(function (t) { return C.Topics.list(id, { pageToken: t }); }, 'topic'),
    work: all_(function (t) { return C.CourseWork.list(id, { pageToken: t }); }, 'courseWork'),
    materials: all_(function (t) { return C.CourseWorkMaterials.list(id, { pageToken: t }); }, 'courseWorkMaterial'),
    announcements: all_(function (t) { return C.Announcements.list(id, { pageToken: t }); }, 'announcements'),
    submissions: all_(function (t) { return C.CourseWork.StudentSubmissions.list(id, '-', { userId: 'me', pageToken: t }); }, 'studentSubmissions')
  };
}

/**
 * One sync. A class changes only after all of it was read, so a Google error can't empty the app.
 * Returns false when any part failed; the rest is still saved.
 */
function readClassroom_() {
  var cache = CacheService.getScriptCache(), props = PropertiesService.getScriptProperties(), now = Date.now();
  if (cache.get('reading')) return false; // one at a time
  cache.put('reading', '1', 60); // also the shortest gap between two reads
  var had = copy_(), courses = {}, items = {}, ok = true;
  had.courses.forEach(function (c) { courses[c.id] = c; items[c.id] = []; });
  had.items.forEach(function (i) { if (items[i.c]) items[i.c].push(i); });
  try {
    var live = all_(function (t) { return Classroom.Courses.list({ studentId: 'me', courseStates: ['ACTIVE'], pageToken: t }); }, 'courses'), seen = {};
    if (!live.length && had.courses.length) throw new Error('Classroom listed no classes');
    live.forEach(function (c) {
      seen[c.id] = 1;
      var before = courses[c.id];
      if (before && before.old && !before.gone && now - before.read < 23 * HOUR) return; // old classes: once a day
      try {
        var sorted = sortCourse(c, readCourse_(c.id), local_);
        sorted.course.old = isOld(sorted.course.at, now); sorted.course.read = now;
        courses[c.id] = sorted.course; items[c.id] = sorted.items;
      } catch (e) { ok = false; console.error('Class not read: ' + (e && e.message)); }
    });
    // Archived, or she left it: keep what was there, as an old class.
    Object.keys(courses).forEach(function (id) { if (!seen[id] && !courses[id].gone) courses[id] = Object.assign({}, courses[id], { old: true, gone: true }); });
  } catch (e) { ok = false; console.error('Classroom not read: ' + (e && e.message)); }
  saveCopy_(Object.keys(courses).map(function (id) { return courses[id]; }), Object.keys(items).reduce(function (a, id) { return a.concat(items[id]); }, []));
  props.setProperty('TRIED', String(now));
  if (ok) props.setProperty('SYNCED', String(now));
  return ok;
}

/** The last good copy: { courses, items }. */
function copy_() {
  return { courses: rows_('Courses', 2).map(function (r) { return JSON.parse(r[1]); }), items: rows_('Items', 2).map(function (r) { return JSON.parse(r[1]); }) };
}

function saveCopy_(courses, items) {
  var pack = function (list) { return list.map(function (x) { return ["'" + x.id, "'" + JSON.stringify(x)]; }); };
  // `read` changes every time; the app needs a new copy only when something it shows did.
  var version = sha256_(JSON.stringify([courses.map(function (c) { return Object.assign({}, c, { read: 0 }); }), items])).slice(0, 16);
  withLock_(function () {
    writeRows_('Courses', pack(courses));
    if (PropertiesService.getScriptProperties().getProperty('VERSION') === version) return;
    writeRows_('Items', pack(items));
    PropertiesService.getScriptProperties().setProperty('VERSION', version);
  });
}
