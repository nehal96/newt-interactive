import { type ReactNode } from "react";

// Placeholder wording, styled so it can't be mistaken for finished prose.
export default function Draft({ children }: { children: ReactNode }) {
  return (
    <div className="my-3 w-full max-w-prose self-center border-l-2 border-dashed border-ink-300 pl-4 font-ui text-base leading-7 text-ink-500">
      {children}
    </div>
  );
}
