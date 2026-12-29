"use client";

import { AnimatePresence, motion } from "motion/react";
import { CollapseAlert, FieldSwap, Indicator, prefersReduced, timing, useDirection, useDirectionalSwap, useReduced } from "../components/Motion";
import { Sortable, useRowMotion } from "../components/Sortable";
import { useEffect, useRef, useState } from "react";
import { downloadBlob, resetContent, saveContent } from "../api";
import { buildDeck, libraryIssues, topicParts } from "../../shared/model.js";
import { Action, move, Search, Switch, useConfirm, type Notify } from "../components/Controls";
import { matchesTopic } from "../components/Offer";
import { Preview, useSlideSelection, type Page } from "../components/Preview";
import { Icon } from "../components/Icon";
import { SwapText } from "../components/SwapText";
import type { Content, Topic, TopicPart } from "../types";

type Editor = { draft: Content; edit: (changes: Partial<Content>) => void };

function useSettledBusy(busy: boolean, delay = 250, minVisible = 300) {
  const [shown, setShown] = useState(false);
  const shownAt = useRef(0);
  const timer = useRef<number | null>(null);
  useEffect(() => {
    if (timer.current != null) { window.clearTimeout(timer.current); timer.current = null; }
    if (busy && !shown) {
      timer.current = window.setTimeout(() => {
        timer.current = null;
        shownAt.current = performance.now();
        setShown(true);
      }, delay);
    } else if (!busy && shown) {
      const wait = Math.max(0, minVisible - (performance.now() - shownAt.current));
      timer.current = window.setTimeout(() => {
        timer.current = null;
        setShown(false);
      }, wait);
    }
    return () => { if (timer.current != null) { window.clearTimeout(timer.current); timer.current = null; } };
  }, [busy, shown, delay, minVisible]);
  return shown;
}

const tabs = ["Moduly", "Společnost", "Texty a komentáře", "Reference", "Obchodníci", "Záloha"];
const id = () => crypto.getRandomValues(new Uint32Array(2)).join("-");
const refPath = /^\/references\/[\w.-]+\.(png|jpe?g)$/i;

function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, i) => sameContent(value, b[i]));
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every(key => Object.prototype.hasOwnProperty.call(right, key) && sameContent(left[key], right[key]));
}

function validate(c: Content) {
  if (!Array.isArray(c.categories) || !c.categories.length || !Array.isArray(c.salespeople) ||
    !c.salespeople.length || !Array.isArray(c.topics) ||
    !Array.isArray(c.sectors) || !Array.isArray(c.references) || !c.referenceImages ||
    ![c.company?.paragraphs, c.company?.timeline, c.company?.stats].every(Array.isArray) ||
    !c.brand || !c.narrations || !Array.isArray(c.settings?.nextSteps)) {
    throw Error("Neúplná knihovna. Vyberte zálohu této aplikace.");
  }
  if (c.salespeople.some(p => !p.name?.trim())) throw Error("V části Obchodníci doplňte jméno.");
  for (const items of [c.topics, c.categories, c.salespeople, c.sectors]) {
    const ids = new Set(items.map(item => item.id));
    if (ids.size !== items.length || items.some(item => !item.id)) throw Error("Zkontrolujte identifikátory v knihovně.");
  }
  for (const t of c.topics) {
    if (!t.title?.trim()) throw Error("Doplňte název modulu.");
    if (!c.categories.some(g => g.id === t.categoryId)) throw Error("Chybí skupina modulu " + t.title);
    if (topicParts(t).some(p => !Array.isArray(p.bullets))) throw Error("Chybí seznam odrážek modulu " + t.title);
    if (t.parts?.some(part => !part.partLabel?.trim())) throw Error("Doplňte název části modulu " + t.title);
    matchesTopic(t, "");
  }
  if (Object.values(c.referenceImages).some(url => url && !refPath.test(url))) {
    throw Error("V Referencích zkontrolujte cesty k obrázkům PNG nebo JPEG v /references/.");
  }
  const issues = libraryIssues(c);
  if (issues.length) throw Error("Knihovnu nelze uložit: " + issues.join(" "));
}

