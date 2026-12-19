import { type ReactNode } from "react";
import { VisuallyHidden } from "radix-ui";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "../Sheet";

/** An inline phrase that opens a step-by-step derivation in a side panel. */
export function Derivation({
  label,
  title,
  children,
}: {
  /** The phrase in the prose that opens the panel. */
  label: ReactNode;
  /** The panel's accessible name. */
  title: string;
  children: ReactNode;
}) {
  return (
    <Sheet>
      <SheetTrigger className="underline decoration-indigo-500 decoration-2 underline-offset-[3px] hover:bg-indigo-100">
        {label}
      </SheetTrigger>
      <SheetContent>
        <VisuallyHidden.Root>
          <SheetTitle>{title}</SheetTitle>
        </VisuallyHidden.Root>
        <div className="flex flex-col text-sm">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
