import { useEffect, useRef, useState } from "react";
import { FiArrowUpRight, FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { cn } from "@lib/utils";
import type { DesignRow, Writable } from "@lib/designs/db";
import { toDesign } from "@lib/designs/design";
import { Details, FLOAT, Heading } from "../Card";
import { MotionButton, type MotionState, MotionVideo } from "../Motion";
import { EditForm } from "./EditForm";

export type Save = (id: string, body: { fields?: Writable; status?: DesignRow["status"] }) => Promise<DesignRow>;

const PRESS = "transition duration-150 ease-out active:scale-[.97] disabled:opacity-50";
const STEP = cn(PRESS, "grid h-9 w-9 place-items-center rounded-full text-ink-900 hover:bg-ink-100");
const SOLID = cn(PRESS, "flex h-9 items-center gap-2 rounded-full bg-ink-900 px-4 text-paper");
const SOFT = cn(PRESS, "flex h-9 items-center gap-2 rounded-full px-3.5 text-ink-900 hover:bg-ink-100");
const QUIET = cn(PRESS, "flex h-9 items-center gap-2 rounded-full px-3 text-ink-500 hover:text-ink-900");

/** A key's letter beside its button, for pointers that can hover; touch screens have no keys to show. */
function Key({ k, dark }: { k: string; dark?: boolean }) {
  return (
    <kbd className={cn("hidden min-w-[1.25rem] rounded-md px-1 text-center font-ui text-[0.6875rem] leading-5 [@media(hover:hover)]:inline-block", dark ? "bg-paper/15 text-paper/70" : "bg-ink-100 text-ink-500")}>
      {k}
    </kbd>
  );
}

// The column the picture gets beside the words, and the whole width when they stack.
const SIZES = "(min-width: 1024px) min(44rem, calc(100vw - 27rem)), 100vw";
const srcSet = (r: DesignRow) => r.image_widths.map((w) => `${r.image_base}-${w}.webp ${w}w`).join(", ");

/** As large as the screen allows with the buttons still in view, and never larger than the file itself. */
function Picture({ row }: { row: DesignRow }) {
  const ratio = row.image_width / row.image_height;
  const [motion, setMotion] = useState<MotionState>("loading");
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => setMotion("loading"), [row.id]);
  return (
    <figure
      className="mx-auto [--tallest:62svh] lg:[--tallest:calc(100svh-16rem)]"
      style={{ width: `min(100%, ${row.image_width}px, calc(var(--tallest) * ${ratio}))` }}
    >
      <div ref={frame} className="relative">
        <img
          src={`${row.image_base}-${row.image_widths[0]}.webp`}
          srcSet={srcSet(row)}
          sizes={SIZES}
          alt={row.description ?? row.title ?? "Untitled"}
          className="w-full"
          style={{ background: row.color, aspectRatio: `${row.image_width} / ${row.image_height}` }}
        />
        {row.video_url && (
          <>
            <MotionVideo key={row.video_url} src={row.video_url} onState={setMotion} />
            <MotionButton state={motion} tile={frame.current} />
          </>
        )}
      </div>
      <figcaption className="mt-2 flex justify-between gap-x-4 font-ui text-xs text-ink-500">
        <span className="tabular-nums">
          {row.image_width} × {row.image_height}
        </span>
        <a href={row.original_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink-900">
          Full size <FiArrowUpRight aria-hidden />
        </a>
      </figcaption>
    </figure>
  );
}

/** The card as the wall will show it, plus the words only search sees. */
function Words({ row }: { row: DesignRow }) {
  const design = toDesign({ ...row, title: row.title ?? "Untitled" });
  return (
    <>
      <Heading design={design} />
      {!row.title && !row.description && <p className="mt-3 font-ui text-sm text-ink-500">Nothing filled in yet. Ask Claude, or edit it yourself.</p>}
      <Details design={{ ...design, description: null }} series={design.series ? { name: design.series } : null} />
      {design.description && (
        <div className="mt-6 border-t border-ink-200 pt-4">
          <h3 className="font-ui text-xs text-ink-500">For search, not shown on the wall</h3>
          <p className="mt-1.5 font-ui text-sm leading-relaxed text-ink-600">{design.description}</p>
        </div>
      )}
    </>
  );
}

type Props = {
  row: DesignRow;
  /** Fetched early, so stepping to it doesn't wait. */
  next?: DesignRow;
  onSave: Save;
  onRemove: (id: string) => Promise<void>;
  onClose: () => void;
  /** Where the piece sits in the list below, when it is in it. */
  position?: { at: number; of: number };
  /** `button` is the value of the one to focus on the piece moved to. */
  onMove: (step: 1 | -1, button: string) => void;
};

export function Review({ row, next, onSave, onRemove, onClose, position, onMove }: Props) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean }>();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const onWall = row.status === "wall";

  const run = async (done: string, task: () => Promise<unknown>) => {
    setBusy(true);
    setMessage(undefined);
    try {
      await task();
      return Boolean(done);
    } catch (e) {
      setMessage({ text: (e as Error).message, bad: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!next || next.id === row.id) return;
    const img = new Image();
    img.sizes = SIZES;
    img.srcset = srcSet(next);
  }, [next, row.id]);

  const place = () => run("On the wall.", () => onSave(row.id, { status: "wall" }));
  const aside = () => (row.status === "later" ? run("Moved to the inbox.", () => onSave(row.id, { status: "inbox" })) : run("Set aside.", () => onSave(row.id, { status: "later" })));
  const takeDown = () => run("Moved to the inbox.", () => onSave(row.id, { status: "inbox" }));
  const edit = () => {
    setMessage(undefined);
    setEditing(true);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).matches?.("input, textarea, select") || document.querySelector("[role=dialog]")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        return editing ? setEditing(false) : onClose();
      }
      if (editing || busy || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && position && position.of > 1) {
        e.preventDefault();
        onMove(e.key === "ArrowRight" ? 1 : -1, "place");
      } else if (k === "p" && !onWall && row.title) place();
      else if (k === "l" && !onWall) aside();
      else if (k === "e") edit();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  return (
    <section aria-label={row.title ?? "Untitled"} className="mb-12 rounded-[2rem] bg-ink-100/40 p-4 ring-1 ring-ink-200/60 animate-in fade-in duration-200 sm:p-6 lg:p-8">
      <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <Picture row={row} />
        </div>
        {editing ? (
          <EditForm
            row={row}
            busy={busy}
            onSave={async (fields) => {
              if (await run("Saved.", () => onSave(row.id, { fields }))) setEditing(false);
            }}
          />
        ) : (
          <div>
            <Words row={row} />
          </div>
        )}
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-3">
        <div data-review-bar className={cn(FLOAT, "pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-[1.75rem] p-1 font-ui text-sm animate-in fade-in slide-in-from-bottom-2 duration-200")}>
          {editing ? (
            <>
              <button form="edit-piece" disabled={busy} className={SOLID}>
                Save
              </button>
              <button disabled={busy} onClick={() => setEditing(false)} className={QUIET}>
                Cancel <Key k="esc" />
              </button>
            </>
          ) : (
            <>
              {position && position.of > 1 && (
                <div className="flex items-center text-ink-600">
                  <button value="prev" aria-label="Previous piece" disabled={busy} onClick={() => onMove(-1, "prev")} className={STEP}>
                    <FiChevronLeft size={18} aria-hidden />
                  </button>
                  <span className="min-w-[4.25rem] text-center text-xs tabular-nums">
                    {position.at + 1} of {position.of}
                  </span>
                  <button value="next" aria-label="Next piece" disabled={busy} onClick={() => onMove(1, "next")} className={STEP}>
                    <FiChevronRight size={18} aria-hidden />
                  </button>
                  <span aria-hidden className="mx-1 h-5 w-px bg-ink-200" />
                </div>
              )}
              {onWall ? (
                <button disabled={busy} onClick={takeDown} className={SOFT}>
                  Take off the wall
                </button>
              ) : (
                <button value="place" disabled={busy || !row.title} onClick={place} className={SOLID}>
                  Put on the wall <Key k="P" dark />
                </button>
              )}
              {!onWall && (
                <button value="aside" disabled={busy} onClick={aside} className={SOFT}>
                  {row.status === "later" ? "Back to inbox" : "Decide later"} <Key k="L" />
                </button>
              )}
              <button disabled={busy} onClick={edit} className={SOFT}>
                Edit <Key k="E" />
              </button>
              <button onClick={onClose} className={QUIET}>
                Close <Key k="esc" />
              </button>
              <button
                disabled={busy}
                onClick={() => (confirming ? run("", () => onRemove(row.id)) : setConfirming(true))}
                onBlur={() => setConfirming(false)}
                className={cn(PRESS, "flex h-9 items-center rounded-full px-3 text-red-700 hover:bg-red-50", confirming && "bg-red-50")}
              >
                {confirming ? "Delete for good?" : "Delete"}
              </button>
            </>
          )}
          {message?.bad && (
            <p role="alert" className="w-full px-3 pb-1.5 text-center text-red-700">
              {message.text}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