export function Admin({ content, setContent, onDirtyChange, notify, className = "" }: {
  content: Content; setContent: (c: Content) => void; onDirtyChange: (v: boolean) => void; notify: Notify; className?: string;
}) {
  const reduced = useReduced();
  const confirm = useConfirm();
  const [draft, setDraft] = useState(content);
  const [tab, setTab] = useState(0);
  const panel = useDirectionalSwap(tab);
  const [busy, setBusy] = useState(false);
  const saveBusy = useSettledBusy(busy);
  const [error, setErrorState] = useState("");
  const [shownError, setShownError] = useState("");
  function setError(message: string) {
    setErrorState(message);
    if (message) setShownError(message);
  }
  useEffect(() => { if (!error && reduced) setShownError(""); }, [error, reduced]);
  const dirty = !sameContent(draft, content);
  const saveDisabled = !dirty || busy || saveBusy;
  useEffect(() => {
    onDirtyChange(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, onDirtyChange]);

  const editor = { draft, edit(changes: Partial<Content>) {
    setError("");
    setDraft(current => ({ ...current, ...changes }));
  } };
  async function save(reset = false) {
    if (reset && !(await confirm({
      title: "Obnovit výchozí knihovnu?",
      message: "Nahradit celou sdílenou knihovnu výchozí verzí? Přijdete i o neuložené úpravy.",
      confirmLabel: "Obnovit",
      danger: true,
    }))) return;
    setBusy(true);
    setError("");
    try {
      if (!reset) validate(draft);
      const result = await (reset ? resetContent() : saveContent(draft));
      setContent(result);
      setDraft(result);
      notify(reset ? "Výchozí knihovna obnovena." : "Knihovna je uložená.");
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <div className={"route library" + (className ? " " + className : "")}>
    <div className="workbar">
      <h1>Knihovna obsahu</h1>
      <span className="saved" role="status">
        <span className="status-label"><SwapText textKey={String(dirty)}>{dirty ? "Neuložené změny" : "Sdílená knihovna"}</SwapText></span>
      </span>
      <div className="tools">
        <span className="tool-slot">
          <AnimatePresence initial={false}>
            {dirty && <motion.button key="discard" className="btn" disabled={busy}
              initial={reduced ? false : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94, transition: reduced ? { duration: 0 } : timing.exit }}
              transition={timing.enter} onClick={async () => {
                if (await confirm({
                  title: "Zahodit úpravy?",
                  message: "Zahodit všechny neuložené úpravy?",
                  confirmLabel: "Zahodit",
                  danger: true,
                })) { setDraft(content); setError(""); }
              }}>Zahodit</motion.button>}
          </AnimatePresence>
        </span>
        <button type="button" className="btn primary" aria-disabled={saveDisabled || undefined}
          onClick={() => { if (!saveDisabled) save(); }}>
          <SwapText textKey={saveBusy ? "busy" : "idle"} resize>
            {saveBusy ? <><span className="spinner" />Ukládám…</> : <><Icon name="save" />Uložit</>}
          </SwapText>
        </button>
      </div>
    </div>
    <div className={"library-alert" + (error ? " open" : "")} inert={!error || undefined}
      onTransitionEnd={e => { if (e.target === e.currentTarget && e.propertyName === "grid-template-rows" && !error) setShownError(""); }}>
      <div>{shownError && <p className="error" role={error ? "alert" : undefined}><SwapText textKey={shownError}>{shownError}</SwapText></p>}</div>
    </div>
    <motion.nav layoutScroll className="tabs" aria-label="Části knihovny">
      {tabs.map((name, i) => <button key={i} aria-current={tab === i ? "page" : undefined}
        onClick={e => {
          setTab(i);
          e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest", behavior: prefersReduced() ? "instant" : "smooth" });
        }}>
        <span className="tab-label">{name}</span>{i === tab && <Indicator group="library" />}
      </button>)}
    </motion.nav>
    <label className="library-section">Část knihovny
      <select value={tab} onChange={e => setTab(Number(e.target.value))}>
        {tabs.map((name, i) => <option key={i} value={i}>{name}</option>)}
      </select>
    </label>
    <AnimatePresence mode="wait" initial={false} custom={panel.direction}>
      <motion.div {...panel.motionProps} className="library-body" inert={busy} key={tab}>
        {tab === 0 && <Catalog {...editor} />}
        {tab === 1 && <Company {...editor} />}
        {tab === 2 && <Texts {...editor} />}
        {tab > 2 && <div className="scroll"><div className="sheet stack">
          {tab === 3 && <References {...editor} />}
          {tab === 4 && <People {...editor} />}
          {tab === 5 && <Backup {...editor} reset={() => save(true)} />}
        </div></div>}
      </motion.div>
    </AnimatePresence>
  </div>;
}

function Proof({ slides, current: controlled, onPick, direction }: {
  slides: Page[]; current?: Page; onPick?: (slide: Page) => void; direction?: number;
}) {
  const { current, setPageId } = useSlideSelection(slides);
  if (!slides.length) return <p className="empty">Pro náhled doplňte obsah.</p>;
  const active = controlled && slides.includes(controlled) ? controlled : current;
  return <Preview compact slides={slides} current={active} onPick={s => { setPageId(s.id); onPick?.(s); }}
    slideDirection={direction} />;
}

function ModuleRow({ topic, active, animateIn, exiting, onPick }: {
  topic: Topic; active: boolean; animateIn: boolean; exiting: boolean; onPick: () => void;
}) {
  const [open, setOpen] = useState(!animateIn);
  useEffect(() => {
    if (!animateIn) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setOpen(true));
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [animateIn]);
  return <div className="index-row" data-topic-id={topic.id} data-open={open && !exiting}>
    <div className="index-row-inner">
      <button aria-current={active} onClick={onPick}>
        {topic.title || "Nový modul"}{topic.enabled === false && <small>Skrytý</small>}
      </button>
    </div>
  </div>;
}

const ignoreMotionUpdate = () => {};

function PartChip({ part, index, active, onPick }: {
  part: TopicPart; index: number; active: boolean; onPick: () => void;
}) {
  const reduced = useReduced();
  return <motion.button className="part-chip" data-part-id={part.id} aria-pressed={active} onClick={onPick}
    onUpdate={ignoreMotionUpdate}
    initial={reduced ? false : { opacity: 0, scale: 0.94 }}
    animate={{ opacity: 1, scale: 1 }}
    exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.94, transition: timing.exit }}
    transition={timing.enter}>
    {index + 1}. {part.partLabel || "Část bez názvu"}
  </motion.button>;
}

