// 이 기기의 알림 켜기와 끄기
import { api } from "./api";

export type PushState = "off" | "on" | "install" | "unsupported" | "denied" | "store";

const able = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isApple = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installed = () => matchMedia("(display-mode: standalone)").matches;
const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

/** 고를 수 있는 때. -1은 알리지 않음 */
export const ALERTS: [number, string][] = [[0, "정각에"], [5, "5분 전"], [10, "10분 전"], [15, "15분 전"], [30, "30분 전"], [60, "1시간 전"], [120, "2시간 전"], [-1, "알리지 않기"]];

/** 몇 분 전에 알릴지. 0은 정각, null은 알리지 않음 */
export type Lead = { todo: number | null; event: number | null };
/** timed는 시각 알림을 맡은 바깥의 시계가 돌고 있는지 */
export const timing = () => api<{ timed: boolean; lead: Lead | null }>("push");
export const saveLead = (lead: Lead) => api("push", "PATCH", { lead });

/** 저장 공간을 못 찾았을 때, 서버에 보이는 비슷한 이름들 */
export const storeNames = async () => (await api<{ names: string[] }>("push")).names;

export async function pushState(): Promise<PushState> {
  if (!able()) return isApple() && !installed() ? "install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (!(await api<{ ready: boolean }>("push")).ready) return "store";
  return Notification.permission === "granted" && (await current()) ? "on" : "off";
}

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** 단추를 누른 바로 그때 불러야 아이폰이 허락을 묻는다 */
export async function turnOn(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted") return Notification.permission === "denied" ? "denied" : "off";
  const { publicKey } = await api<{ publicKey: string }>("push");
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  // 예전 열쇠로 켠 것이 남아 있으면 새로 켤 수 없어서 먼저 끈다
  await (await pushManager.getSubscription())?.unsubscribe();
  const subscription = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
  await api("push", "POST", { subscription, test: true });
  return "on";
}

export async function sendTest() {
  await api("push", "POST", { subscription: await current(), test: true });
}

export async function turnOff() {
  const sub = able() ? await current() : null;
  if (!sub) return;
  await api("push", "DELETE", { endpoint: sub.endpoint });
  await sub.unsubscribe();
}

/** 앱을 열 때마다: 켜 둔 기기라면 서버에 적힌 것을 새로 고친다 */
export async function keepOn() {
  const sub = able() && Notification.permission === "granted" ? await current() : null;
  if (sub) await api("push", "POST", { subscription: sub });
}
