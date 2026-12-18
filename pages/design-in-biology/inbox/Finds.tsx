import { useEffect, useState } from "react";
import { FiArrowUpRight, FiCheck, FiMaximize2, FiX } from "react-icons/fi";
import { cn } from "@lib/utils";
import type { Decision, Find } from "@lib/designs/finds";
import { MovesBadge } from "../wall/Motion";
import { Expanded } from "./Expanded";

// Below this an opened piece looks soft on a laptop screen.
const SOFT_BELOW = 900;

type Props = { finds: Find[]; onDecide: (ids: string[], decision: Decision) => Promise<void> };

type TileProps = { find: Find; picked: boolean; onToggle: () => void; onExpand: () => void; onRemove: () => void };

function Tile({ find, picked, onToggle, onExpand, onRemove }: TileProps) {
  const small = find.width && find.height ? Math.max(find.width, find.height) < SOFT_BELOW : false;
  return (
    <li className="group relative [container-type:inline-size]">
      <button onClick={onToggle} aria-pressed={picked} className="block w-full text-left transition-transform duration-150 ease-out active:scale-[.98]">
        <span
          className={cn(
            "relative block aspect-square overflow-hidden bg-white p-2 ring-1 ring-ink-200 transition-shadow duration-150",
            picked ? "ring-2 ring-ink-900" : "hover:ring-ink-400",
          )}
        >
          <img src={find.thumb_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
          {find.motion_url && <MovesBadge className="absolute bottom-2 left-2" />}
          {picked && (
            <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-ink-900 text-paper animate-in fade-in zoom-in-95 duration-150">
              <FiCheck aria-hidden size={15} />
            </span>
          )}
        </span>
        <span className="mt-2 line-clamp-2 pr-6 font-ui text-sm leading-snug text-ink-900">{find.title}</span>
        {find.width && find.height && (
          <span className={cn("mt-0.5 block font-ui text-xs tabular-nums", small ? "text-red-700" : "text-ink-500")}>
            {find.width} × {find.height}
            {small && ", small"}
          </span>
        )}
      </button>
      <button
        onClick={onRemove}
        aria-label={`Remove ${find.title}`}
        title="Remove"
        className={cn(
          "absolute left-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-paper text-ink-500 shadow-[0_0_0_1px_rgba(26,24,37,.1)] transition duration-150 ease-out hover:text-ink-900 active:scale-95",
          "focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100",
        )}
      >
        <FiX aria-hidden size={14} />
      </button>
      <button
        onClick={onExpand}
        data-expand={find.id}
        aria-label={`Expand ${find.title}`}
        title="Expand"
        className="absolute right-1.5 top-[calc(100cqw-2.375rem)] grid h-8 w-8 scroll-my-24 place-items-center rounded-full bg-paper text-ink-700 shadow-[0_0_0_1px_rgba(26,24,37,.1)] transition duration-150 ease-out hover:text-ink-900 active:scale-95"
      >
        <FiMaximize2 aria-hidden size={14} />
      </button>
      {find.source_url && (
        <a
          href={find.source_url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Source of ${find.title}`}
          className="absolute right-0 top-[calc(100cqw+0.25rem)] grid h-7 w-7 place-items-center text-ink-400 hover:text-ink-900"
        >
          <FiArrowUpRight aria-hidden size={15} />
        </a>
      )}
    </li>
  );
}

const UNDO_MS = 8000;
const ACTION = "rounded-full px-4 py-2 transition duration-150 ease-out active:scale-[.97] disabled:opacity-50";

/** A contact sheet: pick from pictures alone, before anything is fetched or looked up. Whatever isn't touched stays. */
export function Finds({ finds, onDecide }: Props) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string>();
  const open = finds.find((f) => f.id === expanded);
  const batches = [...new Set(finds.map((f) => f.batch))];

  const toggle = (id: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const decide = async (ids: string[], decision: Decision) => {
    setBusy(true);
    try {
      await onDecide(ids, decision);
      setPicked((p) => new Set([...p].filter((id) => !ids.includes(id))));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (ids: string[]) => {
    await decide(ids, "skipped");
    setRemoved(ids);
  };

  useEffect(() => {
    if (removed.length === 0) return;
    const t = setTimeout(() => setRemoved([]), UNDO_MS);
    return () => clearTimeout(t);
  }, [removed]);

  if (finds.length === 0 && removed.length === 0) {
    return <p className="mt-8 font-ui text-ink-500">Nothing to pick from. Ask Claude to look for something.</p>;
  }

  return (
    <>
      {batches.map((batch) => {
        const inBatch = finds.filter((f) => f.batch === batch);
        return (
          <section key={batch} className="mt-8">
            <h2 className="flex items-baseline gap-x-3 border-b border-ink-200 pb-2 font-title text-xl text-ink-900">
              {batch}
              <span className="font-ui text-sm tabular-nums text-ink-500">{inBatch.length}</span>
            </h2>
            <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 xs:grid-cols-3 md:grid-cols-5">
              {inBatch.map((f) => (
                <Tile key={f.id} find={f} picked={picked.has(f.id)} onToggle={() => toggle(f.id)} onExpand={() => setExpanded(f.id)} onRemove={() => remove([f.id])} />
              ))}
            </ul>
          </section>
        );
      })}

      <Expanded
        finds={finds.filter((f) => f.batch === open?.batch)}
        id={expanded}
        picked={expanded !== undefined && picked.has(expanded)}
        onPick={() => expanded && toggle(expanded)}
        onMove={setExpanded}
        onClose={() => setExpanded(undefined)}
      />

      {(picked.size > 0 || removed.length > 0) && (
        <div className="sticky bottom-4 z-20 mt-8 flex justify-center">
          <div
            role="status"
            className="flex items-center gap-1 rounded-full bg-paper py-2 pl-5 pr-2 font-ui text-sm shadow-[0_0_0_1px_rgba(26,24,37,.08),0_12px_32px_-12px_rgba(26,24,37,.4)] animate-in fade-in slide-in-from-bottom-2 duration-200"
          >
            {picked.size > 0 ? (
              <>
                <span className="mr-2 tabular-nums text-ink-700">{picked.size} picked</span>
                <button disabled={busy} onClick={() => remove([...picked])} className={cn(ACTION, "text-ink-600 hover:text-ink-900")}>
                  Remove
                </button>
                <button disabled={busy} onClick={() => decide([...picked], "wanted")} className={cn(ACTION, "bg-ink-900 text-paper")}>
                  Send to inbox
                </button>
              </>
            ) : (
              <>
                <span className="tabular-nums text-ink-700">{removed.length} removed</span>
                <button
                  disabled={busy}
                  onClick={() => {
                    decide(removed, "new");
                    setRemoved([]);
                  }}
                  className={cn(ACTION, "font-medium text-ink-900")}
                >
                  Undo
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
