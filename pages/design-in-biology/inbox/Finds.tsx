import { useEffect, useState } from "react";
import { FiArrowUpRight, FiCheck, FiMaximize2, FiX } from "react-icons/fi";
import { cn } from "@lib/utils";
import type { Decision, Find } from "@lib/designs/finds";
import { FLOAT } from "../Card";
import { MovesBadge } from "../Motion";
import { Expanded } from "./Expanded";
import { Empty, GroupHeading } from "./Heading";
import { Masonry } from "./Masonry";

// Below this an opened piece looks soft on a laptop screen.
const SOFT_BELOW = 900;

type Props = { finds: Find[]; onDecide: (ids: string[], decision: Decision) => Promise<void> };

type TileProps = { find: Find; picked: boolean; onToggle: () => void; onExpand: () => void; onRemove: () => void };

function Tile({ find, picked, onToggle, onExpand, onRemove }: TileProps) {
  const small = find.width && find.height ? Math.max(find.width, find.height) < SOFT_BELOW : false;
  return (
    <div className="group relative">
      <button onClick={onToggle} aria-pressed={picked} className="block w-full text-left transition-transform duration-150 ease-out active:scale-[.98]">
        <span
          className={cn(
            "relative block ring-offset-4 ring-offset-paper transition-shadow duration-150",
            picked ? "ring-2 ring-ink-900" : "group-hover:ring-1 group-hover:ring-ink-300",
          )}
          style={find.width && find.height ? { aspectRatio: `${find.width} / ${find.height}` } : undefined}
        >
          <img src={find.thumb_url} alt="" loading="lazy" referrerPolicy="no-referrer" className={cn("block h-full w-full bg-ink-100/60 object-contain transition-opacity duration-150", picked && "opacity-90")} />
          {find.motion_url && <MovesBadge className="absolute bottom-2 left-2" />}
          {picked && (
            <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-ink-900 text-paper shadow-sm animate-in fade-in zoom-in-75 duration-150">
              <FiCheck aria-hidden size={15} />
            </span>
          )}
        </span>
        <span className="mt-2 line-clamp-2 pr-7 font-ui text-[0.8125rem] leading-snug text-ink-800">{find.title}</span>
        {find.width && find.height && (
          <span className={cn("mt-0.5 block font-ui text-xs tabular-nums", small ? "text-red-700" : "text-ink-500")}>
            {find.width} × {find.height}
            {small && ", small"}
          </span>
        )}
      </button>
      <span className="pointer-events-none absolute inset-x-2 top-2 flex justify-between opacity-100 transition-opacity duration-150 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
        <button
          onClick={onRemove}
          aria-label={`Remove ${find.title}`}
          title="Remove"
          className={cn(FLOAT, "pointer-events-auto grid h-7 w-7 place-items-center rounded-full text-ink-600 transition duration-150 ease-out hover:text-ink-900 active:scale-95")}
        >
          <FiX aria-hidden size={14} />
        </button>
        <button
          onClick={onExpand}
          data-expand={find.id}
          aria-label={`Expand ${find.title}`}
          title="Expand"
          className={cn(FLOAT, "pointer-events-auto grid h-7 w-7 scroll-my-24 place-items-center rounded-full text-ink-700 transition duration-150 ease-out hover:text-ink-900 active:scale-95", picked && "invisible")}
        >
          <FiMaximize2 aria-hidden size={13} />
        </button>
      </span>
      {find.source_url && (
        <a
          href={find.source_url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Source of ${find.title}`}
          title="Source"
          className="absolute bottom-[1.125rem] right-0 grid h-7 w-7 translate-y-full place-items-center text-ink-400 hover:text-ink-900"
        >
          <FiArrowUpRight aria-hidden size={15} />
        </a>
      )}
    </div>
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
    return <Empty>Nothing to pick from. Ask Claude to look for something.</Empty>;
  }

  return (
    <>
      {batches.map((batch) => {
        const inBatch = finds.filter((f) => f.batch === batch);
        return (
          <section key={batch} className="mt-2 pb-10">
            <GroupHeading title={batch} count={inBatch.length} />
            <Masonry
              min={210}
              className="mt-5"
              items={inBatch.map((f) => ({
                key: f.id,
                ratio: f.width && f.height ? f.width / f.height : 1,
                node: <Tile find={f} picked={picked.has(f.id)} onToggle={() => toggle(f.id)} onExpand={() => setExpanded(f.id)} onRemove={() => remove([f.id])} />,
              }))}
            />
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
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-3">
          <div
            role="status"
            className={cn(FLOAT, "pointer-events-auto flex items-center gap-1 rounded-full py-1.5 pl-5 pr-1.5 font-ui text-sm animate-in fade-in slide-in-from-bottom-2 duration-200")}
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
