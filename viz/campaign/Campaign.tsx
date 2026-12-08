/* The full-screen campaign: the panel, step dots and corner map in React, the diorama loaded lazily beneath them. */
import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import Link from "next/link";
import { cn } from "@lib/utils";
import type { Engine } from "./engine/runtime";
import type { StepProps } from "./Step";
import type { Campaign as CampaignData } from "./types";
import styles from "./campaign.module.css";

const stepFromHash = (ids: string[]) => {
  const i = ids.indexOf(decodeURIComponent(location.hash.slice(1)));
  return i < 0 ? null : i;
};

export default function Campaign({ campaign, children }: { campaign: CampaignData; children: ReactNode }) {
  const steps = useMemo(
    () =>
      Children.toArray(children).filter(
        (c): c is ReactElement<StepProps> =>
          isValidElement(c) && (c.type as { campaignStep?: boolean }).campaignStep === true
      ),
    [children]
  );
  const ids = useMemo(() => campaign.stages.map((s) => s.id), [campaign]);
  if (process.env.NODE_ENV !== "production") {
    const prose = steps.map((s) => s.props.id).join(", ");
    if (prose !== ids.join(", ")) console.error(`Campaign "${campaign.id}": steps [${prose}] don't match stages [${ids.join(", ")}].`);
  }

  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<string | null>("Loading the map…");
  const [collapsed, setCollapsed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const minimap = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const stepRef = useRef(step);
  const storageKey = `campaign:${campaign.id}:collapsed`;

  const go = useCallback((i: number) => setStep(Math.max(0, Math.min(ids.length - 1, i))), [ids.length]);

  useEffect(() => {
    const initial = stepFromHash(ids) ?? 0;
    stepRef.current = initial;
    setStep(initial);
    try {
      setCollapsed(localStorage.getItem(storageKey) === "1");
    } catch {}

    const ctrl = new AbortController();
    const css = getComputedStyle(root.current!);
    const family = (v: string, fallback: string) => `${css.getPropertyValue(v).trim()}, ${fallback}`;
    import("./engine/runtime")
      .then(({ start }) =>
        start({
          campaign,
          stage: stage.current!,
          minimap: minimap.current!,
          panel: panel.current!,
          fonts: { display: family("--font-campaign", "Georgia, serif"), ui: family("--font-ui", "system-ui, sans-serif") },
          initial,
          onStatus: setStatus,
          signal: ctrl.signal,
        })
      )
      .then((e) => {
        engine.current = e;
        e.go(stepRef.current);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setStatus(`Could not start the map: ${e?.message ?? e}`);
      });

    const onHash = () => {
      const i = stepFromHash(ids);
      if (i !== null) setStep(i);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") setStep((s) => Math.min(ids.length - 1, s + 1));
      else if (e.key === "ArrowLeft") setStep((s) => Math.max(0, s - 1));
    };
    addEventListener("hashchange", onHash);
    addEventListener("keydown", onKey);
    return () => {
      ctrl.abort();
      engine.current?.dispose();
      engine.current = null;
      removeEventListener("hashchange", onHash);
      removeEventListener("keydown", onKey);
    };
  }, [campaign, ids, storageKey]);

  useEffect(() => {
    if (stepRef.current === step && !engine.current) return;
    stepRef.current = step;
    engine.current?.go(step);
    if (location.hash.slice(1) !== ids[step]) history.replaceState(history.state, "", `#${ids[step]}`);
    if (body.current) body.current.scrollTop = 0;
  }, [step, ids]);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(storageKey, c ? "0" : "1");
      } catch {}
      return !c;
    });
  };

  const swipe = useRef<[number, number] | null>(null);
  const onPanelDown = (e: PointerEvent) => (swipe.current = [e.clientX, e.clientY]);
  const onPanelUp = (e: PointerEvent) => {
    if (!swipe.current) return;
    const dx = e.clientX - swipe.current[0], dy = e.clientY - swipe.current[1];
    swipe.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(step + (dx < 0 ? 1 : -1));
  };

  const current = campaign.stages[step];
  const map = campaign.maps.find((m) => m.id === current.map)!;
  const own = campaign.stages.filter((s) => s.map === map.id);
  const active = steps[step];
  const last = step === ids.length - 1;

  return (
    <div ref={root} className={styles.app}>
      <div ref={stage} className={styles.stage} role="img" aria-label={`Map: ${active?.props.title ?? campaign.title}`} />
      {status !== null && (
        <div className={styles.load}>
          <div>
            <b>{campaign.title}</b>
            <span>{status}</span>
          </div>
        </div>
      )}
      <div className={cn(styles.frame, styles.mini)}>
        <canvas ref={minimap} width={440} height={220} aria-label="Overview map: tap to look there" />
        <div className={styles.key}>
          {map.legend.map(({ side, name }) => (
            <span key={side}>
              <i style={{ background: campaign.sides[side].color }} />
              {name}
            </span>
          ))}
        </div>
        <p className={styles.mnote}>{map.note}</p>
      </div>
      <Link href="/" className={styles.home}>
        newt interactive
      </Link>
      <aside
        ref={panel}
        className={cn(styles.frame, styles.panel, collapsed && styles.collapsed)}
        onPointerDown={onPanelDown}
        onPointerUp={onPanelUp}
      >
        <div className={styles.top}>
          <span className={styles.chapter}>{map.chapter}</span>
          <span className={styles.count}>
            {own.indexOf(current) + 1} of {own.length}
          </span>
          <button
            className={styles.toggle}
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand the text" : "Collapse the text"}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <div className={styles.sheet}>
          <div ref={body} className={styles.body} aria-live="polite">
            <p className={styles.when}>{active?.props.when}</p>
            <h2>{active?.props.title}</h2>
            <div className={styles.rule} aria-hidden="true">
              <i />
            </div>
            {active?.props.children}
          </div>
        </div>
        <nav className={styles.nav} aria-label="Steps">
          <button type="button" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous step">
            Back
          </button>
          <div className={styles.dots}>
            {steps.map((s, i) => (
              <Fragment key={s.props.id}>
                {i > 0 && campaign.stages[i].map !== campaign.stages[i - 1].map && <span className={styles.gap} />}
                <button
                  type="button"
                  aria-label={`Step ${i + 1}: ${s.props.title}`}
                  aria-current={i === step ? "step" : undefined}
                  onClick={() => go(i)}
                />
              </Fragment>
            ))}
          </div>
          <button type="button" className={styles.next} onClick={() => go(last ? 0 : step + 1)}>
            {last ? "Start again" : "Next"}
          </button>
        </nav>
      </aside>
    </div>
  );
}
