import { cn } from "@lib/utils";

/** Text with the piece's Latin names set in italics. `title` is for text in the title face, whose italic is its own font. */
export function Latin({ children, names, title }: { children: string; names: string[]; title?: boolean }) {
  if (names.length === 0) return <>{children}</>;
  // Longest first, so "Mycoplasma mycoides" isn't cut short by "Mycoplasma".
  const any = [...names].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = children.split(new RegExp(`\\b(${any.join("|")})\\b`));
  return <>{parts.map((p, i) => (i % 2 ? <i key={i} className={cn(title && "font-title-italic")}>{p}</i> : p))}</>;
}
