import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** 손글씨 일기의 모눈 칸을 옮겨 적는 자리. 읽을 때도 같은 모눈 위에 보인다. */
export function GridPaper({ value, onChange, readOnly, label, placeholder, className }: { value: string; onChange?: (v: string) => void; readOnly?: boolean; label: string; placeholder?: string; className?: string }) {
  const paper = cn("grid-paper min-h-[448px] px-4 py-0 text-base leading-8", className);
  if (readOnly) return <div aria-label={label} role="group" className={cn(paper, "whitespace-pre-wrap break-words")}>{value}</div>;
  return (
    <Textarea
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
      className={cn(paper, "resize-y rounded-none border-l-0 border-t-0 border-grid shadow-none [field-sizing:content] md:text-base md:leading-8")}
    />
  );
}
