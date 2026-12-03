import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { handleWebhook } from "./handler.js";

const MAX_BODY_BYTES = 25 * 1024 * 1024; // GitHub's webhook payload cap
const PUBLIC_DIR = path.resolve(process.cwd(), "public");
const pending = new Set<Promise<unknown>>();

function track(work: Promise<unknown>): void {
  const p = work.catch(() => {}).finally(() => pending.delete(p));
  pending.add(p);
}

function readBody(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        resolve(null);
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const method = req.method ?? "";

  if (url.pathname === "/api/health" && method === "GET") {
    return sendJson(res, 200, { status: "ok", version: "0.1.0" });
  }
  if (url.pathname === "/api/webhook") {
    const body = method === "POST" ? await readBody(req) : Buffer.alloc(0);
    if (body === null) return sendJson(res, 413, { error: "payload too large" });
    const out = handleWebhook({ method, headers: req.headers, body }, track);
    return sendJson(res, out.status, out.body);
  }
  // Only public/ is ever served statically, and only by exact file name.
  if (method === "GET" && url.pathname === "/sample-reading.mp3") {
    const file = await readFile(path.join(PUBLIC_DIR, "sample-reading.mp3"));
    res.writeHead(200, { "content-type": "audio/mpeg", "content-length": file.length });
    return void res.end(file);
  }
  sendJson(res, 404, { error: "not found" });
}

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";

const server = createServer((req, res) => {
  route(req, res).catch(() => {
    if (!res.headersSent) sendJson(res, 500, { error: "internal error" });
    else res.end();
  });
});

server.listen(port, host, () => {
  console.log(JSON.stringify({ msg: "ghost-commit listening", host, port }));
});

async function shutdown(): Promise<void> {
  server.close();
  await Promise.allSettled([...pending]); // let in-flight stories finish
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
