import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export type AutosaveStatus = "saving" | "saved" | "error" | null;

/** 마지막 값을 잠시 모았다가 순서대로 저장한다. 화면을 떠날 때 남은 값도 저장한다. */
export function useAutosave<T>(save: (value: T) => Promise<void>, delay = 700) {
  const [status, setStatus] = useState<AutosaveStatus>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  const pending = useRef<{ value: T } | null>(null);
  const running = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return chain.current;
    pending.current = null;
    running.current += 1;
    chain.current = chain.current.then(async () => {
      try {
        await saveRef.current(next.value);
        if (!pending.current) setStatus("saved");
      } catch {
        // 실패한 값은 버리지 않고 다음 저장 때 다시 보낸다.
        pending.current ??= next;
        setStatus("error");
        toast.error("저장하지 못했어요.");
      } finally {
        running.current -= 1;
      }
    });
    return chain.current;
  }, []);

  const schedule = useCallback((value: T) => {
    pending.current = { value };
    setStatus("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, delay);
  }, [flush, delay]);

  /** 대기 중인 저장을 버리고, 이미 보낸 저장이 끝나기를 기다린다. */
  const cancel = useCallback(() => {
    window.clearTimeout(timer.current);
    pending.current = null;
    return chain.current;
  }, []);

  const busy = useCallback(() => pending.current !== null || running.current > 0, []);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") void flush(); };
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onHide); void flush(); };
  }, [flush]);

  return { status, schedule, flush, cancel, busy };
}
