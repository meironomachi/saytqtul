// 서버(api/)를 부르는 곳
export class ApiError extends Error { constructor(public code: string, public missing: string[] = []) { super(code); } }

export async function api<T>(path: string, method = "GET", body?: unknown, keepalive = false): Promise<T> {
  const res = await fetch(`/api/${path}`, { method, keepalive, ...(body ? { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } } : {}) }).catch(() => { throw new ApiError("offline"); });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.error ?? "server", data?.missing);
  return data as T;
}

const WHY: Record<string, string> = {
  offline: "인터넷 연결을 확인해 주세요",
  api_off: "구글 설정에서 캘린더와 Tasks API를 켜 주세요",
  gone: "이미 지워진 것이에요",
  store: "저장 공간과 연결이 안 됐어요. Vercel의 Storage를 확인해 주세요",
  push: "시험 알림을 못 보냈어요",
  wrong: "비밀번호가 달라요",
};
/** 잘못을 사람이 읽을 말로 */
export const why = (e: unknown) => (e instanceof ApiError && WHY[e.code]) || "구글과 연결이 잘 안 됐어요";
