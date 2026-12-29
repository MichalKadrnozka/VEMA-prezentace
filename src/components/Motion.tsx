"use client";

import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";

const preference = "(prefers-reduced-motion: reduce)";
export const prefersReduced = () => window.matchMedia(preference).matches;
function subscribe(change: () => void) {
  const media = window.matchMedia(preference);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

const Reduced = createContext(false);
export const useReduced = () => useContext(Reduced);
export function MotionProvider({ children }: { children: ReactNode }) {
  const reduced = useSyncExternalStore(subscribe, prefersReduced, () => true);
  return <Reduced.Provider value={reduced}>
    <MotionConfig reducedMotion={reduced ? "always" : "never"}>{children}</MotionConfig>
  </Reduced.Provider>;
}

export const motionEase = [0.4, 0, 0.2, 1] as const;
export const timing = {
  enter: { duration: 0.24, ease: motionEase },
  exit: { duration: 0.16, ease: [0.4, 0, 1, 1] as const },
  dialog: {
    enter: { duration: 0.2, ease: motionEase },
    exit: { duration: 0.13, ease: [0.4, 0, 1, 1] as const },
  },
  panel: { duration: 0.32, ease: motionEase },
  swap: {
    enter: { duration: 0.18, ease: motionEase },
    exit: { duration: 0.12, ease: [0.4, 0, 1, 1] as const },
  },
  indicator: { type: "spring", stiffness: 420, damping: 36, mass: 0.9 },
  pop: { type: "spring", stiffness: 480, damping: 32, mass: 0.75 },
  settle: { duration: 280, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
} as const;

export function cssVar(name: string, fallback = "") {
  if (typeof window === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

const IndicatorStill = createContext(false);
export function MotionStill({ still, children }: { still: boolean; children: ReactNode }) {
  return <IndicatorStill.Provider value={still}>{children}</IndicatorStill.Provider>;
}

export function Indicator({ group }: { group: "main" | "editor" | "library" | "format" }) {
  const reduced = useReduced();
  const still = useContext(IndicatorStill);
  if (reduced || still) return <span aria-hidden="true" className="indicator" />;
  return <motion.span aria-hidden="true" className="indicator"
    layoutId={group} transition={timing.indicator} />;
}

// Keep the direction through unrelated renders (e.g. typing in the new panel).
export function useDirection(index: number) {
  const [last, setLast] = useState({ index, direction: 0 });
  if (index === last.index) return last.direction;
  const direction = Math.sign(index - last.index);
  setLast({ index, direction });
  return direction;
}

export function useSwap() {
  const reduced = useReduced();
  return reduced ? {
    initial: false as const,
    animate: { opacity: 1 },
    exit: { opacity: 0, transition: { duration: 0 } },
  } : {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0, transition: timing.enter },
    exit: { opacity: 0, y: -6, transition: timing.exit },
  };
}

// Sequential content swap: the old panel always fades out completely before
// the new one mounts and fades in.
export function FieldSwap({ swapKey, className = "", children, onSwapped }: {
  swapKey: string; className?: string; children: ReactNode; onSwapped?: (key: string) => void;
}) {
  const reduced = useReduced();
  const host = useRef<HTMLDivElement>(null);
  const [currentKey, setCurrentKey] = useState(swapKey);
  const [phase, setPhase] = useState<"idle" | "out" | "in">("idle");
  const snapshot = useRef<ReactNode>(children);
  const latest = useRef({ key: swapKey, children });
  const exiting = useRef(false);
  const mounted = useRef(true);
  const onSwappedRef = useRef(onSwapped);
  const notifiedKey = useRef(swapKey);
  onSwappedRef.current = onSwapped;
  latest.current = { key: swapKey, children };
  if (reduced || (swapKey === currentKey && phase !== "out")) snapshot.current = children;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      host.current?.getAnimations().forEach(anim => anim.cancel());
    };
  }, []);

  useLayoutEffect(() => {
    if (currentKey === notifiedKey.current) return;
    notifiedKey.current = currentKey;
    onSwappedRef.current?.(currentKey);
  }, [currentKey]);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    if (reduced) {
      exiting.current = false;
      if (currentKey !== swapKey) {
        snapshot.current = latest.current.children;
        setCurrentKey(swapKey);
        setPhase("idle");
      }
      return;
    }
    if (swapKey === currentKey || exiting.current) return;
    exiting.current = true;
    setPhase("out");
    const style = getComputedStyle(el);
    el.getAnimations().forEach(anim => anim.cancel());
    const anim = el.animate(
      [{
        opacity: style.opacity,
        transform: style.transform === "none" ? "translateY(0)" : style.transform,
      }, {
        opacity: 0,
        transform: "translateY(-6px)",
      }],
      { duration: 160, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
    );
    anim.finished.then(() => {
      if (!mounted.current) return;
      exiting.current = false;
      const next = latest.current;
      snapshot.current = next.children;
      setCurrentKey(next.key);
      setPhase("in");
    }).catch(() => { exiting.current = false; });
  }, [swapKey, currentKey, reduced]);

  useLayoutEffect(() => {
    if (reduced || phase !== "in") return;
    const el = host.current;
    if (!el) return;
    el.getAnimations().forEach(anim => anim.cancel());
    const anim = el.animate(
      [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
      { duration: 240, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
    );
    anim.finished.then(() => {
      if (mounted.current) setPhase("idle");
    }).catch(() => {});
  }, [phase, currentKey, reduced]);

  if (reduced) return <div className={className}>{children}</div>;
  const content = swapKey === currentKey && phase !== "out" ? children : snapshot.current;
  return <div ref={host} className={className}>
    <Fragment key={currentKey}>{content}</Fragment>
  </div>;
}

const directionalVariants = {
  enter: (direction: number) => ({ opacity: 0, x: direction > 0 ? 28 : -28 }),
  center: { opacity: 1, x: 0, transition: timing.enter },
  exit: (direction: number) => ({ opacity: 0, x: direction > 0 ? -28 : 28, transition: timing.exit }),
};

export function useDirectionalSwap(index: number) {
  const direction = useDirection(index);
  const reduced = useReduced();
  return reduced ? {
    direction,
    motionProps: {
      initial: false as const,
      animate: { opacity: 1 },
      exit: { opacity: 0, transition: { duration: 0 } },
    },
  } : {
    direction,
    motionProps: {
      custom: direction || 1,
      variants: directionalVariants,
      initial: "enter" as const,
      animate: "center" as const,
      exit: "exit" as const,
    },
  };
}

export function Disclosure({ open, children }: { open: boolean; children: ReactNode }) {
  return <div className="disclosure" inert={!open}>
    <div>{children}</div>
  </div>;
}

export function AlertBox({ children, className = "" }: { children: ReactNode; className?: string }) {
  const reduced = useReduced();
  return <motion.div className={`alert-collapse ${className}`.trim()}
    initial={reduced ? false : { height: 0, opacity: 0 }}
    animate={{ height: "auto", opacity: 1 }}
    exit={reduced ? { height: 0, opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
    transition={reduced ? { duration: 0 } : {
      height: { duration: 0.32, ease: motionEase },
      opacity: { duration: 0.18, ease: motionEase },
    }}>
    <div className="alert-collapse-inner">{children}</div>
  </motion.div>;
}

export function CollapseAlert({ show, children, className = "" }: { show: boolean; children: ReactNode; className?: string }) {
  return <AnimatePresence initial={false}>
    {show && <AlertBox key="alert" className={className}>{children}</AlertBox>}
  </AnimatePresence>;
}
