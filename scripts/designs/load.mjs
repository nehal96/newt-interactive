// Lets these scripts import lib/designs/*.ts directly: Node strips the types, this resolves @lib/ and extensionless paths.
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const LIB = `file://${ROOT}/lib/`;

registerHooks({
  resolve(spec, ctx, next) {
    const target = spec.startsWith("@lib/") ? LIB + spec.slice(5) : spec;
    if (target.startsWith("file://") || (target.startsWith(".") && ctx.parentURL?.startsWith(LIB))) {
      const url = new URL(target, ctx.parentURL);
      if (!fs.existsSync(url) && fs.existsSync(new URL(`${url.href}.ts`))) return next(`${url.href}.ts`, ctx);
      return next(url.href, ctx);
    }
    return next(spec, ctx);
  },
});

export const lib = (name) => import(`${LIB}designs/${name}.ts`);
