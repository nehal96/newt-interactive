import type { ReactNode } from "react";

/** A group's title, held under the floating bar while its pieces scroll by. */
export function GroupHeading({ title, count, note }: { title: string; count?: number; note?: ReactNode }) {
  return (
    <div className="sticky top-[6.75rem] z-10 -mx-3 flex items-baseline justify-between gap-4 rounded-full bg-paper/85 px-3 py-2 backdrop-blur-md md:top-[4.5rem]">
      <h2 className="flex items-baseline gap-x-2.5 font-title text-xl text-ink-900">
        {title}
        {count !== undefined && <span className="font-ui text-sm tabular-nums text-ink-400">{count}</span>}
      </h2>
      {note && <p className="font-ui text-sm text-ink-500 max-sm:hidden">{note}</p>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="mx-auto mt-24 max-w-sm text-center font-body text-lg leading-relaxed text-ink-500">{children}</p>;
}
