// The name and props are kept from the Tippy original: MDX and the
// article-export rules find footnotes by `TippyTooltip` / `TippyTooltipContent`.
import { Popover } from "radix-ui";
import { ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@lib/utils";

type HighlightColorType =
  | "newt-blue-50"
  | "newt-blue-100"
  | "slate-50"
  | "slate-100"
  | "indigo-50"
  | "indigo-100";

interface TippyTooltipProps {
  children?: ReactNode;
  content: ReactNode;
  highlightColor?: HighlightColorType;
  iconColor?: HighlightColorType;
  /** "info" is the "i" pill; "footnote" an auto-numbered superscript (CSS counter in globals.css). */
  variant?: "info" | "footnote";
  placement?: "top" | "right" | "bottom" | "left";
}

export const TippyTooltipContent = ({ children }: { children: ReactNode }) => (
  <div className="p-2">{children}</div>
);

const OPEN_DELAY = 80;
const CLOSE_DELAY = 150;

const TippyTooltip = ({
  children,
  content,
  highlightColor = "newt-blue-50",
  iconColor = "newt-blue-100",
  variant = "info",
  placement = "top",
}: TippyTooltipProps) => {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const later = (next: boolean, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), ms);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  // Hover opens it for a mouse, as Tippy did; touch and keyboard open it by
  // pressing the marker, which Popover handles.
  const hover = {
    onPointerEnter: (e: React.PointerEvent) =>
      e.pointerType === "mouse" && later(true, OPEN_DELAY),
    onPointerLeave: (e: React.PointerEvent) =>
      e.pointerType === "mouse" && later(false, CLOSE_DELAY),
  };

  return (
    <>
      <span className={open ? `bg-${highlightColor}` : ""}>{children}</span>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger
          {...hover}
          aria-label={variant === "footnote" ? "Footnote" : "More information"}
          className="cursor-pointer appearance-none rounded-sm border-0 bg-transparent p-0 align-baseline font-[inherit] text-[length:inherit] leading-none"
        >
          {variant === "footnote" ? (
            <sup className="newt-footnote-marker" />
          ) : (
            <span
              className={`relative bg-${iconColor} -top-2 ml-0.5 rounded-full px-1.5 text-xs font-medium`}
            >
              i
            </span>
          )}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            {...hover}
            side={placement}
            sideOffset={6}
            collisionPadding={5}
            onOpenAutoFocus={(e) => e.preventDefault()}
            className="z-50 max-w-[min(350px,calc(100vw-10px))] rounded bg-ink-900 font-ui text-sm leading-[1.4] text-paper shadow-md duration-150 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
          >
            {content}
            <Popover.Arrow className={cn("fill-ink-900")} width={14} height={7} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
};

export default TippyTooltip;
