import { Link } from "@tanstack/react-router";
import type { Memo } from "@/lib/diary";

export function MemoList({ memos, current }: { memos: Memo[]; current?: string }) {
  return (
    <ul className="mt-3 divide-y">
      {memos.map((m) => (
        <li key={m.id}>
          <Link to="/memos" search={{ month: m.memo_date.slice(0, 7), id: m.id }} aria-current={m.id === current ? "page" : undefined} className="flex gap-4 px-2 py-3 hover:bg-accent aria-[current=page]:bg-accent">
            <time className="shrink-0 text-sm tabular-nums text-muted-foreground">{m.memo_date.replaceAll("-", ".")}</time>
            <span className="truncate">{`${m.content}\n${m.notes}`.trim().split("\n")[0]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
