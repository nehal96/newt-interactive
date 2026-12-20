import { type ComponentPropsWithoutRef, forwardRef, type ReactNode } from "react";
import { Toggle } from "radix-ui";
import { cn } from "@lib/utils";

/** `#rrggbb` → the same colour at `alpha` (0–1); color-mix is past the Safari 15.4 floor. */
const tint = (hex: string, alpha: number) =>
  `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;

/** An on/off filter pill, optionally keyed to a series colour. */
export const Chip = forwardRef<
  HTMLButtonElement,
  Omit<ComponentPropsWithoutRef<typeof Toggle.Root>, "color"> & {
    pressed: boolean;
    onPressedChange: (pressed: boolean) => void;
    /** A `#rrggbb` series colour: the swatch, and the pill's colour while on. */
    color?: string;
    children: ReactNode;
  }
>(({ pressed, onPressedChange, color, children, className, style, ...props }, ref) => (
  <Toggle.Root
    ref={ref}
    pressed={pressed}
    onPressedChange={onPressedChange}
    className={cn(
      "inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-sm text-slate-500 transition-colors duration-150 hover:text-slate-700",
      className
    )}
    style={
      pressed && color
        ? { borderColor: color, color, backgroundColor: tint(color, 0.08), ...style }
        : style
    }
    {...props}
  >
    {color && (
      <span
        aria-hidden
        className="h-2.5 w-2.5 rounded-full"
        style={{ backgroundColor: color }}
      />
    )}
    {children}
  </Toggle.Root>
));
Chip.displayName = "Chip";
