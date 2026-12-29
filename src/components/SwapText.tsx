"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { timing, useReduced } from "./Motion";

export function SwapText({ textKey, children, className = "", resize = false, title }: {
  textKey: string | number;
  children: ReactNode;
  className?: string;
  resize?: boolean;
  title?: string;
}) {
  const reduced = useReduced();
  const host = useRef<HTMLSpanElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const animation = useRef<Animation | null>(null);
  const previousKey = useRef<string | number>(textKey);
  const lastWidth = useRef(0);
  const first = useRef(true);

  useLayoutEffect(() => {
    const el = host.current;
    const probe = measure.current;
    if (!el || !probe) return;
    const layoutWidth = (node: HTMLElement) => {
      const width = parseFloat(getComputedStyle(node).width);
      return Number.isFinite(width) && width > 0 ? width : node.offsetWidth;
    };
    const nextWidth = layoutWidth(probe);
    if (first.current) {
      first.current = false;
      previousKey.current = textKey;
      lastWidth.current = nextWidth;
      return;
    }
    if (previousKey.current === textKey) {
      if (!animation.current) lastWidth.current = nextWidth;
      return;
    }
    const from = animation.current
      ? layoutWidth(el)
      : lastWidth.current || layoutWidth(el);
    previousKey.current = textKey;
    lastWidth.current = nextWidth;
    if (!resize || reduced) return;
    animation.current?.cancel();
    el.style.width = `${from}px`;
    const next = el.animate(
      [{ width: `${from}px` }, { width: `${nextWidth}px` }],
      { duration: 180, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
    );
    animation.current = next;
    next.onfinish = () => {
      if (animation.current === next) {
        animation.current = null;
        el.style.width = "";
      }
    };
  }, [textKey, resize, reduced]);

  useEffect(() => () => animation.current?.cancel(), []);

  return <span className={`swap-text ${className}`.trim()} ref={host} title={title}>
    <span ref={measure} className="swap-measure" aria-hidden="true">{children}</span>
    <AnimatePresence mode="wait" initial={false}>
      <motion.span key={textKey} className="swap-layer"
        initial={reduced ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0, transition: reduced ? { duration: 0 } : timing.swap.enter }}
        exit={reduced ? { opacity: 0, transition: { duration: 0 } }
          : { opacity: 0, y: -6, transition: timing.swap.exit }}>
        {children}
      </motion.span>
    </AnimatePresence>
  </span>;
}
