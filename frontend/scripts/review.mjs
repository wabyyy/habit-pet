// 在自己的電腦執行 npm run review:pr4；只提供靜態頁，沒有帳密代理或記錄。
import "./build.mjs";
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
const base = resolve("dist");
const port = Number(process.env.PORT || 5174);
const headers = JSON.parse(await readFile("vercel.json", "utf8")).headers.find(
  (h) => h.source === "/pr4-review.html",
).headers;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
};
http
  .createServer(async (req, res) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405);
        res.end();
        return;
      }
      const pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      const file = resolve(
        base,
        "." + (pathname === "/" ? "/pr4-review.html" : pathname),
      );
      if (!file.startsWith(base + sep) || !(await stat(file)).isFile())
        throw Error();
      const extra =
        pathname === "/" || pathname === "/pr4-review.html"
          ? Object.fromEntries(headers.map((h) => [h.key, h.value]))
          : {};
      res.writeHead(200, {
        "Content-Type": types[extname(file)] || "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        ...extra,
      });
      res.end(req.method === "HEAD" ? undefined : await readFile(file));
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("找不到這個頁面。");
    }
  })
  .listen(port, "127.0.0.1", () =>
    console.log(`PR #4 review: http://127.0.0.1:${port}/pr4-review.html`),
  );
