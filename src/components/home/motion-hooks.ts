import { createContext, useContext, useEffect, useRef, useState, type RefObject } from "react";

/* Hooks shared by the homepage's motion. Components live in motion.tsx. */

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

export const MOTION_KEY = "home-motion-paused";
export const MotionCtx = createContext<{ paused: boolean; still: boolean; toggle: () => void }>({
  paused: false,
  still: false,
  toggle: () => {},
});

/** `still` is true when the visitor paused motion or their system asks for reduced motion. */
export const useMotion = () => useContext(MotionCtx);

export function useInView<T extends Element>(
  ref: RefObject<T | null>,
  { once = true, threshold = 0.2, rootMargin = "0px" } = {},
) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e!.isIntersecting) {
          setInView(true);
          if (once) io.disconnect();
        } else if (!once) setInView(false);
      },
      { threshold, rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, once, threshold, rootMargin]);
  return inView;
}

/** Calls `step` every `ms` while `active`. */
export function useAutoplay(active: boolean, ms: number, step: () => void) {
  const saved = useRef(step);
  saved.current = step;
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => saved.current(), ms);
    return () => window.clearInterval(id);
  }, [active, ms]);
}

/** Mark the page as JS-enhanced so reveal start-states only apply when JS can finish them. */
export function useJsEnhanced() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(true), []);
  return on;
}
