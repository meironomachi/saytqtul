"use client";
// 어느 화면에서나 쓰는 작은 부품: 단추, 입력칸, 알약, 나눠 보기, 시트, 팝업, 알림 글
import { useCallback, useEffect, useRef, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./Icon";

/** 화면에서 가장 중요한 단추. 한 화면(또는 시트)에 하나만 */
export function PrimaryButton({ children, disabled, type = "button", onClick }: { children: ReactNode; disabled?: boolean; type?: "submit" | "button"; onClick?: () => void }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className="press h-12 w-full rounded-lg bg-[var(--accent)] text-[16px] font-bold text-white disabled:opacity-40">
      {children}
    </button>
  );
}

/** 조용한 단추. danger는 지우기처럼 되돌리기 어려운 일에만 */
export function QuietButton({ children, icon, danger, onClick }: { children: ReactNode; icon?: IconName; danger?: boolean; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`key press flex h-12 w-full items-center justify-center gap-2 text-[16px] font-medium ${danger ? "!text-[var(--bad-ink)]" : ""}`}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/** 아이콘만 있는 단추. label은 화면 낭독기가 읽는다 */
export function IconButton({ icon, label, onClick, size = 20 }: { icon: IconName; label: string; onClick?: () => void; size?: number }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="key press flex h-11 w-11 shrink-0 items-center justify-center">
      <Icon name={icon} size={size} />
    </button>
  );
}

/** 펼친 카드 안의 작은 단추 */
export function SmallButton({ icon, children, onClick }: { icon?: IconName; children: ReactNode; onClick?: (e: MouseEvent<HTMLButtonElement>) => void }) {
  return (
    <button type="button" onClick={onClick} className="key press inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap px-4 text-[13px] font-medium">
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  );
}

export function Pill({ tone = "plain", children }: { tone?: "plain" | "ok" | "warn" | "bad"; children: ReactNode }) {
  return <span className={`pill-${tone} inline-flex h-6 shrink-0 items-center rounded-lg px-2 text-[12px] font-medium tracking-normal`}>{children}</span>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-2">
      <span className="eyebrow">{label}</span>
      {children}
      {hint && <span className="meta">{hint}</span>}
    </label>
  );
}

/** 나눠 보기: 같은 화면 안에서 두세 갈래로 나눌 때 */
export function Segments<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { id: T; label: string; count?: string }[] }) {
  const i = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div role="tablist" aria-label={label} className="seg" style={{ "--n": options.length, "--i": i } as CSSProperties}>
      <span aria-hidden="true" className="seg-pill" />
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)}>
          {o.label} {o.count && <span className="opacity-70">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** 막대: 바탕은 회색, 채운 부분만 한 색 */
export function Bar({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="inset h-3 overflow-hidden rounded-lg">
      <div className="bar-fill h-full rounded-lg bg-[var(--ink)]" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** 테두리 빛. className에 glow가 붙은 카드의 첫 아이로 넣는다. 한 화면에 하나만 */
export function GlowRing() {
  return <span aria-hidden="true" className="glow-ring"><i /></span>;
}

export function Toast({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <div role="status" className="toast-in fixed inset-x-4 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 mx-auto flex h-12 w-fit items-center gap-4 rounded-lg bg-[var(--ink)] px-4 text-[14px] font-medium text-[var(--bg)]">
      {text}
      {action && <button type="button" onClick={onAction} className="-mr-2 flex h-11 items-center gap-1 px-2 font-bold"><Icon name="undo" size={16} />{action}</button>}
    </div>
  );
}

/* ── 창 두 가지가 같이 쓰는 것: Esc로 닫기, 뒤 화면 멈추기, 초점 가두기 ── */
function useDialog(open: boolean, close: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; }, [close]);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return closeRef.current();
      if (e.key !== "Tab" || !panel.current) return;
      const list = [...panel.current.querySelectorAll<HTMLElement>("button, input, textarea, select, a[href]")].filter((el) => !el.hasAttribute("disabled"));
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === panel.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);
  return panel;
}

