import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { retainedSlideId } from "../../shared/model.js";
import { SlideView, type Slide } from "./SlideView";
import { Action, Modal } from "./Controls";
import { Icon } from "./Icon";
import type { Topic } from "../types";

export type Page = Slide & {
  id: string; type: string; partLabel?: string; topic?: Topic; partId?: string;
  narration: string; partPageCount: number; issue?: string; referenceId?: string;
};

export function useSlideSelection(slides: Page[]) {
  const [pageId, setPageId] = useState<string>(() => slides[0]?.id ?? "");
  const previous = useRef(slides);
  const selected = slides.find(s => s.id === pageId);
  useLayoutEffect(() => {
    if (!selected) setPageId(retainedSlideId(previous.current, slides, pageId));
    previous.current = slides;
  }, [slides, selected, pageId]);
  return { current: selected ?? slides[0], setPageId };
}

export function caption(slide: Page) {
  if (slide.type === "cover") return "Titulní snímek";
  return [slide.title, slide.topic?.parts?.length && slide.partLabel].filter(Boolean).join(" · ");
}

export function Preview({ slides, current, onPick, active = true, editNarration, compact = false }: {
  slides: Page[]; current: Page; onPick: (slide: Page) => void; active?: boolean;
  editNarration?: () => void; compact?: boolean;
}) {
  const [large, setLarge] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const index = slides.indexOf(current);
  const total = slides.length;
  const [showNotes, setShowNotes] = useState(false);

  useEffect(() => {
    const row = strip.current;
    const selected = row?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (!active || !selected || !row) return;
    function center() {
      if (!row?.clientWidth || !selected) return;
      const distance = selected.offsetLeft - (row.clientWidth - selected.clientWidth) / 2;
      row.scrollTo({ left: distance, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
    const observer = new ResizeObserver(center);
    observer.observe(row);
    return () => observer.disconnect();
  }, [active, index, total]);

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

  const pager = <div className="pager">
    <Action icon="prev" label="Předchozí snímek (←)" disabled={index === 0} onClick={() => onPick(slides[index - 1])} />
    <span aria-live="polite" aria-atomic="true"><span className="sr">{caption(current)}, snímek </span>{index + 1} / {total}</span>
    <Action icon="next" label="Další snímek (→)" disabled={index === total - 1} onClick={() => onPick(slides[index + 1])} />
  </div>;
  const canvas = <div className="slide-paper" key={current.id}>
    <SlideView slide={current} />
    {current.issue && <p className="error" role="alert">{current.issue}</p>}
  </div>;
  return <section className={compact ? "preview compact" : "preview"} ref={stage} aria-label="Náhled prezentace">
    <div className="stage-head">
      <h2 title={caption(current)}>{caption(current)}</h2>
      {pager}
      <Action icon="expand" label="Zvětšit náhled" onClick={() => setLarge(true)} />
    </div>
    {canvas}
    {!compact && <>
      <div className="strip" ref={strip} role="group" aria-label="Snímky prezentace">
        {slides.map((slide, i) => <button key={slide.id} tabIndex={i === index ? 0 : -1}
          aria-label={`Snímek ${i + 1} – ${caption(slide)}`} title={caption(slide)}
          aria-current={i === index} onClick={() => onPick(slide)}>
          <SlideView slide={slide} /><span>{i + 1}</span>
        </button>)}
      </div>
      <div className={showNotes ? "notes open" : "notes"}>
        <div className="line">
          <button className="text-button" aria-expanded={showNotes} onClick={() => setShowNotes(!showNotes)}>
            <Icon name="mic" size={18} />Komentář k videu<Icon name="chevron-down" />
          </button>
          {editNarration && <button className="text-button" onClick={editNarration}><Icon name="edit" />Upravit</button>}
        </div>
        <p>{current.narration || "Tento snímek nemá komentář."}</p>
      </div>
    </>}
    {large && <Modal large title={caption(current)} close={() => setLarge(false)}>
      {canvas}{pager}
    </Modal>}
  </section>;
}
