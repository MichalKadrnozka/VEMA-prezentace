"use client";

import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { motionEase, timing, useDirection, useReduced } from "./Motion";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { retainedSlideId } from "../../shared/model.js";
import { SlideView, type Slide } from "./SlideView";
import { Action, Modal } from "./Controls";
import { Icon } from "./Icon";
import { SwapText } from "./SwapText";
import type { Topic } from "../types";

export type Page = Slide & {
  id: string; type: string; partLabel?: string; topic?: Topic; partId?: string;
  narration: string; partPageCount: number; issue?: string; referenceId?: string;
};

export function useSlideSelection(slides: Page[]) {
  const [pageId, setPageId] = useState<string>(() => slides[0]?.id ?? "");
  const previous = useRef(slides);
  const selected = slides.find(s => s.id === pageId);
  const resolvedId = selected ? pageId : retainedSlideId(previous.current, slides, pageId);
  const current = selected ?? slides.find(s => s.id === resolvedId) ?? slides[0];
  useLayoutEffect(() => {
    if (pageId !== resolvedId) setPageId(resolvedId);
    previous.current = slides;
  }, [slides, pageId, resolvedId]);
  return { current, setPageId };
}

export function caption(slide: Page) {
  if (slide.type === "cover") return "Titulní snímek";
  return [slide.title, slide.topic?.parts?.length && slide.partLabel].filter(Boolean).join(" – ");
}

const slideMotion = {
  enter: (direction: number) => direction ? { x: `${direction > 0 ? 100 : -100}%` } : { opacity: 0 },
  center: { x: "0%", opacity: 1, transition: timing.panel },
  leave: (direction: number) => direction
    ? { x: `${direction > 0 ? -100 : 100}%`, transition: timing.panel }
    : { opacity: 0, transition: timing.exit },
};

function SlideLayer({ slide, direction }: { slide: Page; direction: number }) {
  const present = useIsPresent();
  return <motion.div className="slide-layer" aria-hidden={!present}
    custom={direction} variants={slideMotion} initial="enter" animate="center" exit="leave">
    <SlideView slide={slide} />
  </motion.div>;
}

type StripRect = { left: number; top: number; width: number; height: number };
type StripGhost = StripRect & { key: number; slide: Page; index: number };

function slidesChanged(previous: Page[], next: Page[]) {
  return previous.length !== next.length || previous.some((slide, i) => slide.id !== next[i]?.id);
}

function stripNaturalWidth(row: HTMLDivElement) {
  const buttons = row.querySelectorAll<HTMLButtonElement>("button[data-slide-id]");
  const last = buttons[buttons.length - 1];
  if (!last) return row.clientWidth;
  const pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
  return last.offsetLeft + last.offsetWidth + pad;
}

function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  return (t: number) => {
    let lo = 0, hi = 1, s = t;
    for (let i = 0; i < 24; i++) {
      s = (lo + hi) / 2;
      const x = 3 * (1 - s) ** 2 * s * x1 + 3 * (1 - s) * s * s * x2 + s ** 3;
      if (x < t) lo = s; else hi = s;
    }
    const u = (lo + hi) / 2;
    return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3;
  };
}
const settleCurve = cubicBezier(0.4, 0, 0.2, 1);

function SlidePaper({ slide, index, active, slideDirection }: {
  slide: Page; index: number; active: boolean; slideDirection?: number;
}) {
  const reduced = useReduced();
  const internal = useDirection(index);
  const direction = slideDirection || internal;
  return <div className="slide-paper">
    <div className="slide-frame">
      {reduced || !active ? <SlideView slide={slide} /> :
        <AnimatePresence initial={false} custom={direction}>
          <SlideLayer key={slide.type === "company" ? index : slide.id} slide={slide} direction={direction} />
        </AnimatePresence>}
    </div>
    <AnimatePresence initial={false}>
      {slide.issue && (
        <motion.div key={slide.issue} className="slide-error-wrap"
          initial={reduced ? false : { height: 0, opacity: 0, paddingTop: 0 }}
          animate={{ height: "auto", opacity: 1, paddingTop: 8 }}
          exit={reduced ? { height: 0, opacity: 0, paddingTop: 0, transition: { duration: 0 } }
            : { height: 0, opacity: 0, paddingTop: 0 }}
          transition={reduced ? { duration: 0 } : {
            height: { duration: 0.32, ease: motionEase },
            paddingTop: { duration: 0.32, ease: motionEase },
            opacity: { duration: 0.18, ease: motionEase },
          }}>
          <p className="error" role="alert">{slide.issue}</p>
        </motion.div>
      )}
    </AnimatePresence>
  </div>;
}

