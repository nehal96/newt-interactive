// The library's secret also guards the design inbox. Server-only.
import crypto from "node:crypto";

const digest = (s: string) => crypto.createHash("sha256").update(s).digest();

export function isOwner(secret: unknown) {
  const expected = process.env.LIBRARY_MCP_SECRET;
  return Boolean(expected) && typeof secret === "string" && crypto.timingSafeEqual(digest(secret), digest(expected!));
}
