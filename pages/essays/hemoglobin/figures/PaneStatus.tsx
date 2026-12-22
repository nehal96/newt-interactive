type PaneStatusProps = {
  failed?: boolean;
  onRetry?: () => void;
};

export function PaneStatus({ failed = false, onRetry }: PaneStatusProps) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-lg bg-paper text-xs text-slate-400">
      {failed ? (
        <>
          <p role="status" className="text-sm text-slate-500">
            This 3D model couldn’t load.
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md bg-slate-100 px-3 py-1.5 text-sm text-slate-700 transition-colors hover:bg-slate-200"
            >
              Try again
            </button>
          )}
        </>
      ) : (
        "Loading 3D…"
      )}
    </div>
  );
}

type ChunkState = { error?: Error | null; retry?: () => void };

/** The `loading` option for a viewer's `next/dynamic` import. */
export const chunkStatus = ({ error, retry }: ChunkState) => (
  <PaneStatus failed={!!error} onRetry={retry} />
);