export function Preview({ slides, current, onPick, active = true, editNarration, compact = false, slideDirection }: {
  slides: Page[]; current: Page; onPick: (slide: Page) => void; active?: boolean;
  editNarration?: () => void; compact?: boolean; slideDirection?: number;
}) {
  const reduced = useReduced();
  const [large, setLarge] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const stripWrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const notes = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; startX: number; startLeft: number; railW: number; thumbW: number } | null>(null);
  const prevSlides = useRef<Page[]>(slides);
  const prevRects = useRef(new Map<string, StripRect>());
  const ghostSeq = useRef(0);
  const ghostTimers = useRef<number[]>([]);
  const wheelTarget = useRef<number | null>(null);
  const wheelFrame = useRef<number | null>(null);
  const centerFrame = useRef<number | null>(null);
  const contentWidth = useRef(0);
  const updateNavRef = useRef<() => void>(() => {});
  const index = slides.indexOf(current);
  const total = slides.length;
  const [stripNav, setStripNav] = useState({ prev: false, next: false, thumbW: 0, thumbLeft: 0, progress: 0, scrollable: false });
  const [stripPad, setStripPad] = useState<number | null>(null);
  const [ghosts, setGhosts] = useState<StripGhost[]>([]);

  function stopWheelScroll() {
    if (wheelFrame.current != null) cancelAnimationFrame(wheelFrame.current);
    wheelFrame.current = null;
    wheelTarget.current = null;
  }

  function stopCenterScroll() {
    if (centerFrame.current != null) cancelAnimationFrame(centerFrame.current);
    centerFrame.current = null;
  }

  function clearStripPad() {
    if (spacer.current) spacer.current.style.width = "0px";
    setStripPad(null);
  }

  function animateCenterScroll(row: HTMLDivElement, from: number, to: number, onDone?: () => void) {
    stopWheelScroll();
    stopCenterScroll();
    if (reduced || Math.abs(to - from) < 0.5) {
      row.scrollLeft = to;
      onDone?.();
      return;
    }
    const duration = timing.settle.duration;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      row.scrollLeft = from + (to - from) * settleCurve(progress);
      if (progress < 1) centerFrame.current = requestAnimationFrame(step);
      else {
        centerFrame.current = null;
        onDone?.();
      }
    };
    centerFrame.current = requestAnimationFrame(step);
  }

  useEffect(() => () => {
    ghostTimers.current.forEach(timer => window.clearTimeout(timer));
    stopWheelScroll();
    stopCenterScroll();
  }, []);

  useEffect(() => {
    const wrap = stripWrap.current;
    const row = strip.current;
    if (!wrap || !row || compact) return;
    const onWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!delta) return;
      const max = Math.max(0, row.scrollWidth - row.clientWidth);
      if (max <= 0) return;
      const base = wheelTarget.current ?? row.scrollLeft;
      const target = Math.max(0, Math.min(max, base + delta));
      if (target === base && target === row.scrollLeft) return;
      e.preventDefault();
      stopCenterScroll();
      clearStripPad();
      wheelTarget.current = target;
      if (reduced) { row.scrollLeft = target; wheelTarget.current = null; return; }
      if (wheelFrame.current != null) return;
      let last: number | null = null;
      const step = (now: number) => {
        const to = wheelTarget.current;
        if (to == null) { wheelFrame.current = null; return; }
        const dt = last == null ? 16 : Math.min(64, Math.max(0, now - last));
        last = now;
        const diff = to - row.scrollLeft;
        if (Math.abs(diff) < 0.5) {
          row.scrollLeft = to;
          wheelFrame.current = null;
          wheelTarget.current = null;
          return;
        }
        row.scrollLeft += diff * (1 - Math.exp(-dt / 90));
        wheelFrame.current = requestAnimationFrame(step);
      };
      wheelFrame.current = requestAnimationFrame(step);
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => wrap.removeEventListener("wheel", onWheel);
  }, [compact, reduced]);

  useLayoutEffect(() => {
    if (compact) return;
    const row = strip.current;
    if (!row) return;
    const oldSlides = prevSlides.current;
    const oldRects = prevRects.current;
    const idsChanged = slidesChanged(oldSlides, slides);
    const viewWidth = row.getBoundingClientRect().width;
    const naturalWidth = stripNaturalWidth(row);
    const naturalMax = Math.max(0, naturalWidth - viewWidth);
    const oldScroll = row.scrollLeft;
    let finalScroll = oldScroll;
    if (idsChanged) {
      stopCenterScroll();
      const selected = row.querySelector<HTMLButtonElement>('[aria-current="true"]');
      if (selected) {
        finalScroll = Math.max(0, Math.min(naturalMax, selected.offsetLeft - (viewWidth - selected.clientWidth) / 2));
      }
      if (reduced) {
        clearStripPad();
        row.scrollLeft = finalScroll;
      } else {
        const extra = Math.max(0, oldScroll + viewWidth - naturalWidth);
        if (extra > 0) {
          const width = extra + 1;
          if (spacer.current) spacer.current.style.width = `${width}px`;
          setStripPad(width);
        } else {
          clearStripPad();
        }
        animateCenterScroll(row, oldScroll, finalScroll, () => {
          clearStripPad();
          updateNavRef.current();
        });
      }
      contentWidth.current = naturalWidth;
      skipCenter.current = true;
    } else {
      contentWidth.current = naturalWidth;
    }
    const buttons = Array.from(row.querySelectorAll<HTMLButtonElement>("button[data-slide-id]"));
    const rects = new Map<string, StripRect>();
    buttons.forEach(button => {
      const id = button.dataset.slideId!;
      rects.set(id, { left: button.offsetLeft, top: button.offsetTop, width: button.offsetWidth, height: button.offsetHeight });
    });
    const newIds = new Set(slides.map(slide => slide.id));
    if (reduced) {
      prevSlides.current = slides;
      prevRects.current = rects;
      return;
    }
    const removed: StripGhost[] = [];
    oldSlides.forEach((slide, i) => {
      if (newIds.has(slide.id)) return;
      const rect = oldRects.get(slide.id);
      if (rect) {
        removed.push({
          key: ++ghostSeq.current, slide, index: i,
          left: rect.left, top: rect.top, width: rect.width, height: rect.height,
        });
      }
    });
    if (removed.length) {
      setGhosts(prev => [...prev, ...removed]);
      const keys = new Set(removed.map(ghost => ghost.key));
      const timer = window.setTimeout(() => {
        setGhosts(prev => prev.filter(ghost => !keys.has(ghost.key)));
        ghostTimers.current = ghostTimers.current.filter(item => item !== timer);
      }, 210);
      ghostTimers.current.push(timer);
    }
    buttons.forEach((button, i) => {
      const id = button.dataset.slideId!;
      const next = rects.get(id)!;
      const old = oldRects.get(id);
      if (old) {
        const dx = old.left - next.left;
        const dy = old.top - next.top;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          button.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], timing.settle);
        }
      } else if (oldRects.size > 0) {
        button.animate(
          [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }],
          { ...timing.settle, delay: Math.min(i, 7) * 24, fill: "backwards" },
        );
      }
    });
    prevSlides.current = slides;
    prevRects.current = rects;
    updateNavRef.current();
  }, [slides, compact, reduced]);

  const skipCenter = useRef(false);
  useEffect(() => {
    const row = strip.current;
    const selected = row?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (skipCenter.current) { skipCenter.current = false; return; }
    if (!active || !selected || !row) return;
    function center(smooth: boolean) {
      if (!row?.clientWidth || !selected) return;
      const distance = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, selected.offsetLeft - (row.clientWidth - selected.clientWidth) / 2));
      if (smooth && !reduced && !large) animateCenterScroll(row, row.scrollLeft, distance);
      else row.scrollLeft = distance;
    }
    center(true);
    let width = row.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === row.clientWidth) return;
      width = row.clientWidth;
      center(false);
    });
    observer.observe(row);
    return () => observer.disconnect();
  }, [active, index, total, current.id, large, reduced]);

  useEffect(() => {
    const row = strip.current;
    if (!row || compact) return;
    const update = () => {
      const width = stripNaturalWidth(row);
      const viewWidth = row.getBoundingClientRect().width;
      const max = Math.max(0, width - viewWidth);
      const left = Math.max(0, Math.min(max, row.scrollLeft));
      const railW = rail.current?.clientWidth ?? viewWidth;
      const rawW = max > 0 ? (viewWidth / width) * railW : railW;
      const thumbW = max > 0 ? Math.max(48, Math.min(railW, rawW)) : railW;
      const thumbLeft = max > 0 ? (left / max) * Math.max(0, railW - thumbW) : 0;
      const next = {
        prev: left > 1,
        next: left < max - 1,
        thumbW: Math.round(thumbW),
        thumbLeft: Math.round(thumbLeft),
        progress: max > 0 ? Math.round((left / max) * 100) : 0,
        scrollable: max > 1,
      };
      setStripNav(current => current.prev === next.prev && current.next === next.next && current.thumbW === next.thumbW &&
        current.thumbLeft === next.thumbLeft && current.progress === next.progress && current.scrollable === next.scrollable ? current : next);
    };
    updateNavRef.current = update;
    update();
    row.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(row);
    if (rail.current) observer.observe(rail.current);
    return () => {
      updateNavRef.current = () => {};
      row.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [compact, slides.length, active, large]);

  useLayoutEffect(() => {
    if (compact) return;
    const section = stage.current;
    const area = section?.parentElement;
    if (!section || !area) return;
    let frame = 0;
    const fit = () => {
      const areaStyle = getComputedStyle(area);
      const padX = parseFloat(areaStyle.paddingLeft) + parseFloat(areaStyle.paddingRight);
      const padY = parseFloat(areaStyle.paddingTop) + parseFloat(areaStyle.paddingBottom);
      const availW = Math.max(0, area.clientWidth - padX);
      const availH = Math.max(0, area.clientHeight - padY);
      if (availW < 40 || availH < 40) return;
      const outer = (el: HTMLElement | null) => {
        if (!el) return 0;
        const style = getComputedStyle(el);
        return el.getBoundingClientRect().height + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
      };
      const alert = section.querySelector<HTMLElement>(".slide-paper .error");
      const fixed = outer(head.current) + outer(stripWrap.current) + outer(notes.current) + outer(alert);
      const maxH = Math.max(160, availH - fixed - 8);
      const width = Math.max(260, Math.min(availW, maxH * 16 / 9));
      section.style.setProperty("--slide-w", `${Math.floor(width)}px`);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(area);
    const paper = section.querySelector<HTMLElement>(".slide-paper");
    const mutations = new MutationObserver(schedule);
    if (paper) mutations.observe(paper, { childList: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [compact, active, current.id, current.issue, total, large]);

  useEffect(() => {
    if (!active) return;
    function keys(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented ||
        target.closest("input:not([type=checkbox]),textarea,select,audio,[contenteditable=true],[role=tablist]")) return;
      if (!large && (!stage.current?.clientWidth || document.querySelector("dialog[open]") || (compact && !stage.current?.contains(target)))) return;
      const dest: Record<string, number> = {
        ArrowLeft: index - 1, ArrowRight: index + 1, PageUp: index - 1, PageDown: index + 1, Home: 0, End: total - 1,
      };
      if (!Object.hasOwn(dest, e.key)) return;
      e.preventDefault();
      const next = Math.max(0, Math.min(total - 1, dest[e.key]));
      onPick(slides[next]);
      if (strip.current?.contains(target)) strip.current.querySelectorAll("button")[next]?.focus({ preventScroll: true });
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [active, index, slides, total, onPick, large, compact]);

  function pickStrip(e: ReactMouseEvent<HTMLDivElement>) {
    if ((e.target as Element).closest("button[data-slide-id]")) return;
    const row = strip.current;
    if (!row) return;
    const buttons = Array.from(row.querySelectorAll<HTMLButtonElement>("button[data-slide-id]"));
    let nearest: HTMLButtonElement | null = null;
    let distance = Infinity;
    for (const button of buttons) {
      const rect = button.getBoundingClientRect();
      const dx = Math.max(rect.left - e.clientX, 0, e.clientX - rect.right);
      const dy = Math.max(rect.top - e.clientY, 0, e.clientY - rect.bottom);
      const d = Math.hypot(dx, dy);
      if (d < distance) { distance = d; nearest = button; }
    }
    const slide = slides.find(s => s.id === nearest?.dataset.slideId);
    if (slide) onPick(slide);
  }

  function scrollStrip(direction: number) {
    const row = strip.current;
    if (!row) return;
    stopWheelScroll();
    stopCenterScroll();
    clearStripPad();
    const max = Math.max(0, row.scrollWidth - row.clientWidth);
    const target = Math.max(0, Math.min(max, row.scrollLeft + direction * Math.max(160, row.clientWidth * 0.8)));
    if (reduced) row.scrollLeft = target;
    else animateCenterScroll(row, row.scrollLeft, target);
  }

  function railPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    const row = strip.current;
    const railEl = rail.current;
    if (!row || !railEl || row.scrollWidth <= row.clientWidth) return;
    stopWheelScroll();
    stopCenterScroll();
    clearStripPad();
    const rect = railEl.getBoundingClientRect();
    const max = row.scrollWidth - row.clientWidth;
    if (!(e.target as HTMLElement).classList.contains("strip-thumb")) {
      const local = e.clientX - rect.left - stripNav.thumbW / 2;
      const travel = Math.max(1, rect.width - stripNav.thumbW);
      const target = Math.max(0, Math.min(travel, local)) / travel * max;
      if (reduced) row.scrollLeft = target;
      else animateCenterScroll(row, row.scrollLeft, target);
      return;
    }
    e.preventDefault();
    railEl.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, startX: e.clientX, startLeft: row.scrollLeft, railW: rect.width, thumbW: stripNav.thumbW };
  }

  function railPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    const row = strip.current;
    if (!d || d.pointer !== e.pointerId || !row) return;
    const max = row.scrollWidth - row.clientWidth;
    const travel = Math.max(1, d.railW - d.thumbW);
    row.scrollLeft = d.startLeft + ((e.clientX - d.startX) / travel) * max;
  }

  function railPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== e.pointerId) return;
    drag.current = null;
    try { rail.current?.releasePointerCapture(e.pointerId); } catch { /* already released */ }
  }

  const changingSlides = !compact && slidesChanged(prevSlides.current, slides);
  const reservedPad = !compact && !reduced
    ? (changingSlides ? Math.max(5, contentWidth.current) : stripPad)
    : null;
  const pager = total > 1 ? <div className="pager">
    <Action icon="prev" label="Předchozí snímek (←)" disabled={index === 0} onClick={() => onPick(slides[index - 1])} />
    <span aria-live="polite" aria-atomic="true"><span className="sr">{caption(current)}, snímek </span><span className="count"><SwapText textKey={`${index}:${total}`} resize>{index + 1} / {total}</SwapText></span></span>
    <Action icon="next" label="Další snímek (→)" disabled={index === total - 1} onClick={() => onPick(slides[index + 1])} />
  </div> : null;
  return <section className={compact ? "preview compact" : "preview"} ref={stage} aria-label="Náhled prezentace">
    <div className="stage-head" ref={head}>
      <h2 title={caption(current)}><SwapText textKey={`${current.id}:${caption(current)}`}>{caption(current)}</SwapText></h2>
      {pager}
      <Action icon="expand" label="Zvětšit náhled" onClick={() => setLarge(true)} />
    </div>
    <SlidePaper slide={current} index={index} active={active && !large} slideDirection={slideDirection} />
    {!compact && <>
      <div className="strip-shell" ref={stripWrap}>
        <Action icon="prev" label="Posunout snímky doleva" disabled={!stripNav.prev} onClick={() => scrollStrip(-1)} />
        <div className="strip-main">
          <div className="strip" id="slide-strip" ref={strip} role="group" aria-label="Snímky prezentace" onClick={pickStrip}>
            {slides.map((slide, i) => <button key={slide.id} type="button" data-slide-id={slide.id}
              tabIndex={i === index ? 0 : -1}
              aria-label={`Snímek ${i + 1} – ${caption(slide)}`} title={caption(slide)}
              aria-current={i === index} onClick={() => onPick(slide)}>
              <SlideView slide={slide} /><span>{i + 1}</span>
            </button>)}
            {reservedPad != null && <div className="strip-space" ref={spacer} aria-hidden="true"
              style={{ width: reservedPad }} />}
            {ghosts.map(ghost => <div key={ghost.key} className="strip-ghost" aria-hidden="true"
              style={{ left: ghost.left, top: ghost.top, width: ghost.width, height: ghost.height }}>
              <SlideView slide={ghost.slide} />
            </div>)}
          </div>
          <div className={`strip-scroll${stripNav.scrollable ? "" : " idle"}`} ref={rail} role="scrollbar"
            aria-label="Posouvání seznamu snímků" aria-controls="slide-strip" aria-orientation="horizontal" tabIndex={0}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={stripNav.progress}
            onPointerDown={railPointerDown} onPointerMove={railPointerMove} onPointerUp={railPointerUp} onPointerCancel={railPointerUp}
            onKeyDown={e => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); scrollStrip(e.key === "ArrowLeft" ? -1 : 1); }
              else if (e.key === "Home" || e.key === "End") {
                e.preventDefault();
                const row = strip.current;
                const target = e.key === "Home" ? 0 : Math.max(0, row ? row.scrollWidth - row.clientWidth : 0);
                if (!row) return;
                if (reduced) row.scrollLeft = target;
                else animateCenterScroll(row, row.scrollLeft, target);
              }
            }}>
            <div className="strip-thumb" style={{ width: stripNav.thumbW || undefined, transform: `translateX(${stripNav.thumbLeft}px)` }} />
          </div>
        </div>
        <Action icon="next" label="Posunout snímky doprava" disabled={!stripNav.next} onClick={() => scrollStrip(1)} />
      </div>
      <div className="notes" ref={notes}>
        <div className="line">
          <span className="notes-label"><Icon name="mic" size={18} />Komentář k videu</span>
          {editNarration && <button className="text-button" onClick={editNarration}><Icon name="edit" />Upravit</button>}
        </div>
        <div className="note-body"><p><SwapText textKey={`${current.id}:${current.narration}`}>{current.narration || "Tento snímek nemá komentář."}</SwapText></p></div>
      </div>
    </>}
    <Modal open={large} large title={caption(current)} close={() => setLarge(false)}>
      <SlidePaper slide={current} index={index} active slideDirection={slideDirection} />{pager}
    </Modal>
  </section>;
}
