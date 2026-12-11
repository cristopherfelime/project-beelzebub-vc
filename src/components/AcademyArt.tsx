import { lessonGuides } from '../curriculum/lessonGuides';
// Static local artwork. The viewBox crops from the left so the summit stays visible.
export function Summit() {
  return (
    <svg className="summit" viewBox="0 0 760 300" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="skyline" x2="0" y2="1">
          <stop stopColor="#253452"/><stop offset=".29" stopColor="#655775"/>
          <stop offset=".56" stopColor="#da806a"/><stop offset=".74" stopColor="#ffc074"/>
        </linearGradient>
        <radialGradient id="afterglow">
          <stop stopColor="#ffda8e"/><stop offset=".4" stopColor="#ff9d58" stopOpacity=".58"/>
          <stop offset="1" stopColor="#ff974c" stopOpacity="0"/>
        </radialGradient>
        <linearGradient id="snow" x2="0" y2="1">
          <stop stopColor="#ffe6be"/><stop offset="1" stopColor="#ed8864"/>
        </linearGradient>
        <path id="spruce" d="M0 0l-4 14 2-1-5 11 3-1-6 12 4-2-7 13 6-2-8 14 13-3v8h4v-8l12 3-7-14 6 2-8-14 5 3-6-12 3 1-5-11 2 1z"/>
      </defs>
      <path fill="url(#skyline)" d="M0 0h760v300H0z"/>
      <circle cx="499" cy="133" r="203" fill="url(#afterglow)"/>
      <circle cx="499" cy="133" r="58" fill="#ffe2a0"/>
      <g fill="#fff4d7">
        {Array.from({length: 53}, (_, i) => <circle key={i} cx={176 + (i*137)%579} cy={7 + (i*i*17)%90} r={i%7 ? .85 : 1.45} opacity={.36 + (i%6)/9}/>)}
        <path d="M600 32l1 5 5 1-5 1-1 5-1-5-5-1 5-1zM395 63l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/>
      </g>
      <g fill="#ffce9c" opacity=".6">
        <path d="M258 109l123-2 29-5 68 3-72 4zM416 134l42-4 57 2-27 2zM518 88l60-5 37 1 79-6-97 10zM644 60l100-4-35 5z"/>
      </g>
      <path fill="#925f6d" d="M0 143l156-29 83 45 42-19 73 29 30-18 16 7 10-6 40 20 21-8 23 8 28-13 55 6 41-43 50 7 47-31 45 15v187H0z"/>
      <path fill="#514760" d="M0 132l160-23 74 27 26-9 28 13 51-27 29 17 14-3 59 47 41 12 41-36 19-4 27-33 16-6 32-35 13 17 8 4 16 26 13 6 23-16 42 34 28-13v170H0z"/>
      <path fill="url(#snow)" d="M483 186l40-36 19-4 27-33 16-6 32-35-15 44-19 13 5-16-14 7-11 24-19 8-14 15 9-17zm134-114 13 17 8 4 16 26-16-12-8-12-4 4zm-322 64 44-23 29 17-25-8-22 16 6-10z"/>
      <path fill="#373754" d="M352 251l80-63 29-6 34-32 12 4 22-20 16 18 7-3 18 7 46-45 12 22 10 8 29-16 16 13 33-37 21-5 23-24v228H352z"/>
      <path fill="#b57375" d="M433 188l28-6 34-32-14 24-18 11zm79-39 17-15-4 14-23 19zm58 7 46-45-14 35-24 10-38 29zm86-23 11-8 16 13-15-6-13 12zm26 10 34-42 21-5-20 14-10 24z"/>
      <path fill="#28324c" d="M0 93l199 47 85-8 38 19 22-3 79 36 64 20 56-15 39-29 25 5 39-20 35 21 40-29 39-2v165H0z"/>
      <path fill="#202b42" d="M0 148l314 20 48 31 50 2 68 32 47-10 66-30 43-11 67-21 57-33v172H0z"/>
      <g fill="#162136">
        {Array.from({length: 125}, (_, i) => {
          const x = 260 + i * 4;
          const y = x < 484 ? 162 + (x-260)*.44 : 260 - (x-484)*.35;
          return <use key={i} href="#spruce" transform={`translate(${x} ${y-(i*11)%21}) scale(${.45+(i%4)*.13})`}/>;
        })}
        <path d="M0 150l260 20 224 101 276-94v123H0z"/>
      </g>
      <g fill="#0e192a">
        <path d="M0 168l308 19 80 32 19-1 49 32 88 29 44-32 19-1 31-31 47-10 19-13 56-1v109H0z"/>
        <path d="M645 203l8-47h3l-6 47zm31 0-8-47h3l10 47zm-23-41 24 30-2 2-23-29zm18 0-22 30 2 2 22-29zM642 155h40v5h-40zm5-17h30v18h-30zm-6 0 21-10 21 10zM662 129v-17h1v17z"/>
        <path fill="#ffbc65" d="M650 141h5v10h-5zm7 0h5v10h-5zm7 0h5v10h-5zm7 0h4v10h-4z"/>
        <path stroke="currentColor" opacity=".3" d="M641 156h41"/>
        {[ [592,219,.8],[607,193,1],[621,211,.7],[691,178,.7],[712,143,1.5],[733,123,2],[756,89,2.7],[382,182,.9],[397,168,1.3],[435,213,.7] ].map(([x,y,s])=>
          <use key={x} href="#spruce" transform={`translate(${x} ${y}) scale(${s})`}/>)}
      </g>
    </svg>
  );
}

export const unitIcons = ['terminal','storage','cluster','code','model','cloud','neural','map'] as const;
const paths = {
  storage: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  cluster: 'M9 3h6v5H9zM3 16h6v5H3zm12 0h6v5h-6zM12 8v4m-6 4v-4h12v4',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  model: 'M4 3v17h17M8 16l4-6 4 2 5-8M8 6h.1M17 17h.1M12 14h.1',
  cloud: 'M7 18a5 5 0 1 1 .3-10 6 6 0 0 1 11.5 2 4 4 0 0 1-1 8M12 21V11m-4 4 4-4 4 4',
  neural: 'M4 4l16 8-16 8 8-16 8 16L4 12l16-8-8 16z',
  map: 'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15',
  capstone: 'M7 4h10v6a5 5 0 0 1-10 0zM7 6H3q0 6 5 6m9-6h4q0 6-5 6m-4 3v5m-4 0h8',
  interview: 'M5 4h14q2 0 2 2v9q0 2-2 2H9l-6 4V6q0-2 2-2zM8 9h8m-8 4h4',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  cards: 'M6 8h15v12H6zM3 16V4h14m-7 9h7m-7 3h4',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  path: 'M7 5h10a4 4 0 0 1 0 8H7a3 3 0 1 0 0 6h10M7 5a2 2 0 1 0-4 0 2 2 0 1 0 4 0m14 14a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  focus: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  terminal: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm3 4 3 3-3 3m6 0h4',
  arrow: 'M9 6l6 6-6 6',
};
export function AcademyIcon({name, size=18}: {name: keyof typeof paths; size?: number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

export function AcademyMark() {
  return <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
    <path fill="currentColor" d="M18 1 34 10v16l-16 9L2 26V10z"/>
    <path fill="#211b1b" d="m5 24 9-16 5 9 3-5 9 12h-6l-3-5-3 5-5-9-4 9z"/>
  </svg>;
}

export function lessonTitle(chapter: {id: string; title: string}) {
  return lessonGuides[chapter.id]?.title ?? chapter.title;
}
