"use client";

import { motion } from "motion/react";
import { Indicator, timing, useReduced } from "../components/Motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildDeck, deckTextOverflowIssues, deckWarnings, modulesLabel, normalizeCfg, retainedSlideId, topicParts } from "../../shared/model.js";
import { patchTopic, saveContent } from "../api";
import { Preview, useSlideSelection, type Page } from "../components/Preview";
import { Export } from "../components/Export";
import { Offer, Modules, Structure } from "../components/Offer";
import { Icon } from "../components/Icon";
import { Modal, useConfirm, type Notify } from "../components/Controls";
import type { BuilderCfg, Content } from "../types";

type Props = {
  content: Content; setContent: (c: Content) => void;
  cfg: BuilderCfg; setCfg: (c: BuilderCfg) => void;
  notify: Notify; active: boolean; isAdmin: boolean; saved: boolean;
};

function narrationKey(page: Page) {
  if (page.topic) return null;
  if (["cover", "overview", "references", "summary", "contact"].includes(page.type)) return page.type;
  if (page.type === "company" && page.title === "Vema") return "company";
  return "slide:" + page.id;
}

function CommentEditor({ page, content, save }: { page: Page; content: Content; save: (c: Content) => void }) {
  const key = narrationKey(page);
  const initial = page.topic
    ? topicParts(page.topic).find(p => p.id === page.partId)?.narration || ""
    : content.narrations[key || ""] ?? page.narration ?? "";
  const [text, setText] = useState<string>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (!page.topic && !key) return;
    setBusy(true);
    try {
      if (page.topic) save(await patchTopic(page.topic.id, { partId: page.partId, narration: text }));
      else save(await saveContent({ ...content, narrations: { ...content.narrations, [key!]: text } }));
    }
    catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <div className="stack">
    <label>{[page.title, page.partLabel].filter(Boolean).join(" · ")}<textarea rows={7} value={text} onChange={e => setText(e.target.value)} /></label>
    <p className="muted">Uloží se do společné knihovny pro všechny uživatele.{page.partPageCount > 1 && " Komentář se rozdělí mezi snímky této části."}</p>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="btn primary" disabled={busy} onClick={submit}>{busy && <span className="spinner" />}Uložit komentář</button>
  </div>;
}

const sections = ["Nabídka", "Moduly", "Snímky"];

