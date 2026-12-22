// Keeps a Mol* pane from capturing the page's scroll.

const DECIDE_AFTER_PX = 8;

type Mode = "idle" | "undecided" | "scroll" | "rotate" | "pinch";

/**
 * A plain wheel and a vertical swipe scroll the page. Mol* gets mouse drags,
 * Ctrl/⌘-wheel, two-finger gestures, and sideways one-finger drags, which it
 * receives as mouse drags because its own touchstart handler blocks scrolling.
 */
export function attachPaneGestures(pane: HTMLElement) {
  let mode: Mode = "idle";
  let start: Touch | null = null;
  let last: Touch | null = null;

  const mouse = (type: string, target: EventTarget, at: Touch, buttons: number) =>
    target.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        button: 0,
        buttons,
        clientX: at.clientX,
        clientY: at.clientY,
      })
    );

  const endRotation = () => {
    if (mode === "rotate" && last) mouse("mouseup", window, last, 0);
  };

  const onWheel = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length > 1) {
      endRotation();
      mode = "pinch";
      return;
    }
    e.stopPropagation();
    mode = "undecided";
    start = last = e.touches[0];
  };

  const onTouchMove = (e: TouchEvent) => {
    if (mode === "pinch") return;
    e.stopPropagation();
    if (!start) return;
    last = e.touches[0];

    if (mode === "undecided") {
      const dx = Math.abs(last.clientX - start.clientX);
      const dy = Math.abs(last.clientY - start.clientY);
      if (Math.max(dx, dy) < DECIDE_AFTER_PX) return;
      mode = dx > dy ? "rotate" : "scroll";
      if (mode === "rotate") mouse("mousedown", start.target, start, 1);
    }
    if (mode === "rotate") {
      if (e.cancelable) e.preventDefault();
      mouse("mousemove", window, last, 1);
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (mode !== "pinch") e.stopPropagation();
    endRotation();
    if (e.touches.length === 0) {
      mode = "idle";
      start = last = null;
    } else if (mode !== "pinch") {
      mode = "scroll";
    }
  };

  const touchAction = pane.style.touchAction;
  pane.style.touchAction = "pan-y";
  pane.addEventListener("wheel", onWheel, { capture: true, passive: true });
  pane.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
  pane.addEventListener("touchmove", onTouchMove, { capture: true, passive: false });
  pane.addEventListener("touchend", onTouchEnd, { capture: true });
  pane.addEventListener("touchcancel", onTouchEnd, { capture: true });

  return () => {
    endRotation();
    pane.style.touchAction = touchAction;
    pane.removeEventListener("wheel", onWheel, true);
    pane.removeEventListener("touchstart", onTouchStart, true);
    pane.removeEventListener("touchmove", onTouchMove, true);
    pane.removeEventListener("touchend", onTouchEnd, true);
    pane.removeEventListener("touchcancel", onTouchEnd, true);
  };
}
