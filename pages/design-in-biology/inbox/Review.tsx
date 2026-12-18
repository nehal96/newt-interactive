import { useEffect, useRef, useState } from "react";
import { FiArrowUpRight, FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { cn } from "@lib/utils";
import type { DesignRow, Writable } from "@lib/designs/db";
import { toDesign } from "@lib/designs/design";
import { Details, Heading } from "../Card";
import { MotionButton, type MotionState, MotionVideo } from "../wall/Motion";
import { EditForm } from "./EditForm";

export type Save = (id: string, body: { fields?: Writable; status?: DesignRow["status"] }) => Promise<DesignRow>;

const STEP = "rounded-full border border-ink-300 p-2 text-ink-900 transition-transform active:scale-[0.97] disabled:opacity-50";
const QUIET = "text-ink-600 hover:text-ink-900 disabled:opacity-50";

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
      className="mx-auto [--tallest:62svh] lg:[--tallest:calc(100svh-12.5rem)]"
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
      setMessage({ text: done });
      return true;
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

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (editing || busy || !position || position.of < 2 || (e.target as Element).matches?.("input, textarea, select")) return;
      e.preventDefault();
      onMove(e.key === "ArrowRight" ? 1 : -1, "place");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  return (
    <section aria-label={row.title ?? "Untitled"} className="border-b border-ink-200 pt-6">
      <div className="grid gap-x-12 gap-y-6 pb-6 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="lg:sticky lg:top-20 lg:self-start">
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

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-ink-200 bg-paper py-3 font-ui text-sm">
        {editing ? (
          <>
            <button form="edit-piece" disabled={busy} className="rounded-full bg-ink-900 px-4 py-2 text-paper disabled:opacity-50">
              Save
            </button>
            <button disabled={busy} onClick={() => setEditing(false)} className={QUIET}>
              Cancel
            </button>
          </>
        ) : (
          <>
            {position && position.of > 1 && (
              <div className="flex w-full items-center justify-between gap-x-1 text-ink-600 sm:w-auto">
                <button value="prev" aria-label="Previous piece" disabled={busy} onClick={() => onMove(-1, "prev")} className={STEP}>
                  <FiChevronLeft size={18} aria-hidden />
                </button>
                <span className="min-w-[4.5rem] text-center tabular-nums">
                  {position.at + 1} of {position.of}
                </span>
                <button value="next" aria-label="Next piece" disabled={busy} onClick={() => onMove(1, "next")} className={STEP}>
                  <FiChevronRight size={18} aria-hidden />
                </button>
              </div>
            )}
            {onWall ? (
              <button disabled={busy} onClick={() => run("Moved to the inbox.", () => onSave(row.id, { status: "inbox" }))} className={QUIET}>
                Take off the wall
              </button>
            ) : (
              <button
                value="place"
                disabled={busy || !row.title}
                onClick={() => run("On the wall.", () => onSave(row.id, { status: "wall" }))}
                className="rounded-full bg-ink-900 px-4 py-2 text-paper disabled:opacity-50"
              >
                Put on the wall
              </button>
            )}
            {!onWall && (
              <button
                value="aside"
                disabled={busy}
                onClick={() => (row.status === "later" ? run("Moved to the inbox.", () => onSave(row.id, { status: "inbox" })) : run("Set aside.", () => onSave(row.id, { status: "later" })))}
                className="rounded-full border border-ink-300 px-4 py-2 text-ink-900 disabled:opacity-50"
              >
                {row.status === "later" ? "Back to inbox" : "Decide later"}
              </button>
            )}
            <button disabled={busy} onClick={() => { setMessage(undefined); setEditing(true); }} className="rounded-full border border-ink-300 px-4 py-2 text-ink-900 disabled:opacity-50">
              Edit
            </button>
            <button onClick={onClose} className={QUIET}>
              Close
            </button>
            <button
              disabled={busy}
              onClick={() => (confirming ? run("Deleted.", () => onRemove(row.id)) : setConfirming(true))}
              onBlur={() => setConfirming(false)}
              className="ml-auto text-red-700 hover:text-red-900"
            >
              {confirming ? "Delete for good?" : "Delete"}
            </button>
          </>
        )}
        {message && (
          <p role="status" className={cn("w-full", message.bad ? "text-red-700" : "text-ink-600")}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}
