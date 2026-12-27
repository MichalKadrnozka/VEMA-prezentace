import { Disclosure } from "./Motion";
import { Sortable, useRowMotion } from "./Sortable";
import { useState } from "react";
import { selectedParts, topicParts, formatDateCs } from "../../shared/model.js";
import { Action, Check, fold, move, PresenceAction, Search, Switch } from "./Controls";
import { Icon } from "./Icon";
import type { BuilderCfg, Content, Topic, TopicPart } from "../types";

type Props = {
  cfg: BuilderCfg;
  content: Content;
  patch: (change: Partial<BuilderCfg>, focus?: string, part?: string) => void;
};

function addDays(date: string, days: number) {
  const d = new Date(date);
  if (!Number.isFinite(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function Offer({ content, cfg, patch }: Props) {
  const invalid = !!cfg.validUntil && cfg.validUntil < cfg.date;
  return <div className="stack">
    <h2>Údaje o nabídce</h2>
    <label>Název zákazníka
      <input placeholder="Firma nebo organizace" value={cfg.customer} onChange={e => patch({ customer: e.target.value }, "cover")} />
    </label>
    <label>Název prezentace
      <input placeholder="Personální a mzdové procesy" value={cfg.presentationTitle} onChange={e => patch({ presentationTitle: e.target.value }, "cover")} />
    </label>
    <label>Obchodník
      <select value={cfg.salespersonId} onChange={e => patch({ salespersonId: e.target.value }, "cover")}>
        {content.salespeople.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
    <div className="dates">
      <label>Datum vystavení<input type="date" value={cfg.date} onChange={e => patch({ date: e.target.value }, "cover")} /></label>
      <label>Platnost nabídky do<input type="date" min={cfg.date} value={cfg.validUntil}
        aria-invalid={invalid} aria-describedby={invalid ? "validity-error" : "validity-help"}
        onChange={e => patch({ validUntil: e.target.value }, "cover")} /></label>
    </div>
    <div className="quick">
      <span id="validity-help">Od vystavení</span>
      {[14, 30, 60].map(days => <button key={days} className="text-button" disabled={!cfg.date} aria-pressed={!!cfg.date && cfg.validUntil === addDays(cfg.date, days)}
        onClick={() => patch({ validUntil: addDays(cfg.date, days) }, "cover")}>+{days} dní</button>)}
      <PresenceAction show={!!cfg.validUntil} label="Zrušit platnost" icon="close" onClick={() => patch({ validUntil: "" }, "cover")} />
    </div>
    {invalid && <p className="error" role="alert" id="validity-error">Platnost končí před vystavením nabídky.</p>}
    <fieldset className="divider">
      <legend>Reference</legend>
      <p className="muted">Vyberte sady v pořadí, v jakém se mají zobrazit.</p>
      <div className="references">
        {content.sectors.map(s => {
          const index = cfg.referenceIds.indexOf(s.id);
          const missing = !content.referenceImages[s.id];
          return <label key={s.id} className="check">
            <Check checked={index >= 0} disabled={missing && index < 0}
              onChange={checked => patch({ referenceIds: checked ? [...cfg.referenceIds, s.id] : cfg.referenceIds.filter(id => id !== s.id) }, checked ? "references" : undefined, s.id)} />
            {s.short}{missing ? " (chybí obrázek)" : index >= 0 && <small>{index + 1}.</small>}
          </label>;
        })}
      </div>
    </fieldset>
  </div>;
}

export function matchesTopic(t: Topic, search: string) {
  const fields = topicParts(t).flatMap((p: TopicPart) => [p.partLabel, p.subtitle, p.description,
    ...p.bullets.map(b => typeof b === "string" ? b : b.text)]);
  return fold([t.title, ...fields].join(" ")).includes(fold(search));
}

export function Modules({ cfg, content, patch }: Props) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const topics = content.topics.filter(t => t.enabled !== false && matchesTopic(t, query));
  const complete = (t: Topic) => cfg.topicIds.includes(t.id) && selectedParts(t, cfg).length === topicParts(t).length;
  const allSelected = topics.length > 0 && topics.every(complete);
  function toggle(ids: string[], add: boolean) {
    const next = new Set(cfg.topicIds);
    const partIds = { ...cfg.partIds };
    for (const id of ids) {
      if (add) next.add(id);
      else next.delete(id);
      delete partIds[id];
    }
    patch({ topicIds: [...next], partIds }, add ? "topic" : undefined, ids[0]);
  }
  function togglePart(topic: Topic, part: string, add: boolean, selected: string[]) {
    setExpanded({ ...expanded, [topic.id]: true });
    const next = add ? [...selected, part] : selected.filter(id => id !== part);
    const ids = new Set(cfg.topicIds);
    if (next.length) ids.add(topic.id);
    else ids.delete(topic.id);
    patch({ topicIds: [...ids], partIds: { ...cfg.partIds, [topic.id]: next } },
      add ? "topic" : undefined, topic.id + "/" + part);
  }

  return <>
    <div className="search-head">
      <div className="line"><h2>Výběr modulů</h2>
        <button className="text-button" disabled={!topics.length} onClick={() => toggle(topics.map(t => t.id), !allSelected)}>
          {allSelected ? (query ? "Odebrat nalezené" : "Zrušit výběr") : query ? "Vybrat nalezené" : "Vybrat vše"}
        </button>
      </div>
      <Search value={query} onChange={setQuery} label="Hledat modul nebo funkci" />
    </div>
    {!topics.length && <p className="empty" role="status">Žádný modul neodpovídá hledání. Zkuste kratší výraz.</p>}
    {content.categories.map(c => {
      const group = topics.filter(t => t.categoryId === c.id);
      if (!group.length) return null;
      const all = group.every(complete);
      const single = group.length === 1 && group[0].title === c.name;
      return <section key={c.id} className={single ? "module-group single" : "module-group"} aria-label={c.name}>
        {!single && <div className="line"><h3>{c.name}</h3>
          <button className="text-button" aria-label={`${all ? "Odebrat" : "Vybrat"} skupinu ${c.name}`}
            onClick={() => toggle(group.map(t => t.id), !all)}>{all ? "Odebrat" : "Vybrat skupinu"}</button>
        </div>}
        {group.map(t => {
          const parts = topicParts(t) as TopicPart[];
          const checked = cfg.topicIds.includes(t.id) ? selectedParts(t, cfg).map(p => p.id) : [];
          const partial = !!checked.length && checked.length < parts.length;
          const open = expanded[t.id] ?? (partial || !!query || t.title === c.name);
          return <div className="module" key={t.id}>
            <div className="line">
              <label className="check">
                <Check checked={checked.length === parts.length} indeterminate={partial}
                  onChange={value => {
                    toggle([t.id], value);
                    if (parts.length > 1) setExpanded({ ...expanded, [t.id]: true });
                  }} />
                {t.title}
              </label>
              {parts.length > 1 && <button className="parts" aria-label={`Části modulu ${t.title}, vybráno ${checked.length} z ${parts.length}`}
                aria-expanded={open} onClick={() => setExpanded({ ...expanded, [t.id]: !open })}>
                {checked.length} z {parts.length}<Icon name="chevron-down" />
              </button>}
            </div>
            {parts.length > 1 && <Disclosure open={open}><div className="subparts">
              {parts.map(p => <label key={p.id} className="check"><Check checked={checked.includes(p.id)}
                onChange={value => togglePart(t, p.id, value, checked)} />{p.partLabel || "Část bez názvu"}</label>)}
            </div></Disclosure>}
          </div>;
        })}
      </section>;
    })}
  </>;
}

export function Structure({ cfg, content, patch, pickModules }: Props & { pickModules: () => void }) {
  const rows = useRowMotion(cfg.topicIds.length);
  const topics = cfg.topicIds.map(id => content.topics.find(t => t.id === id)).filter((t): t is Topic => !!t);
  return <div className="stack">
    <h2>Snímky a jejich pořadí</h2>
    <div>
      <Switch label="O společnosti" checked={cfg.includeCompany} onChange={v => patch({ includeCompany: v }, v ? "company" : undefined)} />
      <Switch label="Úvodní přehled modulů" checked={cfg.includeOverview} onChange={v => patch({ includeOverview: v }, v ? "overview" : undefined)} />
    </div>
    <div ref={rows.container}>
      <div className="line"><h3>Pořadí modulů</h3><button className="text-button" onClick={pickModules}>Upravit výběr</button></div>
      {!cfg.topicIds.length && <p className="muted">Zatím není vybraný žádný modul.</p>}
      <Sortable labels={topics.map(t => t.title)}
        onMove={(from, to) => patch({ topicIds: move(cfg.topicIds, from, to) }, "topic", cfg.topicIds[from])}>
        {(i, handle) => {
          const t = topics[i];
          return <div className="order line">
            {handle}
            <button className="plain" onClick={() => patch({}, "topic", t.id)}>{t.title}
              {!!t.parts?.length && <small>{selectedParts(t, cfg).map(p => p.partLabel).join(", ")}</small>}
            </button>
            <Action icon="close" label={"Odebrat – " + t.title} onClick={() => {
              rows.prepare(i);
              patch({ topicIds: cfg.topicIds.filter(x => x !== t.id) });
            }} />
          </div>;
        }}
      </Sortable>
    </div>
    <div>
      <Switch label="Souhrn nabídky" checked={cfg.includeSummary} onChange={v => patch({ includeSummary: v }, v ? "summary" : undefined)} />
      <Disclosure open={cfg.includeSummary}><div className="stack inset">
        <p className="muted">{cfg.validUntil ? "Platnost nabídky do " + formatDateCs(cfg.validUntil) : "Platnost nabídky není zadaná."}</p>
        <label>Poznámka do souhrnu<textarea rows={3} value={cfg.note} onChange={e => patch({ note: e.target.value }, "summary")} /></label>
        <label>Odkaz na kalkulaci v Excelu<input type="url" placeholder="https://" value={cfg.excelUrl}
          onChange={e => patch({ excelUrl: e.target.value }, "summary")} /></label>
      </div></Disclosure>
      <Switch label="Další kroky a kontakt" checked={cfg.includeContact} onChange={v => patch({ includeContact: v }, v ? "contact" : undefined)} />
    </div>
  </div>;
}
