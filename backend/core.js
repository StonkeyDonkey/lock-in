// Rules only: no Google services here, so every function also runs in Node (see tests/).
// Times are ms. `local(ms)` gives Cairo time as { day: whole days since 1970, min: minutes since midnight }.

var HOUR = 36e5, DAY = 864e5, OLD_AFTER = 90 * DAY;

/** Only web addresses: anything else in a post is dropped, so a link can never run code. */
function safeUrl(u) { u = String(u || '').trim(); return /^https?:\/\/[^\s"<>]+$/i.test(u) ? u : ''; }

var SUBJECTS = [
  ['Biology', /\bbio(log(y|ical))?\b/i], ['Chemistry', /\bchem(istry|ical)?\b/i], ['Physics', /\bphy(s|sics)?\b/i],
];
var OTHER_SUBJECTS = [['English', /\b(english|esl|efl|ielts)\b/i], ['Maths', /\bmath(s|ematics)?\b/i], ['ICT', /\bict\b|computer/i], ['Business', /\bbusiness\b/i], ['Economics', /\becon(omics)?\b/i]];
/** The one subject a text names, or '' when it names none or several. */
function subjectOf(text) {
  var hit = SUBJECTS.filter(function (s) { return s[1].test(String(text || '').replace(/_/g, ' ')); });
  return hit.length === 1 ? hit[0][0] : '';
}
function levelOf(name) { return /\ba[\s-]?levels?\b/i.test(name) || /\b(AS|A2|IAL)\b/.test(name) ? 'A-level' : 'IGCSE'; }
function isOld(at, now) { return at > 0 && now - at > OLD_AFTER; }

/** A due date in Classroom is UTC. With no time it means the end of that day in Cairo. */
function dueOf(work, local) {
  var d = work.dueDate;
  if (!d || !d.year || !d.month || !d.day) return null;
  if (work.dueTime) return Date.UTC(d.year, d.month - 1, d.day, work.dueTime.hours || 0, work.dueTime.minutes || 0);
  var end = Date.UTC(d.year, d.month - 1, d.day, 23, 59), there = local(end);
  return end - (there.day * DAY + there.min * 6e4 - end);
}

var QUESTION = /past\s*papers?|classified|\bmocks?\b|\bquiz(zes)?\b|revision\s*sheet|worksheet|mark\s*scheme|\bms\b|\bqp\b/i;
var ANSWER = /mark\s*scheme|\bms\b|\banswers?\b|\bmodel answer/i;
// A test she sits, not homework that talks about one ("Past exam questions", "Tests for ions").
var EXAM = /\b(exams?|mocks?)\b|\btest\s*\d*\s*$/i, ABOUT_EXAM = /\b(past|practi[cs]e|revis\w*|questions?|papers?|answers?|corrections?|hw|home\s*work)\b/i;
var IS_EXAM = /^(Exam|Quiz)$/; // the types that count as one
var VIDEO_FILE = /\.(mp4|mov|m4v|mkv|avi|webm)$/i;
var words = function (t) { return String(t || '').replace(/[_-]+/g, ' '); };
var noExt = function (t) { return String(t || '').replace(/\.(pdf|docx?|pptx?|jpe?g|png|heic|mp4|mov|m4v|mkv|avi|webm)$/i, '').trim(); };
var clip = function (t, n) { t = String(t || '').trim(); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };

/** What is attached to a post, plus the links written in its text. [{key, t, url, dl, via}] */
function filesOf(post) {
  var out = [];
  var add = function (f) { f.url = safeUrl(f.url); if (f.url && !out.some(function (x) { return x.key === f.key; })) out.push(f); };
  (post.materials || []).forEach(function (m) {
    var d = m.driveFile && (m.driveFile.driveFile || m.driveFile), y = m.youtubeVideo, l = m.link, form = m.form;
    if (d && d.id) {
      var kind = (/docs\.google\.com\/(document|presentation|spreadsheets)/.exec(d.alternateLink || '') || [])[1];
      add({ key: d.id, t: d.title || '', url: d.alternateLink || 'https://drive.google.com/file/d/' + d.id + '/view', via: VIDEO_FILE.test(d.title || '') ? 'video' : 'file',
        dl: kind === 'presentation' ? 'https://docs.google.com/presentation/d/' + d.id + '/export/pdf' : kind ? 'https://docs.google.com/' + kind + '/d/' + d.id + '/export?format=pdf' : 'https://drive.google.com/uc?export=download&id=' + d.id });
    } else if (y && y.id) add({ key: y.id, t: y.title || '', url: y.alternateLink || 'https://www.youtube.com/watch?v=' + y.id, via: 'youtube' });
    else if (l && l.url) add(linkFile(l.url, l.title));
    else if (form && form.formUrl) add({ key: shortKey(form.formUrl), t: form.title || 'Form', url: form.formUrl, via: 'form' });
  });
  (String(post.description || post.text || '').match(/https?:\/\/[^\s"<>]+/g) || []).forEach(function (u) { add(linkFile(u.replace(/[).,;]+$/, ''), '')); });
  return out;
}
/** A short, steady name for a link: links can be too long to be part of a key. */
function shortKey(text) {
  var a = 0x811c9dc5, b = 0x1000193;
  for (var i = 0; i < text.length; i++) { a = Math.imul(a ^ text.charCodeAt(i), 0x01000193); b = Math.imul(b + text.charCodeAt(i), 0x5bd1e995) ^ (b >>> 13); }
  return 'l' + (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
function linkFile(url, title) {
  var via = /\bzoom\.us\/(rec|recording)\b/i.test(url) ? 'zoom' : /\bzoom\.us\/|meet\.google\.com\/|teams\.microsoft\.com\//i.test(url) ? 'live' : /youtu\.be\/|youtube\.com\//i.test(url) ? 'youtube' : 'link';
  return { key: shortKey(url), t: title && title !== url ? title : '', url: url, via: via };
}

/** Which section one file of a post belongs to. The first rule that fits wins. */
function kindOf(file, post) {
  if (file.via === 'live') return 'news'; // an invitation to a class, with its message
  if (/^(video|youtube|zoom)$/.test(file.via)) return 'rec';
  if (file.via === 'form' || QUESTION.test(words(file.t)) || QUESTION.test(words(post.title))) return 'q';
  return 'note';
}

/**
 * One class, sorted. raw: { topics, work, materials, announcements, submissions }, as Classroom gives them.
 */
function sortCourse(course, raw, local) {
  var topics = {}, handed = {};
  (raw.topics || []).forEach(function (t) { topics[t.topicId] = t.name; });
  (raw.submissions || []).forEach(function (s) { handed[s.courseWorkId] = s.state; });
  var posts = [].concat(
    (raw.work || []).map(function (p) { return { type: 'task', p: p }; }),
    (raw.materials || []).map(function (p) { return { type: 'post', p: p }; }),
    (raw.announcements || []).map(function (p) { return { type: 'post', p: Object.assign({}, p, { title: clip(String(p.text || '').split('\n')[0], 80), description: p.text }) }; })
  );
  posts.forEach(function (x) {
    x.files = filesOf(x.p); x.at = Date.parse(x.p.creationTime) || 0; x.topic = topics[x.p.topicId] || '';
    x.s = subjectOf(x.topic) || subjectOf(x.p.title) || subjectOf(x.files.map(function (f) { return f.t; }).join(' '));
  });
  var subjects = subjectsFor(course.name, posts);
  posts.forEach(function (x) { x.s = subjects.length === 1 ? subjects[0] : x.s || (subjects.length ? 'General' : ''); });

  var items = [];
  posts.forEach(function (x) {
    var p = x.p, base = { c: course.id, s: x.s, at: x.at, post: safeUrl(p.alternateLink) };
    if (p.description) base.text = clip(p.description, 1500);
    var item = function (more) { items.push(Object.assign({}, base, more)); };
    if (x.type === 'task') {
      var words_ = words(p.title), task = { id: 'w:' + p.id, kind: 'task', t: clip(p.title, 200) || 'Homework', due: dueOf(p, local), done: /^(TURNED_IN|RETURNED)$/.test(handed[p.id]), back: handed[p.id] === 'RETURNED' || undefined, // a teacher can return work that never came
        type: /\b(cw|class\s*work)\b/i.test(words_) || /class\s*work/i.test(x.topic) ? 'Classwork' : /\bquiz\b/i.test(words_) ? 'Quiz' : EXAM.test(words_) && !ABOUT_EXAM.test(words_) ? 'Exam' : 'Homework',
        files: x.files.map(function (f) { return { id: 'w:' + p.id + ':' + f.key, t: noExt(f.t) || (f.via === 'live' ? 'Live class' : 'Link'), file: f.dl ? f.t : undefined, url: f.url, dl: f.dl, via: f.via, a: ANSWER.test(words(f.t)) }; }) };
      return item(task);
    }
    if (!x.files.length) {
      var rec = /record/i.test(p.title || '') || (/record/i.test(x.topic) && p.title);
      if (!rec && !p.title && !p.description) return; // an empty post says nothing
      return item({ id: 'm:' + p.id, kind: rec ? 'rec' : 'news', t: clip(p.title, 200) || 'Post', via: rec ? 'none' : undefined });
    }
    var groups = {};
    x.files.forEach(function (f) { var k = kindOf(f, p); (groups[k] = groups[k] || []).push(f); });
    Object.keys(groups).forEach(function (k) {
      groups[k].forEach(function (f, i) {
        var own = noExt(f.t), plain = !own || /^(img|image|scan|doc|document|untitled|screenshot|video|vid|whatsapp|\d)[\s\w.-]*$/i.test(own);
        var title = p.title ? (groups[k].length === 1 ? p.title : plain ? p.title + ', part ' + (i + 1) : own) : own || 'Post';
        item({ id: 'm:' + p.id + ':' + f.key, kind: k, t: clip(noExt(title), 200), file: f.dl ? f.t : undefined, url: f.url, dl: f.dl, via: f.via });
      });
    });
  });
  var newest = posts.reduce(function (a, x) { return Math.max(a, x.at); }, 0); // 0: nothing posted yet, so not old either
  return { course: { id: course.id, name: course.name, level: levelOf(course.name), subjects: subjects, at: newest, url: safeUrl(course.alternateLink) }, items: onlyOnce(items) };
}

/** The subjects of a class. Fills in the posts a teacher left unlabelled, when that teacher clearly has one subject. */
function subjectsFor(name, posts) {
  var named = subjectOf(name);
  if (named) return [named];
  var by = {}, found = {};
  posts.forEach(function (x) { if (x.s) { found[x.s] = 1; var t = by[x.p.creatorUserId] = by[x.p.creatorUserId] || {}; t[x.s] = (t[x.s] || 0) + 1; } });
  posts.forEach(function (x) {
    var t = by[x.p.creatorUserId];
    if (x.s || !t || !x.p.creatorUserId) return;
    var all = 0, best = '';
    Object.keys(t).forEach(function (s) { all += t[s]; if (!best || t[s] > t[best]) best = s; });
    if (t[best] >= 3 && t[best] / all >= 0.8) x.s = best;
  });
  var list = SUBJECTS.map(function (s) { return s[0]; }).filter(function (s) { return found[s]; });
  if (list.length) return list;
  var other = OTHER_SUBJECTS.filter(function (s) { return s[1].test(name); });
  return other.length ? [other[0][0]] : [];
}

/** The same homework or file posted twice within a day is shown once: homework with a date stays, and `also` remembers the other. */
function onlyOnce(items) {
  var out = [], seen = {};
  items.slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (i) {
    if (i.kind !== 'task') {
      var file = i.kind + ':' + i.id.split(':')[2], had = seen[file];
      if (i.kind === 'news' || !i.url || !had || i.at - had.at > DAY) { seen[file] = i; return out.push(i); }
      had.also = (had.also || []).concat(i.id);
      return;
    }
    var key = i.files.length ? i.files.map(function (f) { return f.url; }).sort().join() : i.t.toLowerCase().replace(/\W+/g, ' ').trim();
    var first = seen[key];
    if (!first || i.at - first.at > DAY || (first.due && i.due && first.due !== i.due)) { seen[key] = i; return out.push(i); }
    var keep = !first.due && i.due ? i : first, drop = keep === i ? first : i;
    keep.also = [].concat(keep.also || [], drop.id, drop.also || []); keep.back = keep.done && drop.done ? keep.back && drop.back : keep.back || drop.back; keep.done = keep.done || drop.done;
    out[out.indexOf(first)] = keep; seen[key] = keep;
  });
  return out;
}

/** The newest value of a key wins; at the same moment, the larger one, so every device agrees. */
function isNewer(t, json, oldT, oldJson) { return t > oldT || (t === oldT && json > oldJson); }

function apiErr(code) { var e = new Error(code); e.code = code; return e; }
/** Compares every character, so the time taken says nothing about where two texts differ. */
function safeEqual(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}

var STATE_KEY = /^(me|plan|(done|known|hard|date|edit|own|mine|course|topic|card|step):[^\s].{0,400})$/;
/** Her changes from a device: [[key, time, value]]. Anything odd stops the whole batch, before a row is written. */
function checkChanges(list, now) {
  if (!Array.isArray(list) || list.length > 500) throw apiErr('bad_input');
  return list.map(function (c) {
    var json = Array.isArray(c) && c.length === 3 ? JSON.stringify(c[2]) : undefined;
    if (json === undefined || typeof c[0] !== 'string' || !STATE_KEY.test(c[0]) || typeof c[1] !== 'number' || !(c[1] > 0) || json.length > 20000) throw apiErr('bad_input');
    return { key: c[0], t: Math.min(Math.floor(c[1]), now), json: json }; // a clock that runs ahead must not win for days
  });
}

/** All a parent link may change: an exam from the exam form (AddExam.tsx), so Undo can always put it back. `before` is what the key holds now, as text. */
function parentMay(key, json, before) {
  var exam = function (v) { return !!v && v.kind === 'task' && v.type === 'Exam'; }, was = before === undefined ? null : JSON.parse(before), is = JSON.parse(json);
  if (key.indexOf('own:') !== 0 || (was !== null && !exam(was))) return false;
  return is === null || (exam(is) && Object.keys(is).every(function (k) { return /^(c|kind|type|t|s|at|due)$/.test(k); }) &&
    [is.c, is.t, is.s].every(function (x) { return typeof x === 'string' && x.length <= 200; }) && typeof is.at === 'number' && typeof is.due === 'number');
}
