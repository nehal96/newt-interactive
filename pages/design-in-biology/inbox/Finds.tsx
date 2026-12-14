import { useState } from "react";
import { FiArrowUpRight, FiCheck } from "react-icons/fi";
import { cn } from "@lib/utils";
import type { Decision, Find } from "@lib/designs/finds";

// Below this an opened piece looks soft on a laptop screen.
const SOFT_BELOW = 900;

type Props = { finds: Find[]; onDecide: (ids: string[], decision: Decision) => Promise<void> };

function Tile({ find, picked, onToggle }: { find: Find; picked: boolean; onToggle: () => void }) {
  const small = find.width && find.height ? Math.max(find.width, find.height) < SOFT_BELOW : false;
  return (
    <li className="relative [container-type:inline-size]">
      <button onClick={onToggle} aria-pressed={picked} className="block w-full text-left transition-transform duration-150 ease-out active:scale-[.98]">
        <span
          className={cn(
            "relative block aspect-square overflow-hidden bg-white p-2 ring-1 ring-ink-200 transition-shadow duration-150",
            picked ? "ring-2 ring-ink-900" : "hover:ring-ink-400",
          )}
        >
          <img src={find.thumb_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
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

/** A contact sheet: pick from pictures alone, before anything is fetched or looked up. */
export function Finds({ finds, onDecide }: Props) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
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

  if (finds.length === 0) {
    return <p className="mt-8 font-ui text-ink-500">Nothing to pick from. Ask Claude to look for something.</p>;
  }

  return (
    <>
      {batches.map((batch) => {
        const inBatch = finds.filter((f) => f.batch === batch);
        const rest = inBatch.filter((f) => !picked.has(f.id)).map((f) => f.id);
        return (
          <section key={batch} className="mt-8">
            <div className="flex items-baseline justify-between gap-4 border-b border-ink-200 pb-2">
              <h2 className="font-title text-xl text-ink-900">{batch}</h2>
              <button
                disabled={busy || rest.length === 0}
                onClick={() => decide(rest, "skipped")}
                className="whitespace-nowrap font-ui text-sm text-ink-500 hover:text-ink-900 disabled:opacity-40"
              >
                Clear {rest.length === inBatch.length ? "all" : `the other ${rest.length}`}
              </button>
            </div>
            <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 xs:grid-cols-3 md:grid-cols-5">
              {inBatch.map((f) => (
                <Tile key={f.id} find={f} picked={picked.has(f.id)} onToggle={() => toggle(f.id)} />
              ))}
            </ul>
          </section>
        );
      })}

      {picked.size > 0 && (
        <div className="sticky bottom-4 z-20 mt-8 flex justify-center">
          <div className="flex items-center gap-4 rounded-full bg-paper py-2 pl-5 pr-2 font-ui text-sm shadow-[0_0_0_1px_rgba(26,24,37,.08),0_12px_32px_-12px_rgba(26,24,37,.4)] animate-in fade-in slide-in-from-bottom-2 duration-200">
            <span className="tabular-nums text-ink-700">{picked.size} picked</span>
            <button
              disabled={busy}
              onClick={() => decide([...picked], "wanted")}
              className="rounded-full bg-ink-900 px-4 py-2 text-paper transition duration-150 ease-out active:scale-[.97] disabled:opacity-50"
            >
              Send to inbox
            </button>
          </div>
        </div>
      )}
    </>
  );
}
