import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cssVar, prefersReduced, timing } from "./Motion";
import { Modal } from "./Controls";
import { Icon } from "./Icon";

type Drag = {
  from: number; to: number; start: number; y: number; origin: number;
  pointer?: number; started: boolean; rows: HTMLElement[]; frame?: number;
};

type Props = {
  labels: string[];
  keys?: (string | number)[];
  onMove: (from: number, to: number) => void;
  children: (index: number, handle: ReactNode) => ReactNode;
};

// Only measure the edited row. The remaining rows move by its height,
// independently of the transforms used for drag and drop.
export function useRowMotion(count: number) {
  const container = useRef<HTMLDivElement>(null);
  const pending = useRef<{ index: number; count: number; height: number; top: number; left: number; width: number; containerHeight: number; parent?: HTMLElement | null; clone?: HTMLElement } | null>(null);

  function prepare(index: number) {
    if (prefersReduced()) return;
    const row = container.current?.querySelectorAll<HTMLElement>(".sort-row")[index];
    const parent = row?.parentElement;
    let clone: HTMLElement | undefined;
    if (row) {
      clone = row.cloneNode(true) as HTMLElement;
      const sources = Array.from(row.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input,textarea,select"));
      clone.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input,textarea,select").forEach((target, i) => {
        const source = sources[i];
        if (!source) return;
        target.value = source.value;
        if (target instanceof HTMLInputElement && source instanceof HTMLInputElement) target.checked = source.checked;
      });
    }
    const rect = row?.getBoundingClientRect();
    const parentRect = parent?.getBoundingClientRect();
    pending.current = {
      index, count, height: row?.offsetHeight ?? 0,
      top: rect && parentRect ? rect.top - parentRect.top : row?.offsetTop ?? 0,
      left: rect && parentRect ? rect.left - parentRect.left : row?.offsetLeft ?? 0,
      width: row?.offsetWidth ?? 0, containerHeight: container.current?.offsetHeight ?? 0, parent, clone,
    };
  }

  useLayoutEffect(() => {
    const edit = pending.current;
    pending.current = null;
    if (!edit || !container.current || prefersReduced()) return;
    const rows = container.current.querySelectorAll<HTMLElement>(".sort-row");
    const inserted = count > edit.count;
    const newHeight = container.current.offsetHeight;
    const followShift = edit.containerHeight - newHeight;
    if (Math.abs(followShift) > 0.5) {
      let scope: HTMLElement | null = container.current;
      while (scope) {
        let sibling = scope.nextElementSibling;
        while (sibling) {
          if (sibling instanceof HTMLElement) {
            sibling.animate([{ transform: `translateY(${followShift}px)` }, { transform: "none" }], timing.settle);
          }
          sibling = sibling.nextElementSibling;
        }
        const parent: HTMLElement | null = scope.parentElement;
        const nextScope: HTMLElement | null = parent && (parent.classList.contains("part-fields") || parent.classList.contains("stack"))
          ? parent
          : null;
        scope = nextScope;
      }
    }
    const offset = inserted ? -rows[edit.index].offsetHeight : edit.height;
    if (inserted) {
      rows[edit.index].animate([
        { opacity: 0, translate: "0 -6px" },
        { opacity: 1, translate: "none" },
      ], timing.settle);
    } else if (edit.clone) {
      const ghost = edit.clone;
      ghost.classList.remove("lifted", "tracking");
      ghost.classList.add("sort-ghost");
      ghost.setAttribute("aria-hidden", "true");
      ghost.setAttribute("inert", "");
      ghost.querySelectorAll<HTMLElement>("button,input,textarea,select,a").forEach(el => { el.tabIndex = -1; });
      Object.assign(ghost.style, {
        position: "absolute", top: `${edit.top}px`, left: `${edit.left}px`, width: `${edit.width}px`,
        height: `${edit.height}px`, margin: "0", pointerEvents: "none", zIndex: "-1", overflow: "hidden",
      });
      (edit.parent || container.current).appendChild(ghost);
      const animation = ghost.animate([
        { opacity: 1, transform: "none", offset: 0 },
        { opacity: 1, transform: "translateY(-2px) scale(.995)", offset: 0.35 },
        { opacity: 0, transform: "translateY(-10px) scale(.97)", offset: 1 },
      ], { duration: timing.settle.duration, easing: timing.settle.easing, fill: "forwards" });
      const remove = () => ghost.remove();
      animation.onfinish = remove;
      window.setTimeout(remove, timing.settle.duration + 20);
    }
    for (let i = edit.index + Number(inserted); i < rows.length; i++) {
      rows[i].animate([{ translate: `0 ${offset}px` }, { translate: "none" }], timing.settle);
    }
  }, [count]);

  return { container, prepare };
}

