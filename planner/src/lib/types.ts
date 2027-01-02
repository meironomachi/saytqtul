export type Calendar = { id: string; name: string; primary: boolean; canEdit: boolean };

/** 화면에 나오는 한 줄. 여러 날에 걸친 일정은 날마다 한 줄씩 나뉜다 */
export type PlanEvent = {
  id: string; calendarId: string; eventId: string;
  day: string; start: string | null; end: string | null;
  title: string; place: string; memo: string;
  calendar: string;
  /** 여기서 고칠 수 없는 것: 읽기만 되는 캘린더, 여러 날에 걸친 일정 */
  locked?: boolean;
  /** 반복 일정 중 하나 */
  repeats?: boolean;
  /** 구글 캘린더에서 여는 주소 */
  link?: string;
};

export type Todo = {
  id: string; listId: string; title: string; due: string | null; done: boolean;
  /** '오늘은 넘기기'를 누른 날. 오늘이 아니면 넘기지 않은 것이다 */
  skipped?: string | null;
  /** 애플 미리 알림에서 온 것. 체크는 이 사이트에만 남는다 */
  from?: "reminders"; list?: string; color?: string | null;
  /** 날짜가 있을 때만 */
  time?: string | null; repeat?: string | null;
  /** 이 할 일만의 알림. null이면 기본값, 숫자는 몇 분 전, -1은 알리지 않음 */
  alert?: number | null;
};
export type TodoList = { id: string; name: string; color?: string | null };
/** 창에서 적은 할 일. newList가 있으면 그 이름의 목록을 만들어 넣는다 */
export type TodoDraft = { id: string; listId: string; newList: string; title: string; due: string | null; time: string | null; repeat: string | null; alert: number | null };

export type Note = { text: string; undo?: () => void };
export type Say = (text: string, undo?: () => void) => void;

export type Planner = {
  status: "loading" | "ready" | "password" | "login" | "setup" | "error";
  demo: boolean;
  /** status가 setup일 때, 비었거나 너무 짧은 환경변수 이름 */
  missing: string[];
  calendars: Calendar[]; events: PlanEvent[]; todos: Todo[]; lists: TodoList[];
  /** 이 날이 든 달을 아직 받아 오는 중인지 */
  waiting: (day: string) => boolean;
  /** 저장이 되면 true */
  save: (e: PlanEvent, before: PlanEvent) => Promise<boolean>;
  remove: (e: PlanEvent) => void;
  toggle: (id: string) => void;
  /** 오늘은 넘기기. 이미 넘겼으면 다시 오늘로 */
  skip: (id: string) => void;
  /** list는 넣을 목록. 없으면 기본 목록 */
  addTodo: (title: string, due: string | null, list: TodoList | null) => void;
  /** 저장이 되면 true. before가 없으면 새로 넣는다 */
  saveTodo: (t: TodoDraft, before: Todo | null) => Promise<boolean>;
  /** 미리 알림에서 온 것을 모두 이 앱의 할 일로 옮긴다 */
  moveReminders: () => Promise<void>;
  clearTodos: (done: Todo[]) => void;
  /** 비밀번호가 맞으면 null, 아니면 이유 */
  unlock: (password: string) => Promise<string | null>;
  retry: () => void;
  /** 일정과 할 일을 지금 다시 받는다 */
  refresh: () => Promise<void>;
  logout: () => void;
};
