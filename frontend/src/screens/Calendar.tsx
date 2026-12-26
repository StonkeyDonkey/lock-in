import { useState } from 'react'

import Icon from '../components/Icon'
import { List, today, useRow } from '../components/Rows'
import { dayOf, groupBy, isExam, near, say, tone } from '../model'
import { cardsOf, left, type Saved } from '../plans'
import { useCourses } from '../store'
import { CardRow } from './Plan'

const WEEK = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']
export default function Calendar() {
  const { courses, items, state } = useCourses(), row = useRow(), now = today(), [day, setDay] = useState(now), [first, setFirst] = useState(() => monthOf(now)), saved = state.plan as Saved | undefined
  const tasks = groupBy(items.filter((i) => i.kind === 'task' && i.due), (i) => dayOf(i.due!)), cards = groupBy(cardsOf(state, saved?.id ?? ''), (x) => x.d), length = nextMonth(first) - first, blank = (new Date(first * 864e5).getUTCDay() + 1) % 7
  const exams = (d: number) => (saved?.id ? courses.filter((c) => saved.setup.on[c.id] === d) : [])
  const move = (to: number) => { setFirst(to); setDay(to === monthOf(now) ? now : to) }
  return (
    <main>
      <div className="head"><h1>{say(first, { month: 'long', year: 'numeric' })}</h1><div className="two"><button className="round flip" aria-label="Month before" onClick={() => move(monthOf(first - 1))}><Icon name="next" /></button><button className="round" aria-label="Next month" onClick={() => move(nextMonth(first))}><Icon name="next" /></button></div></div>
      <div className="cols">
        <div className="cal">
          {WEEK.map((x) => <span key={x}>{x}</span>)}
          {blank ? <div style={{ gridColumn: `span ${blank}` }} /> : null}
          {Array.from({ length }, (_, i) => first + i).map((d) => {
            const due = tasks.get(d) ?? [], open = due.filter((t) => !t.done), study = (cards.get(d) ?? []).some((x) => left(state, x).length), exam = exams(d).length > 0 || open.some(isExam)
            return <button key={d} className={d === now ? 'now' : ''} aria-pressed={d === day} aria-label={`${say(d, { day: 'numeric', month: 'long' })}, ${open.length} due${study ? ', study planned' : ''}${exam ? ', exam' : ''}`} onClick={() => setDay(d)}>{d - first + 1}<span className="dots">{exam ? <i className="exam" /> : null}{open.filter((t) => !isExam(t)).slice(0, 3).map((t) => <i key={t.id} className={tone(t.s)} />)}{study ? <i className="study" /> : null}</span></button>
          })}
        </div>
        <div>
          <h3>{near(day, now)}</h3>
          {exams(day).map((c) => <p key={c.id} className="note">First {c.name} exam</p>)}
          <List none="Nothing due.">{(tasks.get(day) ?? []).map(row)}</List>
          {cards.get(day)?.length ? <><h3>Study</h3><List>{[...cards.get(day)!].sort((a, b) => a.n - b.n).map((x) => <CardRow key={x.id} x={x} plan={saved!.id} />)}</List></> : null}
        </div>
      </div>
    </main>
  )
}
const monthOf = (d: number) => { const x = new Date(d * 864e5); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1) / 864e5 }
const nextMonth = (first: number) => monthOf(first + 32)
