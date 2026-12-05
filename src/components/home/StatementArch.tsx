import { useEffect, useRef, useState } from "react";
import { Check, Lightbulb } from "lucide-react";
import { useMotion } from "./motion-hooks";

const chip =
  "home-bob inline-flex items-center justify-center whitespace-nowrap rounded-full font-display font-medium shadow-[0_8px_22px_oklch(0.3_0.05_258/0.1)]";

const STATEMENT =
  "From your first Python program to a full-stack capstone, learn it from people you can actually meet.".split(
    " ",
  );

/**
 * A single statement under an arch, framed by rows of floating labels (decorative).
 * As the arch scrolls through the viewport the words light up one by one.
 */
export function StatementArch() {
  const { still } = useMotion();
  const ref = useRef<HTMLHeadingElement>(null);
  // all words lit by default (server render, motion off); scroll progress takes over on the client
  const [lit, setLit] = useState(STATEMENT.length);

  useEffect(() => {
    if (still) {
      setLit(STATEMENT.length);
      return;
    }
    let raf = 0;
    const update = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // 0 when the heading's top reaches 85% of the viewport, 1 when it reaches 35%
      const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (vh * 0.5)));
      setLit(Math.round(p * STATEMENT.length));
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [still]);

  return (
    <section className="px-2 pt-20 sm:px-4">
      <div className="home-arch relative mx-auto max-w-[1100px] overflow-hidden border border-b-0 border-border px-4 pb-24 pt-28 text-center sm:px-6 sm:pb-36 sm:pt-36">
        <div
          aria-hidden
          className="relative z-10 flex flex-wrap items-center justify-center gap-x-[18px] gap-y-3.5"
        >
          <span
            className={`${chip} h-10 -rotate-[4deg] border border-border bg-card px-[18px] text-base`}
          >
            Real professors
          </span>
          <span className={`${chip} h-14 w-14 bg-(--h-grn-d) text-white [animation-delay:-2.5s]`}>
            <Check className="h-[26px] w-[26px]" strokeWidth={2.6} />
          </span>
          <span className={`${chip} h-[52px] rotate-[5deg] bg-(--h-yel) px-[26px] text-[21px]`}>
            Faculty reviewed
          </span>
        </div>
        <h2
          ref={ref}
          aria-label={STATEMENT.join(" ")}
          className="font-display relative z-10 mx-auto mt-7 max-w-[15ch] text-[clamp(32px,4.6vw,60px)] font-bold leading-[1.03]"
        >
          {STATEMENT.map((w, i) => (
            <span key={i} aria-hidden>
              {/* unlit words stay at ≥3:1 for large text, so the line is readable even mid-scroll */}
              <span
                className={`home-lit ${i < lit ? "text-foreground" : "text-[oklch(0.62_0.03_258)]"}`}
              >
                {w}
              </span>{" "}
            </span>
          ))}
        </h2>
        <div
          aria-hidden
          className="relative z-10 mt-8 flex flex-wrap items-center justify-center gap-x-[18px] gap-y-3.5"
        >
          <span
            className={`${chip} h-[58px] -rotate-3 bg-primary px-[30px] text-2xl text-primary-foreground`}
          >
            Self-paced
          </span>
          <span
            className={`${chip} h-[46px] rotate-2 border border-border bg-card px-[22px] text-lg [animation-delay:-2.5s]`}
          >
            Written by seniors
          </span>
          <span className={`${chip} h-16 w-16 bg-primary text-primary-foreground`}>
            <Lightbulb className="h-[30px] w-[30px]" />
          </span>
          <span
            className={`${chip} h-[50px] -rotate-[5deg] bg-(--h-grn) px-6 text-xl [animation-delay:-2.5s]`}
          >
            Learning paths
          </span>
        </div>
      </div>
    </section>
  );
}
