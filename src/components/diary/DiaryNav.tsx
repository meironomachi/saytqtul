import { Link } from "@tanstack/react-router";
import { ChartNoAxesCombined, List, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

const LINKS = [
  { to: "/search", label: "검색", icon: Search },
  { to: "/timeline", label: "타임라인", icon: List },
  { to: "/reports", label: "월간 리포트", icon: ChartNoAxesCombined },
] as const;

/** 옮겨 적은 기록을 다시 찾아보는 화면들 */
export function DiaryNav({ className = "mb-8 border-b pb-3" }: { className?: string }) {
  return (
    <nav aria-label="기록 찾아보기" className={`flex flex-wrap gap-1 ${className}`}>
      {LINKS.map(({ to, label, icon: Icon }) => (
        <Button key={to} asChild variant="ghost" size="sm">
          <Link to={to} activeProps={{ className: "bg-panel" }}><Icon className="size-4" />{label}</Link>
        </Button>
      ))}
    </nav>
  );
}
