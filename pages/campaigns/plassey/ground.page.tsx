import { useEffect, useState } from "react";
import Head from "next/head";

/* Capture surface for scripts/campaigns/bake-ground.mjs: paints each map's ground and hands it over as WebP and JSON. */

export const getStaticProps = () =>
  process.env.NODE_ENV === "production" ? { notFound: true } : { props: {} };

const QUALITY = 0.86;

export default function PlasseyGround() {
  const [state, setState] = useState("painting");

  useEffect(() => {
    (async () => {
      const [{ paintBattle }, { paintFlight }] = await Promise.all([
        import("./figures/bake/battle"),
        import("./figures/bake/flight"),
      ]);
      const out: Record<string, { webp: string; json: unknown }> = {};
      for (const [id, paint] of [["battle", paintBattle], ["flight", paintFlight]] as const) {
        const t0 = performance.now();
        const { canvas, json } = paint();
        out[id] = { webp: canvas.toDataURL("image/webp", QUALITY), json };
        setState(`${id} painted in ${Math.round(performance.now() - t0)} ms`);
      }
      (window as unknown as { __ground: typeof out }).__ground = out;
      setState("done");
    })().catch((e) => setState(`failed: ${e?.message ?? e}`));
  }, []);

  return (
    <>
      <Head>
        <title>Plassey ground bake</title>
        <meta name="robots" content="noindex" />
      </Head>
      <p data-state={state}>{state}</p>
    </>
  );
}
