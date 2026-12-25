import { useMemo, useState } from 'react'

import AddSheet from '../components/AddSheet'
import Cheer from '../components/Cheer'
import { saveCourse } from '../components/CourseSettings'
import Icon from '../components/Icon'
import { Chev, Choice, FindVideo, List, Tick, today } from '../components/Rows'
import { fromIso, groupBy, iso, near, PARTS, say, type CourseView, type Part, type View } from '../model'
import { leastHours, PAPERS, type Card, type Step } from '../plan'
import { adding, attempt, cardsOf, chosen, left, saving, tickedIn, topicsIn, unplanned, type Choices, type Saved } from '../plans'
import { set, topics, useCourses } from '../store'
import { change, closeSheet, go, openSheet } from '../ui'
import { OpenAny } from './Topics'

const ORDER = [['hard', 'Hardest first', 'With an easier one mixed in, so no week is all hard'], ['weak', 'What I missed first', 'Unwatched lessons, and notes not done or shaky'], ['book', 'In the course order', 'Best if later topics build on earlier ones']] as const
const MIX = [['two', 'Two courses a day', 'Every course comes back every few days'], ['block', 'Three days each, then switch', 'Three days of one course, then three of the next'], ['one', 'One course at a time', 'Finish one, then the next. Quick reviews keep the others fresh']] as const
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const time = (m: number) => ((m >= 60 ? Math.floor(m / 60) + ' h ' : '') + (m % 60 ? (m % 60) + ' min' : '')).trim()
const lower = (t: string) => t[0].toLowerCase() + t.slice(1)
const included = (c: CourseView) => (Object.keys(PARTS) as Part[]).filter((x) => c.parts.includes(x)).map((x) => (x === 'q' && c.sets > 1 ? `Practice questions ×${c.sets}` : PARTS[x])).map((l, i) => (i ? lower(l) : l)).join(', ')

export default function Plan() {
  const { state } = useCourses(), [editing, setEditing] = useState(false), saved = state.plan as Saved | undefined
  return saved?.id && !editing ? <Made saved={saved} onChange={() => { setEditing(true); scrollTo(0, 0) }} /> : <Choose saved={saved} onDone={() => { setEditing(false); scrollTo(0, 0) }} />
}

// ---- choosing ----

