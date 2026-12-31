import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { normalizeHabits, normalizePage, type DiaryRecord, type HabitMonth, type Memo, type Mood, type Timetable, type Weather } from "@/lib/diary";

export function diaryEntriesOptions(userId: string) {
  return queryOptions({
    queryKey: ["diary-entries", userId],
    queryFn: async (): Promise<DiaryRecord[]> => {
      const { data, error } = await supabase.from("entries").select("*").eq("user_id", userId).order("entry_date", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((e) => ({ ...e, moods: e.moods as Mood[], timetable: e.timetable as Timetable, weather: e.weather as Weather | null, page: normalizePage(e.page) }));
    },
  });
}

export function habitMonthOptions(userId: string, month: string) {
  return queryOptions({
    queryKey: ["habit-month", userId, month],
    queryFn: async (): Promise<HabitMonth> => {
      const { data, error } = await supabase.from("habit_months").select("habits, review").eq("user_id", userId).eq("month", month).maybeSingle();
      if (error) throw error;
      return { habits: normalizeHabits(data?.habits), review: data?.review ?? "" };
    },
  });
}

export function memosOptions(userId: string) {
  return queryOptions({
    queryKey: ["memos", userId],
    queryFn: async (): Promise<Memo[]> => {
      const { data, error } = await supabase.from("memos").select("id, memo_date, content, notes").eq("user_id", userId).order("memo_date", { ascending: false }).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** 일기를 쓴 날짜(오래된 순) */
export function entryDatesOptions(userId: string) {
  return queryOptions({
    queryKey: ["entry-dates", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("entries").select("entry_date").eq("user_id", userId).order("entry_date");
      if (error) throw error;
      return (data ?? []).map((r) => new Date(r.entry_date + "T00:00:00"));
    },
  });
}

/** 습관표를 적은 달 */
export function habitMonthListOptions(userId: string) {
  return queryOptions({
    queryKey: ["habit-months", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("habit_months").select("month").eq("user_id", userId);
      if (error) throw error;
      return (data ?? []).map((r) => r.month);
    },
  });
}

export function sinceOptions(userId: string, month: string) {
  return queryOptions({
    queryKey: ["since", userId, month],
    queryFn: async () => {
      const { data, error } = await supabase.from("diary_books").select("since").eq("user_id", userId).eq("month", month).maybeSingle();
      if (error) throw error;
      return data?.since ?? "";
    },
  });
}
