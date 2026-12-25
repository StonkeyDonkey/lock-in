import { useState } from 'react'

import { cheer } from '../cheer'
import { useApp } from '../store'
import Buddy from './Buddy'
import { today } from './Rows'

/** The notebook and what it says today. A tap makes it flex and say something else. */
export default function Cheer({ happy }: { happy?: boolean }) {
  const { state } = useApp(), [more, setMore] = useState(0)
  return (
    <button className="cheer" aria-label="Another message" onClick={() => setMore(more + 1)}>
      <span className="buddy" key={more} data-flex={more > 0 || undefined}><Buddy size={148} happy={happy || more > 0} /></span>
      <span className="says" aria-live="polite">{cheer(today() + more, state.me?.from)}</span>
    </button>
  )
}
