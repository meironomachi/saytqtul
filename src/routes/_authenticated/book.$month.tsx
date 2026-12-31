import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AutosaveText, bookLinks, Spread } from "@/components/diary/Book";
import { DiaryCalendar } from "@/components/diary/DateBoxes";
import { useAutosave } from "@/hooks/use-autosave";
import { useToday } from "@/hooks/use-today";
import { entryDatesOptions, sinceOptions } from "@/lib/diary-queries";
import { isMonth } from "@/lib/diary";

export const Route = createFileRoute("/_authenticated/book/$month")({
  beforeLoad: ({ params }) => { if (!isMonth(params.month)) throw redirect({ to: "/" }); },
  head: ({ params }) => ({ meta: [{ title: `${params.month} — 内緒鳴書` }, { name: "description", content: "한 달 일기장의 표지와 목차" }] }),
  component: BookPage,
});

function BookPage() {
  const { user } = Route.useRouteContext();
  const { month } = Route.useParams();
  const navigate = useNavigate();
  const today = useToday();
  const { data: dates = [] } = useQuery(entryDatesOptions(user.id));
  const { data: since, isError, refetch } = useQuery(sinceOptions(user.id, month));

  return (
    <Spread
      left={
        <div className="flex h-full min-h-[420px] rounded-3xl bg-panel p-4 lg:min-h-[620px]">
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-line text-center">
            <h1 className="text-5xl font-semibold tracking-wide sm:text-6xl">内緒鳴書</h1>
            <p className="mt-4 text-lg tabular-nums">{month}</p>
            <div className="mt-6 h-px w-28 bg-line" />
            <div className="mt-6 min-h-14">
              {since !== undefined ? <SinceField key={month} userId={user.id} month={month} data={since} />
                : isError ? <button type="button" className="text-sm text-destructive underline" onClick={() => refetch()}>since 날짜를 불러오지 못했어요 · 다시 시도</button> : null}
            </div>
          </div>
        </div>
      }
      right={
        <>
          <h2 className="text-3xl font-semibold lg:mt-6">目次</h2>
          <ul className="mt-8 space-y-4">
            {bookLinks(month, today).slice(1).map(({ label, className, link }) => (
              <li key={label}>
                <Link {...link} className={`flex h-16 items-center justify-between rounded-2xl px-6 text-xl transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${className}`}>
                  {label}<ArrowRight className="size-5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-8 w-fit max-w-full rounded-2xl border p-2">
            <DiaryCalendar month={new Date(`${month}-01T00:00:00`)} written={dates} onSelect={(d) => navigate({ to: "/calendar", search: { date: format(d, "yyyy-MM-dd") } })} />
            <p className="px-3 pb-2 text-xs text-muted-foreground">밑줄 친 날은 일기를 옮겨 적은 날이에요</p>
          </div>
        </>
      }
    />
  );
}

const PARTS = [{ label: "년", length: 4 }, { label: "월", length: 2 }, { label: "일", length: 2 }];

/** 표지의 since ____ . ____ . ____ 에 손으로 적는 날짜 */
function SinceField({ userId, month, data }: { userId: string; month: string; data: string }) {
  const qc = useQueryClient();
  const [since, setSince] = useState(data);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const { status, schedule, flush, busy } = useAutosave<string>(async (value) => {
    const { error } = await supabase.from("diary_books").upsert({ user_id: userId, month, since: value, updated_at: new Date().toISOString() });
    if (error) throw error;
    void qc.invalidateQueries({ queryKey: ["since", userId, month] });
  });
  useEffect(() => { if (!busy()) setSince(data); }, [data, busy]);

  const parts = PARTS.map((_, i) => since.split(".")[i] ?? "");
  function change(i: number, raw: string) {
    const value = raw.replace(/\D/g, "").slice(0, PARTS[i]?.length);
    const next = parts.map((p, j) => (j === i ? value : p)).join(".");
    setSince(next);
    schedule(next);
    if (value.length === PARTS[i]?.length && value !== parts[i]) inputs.current[i + 1]?.focus();
  }

  return (
    <>
      <div role="group" aria-label="일기를 적기 시작한 날짜" className="flex items-end justify-center gap-1.5 tabular-nums">
        <span className="mr-1">since</span>
        {PARTS.map((p, i) => (
          <span key={p.label} className="flex items-end gap-1.5">
            {i > 0 && "."}
            <input
              ref={(el) => { inputs.current[i] = el; }}
              aria-label={`시작한 ${p.label}`}
              inputMode="numeric"
              autoComplete="off"
              value={parts[i]}
              onChange={(e) => change(i, e.target.value)}
              className="w-12 border-b border-muted-foreground bg-transparent text-center outline-none focus:border-primary focus:bg-card/50"
            />
          </span>
        ))}
      </div>
      <div className="mt-2 min-h-4"><AutosaveText status={status} onRetry={flush} /></div>
    </>
  );
}