function Catalog({ draft, edit }: Editor) {
  const confirm = useConfirm();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(draft.topics[0]?.id);
  const [partId, setPartId] = useState("main");
  const [listing, setListing] = useState(true);
  const [exitingTopics, setExitingTopics] = useState<Set<string>>(() => new Set());
  const freshTopics = useRef(new Set<string>());
  const pendingExits = useRef(new Map<number, () => void>());
  const exitTimers = useRef<number[]>([]);
  const latestDraft = useRef(draft);
  const pendingFocus = useRef(false);
  latestDraft.current = draft;
  useEffect(() => () => {
    const timers = [...pendingExits.current.keys()];
    const pending = [...pendingExits.current.values()];
    pendingExits.current.clear();
    for (const timer of timers) window.clearTimeout(timer);
    for (const timer of exitTimers.current) window.clearTimeout(timer);
    exitTimers.current = [];
    for (const done of pending) done();
  }, []);
  function hideTopic(id: string, done: () => void) {
    if (prefersReduced()) { done(); return; }
    setExitingTopics(prev => { const next = new Set(prev); next.add(id); return next; });
    const timer = window.setTimeout(() => {
      pendingExits.current.delete(timer);
      exitTimers.current = exitTimers.current.filter(item => item !== timer);
      done();
    }, 320);
    pendingExits.current.set(timer, done);
    exitTimers.current.push(timer);
  }
  function stopExiting(id: string) {
    setExitingTopics(prev => { const next = new Set(prev); next.delete(id); return next; });
  }
  const topic = draft.topics.find(t => t.id === selected) || draft.topics[0];
  const found = draft.topics.filter(t => matchesTopic(t, query));
  const field = useRef<HTMLInputElement>(null);
  function pick(key: string) {
    const changing = key !== topic?.id;
    setSelected(key);
    setPartId("main");
    setListing(false);
    if (changing) pendingFocus.current = true;
    else requestAnimationFrame(() => field.current?.focus({ preventScroll: true }));
  }
  function create() {
    const t: Topic = { id: "modul-" + id(), title: "", categoryId: topic?.categoryId || draft.categories[0].id, bullets: [] };
    freshTopics.current.add(t.id);
    window.setTimeout(() => freshTopics.current.delete(t.id), 800);
    edit({ topics: [...draft.topics, t] });
    setQuery("");
    pick(t.id);
  }
  function update(patch: Partial<Topic>) {
    if (!topic) return;
    edit({ topics: latestDraft.current.topics.map(t => t.id === topic.id ? { ...t, ...patch } : t) });
  }
  const parts = topic?.parts || [];
  const part = parts.find(p => p.id === partId) || topic;
  function change(patch: Partial<TopicPart>) {
    if (part === topic) update(patch);
    else update({ parts: parts.map(p => p === part ? { ...p, ...patch } : p) });
  }
  const active = part === topic ? "main" : part.id;
  const orderKey = Math.max(0, draft.topics.findIndex(t => t.id === topic?.id)) * 1000 +
    Math.max(0, topic ? topicParts(topic).findIndex(p => p.id === active) : 0);
  const proofDirection = useDirection(orderKey);
  const pages = topic ? buildDeck({ ...draft, topics: [{ ...topic, enabled: true }] }, {
    topicIds: [topic.id], partIds: { [topic.id]: [active] },
    includeCompany: false, includeOverview: false, includeSummary: false, includeContact: false,
  }).slides.filter(s => s.type === "topic") : [];

  return <div className={"catalog " + (listing || !topic ? "listing" : "detail")}>
    <aside className="index" aria-label="Seznam modulů">
      <Search value={query} onChange={setQuery} label="Hledat v modulech" />
      <div className="scroll">
        {!found.length && <p className="empty">Žádné moduly k zobrazení.</p>}
        {draft.categories.map(g => {
          const inGroup = draft.topics.filter(t => t.categoryId === g.id);
          const group = inGroup.filter(t => exitingTopics.has(t.id) || matchesTopic(t, query));
          const shown = inGroup.filter(t => !exitingTopics.has(t.id) && matchesTopic(t, query));
          const heading = shown.length > 0 && !(shown.length === 1 && shown[0].title === g.name);
          return <section key={g.id}>
            <div className="index-heading" data-open={heading} aria-hidden={!heading} inert={!heading}>
              <div><h3>{g.name}</h3></div>
            </div>
            {group.map(t => <ModuleRow key={t.id} topic={t} active={topic === t}
              animateIn={freshTopics.current.has(t.id)} exiting={exitingTopics.has(t.id)}
              onPick={() => pick(t.id)} />)}
          </section>;
        })}
      </div>
      <button className="btn" onClick={create}><Icon name="plus" />Přidat modul</button>
    </aside>
    {topic && <div className="editing">
      <div className="sheet stack">
        <div className="mobile-tools"><button className="text-button back" onClick={() => {
          setListing(true);
          requestAnimationFrame(() => document.querySelector<HTMLElement>(".index [aria-current=true]")?.focus());
        }}><Icon name="arrow-left" />Všechny moduly</button>
        <button className="text-button jump" onClick={() => document.querySelector<HTMLElement>(".proof .stage-head > .action")?.click()}>
          <Icon name="eye" />Náhled části
        </button></div>
        <div className="line"><h2>Úpravy modulu</h2>
          <Switch label="V generátoru" checked={topic.enabled !== false} onChange={enabled => update({ enabled })} />
        </div>
        <FieldSwap swapKey={topic.id} className="stack module-fields" onSwapped={() => {
          if (!pendingFocus.current) return;
          pendingFocus.current = false;
          field.current?.focus({ preventScroll: true });
        }}>
          <label>Název modulu<input ref={field} value={topic.title} onChange={e => update({ title: e.target.value })} /></label>
          <label>Skupina<select value={topic.categoryId} onChange={e => {
            const next = e.target.value;
            if (next === topic.categoryId) return;
            hideTopic(topic.id, () => {
              freshTopics.current.add(topic.id);
              window.setTimeout(() => freshTopics.current.delete(topic.id), 800);
              const source = latestDraft.current;
              edit({ topics: source.topics.map(t => t.id === topic.id ? { ...t, categoryId: next } : t) });
              stopExiting(topic.id);
            });
          }}>
            {draft.categories.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select></label>
          <div className="rule line">
            <h3>Části modulu</h3>
            <button className="text-button" onClick={() => {
              const key = "cast-" + id();
              update({ parts: [...parts, { id: key, partLabel: "Nová část", bullets: [] }] });
              setPartId(key);
            }}><Icon name="plus" />Přidat část</button>
          </div>
          <div className="part-list">
            <AnimatePresence initial={false}>
              {topicParts(topic).map((p, i) => <PartChip key={p.id} part={p} index={i} active={p.id === active}
                onPick={() => setPartId(p.id)} />)}
            </AnimatePresence>
          </div>
          <FieldSwap swapKey={active} className="stack part-fields">
            <label>Název části ve výběru<input value={part.partLabel || ""} placeholder="Popis" onChange={e => change({ partLabel: e.target.value })} /></label>
            <label>Podtitul na snímku<input value={part.subtitle || ""} onChange={e => change({ subtitle: e.target.value })} /></label>
            <label>Popis<textarea rows={2} value={part.description || ""} onChange={e => change({ description: e.target.value })} /></label>
            <Bullets part={part} change={change} />
            <label>Komentář k videu<textarea rows={5} value={part.narration || ""} placeholder="Bez komentáře se přečte popis."
              onChange={e => change({ narration: e.target.value })} /></label>
          </FieldSwap>
          <div className="line rule">
            <button className="text-button danger" onClick={async () => {
              if (!(await confirm({
                title: "Odebrat modul?",
                message: "Odebrat celý modul včetně všech částí?",
                confirmLabel: "Odebrat modul",
                danger: true,
              }))) return;
              const remaining = latestDraft.current.topics.filter(t => t.id !== topic.id);
              const index = draft.topics.findIndex(t => t.id === topic.id);
              const next = remaining[Math.min(index, remaining.length - 1)];
              if (next) { setSelected(next.id); setPartId("main"); }
              hideTopic(topic.id, () => {
                edit({ topics: latestDraft.current.topics.filter(t => t.id !== topic.id) });
                setListing(true);
                setPartId("main");
                if (next) setSelected(next.id);
                stopExiting(topic.id);
              });
            }}><Icon name="trash" />Odebrat modul</button>
            {part !== topic && <button className="text-button danger" onClick={async () => {
              if (!(await confirm({
                title: "Odebrat část?",
                message: "Odebrat tuto část?",
                confirmLabel: "Odebrat část",
                danger: true,
              }))) return;
              setPartId("main");
              update({ parts: parts.filter(p => p.id !== part.id) });
            }}>Odebrat část</button>}
          </div>
        </FieldSwap>
      </div>
    </div>}
    {topic && <div className="proof"><Proof slides={pages} direction={proofDirection} /></div>}
  </div>;
}

function Bullets({ part, change }: { part: TopicPart; change: (patch: Partial<TopicPart>) => void }) {
  const { bullets } = part;
  const rows = useRowMotion(bullets.length);
  const rowKeys = useRef<string[]>([]);
  if (rowKeys.current.length !== bullets.length) {
    if (rowKeys.current.length > bullets.length) rowKeys.current.length = bullets.length;
    while (rowKeys.current.length < bullets.length) rowKeys.current.push("row-" + id());
  }
  const focusFrame = useRef<number | null>(null);
  function insert(i: number) {
    if (focusFrame.current != null) cancelAnimationFrame(focusFrame.current);
    rows.prepare(i);
    const copy = bullets.slice();
    copy.splice(i, 0, "");
    rowKeys.current.splice(i, 0, "row-" + id());
    change({ bullets: copy });
    focusFrame.current = requestAnimationFrame(() => {
      focusFrame.current = null;
      document.querySelectorAll<HTMLTextAreaElement>(".bullet textarea")[i]?.focus();
    });
  }
  function remove(i: number) {
    if (focusFrame.current != null) { cancelAnimationFrame(focusFrame.current); focusFrame.current = null; }
    const row = document.querySelectorAll<HTMLElement>(".bullet")[i];
    row?.querySelectorAll<HTMLElement>("input,textarea,select,button").forEach(el => { el.style.transition = "none"; });
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    rows.prepare(i);
    rowKeys.current.splice(i, 1);
    change({ bullets: bullets.filter((_, j) => i !== j) });
    requestAnimationFrame(() => {
      document.querySelectorAll<HTMLElement>(".bullets input,.bullets textarea,.bullets select,.bullets button").forEach(el => {
        el.style.transition = "";
      });
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest(".bullets")) active.blur();
    });
  }
  return <div className="bullets" ref={rows.container}>
    <div className="line"><h3>Obsah snímku</h3><button className="text-button" onClick={() => insert(bullets.length)}><Icon name="plus" />Přidat řádek</button></div>
    <Sortable labels={bullets.map((b, i) => (typeof b === "string" ? b : b.text).slice(0, 60) || "Řádek " + (i + 1))}
      keys={rowKeys.current}
      onMove={(from, to) => {
        rowKeys.current = move(rowKeys.current, from, to);
        change({ bullets: move(bullets, from, to) });
      }}>
      {(i, handle) => {
      const b = bullets[i];
      const row = typeof b === "string" ? { text: b, level: 0 } : b;
      function update(patch: Partial<typeof row>) {
        change({ bullets: bullets.map((v, j) => i === j ? { ...row, ...patch } : v) });
      }
      return <div className="bullet" key={rowKeys.current[i]}>
        <div className="line">
          {handle}
          <select aria-label={"Úroveň řádku " + (i + 1)} value={row.level} onChange={e => update({ level: Number(e.target.value) })}>
            <option value="0">Odrážka</option><option value="1">Pododrážka</option><option value="2">3. úroveň</option><option value="-1">Odstavec</option>
          </select>
          <Action icon="plus" label={"Vložit pod řádek " + (i + 1)} onClick={() => insert(i + 1)} />
          <Action icon="close" label={"Odebrat řádek " + (i + 1)} onClick={() => remove(i)} />
        </div>
        <textarea rows={2} aria-label={"Text řádku " + (i + 1)} value={row.text} onChange={e => update({ text: e.target.value })} />
      </div>;
    }}
    </Sortable>
  </div>;
}

