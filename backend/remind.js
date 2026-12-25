// What to remind her of, and when. Rules only, like core.js.

var MORNING = 10 * 60, EVENING_LIMIT = 20 * 60, BEFORE = 2 * 36e5, NIGHT_ENDS = 8 * 60, NIGHT_BEFORE = 22 * 60;

/** What she set for an item. A post shown once for two keeps what she did to either. */
function setFor(state, prefix, item) {
  var ids = [item.id].concat(item.also || []);
  for (var i = 0; i < ids.length; i++) { var v = state[prefix + ids[i]]; if (v !== undefined && v !== null) return v; }
}

/** Homework still to do in her current classes, with her own names and dates. */
function openTasks(items, courses, state) {
  var old = {};
  courses.forEach(function (c) { var mine = state['course:' + c.id] || {}; old[c.id] = mine.old === undefined ? c.old : mine.old; });
  var own = Object.keys(state).filter(function (k) { return k.indexOf('own:') === 0 && state[k]; }).map(function (k) { return Object.assign({}, state[k], { id: k }); });
  return items.concat(own).map(function (i) {
    var edit = setFor(state, 'edit:', i) || {}, date = setFor(state, 'date:', i), due = i.due || null;
    // Her date stands until the teacher changes theirs.
    if (date && (date.was || null) === due) due = date.due || null;
    var done = setFor(state, 'done:', i);
    return { id: i.id, c: i.c, t: edit.t || i.t, kind: edit.kind || i.kind, due: due, done: done === undefined ? !!i.done : !!done, hide: !!edit.hide || !!old[i.c] };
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
  var today = local(now).day, tasks = openTasks(items, courses, state), study = planToday(state, courses, today);
  var ahead = tasks.filter(function (t) { return t.due && t.due > now; }).sort(function (a, b) { return a.due - b.due; });
  var nodate = tasks.filter(function (t) { return !t.due; }).length, past = tasks.length - ahead.length - nodate;
  if (!ahead.length && !study.length && !nodate) return null;
  var days = [], lines = study.length ? ['Study: ' + study.join(', ')] : [];
  ahead.forEach(function (t) {
    var at = local(t.due), last = days[days.length - 1];
    if (!last || last.day !== at.day) days.push(last = { day: at.day, list: [] });
    last.list.push(at.day === today ? t.t + ', ' + clock(at.min) : t.t);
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

/** Deadlines to ring for now. sent: { "id@due": 1 } for the ones already rung. */
function dueNotices(items, courses, state, now, local, sent) {
  var by = {}, today = local(now).day;
  openTasks(items, courses, state).forEach(function (t) {
    if (!t.due || t.due <= now || now < ringAt(t.due, local) || sent[t.id + '@' + t.due]) return;
    (by[t.due] = by[t.due] || []).push(t);
  });
  return Object.keys(by).sort().map(function (due) {
    var list = by[due];
    return { keys: list.map(function (t) { return t.id + '@' + t.due; }), title: dueTitle(list, today, local), body: list.length === 1 ? 'Tap to open it.' : names(list) };
  });
}
function names(list) { return list.map(function (t) { return t.t; }).join(', '); }
/** "Hw 5 is due at 11:59 PM", for things due at the same time, as read on `today`. */
function dueTitle(list, today, local) {
  var at = local(list[0].due), when = (at.day === today ? '' : dayName(at.day, today).toLowerCase() + ' ') + 'at ' + clock(at.min);
  return list.length === 1 ? list[0].t + ' is due ' + when : list.length + ' things are due ' + when;
}

/** The loud alarms still ahead, one for each moment something is due: what her alarm calendar should hold. */
function alarmsAhead(items, courses, state, now, local) {
  var by = {};
  openTasks(items, courses, state).forEach(function (t) { if (t.due && ringAt(t.due, local) > now) (by[t.due] = by[t.due] || []).push(t); });
  return Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).slice(0, 50).map(function (due) {
    var at = ringAt(due, local);
    return { at: at, title: clip(dueTitle(by[due], local(at).day, local), 200), body: names(by[due]) };
  });
}
