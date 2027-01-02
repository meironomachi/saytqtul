"use client";
/*
  화면 틀: 아래 바 + 탭마다 화면 하나.
  - 칸 너비는 모두 같고, 알약만 옆으로 미끄러진다. 0.24초에 도착해 3px쯤 지나쳤다가 0.16초에 걸쳐 제자리에 앉는다.
  - 바를 손가락으로 훑으면 알약이 손가락을 따라오고, 떼면 가까운 칸에 앉는다.
  - 화면을 옆으로 밀어도 탭이 넘어가고, 알약이 같이 움직인다.
  - 한 번 연 화면은 숨겨 두기만 해서 다시 만들지 않는다. 스크롤 자리도 탭마다 기억한다.
  움직이는 동안 React로 다시 그리지 않고 transform과 clip-path만 바꾼다. 그래야 폰에서 끊기지 않는다.
*/
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type TouchEvent } from "react";
import { Icon, type IconName } from "./Icon";

/** ownSwipe: 그 화면이 옆으로 밀기를 따로 쓴다(날짜 넘기기 등). 그러면 밀어서 탭을 넘기지 않는다 */
export type TabDef = { id: string; label: string; icon: IconName; ownSwipe?: boolean };

const GAP = 4;
const EASE_GO = "cubic-bezier(0.25, 0.8, 0.3, 1)";
const EASE_SIT = "cubic-bezier(0.45, 0, 0.25, 1)";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clip = (x: number, w: number, W: number) => `inset(0px ${Math.max(0, W - x - w)}px 0px ${Math.max(0, x)}px round 999px)`;