function Choose({ saved, onDone }: { saved?: Saved; onDone: () => void }) {
  const { courses, state } = useCourses(), now = today(), [open, setOpen] = useState('')
  const d: Choices = saved?.draft ?? saved?.setup ?? { start: now, hours: 4, rest: [5], order: 'hard', mix: 'two', on: {} }
  const put = (part: Partial<Choices>) => set([['plan', { id: '', setup: d, ...saved, draft: { ...d, ...part } }]])
  const picked = chosen(courses, d), undated = picked.find((c) => !d.on[c.id]), empty = picked.find((c) => !c.parts.includes('p') && !(topics(c).topics.length && c.parts.some((x) => 'vnq'.includes(x)))), early = picked.find((c) => d.on[c.id] && d.on[c.id] <= Math.max(d.start, now))
  const ready = picked.length > 0 && !undated && !empty && !early
  const tried = useMemo(() => (ready ? attempt(courses, state, d, saved?.id ?? '', now) : null), [ready, courses, state, d, saved?.id, now])
  const need = useMemo(() => (tried && !tried.plan ? leastHours(tried.setup, topicsIn(courses, d), tickedIn(state), tried.kept, tried.history) : 0), [tried, courses, d, state])
  const list = (o: typeof ORDER | typeof MIX, k: 'order' | 'mix') => <div className="list">{o.map(([id, a, b]) => <button key={id} className="opt" aria-pressed={d[k] === id} onClick={() => put({ [k]: id })}><span className="box"><Icon name="check" size={15} /></span><span><strong>{a}</strong><small>{b}</small></span></button>)}</div>
  const why = !picked.length ? 'Choose at least one course.' : undated ? `Choose the date of the first ${undated.name} exam.` : early ? `The first ${early.name} exam is before you start.` : empty ? (topics(empty).topics.length ? `Include videos, notes, practice questions or past papers for ${empty.name}.` : `${empty.name} has no topics yet. Tap Topics to add them.`)
    : tried?.plan ? '' : need ? `${d.hours} hours a day isn’t enough to finish ${PAPERS / 7} weeks before each exam. It needs ${need} hours.` : 'This doesn’t fit before the exams. Start earlier, take fewer days off, or include less.'
  return (
    <main>
      <div className="head"><h1>Exam plan</h1>{saved?.id ? <button className="pill" onClick={() => { set([['plan', { ...saved, draft: undefined }]]); onDone() }}>Cancel</button> : null}</div>
      <p className="muted lead">For when classes are over. Check each course’s topics first, then choose how you want to study.</p>
      <div className="cols">
        <div>
          <h3>Which courses?</h3>
          <List none="Your courses appear here once you join them in Google Classroom.">{courses.filter((c) => !c.old || c.id in d.on).map((c) => {
            const on = c.id in d.on, n = topics(c).topics, miss = n.filter((t) => t.miss).length, rest = Object.fromEntries(Object.entries(d.on).filter(([x]) => x !== c.id))
            return (
              <li key={c.id} className={on ? 'on plain' : ''}>
                <div className="row"><Tick on={on} label={'Plan ' + c.name} onClick={() => put({ on: on ? rest : { ...d.on, [c.id]: 0 } })} /><div className="grow"><strong>{c.name}</strong><small>{n.length ? `${n.length} topic${n.length > 1 ? 's' : ''}${miss ? `, ${miss} missed` : ''}` : 'No topics yet'}</small></div>{on ? <button className="pill" onClick={() => go('topics/' + c.id)}>Topics</button> : null}</div>
                {on ? <>
                  <div className="row in"><label className="grow" htmlFor={'x' + c.id}>First exam</label><input type="date" id={'x' + c.id} value={d.on[c.id] ? iso(d.on[c.id]) : ''} min={iso(now)} onChange={(e) => put({ on: { ...d.on, [c.id]: e.target.value ? fromIso(e.target.value) : 0 } })} /></div>
                  <button className="row in" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? '' : c.id)}><span className="grow"><b>Include</b><small>{included(c) || 'Nothing yet'}</small></span><Chev /></button>
                  {open === c.id ? <div className="more in">
                    <div className="chan">{(Object.keys(PARTS) as Part[]).map((x) => <button key={x} className="pill" aria-pressed={c.parts.includes(x)} onClick={() => saveCourse(c.id, { parts: c.parts.includes(x) ? c.parts.filter((y) => y !== x) : [...c.parts, x] })}>{PARTS[x]}</button>)}</div>
                    {c.parts.includes('q') ? <><small>Sets of practice questions for each topic</small><Choice label="Sets for each topic" options={[1, 2, 3, 4].map((x) => [x, String(x)] as const)} value={c.sets} onPick={(sets) => saveCourse(c.id, { sets })} /></> : null}
                  </div> : null}
                </> : null}
              </li>
            )
          })}</List>
          <h3>When do you start?</h3>
          <div className="list"><div className="row"><label className="grow" htmlFor="xs">Start studying</label><input type="date" id="xs" value={iso(Math.max(d.start, now))} min={iso(now)} onChange={(e) => e.target.value && put({ start: fromIso(e.target.value) })} /></div></div>
          <h3>Study time a day</h3>
          <Choice className="days five" label="Study time a day" options={[2, 3, 4, 5, 6].map((h) => [h, h + ' h'] as const)} value={d.hours} onPick={(hours) => put({ hours })} />
          <h3>Days off</h3>
          <div className="days">{[6, 0, 1, 2, 3, 4, 5].map((x) => <button key={x} aria-pressed={d.rest.includes(x)} disabled={!d.rest.includes(x) && d.rest.length === 6} onClick={() => put({ rest: d.rest.includes(x) ? d.rest.filter((y) => y !== x) : [...d.rest, x] })}>{DAYS[x]}</button>)}</div>
        </div>
        <div>
          <h3>What comes first?</h3>{list(ORDER, 'order')}
          <h3>How do you mix courses?</h3>{list(MIX, 'mix')}
          {tried?.plan && !why ? <>
            <p className="calm gap">{tried.plan.done && tried.plan.done > tried.setup.start ? <>All topics done by <b>{say(tried.plan.done - 1, { day: 'numeric', month: 'long' })}</b>. The rest is for what you chose to repeat or practise.</> : 'Practice from the first day.'}</p>
            <button className="wide solid gap" onClick={() => { set(saving(state, saved?.id ?? '', d, tried)); onDone() }}>{saved?.id ? 'Update my plan' : 'Make my plan'}</button>
          </> : <p className="note gap" role="status">{why}</p>}
          {need > d.hours && need <= 6 && !why.startsWith('Choose') ? <button className="wide soft gap" onClick={() => put({ hours: need })}>Use {need} hours a day</button> : null}
        </div>
      </div>
    </main>
  )
}

// ---- following it ----

