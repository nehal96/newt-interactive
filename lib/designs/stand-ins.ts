// Pieces for tuning the wall on this machine: data/designs/stand-ins.json is gitignored and never read in production.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Design } from "./design";

export async function standIns(): Promise<Design[]> {
  if (process.env.NODE_ENV === "production") return [];
  const text = await readFile(join(process.cwd(), "data/designs/stand-ins.json"), "utf8").catch(() => "[]");
  return JSON.parse(text);
}
