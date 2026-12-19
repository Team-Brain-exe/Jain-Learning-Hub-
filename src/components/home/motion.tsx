import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";
import { Pause, Play } from "lucide-react";
import { MOTION_KEY, MotionCtx, useInView, useMotion, useReducedMotion } from "./motion-hooks";

/* ---------- reduced motion + the page-wide pause switch ---------- */

export function MotionProvider({ children }: { children: (still: boolean) => ReactNode }) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  useEffect(() => setPaused(localStorage.getItem(MOTION_KEY) === "1"), []);
  const toggle = () =>
    setPaused((p) => {
      localStorage.setItem(MOTION_KEY, p ? "0" : "1");
      return !p;
    });
  const still = paused || reduced;
  return (
    <MotionCtx.Provider value={{ paused, still, toggle }}>{children(still)}</MotionCtx.Provider>
  );
}

/** Floating control so anyone can stop everything that moves (WCAG 2.2.2). Hidden when the OS already asks for reduced motion. */
export function MotionToggle() {
  const { paused, toggle } = useMotion();
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={paused}
      className="fixed bottom-4 right-4 z-30 inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card/95 px-4 text-sm font-semibold text-foreground shadow-[0_10px_30px_oklch(0.3_0.05_258/0.15)] transition hover:border-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
      {paused ? "Play motion" : "Pause motion"}
    </button>
  );
}

/**
 * Fades and lifts its children in the first time they scroll into view.
 * Content stays visible without JS: the hidden start state only applies under `.home-js`.
 */
export function Reveal({
  children,
  as: Tag = "div",
  delay = 0,
  className = "",
  style,
}: {
  children: ReactNode;
  as?: ElementType;
  delay?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { threshold: 0.05 });
  return (
    <Tag
      ref={ref}
      className={`home-reveal ${inView ? "is-in" : ""} ${className}`}
      style={{ ...style, transitionDelay: `${delay}ms` }}
    >
      {children}
    </Tag>
  );
}

/** Counts up from 0 the first time it's seen. Renders the real number on the server and when motion is off. */
export function CountUp({ value, className = "" }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { threshold: 0.6 });
  const { still } = useMotion();
  const [shown, setShown] = useState(value);
  const done = useRef(false);
  useEffect(() => {
    if (!inView || still || done.current || value === 0) return;
    done.current = true;
    const t0 = performance.now();
    const dur = 900;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      setShown(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setShown(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, still, value]);
  return (
    <span ref={ref} className={className}>
      {shown}
    </span>
  );
}
