import { useState } from 'react'

import AddSheet from '../components/AddSheet'
import CourseSettings, { saveCourse, sectionsOf } from '../components/CourseSettings'
import Icon from '../components/Icon'
import { SECTIONS } from '../components/ItemSheet'
import { Chev, List, Row } from '../components/Rows'
import type { Kind } from '../model'
import { topics, useCourses } from '../store'
import { go, openSheet } from '../ui'
import { Back } from './Home'
import { AddHomework, Tasks } from './Todo'

const NONE: Record<Kind, string> = { note: 'No notes', rec: 'No recordings', task: 'No homework', q: 'No past papers or classified questions', news: 'No messages' }
const nameOf = (k: Kind) => SECTIONS.find(([x]) => x === k)![1]

export default function Course({ id, section }: { id: string; section?: string }) {
  const { courses } = useCourses(), c = courses.find((x) => x.id === id), [sub, setSub] = useState('All')
  if (!c) return <main className="narrow"><Back to="" label="Home" /><p className="muted">This class isn’t here anymore.</p></main>
  const sections = sectionsOf(c), at = sections.find((k) => k === section) ?? sections[0], used = ['Biology', 'Chemistry', 'Physics'].filter((s) => c.subjects.includes(s)), subjects = [...new Set([...used, ...c.subjects, ...c.items.map((i) => i.s)])].filter(Boolean)
  const pick = subjects.includes(sub) ? sub : 'All', items = c.items.filter((i) => i.kind === at && (pick === 'All' || i.s === pick)), t = topics(c).topics, settings = () => openSheet('Course settings', <CourseSettings id={id} />)
  const add = <button className="wide soft gap" onClick={() => openSheet('Add a link', <AddSheet kind="q" course={id} />)}><Icon name="plus" size={18} />Add past papers or questions</button>
  return (
    <main className="narrow">
      <Back to={c.old ? 'old' : ''} label={c.old ? 'Old classes' : 'Home'} />
      <div className="head"><div><h1>{c.name}</h1><small className="date">{[c.level, ...(c.subjects.length === 1 ? c.subjects : [])].join(' ')}</small></div><button className="round" aria-label="Course settings" onClick={settings}><Icon name="gear" /></button></div>
      {!c.confirmed && !c.old ? <div className="calm ask"><span className="grow">Is this <b>{c.level}{c.subjects.length ? ' ' + c.subjects.join(', ') : ''}</b>?<small>Video searches use this.</small></span><button className="pill" onClick={() => saveCourse(id, { ok: true })}>Yes</button><button className="pill" onClick={settings}>Change</button></div> : null}
      <button className="row list" onClick={() => go('topics/' + id)}><span className="grow"><strong>Topics</strong><small>{t.length ? `You know ${t.filter((x) => x.known > 1).length} of ${t.length} well` : 'None yet'}</small></span><Chev /></button>
      {at ? <>
        <div className="seg" role="group" aria-label="Section">{sections.map((k) => <button key={k} aria-pressed={k === at} onClick={() => go(`course/${id}/${k}`, true)}>{nameOf(k)}</button>)}</div>
        {subjects.length > 1 ? <div className="chips" role="group" aria-label="Subject">{['All', ...subjects].map((s) => <button key={s} aria-pressed={pick === s} onClick={() => setSub(s)}>{s}</button>)}</div> : null}
        <div className="body">{at === 'task' ? <Tasks tasks={items} course={id} /> : <List none={`${NONE[at]}${pick === 'All' ? '' : ' for ' + pick} yet.`}>{items.map((i) => <Row key={i.id} item={i} course={c} />)}</List>}</div>
        {at === 'q' ? add : null}
      </> : <div className="gap"><List none="Nothing posted yet. Notes, recordings and homework show up here by themselves." buddy /></div>}
      {!sections.includes('q') ? add : null}
      {!sections.includes('task') ? <AddHomework course={id} /> : null}
    </main>
  )
}
