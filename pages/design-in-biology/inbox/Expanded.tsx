import { type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FiArrowUpRight, FiCheck, FiChevronLeft, FiChevronRight, FiX } from "react-icons/fi";
import { Dialog } from "radix-ui";
import { cn } from "@lib/utils";
import type { Find } from "@lib/designs/finds";

const ROUND = "grid h-10 w-10 place-items-center rounded-full text-ink-900 transition duration-150 ease-out hover:bg-ink-100 active:scale-95";
// A press that keeps the focus where it was, so Space still picks after a click on the picture or an arrow.
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();

/** Where on the picture a zoom started, as fractions of it, and where that was in the stage. */
type Zoom = { width: number; fx: number; fy: number; x: number; y: number };

function Picture({ find }: { find: Find }) {
  const stage = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean }>();
  const [size, setSize] = useState(find.width && find.height ? { w: find.width, h: find.height } : null);
  const [full, setFull] = useState<"loading" | "ready" | "failed">("loading");
  const [zoom, setZoom] = useState<Zoom | null>(null);

  useLayoutEffect(() => {
    if (!zoom || !stage.current || !box.current) return;
    stage.current.scrollLeft = box.current.offsetLeft + zoom.fx * box.current.offsetWidth - zoom.x;
    stage.current.scrollTop = box.current.offsetTop + zoom.fy * box.current.offsetHeight - zoom.y;
  }, [zoom]);

  const toggle = (e: React.MouseEvent) => {
    if (e.detail && drag.current?.moved) return;
    if (zoom || !stage.current || !box.current) return setZoom(null);
    const b = box.current.getBoundingClientRect();
    const s = stage.current.getBoundingClientRect();
    // A press from the keyboard has no position, so it zooms on the middle.
    const at = e.detail ? { x: e.clientX, y: e.clientY } : { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    const width = Math.min(Math.max(size?.w ?? 0, b.width * 2), b.width * 4);
    setZoom({ width, fx: (at.x - b.left) / b.width, fy: (at.y - b.top) / b.height, x: at.x - s.left, y: at.y - s.top });
  };

  const down = (e: PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    if (zoom && e.pointerType === "mouse") e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!zoom || !d || !stage.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    stage.current.scrollBy(d.x - e.clientX, d.y - e.clientY);
    drag.current = { x: e.clientX, y: e.clientY, moved: true };
  };

  const ratio = size ? size.w / size.h : 1;
  return (
    <div className="relative min-h-0 flex-1">
      <div ref={stage} className="flex h-full overflow-auto overscroll-contain [container-type:size]">
        <button
          ref={box}
          aria-label={zoom ? "Zoom out" : "Zoom in"}
          onMouseDown={keepFocus}
          onPointerDown={down}
          onPointerMove={move}
          onClick={toggle}
          className={cn("relative m-auto block shrink-0", zoom ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in")}
          style={{ aspectRatio: ratio, width: zoom ? zoom.width : `min(100cqw, 100cqh * ${ratio}${size ? `, ${size.w}px` : ""})` }}
        >
          <img src={find.thumb_url} alt="" draggable={false} referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-contain" />
          <img
            src={find.image_url}
            alt={find.title}
            draggable={false}
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              setFull("ready");
              if (!size) setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });
            }}
            onError={() => setFull("failed")}
            className={cn("absolute inset-0 h-full w-full object-contain", full !== "ready" && "opacity-0")}
          />
        </button>
      </div>
      {full !== "ready" && (
        <p role="status" className="pointer-events-none absolute inset-x-0 bottom-3 text-center font-ui text-xs">
          <span className={cn("rounded-full bg-paper px-3 py-1.5", full === "failed" ? "text-red-700" : "text-ink-600")}>
            {full === "failed" ? "The full picture didn't load, so this is the small one." : "Loading the full picture…"}
          </span>
        </p>
      )}
    </div>
  );
}

type Props = {
  finds: Find[];
  /** The find on show, or none when closed. */
  id?: string;
  picked: boolean;
  onPick: () => void;
  onMove: (id: string) => void;
  onClose: () => void;
};

/** One find, as large as the screen allows, with the rest a key press away. */
export function Expanded({ finds, id, picked, onPick, onMove, onClose }: Props) {
  const pick = useRef<HTMLButtonElement>(null);
  const last = useRef<string>();
  const at = finds.findIndex((f) => f.id === id);
  const find = finds[at];
  const step = (by: 1 | -1) => onMove(finds[(at + by + finds.length) % finds.length].id);
  const next = finds[at + 1]?.image_url;

  useEffect(() => {
    if (id) last.current = id;
  }, [id]);

  useEffect(() => {
    if (!find || !next) return;
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.src = next;
  }, [find, next]);

  return (
    <Dialog.Root open={Boolean(find)} onOpenChange={(open) => open || onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            pick.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            const tile = document.querySelector<HTMLElement>(`[data-expand="${last.current}"]`);
            tile?.focus({ preventScroll: true });
            tile?.scrollIntoView({ block: "nearest" });
          }}
          onKeyDown={(e) => {
            if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
            e.preventDefault();
            step(e.key === "ArrowRight" ? 1 : -1);
          }}
          className="fixed inset-0 z-50 flex flex-col bg-paper outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:duration-150"
        >
          {find && (
            <>
              <header className="flex items-start gap-x-4 px-4 pb-3 pt-3 sm:px-6">
                <div className="min-w-0 flex-1 pt-1">
                  <Dialog.Title className="truncate font-title text-lg leading-snug text-ink-900">{find.title}</Dialog.Title>
                  <p className="mt-0.5 flex gap-x-4 font-ui text-xs text-ink-500">
                    {find.width && find.height && (
                      <span className="tabular-nums">
                        {find.width} × {find.height}
                      </span>
                    )}
                    {find.source_url && (
                      <a href={find.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink-900">
                        Source <FiArrowUpRight aria-hidden />
                      </a>
                    )}
                  </p>
                </div>
                <Dialog.Close aria-label="Close" className={ROUND}>
                  <FiX aria-hidden size={20} />
                </Dialog.Close>
              </header>

              <Picture key={find.id} find={find} />

              <footer className="flex items-center justify-center gap-x-2 px-4 py-3 font-ui text-sm">
                <button aria-label="Previous" onMouseDown={keepFocus} onClick={() => step(-1)} className={ROUND}>
                  <FiChevronLeft aria-hidden size={20} />
                </button>
                <span className="min-w-[4.5rem] text-center tabular-nums text-ink-600">
                  {at + 1} of {finds.length}
                </span>
                <button aria-label="Next" onMouseDown={keepFocus} onClick={() => step(1)} className={ROUND}>
                  <FiChevronRight aria-hidden size={20} />
                </button>
                <button
                  ref={pick}
                  aria-pressed={picked}
                  onClick={onPick}
                  className={cn(
                    "ml-3 inline-flex min-w-[6rem] items-center justify-center gap-1.5 rounded-full px-4 py-2 ring-1 ring-ink-900 transition duration-150 ease-out active:scale-[.97]",
                    picked ? "bg-ink-900 text-paper" : "text-ink-900",
                  )}
                >
                  {picked && <FiCheck aria-hidden size={15} />}
                  {picked ? "Picked" : "Pick"}
                </button>
              </footer>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
