// 구글 할 일 목록(Google Tasks)
import { bodyOf, part, Problem, text, withGoogle } from "../server/google.js";

const API = "https://tasks.googleapis.com/tasks/v1";

type Task = { id: string; title?: string; due?: string; status?: string; completed?: string };
type Page = { items?: Task[]; nextPageToken?: string };

export function GET(req: Request) {
  return withGoogle(req, async (call) => {
    const lists = (await call<{ items?: { id: string }[] }>(`${API}/users/@me/lists?maxResults=100`)).items ?? [];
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
      return [...both.values()].filter((t) => t.title).map((t) => ({ listId: l.id, id: t.id, title: t.title!, due: t.due?.slice(0, 10) ?? null, done: t.status === "completed" }));
    }));
    return { todos: all.flat() };
  });
}

export function POST(req: Request) {
  return withGoogle(req, async (call) => {
    const b = await bodyOf(req);
    const due = b.due === null ? undefined : text(b.due, 10);
    if (due && !/^\d{4}-\d\d-\d\d$/.test(due)) throw new Problem(400, "bad");
    await call(`${API}/lists/@default/tasks`, { method: "POST", body: { title: text(b.title, 300), ...(due ? { due: `${due}T00:00:00.000Z` } : {}) } });
  });
}

export function PATCH(req: Request) {
  return withGoogle(req, async (call) => {
    const b = await bodyOf(req);
    if (typeof b.done !== "boolean") throw new Problem(400, "bad");
    await call(`${API}/lists/${part(b.listId)}/tasks/${part(b.id)}`, { method: "PATCH", body: b.done ? { status: "completed" } : { status: "needsAction", completed: null } });
  });
}

export function DELETE(req: Request) {
  return withGoogle(req, async (call) => {
    const b = await bodyOf(req);
    await call(`${API}/lists/${part(b.listId)}/tasks/${part(b.id)}`, { method: "DELETE" });
  });
}
