import Cheer from '../components/Cheer'
import Icon from '../components/Icon'
import { Chev, List, Tile, today, useRow } from '../components/Rows'
import Settings, { updated } from '../components/Settings'
import { dayOf, isLate, tone, whenOf, type CourseView } from '../model'
import { pushState } from '../push'
import { refresh, useApp, useCourses } from '../store'
import { go, openSheet } from '../ui'

/** Posted since yesterday morning. */
export const isNew = (at: number) => dayOf(at) >= today() - 1
export function CourseRow({ c }: { c: CourseView }) {
  const fresh = c.items.filter((i) => isNew(i.at) && !i.own).length, s = c.subjects.length === 1 ? tone(c.subjects[0]) : c.subjects.length ? 'Physics' : 'General'
  return (
    <li><button className="row" onClick={() => go('course/' + c.id)}>
      <Tile s={s} icon={c.old ? 'old' : c.subjects.length > 1 ? 'flask' : 'note'} />
      <span className="grow"><strong>{c.name}</strong><small>{c.subjects.length > 1 ? c.subjects.join(', ') : c.items.length ? c.level : 'Nothing posted yet'}</small></span>
      {fresh && !c.old ? <span className="pill">{fresh} new</span> : null}<Chev />
    </button></li>
  )
}

/** Shown when nothing has come from Classroom for 3 hours. */
export function Stale() {
  const { synced, problem, busy } = useApp()
  return synced && Date.now() - synced > 3 * 36e5 ? <p className="note top">Not updated since {updated(synced)}. {problem === 'offline' ? 'It will catch up when there is internet.' : <button className="inline" disabled={busy} onClick={() => void refresh()}>{busy ? 'Trying…' : 'Try now'}</button>}</p> : null
}

export default function Home() {
  const { courses, items, state } = useCourses(), row = useRow(), now = Date.now(), day = today()
  const open = items.filter((i) => i.kind === 'task' && !i.done), ahead = open.filter((i) => i.due && i.due > now).sort((a, b) => a.due! - b.due!), week = ahead.filter((i) => dayOf(i.due!) < day + 7)
  const nodate = open.filter((i) => !i.due), late = open.filter((i) => isLate(i, now)), next = ahead[0]
  const fresh = items.filter((i) => isNew(i.at) && !i.own).sort((a, b) => b.at - a.at), old = courses.filter((c) => c.old), on = pushState() === 'on'
  return (
    <main>
      <div className="head">
        <div><small className="date">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</small><h1>{state.me?.name ? 'Hi, ' + state.me.name : 'Lock-in'}</h1></div>
        <button className="round" aria-label="Settings" onClick={() => openSheet('Settings', <Settings />)}><Icon name="gear" /></button>
      </div>
      <Stale />
      <div className="cols">
        <div>
          <section className="hero">
            {next ? <>
              <div className="big">{week.length || ahead.length}</div><p className="label">{week.length ? 'due this week' : 'due later'}</p>
              <p><b>{next.t}</b><br />{whenOf(next, day)}</p>
              <Cheer />
              {on ? <p className="rings"><Icon name="bell" size={20} />Reminders at 10 AM and 2 hours before</p> : null}
              <button className="wide" onClick={() => go('todo')}>Open homework</button>
            </> : <><h2>Nothing due</h2><p className="rest">No homework with a date is waiting.</p><Cheer happy /></>}
          </section>
          {nodate.length || late.length || !on ? <><h3>Check these</h3><ul className="list">
            {nodate.length ? <li><button className="row" onClick={() => go('todo')}><span className="grow"><strong>No due date</strong><small>{nodate[0].t}{nodate.length > 1 ? ' and others' : ''}</small></span><b>{nodate.length}</b><Chev /></button></li> : null}
            {late.length ? <li><button className="row" onClick={() => go('todo')}><span className="grow"><strong>Past the date</strong><small>Tick the ones you already did</small></span><b>{late.length}</b><Chev /></button></li> : null}
            {!on ? <li><button className="row" onClick={() => openSheet('Settings', <Settings />)}><span className="grow"><strong>Reminders are off on this device</strong><small>Turn them on in Settings</small></span><Chev /></button></li> : null}
          </ul></> : null}
        </div>
        <div>
          <h3>Your courses</h3>
          <List none="No classes yet. They appear here when you join one in Google Classroom.">{[...courses.filter((c) => !c.old).map((c) => <CourseRow key={c.id} c={c} />),
            ...(old.length ? [<li key="old"><button className="row" onClick={() => go('old')}><Tile s="General" icon="old" /><span className="grow"><strong>Old classes</strong><small>{old.map((c) => c.name).join(', ')}</small></span><Chev /></button></li>] : [])]}</List>
          <h3>New since yesterday</h3>
          <List none="Nothing new.">{fresh.map(row)}</List>
        </div>
      </div>
    </main>
  )
}
export function OldClasses() {
  const { courses } = useCourses()
  return <main className="narrow"><Back to="" label="Home" /><h1 className="gap">Old classes</h1><List none="No old classes.">{courses.filter((c) => c.old).map((c) => <CourseRow key={c.id} c={c} />)}</List></main>
}
export const Back = ({ to, label }: { to: string; label: string }) => <button className="back" onClick={() => go(to)}><Icon name="back" size={20} />{label}</button>
