const ARM = <><path d="M96 82C108 93 131 92 138 79C142 69 141 57 139 48L123 48C124 54 124 58 122 63C121 43 101 40 96 57Z" fill="#fff" /><path d="M104 62q6-8 12-1" strokeWidth="3" /><rect x="119" y="28" width="23" height="21" rx="8.5" fill="#fff" /><path d="M127 29.5v7M134 29.5v7" strokeWidth="3" /></>

/** The little notebook, flexing. Happy when nothing is due. The same drawing as public/icons/icon.svg. */
export default function Buddy({ size, happy }: { size: number; happy?: boolean }) {
  return (
    <svg className="icon" width={size} height={size * 0.64} viewBox="-20 8 164 105" fill="none" stroke="#2b2150" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g transform="matrix(-1 0 0 1 124 0)"><g className="arm">{ARM}</g></g><g className="arm">{ARM}</g>
      <rect x="25" y="14" width="74" height="92" rx="13" fill="#fff" />
      <path d="M25 27a13 13 0 0 1 13-13h4v92h-4a13 13 0 0 1-13-13Z" fill="#ffd36b" />
      <path d="M18 27h13M18 40h13M18 94h13" />
      <path d="M78 14v24l-7-6-7 6V14Z" fill="#ff7d92" strokeWidth="3.5" />
      {happy ? <path d="M54 62c2-6 9-6 11 0M77 62c2-6 9-6 11 0" />
        : <g fill="#2b2150" stroke="none"><ellipse cx="59" cy="61" rx="5" ry="6.5" /><ellipse cx="83" cy="61" rx="5" ry="6.5" /><g fill="#fff"><circle cx="61" cy="58.5" r="2" /><circle cx="85" cy="58.5" r="2" /></g></g>}
      <path d="M65 71q6 2 12 0-1 9-6 9t-6-9Z" fill="#ff7d92" strokeWidth="3" />
      <g fill="#ffb3c0" stroke="none"><ellipse cx="51" cy="72" rx="5" ry="3.2" /><ellipse cx="91" cy="72" rx="5" ry="3.2" /></g>
    </svg>
  )
}
