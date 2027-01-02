import { existsSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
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

/* 내 컴퓨터에서 볼 때 Vercel 대신 api/ 파일을 돌려 준다 */
const localApi: Plugin = {
  name: "local-api",
  configureServer(server) {
    server.middlewares.use("/api", async (req, res) => {
      const url = new URL(req.originalUrl ?? "/", `http://${req.headers.host}`);
      const name = /^\/api\/([a-z]+)$/.exec(url.pathname)?.[1];
      const file = name && new URL(`./api/${name}.ts`, import.meta.url).pathname;
      const mod = file && existsSync(file) ? await server.ssrLoadModule(file) : {};
      const handler = mod[req.method ?? "GET"];
      if (!handler) { res.statusCode = 404; return res.end(); }
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c);
      const r: Response = await handler(new Request(url, { method: req.method, headers: req.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      res.statusCode = r.status;
      r.headers.forEach((v, k) => { if (k !== "set-cookie") res.setHeader(k, v); });
      res.setHeader("set-cookie", r.headers.getSetCookie());
      res.end(Buffer.from(await r.arrayBuffer()));
    });
  },
};

export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ["GOOGLE_", "SESSION_", "ALLOWED_", "SITE_", "KV_"]));
  return {
  plugins: [react(), tailwindcss(), localApi, ...(mode === "preview" ? [cdnFont, viteSingleFile()] : [])],
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  build: { outDir: mode === "preview" ? "dist-preview" : "dist" },
  };
});
