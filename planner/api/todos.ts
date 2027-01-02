// 구글 할 일 목록의 읽기, 넣기, 고치기, 체크, 지우기
import { bodyOf, part, Problem, text, originOf, withGoogle } from "../server/google.js";
import { dateOf, metaOf, nextDue, readMeta, writeMeta } from "../server/meta.js";
import { hasStore, load, send } from "../server/push.js";
import { LIST, markReminder, moveReminders, readReminders } from "../server/reminders.js";
import { readSkips, setSkip, skipKey } from "../server/skips.js";
import { change } from "../server/timed.js";
import { addTask, API, dueField, findList, readLists, readTodos, type Task } from "../server/tasks.js";

export function GET(req: Request) {
  return withGoogle(req, async (call) => {
    const [{ todos, lists }, reminders, skips] = await Promise.all([readTodos(call), readReminders(), readSkips()]);
    return { lists, todos: [...todos, ...reminders].map((t) => ({ ...t, skipped: skips.get(skipKey(t)) ?? null })) };
  });
}

export function POST(req: Request) {
  return change(req, async (call) => {
    const b = await bodyOf(req);
    if (b.move === true) return moveReminders(call);
    const due = dateOf(b.due);
    const title = text(b.title, 300);
    const meta = metaOf(b, due);
    const listId = b.newList ? await findList(call, await readLists(call), text(b.newList, 60)) : b.listId ? text(b.listId) : "@default";
    await addTask(call, listId, title, due, meta);
  });
}

export function PATCH(req: Request) {
  return change(req, async (call, _s, e) => {
    const b = await bodyOf(req);
    if ("skip" in b) return setSkip(skipKey({ listId: text(b.listId), id: text(b.id) }), b.skip);
    if ("due" in b) { // 고치기. time이 없으면(끝낸 반복을 되돌릴 때) 날짜만 바꾼다
      const at = `${API}/lists/${part(b.listId)}/tasks/${part(b.id)}`;
      const due = dateOf(b.due);
      const title = "title" in b ? { title: text(b.title, 300) } : {};
      const notes = "time" in b ? { notes: writeMeta(readMeta((await call<Task>(at)).notes).rest, metaOf(b, due)) } : {};
      const to = b.newList ? await findList(call, await readLists(call), text(b.newList, 60)) : b.to ? text(b.to) : b.listId;
      await call(at, { method: "PATCH", body: { ...title, ...dueField(due), ...notes } });
      if (to !== b.listId) await call(`${at}/move?destinationTasklist=${part(to)}`, { method: "POST" });
      return;
    }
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
    const at = `${API}/lists/${part(b.listId)}/tasks/${part(b.id)}`;
    if (b.done && b.repeat) { // 반복하는 일은 끝내는 대신 다음 날짜로 넘긴다
      const t = await call<Task>(at);
      const meta = readMeta(t.notes);
      if (meta.repeat && t.due) {
        const next = nextDue(t.due.slice(0, 10), meta, dateOf(b.today) ?? "");
        await call(at, { method: "PATCH", body: dueField(next) });
        if (hasStore()) await setSkip(skipKey({ listId: text(b.listId), id: text(b.id) }), null).catch(() => {});
        return { next };
      }
    }
    await call(at, { method: "PATCH", body: b.done ? { status: "completed" } : { status: "needsAction", completed: null } });
  });
}

export function DELETE(req: Request) {
  return change(req, async (call) => {
    const b = await bodyOf(req);
    if (b.listId === LIST) return markReminder(text(b.id), "hidden");
    await call(`${API}/lists/${part(b.listId)}/tasks/${part(b.id)}`, { method: "DELETE" });
  });
}
