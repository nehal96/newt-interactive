// Runs an MCP handler, which speaks Web Request and Response, inside a Pages API route. Server-only.
import type { NextApiRequest, NextApiResponse } from "next";

type WebHandler = (req: Request) => Promise<Response>;

export const text = (value: unknown) => ({ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) });
export const image = (base64: string) => ({ type: "image" as const, data: base64, mimeType: "image/jpeg" });

async function readBody(req: NextApiRequest) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks);
}

/** The route must export `config = { api: { bodyParser: false } }`: the handler reads the raw body itself. */
export async function serveMcp(req: NextApiRequest, res: NextApiResponse, handlerFor: (origin: string) => WebHandler) {
  const proto = (req.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0] ?? "http";
  const origin = `${proto}://${req.headers["x-forwarded-host"] ?? req.headers.host}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await readBody(req);

  const response = await handlerFor(origin)(new Request(`${origin}${req.url}`, { method: req.method, headers, body }));

  res.status(response.status);
  response.headers.forEach((v, k) => res.setHeader(k, v));
  if (!response.body) return res.end();
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    res.write(value);
  }
  res.end();
}
