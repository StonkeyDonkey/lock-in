// One course, her way: its name, level, subjects, sections and channels.
import { useState } from 'react'

import { setFor, webLink, type CourseView, type Kind } from '../model'
import { getApp, set, useCourses } from '../store'
import { change, toast } from '../ui'
import Icon from './Icon'
import { SECTIONS } from './ItemSheet'
import { Choice } from './Rows'

const SUBJECTS = ['Biology', 'Chemistry', 'Physics', 'English', 'Maths', 'ICT', 'Business', 'Economics']
/** Saves one or more of a course's settings beside the others. */
export const saveCourse = (id: string, part: Record<string, unknown>) => set([['course:' + id, { ...getApp().state['course:' + id], ...part }]])
export const sectionsOf = (c: CourseView): Kind[] => SECTIONS.map(([k]) => k).filter((k) => c.show[k] ?? c.items.some((i) => i.kind === k))

export default function CourseSettings({ id }: { id: string }) {
  const { courses } = useCourses(), c = courses.find((x) => x.id === id), [err, setErr] = useState('')
  if (!c) return null
  const shown = sectionsOf(c), subject = (s: string) => saveCourse(id, { subjects: c.subjects.includes(s) ? c.subjects.filter((x) => x !== s) : [...c.subjects, s], ok: true })
  return (
    <div className="stack">
      <form noValidate onSubmit={(e) => { e.preventDefault(); saveCourse(id, { name: String(new FormData(e.currentTarget).get('n')).trim() }); toast('Saved') }}>
        <label htmlFor="n">Name</label>
        <div className="two"><input id="n" name="n" defaultValue={c.name} /><button className="pill">Save</button></div>
      </form>
      <small>Level</small>
      <Choice label="Level" className="rate two-wide" options={[['IGCSE', 'IGCSE'], ['A-level', 'A-level']]} value={c.level} onPick={(level) => saveCourse(id, { level, ok: true })} />
      <small>Subjects</small>
      <div className="chan">{[...new Set([...SUBJECTS, ...c.subjects])].map((s) => <button key={s} className="pill" aria-pressed={c.subjects.includes(s)} onClick={() => subject(s)}>{s}</button>)}</div>
      <small>Show these sections</small>
      <div className="chan">{SECTIONS.map(([k, l]) => <button key={k} className="pill" aria-pressed={shown.includes(k)} onClick={() => saveCourse(id, { show: { ...c.show, [k]: !shown.includes(k) } })}>{l}</button>)}</div>
      <form noValidate onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget), t = String(f.get('ct')).trim(), url = webLink(String(f.get('cu')))
        if (!t || !url) return setErr(t ? 'Paste a full link, starting with https://' : 'Enter the channel’s name')
        setErr(''); saveCourse(id, { chans: [...c.chans, { t, url }] }); e.currentTarget.reset(); toast('Channel added')
      }}>
        <small>My YouTube channels for this course</small>
        {c.chans.length ? <div className="chan">{c.chans.map((x) => <button type="button" key={x.url} className="pill" aria-label={'Remove ' + x.t} onClick={() => saveCourse(id, { chans: c.chans.filter((y) => y !== x) })}>{x.t}<Icon name="close" size={14} /></button>)}</div> : null}
        <div className="two"><input name="ct" aria-label="Channel name" placeholder="Channel name" aria-describedby="ce" /><input name="cu" type="url" aria-label="Channel link" placeholder="https://" aria-describedby="ce" /></div>
        <div className="err" id="ce" aria-live="polite">{err}</div>
        <button className="wide soft">Add channel</button>
      </form>
      {c.hidden.length ? <button className="wide soft" onClick={() => change(c.hidden.map((i) => ['edit:' + i.id, { ...(setFor(getApp().state, 'edit:', i) ?? {}), hide: false }]), 'They are back')}>Bring back {c.hidden.length} hidden</button> : null}
      <button className="wide text" onClick={() => saveCourse(id, { old: !c.old })}>{c.old ? 'Move back to my courses' : 'Move to old classes'}</button>
    </div>
  )
}
