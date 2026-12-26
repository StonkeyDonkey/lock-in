import { useState } from 'react'

import AddExam from '../components/AddExam'
import AddSheet from '../components/AddSheet'
import Icon from '../components/Icon'
import { List, today, useRow } from '../components/Rows'
import { dayOf, groupBy, isLate, near, type View } from '../model'
import { useCourses } from '../store'
import { openSheet } from '../ui'

export const AddHomework = ({ course }: { course?: string }) => <button className="wide soft gap" onClick={() => openSheet('Add homework', <AddSheet kind="task" course={course} />)}><Icon name="plus" size={18} />Add homework</button>

/** Homework in the order it matters. Used here and inside a course. */
export function Tasks({ tasks, course }: { tasks: View[]; course?: string }) {
  const row = useRow(), [all, setAll] = useState(false), now = Date.now(), open = tasks.filter((t) => !t.done)
  const ahead = open.filter((t) => t.due && t.due > now).sort((a, b) => a.due! - b.due!), nodate = open.filter((t) => !t.due), late = open.filter((t) => isLate(t, now)).sort((a, b) => b.due! - a.due!), done = tasks.filter((t) => t.done).sort((a, b) => (b.due ?? b.at) - (a.due ?? a.at))
  return (
    <>
      {ahead.length ? [...groupBy(ahead, (t) => dayOf(t.due!))].map(([d, list]) => <section key={d} className="dated"><h3>{near(d, today())}</h3><List>{list.map(row)}</List></section>)
        : <><h3>Coming up</h3><List none="Nothing coming up." buddy /></>}
      <AddHomework course={course} />
      <button className="wide text" onClick={() => openSheet('Add an exam', <AddExam course={course} />)}><Icon name="plus" size={18} />Add an exam</button>
      {nodate.length ? <><h3>Needs a date</h3><List>{nodate.map(row)}</List></> : null}
      {late.length ? <><h3>Past the date</h3><List>{late.map(row)}</List></> : null}
      {done.length ? <><h3>Done</h3><List>{done.slice(0, all ? undefined : 5).map(row)}</List>{done.length > 5 ? <button className="wide text" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${done.length}`}</button> : null}</> : null}
    </>
  )
}
export default function Todo() {
  const { items } = useCourses()
  return <main className="narrow"><h1>To do</h1><Tasks tasks={items.filter((i) => i.kind === 'task')} /></main>
}