function Pairs({ label, items, update, onFocus }: {
  label: string; items: string[][]; update: (items: string[][]) => void; onFocus?: () => void;
}) {
  const [raw, setRaw] = useState<string>();
  return <label>{label}<textarea rows={5} value={raw ?? items.map(pair => pair.join(" | ")).join("\n")}
    onFocus={onFocus} onBlur={() => setRaw(undefined)} onChange={e => {
      setRaw(e.target.value);
      update(e.target.value.split("\n").filter(line => line.trim()).map(line => {
        const [first, ...rest] = line.split("|");
        return [first.trim(), rest.join("|").trim()];
      }));
    }} /></label>;
}

function Company({ draft, edit }: Editor) {
  const c = draft.company;
  const change = (patch: Partial<typeof c>) => edit({ company: { ...c, ...patch } });
  const pages = buildDeck(draft, { includeCompany: true }).slides.filter(s => s.type === "company");
  const [activeIndex, setActiveIndex] = useState(0);
  const current = pages[Math.min(activeIndex, Math.max(0, pages.length - 1))];
  function show(match: (slide: Page) => boolean, fallbackFirst = false) {
    const i = pages.findIndex(match);
    if (i >= 0) setActiveIndex(i);
    else if (fallbackFirst) setActiveIndex(0);
  }
  const sectionTitles = {
    divisions: "Divize společnosti Seyfor",
    bullets: "Pobočky a kapacity",
    industries: "Zákazníci dle odvětví",
  } as const;
  return <div className="company">
    <div className="editing"><div className="sheet stack">
      <h2>O společnosti</h2>
      <label>Nadpis<input value={c.title} onFocus={() => show(s => s.title === c.title, true)} onChange={e => change({ title: e.target.value })} /></label>
      <label>Úvodní odstavce<textarea rows={4} value={c.paragraphs.join("\n\n")} onFocus={() => show(s => s.title === c.title, true)} onChange={e => change({ paragraphs: e.target.value.split("\n\n") })} /></label>
      <p className="muted">Každá položka patří na vlastní řádek. Název a popis oddělte znakem |.</p>
      <Pairs label="Časová osa (rok | událost)" items={c.timeline.map(r => [r.year, r.text])}
        onFocus={() => show(s => s.title === c.title, true)}
        update={rows => change({ timeline: rows.map(([year, text]) => ({ year, text })) })} />
      <label>Divize<textarea rows={6} value={(c.divisions || []).join("\n")}
        onFocus={() => show(s => s.title === sectionTitles.divisions)}
        onChange={e => change({ divisions: e.target.value.split("\n") })} /></label>
      <Pairs label="Údaje o Vemě (hodnota | popis)" items={c.stats.map(r => [r.value, r.label])}
        onFocus={() => show(s => s.title === "Vema")}
        update={rows => change({ stats: rows.map(([value, label]) => ({ value, label })) })} />
      <label>Pobočky a kapacity<textarea rows={6} value={(c.bullets || []).join("\n")}
        onFocus={() => show(s => s.title === sectionTitles.bullets)}
        onChange={e => change({ bullets: e.target.value.split("\n") })} /></label>
      <label>Odvětví<textarea rows={6} value={(c.industries || []).join("\n")}
        onFocus={() => show(s => s.title === sectionTitles.industries)}
        onChange={e => change({ industries: e.target.value.split("\n") })} /></label>
    </div></div>
    <div className="proof"><Proof slides={pages} current={current} onPick={s => setActiveIndex(pages.indexOf(s))} /></div>
  </div>;
}

