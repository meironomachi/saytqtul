// 예시 데이터. 전부 지어낸 것이다. 진짜 앱을 만들 때 이 파일은 지우고,
// 일정은 구글 캘린더에서 받아 온다.
import { addDays } from "./dates";

/** 구글 캘린더를 연결하면 거기서 받아 온 목록으로 바뀐다 */
export const CALENDARS = [{ name: "활동", personal: false }, { name: "과제", personal: false }, { name: "개인 일정", personal: true }];
export type PlanEvent = { id: string; day: string; start: string | null; end: string | null; title: string; place: string; memo: string; calendar: string };
export type Todo = { id: string; list: "todo" | "bring"; title: string; due: string | null; done: boolean };

export function demoEvents(today: string): PlanEvent[] {
  const e = (n: number, start: string | null, end: string | null, title: string, place = "", memo = "", calendar = "활동"): PlanEvent =>
    ({ id: `e${n}-${start ?? "all"}-${title}`, day: addDays(today, n), start, end, title, place, memo, calendar });
  return [
    e(-3, "14:00", "15:00", "화분 분갈이", "", "", "개인 일정"),
    e(-1, "19:00", "21:00", "영화 보기", "예시극장 3관", "", "개인 일정"),
    e(0, "08:00", "08:40", "아침 달리기", "동네 공원", "비 오면 실내에서 스트레칭", "개인 일정"),
    e(0, "10:00", "11:00", "모임 준비 회의", "회의실 A", "지난번 정리한 내용 먼저 보기\n역할 나누기"),
    e(0, "12:30", "13:30", "점심 약속", "골목 국숫집", "창가 자리로 예약"),
    e(0, "15:00", "17:00", "발표 자료 만들기", "도서관 2층", "표 두 개, 사진 세 장", "과제"),
    e(0, "19:30", "21:00", "기타 연습", "", "느린 곡부터", "개인 일정"),
    e(1, "11:00", "12:00", "장보기", "시장", "달걀, 두부, 대파", "개인 일정"),
    e(1, "16:00", "17:30", "책 모임", "예시책방"),
    e(2, null, null, "빨래하는 날", "", "", "개인 일정"),
    e(3, "09:30", "10:30", "주간 계획 세우기"),
    e(3, "13:00", "14:00", "자료 넘기기", "", "파일 이름 맞추기"),
    e(5, "18:30", "20:00", "저녁 모임", "골목 국숫집", "", "개인 일정"),
    e(8, "10:00", "12:00", "발표", "강당"),
    e(12, "15:00", "16:00", "전시 보기", "예시미술관", "", "개인 일정"),
  ];
}

export function demoTodos(today: string): Todo[] {
  const t = (id: string, list: Todo["list"], title: string, due: number | null, done = false): Todo => ({ id, list, title, due: due === null ? null : addDays(today, due), done });
  return [
    t("t1", "todo", "발표 순서 정하기", 0),
    t("t2", "todo", "도서관 책 돌려주기", 2),
    t("t3", "todo", "회의 기록 나누기", -1),
    t("t4", "todo", "자전거 바퀴 바람 넣기", null),
    t("t5", "todo", "저녁 모임 자리 예약", 5, true),
    t("b1", "bring", "노트북 충전기", null, true),
    t("b2", "bring", "물병", null),
    t("b3", "bring", "발표 쪽지", null),
  ];
}
