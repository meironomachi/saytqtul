-- 종이 일기장(內緒鳴書) 양식: 한 줄·모눈 외의 칸(氣分, 睡眠, 感謝, 할 일, 메모)
ALTER TABLE public.entries ADD COLUMN page jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 習慣: 한 달에 한 장
CREATE TABLE public.habit_months (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  habits jsonb NOT NULL DEFAULT '[]'::jsonb,
  review text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, month)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.habit_months TO authenticated;
GRANT ALL ON public.habit_months TO service_role;
ALTER TABLE public.habit_months ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own habit months all" ON public.habit_months FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.is_approved(auth.uid()))
  WITH CHECK (auth.uid() = user_id AND public.is_approved(auth.uid()));

-- 메모: 왼쪽 모눈(content), 오른쪽 줄(notes)
CREATE TABLE public.memos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  memo_date date NOT NULL,
  content text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX memos_user_date ON public.memos(user_id, memo_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.memos TO authenticated;
GRANT ALL ON public.memos TO service_role;
ALTER TABLE public.memos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own memos all" ON public.memos FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.is_approved(auth.uid()))
  WITH CHECK (auth.uid() = user_id AND public.is_approved(auth.uid()));
