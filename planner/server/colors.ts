// 아이폰 미리 알림의 목록 색. 저장소가 공개라서 목록 이름 대신 이름의 지문(sha256 앞 12자)으로 적는다
import { createHash } from "node:crypto";

const COLORS: Record<string, string> = {
  "b5d87b0a7b5d": "#d9506c",
  "d4b47a5cf760": "#ea4f3d",
  "b88882649917": "#f5ce45",
  "50368d38634b": "#5cc465",
  "f04498813034": "#3478f5",
  "188372a653f5": "#b57ad6",
  "2c81182794f8": "#998666",
};
export const colorOf = (list: string) => COLORS[createHash("sha256").update(list.trim().normalize("NFC")).digest("hex").slice(0, 12)] ?? null;
