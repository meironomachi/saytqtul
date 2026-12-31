import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, format, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Chip, LoadError, PageTitle, Spread, useProfile } from "@/components/diary/Book";
import { CirclePicker } from "@/components/diary/CirclePicker";
import { DateBoxes } from "@/components/diary/DateBoxes";
import { GratitudeBox, OneLine, SleepBox, TodoMemoBox } from "@/components/diary/DayPageFields";
import { GridPaper } from "@/components/diary/GridPaper";
import { useLabels } from "@/components/diary/LabelManager";
import { MoodEditor } from "@/components/diary/MoodEditor";
import { TimetableGrid } from "@/components/diary/TimetableGrid";
import { Photos, removePhotos } from "@/components/diary/Photos";
import { useEntryDraft } from "@/hooks/use-entry-draft";
import { entryDatesOptions } from "@/lib/diary-queries";
import { draftKey, isPageEmpty, normalizePage, RATINGS, readDraft, WEATHER, type Mood, type Timetable, type Weather } from "@/lib/diary";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/calendar")({
  validateSearch: (search: Record<string, unknown>): { date?: string } => {
    const value = typeof search['date'] === "string" ? search['date'] : undefined;
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00`)) ? { date: value } : {};
  },
  head: () => ({
    meta: [
      { title: "日記 — 内緒鳴書" },
      { name: "description", content: "손으로 쓴 하루를 옮겨 적고 다시 읽어요" },
      { property: "og:title", content: "日記 — 内緒鳴書" },
      { property: "og:description", content: "손으로 쓴 하루를 옮겨 적고 다시 읽어요" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CalendarPage,
});

const ymd = (d: Date) => format(d, "yyyy-MM-dd");

const WEEKDAYS = ["月", "火", "水", "木", "金", "土", "日"];

function CalendarPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const selected = search.date ? new Date(`${search.date}T00:00:00`) : new Date();
  const { data: profile } = useProfile(user.id);
  const selectDate = (d: Date) => navigate({ to: "/calendar", search: { date: ymd(d) }, replace: true });
  return <EntryPanel key={ymd(selected)} date={selected} userId={user.id} nickname={profile?.nickname} onSelectDate={selectDate} />;
}

function DateHeader({ date, userId, onSelect }: { date: Date; userId: string; onSelect: (d: Date) => void }) {
  const { data: written = [] } = useQuery(entryDatesOptions(userId));
  const monday = startOfWeek(date, { weekStartsOn: 1 });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>日記</PageTitle>
        <div className="flex items-center">
          <Button variant="ghost" size="icon" aria-label="어제" onClick={() => onSelect(addDays(date, -1))}><ChevronLeft /></Button>
          <Button variant="ghost" size="sm" onClick={() => onSelect(new Date())}>오늘</Button>
          <Button variant="ghost" size="icon" aria-label="내일" onClick={() => onSelect(addDays(date, 1))}><ChevronRight /></Button>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <DateBoxes date={date} written={written} onSelect={onSelect} />
        <div className="flex gap-1.5">
          {WEEKDAYS.map((w, i) => {
            const day = addDays(monday, i);
            const on = ymd(day) === ymd(date);
            return (
              <button
                key={w}
                type="button"
                aria-label={format(day, "M월 d일")}
                aria-current={on ? "date" : undefined}
                onClick={() => onSelect(day)}
                className={cn("flex size-8 cursor-pointer items-center justify-center rounded-full border border-line text-sm hover:bg-accent", on && "border-primary bg-primary font-bold text-primary-foreground hover:bg-primary")}
              >{w}</button>
            );
          })}
        </div>
      </div>
    </>
  );
}

function EntryPanel({ date, userId, nickname, onSelectDate }: { date: Date; userId: string; nickname?: string | undefined; onSelectDate: (d: Date) => void }) {
  const qc = useQueryClient();
  const day = ymd(date);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [moods, setMoods] = useState<Mood[]>([]);
  const [timetable, setTimetable] = useState<Timetable>({});
  const [photos, setPhotos] = useState<string[]>([]);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [page, setPage] = useState(() => normalizePage(null));
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [restored, setRestored] = useState(false);
  const { status, clearDraft } = useEntryDraft(userId, day, { title, content, moods, timetable, photos, weather, page }, ready && editing);
  const [comment, setComment] = useState("");
  const { data: labels = [] } = useLabels();

  const { data: entry, isLoading, isError, refetch } = useQuery({
    queryKey: ["entry", day, userId],
    queryFn: async () =>
      { const { data, error } = await supabase.from("entries").select("*").eq("entry_date", day).eq("user_id", userId).maybeSingle(); if (error) throw error; return data; },
  });

  const { data: comments = [] } = useQuery({
    queryKey: ["comments", entry?.id],
    enabled: !!entry,
    queryFn: async () => {
      if (!entry) return [];
      return (await supabase.from("comments").select("*").eq("entry_id", entry.id).order("created_at")).data ?? [];
    },
  });

  function resetFromEntry() {
    setTitle(entry?.title ?? "");
    setContent(entry?.content ?? "");
    setMoods((entry?.moods as Mood[] | undefined) ?? []);
    setTimetable((entry?.timetable as Timetable | undefined) ?? {});
    setPhotos(entry?.photos ?? []);
    setWeather((entry?.weather as Weather | null) ?? null);
    setPage(normalizePage(entry?.page));
  }

  useEffect(() => {
    if (isLoading || isError || ready) return;
    resetFromEntry();
    let draft = null;
    try { draft = readDraft(localStorage.getItem(draftKey(userId, day)), entry?.updated_at); } catch { /* Local drafts are optional. */ }
    if (draft) {
      setTitle(draft.title); setContent(draft.content); setMoods(draft.moods); setTimetable(draft.timetable); setPhotos(draft.photos); setWeather(draft.weather); setPage(draft.page);
      setRestored(true); setEditing(true);
    } else setEditing(!entry);
    setReady(true);
  }, [entry, isLoading, isError, ready, day, userId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (!title.trim() && !content.trim() && !weather && !moods.length && !photos.length && !Object.keys(timetable).length && isPageEmpty(page)) {
      toast.error("한 칸이라도 적어 주세요.");
      return;
    }
    if (saving) return;
    setSaving(true);
    // page 칸이 비어 있으면 보내지 않아, 0004 마이그레이션 전의 DB에서도 모눈 글은 저장된다.
    const withPage = !isPageEmpty(page) || (!!entry && "page" in entry);
    const fields = { title, content, moods, timetable, photos, weather, ...(withPage ? { page } : {}) };
    const res = entry
      ? await supabase.from("entries").update({ ...fields, updated_at: new Date().toISOString() }).eq("id", entry.id)
      : await supabase.from("entries").insert({ ...fields, entry_date: day, user_id: userId });
    setSaving(false);
    if (res.error) {
      toast.error("저장하지 못했어요.");
      return;
    }
    toast.success("저장했어요");
    clearDraft(); setRestored(false);
    setEditing(false);
    qc.invalidateQueries({ queryKey: ["entry", day] });
    qc.invalidateQueries({ queryKey: ["entry-dates"] });
    qc.invalidateQueries({ queryKey: ["diary-entries"] });
  }

  async function removeEntry() {
    if (!entry || !confirm("이 날의 일기를 삭제할까요? 댓글과 사진도 함께 지워져요.")) return;
    const { error } = await supabase.from("entries").delete().eq("id", entry.id);
    if (error) { toast.error("삭제하지 못했어요."); return; }
    await removePhotos(entry.photos ?? []);
    toast.success("삭제했어요");
    clearDraft(); setRestored(false);
    setTitle(""); setContent(""); setMoods([]); setTimetable({}); setPhotos([]); setWeather(null); setPage(normalizePage(null)); setEditing(true);
    qc.invalidateQueries({ queryKey: ["entry", day] });
    qc.invalidateQueries({ queryKey: ["entry-dates"] });
    qc.invalidateQueries({ queryKey: ["diary-entries"] });
  }

  async function addComment() {
    if (!comment.trim() || !entry) return;
    const { error } = await supabase.from("comments").insert({ entry_id: entry.id, content: comment, user_id: userId });
    if (error) {
      toast.error("댓글을 달지 못했어요.");
      return;
    }
    setComment("");
    qc.invalidateQueries({ queryKey: ["comments", entry.id] });
  }

  async function removeComment(id: string) {
    await supabase.from("comments").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["comments", entry?.id] });
  }

  const header = <DateHeader date={date} userId={userId} onSelect={onSelectDate} />;
  if (isError && !entry) return <div className="p-5 sm:p-7">{header}<LoadError onRetry={() => refetch()} /></div>;
  if (!ready) return <div className="p-5 sm:p-7">{header}</div>;

  const readOnly = !editing;
  // 종이에는 네 가지만 있다. 예전에 '바람'으로 적은 날에만 다섯 번째 칸을 보여 준다.
  const weathers = WEATHER.filter((w) => w.id !== "windy" || weather === "windy");
  const draftText = status === "error" ? "임시저장을 사용할 수 없어요. 저장 버튼으로 저장해 주세요." : status === "pending" ? "임시저장 중…" : status === "saved" ? "이 기기에 임시저장됨" : restored ? "임시저장한 내용을 불러왔어요" : "";

  return (
    <>
      <Spread
        left={
          <div className="space-y-5">
            {header}
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
              <CirclePicker label="天氣" options={weathers} value={weather} onChange={setWeather} readOnly={readOnly} />
              <CirclePicker label="氣分" options={RATINGS} value={page.rating} onChange={(rating) => setPage({ ...page, rating })} readOnly={readOnly} />
              <SleepBox page={page} onChange={setPage} readOnly={readOnly} />
            </div>
            <OneLine value={title} onChange={setTitle} readOnly={readOnly} />
            <div>
              <Chip>日記</Chip>
              <GridPaper label="일기 모눈" value={content} onChange={setContent} readOnly={readOnly} placeholder="손으로 쓴 일기를 여기에 옮겨 적어요" className="mt-2" />
            </div>
            <GratitudeBox page={page} onChange={setPage} readOnly={readOnly} />
          </div>
        }
        right={
          <div className="flex h-full flex-col gap-6">
            <h2 className="text-3xl font-semibold">時間記録</h2>
            <TimetableGrid labels={labels} value={timetable} notes={page.timeNotes} onChange={(next, timeNotes) => { setTimetable(next); setPage((p) => ({ ...p, timeNotes })); }} readOnly={readOnly} />
            <div className="grid flex-1 gap-4 sm:grid-cols-2">
              <Photos userId={userId} paths={photos} onChange={setPhotos} readOnly={readOnly} />
              <TodoMemoBox page={page} onChange={setPage} readOnly={readOnly} />
            </div>
          </div>
        }
      />
      {(editing || moods.length > 0 || entry) && (
        <div className="grid gap-8 border-t border-dashed border-line/60 p-5 sm:p-7 lg:grid-cols-2 lg:gap-14">
          {editing || moods.length > 0 ? <MoodEditor labels={labels} moods={moods} onChange={setMoods} readOnly={readOnly} /> : <div className="hidden lg:block" />}
          {entry && (
            <section>
              <h2 className="mb-3 font-bold">댓글 {comments.length}</h2>
              <ul className="space-y-3">
                {comments.map((c) => (
                  <li key={c.id} className="rounded-xl bg-panel px-4 py-3 text-sm">
                    <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                      <span>{nickname || "나"} · {format(new Date(c.created_at), "M.d HH:mm")}</span>
                      <button type="button" onClick={() => removeComment(c.id)} className="hover:text-destructive">삭제</button>
                    </div>
                    <p className="whitespace-pre-wrap">{c.content}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <Input
                  placeholder="댓글 달기"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && addComment()}
                />
                <Button variant="outline" onClick={addComment}>등록</Button>
              </div>
            </section>
          )}
        </div>
      )}
      <div className="sticky bottom-0 z-20 flex min-h-14 items-center justify-end gap-2 rounded-b-2xl border-t bg-card/95 px-5 py-2 sm:px-7">
        <p role="status" className="mr-auto text-xs text-muted-foreground">{editing ? draftText : ""}</p>
        {editing ? (
          <>
            {entry && <Button variant="ghost" onClick={() => { clearDraft(); setRestored(false); resetFromEntry(); setEditing(false); }}>취소</Button>}
            <Button onClick={save} disabled={saving}>{saving ? "저장 중…" : "저장"}</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" className="text-destructive" onClick={removeEntry}>삭제</Button>
            <Button variant="outline" onClick={() => setEditing(true)}>수정</Button>
          </>
        )}
      </div>
    </>
  );
}
