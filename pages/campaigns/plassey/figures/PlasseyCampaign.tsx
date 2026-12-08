/* The full-screen Plassey campaign: the DOM the engine drives, and its lazy boot. */
import { useEffect, useRef } from "react";
import Link from "next/link";
import styles from "./campaign.module.css";

const SPRITES = "/campaigns/plassey/sprites";

export default function PlasseyCampaign() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let stop: (() => void) | undefined;
    let gone = false;
    const css = getComputedStyle(el);
    const fonts = {
      display: `${css.getPropertyValue("--font-campaign-display").trim()}, Georgia, serif`,
      ui: `${css.getPropertyValue("--font-ui").trim()}, system-ui, sans-serif`,
    };
    import("./engine/main")
      .then(({ start }) =>
        start(el, { base: SPRITES, cls: { min: styles.min, gap: styles.gap }, fonts })
      )
      .then((dispose: () => void) => {
        if (gone) dispose();
        else stop = dispose;
      })
      .catch((e) => {
        const msg = el.querySelector('[data-el="lmsg"]');
        if (msg) msg.textContent = `Could not start: ${e?.message ?? e}`;
      });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);

  return (
    <div ref={root} className={styles.app}>
      <div data-el="stage" className={styles.stage} aria-label="Diorama of the Battle of Plassey" />
      <div data-el="load" className={styles.load}>
        <div>
          <b>The Battle of Plassey</b>
          <span data-el="lmsg">Loading the armies…</span>
        </div>
      </div>
      <Link href="/" className={styles.home}>
        Newt Interactive
      </Link>
      <div className={styles.mini} aria-label="Overview map">
        <canvas data-el="mc" width={440} height={220} />
        <div data-el="mkey" className={styles.key}>
          <span><i style={{ background: "#c8321e" }} />Company</span>
          <span><i style={{ background: "#e0a020" }} />Nawab</span>
          <span><i style={{ background: "#b9a97e" }} />Mir Jafar</span>
        </div>
        <p data-el="mnote" className={styles.mnote}>
          Diorama: distances compressed about 16×. Each figure is about 100 men; every gun is drawn.
        </p>
      </div>
      <aside data-el="panel" className={styles.panel} aria-live="polite">
        <div className={styles.ptop}>
          <span data-el="when" className={styles.when} />
          <span data-el="count" className={styles.count} />
          <button data-el="mini-t" className={styles.toggle} type="button" aria-expanded="true" aria-label="Collapse the text">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <div data-el="body" className={styles.body} />
        <nav className={styles.nav}>
          <button data-el="prev-b" type="button" aria-label="Previous step">Back</button>
          <div data-el="dots" className={styles.dots} />
          <button data-el="next-b" type="button" className={styles.next}>Next</button>
        </nav>
      </aside>
    </div>
  );
}
