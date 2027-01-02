// 아이콘 한 벌. 이 견본을 위해 새로 그렸다. 24칸 격자, 선 두께 2, 끝은 둥글게.
// 색은 따로 주지 않는다: 언제나 옆 글자색(currentColor)을 따른다.
import type { ReactNode } from "react";

const rays = [0, 45, 90, 135, 180, 225, 270, 315];
const shapes = {
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="4" /><path d="M3.5 10.5h17M8 3v4M16 3v4" /></>,
  check: <><rect x="4" y="4" width="16" height="16" rx="5" /><path d="M8.5 12.5 11 15l4.5-5.5" /></>,
  grid: <><rect x="4" y="4" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" /></>,
  tick: <path d="M5 12.5 9.5 17 19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  left: <path d="M14.5 6 8.5 12l6 6" />,
  right: <path d="M9.5 6l6 6-6 6" />,
  next: <path d="M5 12h14M13 6l6 6-6 6" />,
  up: <path d="M6 14.5 12 8.5l6 6" />,
  down: <path d="M6 9.5l6 6 6-6" />,
  sun: <><circle cx="12" cy="12" r="4" />{rays.map((r) => <path key={r} d="M12 2.5v2" transform={`rotate(${r} 12 12)`} />)}</>,
  moon: <path d="M19.5 14A8 8 0 1 1 10 4.5a6.5 6.5 0 0 0 9.5 9.5z" />,
  edit: <path d="M5 19l1-4 9.5-9.5 3 3L9 18z" />,
  trash: <path d="M5 7.5h14M9.5 7.5V4.5h5v3M7 7.5l1 12h8l1-12" />,
  pin: <><path d="M12 20.5c-4-3.8-6-7-6-10a6 6 0 0 1 12 0c0 3-2 6.2-6 10z" /><circle cx="12" cy="10.5" r="2" /></>,
  note: <><rect x="5" y="4" width="14" height="16" rx="4" /><path d="M9 9.5h6M9 14h4" /></>,
  open: <path d="M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6" />,
  undo: <path d="M8 5 4.5 8.5 8 12M4.5 8.5H14a5 5 0 0 1 0 10H9" />,
  bag: <path d="M6.5 8.5h11l1 11h-13zM9 8.5V7a3 3 0 0 1 6 0v1.5" />,
  refresh: <><path d="M19 12a7 7 0 1 1-2.2-5.1L19.5 9.5" /><path d="M19.5 4.5v5h-5" /></>,
  bell: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" /><path d="M10 21h4" /></>,
  home: <path d="M4.5 11 12 4.5l7.5 6.5v8.5h-15zM10 19.5V14h4v5.5" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof shapes;

/* 아래 바에서 고른 칸은 속이 찬 모양. 안쪽 선은 알약과 같은 남색이라 뚫린 것처럼 보인다.
   탭 아이콘을 바꾸면 여기에도 하나 더한다. 없으면 선 모양이 그대로 나온다. */
const cut = { stroke: "var(--accent)" };
const solids: Partial<Record<IconName, ReactNode>> = {
  clock: <><circle cx="12" cy="12" r="8.5" fill="currentColor" /><path d="M12 7.5V12l3 2" {...cut} /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="4" fill="currentColor" /><path d="M4.5 10.5h15" {...cut} /><path d="M8 3v3M16 3v3" /></>,
  check: <><rect x="4" y="4" width="16" height="16" rx="5" fill="currentColor" /><path d="M8.5 12.5 11 15l4.5-5.5" {...cut} /></>,
  grid: <g fill="currentColor">{shapes.grid}</g>,
};

export function Icon({ name, size = 20, className, solid }: { name: IconName; size?: number; className?: string; solid?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {(solid && solids[name]) || shapes[name]}
    </svg>
  );
}
