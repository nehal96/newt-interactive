import { useEffect, useState } from "react";
import { cn } from "@lib/utils";
import { type DesignImage, srcAt, widthFor } from "@lib/designs/design";

// Widest file decoded so far, per image: a tile that scrolls back in starts from it without a flash.
const decoded = new Map<string, number>();

// A tile mounted out of sight waits this long before loading, so one that is only passing through never does.
const PASSING_MS = 90;

/** Shows the piece's colour, then the best file so far, swapping up only once the next one has decoded. */
type Props = {
  image: DesignImage;
  px: number;
  alt: string;
  near?: boolean;
  /** Fill a box sized by its parent instead of taking the image's own shape. */
  fill?: boolean;
};

export function SharpImage({ image, px, alt, near = true, fill = false }: Props) {
  const want = widthFor(image, px);
  const [have, setHave] = useState(() => decoded.get(image.base) ?? 0);
  // Only a first load fades in. A tile that remounts is already known, and would flash its flat colour.
  const [known] = useState(have > 0);

  useEffect(() => {
    if (have >= want) return;
    let live = true;
    const img = new Image();
    img.fetchPriority = near ? "high" : "low";
    const start = setTimeout(
      () => {
        img.src = srcAt(image, want);
        img.decode().then(
          () => {
            decoded.set(image.base, Math.max(want, decoded.get(image.base) ?? 0));
            if (live) setHave((w) => Math.max(w, want));
          },
          () => {},
        );
      },
      near ? 0 : PASSING_MS,
    );
    return () => {
      live = false;
      clearTimeout(start);
      // Drops a download that a fast flick has already left behind.
      if (!img.complete) img.src = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `near` only matters when the load starts
  }, [image, want, have]);

  return (
    <span
      className={cn("block overflow-hidden", fill && "h-full")}
      style={{ background: image.color, aspectRatio: fill ? undefined : `${image.width} / ${image.height}` }}
    >
      {have > 0 && (
        <img src={srcAt(image, have)} alt={alt} draggable={false} className={cn("block h-full w-full object-cover", !known && "animate-in fade-in duration-300")} />
      )}
    </span>
  );
}