/** 손잡이를 아래로 끌어 닫기. 100px 넘게 끌면 닫히고, 덜 끌면 튕겨 돌아온다 */
function useGrab(panel: RefObject<HTMLDivElement | null>, close: () => void) {
  const grab = useRef<{ y: number; dy: number } | null>(null);
  const end = () => {
    const g = grab.current;
    grab.current = null;
    const el = panel.current;
    if (!g || !el) return;
    if (g.dy > 100) return close();
    el.style.transition = "transform .4s var(--spring)";
    el.style.transform = "";
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest("button")) return;
      grab.current = { y: e.clientY, dy: 0 };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const g = grab.current;
      if (!g || !panel.current) return;
      g.dy = Math.max(0, e.clientY - g.y);
      panel.current.style.transition = "none";
      panel.current.style.transform = `translateY(${g.dy}px)`;
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

/** 아래에서 올라오는 시트: 넣기, 고치기처럼 짧게 적는 일 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const panel = useDialog(open, onClose);
  const grab = useGrab(panel, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div aria-hidden="true" className="dim absolute inset-0" onClick={onClose} />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="sheet-up relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-[var(--sheet)] px-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
        <div className="-mx-4 flex h-6 touch-none items-center justify-center" {...grab}>
          <span className="h-1 w-10 rounded-lg bg-[var(--rail)]" />
        </div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="t-title">{title}</h2>
          <IconButton icon="close" label="닫기" onClick={onClose} />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

let popupNo = 0;

/**
 * 거의 꽉 찬 팝업: 하나를 크게 볼 때. 누른 줄(from)에서 커지며 나온다.
 * 닫기: 손잡이 끌기, 바깥 누르기, 닫기 단추, Esc, 폰의 뒤로 가기.
 */
export function Popup({ open, onClose, title, from, children }: { open: boolean; onClose: () => void; title: string; from?: DOMRect | null; children: ReactNode }) {
  const id = useRef(0);
  const live = useRef(false);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  const panel = useDialog(open, onClose);
  const grab = useGrab(panel, onClose);

  // 폰의 뒤로 가기로 닫히게, 열 때 방문 기록에 한 칸을 넣고 닫을 때 뺀다
  useEffect(() => {
    if (!open) return;
    if (!live.current) id.current = ++popupNo;
    live.current = true;
    const mine = id.current;
    if (history.state?.popup !== mine) history.pushState({ ...history.state, popup: mine }, "");
    const onPop = () => closeRef.current();
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      live.current = false;
      setTimeout(() => { if (!live.current && history.state?.popup === mine) history.back(); }, 0);
    };
  }, [open]);

  if (!open) return null;
  const origin = from ? `${from.left + from.width / 2}px ${from.top + from.height / 2}px` : "50% 60%";
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-center">
      <div aria-hidden="true" className="dim absolute inset-0" onClick={onClose} />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} style={{ transformOrigin: origin }} className="pop-in relative mx-2 mb-[calc(8px+env(safe-area-inset-bottom))] mt-[calc(24px+env(safe-area-inset-top))] flex w-full max-w-md flex-col overflow-hidden rounded-2xl bg-[var(--sheet)]">
        <div className="flex h-16 shrink-0 touch-none items-center justify-between px-4" {...grab}>
          <span className="w-11" />
          <span className="h-1 w-10 rounded-lg bg-[var(--rail)]" />
          <IconButton icon="close" label="닫기" onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** 좌우로 밀기: 80px 넘게 밀면 onSwipe(1 오른쪽, -1 왼쪽) */
export function SwipeRow({ children, onSwipe }: { children: ReactNode; onSwipe: (dir: 1 | -1) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const st = useRef<{ x: number; y: number; axis: "x" | "y" | null; dx: number } | null>(null);
  const end = useCallback(() => {
    const s = st.current;
    st.current = null;
    if (!s || !ref.current) return;
    ref.current.style.transform = "";
    delete ref.current.dataset.dir;
    if (s.axis === "x" && Math.abs(s.dx) > 80) onSwipe(s.dx > 0 ? 1 : -1);
  }, [onSwipe]);
  return (
    <div className="swipe-wrap" data-no-swipe>
      <div
        ref={ref}
        className="swipe-row touch-pan-y"
        onTouchStart={(e) => { st.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null, dx: 0 }; }}
        onTouchMove={(e) => {
          const s = st.current;
          if (!s || !ref.current) return;
          const dx = e.touches[0].clientX - s.x;
          const dy = e.touches[0].clientY - s.y;
          if (!s.axis) {
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
            s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
          }
          if (s.axis !== "x") return;
          s.dx = Math.max(-120, Math.min(120, dx));
          ref.current.style.transform = `translateX(${s.dx}px)`;
          ref.current.dataset.dir = s.dx > 0 ? "done" : "undo";
        }}
        onTouchEnd={end}
        onTouchCancel={end}
      >
        {children}
      </div>
    </div>
  );
}
