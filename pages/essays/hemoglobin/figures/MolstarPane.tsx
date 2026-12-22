import { FiRotateCcw } from "react-icons/fi";
import { cn } from "@lib/utils";
import type { MolstarViewer } from "./molstar-engine";
import { PaneStatus } from "./PaneStatus";

type MolstarPaneProps = {
  viewer: MolstarViewer;
  /** What the pane shows, for screen readers. */
  label: string;
  className?: string;
};

export default function MolstarPane({ viewer, label, className }: MolstarPaneProps) {
  const { outerRef, containerRef, ready, failed, moved, retry, resetView } = viewer;

  return (
    <div
      ref={outerRef}
      className={cn("relative overflow-hidden rounded-lg bg-paper", className)}
    >
      {/* Mol* draws its own loading and error screens here, so it stays hidden until ready. */}
      <div
        ref={containerRef}
        role="img"
        aria-label={label}
        className={cn(
          "absolute inset-0 transition-opacity duration-200 ease-out",
          ready ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />
      {!ready && (
        <div className="absolute inset-0">
          <PaneStatus failed={failed} onRetry={retry} />
        </div>
      )}
      {ready && moved && (
        <button
          type="button"
          onClick={resetView}
          aria-label="Reset view"
          title="Reset view"
          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-paper/80 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
        >
          <FiRotateCcw className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
