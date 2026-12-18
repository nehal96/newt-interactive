// A pane of liquid glass: what's behind it bends at the rim. Chromium alone can refract a backdrop; elsewhere it's frosted.
import {
  type ReactNode,
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { cn } from "@lib/utils";

const BEZEL = 22;
const BEND = 70;

/** A displacement map for a rounded rectangle: flat in the middle, bending outward across the bezel like a lens's edge. */
function lensMap(w: number, h: number, radius: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const [hw, hh, r] = [w / 2, h / 2, Math.min(radius, w / 2, h / 2)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hw;
      const py = y + 0.5 - hh;
      const qx = Math.abs(px) - (hw - r);
      const qy = Math.abs(py) - (hh - r);
      const depth =
        r -
        (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
          Math.min(Math.max(qx, qy), 0));
      let nx = 0;
      let ny = 0;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy);
        [nx, ny] = [qx / l, qy / l];
      } else if (qx > qy) nx = 1;
      else ny = 1;
      // A rounded bezel: steepest at the rim, easing to nothing where the flat face begins.
      const t = Math.max(0, 1 - depth / BEZEL);
      const bend = t * t * (3 - 2 * t);
      const i = 4 * (y * w + x);
      img.data[i] = 128 + 127 * bend * nx * Math.sign(px || 1);
      img.data[i + 1] = 128 + 127 * bend * ny * Math.sign(py || 1);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/**
 * Safari and Firefox take no SVG filter on a backdrop, and drop the whole declaration if given one. A device with little
 * memory, or a visitor who asked for less transparency, gets frosted glass instead.
 */
export function canRefract() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (
    /\bChrome\//.test(nav.userAgent) &&
    !matchMedia("(prefers-reduced-transparency: reduce)").matches &&
    !(nav.deviceMemory && nav.deviceMemory < 4)
  );
}

/** `refract` false gives frosted glass. */
type Props = {
  radius: number;
  refract?: boolean;
  className?: string;
  children: ReactNode;
};

export const LiquidGlass = forwardRef<HTMLDivElement | null, Props>(
  function LiquidGlass({ radius, refract = true, className, children }, ref) {
    const id = `lens${useId().replace(/:/g, "")}`;
    const el = useRef<HTMLDivElement>(null);
    useImperativeHandle(ref, () => el.current);
    const [lens, setLens] = useState<{
      w: number;
      h: number;
      map: string;
    } | null>(null);

    useEffect(() => {
      if (!refract || !canRefract()) return setLens(null);
      const box = el.current!;
      const draw = () => {
        const [w, h] = [
          Math.round(box.offsetWidth),
          Math.round(box.offsetHeight),
        ];
        if (w && h)
          setLens((l) =>
            l && l.w === w && l.h === h
              ? l
              : { w, h, map: lensMap(w, h, radius) },
          );
      };
      draw();
      const ro = new ResizeObserver(draw);
      ro.observe(box);
      return () => ro.disconnect();
    }, [radius, refract]);

    return (
      <div
        ref={el}
        className={cn(
          "relative isolate shadow-[0_18px_40px_-16px_rgba(26,24,37,.45),0_2px_6px_-2px_rgba(26,24,37,.2)]",
          !lens && "backdrop-blur-md backdrop-saturate-[1.8]",
          className,
        )}
        style={{
          borderRadius: radius,
          ...(lens && {
            backdropFilter: `url(#${id}) blur(3px) saturate(1.7) brightness(1.04)`,
          }),
        }}
      >
        {lens && (
          <svg aria-hidden className="absolute h-0 w-0">
            <filter
              id={id}
              x="0"
              y="0"
              width={lens.w}
              height={lens.h}
              filterUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={lens.map}
                x="0"
                y="0"
                width={lens.w}
                height={lens.h}
                result="map"
                preserveAspectRatio="none"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="map"
                scale={BEND}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </svg>
        )}
        {/* The tint, then the rim catching light along the top and fading round the sides. */}
        <span
          aria-hidden
          className="absolute inset-0 -z-10 bg-white/25"
          style={{ borderRadius: radius }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 shadow-[inset_1.5px_1.5px_0_-0.5px_rgba(255,255,255,.9),inset_-1px_-1px_0_-0.5px_rgba(255,255,255,.55),inset_0_0_10px_rgba(255,255,255,.35)]"
          style={{ borderRadius: radius }}
        />
        {children}
      </div>
    );
  },
);
