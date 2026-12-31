import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";
import type { AutosaveStatus } from "@/hooks/use-autosave";

const TABS = [
  { to: "/", label: "目次", className: "bg-tab-1 text-tab-foreground" },
  { to: "/calendar", label: "日記", className: "bg-tab-2 text-tab-foreground" },
  { to: "/habits", label: "習慣", className: "bg-tab-3 text-tab-foreground" },
  { to: "/memos", label: "메모", className: "bg-tab-4 text-tab-4-foreground" },
] as const;

export function useSessionUser() {
  return useQuery({
    queryKey: ["session-user"],
    queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null,
  });
}

export function useProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ["profile", userId],
    enabled: !!userId,
    queryFn: async () => (await supabase.from("profiles").select("nickname, approved").eq("id", userId ?? "").maybeSingle()).data,
  });
}

function AccountBar() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: user } = useSessionUser();
  const { data: profile } = useProfile(user?.id);
  const { data: isAdmin } = useQuery({
    queryKey: ["is-admin", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", user?.id ?? "").eq("role", "admin");
      return (data ?? []).length > 0;
    },
  });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex h-9 items-center justify-end gap-1 text-sm text-muted-foreground">
      {user && (
        <>
          <span className="mr-2 truncate">{profile?.nickname || user.email}</span>
          {isAdmin && <Button asChild variant="ghost" size="sm"><Link to="/admin">가입 승인</Link></Button>}
          <Button variant="ghost" size="sm" onClick={signOut}>로그아웃</Button>
        </>
      )}
      <ThemeToggle />
    </div>
  );
}

/** 모든 화면을 감싸는 책: 종이 한 장과 오른쪽 색인 탭(좁은 화면에서는 위쪽). */
export function BookFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1400px] px-3 pb-10 pt-2 sm:px-5">
      <AccountBar />
      <div className="mt-1 flex flex-col lg:flex-row">
        <main className="paper relative z-10 order-2 min-h-[70vh] min-w-0 flex-1 lg:order-1 lg:min-h-[calc(100vh-6rem)]">{children}</main>
        <nav aria-label="색인" className="order-1 flex gap-1.5 px-3 lg:order-2 lg:flex-col lg:px-0 lg:pt-14">
          {TABS.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              aria-label={t.label}
              activeOptions={{ exact: t.to === "/", includeSearch: false }}
              className={cn(
                "flex h-10 flex-1 items-center justify-center rounded-t-xl text-base transition-[margin,padding] focus-visible:outline-2 focus-visible:outline-ring lg:h-32 lg:w-14 lg:flex-none lg:flex-col lg:rounded-l-none lg:rounded-r-xl lg:text-lg lg:leading-6",
                t.className,
              )}
              activeProps={{ className: "font-bold lg:w-16" }}
              inactiveProps={{ className: "mt-1.5 h-[34px] opacity-85 hover:opacity-100 lg:mt-0" }}
            >
              {[...t.label].map((c) => <span key={c} aria-hidden>{c}</span>)}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}

/** 펼친 두 쪽. 가운데에 접힌 자리 점선이 있다. */
export function Spread({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className="grid lg:grid-cols-2">
      <div className="min-w-0 border-dashed border-line/60 p-5 sm:p-7 lg:border-r">{left}</div>
      <div className="min-w-0 border-t border-dashed border-line/60 p-5 sm:p-7 lg:border-t-0">{right}</div>
    </div>
  );
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-3xl font-semibold">{children}</h1>;
}

export function Chip({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  const className = "inline-block shrink-0 rounded-full bg-panel px-3 py-1 text-sm font-bold";
  return htmlFor ? <label htmlFor={htmlFor} className={className}>{children}</label> : <h2 className={className}>{children}</h2>;
}

/** 밑줄 위에 적는 한 줄 */
export const lineInput = "h-8 w-full min-w-0 rounded-none border-0 border-b border-line bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground/60 focus:border-primary read-only:focus:border-line";

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="p-10 text-center" role="alert">
      <p className="font-bold">기록을 불러오지 못했어요</p>
      <p className="mt-2 text-sm text-muted-foreground">인터넷 연결을 확인하고 다시 시도해 주세요.</p>
      <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>다시 시도</Button>
    </div>
  );
}

export function AutosaveText({ status, onRetry }: { status: AutosaveStatus; onRetry: () => void }) {
  return (
    <p role="status" className="text-xs text-muted-foreground">
      {status === "saving" ? "저장 중…" : status === "saved" ? "저장됨" : status === "error" ? <button type="button" className="text-destructive underline" onClick={onRetry}>저장 안 됨 · 다시 시도</button> : null}
    </p>
  );
}
