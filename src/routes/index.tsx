import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { BookFrame, PageTitle, useProfile, useSessionUser } from "@/components/diary/Book";
import { DiaryNav } from "@/components/diary/DiaryNav";
import { useToday } from "@/hooks/use-today";
import { entryDatesOptions, habitMonthListOptions, memosOptions } from "@/lib/diary-queries";
import { shelfMonths } from "@/lib/diary";
import { cn } from "@/lib/utils";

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
  component: ShelfPage,
});

function ShelfPage() {
  const { data: user, isPending } = useSessionUser();
  const { data: profile } = useProfile(user?.id);
  return (
    <BookFrame tabs={false}>
      <div className="p-5 sm:p-8">
        {isPending ? null : !user ? (
          <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
            <h1 className="text-5xl font-semibold tracking-wide sm:text-6xl">内緒鳴書</h1>
            <Button asChild className="mt-10 px-8"><Link to="/auth">로그인</Link></Button>
          </div>
        ) : profile && !profile.approved ? (
          <div className="py-24 text-center">
            <h1 className="text-xl font-bold">승인을 기다리고 있어요</h1>
            <p className="mt-2 text-muted-foreground">관리자가 가입을 승인하면 일기를 쓸 수 있어요.</p>
          </div>
        ) : (
          <Shelf userId={user.id} />
        )}
      </div>
    </BookFrame>
  );
}

const COVERS = ["bg-tab-1 text-tab-foreground", "bg-tab-2 text-tab-foreground", "bg-tab-3 text-tab-foreground", "bg-tab-4 text-tab-4-foreground"];

/** 첫 기록이 있는 달부터 이번 달까지 한 달에 한 권씩 꽂힌다. */
function Shelf({ userId }: { userId: string }) {
  const thisMonth = useToday().slice(0, 7);
  const entries = useQuery(entryDatesOptions(userId));
  const memos = useQuery(memosOptions(userId));
  const habits = useQuery(habitMonthListOptions(userId));
  if (entries.isPending) return null;

  const written = (entries.data ?? []).map((d) => format(d, "yyyy-MM"));
  const months = shelfMonths([...written, ...(memos.data ?? []).map((m) => m.memo_date.slice(0, 7)), ...(habits.data ?? [])], thisMonth);
  const years = [...new Set(months.map((m) => m.slice(0, 4)))].reverse();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>内緒鳴書</PageTitle>
        <DiaryNav className="" />
      </div>
      {entries.isError && <p role="alert" className="mt-4 text-sm text-destructive">지난 기록을 불러오지 못해 이번 달만 보여요. <button type="button" className="underline" onClick={() => entries.refetch()}>다시 시도</button></p>}
      {years.map((year) => (
        <section key={year} className="mt-8">
          <h2 className="text-lg tabular-nums text-muted-foreground">{year}年</h2>
          <ul className="shelf mt-2 grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] px-3 sm:px-6">
            {months.filter((m) => m.startsWith(year)).map((m) => {
              const count = written.filter((w) => w === m).length;
              return (
                <li key={m} className="flex h-60 items-end justify-center pb-3">
                  <Link
                    to="/book/$month"
                    params={{ month: m }}
                    aria-label={`${year}년 ${Number(m.slice(5))}월 일기장, 일기 ${count}편`}
                    className={cn("relative flex h-44 w-32 flex-col items-center justify-center rounded-l-sm rounded-r-xl pl-3 shadow-paper transition-transform hover:-translate-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none", COVERS[(Number(m.slice(5)) - 1) % COVERS.length])}
                  >
                    <span aria-hidden className="absolute inset-y-0 left-0 w-3 rounded-l-sm bg-black/10" />
                    <span aria-hidden className="absolute inset-y-2 left-5 right-2 rounded-lg border border-dashed border-current opacity-35" />
                    <span className="text-xl font-bold tabular-nums">{m}</span>
                    <span className="mt-2 text-xs">{m === thisMonth ? "이번 달" : `${count}편`}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
