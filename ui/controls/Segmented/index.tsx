import { type ReactNode } from "react";
import { ToggleGroup } from "radix-ui";
import { cn } from "@lib/utils";

/** A one-of-N choice: arrow keys move between options, one is always on. */
export function Segmented<T extends string>({
  value,
  onValueChange,
  options,
  label,
  className,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: { value: T; label: ReactNode }[];
  /** Names the group for screen readers. */
  label: string;
  className?: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // Radix lets a single group be emptied by re-pressing the active item.
      onValueChange={(next) => next && onValueChange(next as T)}
      aria-label={label}
      className={cn("inline-flex rounded-full bg-slate-100 p-1 text-sm", className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className="rounded-full px-4 py-1.5 text-slate-500 transition-colors duration-150 hover:text-slate-700 data-[state=on]:bg-white data-[state=on]:font-medium data-[state=on]:text-slate-800 data-[state=on]:shadow-sm"
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
