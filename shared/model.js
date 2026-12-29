import { flow, heading, ink, listPages, summaryPages, paragraph, picture, purple, textBox, white } from "./layout.js";
import { modulePages } from "./modules.js";
import { wrap } from "./text.js";

// Sdílená logika: z obsahu + konfigurace obchodníka sestaví "deck" (seznam slidů).
// Stejný deck používá náhled v prohlížeči, generátor PPTX i generátor videa.

function localDateIso() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

export const DEFAULT_CFG = {
  customer: "",
  referenceIds: [],
  partIds: {},
  validUntil: "",
  voice: "cs-CZ-VlastaNeural",
  salespersonId: "vema",
  presentationTitle: "",
  topicIds: [],
  includeCompany: true,
  includeOverview: false,
  includeSummary: true,
  includeContact: true,
  excelUrl: "",
  note: "",
  date: localDateIso(),
};

export function pluralCs(n, one, few, many) {
  const x = Math.abs(Number(n) || 0);
  if (x === 1) return one;
  if (x >= 2 && x <= 4) return few;
  return many;
}

export function modulesLabel(n) {
  return `${n} ${pluralCs(n, "modul", "moduly", "modulů")}`;
}

export function areasLabel(n) {
  return `${n} ${pluralCs(n, "oblast", "oblasti", "oblastí")}`;
}

export function formatDateCs(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("cs-CZ", {
    day: "numeric",
    month: "long",
    year: "numeric",
    // Form values are calendar dates, not instants. Keep the displayed day
    // stable when the browser or server runs in a different time zone.
    timeZone: "UTC",
  }).format(d);
}

export function isValidExcelUrl(value) {
  return !value.trim() || /^https?:\/\/[^\s]+$/i.test(value.trim());
}

export function slugify(text) {
  return (
    String(text || "nabidka")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 60) || "nabidka"
  );
}

export function exportFilename(customer) {
  return `VEMA-nabidka-${slugify(customer)}.pptx`;
}