/** 입력칸, 가로로 밀리는 줄, 열린 창 위에서는 밀기로 탭을 넘기지 않는다 */
function swipeBlocked(target: EventTarget | null) {
  for (let el = target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
    if (el.matches("input, textarea, select, [role=dialog], [data-no-swipe]")) return true;
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}

export default function TabShell({ tabs, tab, onTab, children }: { tabs: TabDef[]; tab: string; onTab: (id: string) => void; children: (id: string) => ReactNode }) {
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const ink = useRef<HTMLDivElement>(null);
  const panes = useRef<Record<string, HTMLElement | null>>({});
  const scroll = useRef<Record<string, number>>({});
  const shown = useRef(tab); // 지금 화면에 보이는 탭
  const target = useRef<string | null>(null); // 알약이 가고 있는 칸
  const drag = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const swipe = useRef<{ x: number; y: number; t: number; axis: "x" | "y" | null; dx: number } | null>(null);
  const [seen, setSeen] = useState<string[]>([tab]);
  if (!seen.includes(tab)) setSeen([...seen, tab]);

  const geom = useCallback((id: string) => {
    const b = nav.current?.querySelector<HTMLElement>(`button[data-tab="${id}"]`);
    return b && ink.current ? { x: b.offsetLeft - GAP, w: b.offsetWidth, W: ink.current.clientWidth } : null;
  }, []);
  const pillX = () => {
    const t = pill.current ? getComputedStyle(pill.current).transform : "none";
    return t === "none" ? 0 : new DOMMatrixReadOnly(t).m41;
  };
  const stop = () => [pill.current, ink.current].forEach((el) => el?.getAnimations().forEach((a) => a.cancel()));

  /** 알약을 그 자리에 바로 둔다 (손가락을 따라갈 때) */
  const pillAt = useCallback((x: number, g: { w: number; W: number }) => {
    if (!pill.current || !ink.current) return;
    stop();
    const to = Math.min(Math.max(x, 0), g.W - g.w);
    pill.current.style.transform = `translateX(${to}px)`;
    ink.current.style.clipPath = clip(to, g.w, g.W);
    target.current = null;
  }, []);

  /** 알약을 그 칸으로 보낸다. 가는 도중에 불러도 지금 자리에서 다시 출발한다 */
  const pillTo = useCallback((id: string, animate: boolean) => {
    const p = pill.current;
    const k = ink.current;
    const g = geom(id);
    if (!p || !k || !g) return;
    if (animate && target.current === id && p.getAnimations().length) return;
    const from = p.style.transform ? pillX() : g.x;
    stop();
    p.style.width = `${g.w}px`;
    p.style.transform = `translateX(${g.x}px)`;
    k.style.clipPath = clip(g.x, g.w, g.W);
    target.current = id;
    if (!animate || Math.abs(from - g.x) < 1 || still()) return;
    const over = g.x + Math.sign(g.x - from) * 3;
    p.animate([{ transform: `translateX(${from}px)`, easing: EASE_GO }, { transform: `translateX(${over}px)`, offset: 0.6, easing: EASE_SIT }, { transform: `translateX(${g.x}px)` }], { duration: 400 });
    k.animate([{ clipPath: clip(from, g.w, g.W), easing: EASE_GO }, { clipPath: clip(over, g.w, g.W), offset: 0.6, easing: EASE_SIT }, { clipPath: clip(g.x, g.w, g.W) }], { duration: 400 });
  }, [geom]);

  const go = useCallback((id: string) => {
    if (id === shown.current) {
      pillTo(id, true);
      window.scrollTo({ top: 0, behavior: still() ? "auto" : "smooth" });
      return;
    }
    // 알약을 먼저 출발시키고, 무거운 화면 바꾸기는 다음 장면으로 미룬다
    pillTo(id, true);
    requestAnimationFrame(() => setTimeout(() => onTab(id), 0));
  }, [onTab, pillTo]);

  // 탭이 바뀐 뒤: 스크롤 자리를 되돌리고, 새 화면이 옆에서 14px 들어온다
  useLayoutEffect(() => {
    const prev = shown.current;
    pillTo(tab, prev !== tab);
    if (prev === tab) return;
    shown.current = tab;
    const old = panes.current[prev];
    if (old) old.style.transform = "";
    window.scrollTo(0, scroll.current[tab] ?? 0);
    const order = tabs.map((t) => t.id);
    const dir = order.indexOf(tab) > order.indexOf(prev) ? 1 : -1;
    if (!still()) panes.current[tab]?.animate([{ opacity: 0, transform: `translateX(${dir * 14}px)` }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }, [tab, tabs, pillTo]);

  useEffect(() => {
    const onScroll = () => { if (document.body.style.overflow !== "hidden") scroll.current[shown.current] = window.scrollY; };
    window.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(() => pillTo(shown.current, false));
    if (nav.current) ro.observe(nav.current);
    return () => { window.removeEventListener("scroll", onScroll); ro.disconnect(); };
  }, [pillTo]);

  /* 바 훑기 */
  const navMove = (e: PointerEvent) => {
    const d = drag.current;
    const g = geom(shown.current);
    if (!d || d.id !== e.pointerId || !g || !nav.current) return;
    if (!d.moved) {
      if (Math.abs(e.clientX - d.x) < 8) return;
      d.moved = true;
      nav.current.setPointerCapture(e.pointerId);
    }
    pillAt(e.clientX - nav.current.getBoundingClientRect().left - GAP - g.w / 2, g);
  };
  const navUp = () => {
    const d = drag.current;
    const g = geom(shown.current);
    drag.current = null;
    if (!d?.moved || !g) return;
    skipClick.current = true;
    setTimeout(() => { skipClick.current = false; }, 0);
    const i = Math.round(pillX() / (g.w + GAP));
    const id = tabs[Math.min(tabs.length - 1, Math.max(0, i))].id;
    if (id === shown.current) pillTo(id, true);
    else go(id);
  };

  /* 화면 밀기 */
  const own = tabs.find((t) => t.id === tab)?.ownSwipe;
  const at = tabs.findIndex((t) => t.id === tab);
  const touchStart = (e: TouchEvent) => {
    if (own || e.touches.length !== 1 || swipeBlocked(e.target)) return;
    swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now(), axis: null, dx: 0 };
  };
  const touchMove = (e: TouchEvent) => {
    const s = swipe.current;
    if (!s) return;
    const dx = e.touches[0].clientX - s.x;
    const dy = e.touches[0].clientY - s.y;
    if (!s.axis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      s.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
    }
    if (s.axis !== "x") return;
    s.dx = dx;
    const edge = (dx > 0 && at === 0) || (dx < 0 && at === tabs.length - 1);
    const pane = panes.current[tab];
    if (pane) pane.style.transform = `translateX(${dx * (edge ? 0.25 : 0.85)}px)`;
    const g = geom(tab);
    if (g && !edge) pillAt(g.x - (dx / window.innerWidth) * (g.w + GAP), g);
  };
  const touchEnd = () => {
    const s = swipe.current;
    swipe.current = null;
    if (s?.axis !== "x") return;
    const speed = Math.abs(s.dx) / Math.max(1, performance.now() - s.t);
    const next = tabs[at + (s.dx < 0 ? 1 : -1)];
    if (next && (Math.abs(s.dx) > 80 || (Math.abs(s.dx) > 30 && speed > 0.45))) return go(next.id);
    const pane = panes.current[tab];
    if (pane?.style.transform) {
      const from = pane.style.transform;
      pane.style.transform = "";
      if (!still()) pane.animate([{ transform: from }, { transform: "none" }], { duration: 280, easing: EASE_GO });
    }
    pillTo(tab, true);
  };

  return (
    <>
      <div aria-hidden="true" className="backdrop"><i /><i /></div>
      <div onTouchStart={touchStart} onTouchMove={touchMove} onTouchEnd={touchEnd} onTouchCancel={touchEnd} className="mx-auto min-h-dvh max-w-md overflow-x-clip pb-[calc(120px+env(safe-area-inset-bottom))]">
        {tabs.filter((t) => t.id === tab || seen.includes(t.id)).map((t) => (
          <section key={t.id} ref={(el) => { panes.current[t.id] = el; }} hidden={t.id !== tab} aria-label={t.label}>
            {children(t.id)}
          </section>
        ))}
      </div>
      <nav
        ref={nav}
        aria-label="화면"
        onPointerDown={(e) => { drag.current = { id: e.pointerId, x: e.clientX, moved: false }; }}
        onPointerMove={navMove}
        onPointerUp={navUp}
        onPointerCancel={navUp}
        className="navcap fixed bottom-[calc(16px+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[min(360px,calc(100vw-32px))] -translate-x-1/2 touch-none select-none gap-1 p-1"
      >
        <span ref={pill} aria-hidden="true" className="nav-pill" />
        {tabs.map((t) => (
          <button key={t.id} type="button" data-tab={t.id} aria-current={t.id === tab ? "page" : undefined} onClick={() => { if (!skipClick.current) go(t.id); }} className="navtab">
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </button>
        ))}
        <div ref={ink} aria-hidden="true" className="nav-ink">
          {tabs.map((t) => (
            <div key={t.id} className="navtab"><Icon name={t.icon} solid /><span>{t.label}</span></div>
          ))}
        </div>
      </nav>
    </>
  );
}
