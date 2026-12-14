import { useEffect, useState } from "react";
import { cn } from "@lib/utils";
import { type DesignImage, srcAt, widthFor } from "@lib/designs/design";

// Widest file decoded so far, per image: a tile that scrolls back in starts from it without a flash.
const decoded = new Map<string, number>();

/** Shows the piece's colour, then the best file so far, swapping up only once the next one has decoded. */
export function SharpImage({ image, px, alt, className }: { image: DesignImage; px: number; alt: string; className?: string }) {
  const want = widthFor(image, px);
  const [have, setHave] = useState(() => decoded.get(image.base) ?? 0);
  // Only a first load fades in. A tile that remounts is already known, and would flash its flat colour.
  const [known] = useState(have > 0);

  useEffect(() => {
    if (have >= want) return;
    let live = true;
    const img = new Image();
    img.src = srcAt(image, want);
    img.decode().then(
      () => {
        decoded.set(image.base, Math.max(want, decoded.get(image.base) ?? 0));
        if (live) setHave((w) => Math.max(w, want));
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [image, want, have]);

  return (
    <span className={cn("block overflow-hidden", className)} style={{ background: image.color, aspectRatio: `${image.width} / ${image.height}` }}>
      {have > 0 && <img src={srcAt(image, have)} alt={alt} draggable={false} className={cn("block h-full w-full", !known && "animate-in fade-in duration-300")} />}
    </span>
  );
}
