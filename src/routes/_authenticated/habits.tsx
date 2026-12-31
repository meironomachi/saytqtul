import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addMonths, format, getDaysInMonth } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AutosaveText, Chip, LoadError, PageTitle } from "@/components/diary/Book";
import { useAutosave } from "@/hooks/use-autosave";
import { habitMonthOptions } from "@/lib/diary-queries";
import { isMonth, toggleDay, type Habit, type HabitMonth } from "@/lib/diary";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/habits")({
  validateSearch: (search: Record<string, unknown>): { month?: string } => {
    return isMonth(search['month']) ? { month: search['month'] } : {};
  },
  head: () => ({ meta: [{ title: "習慣 — 内緒鳴書" }, { name: "description", content: "한 달의 습관을 동그라미로 채워요" }] }),
  component: HabitsPage,
});

function HabitsPage() {
  const { user } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const month = search.month ?? format(new Date(), "yyyy-MM");
  const first = new Date(`${month}-01T00:00:00`);
  const { data, isError, refetch } = useQuery(habitMonthOptions(user.id, month));
  const move = (n: number) => navigate({ to: "/habits", search: { month: format(addMonths(first, n), "yyyy-MM") }, replace: true });
  const box = "flex h-11 items-center justify-center rounded-xl border border-line px-3 text-lg tabular-nums";

  return (
    <div className="p-5 sm:p-7">
      <PageTitle>習慣</PageTitle>
      <div className="mt-5 flex flex-wrap items-center gap-1.5">
        <span className={cn(box, "min-w-20")}>{first.getFullYear()}</span>年
        <span className={cn(box, "min-w-14")}>{first.getMonth() + 1}</span>月
        <Button variant="ghost" size="icon" className="ml-2" aria-label="지난달" onClick={() => move(-1)}><ChevronLeft /></Button>
        <Button variant="ghost" size="icon" aria-label="다음 달" onClick={() => move(1)}><ChevronRight /></Button>
      </div>
      {isError && !data ? <LoadError onRetry={() => refetch()} /> : data ? <HabitSheet key={month} userId={user.id} month={month} data={data} /> : null}
    </div>
  );
}

function HabitSheet({ userId, month, data }: { userId: string; month: string; data: HabitMonth }) {
  const qc = useQueryClient();
  const [sheet, setSheet] = useState(data);
  const { status, schedule, flush, busy } = useAutosave<HabitMonth>(async (value) => {
    const { error } = await supabase.from("habit_months").upsert({ user_id: userId, month, habits: value.habits, review: value.review, updated_at: new Date().toISOString() });
    if (error) throw error;
    void qc.invalidateQueries({ queryKey: ["habit-month", userId, month] });
    void qc.invalidateQueries({ queryKey: ["habit-months", userId] });
  });
  // 다른 기기에서 바뀐 내용은 여기서 적고 있지 않을 때만 받아들인다.
  useEffect(() => { if (!busy()) setSheet(data); }, [data, busy]);

  function change(next: HabitMonth) { setSheet(next); schedule(next); }
  function setHabit(i: number, habit: Habit) { change({ ...sheet, habits: sheet.habits.map((h, j) => (j === i ? habit : h)) }); }

  async function copyNames() {
    const previous = format(addMonths(new Date(`${month}-01T00:00:00`), -1), "yyyy-MM");
    try {
      const last = await qc.fetchQuery(habitMonthOptions(userId, previous));
      if (!last.habits.some((h) => h.name)) { toast("지난달에 적은 습관이 없어요."); return; }
      change({ ...sheet, habits: sheet.habits.map((h, i) => ({ ...h, name: last.habits[i]?.name ?? "" })) });
    } catch { toast.error("지난달 습관을 불러오지 못했어요."); }
  }

  const count = getDaysInMonth(new Date(`${month}-01T00:00:00`));
  const days = Array.from({ length: count }, (_, i) => i + 1);
  const today = format(new Date(), "yyyy-MM-dd");
  const columns = { gridTemplateColumns: `minmax(9rem, 13rem) repeat(${count}, minmax(1.75rem, 1fr)) 3rem` };

  return (
    <>
      <div className="mt-2 flex min-h-8 items-center justify-end gap-3">
        <AutosaveText status={status} onRetry={flush} />
        {!sheet.habits.some((h) => h.name) && <Button variant="outline" size="sm" onClick={copyNames}>지난달 습관 가져오기</Button>}
      </div>
      <div className="-mx-5 overflow-x-auto px-5 pb-2 sm:-mx-7 sm:px-7">
        <div className="min-w-[68rem] space-y-3">
          <div className="grid items-center text-center text-xs tabular-nums text-muted-foreground" style={columns}>
            <span />
            {days.map((d) => <span key={d} className={cn((d === 1 || d % 5 === 0) && "font-bold text-foreground")}>{d}</span>)}
            <span className="font-bold text-foreground">合計</span>
          </div>
          {sheet.habits.map((h, i) => (
            <div key={i} className="grid items-center" style={columns}>
              <label className={cn("sticky left-0 z-10 mr-2 flex h-11 items-center gap-2 rounded-xl px-3", i % 2 ? "bg-tab-1 text-tab-foreground" : "bg-panel")}>
                <span className="text-sm tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <input
                  aria-label={`${i + 1}번째 습관 이름`}
                  value={h.name}
                  onChange={(e) => setHabit(i, { ...h, name: e.target.value })}
                  className="h-7 w-full min-w-0 border-b border-card bg-transparent outline-none focus:border-primary"
                />
              </label>
              {days.map((d) => {
                const on = h.days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${h.name || `${i + 1}번째 습관`} ${d}일`}
                    onClick={() => setHabit(i, toggleDay(h, d))}
                    className="group flex h-11 cursor-pointer items-center justify-center outline-none"
                  >
                    <span className={cn(
                      "size-[22px] rounded-full border border-line transition-colors group-hover:border-primary group-focus-visible:outline-2 group-focus-visible:outline-ring",
                      today === `${month}-${String(d).padStart(2, "0")}` && "border-2 border-primary",
                      on && "border-tab-4 bg-tab-4",
                    )} />
                  </button>
                );
              })}
              <span className="ml-1 flex h-9 items-center justify-center rounded-xl border border-line tabular-nums">{h.days.length || ""}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-6">
        <Chip htmlFor="habit-review">이번 달 돌아보기</Chip>
        <textarea
          id="habit-review"
          value={sheet.review}
          onChange={(e) => change({ ...sheet, review: e.target.value })}
          className="lined mt-2 block min-h-32 w-full resize-y bg-transparent px-1 outline-none [field-sizing:content]"
        />
      </div>
    </>
  );
}
