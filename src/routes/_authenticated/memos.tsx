import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AutosaveText, Chip, LoadError, PageTitle, Spread } from "@/components/diary/Book";
import { DateBoxes } from "@/components/diary/DateBoxes";
import { GridPaper } from "@/components/diary/GridPaper";
import { MemoList } from "@/components/diary/MemoList";
import { useAutosave } from "@/hooks/use-autosave";
import { useToday } from "@/hooks/use-today";
import { memosOptions } from "@/lib/diary-queries";
import { isMonth, type Memo } from "@/lib/diary";

export const Route = createFileRoute("/_authenticated/memos")({
  validateSearch: (search: Record<string, unknown>): { month?: string; id?: string } => {
    const id = search['id'];
    return {
      ...(isMonth(search['month']) ? { month: search['month'] } : {}),
      ...(typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? { id } : {}),
    };
  },
  head: () => ({ meta: [{ title: "메모 — 内緒鳴書" }, { name: "description", content: "모눈과 줄에 적는 메모" }] }),
  component: MemosPage,
});

function MemosPage() {
  const { month } = Route.useSearch();
  const today = useToday();
  const open = month ?? today.slice(0, 7);
  return <MonthMemos key={open} month={open} today={today} />;
}

function MonthMemos({ month, today }: { month: string; today: string }) {
  const { user } = Route.useRouteContext();
  const { id: opened } = Route.useSearch();
  const navigate = useNavigate();
  const { data: memos, isError, refetch } = useQuery(memosOptions(user.id));
  const [freshId, setFreshId] = useState(() => crypto.randomUUID() as string);

  function openNew() {
    setFreshId(crypto.randomUUID());
    navigate({ to: "/memos", search: { month } });
  }

  if (isError && !memos) return <LoadError onRetry={() => refetch()} />;
  if (!memos) return null;
  const id = opened ?? freshId;
  const saved = memos.find((m) => m.id === id);
  const list = memos.filter((m) => m.memo_date.startsWith(month));
  const blank: Memo = { id, memo_date: today.startsWith(month) ? today : `${month}-01`, content: "", notes: "" };
  return (
    <>
      <MemoSheet key={id} userId={user.id} data={saved ?? blank} exists={!!saved} onNew={openNew} />
      {list.length > 0 && (
        <section className="border-t border-dashed border-line/60 p-5 sm:p-7">
          <Chip>{Number(month.slice(5))}월의 메모 {list.length}</Chip>
          <MemoList memos={list} current={id} />
        </section>
      )}
    </>
  );
}

function MemoSheet({ userId, data, exists, onNew }: { userId: string; data: Memo; exists: boolean; onNew: () => void }) {
  const qc = useQueryClient();
  const [memo, setMemo] = useState(data);
  const { status, schedule, flush, cancel, busy } = useAutosave<Memo>(async (value) => {
    if (!exists && !value.content.trim() && !value.notes.trim()) return;
    const { error } = await supabase.from("memos").upsert({ ...value, user_id: userId, updated_at: new Date().toISOString() });
    if (error) throw error;
    void qc.invalidateQueries({ queryKey: ["memos", userId] });
  });
  // 다른 기기에서 바뀐 내용은 여기서 적고 있지 않을 때만 받아들인다.
  useEffect(() => { if (exists && !busy()) setMemo(data); }, [data, exists, busy]);

  function change(patch: Partial<Memo>) {
    const next = { ...memo, ...patch };
    setMemo(next);
    schedule(next);
  }

  async function remove() {
    if (!confirm("이 메모를 삭제할까요?")) return;
    await cancel();
    const { error } = await supabase.from("memos").delete().eq("id", memo.id);
    if (error) { toast.error("삭제하지 못했어요."); return; }
    toast.success("삭제했어요");
    onNew();
    void qc.invalidateQueries({ queryKey: ["memos", userId] });
  }

  return (
    <Spread
      left={
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <PageTitle>메모</PageTitle>
            <DateBoxes small date={new Date(`${memo.memo_date}T00:00:00`)} onSelect={(d) => change({ memo_date: format(d, "yyyy-MM-dd") })} />
          </div>
          <GridPaper label="메모 모눈" value={memo.content} onChange={(content) => change({ content })} className="min-h-[640px]" />
        </>
      }
      right={
        <>
          <div className="mb-5 flex min-h-9 items-center justify-end gap-2">
            <AutosaveText status={status} onRetry={flush} />
            {exists && <Button variant="ghost" size="sm" className="text-destructive" onClick={remove}>삭제</Button>}
            <Button variant="outline" size="sm" onClick={onNew}><Plus />새 메모</Button>
          </div>
          <textarea
            aria-label="메모 줄"
            value={memo.notes}
            onChange={(e) => change({ notes: e.target.value })}
            className="lined block min-h-[640px] w-full resize-y bg-transparent px-1 outline-none [field-sizing:content]"
          />
        </>
      }
    />
  );
}
