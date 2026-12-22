import { useEffect, useMemo, useRef, useState } from "react";
import { buildDeck, deckTextOverflowIssues, deckWarnings, modulesLabel, normalizeCfg, topicParts } from "../../shared/model.js";
import { patchTopic } from "../api";
import { Preview, useSlideSelection, type Page } from "../components/Preview";
import { Export } from "../components/Export";
import { Offer, Modules, Structure } from "../components/Offer";
import { Icon } from "../components/Icon";
import { Modal, type Notify } from "../components/Controls";
import type { BuilderCfg, Content } from "../types";

type Props = {
  content: Content; setContent: (c: Content) => void;
  cfg: BuilderCfg; setCfg: (c: BuilderCfg) => void;
  notify: Notify; active: boolean; isAdmin: boolean; saved: boolean;
};

function CommentEditor({ page, close, save }: { page: Page; close: () => void; save: (c: Content) => void }) {
  const [text, setText] = useState<string>(topicParts(page.topic).find(p => p.id === page.partId)?.narration || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    setBusy(true);
    try { save(await patchTopic(page.topic!.id, { partId: page.partId, narration: text })); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <Modal title="Upravit komentář" close={close}>
    <div className="stack">
      <label>{page.title} · {page.partLabel}<textarea rows={7} value={text} onChange={e => setText(e.target.value)} /></label>
      <p className="muted">Uloží se do společné knihovny pro všechny uživatele.{page.partPageCount > 1 && " Komentář se rozdělí mezi snímky této části."}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy} onClick={submit}>Uložit komentář</button>
    </div>
  </Modal>;
}

const sections = ["Nabídka", "Moduly", "Snímky"];

export function Builder({ content, setContent, cfg, setCfg, notify, active, isAdmin, saved }: Props) {
  const [section, setSection] = useState(0);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [editing, setEditing] = useState(false);
  const controls = useRef<HTMLDivElement>(null);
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
    }
  }

  function go(i: number) {
    setSection(i);
    setMobilePreview(false);
    requestAnimationFrame(() => {
      if (controls.current) {
        controls.current.scrollTop = 0;
        controls.current.focus({ preventScroll: true });
      }
    });
  }

  function reset() {
    if (!window.confirm("Začít novou nabídku? Aktuální výběr a údaje zákazníka se vymažou. Obchodník a hlas zůstanou vybraní.")) return;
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
          {sections.map((s, i) => <button key={s} onClick={() => go(i)} aria-current={section === i ? "step" : undefined}>{s}</button>)}
        </nav>
        <div className="editor-content" key={section} ref={controls} tabIndex={-1} aria-label={sections[section]} role="region">
          {section === 0 && <Offer {...props} />}
          {section === 1 && <Modules {...props} />}
          {section === 2 && <Structure {...props} pickModules={() => go(1)} />}
        </div>
        <div className="editor-bottom">
          <span aria-live="polite">{modulesLabel(deck.topics.length)}</span>
          {section < 2 ? <button className="btn primary" onClick={() => go(section + 1)}>
            {section === 0 ? "Vybrat moduly" : "Upravit snímky"}<Icon name="arrow-right" />
          </button> : <button className="btn" onClick={() => go(1)}><Icon name="arrow-left" />Zpět k modulům</button>}
        </div>
      </aside>
      <div className="preview-area">
        <Preview active={active} slides={slides} current={current} onPick={s => setPageId(s.id)}
          editNarration={isAdmin && current.topic ? () => setEditing(true) : undefined} />
      </div>
      <button className="mobile-toggle" onClick={() => setMobilePreview(v => !v)}>
        <Icon name={mobilePreview ? "edit" : "eye"} />{mobilePreview ? "Zpět k úpravám" : `Náhled prezentace (${slides.length})`}
      </button>
    </div>
    {editing && <CommentEditor page={current} close={() => setEditing(false)} save={c => {
      setContent(c); setEditing(false); notify("Komentář je uložený v knihovně.");
    }} />}
  </>;
}