function Texts({ draft, edit }: Editor) {
  const labels = { cover: "Titulní snímek", company: "Vema v číslech", references: "Reference",
    overview: "Přehled modulů", summary: "Souhrn", contact: "Kontakt a závěr" };
  const topicIds = draft.topics.filter(t => t.enabled !== false).map(t => t.id);
  const referenceIds = draft.sectors.filter(s => draft.referenceImages[s.id]).map(s => s.id);
  const pages = buildDeck(draft, {
    topicIds, referenceIds, includeCompany: true, includeOverview: true, includeSummary: true, includeContact: true,
  }).slides.filter(s => ["cover", "overview", "company", "references", "summary", "contact_extra", "contact"].includes(s.type));
  const [activeIndex, setActiveIndex] = useState(0);
  const current = pages[Math.min(activeIndex, Math.max(0, pages.length - 1))];
  function show(match: (slide: Page) => boolean) {
    const i = pages.findIndex(match);
    if (i >= 0) setActiveIndex(i);
  }
  function showNarration(key: string) {
    if (key === "company") {
      const i = pages.findIndex(s => s.type === "company" && s.title === "Vema");
      const j = i >= 0 ? i : pages.findIndex(s => s.type === "company");
      if (j >= 0) setActiveIndex(j);
      return;
    }
    show(s => s.type === key);
  }
  function showNextSteps() {
    const i = pages.findIndex(s => s.type === "contact_extra");
    const j = i >= 0 ? i : pages.findIndex(s => s.type === "contact");
    if (j >= 0) setActiveIndex(j);
  }
  return <div className="company">
    <div className="editing"><div className="sheet stack">
      <h2>Texty v prezentaci</h2>
      <label>Další kroky (každý na vlastní řádek)<textarea rows={5} value={draft.settings.nextSteps.join("\n")}
        onFocus={showNextSteps}
        onChange={e => edit({ settings: { ...draft.settings, nextSteps: e.target.value.split("\n") } })} /></label>
      <label>Volitelná patička všech snímků<input value={draft.brand.footer || ""}
        onFocus={() => show(s => s.type === "cover")}
        onChange={e => edit({ brand: { ...draft.brand, footer: e.target.value } })} /></label>
      <h2 className="rule">Komentáře k videu</h2>
      <p className="muted">{"Z nabídky se doplní {customer}, {salesperson}, {date}, {validUntil}, {topics}, {categories}, {count} a {modules}. Pro reference lze použít i {sector}."}</p>
      {Object.entries(labels).map(([key, title]) => <label key={key}>{title}
        <textarea rows={3} value={draft.narrations[key] || ""} onFocus={() => showNarration(key)}
          onChange={e => edit({ narrations: { ...draft.narrations, [key]: e.target.value } })} />
      </label>)}
    </div></div>
    <div className="proof"><Proof slides={pages} current={current} onPick={s => setActiveIndex(pages.indexOf(s))} /></div>
  </div>;
}

