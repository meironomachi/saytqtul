import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowRight } from "lucide-react";
import { BookFrame, Spread, useSessionUser } from "@/components/diary/Book";
import { DiaryCalendar } from "@/components/diary/DateBoxes";
import { DiaryNav } from "@/components/diary/DiaryNav";
import { entryDatesOptions } from "@/lib/diary-queries";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "内緒鳴書" },
      { name: "description", content: "손으로 쓴 하루를 옮겨 적고 다시 읽어보는 나만의 일기장" },
      { property: "og:title", content: "内緒鳴書" },
      { property: "og:description", content: "손으로 쓴 하루를 옮겨 적고 다시 읽어보는 나만의 일기장" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const SECTIONS = [
  { to: "/calendar", label: "日記", className: "bg-tab-2 text-tab-foreground" },
  { to: "/habits", label: "習慣", className: "bg-tab-3 text-tab-foreground" },
  { to: "/memos", label: "메모", className: "bg-tab-4 text-tab-4-foreground" },
] as const;

function Index() {
  const navigate = useNavigate();
  const { data: user } = useSessionUser();
  const { data: dates = [] } = useQuery({ ...entryDatesOptions(user?.id ?? ""), enabled: !!user });
  const first = dates[0];

  return (
    <BookFrame>
      <Spread
        left={
          <div className="flex h-full min-h-[420px] rounded-3xl bg-panel p-4 lg:min-h-[620px]">
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-line text-center">
              <h1 className="text-5xl font-semibold tracking-wide sm:text-6xl">内緒鳴書</h1>
              <div className="mt-8 h-px w-28 bg-line" />
              <p className="mt-6 text-sm tabular-nums text-muted-foreground">since {first ? format(first, "yyyy . MM . dd") : "____ . ____ . ____"}</p>
            </div>
          </div>
        }
        right={
          <>
            <h2 className="text-3xl font-semibold lg:mt-6">目次</h2>
            <ul className="mt-8 space-y-4">
              {SECTIONS.map((s) => (
                <li key={s.to}>
                  <Link to={s.to} className={`flex h-16 items-center justify-between rounded-2xl px-6 text-xl transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${s.className}`}>
                    {s.label}<ArrowRight className="size-5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            {user && (
              <div className="mt-8">
                <DiaryNav className="-ml-3" />
                <div className="mt-3 w-fit max-w-full rounded-2xl border p-2">
                  <DiaryCalendar written={dates} onSelect={(d) => navigate({ to: "/calendar", search: { date: format(d, "yyyy-MM-dd") } })} />
                  <p className="px-3 pb-2 text-xs text-muted-foreground">밑줄 친 날은 일기를 옮겨 적은 날이에요</p>
                </div>
              </div>
            )}
          </>
        }
      />
    </BookFrame>
  );
}