// Keep the form and preview unchanged until drop. Neighbours slide into the
// gap using the measured height of the dragged row (including multiline text).
export function Sortable({ labels, keys, onMove, children }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const skipClick = useRef(false);
  const help = useId();
  const [message, announce] = useState("");
  const [choose, setChoose] = useState<number>();
  const [position, setPosition] = useState(0);
  const pendingMove = useRef<number | undefined>(undefined);

  function begin(from: number, start = 0, pointer?: number) {
    const root = list.current!;
    const rows = Array.from(root.children) as HTMLElement[];
    rows.forEach(row => {
      row.getAnimations().forEach(animation => animation.cancel());
      row.querySelectorAll<HTMLElement>(".grip").forEach(grip => {
        grip.getAnimations().forEach(animation => animation.cancel());
        grip.style.transition = "";
      });
      row.classList.remove("drop-out");
      row.style.transition = "";
    });
    const state = { from, to: from, start, y: start, pointer, rows, origin: root.getBoundingClientRect().top, started: false };
    drag.current = state;
    skipClick.current = false;
    return state;
  }

  function place(d: Drag, to: number, dy?: number) {
    const row = d.rows[d.from];
    const dest = d.rows[to];
    const shift = dest.offsetTop - row.offsetTop + (to > d.from ? dest.offsetHeight - row.offsetHeight : 0);
    row.style.transform = "translateY(" + (dy ?? shift) + "px)";
    if (!d.started || d.to !== to) {
      row.classList.add("lifted");
      if (d.pointer != null) row.classList.add("tracking");
      d.started = true;
      d.to = to;
      d.rows.forEach((sibling, i) => {
        if (row === sibling) return;
        const direction = i > d.from && i <= to ? -1 : i < d.from && i >= to ? 1 : 0;
        sibling.style.transform = "translateY(" + row.offsetHeight * direction + "px)";
      });
      announce(`${labels[d.from]}, pozice ${to + 1} z ${labels.length}.`);
      if (d.pointer == null) row.scrollIntoView({ block: "nearest" });
    }
  }

  function track(d: Drag) {
    const root = list.current!;
    if (drag.current !== d) return;
    const scroller = root.closest<HTMLElement>(".editor-content, .editing");
    const scroll = scroller && scroller.scrollHeight > scroller.clientHeight ? scroller : document.scrollingElement!;
    const bounds = scroll === document.scrollingElement ? { top: 0, bottom: innerHeight } : scroll.getBoundingClientRect();
    const speed = Math.min(14, Math.max(-14, (d.y - Math.max(bounds.top + 44, Math.min(bounds.bottom - 44, d.y))) / 3));
    if (speed) scroll.scrollTop += speed;
    const row = d.rows[d.from];
    const dy = d.y - d.start + d.origin - root.getBoundingClientRect().top;
    // Compare the leading edge against the halfway point of each
    // displaced row. Using the source centre fails for unequal heights.
    const top = row.offsetTop + dy;
    const bottom = top + row.offsetHeight;
    let to = d.from;
    d.rows.forEach((item, i) => {
      const midpoint = item.offsetTop + item.offsetHeight / 2;
      if (i < d.from && top < midpoint) to = Math.min(i, to);
      if (i > d.from && bottom > midpoint) to = Math.max(i, to);
    });
    place(d, to, Math.max(-row.offsetTop, Math.min(dy, root.offsetHeight - row.offsetTop - row.offsetHeight)));
    d.frame = requestAnimationFrame(() => track(d));
  }

  function finish(cancel = false) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (d.frame != null) cancelAnimationFrame(d.frame);
    if (!d.started) return;
    skipClick.current = d.pointer != null;
    const to = cancel ? d.from : d.to;
    const previous = d.rows.map(el => el.getBoundingClientRect().top);
    previous.splice(to, 0, previous.splice(d.from, 1)[0]);
    if (to !== d.from) onMove(d.from, to);
    announce(cancel ? "Přesun zrušen." : `${labels[d.from]} na pozici ${to + 1} z ${labels.length}.`);
    requestAnimationFrame(() => {
      const rows = Array.from(list.current?.children || []) as HTMLElement[];
      d.rows.forEach(row => {
        row.style.transition = "none";
        row.classList.remove("lifted", "tracking");
        row.style.transform = "";
        row.querySelectorAll<HTMLElement>(".grip").forEach(grip => { grip.style.transition = "none"; });
      });
      rows.forEach((row, i) => {
        const delta = previous[i] - row.getBoundingClientRect().top;
        if (delta && !prefersReduced()) {
          row.animate([{ transform: `translateY(${delta}px)` }, { transform: "none" }], timing.settle);
        }
      });
      const moved = rows[to];
      if (moved) moved.classList.add("drop-out");
      if (moved && !prefersReduced()) {
        const selectedSurface = cssVar("--selected-surface", "#eaf2fe");
        const liftShadow = cssVar("--lift-shadow", "0 9px 24px #02344424");
        const liftRing = cssVar("--lift-ring", "#8cb4ef");
        const accent = cssVar("--accent", "#1665d8");
        const muted = cssVar("--muted", "#536675");
        const baseBg = cssVar("--input-bg", "#ffffff");
        const gripBg = cssVar("--selected-hover", "#dce9fc");
        const gripRing = cssVar("--selected-hover-border", "#8fb4e8");
        moved.animate([
          { backgroundColor: selectedSurface, boxShadow: `${liftShadow}, 0 0 0 1px ${liftRing}`, scale: "1.008" },
          { backgroundColor: baseBg, boxShadow: "0 0 0 0 transparent", scale: "1" },
        ], { duration: 200, easing: "cubic-bezier(0.4, 0, 0.2, 1)" });
        const movedGrip = moved.querySelector<HTMLElement>(".grip");
        movedGrip?.animate([
          { color: accent, backgroundColor: gripBg, boxShadow: `inset 0 0 0 1px ${gripRing}` },
          { color: muted, backgroundColor: "transparent", boxShadow: "inset 0 0 0 1px transparent" },
        ], { duration: 200, easing: "cubic-bezier(0.4, 0, 0.2, 1)" });
      }
      window.setTimeout(() => {
        rows.forEach(row => {
          row.classList.remove("drop-out");
          row.style.transition = "";
          row.querySelectorAll<HTMLElement>(".grip").forEach(grip => { grip.style.transition = ""; });
        });
      }, 220);
      const handle = rows[to]?.querySelector<HTMLElement>(".grip");
      handle?.focus({ preventScroll: true });
      handle?.scrollIntoView({ block: "nearest" });
    });
  }

  useEffect(() => {
    const cancel = () => finish(true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("blur", cancel);
      if (drag.current?.frame != null) cancelAnimationFrame(drag.current.frame);
    };
  }, []);

  function handle(i: number) {
    if (labels.length < 2) return null;
    return <button type="button" className="action grip" title="Přetáhnout nebo vybrat pozici"
      aria-label={"Přesunout – " + labels[i]} aria-describedby={help}
      onPointerDown={e => {
        if (e.button || !e.isPrimary || drag.current) return;
        e.currentTarget.focus({ preventScroll: true });
        e.currentTarget.setPointerCapture(e.pointerId);
        begin(i, e.clientY, e.pointerId);
      }}
      onPointerMove={e => {
        const d = drag.current;
        if (!d || d.pointer !== e.pointerId) return;
        d.y = e.clientY;
        if (!d.started && Math.abs(d.y - d.start) > 4) track(d);
      }}
      onPointerUp={e => {
        const d = drag.current;
        if (d?.pointer !== e.pointerId) return;
        if (d.started) {
          if (d.frame != null) cancelAnimationFrame(d.frame);
          d.y = e.clientY;
          track(d);
        }
        finish();
      }}
      onLostPointerCapture={e => { if (drag.current?.pointer === e.pointerId) finish(true); }}
      onBlur={() => finish(true)}
      onClick={e => {
        if (skipClick.current && e.detail) { skipClick.current = false; return; }
        setChoose(i);
        setPosition(i);
      }}
      onKeyDown={e => {
        const d = drag.current;
        if (e.key === "Escape" && d) { e.preventDefault(); finish(true); return; }
        if (d?.pointer != null) return;
        if (e.key === " " || (e.key === "Enter" && d)) {
          e.preventDefault();
          if (!e.repeat) { if (d) finish(); else place(begin(i), i); }
        } else if (d && ["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          const last = labels.length - 1;
          const next = e.key === "Home" ? 0 : e.key === "End" ? last : d.to + (e.key === "ArrowUp" ? -1 : 1);
          place(d, Math.max(0, Math.min(last, next)));
        }
      }}><Icon name="grip" size={20} /></button>;
  }

  return <>
    <span className="sr" id={help}>Kliknutím vyberte pozici nebo stiskněte mezerník, přesuňte šipkami a potvrďte mezerníkem. Esc přesun zruší.</span>
    <div className="sortable" ref={list}>
      {labels.map((_, i) => <div key={keys?.[i] ?? i} className="sort-row">{children(i, handle(i))}</div>)}
    </div>
    <span className="sr" role="status">{message}</span>
    <Modal open={choose !== undefined} title="Změnit pořadí" close={() => setChoose(undefined)} onExited={() => {
      const from = pendingMove.current;
      if (from === undefined) return;
      pendingMove.current = undefined;
      const d = begin(from);
      d.started = true;
      d.to = position;
      finish();
    }}>
      <div className="stack">
        <p>{choose !== undefined && labels[choose]}</p>
        <label>Nová pozice<select data-autofocus value={position} onChange={e => setPosition(Number(e.target.value))}>
          {labels.map((label, i) => <option key={i} value={i}>{i + 1}. {label}</option>)}
        </select></label>
        <div className="modal-actions"><button className="btn primary" onClick={() => {
          pendingMove.current = choose;
          setChoose(undefined);
        }}>Přesunout</button></div>
      </div>
    </Modal>
  </>;
}
