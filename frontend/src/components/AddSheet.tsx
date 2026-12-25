// Adding something that isn't in Classroom: homework sent on WhatsApp, or a link to past papers.
import { useState } from 'react'

import { dueAt, webLink } from '../model'
import { useCourses } from '../store'
import { change, closeSheet } from '../ui'

export default function AddSheet({ kind, course }: { kind: 'task' | 'q'; course?: string }) {
  const { courses } = useCourses(), open = courses.filter((c) => !c.old || c.id === course), [id, setId] = useState(course ?? open[0]?.id ?? ''), [err, setErr] = useState('')
  const c = courses.find((x) => x.id === id), task = kind === 'task', several = !!c && c.subjects.length > 1
  if (!c) return <p className="muted">There are no classes yet.</p>
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget), get = (k: string) => String(f.get(k) ?? '').trim(), t = get('t'), url = webLink(get('u'))
      if (!t) return setErr('Enter a name first')
      if (get('u') ? !url : !task) return setErr('Enter a full link, starting with https://')
      const s = several ? get('s') : c.subjects[0] ?? ''
      change([['own:' + crypto.randomUUID(), { c: id, kind, t, s, at: Date.now(), ...(url && { url, via: 'link' }), ...(task && { type: get('type'), due: get('d') ? dueAt(get('d'), get('h')) : null }) }]], 'Added to ' + c.name)
      closeSheet()
    }}>
      <label htmlFor="t">Name</label>
      <input id="t" name="t" placeholder={task ? 'Chapter 4 questions' : 'Biology past papers'} aria-describedby="e" />
      {!course && open.length > 1 ? <><label htmlFor="c">Course</label><select id="c" value={id} onChange={(e) => setId(e.target.value)}>{open.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></> : null}
      {several ? <><label htmlFor="s">Subject</label><select id="s" name="s" key={id}>{[...c.subjects, 'General'].map((x) => <option key={x}>{x}</option>)}</select></> : null}
      {task ? <><label htmlFor="type">Kind</label><select id="type" name="type">{['Homework', 'Classwork', 'Quiz'].map((x) => <option key={x}>{x}</option>)}</select>
        <label htmlFor="d">Due</label><div className="two"><input id="d" name="d" type="date" /><input name="h" type="time" defaultValue="23:59" aria-label="Time" /></div></> : null}
      <label htmlFor="u">{task ? 'Link (optional)' : 'Link'}</label>
      <input id="u" name="u" type="url" placeholder="https://" aria-describedby="e" />
      <div className="err" id="e" aria-live="polite">{err}</div>
      <button className="wide solid">Add</button>
    </form>
  )
}
