import { type ReactNode, forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { FiSearch, FiSliders, FiX } from "react-icons/fi";
import { cn } from "@lib/utils";
import { COLORS, type ColorName, FORMATS } from "@lib/designs/design";
import { type Filters, NO_FILTERS, type facets } from "@lib/designs/search";

const SWATCH: Record<ColorName, string> = {
  red: "#C8372D", orange: "#E5832B", yellow: "#EBC83D", green: "#4F9A51", teal: "#3C9C98", blue: "#3A66B8", purple: "#74509F",
  pink: "#E48BA6", brown: "#8A5E3B", cream: "#EFE3C4", black: "#1B1A1F", white: "#FFFFFF", grey: "#9A9A9E",
};

type Props = {
  filters: Filters;
  options: ReturnType<typeof facets>;
  /** How many pieces match, or null when nothing is being searched for. */
  count: number | null;
  /** On a phone the field is folded into its icon until it is wanted. */
  expanded: boolean;
  foldable: boolean;
  onExpand: (on: boolean) => void;
  onChange: (f: Filters) => void;
  className?: string;
};

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      className={cn("rounded-full px-3 py-1.5 font-ui text-sm transition duration-150 ease-out active:scale-[.97]", on ? "bg-ink-900 text-paper" : "bg-ink-100 text-ink-700 hover:bg-ink-200")}
    >
      {children}
    </button>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 font-ui text-xs text-ink-500">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

export const SearchBar = forwardRef<HTMLInputElement, Props>(function SearchBar(
  { filters, options, count, expanded, foldable, onExpand, onChange, className },
  ref,
) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => field.current!);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => box.current?.contains(e.target as Node) || setOpen(false);
    // On the window, since Safari doesn't focus a clicked button; captured, so it closes this before anything else reacts.
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  const active = [filters.format, filters.decade, filters.color].filter(Boolean).length;
  const toggle = <K extends "format" | "decade" | "color">(k: K, v: Filters[K]) => onChange({ ...filters, [k]: filters[k] === v ? null : v });
  const clear = () => {
    onChange(NO_FILTERS);
    onExpand(false);
  };
  const showField = expanded || count !== null;

  return (
    <div
      ref={box}
      // On a phone it is pinned to the right and grows over the title, so the filter button never moves.
      className={cn(
        "pointer-events-auto absolute right-3 top-3 transition-[width] ease-out-quint motion-reduce:transition-none md:relative md:right-auto md:top-auto md:w-[22.5rem]",
        showField ? "w-[calc(100vw-1.5rem)] duration-300" : "w-20 duration-200",
      )}
    >
      <div className={cn(className, "flex h-11 items-center rounded-full px-1 focus-within:ring-1 focus-within:ring-ink-400")}>
        <button
          aria-label="Search"
          tabIndex={-1}
          onClick={() => {
            onExpand(true);
            // Inside the tap, or iOS won't raise the keyboard.
            field.current?.focus({ preventScroll: true });
          }}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-500"
        >
          <FiSearch aria-hidden size={16} />
        </button>
        <input
          ref={field}
          tabIndex={foldable && !showField ? -1 : undefined}
          type="text"
          role="searchbox"
          enterKeyHint="search"
          value={filters.q}
          onChange={(e) => onChange({ ...filters, q: e.target.value })}
          onFocus={() => onExpand(true)}
          onBlur={(e) => {
            if (!filters.q && !box.current?.contains(e.relatedTarget)) onExpand(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key !== "Escape") return;
            e.stopPropagation();
            if (filters.q) onChange({ ...filters, q: "" });
            else e.currentTarget.blur();
          }}
          placeholder="Search"
          aria-label="Search the wall"
          className={cn(
            "h-full min-w-0 flex-1 bg-transparent font-ui text-base text-ink-900 placeholder:text-ink-400 focus:outline-none md:text-sm",
            "transition-opacity duration-200",
            !showField && "max-md:pointer-events-none max-md:opacity-0",
          )}
        />
        {count !== null && (
          <>
            <span aria-live="polite" className="shrink-0 pl-2 font-ui text-sm tabular-nums text-ink-500">
              {count}
              <span className="sr-only"> found</span>
            </span>
            <button onClick={clear} aria-label="Clear search" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-500 transition duration-150 ease-out hover:text-ink-900 active:scale-95">
              <FiX aria-hidden size={16} />
            </button>
          </>
        )}
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={active ? `Filters, ${active} on` : "Filters"}
          className={cn(
            "grid h-9 w-9 shrink-0 place-items-center rounded-full transition duration-150 ease-out active:scale-95",
            active ? "bg-ink-900 text-paper" : open ? "bg-ink-100 text-ink-900" : "text-ink-500 hover:text-ink-900",
          )}
        >
          <FiSliders aria-hidden size={16} />
        </button>
      </div>
      {open && (
        <div className="absolute right-0 top-[3.25rem] grid w-[calc(100vw-1.5rem)] gap-5 rounded-3xl bg-paper p-6 shadow-[0_0_0_1px_rgba(26,24,37,.06),0_20px_50px_-20px_rgba(26,24,37,.35)] origin-top-right animate-in fade-in zoom-in-[.97] duration-150 ease-out md:w-full">
          {options.formats.size > 0 && (
            <Row label="Format">
              {FORMATS.filter((f) => options.formats.has(f)).map((f) => (
                <Chip key={f} on={filters.format === f} onClick={() => toggle("format", f)}>
                  {f[0].toUpperCase() + f.slice(1)}
                </Chip>
              ))}
            </Row>
          )}
          {options.decades.length > 0 && (
            <Row label="Decade">
              {options.decades.map((d) => (
                <Chip key={d} on={filters.decade === d} onClick={() => toggle("decade", d)}>
                  {d}
                </Chip>
              ))}
            </Row>
          )}
          <Row label="Colour">
            {COLORS.filter((c) => options.colors.has(c)).map((c) => (
              <button
                key={c}
                aria-pressed={filters.color === c}
                aria-label={c}
                title={c[0].toUpperCase() + c.slice(1)}
                onClick={() => toggle("color", c)}
                className={cn(
                  "h-8 w-8 rounded-full border border-ink-900/15 ring-offset-2 ring-offset-paper transition-transform duration-150 ease-out active:scale-95",
                  filters.color === c ? "ring-2 ring-ink-900" : "hover:ring-1 hover:ring-ink-400",
                )}
                style={{ background: SWATCH[c] }}
              />
            ))}
          </Row>
        </div>
      )}
    </div>
  );
});
