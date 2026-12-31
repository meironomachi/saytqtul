import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { BookFrame, useProfile } from "@/components/diary/Book";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();
  const { data: profile } = useProfile(user.id);
  return (
    <BookFrame>
      {profile && !profile.approved ? (
        <div className="px-6 py-24 text-center">
          <h1 className="text-xl font-bold">승인을 기다리고 있어요</h1>
          <p className="mt-2 text-muted-foreground">관리자가 가입을 승인하면 일기를 쓸 수 있어요.</p>
        </div>
      ) : (
        <Outlet />
      )}
    </BookFrame>
  );
}
