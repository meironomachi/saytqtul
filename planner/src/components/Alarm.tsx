// 알림 켜고 끄는 창
import { useEffect, useState } from "react";
import { why } from "@/lib/api";
import { pushState, sendTest, storeNames, turnOff, turnOn, type PushState } from "@/lib/push";
import type { Say } from "@/lib/types";
import { PrimaryButton, QuietButton, Sheet } from "./ui";

const TEXT: Record<PushState, string> = {
  off: "아침 10시대에 오늘 일정과 마감을, 저녁 6시대에 남은 일정과 내일 일정을 알려 드려요.",
  on: "이 기기에서 켜져 있어요. 아침 10시대와 저녁 6시대에 알려 드려요.",
  install: "아이폰에서는 홈 화면에 추가한 앱에서만 알림을 켤 수 있어요. 사파리의 공유 단추에서 '홈 화면에 추가'를 누르고, 새로 생긴 아이콘으로 열어 주세요.",
  unsupported: "이 브라우저에서는 알림을 켤 수 없어요.",
  denied: "알림이 막혀 있어요. 아이폰 설정의 알림에서 '내 일정'을 찾아 허용해 주세요.",
  store: "알림을 켠 기기를 적어 둘 저장 공간이 아직 없어요. Vercel의 Storage에서 Upstash Redis를 연결하고 다시 배포해 주세요.",
};

export function AlarmSheet({ onClose, say }: { onClose: () => void; say: Say }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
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