function References({ draft, edit }: Editor) {
  return <>
    <h2>Sady referencí</h2>
    <p className="muted">Každou sadu tvoří jeden snímek s logy. Použijte obrázek 16:9 ze složky public/references. Sadu bez obrázku nelze vybrat.</p>
    {draft.sectors.map(s => {
      const url = draft.referenceImages[s.id] || "";
      return <div className="reference rule" key={s.id}>
        <label>{s.name}<input value={url} placeholder="/references/obrazek.png"
          onChange={e => edit({ referenceImages: { ...draft.referenceImages, [s.id]: e.target.value } })} /></label>
        {refPath.test(url) && <img src={url} alt={"Reference – " + s.name} />}
      </div>;
    })}
  </>;
}

function People({ draft, edit }: Editor) {
  const reduced = useReduced();
  const confirm = useConfirm();
  const list = useRef<HTMLDivElement>(null);
  const [entering, setEntering] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const people = draft.salespeople;
  const fields = { name: "Jméno", role: "Pozice", phone: "Telefon", email: "E-mail", note: "Interní poznámka" };
  function add() {
    const nextId = id();
    edit({ salespeople: [...people, { id: nextId, name: "", phone: "", role: "", email: "" }] });
    setEntering(nextId);
    window.setTimeout(() => setEntering(current => current === nextId ? null : current), 220);
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`.person-collapse[data-id="${nextId}"] input`)?.focus());
  }
  async function remove(p: typeof people[number]) {
    if (removing) return;
    if (!(await confirm({
      title: "Odebrat obchodníka?",
      message: "Odebrat obchodníka " + p.name + "?",
      confirmLabel: "Odebrat obchodníka",
      danger: true,
    }))) return;
    const target = list.current?.querySelector<HTMLDivElement>(`.person-collapse[data-id="${p.id}"]`);
    if (!target || reduced) {
      edit({ salespeople: people.filter(v => v !== p) });
      return;
    }
    setRemoving(p.id);
    const fields = Array.from(list.current?.children || []);
    const hasNext = fields.indexOf(target) < fields.length - 1;
    const sheet = list.current?.parentElement;
    const gap = sheet ? parseFloat(getComputedStyle(sheet).rowGap) || 0 : 0;
    const height = target.offsetHeight;
    target.style.overflow = "hidden";
    target.style.pointerEvents = "none";
    const animation = target.animate([
      { height: `${height}px`, marginBottom: "0px", opacity: 1 },
      { height: "0px", marginBottom: `${hasNext ? -gap : 0}px`, opacity: 0 },
    ], { duration: 220, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" });
    try { await animation.finished; } catch { /* cancelled */ }
    edit({ salespeople: people.filter(v => v !== p) });
    setRemoving(null);
  }
  return <>
    <div className="line"><h2>Obchodníci</h2><button className="btn" onClick={add}><Icon name="plus" />Přidat</button></div>
    <div className="contents" ref={list}>
      {people.map(p => <div className={"person-collapse" + (p.id === entering ? " person-enter" : "")} key={p.id} data-id={p.id}>
        <fieldset className="person">
          <legend>{p.name || "Nový obchodník"}</legend>
          {(Object.keys(fields) as (keyof typeof fields)[]).map(key => <label key={key}>{fields[key]}
            <input value={p[key] || ""} onChange={e => edit({ salespeople: people.map(v => v === p ? { ...p, [key]: e.target.value } : v) })} />
          </label>)}
          <button className="text-button danger" disabled={people.length === 1} onClick={() => remove(p)}><Icon name="trash" />Odebrat obchodníka</button>
        </fieldset>
      </div>)}
    </div>
  </>;
}

function Backup({ draft, edit, reset }: Editor & { reset: () => void }) {
  const confirm = useConfirm();
  const [message, setMessage] = useState<{ text: string; error?: boolean }>({ text: "" });
  const [fileName, setFileName] = useState("");
  return <>
    <h2>Záloha knihovny</h2>
    <p>Soubor obsahuje aktuální texty, kontakty a cesty k obrázkům včetně rozpracovaných změn. Obrázky zůstávají na serveru.</p>
    <button className="btn" onClick={() => downloadBlob(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }), "Vema-knihovna.json")}><Icon name="download" />Stáhnout JSON</button>
    <label className="rule">Načíst knihovnu ze zálohy
      <span className="file-picker">
        <span className="btn">Vybrat soubor JSON</span>
        <span className="file-name">{fileName || "Žádný soubor nevybrán"}</span>
        <input type="file" accept=".json,application/json" aria-label="Vybrat soubor JSON se zálohou knihovny" onChange={async e => {
          const file = e.target.files?.[0];
          if (!file) return;
          setFileName(file.name);
          e.target.value = "";
          try {
            const data = JSON.parse(await file.text());
            validate(data);
            if (!(await confirm({
              title: "Načíst zálohu?",
              message: "Nahradit rozpracovanou knihovnu obsahem zálohy?",
              confirmLabel: "Načíst zálohu",
            }))) return;
            edit(data);
            setMessage({ text: "Záloha je načtená. Zkontrolujte obsah a uložte změny." });
          } catch { setMessage({ text: "Záloha není platná. Vyberte soubor JSON z této aplikace.", error: true }); }
        }} />
      </span>
    </label>
    <CollapseAlert show={!!message.text}>
      {message.error
        ? <p className="error" role="alert">{message.text}</p>
        : <p role="status"><SwapText className="swap-wrap" textKey={message.text}>{message.text}</SwapText></p>}
    </CollapseAlert>
    <h3 className="rule">Obnovení výchozího obsahu</h3>
    <p>Po potvrzení se obsah okamžitě přepíše pro všechny uživatele.</p>
    <button className="btn danger" onClick={reset}>Obnovit výchozí knihovnu</button>
  </>;
}
