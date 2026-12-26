// What to remind her and her parents of, and when. Rules only, like core.js.

var MORNING = 10 * 60, EVENING_LIMIT = 20 * 60, BEFORE = 2 * 36e5, NIGHT_ENDS = 8 * 60, NIGHT_BEFORE = 22 * 60, EVENING = 18 * 60, DAY_END = 24 * 60 - 1;

/** What she set for an item. A post shown once for two keeps what she did to either. */
function setFor(state, prefix, item) {
  var ids = [item.id].concat(item.also || []);
  for (var i = 0; i < ids.length; i++) { var v = state[prefix + ids[i]]; if (v !== undefined && v !== null) return v; }
}

/** Classroom's items and the ones added by hand, without her old classes. */
function current(items, courses, state) {
  var old = {};
  courses.forEach(function (c) { var mine = state['course:' + c.id] || {}; old[c.id] = mine.old === undefined ? c.old : mine.old; });
  return items.concat(Object.keys(state).filter(function (k) { return k.indexOf('own:') === 0 && state[k]; }).map(function (k) { return Object.assign({}, state[k], { id: k }); }))
    .filter(function (i) { return !old[i.c]; });
}
/** An exam added by hand: something she goes to, not something she hands in. */
function sitting(i) { return i.id.indexOf('own:') === 0 && IS_EXAM.test(i.type); }
/** The end of the day stands for "the time isn't known". */
function dayOnly(t, local) { return t.sitting && local(t.due).min === DAY_END; }

/** Homework still to do in her current classes, with her own names and dates. */
function openTasks(items, courses, state) {
  return current(items, courses, state).map(function (i) {
    var edit = setFor(state, 'edit:', i) || {}, date = setFor(state, 'date:', i), due = i.due || null;
    // Her date stands until the teacher changes theirs.
    if (date && (date.was || null) === due) due = date.due || null;
    var done = setFor(state, 'done:', i);
    return { id: i.id, c: i.c, t: edit.t || i.t, kind: edit.kind || i.kind, due: due, done: done === undefined ? !!i.done : !!done, hide: !!edit.hide, sitting: sitting(i) };
  }).filter(function (i) { return i.kind === 'task' && !i.done && !i.hide; });
}

