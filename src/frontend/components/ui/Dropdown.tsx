"use client";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

type Props = {
  label: string;
  trigger: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: "start" | "end";
  triggerClassName?: string;
  panelClassName?: string;
  // "fixed" escapes containers that clip overflow, such as scrolling tables.
  strategy?: "absolute" | "fixed";
};

// Disclosure-style dropdown: the trigger toggles a panel of links or buttons.
// Escape and outside clicks close it; Escape returns focus to the trigger.
export function Dropdown({
  label,
  trigger,
  children,
  align = "end",
  triggerClassName = "btn btn-ghost",
  panelClassName = "w-56",
  strategy = "absolute",
}: Props) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties>({});
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const place = useCallback(() => {
    const rect = button.current?.getBoundingClientRect();
    if (strategy === "fixed" && rect)
      setPosition({
        position: "fixed",
        top: rect.bottom + 4,
        right: window.innerWidth - rect.right,
      });
  }, [strategy]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    // Keep a fixed panel attached to its trigger while the page scrolls.
    const onMove = () => place();
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    if (strategy === "fixed") {
      window.addEventListener("scroll", onMove, true);
      window.addEventListener("resize", onMove);
    }
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, strategy, place]);
  const close = () => setOpen(false);
  const side = align === "end" ? "right-0" : "left-0";
  const placement = strategy === "fixed" ? "" : "absolute mt-2 " + side;
  function toggle() {
    place();
    setOpen(!open);
  }
  return (
    <div className="relative" ref={root}>
      <button
        ref={button}
        type="button"
        className={triggerClassName}
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={id}
          style={strategy === "fixed" ? position : undefined}
          className={`${placement} z-40 rounded-xl border border-base-300 bg-base-100 p-1 shadow-lg ${panelClassName}`}
        >
          {typeof children === "function" ? children(close) : children}
        </div>
      )}
    </div>
  );
}

export const dropdownItem =
  "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-base-200 focus-visible:bg-base-200 outline-none";