export function Builder({ content, setContent, cfg, setCfg, notify, active, isAdmin, saved }: Props) {
  const reduced = useReduced();
  const confirm = useConfirm();
  const [section, setSection] = useState(0);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [editing, setEditing] = useState(false);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const deck = useMemo(() => buildDeck(content, cfg), [content, cfg]);
  const slides: Page[] = deck.slides;
  const { current, setPageId } = useSlideSelection(slides);

  useEffect(() => {
    const ids = cfg.topicIds.filter(id => content.topics.some(t => t.id === id && t.enabled !== false));
    const salespersonId = content.salespeople.find(p => p.id === cfg.salespersonId)?.id || content.salespeople[0]?.id || "";
    const referenceIds = cfg.referenceIds.filter(id => content.sectors.some(s => s.id === id));
    if (ids.length !== cfg.topicIds.length || salespersonId !== cfg.salespersonId || referenceIds.length !== cfg.referenceIds.length) {
      setCfg({ ...cfg, topicIds: ids, salespersonId, referenceIds });
    }
  }, [content, cfg, setCfg]);

  function patch(change: Partial<BuilderCfg>, focus?: string, key = "") {
    const next = { ...cfg, ...change };
    if (Object.keys(change).length) setCfg(next);
    if (focus === "cover") setPageId(slides[0].id);
    else if (focus) {
      const [id, part] = key.split("/");
      const pages: Page[] = buildDeck(content, next).slides;
      const match = pages.find(s => s.type === focus && (!id || s.referenceId === id || (s.topic?.id === id && (!part || part === s.partId))));
      if (match) setPageId(match.id);
    } else if (current) {
      const pages: Page[] = buildDeck(content, next).slides;
      if (!pages.some(s => s.id === current.id)) {
        setPageId(retainedSlideId(slides, pages, current.id));
      }
    }
  }

  function go(i: number) {
    setSection(i);
    setMobilePreview(false);
    requestAnimationFrame(() => {
      const panel = panels.current[i];
      if (panel) {
        panel.scrollTop = 0;
        panel.focus({ preventScroll: true });
      }
    });
  }

  async function reset() {
    const ok = await confirm({
      title: "Nová nabídka?",
      message: "Začít novou nabídku? Aktuální výběr a údaje zákazníka se vymažou. Obchodník a hlas zůstanou vybraní.",
      confirmLabel: "Začít znovu",
      danger: true,
    });
    if (!ok) return;
    setCfg(normalizeCfg({ voice: cfg.voice, salespersonId: cfg.salespersonId, date: new Date().toLocaleDateString("sv-SE") }));
    setPageId(slides[0].id);
    go(0);
  }

  const props = { content, cfg, patch };
  const exporter = <Export cfg={cfg} version={content.meta?.version} slides={slides} issues={deckTextOverflowIssues(deck)}
    warnings={deckWarnings(content, cfg, deck)} fix={go} changeVoice={voice => patch({ voice })} />;
  return <>
    <div className="workbar">
      <h1>{cfg.customer.trim() || "Nová nabídka"}</h1>
      {saved && <span className="saved" title="Rozpracovaná nabídka se ukládá v tomto prohlížeči"><Icon name="saved" size={18} />Uloženo v prohlížeči</span>}
      <div className="tools">
        <button className="btn" onClick={reset} aria-label="Nová nabídka"><Icon name="plus" size={18} /><span>Nová nabídka</span></button>
        {exporter}
      </div>
    </div>
    <div className={`studio ${mobilePreview ? "show-preview" : ""}`}>
      <aside className="editor" aria-label="Nastavení nabídky">
        <nav className="tabs" aria-label="Úpravy nabídky">
          {sections.map((s, i) => <button key={s} onClick={() => go(i)} aria-current={section === i ? "step" : undefined}>{s}{section === i && <Indicator group="editor" />}</button>)}
        </nav>
        <div className="editor-viewport">
          <motion.div className="editor-track" animate={{ x: `${-section * 100}%` }}
            transition={reduced ? { duration: 0 } : timing.panel}>
            {sections.map((label, i) => <div key={label} className="editor-content" ref={el => { panels.current[i] = el; }}
              inert={section !== i} tabIndex={-1} aria-label={label} aria-hidden={section !== i || undefined} role="region">
              {i === 0 && <Offer {...props} />}
              {i === 1 && <Modules {...props} />}
              {i === 2 && <Structure {...props} pickModules={() => go(1)} />}
            </div>)}
          </motion.div>
        </div>
        <div className="editor-bottom">
          <span aria-live="polite"><span key={deck.topics.length} className="count">{modulesLabel(deck.topics.length)}</span></span>
          <button className={section < 2 ? "btn primary" : "btn"} onClick={() => go(section < 2 ? section + 1 : 1)}>
            <span className="step-label" key={section}>
              {section < 2 ? <>{section === 0 ? "Vybrat moduly" : "Upravit snímky"}<Icon name="arrow-right" /></>
                : <><Icon name="arrow-left" />Zpět k modulům</>}
            </span>
          </button>
        </div>
      </aside>
      <div className="preview-area">
        <Preview active={active} slides={slides} current={current} onPick={s => setPageId(s.id)}
          editNarration={isAdmin && (current.topic || narrationKey(current)) ? () => setEditing(true) : undefined} />
      </div>
      <button className="mobile-toggle" onClick={() => setMobilePreview(v => !v)}>
        <span className="mobile-label" key={String(mobilePreview)}>
          <Icon name={mobilePreview ? "edit" : "eye"} />{mobilePreview ? "Zpět k úpravám" : `Náhled prezentace (${slides.length})`}
        </span>
      </button>
    </div>
    <Modal open={editing} title="Upravit komentář" close={() => setEditing(false)}>
      <CommentEditor page={current} content={content} save={c => {
        setContent(c); setEditing(false); notify("Komentář je uložený v knihovně.");
      }} />
    </Modal>
  </>;
}
