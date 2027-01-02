// 구글 할 일 목록의 읽기, 넣기, 체크, 지우기
import { bodyOf, part, Problem, text, originOf, withGoogle } from "../server/google.js";
import { hasStore, load, send } from "../server/push.js";
import { LIST, markReminder, readReminders } from "../server/reminders.js";
import { readSkips, setSkip, skipKey } from "../server/skips.js";
import { API, readTodos } from "../server/tasks.js";

export function GET(req: Request) {
  return withGoogle(req, async (call) => {
    const [{ todos }, reminders, skips] = await Promise.all([readTodos(call), readReminders(), readSkips()]);
    return { todos: [...todos, ...reminders].map((t) => ({ ...t, skipped: skips.get(skipKey(t)) ?? null })) };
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
  return withGoogle(req, async (call, _s, e) => {
    const b = await bodyOf(req);
    if ("skip" in b) return setSkip(skipKey({ listId: text(b.listId), id: text(b.id) }), b.skip);
    if (typeof b.done !== "boolean") throw new Problem(400, "bad");
    if (b.listId === LIST) {
      await markReminder(text(b.id), b.done ? "done" : null);
      // 아이폰 미리 알림은 여기서 못 바꾸므로, 직접 체크하라고 바로 알린다. 못 보내도 체크는 그대로 둔다
      if (b.done && hasStore()) {
        const title = text(b.title, 500);
        const list = typeof b.list === "string" && b.list ? ` (${b.list.slice(0, 100)})` : "";
        const subs = (await load(e).catch(() => null))?.subs ?? [];
        await Promise.all(subs.map((x) => send(x, { title: "미리 알림에서도 체크하세요", body: `${title}${list}` }, originOf(req), e)));
      }
      return;
    }
    await call(`${API}/lists/${part(b.listId)}/tasks/${part(b.id)}`, { method: "PATCH", body: b.done ? { status: "completed" } : { status: "needsAction", completed: null } });
  });
}

export function DELETE(req: Request) {
  return withGoogle(req, async (call) => {
    const b = await bodyOf(req);
    if (b.listId === LIST) return markReminder(text(b.id), "hidden");
    await call(`${API}/lists/${part(b.listId)}/tasks/${part(b.id)}`, { method: "DELETE" });
  });
}
