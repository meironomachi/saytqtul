// 알림 켜고 끄는 창
import { useEffect, useState } from "react";
import { why } from "@/lib/api";
import { ALERTS, pushState, sendTest, saveLead, storeNames, timing, turnOff, turnOn, type Lead, type PushState } from "@/lib/push";
import type { Say } from "@/lib/types";
import { Field, PrimaryButton, QuietButton, Sheet } from "./ui";

const TEXT: Record<PushState, string> = {
  off: "아침 10시대와 저녁 6시대에 일정과 마감을 모아 알려 드려요. 시각이 있는 할 일과 일정은 시작하기 전에도 따로 알려 드려요.",
  on: "이 기기에서 켜져 있어요. 아침 10시대와 저녁 6시대에 모아서 알려 드리고, 시각이 있는 할 일과 일정은 아래에서 고른 때에 따로 알려 드려요.",
  install: "아이폰에서는 홈 화면에 추가한 앱에서만 알림을 켤 수 있어요. 사파리의 공유 단추에서 '홈 화면에 추가'를 누르고, 새로 생긴 아이콘으로 열어 주세요.",
  unsupported: "이 브라우저에서는 알림을 켤 수 없어요.",
  denied: "알림이 막혀 있어요. 아이폰 설정의 알림에서 '내 일정'을 찾아 허용해 주세요.",
  store: "알림을 켠 기기를 적어 둘 저장 공간이 아직 없어요. Vercel의 Storage에서 Upstash Redis를 연결하고 다시 배포해 주세요.",
};

export function AlarmSheet({ onClose, say }: { onClose: () => void; say: Say }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [lead, setLead] = useState<Lead | null>(null);
  const [timed, setTimed] = useState<boolean | null>(null);
  useEffect(() => { if (state === "on") timing().then((r) => { setTimed(r.timed); setLead(r.lead); }, () => {}); }, [state]);
  const [names, setNames] = useState<string[] | null>(null);
  useEffect(() => { if (state === "store") storeNames().then(setNames, () => {}); }, [state]);
  useEffect(() => { pushState().then(setState, (e) => setProblem(why(e))); }, []);

  async function run(work: () => Promise<PushState | void>, done?: string) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      const next = await work();
      if (next) setState(next);
      if (done && next !== "denied") say(done);
    } catch (e) {
      setProblem(why(e));
      await pushState().then(setState, () => {}); // 켜기는 됐고 시험 알림만 안 됐을 수도 있다
    }
    setBusy(false);
  }

  return (
    <Sheet open onClose={onClose} title="알림">
      <div className="flex flex-col gap-4">
        {state ? <p className="text-[16px] leading-relaxed">{TEXT[state]}</p> : !problem && <div aria-label="확인하는 중" className="inset h-12 animate-pulse rounded-lg" />}
        {problem && <p role="alert" className="text-[13px] tracking-normal text-[var(--bad-ink)]">{problem}</p>}
        {state === "on" && lead && (
          <div className="grid grid-cols-2 gap-2">
            {([["todo", "할 일"], ["event", "일정"]] as const).map(([k, label]) => (
              <Field key={k} label={label}>
                <select className="field" value={lead[k] ?? -1} disabled={busy} onChange={(x) => {
                  const next = { ...lead, [k]: x.target.value === "-1" ? null : Number(x.target.value) };
                  setLead(next);
                  void run(() => saveLead(next).then(() => {}, (e) => { setLead(lead); throw e; }), "바꿨어요");
                }}>
                  {ALERTS.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
                </select>
              </Field>
            ))}
          </div>
        )}
        {state === "on" && lead && <p className="meta">할 일마다 다르게 하려면 그 할 일의 고치기에서 골라요.</p>}
        {state === "on" && timed === false && <p className="meta">할 일과 일정을 따로 알리는 기능은 아직 연결되지 않았어요. 지금은 아침과 저녁 알림만 와요.</p>}
        {state === "store" && names && <p className="meta break-all">{names.length ? `서버에 보이는 이름: ${names.join(", ")}` : "서버에 보이는 저장 공간 이름이 하나도 없어요. 이 프로젝트의 Production에 연결됐는지 봐 주세요."}</p>}
        {state === "off" && <PrimaryButton disabled={busy} onClick={() => run(turnOn)}>{busy ? "켜는 중" : "알림 켜기"}</PrimaryButton>}
        {state === "on" && (
          <div className="flex flex-col gap-2">
            <QuietButton icon="bell" onClick={() => run(sendTest, "시험 알림을 보냈어요")}>시험 알림 보내기</QuietButton>
            <QuietButton onClick={() => run(async () => { await turnOff(); return "off"; }, "알림을 껐어요")}>알림 끄기</QuietButton>
          </div>
        )}
      </div>
    </Sheet>
  );
}
