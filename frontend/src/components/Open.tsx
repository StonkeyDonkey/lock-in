// Opening the real thing. Every list uses these, so a tap does the same everywhere.
import { useState, type ReactNode } from 'react'

import { passcode, webLink, type Doc } from '../model'
import { set, useApp } from '../store'
import { change, closeSheet, openSheet, toast } from '../ui'
import Icon from './Icon'

const away = { target: '_blank', rel: 'noopener' } as const

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); toast('Copied') } catch { toast('Copying isn’t allowed here. Hold the words to copy them.') }
}

/** More than one link, or any words (a passcode can be written in many ways): she has to see it before leaving. */
const saysMore = (text = '') => { const rest = text.split(/https?:\/\/\S+/); return rest.length > 2 || !!rest.join('').trim() }

/** A tap opens the file or video itself. It asks first only when there is something to choose or to read: her own copy, a passcode, or nothing attached. */
export function Open({ doc, className, label, onOpen, children }: { doc: Doc; className?: string; label?: string; onOpen?: () => void; children: ReactNode }) {
  const mine = useApp().state['mine:' + doc.id], zoom = doc.via === 'zoom' || doc.via === 'live'
  if (doc.url && !mine && !(zoom && saysMore(doc.text))) return <a className={className} href={doc.url} {...away} aria-label={label} onClick={onOpen}>{children}</a>
  const sheet = mine ? <CopySheet doc={doc} /> : zoom ? <ZoomSheet doc={doc} /> : <NothingSheet doc={doc} />
  return <button className={className} aria-label={label} onClick={() => openSheet(doc.t, sheet)}>{children}</button>
}

/** What a teacher wrote. Links in it can be tapped. */
export function Message({ text }: { text: string }) {
  return <p className="message">{text.split(/(https?:\/\/[^\s"<>]+)/).map((x, i) => (i % 2 && webLink(x) ? <a key={i} href={x} {...away}>{x}</a> : x))}</p>
}
const InClassroom = ({ doc }: { doc: Doc }) => (doc.post ? <a className="wide soft" href={doc.post} {...away}>Open in Classroom</a> : null)

function ZoomSheet({ doc }: { doc: Doc }) {
  const code = passcode(doc.text)
  return (
    <div className="stack">
      {code ? <div className="find"><span className="grow">Passcode <b>{code}</b></span><button className="pill" onClick={() => void copyText(code)}>Copy</button></div> : null}
      <Message text={doc.text ?? ''} />
      <a className="wide solid" href={doc.url} {...away}>{doc.via === 'live' ? 'Join the live class' : 'Open the recording'}</a>
      <InClassroom doc={doc} />
    </div>
  )
}
function NothingSheet({ doc }: { doc: Doc }) {
  return <div className="stack"><p className="muted">Your teacher didn’t attach anything to this post.</p>{doc.text ? <Message text={doc.text} /> : null}<InClassroom doc={doc} /></div>
}

/** A note she keeps in her own notes app: her copy, or the teacher's. */
function CopySheet({ doc }: { doc: Doc }) {
  const mine = useApp().state['mine:' + doc.id], name = doc.file ?? doc.t
  if (!mine) return null
  return (
    <div className="stack">
      {mine.url ? <a className="wide solid" href={mine.url} {...away}><Icon name="pencil" size={20} />My copy</a>
        : <div className="calm"><b>My copy is in my notes app</b><small>Open your notes app and look for “{name}”.</small></div>}
      {doc.url ? <a className="wide soft" href={doc.url} {...away}>Teacher’s original</a> : null}
      <CopyLink doc={doc} />
      <button className="wide text" onClick={() => { change([['mine:' + doc.id, null]], 'No longer marked as in your notes app'); closeSheet() }}>It isn’t in my notes app anymore</button>
    </div>
  )
}
/** Some notes apps can give a link to one note. With it, one tap opens her copy. */
function CopyLink({ doc }: { doc: Doc }) {
  const mine = useApp().state['mine:' + doc.id], [open, setOpen] = useState(false), [err, setErr] = useState('')
  if (!open) return <button className="wide text" onClick={() => setOpen(true)}>{mine?.url ? 'Change the link to my copy' : 'Add a link to my copy'}</button>
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault()
      const text = String(new FormData(e.currentTarget).get('u')).trim(), url = webLink(text)
      if (text && !url) return setErr('Paste a full link, starting with https://')
      set([['mine:' + doc.id, url ? { url } : {}]]); setOpen(false); toast(url ? 'Saved. One tap opens your copy now.' : 'Link removed')
    }}>
      <label htmlFor="u">Link from your notes app</label>
      <input id="u" name="u" type="url" defaultValue={mine?.url ?? ''} placeholder="https://" aria-describedby="ue" />
      <small>If your app has “Copy link” or “Share link” for a note, paste it here.</small>
      <div className="err" id="ue" aria-live="polite">{err}</div>
      <button className="wide solid">Save link</button>
    </form>
  )
}

/** Download, or a pencil once her copy is in her notes app. */
export function CopyButton({ doc }: { doc: Doc }) {
  const mine = useApp().state['mine:' + doc.id]
  if (mine) return <button className="round" aria-label={`${doc.t}: in my notes app`} onClick={() => openSheet(doc.t, <CopySheet doc={doc} />)}><Icon name="pencil" /></button>
  return doc.dl ? <Download doc={doc} className="round" label={`Download ${doc.t}`}><Icon name="down" /></Download> : null
}
export function Download({ doc, className, label, children }: { doc: Doc; className?: string; label?: string; children: ReactNode }) {
  return <a className={className} href={doc.dl} {...away} aria-label={label} onClick={() => openSheet('Downloading', <DownloadedSheet doc={doc} />)}>{children}</a>
}
function DownloadedSheet({ doc }: { doc: Doc }) {
  return (
    <div className="stack">
      <p>When “{doc.file ?? doc.t}” has downloaded, open it with your notes app. Then tap the button, and this note will remember that you have your own copy.</p>
      <button className="wide solid" onClick={() => { set([['mine:' + doc.id, {}]]); openSheet(doc.t, <CopySheet doc={doc} />) }}>It’s in my notes app</button>
      <button className="wide text" onClick={closeSheet}>Not now</button>
    </div>
  )
}
