import { type ReactNode } from "react";
import { ToggleGroup } from "radix-ui";
import { cn } from "@lib/utils";

const VARIANTS = {
  pill: {
    root: "inline-flex rounded-full bg-slate-100 p-1 text-sm",
    item: "rounded-full px-4 py-1.5 text-slate-500 transition-colors duration-150 hover:text-slate-700 data-[state=on]:bg-white data-[state=on]:font-medium data-[state=on]:text-slate-800 data-[state=on]:shadow-sm",
  },
  tabs: {
    root: "inline-flex h-10 items-center rounded-md bg-slate-200 p-1 text-sm",
    item: "inline-flex items-center justify-center whitespace-nowrap rounded px-3 py-1.5 font-medium text-slate-900 transition-colors duration-150 mx-[2px] first:ml-0 last:mr-0 hover:bg-slate-100 data-[state=on]:bg-slate-50 data-[state=on]:shadow-sm",
  },
};

/**
 * A one-of-N choice: arrow keys move between options, one is always on.
 * `pill` sits on the paper; `tabs` sits inside a grey panel.
 */
export function Segmented<T extends string>({
  value,
  onValueChange,
  options,
  label,
  variant = "pill",
  className,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: { value: T; label: ReactNode }[];
  /** Names the group for screen readers. */
  label: string;
  variant?: keyof typeof VARIANTS;
  className?: string;
}) {
  const styles = VARIANTS[variant];
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // Radix lets a single group be emptied by re-pressing the active item.
      onValueChange={(next) => next && onValueChange(next as T)}
      aria-label={label}
      className={cn(styles.root, className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className={styles.item}
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
