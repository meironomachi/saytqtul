// 애플 미리 알림 사본. Claude가 미리 알림을 읽을 때마다 Supabase 표(planner_reminders)를 갈아 끼운다.
// 표는 RLS를 켜고 정책을 두지 않아서, 서버의 비밀 키로만 읽힌다. 환경변수가 없으면 그냥 건너뛴다.
type Row = { id: string; list: string; title: string; due: string | null; due_time: string | null };
export type Reminder = { id: string; listId: string; title: string; due: string | null; done: false; from: "reminders"; list: string; time: string | null };

export async function readReminders(): Promise<Reminder[]> {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) return [];
  try {
    const res = await fetch(`${url}/rest/v1/planner_reminders?select=id,list,title,due,due_time&order=sort.asc`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!res.ok) { console.error("reminders", res.status); return []; }
    const rows = (await res.json()) as Row[];
    return rows.map((r) => ({ id: `r-${r.id}`, listId: "", title: r.title, due: r.due, done: false, from: "reminders", list: r.list, time: r.due_time?.slice(0, 5) ?? null }));
  } catch {
    console.error("reminders", "fetch");
    return [];
  }
}