function clock(min) { var h = Math.floor(min / 60), m = min % 60; return (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM'); }
function dayName(day, today) {
  if (day === today) return 'Today';
  if (day === today + 1) return 'Tomorrow';
  var d = new Date(day * DAY);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
}

/** Today's cards of her exam plan that aren't finished: ["Cells (video, notes)"]. */
function planToday(state, courses, today) {
  var plan = state.plan;
  if (!plan || !plan.id) return [];
  return Object.keys(state).filter(function (k) { return k.indexOf('card:' + plan.id + ':') === 0 && state[k] && state[k].d === today; })
    .map(function (k) { return state[k]; }).sort(function (a, b) { return (a.n || 0) - (b.n || 0); })
    .map(function (c) {
      var left = (c.steps || []).filter(function (s) { return !state['step:' + c.key + ':' + s[0]]; });
      if (left.length && c.kind === 'own') return c.t;
      if (left.length && c.kind === 'paper') return courses.filter(function (x) { return x.id === c.c; }).map(function (x) { return (state['course:' + x.id] || {}).name || x.name; }).concat(c.t.toLowerCase()).join(' ');
      return left.length ? c.t + ' (' + left.map(function (s) { return s[1].charAt(0).toLowerCase() + s[1].slice(1); }).join(', ') + ')' : '';
    }).filter(Boolean);
}

var CHEERS = ['{F} says you’ve got this.', '{F} believes in you. Lock in!', 'Start with five minutes. {F} is cheering for you.', '{F} is proud of you. One thing at a time.'];
/** The 10 AM message, or null when there is nothing ahead worth a message. */
function overview(items, courses, state, now, local) {
  var today = local(now).day, tasks = openTasks(items, courses, state).filter(function (t) { return !t.sitting || t.due > now; }), study = planToday(state, courses, today);
  var ahead = tasks.filter(function (t) { return t.due && t.due > now; }).sort(function (a, b) { return a.due - b.due; });
  var nodate = tasks.filter(function (t) { return !t.due; }).length, past = tasks.length - ahead.length - nodate;
  if (!ahead.length && !study.length && !nodate) return null;
  var days = [], lines = study.length ? ['Study: ' + study.join(', ')] : [];
  ahead.forEach(function (t) {
    var at = local(t.due), last = days[days.length - 1];
    if (!last || last.day !== at.day) days.push(last = { day: at.day, list: [] });
    last.list.push(at.day === today && !dayOnly(t, local) ? t.t + ', ' + clock(at.min) : t.t);
  });
  days.slice(0, 7).forEach(function (d) { lines.push(dayName(d.day, today) + ': ' + d.list.join(d.day === today ? '; ' : ', ')); });
  var more = days.slice(7).reduce(function (a, d) { return a + d.list.length; }, 0);
  if (more) lines.push('and ' + more + ' more');
  var notes = [nodate ? nodate + (nodate === 1 ? ' has' : ' have') + ' no date' : '', past ? past + (past === 1 ? ' is past its date' : ' are past their date') : ''].filter(Boolean);
  if (notes.length) lines.push(notes.join(' · '));
  var cheer = state.me && state.me.from ? '\n' + CHEERS[today % CHEERS.length].replace('{F}', state.me.from) : '';
  return { title: 'Good morning' + (state.me && state.me.name ? ', ' + state.me.name : ''), body: clip(lines.join('\n'), 900) + cheer };
}
function isMorning(now, local) { var m = local(now).min; return m >= MORNING && m < EVENING_LIMIT; }

/** When to ring for a deadline: 2 hours before, but never between midnight and 8. */
function ringAt(due, local) {
  var at = due - BEFORE, min = local(at).min;
  return min < NIGHT_ENDS ? at - (min + 24 * 60 - NIGHT_BEFORE) * 6e4 : at;
}
/** The same for one thing. An exam without a time rings at 6 PM the day before. */
function ringFor(t, local) { return dayOnly(t, local) ? t.due - (DAY_END - EVENING) * 6e4 - DAY : ringAt(t.due, local); }
/** Things due at the same moment ring once, together. */
function together(tasks, local) {
  var by = {};
  tasks.forEach(function (t) { var k = ringFor(t, local) + ' ' + t.due; (by[k] = by[k] || []).push(t); });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a[0].due - b[0].due || ringFor(a[0], local) - ringFor(b[0], local); });
}

/** Deadlines to ring for now. sent: { "id@due": 1 } for the ones already rung. */
function dueNotices(items, courses, state, now, local, sent) {
  return together(openTasks(items, courses, state).filter(function (t) { return rings(t, now, local, sent); }), local).map(function (list) {
    return { keys: list.map(keyOf), title: dueTitle(list, local(now).day, local), body: list.length === 1 ? 'Tap to open it.' : names(list) };
  });
}
function keyOf(t) { return t.id + '@' + t.due; }
function rings(t, now, local, sent) { return !!t.due && t.due > now && now >= ringFor(t, local) && !sent[keyOf(t)]; }
function names(list) { return list.map(function (t) { return t.t; }).join(', '); }
/** "Hw 5 is due at 11:59 PM", "Science exam is at 10:00 AM", for things due at the same time, as read on `today`. */
function dueTitle(list, today, local) {
  var at = local(list[0].due), day = dayName(at.day, today).toLowerCase(), when = (at.day === today ? '' : day + ' ') + 'at ' + clock(at.min);
  if (dayOnly(list[0], local)) return (list.length === 1 ? list[0].t + ' is ' : list.length + ' exams are ') + day;
  return list.length === 1 ? list[0].t + (list[0].sitting ? ' is ' : ' is due ') + when : list.length + ' things are due ' + when;
}

