// An exam that isn't on Classroom. She and her parents use the same form, and it shows up for all of them.
import { useState } from 'react'

import { dueAt, iso } from '../model'
import { useCourses } from '../store'
import { change, closeSheet } from '../ui'
import { today } from './Rows'

export default function AddExam({ course }: { course?: string }) {
  const { courses } = useCourses(), open = courses.filter((c) => !c.old || c.id === course), [id, setId] = useState(course ?? open[0]?.id ?? ''), [err, setErr] = useState('')
  const c = courses.find((x) => x.id === id)
  if (!c) return <p className="muted">There are no classes yet.</p>
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget), get = (k: string) => String(f.get(k) ?? '').trim()
      if (!get('d')) return setErr('Choose the day first')
      const due = dueAt(get('d'), get('h')) // no time: the end of the day, which the app reads as "time not known"
      if (due <= Date.now()) return setErr('That time has already passed')
      // parentMay in backend/core.js lets parents send exactly these fields.
      change([['own:' + crypto.randomUUID(), { c: id, kind: 'task', type: 'Exam', t: (get('t') || c.name + ' exam').slice(0, 200), s: c.subjects.length === 1 ? c.subjects[0] : 'General', at: Date.now(), due }]], 'Exam added')
      closeSheet()
    }}>
      {!course && open.length > 1 ? <><label htmlFor="c">Class</label><select id="c" value={id} onChange={(e) => setId(e.target.value)}>{open.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></> : null}
      <label htmlFor="t">Name</label>
      <input id="t" name="t" key={id} defaultValue={c.name + ' exam'} maxLength={200} />
      <label htmlFor="d">Day</label>
      <input id="d" name="d" type="date" min={iso(today())} aria-describedby="e" onChange={() => setErr('')} />
      <label htmlFor="h">Time, if you know it</label>
      <input id="h" name="h" type="time" aria-describedby="e" onChange={() => setErr('')} />
      <div className="err" id="e" aria-live="polite">{err}</div>
      <button className="wide solid">Add exam</button>
    </form>
  )
}
