// 구글 할 일 목록(Google Tasks) 읽기. 화면과 알림이 같이 쓴다
import { colorOf } from "./colors.js";
import type { Call } from "./google.js";
import { readMeta, writeMeta, type Meta } from "./meta.js";

export const API = "https://tasks.googleapis.com/tasks/v1";

type List = { id: string; title?: string };
export type Task = { id: string; title?: string; notes?: string; due?: string; status?: string; completed?: string };
type Page = { items?: Task[]; nextPageToken?: string };

export const readLists = async (call: Call) => (await call<{ items?: List[] }>(`${API}/users/@me/lists?maxResults=100`)).items ?? [];

/** 같은 이름의 목록을 찾고, 없으면 만들어 lists에도 더한다 */
export async function findList(call: Call, lists: List[], name: string) {
  const same = (t = "") => t.trim().normalize("NFC");
  const old = lists.find((l) => same(l.title) === same(name));
  if (old) return old.id;
  const made = await call<List>(`${API}/users/@me/lists`, { method: "POST", body: { title: name.trim() } });
  lists.push(made);
  return made.id;
}

export const dueField = (due: string | null) => ({ due: due && `${due}T00:00:00.000Z` });
export const addTask = (call: Call, listId: string, title: string, due: string | null, meta: Meta, rest = "") => {
  const notes = writeMeta(rest, meta);
  return call(`${API}/lists/${listId === "@default" ? listId : encodeURIComponent(listId)}/tasks`, { method: "POST", body: { title, ...(due ? dueField(due) : {}), ...(notes ? { notes } : {}) } });
};

export async function readTodos(call: Call) {
  const lists = await readLists(call);
  const weekAgo = new Date(Date.now() - 7 * 86400e3).toISOString();
  const all = await Promise.all(lists.map(async (l) => {
    const read = async (q: Record<string, string>) => {
      const out: Task[] = [];
      const p = new URLSearchParams({ maxResults: "100", ...q });
      for (let i = 0; i < 10; i++) {
        const r = await call<Page>(`${API}/lists/${encodeURIComponent(l.id)}/tasks?${p}`);
        out.push(...(r.items ?? []));
        if (!r.nextPageToken) break;
        p.set("pageToken", r.nextPageToken);
      }
      return out;
    };
    // 안 끝낸 것 전부 + 일주일 안에 끝낸 것
    const [left, done] = await Promise.all([read({ showCompleted: "false" }), read({ showCompleted: "true", showHidden: "true", completedMin: weekAgo })]);
    const both = new Map([...left, ...done.filter((t) => t.status === "completed" && (t.completed ?? "") >= weekAgo)].map((t) => [t.id, t]));
    return [...both.values()].filter((t) => t.title).map((t) => {
      const { time, repeat, alert } = readMeta(t.notes);
      return {
        listId: l.id, id: t.id, title: t.title!, due: t.due?.slice(0, 10) ?? null, done: t.status === "completed", time, repeat, alert,
        ...(l === lists[0] ? {} : { list: l.title ?? "", color: colorOf(l.title ?? "") }), // 기본 목록은 이름을 따로 보여 주지 않는다
      };
    });
  }));
  return { todos: all.flat(), lists: lists.map((l) => ({ id: l.id, name: l.title || "할 일", color: colorOf(l.title ?? "") })) };
}
