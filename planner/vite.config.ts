import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const FONT = "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";

/* `vite build --mode preview`: 보여 주기용 한 파일짜리. 글꼴은 CDN에서 받는다 */
const cdnFont: Plugin = {
  name: "cdn-font",
  enforce: "pre",
  resolveId: (id) => (id === FONT ? "\0no-font" : null),
  load: (id) => (id === "\0no-font" ? "" : null),
  transformIndexHtml: () => [{ tag: "link", attrs: { rel: "stylesheet", href: `https://cdn.jsdelivr.net/npm/${FONT.replace("pretendard/", "pretendard@1.3.9/")}` }, injectTo: "head" }],
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "preview" ? [cdnFont, viteSingleFile()] : [])],
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  build: { outDir: mode === "preview" ? "dist-preview" : "dist" },
}));
