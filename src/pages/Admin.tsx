import { Sortable } from "../components/Sortable";
import { useEffect, useRef, useState } from "react";
import { downloadBlob, resetContent, saveContent } from "../api";
import { buildDeck, topicParts } from "../../shared/model.js";
import { Action, move, Search, Switch, type Notify } from "../components/Controls";
import { matchesTopic } from "../components/Offer";
import { Preview, useSlideSelection, type Page } from "../components/Preview";
import { Icon } from "../components/Icon";
import type { Content, Topic, TopicPart } from "../types";

type Editor = { draft: Content; edit: (changes: Partial<Content>) => void };
const tabs = ["Moduly", "Společnost", "Texty a komentáře", "Reference", "Obchodníci", "Záloha"];
const id = () => crypto.getRandomValues(new Uint32Array(2)).join("-");
const refPath = /^\/references\/[\w.-]+\.(png|jpe?g)$/i;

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
  buildDeck(c, { topicIds: c.topics.map(t => t.id), includeCompany: true });
}

export function Admin({ content, setContent, onDirtyChange, notify }: {
  content: Content; setContent: (c: Content) => void; onDirtyChange: (v: boolean) => void; notify: Notify;
}) {
  const [draft, setDraft] = useState(content);
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = draft !== content;
  useEffect(() => {
    onDirtyChange(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, onDirtyChange]);

  const editor = { draft, edit(changes: Partial<Content>) {
    setError("");
    setDraft({ ...draft, ...changes });
  } };
  async function save(reset = false) {
    if (reset && !confirm("Nahradit celou sdílenou knihovnu výchozí verzí? Přijdete i o neuložené úpravy.")) return;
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
  return <div className="route library">
    <div className="workbar">
      <h1>Knihovna obsahu</h1>
      <span className="saved" role="status">{dirty ? "Neuložené změny" : "Sdílená knihovna"}</span>
      <div className="tools">
        {dirty && <button className="btn" disabled={busy} onClick={() => {
          if (confirm("Zahodit všechny neuložené úpravy?")) { setDraft(content); setError(""); }
        }}>Zahodit</button>}
        <button className="btn primary" disabled={!dirty || busy} onClick={() => save()}><Icon name="save" />{busy ? "Ukládám…" : "Uložit"}</button>
      </div>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    <nav className="tabs" aria-label="Části knihovny">
      {tabs.map((name, i) => <button key={i} aria-current={tab === i ? "page" : undefined}
        onClick={e => { setTab(i); e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" }); }}>{name}</button>)}
    </nav>
    <label className="library-section">Část knihovny
      <select value={tab} onChange={e => setTab(Number(e.target.value))}>
        {tabs.map((name, i) => <option key={i} value={i}>{name}</option>)}
      </select>
    </label>
    <div className="library-body" inert={busy} key={tab}>
      {tab === 0 && <Catalog {...editor} />}
      {tab === 1 && <Company {...editor} />}
      {tab > 1 && <div className="scroll"><div className="sheet stack">
        {tab === 2 && <Texts {...editor} />}
        {tab === 3 && <References {...editor} />}
        {tab === 4 && <People {...editor} />}
        {tab === 5 && <Backup {...editor} reset={() => save(true)} />}
      </div></div>}
    </div>
  </div>;
}

function Proof({ slides }: { slides: Page[] }) {
  const { current, setPageId } = useSlideSelection(slides);
  if (!slides.length) return <p className="empty">Pro náhled doplňte obsah.</p>;
  return <div className="proof"><Preview compact slides={slides} current={current}
    onPick={s => setPageId(s.id)} /></div>;
}

function Catalog({ draft, edit }: Editor) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(draft.topics[0]?.id);
  const [partId, setPartId] = useState("main");
  const [listing, setListing] = useState(true);
  const topic = draft.topics.find(t => t.id === selected) || draft.topics[0];
  const found = draft.topics.filter(t => matchesTopic(t, query));
  const field = useRef<HTMLInputElement>(null);
  function pick(key: string) {
    setSelected(key);
    setPartId("main");
    setListing(false);
    requestAnimationFrame(() => field.current?.focus());
  }
  function create() {
    const t: Topic = { id: "modul-" + id(), title: "", categoryId: topic?.categoryId || draft.categories[0].id, bullets: [] };
    edit({ topics: [...draft.topics, t] });
    setQuery("");
    pick(t.id);
  }
  function update(patch: Partial<Topic>) {
    edit({ topics: draft.topics.map(t => t === topic ? { ...topic, ...patch } : t) });
  }
  const parts = topic?.parts || [];
  const part = parts.find(p => p.id === partId) || topic;
  function change(patch: Partial<TopicPart>) {
    if (part === topic) update(patch);
    else update({ parts: parts.map(p => p === part ? { ...p, ...patch } : p) });
  }
  const active = part === topic ? "main" : part.id;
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
          const group = found.filter(t => t.categoryId === g.id);
          return group.length > 0 && <section key={g.id}>
            {!(group.length === 1 && group[0].title === g.name) && <h3>{g.name}</h3>}
            {group.map(t => <button key={t.id} aria-current={topic === t} onClick={() => pick(t.id)}>
              {t.title || "Nový modul"}{t.enabled === false && <small>Skrytý</small>}
            </button>)}
          </section>;
        })}
      </div>
      <button className="btn" onClick={create}><Icon name="plus" />Přidat modul</button>
    </aside>
    {topic && <div className="editing" key={topic.id}>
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
        <label>Název modulu<input ref={field} value={topic.title} onChange={e => update({ title: e.target.value })} /></label>
        <label>Skupina<select value={topic.categoryId} onChange={e => update({ categoryId: e.target.value })}>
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
          {topicParts(topic).map((p, i) => <button aria-pressed={p.id === active} key={p.id}
            onClick={() => setPartId(p.id)}>{i + 1}. {p.partLabel || "Část bez názvu"}</button>)}
        </div>
        {part.sourceSlide && <p className="muted">Podklad ze snímku {part.sourceSlide} původní prezentace</p>}
        <label>Název části ve výběru<input value={part.partLabel || ""} placeholder="Popis" onChange={e => change({ partLabel: e.target.value })} /></label>
        <label>Podtitul na snímku<input value={part.subtitle || ""} onChange={e => change({ subtitle: e.target.value })} /></label>
        <label>Popis<textarea rows={2} value={part.description || ""} onChange={e => change({ description: e.target.value })} /></label>
        <Bullets key={active} part={part} change={change} />
        <label>Komentář k videu<textarea rows={5} value={part.narration || ""} placeholder="Bez komentáře se přečte popis."
          onChange={e => change({ narration: e.target.value })} /></label>
        <div className="line rule">
          <button className="text-button danger" onClick={() => {
            if (!confirm("Odebrat celý modul včetně všech částí?")) return;
            edit({ topics: draft.topics.filter(t => t !== topic) });
            setListing(true);
            setPartId("main");
          }}><Icon name="trash" />Odebrat modul</button>
          {part !== topic && <button className="text-button danger" onClick={() => {
            if (!confirm("Odebrat tuto část?")) return;
            update({ parts: parts.filter(p => p !== part) });
            setPartId("main");
          }}>Odebrat část</button>}
        </div>
      </div>
    </div>}
    {topic && <Proof key={topic.id + active} slides={pages} />}
  </div>;
}

function Bullets({ part, change }: { part: TopicPart; change: (patch: Partial<TopicPart>) => void }) {
  const { bullets } = part;
  function insert(i: number) {
    const copy = bullets.slice();
    copy.splice(i, 0, "");
    change({ bullets: copy });
    requestAnimationFrame(() => document.querySelectorAll<HTMLTextAreaElement>(".bullet textarea")[i]?.focus());
  }
  return <div className="bullets">
    <div className="line"><h3>Obsah snímku</h3><button className="text-button" onClick={() => insert(bullets.length)}><Icon name="plus" />Přidat řádek</button></div>
    <Sortable labels={bullets.map((b, i) => (typeof b === "string" ? b : b.text).slice(0, 60) || "Řádek " + (i + 1))}
      onMove={(from, to) => change({ bullets: move(bullets, from, to) })}>
      {(i, handle) => {
      const b = bullets[i];
      const row = typeof b === "string" ? { text: b, level: 0 } : b;
      function update(patch: Partial<typeof row>) {
        change({ bullets: bullets.map((v, j) => i === j ? { ...row, ...patch } : v) });
      }
      return <div className="bullet" key={i}>
        <div className="line">
          {handle}
          <select aria-label={"Úroveň řádku " + (i + 1)} value={row.level} onChange={e => update({ level: Number(e.target.value) })}>
            <option value="0">Odrážka</option><option value="1">Pododrážka</option><option value="2">3. úroveň</option><option value="-1">Odstavec</option>
          </select>
          <Action icon="plus" label={"Vložit pod řádek " + (i + 1)} onClick={() => insert(i + 1)} />
          <Action icon="close" label={"Odebrat řádek " + (i + 1)} onClick={() => change({ bullets: bullets.filter((_, j) => i !== j) })} />
        </div>
        <textarea rows={2} aria-label={"Text řádku " + (i + 1)} value={row.text} onChange={e => update({ text: e.target.value })} />
      </div>;
    }}
    </Sortable>
  </div>;
}

function Pairs({ label, items, update }: { label: string; items: string[][]; update: (items: string[][]) => void }) {
  const [raw, setRaw] = useState<string>();
  return <label>{label}<textarea rows={5} value={raw ?? items.map(pair => pair.join(" | ")).join("\n")}
    onBlur={() => setRaw(undefined)} onChange={e => {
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
  return <div className="company">
    <div className="editing"><div className="sheet stack">
      <h2>O společnosti</h2>
      <label>Nadpis<input value={c.title} onChange={e => change({ title: e.target.value })} /></label>
      <label>Úvodní odstavce<textarea rows={4} value={c.paragraphs.join("\n\n")} onChange={e => change({ paragraphs: e.target.value.split("\n\n") })} /></label>
      <p className="muted">Každá položka patří na vlastní řádek. Název a popis oddělte znakem |.</p>
      <Pairs label="Časová osa (rok | událost)" items={c.timeline.map(r => [r.year, r.text])}
        update={rows => change({ timeline: rows.map(([year, text]) => ({ year, text })) })} />
      <Pairs label="Údaje o Vemě (hodnota | popis)" items={c.stats.map(r => [r.value, r.label])}
        update={rows => change({ stats: rows.map(([value, label]) => ({ value, label })) })} />
      {(["divisions", "bullets", "industries"] as const).map((key, i) => <label key={key}>{["Divize", "Pobočky a kapacity", "Odvětví"][i]}
        <textarea rows={6} value={(c[key] || []).join("\n")} onChange={e => change({ [key]: e.target.value.split("\n") })} />
      </label>)}
    </div></div>
    <Proof slides={pages} />
  </div>;
}

function Texts({ draft, edit }: Editor) {
  const labels = { cover: "Titulní snímek", overview: "Přehled modulů", company: "Vema v číslech",
    references: "Reference", summary: "Souhrn", contact: "Kontakt a závěr" };
  return <>
    <h2>Texty v prezentaci</h2>
    <label>Další kroky (každý na vlastní řádek)<textarea rows={5} value={draft.settings.nextSteps.join("\n")}
      onChange={e => edit({ settings: { ...draft.settings, nextSteps: e.target.value.split("\n") } })} /></label>
    <label>Volitelná patička snímků<input value={draft.brand.footer || ""} onChange={e => edit({ brand: { ...draft.brand, footer: e.target.value } })} /></label>
    <h2 className="rule">Komentáře k videu</h2>
    <p className="muted">{"Z nabídky se doplní {customer}, {salesperson}, {date}, {validUntil}, {topics}, {categories}, {count} a {modules}. Pro reference lze použít i {sector}."}</p>
    {Object.entries(labels).map(([key, title]) => <label key={key}>{title}
      <textarea rows={3} value={draft.narrations[key] || ""} onChange={e => edit({ narrations: { ...draft.narrations, [key]: e.target.value } })} />
    </label>)}
  </>;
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
  const people = draft.salespeople;
  const fields = { name: "Jméno", role: "Pozice", phone: "Telefon", email: "E-mail", note: "Interní poznámka" };
  return <>
    <div className="line"><h2>Obchodníci</h2><button className="btn" onClick={() => {
      edit({ salespeople: [...people, { id: id(), name: "", phone: "", role: "", email: "" }] });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".person:last-child input")?.focus());
    }}><Icon name="plus" />Přidat</button></div>
    {people.map(p => <fieldset className="person" key={p.id}>
      <legend>{p.name || "Nový obchodník"}</legend>
      {(Object.keys(fields) as (keyof typeof fields)[]).map(key => <label key={key}>{fields[key]}
        <input value={p[key] || ""} onChange={e => edit({ salespeople: people.map(v => v === p ? { ...p, [key]: e.target.value } : v) })} />
      </label>)}
      <button className="text-button danger" disabled={people.length === 1} onClick={() => {
        if (confirm("Odebrat kontakt " + p.name + "?")) edit({ salespeople: people.filter(v => v !== p) });
      }}><Icon name="trash" />Odebrat kontakt</button>
    </fieldset>)}
  </>;
}

function Backup({ draft, edit, reset }: Editor & { reset: () => void }) {
  const [message, setMessage] = useState("");
  return <>
    <h2>Záloha knihovny</h2>
    <p>Soubor obsahuje aktuální texty, kontakty a cesty k obrázkům včetně rozpracovaných změn. Obrázky zůstávají na serveru.</p>
    <button className="btn" onClick={() => downloadBlob(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }), "Vema-knihovna.json")}><Icon name="download" />Stáhnout JSON</button>
    <label className="rule">Načíst knihovnu ze zálohy<input type="file" accept=".json,application/json" onChange={async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.target.value = "";
      try {
        const data = JSON.parse(await file.text());
        validate(data);
        if (!confirm("Nahradit rozpracovanou knihovnu obsahem zálohy?")) return;
        edit(data);
        setMessage("Záloha je načtená. Zkontrolujte obsah a uložte změny.");
      } catch { setMessage("Záloha není platná. Vyberte soubor JSON z této aplikace."); }
    }} /></label>
    <p role="status">{message}</p>
    <h3 className="rule">Obnovení výchozího obsahu</h3>
    <p>Po potvrzení se obsah okamžitě přepíše pro všechny uživatele.</p>
    <button className="btn danger" onClick={reset}>Obnovit výchozí knihovnu</button>
  </>;
}
