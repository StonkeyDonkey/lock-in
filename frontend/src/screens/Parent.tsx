// The one page a parent link opens: her next exam, what is due, what was handed in, and how studying goes.
import { useMemo, useState } from 'react'

import AddExam from '../components/AddExam'
import Icon from '../components/Icon'
import { Chev, List, today } from '../components/Rows'
import { Reminders, updated } from '../components/Settings'
import { DAY, dayOf, followed, near, standing, studied, unsettled, whenOf, type Followed } from '../model'
import { pushState } from '../push'
import { useApp, useCourses } from '../store'
import { change, openSheet } from '../ui'
import { Stale } from './Home'

const low = (t: string) => t.replace(/^(Today|Tomorrow|Yesterday)/, (x) => x.toLowerCase())
const Remove = ({ x, className }: { x: Followed; className: string }) => <button className={className} aria-label={'Remove ' + x.t} onClick={() => change([[x.id, null]], 'Exam removed')}>Remove</button>

export default function Parent() {
  const { items, synced } = useApp(), { courses, state } = useCourses(), now = Date.now(), day = today(), [open, setOpen] = useState(false), [askFirst] = useState(() => pushState() !== 'on')
  const all = useMemo(() => followed(items, courses, state), [items, courses, state]), { plan, lessons } = useMemo(() => studied(courses, state, day), [courses, state, day])
  const ahead = all.filter((x) => x.due && x.due > now).sort((a, b) => a.due! - b.due!), next = ahead.find((x) => x.exam && unsettled(x)), since = now - 14 * DAY
  // Homework without a date counts from the day it was posted.
  const past = all.filter((x) => (x.due ? !x.sitting && x.due <= now && x.due > since : x.at > since)).sort((a, b) => Number(unsettled(b)) - Number(unsettled(a)) || (b.due ?? b.at) - (a.due ?? a.at))
  const several = courses.filter((c) => !c.old).length > 1, missing = past.filter(unsettled).length
  const row = (x: Followed) => (
    <li key={x.id} className="row">
      <span className="grow"><strong>{x.t}</strong><small>{[x.exam && (x.sitting ? 'Exam, added by hand' : 'Exam, on Classroom'), x.due ? (x.due > now ? whenOf(x, day) : 'Was due ' + low(near(dayOf(x.due), day))) : `Posted ${low(near(dayOf(x.at), day))}, no date`, several && x.place].filter(Boolean).join(' · ')}</small></span>
      {x.sitting && x.type === 'Exam' && !x.ticked ? <Remove x={x} className="pill" /> : <span className={'pill ' + (unsettled(x) ? 'warn' : 'good')}>{standing(x)}</span>}
    </li>
  )
  const reminders = <><h3>Reminders on this device</h3><Reminders /></>, ok = lessons.filter((l) => l.ok).length
  return (
    <main className="narrow">
      <div className="head"><div><small className="date">{new Date(now).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</small><h1>{state.me?.name ? state.me.name + '’s week' : 'This week'}</h1></div></div>
      <Stale />
      <section className="hero">
        {next ? <>
          <p>Next exam</p><p className="when">{near(dayOf(next.due!), day)}</p>
          <p><b>{next.t}</b><br />{whenOf(next, day).split(' at ')[1] ? (next.sitting ? 'At ' : 'Due at ') + whenOf(next, day).split(' at ')[1] : 'Time not known'}</p>
          <p>{next.sitting ? <>Added by hand, not on Classroom. {next.type === 'Exam' ? <Remove x={next} className="inline" /> : null}</> : 'On Classroom'}</p>
        </> : <><p className="when">No exam coming up</p><p>None is on Classroom. If you hear about one, add it here.</p></>}
        <button className="wide" onClick={() => openSheet('Add an exam', <AddExam />)}><Icon name="plus" size={18} />Add an exam</button>
      </section>
      {askFirst ? reminders : null}
      <h3>Coming up</h3>
      <List none="No homework with a date is waiting.">{ahead.filter((x) => x !== next).map(row)}</List>
      <div className="dayhead"><h3>Last 2 weeks</h3>{missing ? <small>{missing} not handed in</small> : null}</div>
      <List none="No homework in the last 2 weeks.">{past.map(row)}</List>
      <h3>Studying, last 7 days</h3>
      <ul className="list">
        <li className="row"><span className="grow"><strong>Study plan</strong><small>{!plan ? 'She hasn’t made one yet' : plan.starts ? 'Starts ' + low(near(plan.starts, day)) : plan.today.all ? `Today: ${plan.today.done} of ${plan.today.all} steps done` : 'Nothing planned today'}</small></span>{plan?.all ? <b>{plan.done} of {plan.all} done</b> : null}</li>
        <li>
          <button className="row" aria-expanded={open} disabled={!lessons.length} onClick={() => setOpen(!open)}><span className="grow"><strong>New lessons reviewed</strong><small>{lessons.length ? 'Notes and recordings from her teachers' : 'Nothing new was posted'}</small></span>{lessons.length ? <><b>{ok} of {lessons.length}</b><span className="turn"><Chev /></span></> : null}</button>
          {open ? <ul className="list inset">{lessons.map(({ item, ok }) => <li key={item.id} className="row"><span className="grow"><strong>{item.t}</strong><small>{item.kind === 'rec' ? 'Recording' : 'Notes'}, {low(near(dayOf(item.at), day))}</small></span><span className={'pill ' + (ok ? 'good' : 'warn')}>{ok ? 'Reviewed' : 'Not yet'}</span></li>)}</ul> : null}
        </li>
      </ul>
      {askFirst ? null : reminders}
      <p className="muted gap">Read from Google Classroom: {low(updated(synced))}</p>
    </main>
  )
}
