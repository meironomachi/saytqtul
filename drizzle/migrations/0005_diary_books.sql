-- 책장: 한 달에 한 권. since 는 표지에 손으로 적는 날짜라 빈칸이 있을 수 있어 글자로 둔다(년.월.일).
CREATE TABLE public.diary_books (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  since text NOT NULL DEFAULT '' CHECK (char_length(since) <= 12),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, month)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diary_books TO authenticated;
GRANT ALL ON public.diary_books TO service_role;
ALTER TABLE public.diary_books ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own diary books all" ON public.diary_books FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.is_approved(auth.uid()))
  WITH CHECK (auth.uid() = user_id AND public.is_approved(auth.uid()));
