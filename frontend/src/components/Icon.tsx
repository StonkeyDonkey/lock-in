const PATHS = {
  plan: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3h6v4H9Zm0 11 2 2 4-4', home: 'M4 11 12 4l8 7v8a1.5 1.5 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19Zm6 9.500V14h4v6.500',
  todo: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', cal: 'M4 9h16M7 3v3m10-3v3M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  next: 'm9 5 7 7-7 7', back: 'm15 5-7 7 7 7', check: 'm5 12.500 4.500 4.500L19 7.500', bell: 'M6 16v-5a6 6 0 1 1 12 0v5l1.500 2h-15L6 16Zm4 5h4', play: 'M8 5.500v13l10.500-6.500Z',
  note: 'M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 0v5h5M9 13h6M9 17h4', flask: 'M10 3v6L4.800 18a2 2 0 0 0 1.700 3h11a2 2 0 0 0 1.700-3L14 9V3M8.500 3h7M7.500 15h9',
  old: 'M4 5h16v4H4Zm1.500 4v10h13V9M10 13h4', link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1-1',
  upload: 'M12 16V5m0 0L7.500 9.500M12 5l4.500 4.500M5 20h14',
  pencil: 'M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 3L8 18.500 4 20ZM14 6.500l3 3', down: 'M12 4v11m0 0-4.500-4.500M12 15l4.500-4.500M5 20h14', more: 'M5 12h.01M12 12h.01M19 12h.01', close: 'M6 6l12 12M18 6 6 18', plus: 'M12 5v14M5 12h14',
  question: 'M9 9a3 3 0 1 1 4.200 2.700c-.8.400-1.200 1-1.200 1.800v.5M12 17.500h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', chat: 'M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  gear: 'M4 7h9m4 0h3M4 17h3m4 0h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Zm-6 10a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z', refresh: 'M19.500 11A7.500 7.500 0 1 0 18 16.500M20 5v6h-6',
}
export type IconName = keyof typeof PATHS
export default function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3.4 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
}