const title = (x: Card) => (x.kind === 'review' ? 'Review: ' + x.t : x.t)
/** What a step opens: its video, its notes, or its questions. */
function thingsFor(c: CourseView | undefined, x: Card, id: string): View[] {
  if (!c) return []
  if (x.kind === 'paper') { const papers = c.items.filter((i) => i.kind === 'q'); return papers.some((i) => /paper/i.test(i.t)) ? papers.filter((i) => /paper/i.test(i.t)) : papers }
  const t = topics(c).topics.find((y) => y.ids.includes(x.key))
  return !t ? [] : id[0] === 'v' ? t.recs.slice(Number(id.slice(1)), Number(id.slice(1)) + 1) : id === 'n' ? t.notes : t.sets
}
function StepPill({ x, s, course }: { x: Card; s: Step; course?: CourseView }) {
  const { state } = useCourses(), on = tickedIn(state)(x.key, s[0]), things = thingsFor(course, x, s[0]), video = s[0][0] === 'v' && x.kind === 'study', name = `${title(x)}: ${lower(s[1])}`
  const none = <div className="stack"><p className="muted">{video ? 'This video isn’t in the app anymore.' : 'Nothing is saved for this yet.'}</p>{course && x.kind !== 'paper' && video ? <FindVideo course={course} subject="" title={x.t} topic={x.key} /> : null}{course && !video ? <button className="wide soft" onClick={() => openSheet('Add a link', <AddSheet kind="q" course={course.id} />)}>Add a link to questions</button> : null}</div>
  return (
    <span className={'step ' + (on ? 'on' : '')}>
      <button aria-pressed={on} aria-label={name + ', done'} onClick={() => set([[`step:${x.key}:${s[0]}`, !on], ...(video && !on && things[0] ? [['done:' + things[0].id, true] as [string, unknown]] : [])])}><span className="box"><Icon name="check" size={14} /></span></button>
      {course ? <OpenAny items={things} course={course} title={name} label={'Open ' + name} none={none}>{s[1]}</OpenAny> : <span className="word">{s[1]}</span>}
    </span>
  )
}
export function CardRow({ x, plan, dated }: { x: Card; plan: string; dated?: boolean }) {
  const { state, courses } = useCourses(), [open, setOpen] = useState(false), c = courses.find((y) => y.id === x.c), done = !left(state, x).length, key = `card:${plan}:${x.id}`, subject = c && topics(c).topics.find((t) => t.ids.includes(x.key))?.s
  return (
    <li className={done ? 'on' : ''}>
      <div className="row"><Tick on={done} label={title(x) + ': all done'} onClick={() => set(x.steps.map((s) => [`step:${x.key}:${s[0]}`, !done]))} />
        <button className="grow words" aria-expanded={open} onClick={() => setOpen(!open)}><strong>{title(x)}</strong><small>{[dated && near(x.d, today()), c?.name, x.more && 'continues another day', time(x.m)].filter(Boolean).join(' · ')}</small></button></div>
      <div className="steps">{x.steps.map((s) => <StepPill key={s[0]} x={x} s={s} course={c} />)}</div>
      {open ? <div className="more">
        <label htmlFor={'mv' + x.id}>Move to another day</label>
        <input id={'mv' + x.id} type="date" defaultValue={iso(x.d)} min={iso(today())} onChange={(e) => { const d = e.target.value ? fromIso(e.target.value) : 0; if (d >= today() && d !== x.d) change([[key, { ...x, d, hand: true }]], 'Moved to ' + near(d, today())) }} />
        {c && x.kind !== 'paper' ? <FindVideo course={c} subject={subject ?? ''} title={x.t} topic={x.key} /> : null}
        <button className="wide text" onClick={() => change([[key, null]], 'Taken off the plan')}>Take off the plan</button>
      </div> : null}
    </li>
  )
}
function OwnCard({ plan }: { plan: string }) {
  const [err, setErr] = useState('')
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget), t = String(f.get('t')).trim(), m = Math.min(600, Math.max(5, Math.round(Number(f.get('m'))) || 30)), date = String(f.get('d')), id = 'o-' + crypto.randomUUID().slice(0, 8)
      if (!t || !date) return setErr(t ? 'Choose a day' : 'Enter a name first')
      change([[`card:${plan}:${id}`, { id, d: fromIso(date), n: 90, kind: 'own', c: '', key: id, t, m, steps: [['a', 'Do it', m]], hand: true } satisfies Card]], 'Added to your plan'); closeSheet()
    }}>
      <label htmlFor="t">What do you want to do?</label><input id="t" name="t" aria-describedby="oe" />
      <label htmlFor="d">Day</label><input id="d" name="d" type="date" defaultValue={iso(today())} min={iso(today())} />
      <label htmlFor="m">Minutes</label><input id="m" name="m" type="number" inputMode="numeric" defaultValue={30} min={5} step={5} />
      <div className="err" id="oe" aria-live="polite">{err}</div>
      <button className="wide solid">Add to my plan</button>
    </form>
  )
}

