"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { motion, MotionConfig } from "motion/react";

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
  enter: { duration: 0.28, ease: motionEase },
  exit: { duration: 0.16, ease: [0.4, 0, 1, 1] as const },
  dialog: {
    enter: { duration: 0.2, ease: motionEase },
    exit: { duration: 0.13, ease: [0.4, 0, 1, 1] as const },
  },
  panel: { duration: 0.38, ease: motionEase },
  indicator: { type: "spring", stiffness: 420, damping: 36, mass: 0.9 },
  pop: { type: "spring", stiffness: 480, damping: 32, mass: 0.75 },
  settle: { duration: 280, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
} as const;

export function Indicator({ group }: { group: "main" | "editor" | "library" | "format" }) {
  const reduced = useReduced();
  return <motion.span aria-hidden="true" className="indicator"
    layoutId={reduced ? undefined : group} transition={timing.indicator} />;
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
    animate: { opacity: 1, y: 0, transition: { duration: 0.26, ease: motionEase } },
    exit: { opacity: 0, y: -6, transition: { duration: 0.14, ease: motionEase } },
  };
}

const directionalVariants = {
  enter: (direction: number) => ({ opacity: 0, x: direction > 0 ? 28 : -28 }),
  center: { opacity: 1, x: 0, transition: { duration: 0.26, ease: motionEase } },
  exit: (direction: number) => ({ opacity: 0, x: direction > 0 ? -28 : 28, transition: { duration: 0.14, ease: motionEase } }),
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
