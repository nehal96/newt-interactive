import { type ReactNode } from "react";
import { cn } from "@lib/utils";

/**
 * A figure on the paper: no frame, no fill. Article-export finds figures by
 * their <figure>, in document order.
 */
export function Figure({
  caption,
  width = "xl",
  className,
  children,
}: {
  caption?: ReactNode;
  /** "xl" (36rem) for single charts; "wide" for side-by-side figures. */
  width?: "xl" | "wide";
  className?: string;
  children: ReactNode;
}) {
  return (
    <figure className={cn("my-8 w-full scroll-mt-24 lg:my-12", className)}>
      <div className={cn("mx-auto w-full", width === "xl" && "max-w-xl")}>
        {children}
        {caption && (
          <figcaption className="mt-3 text-center font-ui text-sm text-slate-500">
            {caption}
          </figcaption>
        )}
      </div>
    </figure>
  );
}
