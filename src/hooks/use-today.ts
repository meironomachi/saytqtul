import { useEffect, useState } from "react";
import { format } from "date-fns";

const now = () => format(new Date(), "yyyy-MM-dd");

/** 오늘 날짜. 화면을 켜 둔 채 자정이나 달이 바뀌어도 따라간다. */
export function useToday() {
  const [today, setToday] = useState(now);
  useEffect(() => {
    const update = () => setToday(now());
    const timer = window.setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", update); };
  }, []);
  return today;
}