/** The loud alarms still ahead, one for each moment something is due: what her calendar should hold. */
function alarmsAhead(items, courses, state, now, local) {
  return together(openTasks(items, courses, state).filter(function (t) { return t.due && ringFor(t, local) > now; }), local).slice(0, 50).map(function (list) {
    var at = ringFor(list[0], local);
    return { at: at, title: clip(dueTitle(list, local(at).day, local), 200), body: names(list) };
  });
}

// ---- her parents ----

/**
 * What parents follow. Classroom's word comes first: homework she hid, moved or gave a later date is still here, with the
 * teacher's date, and only Classroom says it was handed in. (frontend/src/model.ts does the same for their screen.)
 */
function followed(items, courses, state) {
  return current(items, courses, state).filter(function (i) { return i.kind === 'task'; }).map(function (i) {
    var own = i.id.indexOf('own:') === 0, date = setFor(state, 'date:', i), due = i.due || null;
    if (date && (own ? (date.was || null) === due : !due)) due = date.due || null;
    return { id: i.id, t: (setFor(state, 'edit:', i) || {}).t || i.t, due: due, exam: IS_EXAM.test(i.type), sitting: sitting(i), own: own, handed: !own && !!i.done, ticked: !!setFor(state, 'done:', i) };
  });
}
/** Work added by hand has nowhere to be handed in, so there her tick is enough. */
function unsettled(t) { return !t.handed && !(t.own && t.ticked); }

/** 6 PM: what is due tomorrow and wasn't told yet, so something posted at 8 still arrives. null when there is nothing. */
function parentEvening(items, courses, state, now, local, sent) {
  var here = local(now), key = function (t) { return 'e:' + keyOf(t); };
  if (here.min < EVENING || here.min >= NIGHT_BEFORE) return null;
  var open = followed(items, courses, state).filter(function (t) { return t.due > now && unsettled(t); }).sort(function (a, b) { return a.due - b.due; });
  var fresh = open.filter(function (t) { return local(t.due).day === here.day + 1 && !sent[key(t)]; }), tonight = open.filter(function (t) { return local(t.due).day === here.day && !t.sitting; });
  if (!fresh.length) return null;
  var exams = fresh.filter(function (t) { return t.exam; }), work = fresh.filter(function (t) { return !t.exam; });
  var lines = exams.map(function (t) { return t.t + (dayOnly(t, local) ? '' : ', ' + clock(local(t.due).min)); });
  if (work.length) lines.push((exams.length ? 'Also due tomorrow: ' : '') + names(work));
  if (tonight.length) lines.push('Still open tonight: ' + names(tonight));
  return { keys: fresh.map(key), title: exams.length > 1 ? exams.length + ' exams tomorrow' : exams.length ? 'Exam tomorrow' : 'Due tomorrow', body: clip(lines.join('\n'), 900) };
}

/** 2 hours before: exams, and homework that isn't handed in. */
function parentDue(items, courses, state, now, local, sent) {
  var who = (state.me && state.me.name) || 'She';
  return together(followed(items, courses, state).filter(function (t) { return unsettled(t) && rings(t, now, local, sent) && !dayOnly(t, local); }), local).map(function (list) {
    var t = list[0], work = list.filter(function (x) { return !x.sitting; });
    var body = list.length > 1 ? names(list.filter(function (x) { return x.sitting; })) + (work.length < list.length && work.length ? '\n' : '') + (work.length ? 'Not handed in yet: ' + names(work) : '')
      : t.sitting ? 'Added by hand, not on Classroom.' : t.own ? who + ' hasn’t ticked it yet.' : t.ticked ? who + ' says it’s done, but it isn’t handed in.' : who + ' hasn’t handed it in yet.';
    return { keys: list.map(keyOf), title: dueTitle(list, local(now).day, local), body: body };
  });
}
