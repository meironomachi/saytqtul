// 구글 할 일 목록의 읽기, 넣기, 체크, 지우기
import { bodyOf, part, Problem, text, withGoogle } from "../server/google.js";
import { readReminders } from "../server/reminders.js";
import { API, readTodos } from "../server/tasks.js";

export function GET(req: Request) {
  return withGoogle(req, async (call) => {
    const [{ todos }, reminders] = await Promise.all([readTodos(call), readReminders()]);
    return { todos: [...todos, ...reminders] };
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