function Made({ saved, onChange }: { saved: Saved; onChange: () => void }) {
  const { courses, state } = useCourses(), [all, setAll] = useState(false), [why, setWhy] = useState(''), now = today()
  const cards = cardsOf(state, saved.id), missed = cards.filter((x) => x.d < now && left(state, x).length).sort((a, b) => a.d - b.d), steps = cards.flatMap((x) => x.steps.map((s) => [x, s] as const)), done = steps.filter(([x, s]) => tickedIn(state)(x.key, s[0])).length
  const exams = chosen(courses, saved.setup).map((c) => [c.name, saved.setup.on[c.id]] as const).filter(([, d]) => d >= now).sort((a, b) => a[1] - b[1]), ahead = cards.filter((x) => x.d >= now), days = [...groupBy(ahead, (x) => x.d)].sort((a, b) => a[0] - b[0])
  const fresh = useMemo(() => unplanned(courses, state, saved, cardsOf(state, saved.id)), [courses, state, saved])
  const spread = () => {
    const c = { ...saved.setup, on: Object.fromEntries(Object.entries(saved.setup.on).filter(([, d]) => d > now)) }, tried = attempt(courses, state, c, saved.id, now)
    if (tried.plan) { change(saving(state, saved.id, { ...c, on: saved.setup.on }, tried), 'Spread over the days left'); return setWhy('') }
    const need = leastHours(tried.setup, topicsIn(courses, c), tickedIn(state), tried.kept, tried.history)
    setWhy(need ? `What’s left needs ${need} hours a day now. Tap Change to choose it.` : 'What’s left doesn’t fit before the exams. Tap Change to include less or take fewer days off.')
  }
  if (!days.some(([d]) => d === now)) days.unshift([now, []])
  return (
    <main>
      <div className="head"><h1>Exam plan</h1><button className="pill" onClick={onChange}>Change</button></div>
      <div className="cols">
        <div>
          <section className="hero">
            {exams.length ? <><div className="big">{exams[0][1] - now}</div><p className="label">{exams[0][1] - now === 1 ? 'day' : 'days'} to {exams[0][0]}</p><p>{exams.slice(1).map(([n, d]) => <span key={n}>{n} in {d - now}<br /></span>)}</p></> : <><h2>Exams started</h2><p className="rest">Good luck. You’ve prepared for this.</p></>}
            <Cheer happy={!missed.length} />
            <div className="track"><i style={{ width: `${steps.length ? (100 * done) / steps.length : 0}%` }} /></div><p className="full">{done} of {steps.length} steps done</p>
          </section>
          {fresh.length ? <><h3>New topics</h3><div className="list"><div className="row"><span className="grow"><strong>{fresh.length === 1 ? fresh[0].t : fresh.length + ' topics'}</strong><small>Not in your plan yet</small></span><button className="pill" onClick={() => change(adding(courses, state, saved, cards, fresh, now).map((x) => [`card:${saved.id}:${x.id}`, x]), 'Added to your plan')}>Add to plan</button></div></div></> : null}
          {missed.length ? <><h3>Left from earlier days</h3><List>{missed.map((x) => <CardRow key={x.id} x={x} plan={saved.id} dated />)}</List><button className="wide solid gap" onClick={spread}>Spread what’s left again</button></> : null}
          {why ? <p className="note gap" role="status">{why}</p> : null}
          <button className="wide soft gap" onClick={() => openSheet('Add to my plan', <OwnCard plan={saved.id} />)}><Icon name="plus" size={18} />Add something of my own</button>
        </div>
        <div>
          {days.slice(0, all ? undefined : 7).map(([d, x]) => <section key={d}><div className="dayhead"><h3>{near(d, now)}</h3><small>{time(x.reduce((a, y) => a + y.m, 0)) || 'Free'}</small></div><List none={d === now ? 'Nothing planned today.' : 'Free.'}>{x.sort((a, b) => a.n - b.n).map((y) => <CardRow key={y.id} x={y} plan={saved.id} />)}</List></section>)}
          {days.length > 7 ? <button className="wide soft gap" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${days.length} days`}</button> : null}
        </div>
      </div>
    </main>
  )
}