export function joinCs(items = []) {
  const list = items.filter(Boolean);
  if (list.length === 0) return "";
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(", ")} a ${list[list.length - 1]}`;
}

export function getSalesperson(content, id) {
  return content.salespeople.find((p) => p.id === id) || content.salespeople[0] || {
    name: "Obchodní konzultant",
    role: "Vema",
    phone: "",
    email: "",
  };
}

export function getCategory(content, id) {
  return (
    content.categories.find((c) => c.id === id) || {
      id: "other",
      name: "Další",
      color: "#607D99",
    }
  );
}

export function enrichTopic(content, topic) {
  const category = getCategory(content, topic.categoryId);
  return { ...topic, categoryName: category.name, categoryColor: category.color };
}

export function selectedTopics(content, ids = []) {
  const map = new Map(content.topics.filter((t) => t.enabled !== false).map((t) => [t.id, t]));
  return ids
    .map((id) => map.get(id))
    .filter(Boolean)
    .map((t) => enrichTopic(content, t));
}

export function categoryGroups(content, ids = []) {
  const topics = selectedTopics(content, ids);
  return content.categories
    .map((category) => ({
      ...category,
      topics: topics.filter((t) => t.categoryId === category.id),
    }))
    .filter((c) => c.topics.length > 0);
}

export function applyTemplate(template, vars) {
  return String(template || "").replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined && vars[key] !== null && vars[key] !== ""
      ? String(vars[key])
      : "",
  ).replace(/ {2,}/g, " ").trim();
}

export function normalizeCfg(raw = {}) {
  const { sector, includeReferences, ...cfg } = raw;
  const legacy = sector && includeReferences !== false ? [sector] : [];
  const topicIds = Array.isArray(cfg.topicIds) ? cfg.topicIds : [];
  // A saved choice of the former combined planning module means both chapters.
  const ids = sector && !raw.partIds ? topicIds.flatMap(id => id === "planovani" ? [id, "smeny"] : [id]) : topicIds;
  return {
    ...DEFAULT_CFG, ...cfg,
    partIds: cfg.partIds || {},
    topicIds: [...new Set(ids)],
    referenceIds: [...new Set(Array.isArray(cfg.referenceIds) ? cfg.referenceIds : legacy)],
  };
}

export function topicParts(topic) {
  return [{ ...topic, id: "main", partLabel: topic.partLabel || "Popis" }, ...(topic.parts || [])];
}

export function selectedParts(topic, cfg) {
  const parts = topicParts(topic);
  const ids = cfg.partIds?.[topic.id];
  const selected = Array.isArray(ids) ? parts.filter(p => ids.includes(p.id)) : [];
  return selected.length ? selected : parts;
}

function coverPage(title, customer, date, validity, author) {
  const elements = [picture("/seyfor/image1.png", 278, 51, 404, 130.57, "Seyfor")];
  const rows = [[title, 33, true], [customer, 24, false],
    [[author, date].filter(Boolean).join(", "), 17, false]];
  let y = 225;
  for (const [text, fontSize, bold] of rows) {
    if (!text) continue;
    let size = fontSize;
    let lines = wrap(text, size, 840, bold);
    while (lines.length > 2 && size > 16) lines = wrap(text, --size, 840, bold);
    const box = textBox(lines, 60, y, 840, size, { color: white, bold, center: true });
    elements.push(box);
    y += box.h + 17;
  }
  if (validity && y > 439) {
    // Use the space above the title before asking the user to shorten it.
    const shift = Math.min(24, y - 439);
    for (const element of elements.slice(1)) element.y -= shift;
    y -= shift;
  }
  if (validity) {
    elements.push(textBox([`Platnost nabídky do ${validity}`], 60, 439, 840, 23, { color: white, center: true }));
  }
  return { background: purple, elements, issue: y > (validity ? 439 : 530) ? "Zkraťte název nabídky, organizace nebo jméno obchodníka" : "" };
}

function contactPages(person) {
  const title = ["Děkujeme", "za vaši pozornost."];
  const items = [person.name, person.role, person.phone, person.email]
    .map((text, i) => paragraph(text, { size: i === 0 ? 21 : 18, bold: !i, color: white }));
  return flow(items, { x: 80, y: 272, w: 649, maxGap: 0, bottom: 459 }).map(body => ({
    background: purple,
    elements: [textBox(title, 79, 83, 820, 55, { color: white }),
      picture("/seyfor/image68.png", 63, 193, 467, 77.3), ...body,
      picture("/seyfor/image1.png", 743, 421, 148, 47.8, "Seyfor")],
  }));
}

// The timeline, divisions and industries share the two-column Seyfor layout.
function companySections(company, narration) {
  const sections = [];
  function features(title, entries, { map = false, intro = "" } = {}) {
    const rows = [];
    for (const entry of entries || []) {
      const [name, ...description] = entry.split("|").map(s => s.trim());
      if (name) rows.push({ text: name, size: 22, keepNext: !!description.length });
      if (description.length) rows.push(paragraph(description.join(" "), { detail: true, inset: 31, size: 15 }));
    }
    if (!rows.length) return;
    const art = [];
    let y = 55;
    if (map) {
      art.push(picture("/seyfor/map.png", 0, 0, 960, 540, "Pobočky v ČR a SR"),
        picture("/brand/vema-logo.png", 140, 216, 186, 57.3, "Vema"));
    } else {
      const head = heading(title, 55, 40, 850, 36, { color: ink, center: true });
      const lines = wrap(intro, 15, 810, false);
      if (lines.length > 4 || head.h > 100) {
        const items = intro ? [paragraph(intro), ...rows] : rows;
        sections.push({ title, pages: listPages(title, items), narration: items.map(r => r.text).join(". ") });
        return;
      }
      art.push(head);
      y = head.y + head.h + 24;
      if (intro) {
        const box = textBox(lines, 75, y, 810, 15, { center: true, bold: false });
        art.push(box);
        y += box.h;
      }
      y += 52;
    }
    const bounds = map ? { x: 510, w: 414, maxGap: 25 } : { x: 60, w: 840, columns: 2, maxGap: 68 };
    const pages = flow(rows, { ...bounds, y }).map(body => ({ elements: [...art, ...body] }));
    sections.push({ title, pages, narration: [intro, ...rows.map(r => r.text)].filter(Boolean).join(". ") });
  }

  const intro = (company.paragraphs || []).join("\n");
  const timeline = (company.timeline || []).map(({year, text}) => year + " | " + text);
  if (timeline.length) features(company.title, timeline, { intro });
  else if (intro) sections.push({ title: company.title, pages: listPages(company.title, [paragraph(intro)]), narration: intro });
  features("Divize společnosti Seyfor", company.divisions);
  const stats = (company.stats || []).map(s => ({ text: s.value + " " + s.label }));
  if (stats.length) {
    const pages = flow(stats, { x: 503, y: 76, w: 424, size: 22, maxGap: 50 })
      .map(body => ({ elements: [picture("/brand/vema-logo.png", 141, 221, 186, 57.3, "Vema"), ...body] }));
    sections.push({ title: "Vema", pages, narration });
  }
  features("Pobočky a kapacity", company.bullets, { map: true });
  features("Zákazníci dle odvětví", company.industries);
  return sections;
}

function pageNarrations(pages, narration) {
  const sentences = (narration || "").trim().split(/(?<=[.!?])\s+/).filter(Boolean);
  return pages.map((page, i) => {
    const start = Math.ceil(i * sentences.length / pages.length);
    const end = Math.ceil((i + 1) * sentences.length / pages.length);
    const voice = sentences.slice(start, end).join(" ");
    if (voice || pages.length === 1) return voice;
    return page.elements.filter(e => e.role === "body" && !e.link).map(e => e.lines.join(" ")).join(". ");
  });
}

// Removing a section can remove multiple pages and also shorten the overview.
// Walk the old order back to the nearest surviving page, not a numeric index.
export function retainedSlideId(previous, slides, selectedId) {
  const available = new Set(slides.map(s => s.id));
  if (available.has(selectedId)) return selectedId;
  for (let i = previous.findIndex(s => s.id === selectedId) - 1; i >= 0; i--) {
    if (available.has(previous[i].id)) return previous[i].id;
  }
  return slides[0]?.id ?? "";
}

export function buildDeck(content, rawCfg) {
  const cfg = normalizeCfg(rawCfg);
  const topics = selectedTopics(content, cfg.topicIds);
  const groups = categoryGroups(content, cfg.topicIds);
  const salesperson = getSalesperson(content, cfg.salespersonId);
  const customer = cfg.customer.trim();
  const date = cfg.date ? formatDateCs(cfg.date) : "";
  const validity = cfg.validUntil ? formatDateCs(cfg.validUntil) : "";
  const variables = {
    customer: customer || "vaši organizaci", salesperson: salesperson.name, date, validUntil: validity,
    count: String(topics.length), modules: modulesLabel(topics.length),
    topics: joinCs(topics.map(t => t.title)), categories: joinCs(groups.map(g => g.name)),
  };
  const narrate = (key, extra = {}) => applyTemplate(content.narrations?.[key], { ...variables, ...extra });
  const slides = [];
  function add(type, title, pages, narration, metadata = {}) {
    const voices = pageNarrations(pages, narration);
    pages.forEach((page, i) => {
      const id = [type, metadata.topic?.id, metadata.partId, metadata.referenceId, type === "company" ? title : "", i].filter(v => v != null).join("-");
      const override = type === "topic" ? undefined : content.narrations?.["slide:" + id];
      slides.push({
        type, title, ...metadata, ...page, narration: override ?? voices[i], id,
        page: slides.length + 1, isContinuation: i > 0, partPageCount: pages.length,
      });
    });
  }

  const title = cfg.presentationTitle.trim() || "Personální a mzdové procesy";
  add("cover", title, [coverPage(title, customer, date, validity, salesperson.name)], narrate("cover"));
  if (cfg.includeCompany) {
    for (const section of companySections(content.company, narrate("company"))) {
      add("company", section.title, section.pages, section.narration);
    }
  }

  for (const id of cfg.referenceIds) {
    const sector = content.sectors.find(s => s.id === id);
    const image = content.referenceImages?.[id];
    if (!sector || !image) continue;
    const name = "Reference – " + sector.name;
    add("references", name, [{ elements: [picture(image, 0, 0, 960, 540, name)] }],
      narrate("references", { sector: sector.name }), { referenceId: id });
  }

  const names = topics.map(t => ({ text: t.title }));
  if (cfg.includeOverview && names.length) {
    add("overview", "Přehled modulů", listPages("Přehled modulů", names), narrate("overview"));
  }
  for (const topic of topics) {
    for (const part of selectedParts(topic, cfg)) {
      const pages = modulePages(topic, part);
      add("topic", topic.title, pages, part.narration || part.description, { topic, partId: part.id, partLabel: part.partLabel });
    }
  }
  if (cfg.includeSummary) {
    const sections = [];
    for (const topic of topics) {
      let section = sections.at(-1);
      if (section?.id !== topic.categoryId) {
        section = { id: topic.categoryId, name: topic.categoryName, items: [] };
        sections.push(section);
      }
      const parts = selectedParts(topic, cfg);
      if (topic.title === section.name && topic.parts?.length && groups.find(g => g.id === topic.categoryId)?.topics.length === 1) {
        section.items.push(...parts.map(p => p.partLabel));
      } else {
        const partial = parts.length < topicParts(topic).length;
        section.items.push(partial ? topic.title + " – " + joinCs(parts.map(p => p.partLabel)) : topic.title);
      }
    }
    const pages = summaryPages(sections, validity, cfg.note.trim(), cfg.excelUrl.trim());
    if (pages.length) add("summary", "Souhrn nabídky", pages, narrate("summary"));
  }
  if (cfg.includeContact) {
    const steps = (content.settings.nextSteps || []).filter(Boolean).map(text => ({ text }));
    if (steps.length) add("contact_extra", "Další kroky", listPages("Další kroky", steps), steps.map(s => s.text).join(". "));
    add("contact", "Děkujeme za vaši pozornost.", contactPages(salesperson), narrate("contact"));
  }
  const foot = content.brand.footer?.trim();
  if (foot) {
    const lines = wrap(foot, 9, 390, false);
    for (const page of slides) {
      if (lines.length > 2) page.issue = "Patička smí mít nejvýše dva řádky";
      const dark = page.background || page.elements.some(e => e.x === 0 && e.h === 540 && e.w < 960);
      page.elements.push(textBox(lines, 15, 523 - lines.length * 10.8, 390, 9,
        { bold: false, role: "footer", color: dark ? white : "#54727B" }));
    }
  }
  return { slides, topics, groups, salesperson, cfg };
}

function pageRanges(pages) {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (sorted[j + 1] === sorted[j] + 1) j++;
    out.push(i === j ? String(sorted[i]) : `${sorted[i]}–${sorted[j]}`);
    i = j;
  }
  return out.join(", ");
}

export function deckTextOverflowIssues(deck) {
  const issues = new Set();
  const slideIssues = new Map();
  const { cfg } = deck;
  if (cfg.validUntil && (!/^\d{4}-\d{2}-\d{2}$/.test(cfg.validUntil) || !formatDateCs(cfg.validUntil) || new Date(cfg.validUntil).toISOString().slice(0, 10) !== cfg.validUntil || cfg.validUntil < cfg.date)) {
    issues.add("Platnost nabídky musí být nejdříve v den vystavení.");
  }
  if (cfg.includeSummary && !isValidExcelUrl(cfg.excelUrl)) {
    issues.add("Odkaz na kalkulaci musí začínat https:// nebo http:// a nesmí obsahovat mezery.");
  }
  for (const s of deck.slides) {
    if (s.issue) {
      const pages = slideIssues.get(s.issue) || [];
      pages.push(s.page);
      slideIssues.set(s.issue, pages);
    }
    if (s.type === "topic" && !s.title?.trim()) issues.add("Doplňte v knihovně název modulu.");
  }
  for (const [issue, pages] of slideIssues) {
    const where = pages.length === 1 ? `Snímek ${pages[0]}` : `Snímky ${pageRanges(pages)}`;
    issues.add(`${where} – ${issue}.`);
  }
  return [...issues];
}

export function libraryIssues(content) {
  const deck = buildDeck(content, {
    topicIds: content.topics.map(t => t.id),
    includeCompany: true,
    includeOverview: true,
    includeSummary: true,
    includeContact: true,
    presentationTitle: "Kontrola knihovny",
    customer: "Kontrola knihovny",
  });
  return deckTextOverflowIssues(deck);
}

export function deckWarnings(content, cfg, deck = buildDeck(content, cfg)) {
  const warnings = [];
  if (!cfg.customer.trim()) warnings.push("Chybí název zákazníka.");
  if (!deck.topics.length) warnings.push("Nejsou vybrány žádné moduly.");
  if (deck.slides.some(s => s.type === "topic" && !s.narration)) warnings.push("U některých částí modulů chybí komentář pro voice-over.");
  if (deck.cfg.referenceIds.some(id => !content.referenceImages[id])) warnings.push("Pro některé reference chybí obrázek.");
  return [...warnings, ...deckTextOverflowIssues(deck)];
}
