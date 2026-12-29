import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { buildDeck, deckTextOverflowIssues, exportFilename, libraryIssues, normalizeCfg, retainedSlideId, topicParts } from "../shared/model.js";
import { width } from "../shared/text.js";
import { buildPptx } from "../server/pptx.js";

const content = JSON.parse(readFileSync(new URL("../data/content.seed.json", import.meta.url)));
const base = { includeCompany: false, includeSummary: false, includeContact: false };
const body = s => s.elements.filter(e => e.role === "body").flatMap(e => e.lines).join(" ");
const compact = text => text.replace(/\s/g, "");

function checkLayout(slides) {
  for (const slide of slides) {
    const boxes = [];
    for (const e of slide.elements) {
      const label = slide.title + " / " + (e.lines?.join(" ") || e.src || e.kind);
      assert.ok(e.x >= 0 && e.y >= 0 && e.w > 0 && e.h > 0 && e.x + e.w <= 960.01 && e.y + e.h <= 540.01, label);
      if (e.kind === "image") assert.ok(existsSync(new URL("../public" + e.src, import.meta.url)), label);
      if (e.kind !== "text") continue;
      for (const line of e.lines) assert.ok(width(line, e.size, e.bold) <= e.w + 0.01, label);
      if (e.role === "diagram") continue;
      for (const b of boxes) {
        const overlap = Math.min(e.x + e.w, b.x + b.w) - Math.max(e.x, b.x) > 0.01 &&
          Math.min(e.y + e.h, b.y + b.h) - Math.max(e.y, b.y) > 0.01;
        assert.ok(!overlap, label + " / " + b.lines.join(" "));
      }
      boxes.push(e);
    }
  }
}

test("Vema v1.4 – 24 aktivních modulů, 4 části Mezd a 2 části Personalistiky", () => {
  const deck = buildDeck(content, { topicIds: content.topics.map(t => t.id), referenceIds: content.sectors.map(s => s.id), includeOverview: true });
  assert.equal(deck.topics.length, 24);
  assert.deepEqual(deck.groups.map(g => g.name), ["Mzdy", "Doplňkové moduly k mzdám", "Personalistika"]);
  assert.equal(topicParts(deck.topics.find(t => t.id === "mzdy")).length, 4);
  assert.equal(topicParts(deck.topics.find(t => t.id === "personalistika")).length, 2);
  assert.equal(deck.slides.filter(s => s.example).length, 13);
  assert.equal(deck.slides.filter(s => s.type === "references").length, 4);
  assert.equal(new Set(deck.slides.map(s => s.id)).size, deck.slides.length);
  assert.deepEqual(deckTextOverflowIssues(deck), []);
  assert.ok(deck.slides.every(s => s.narration.trim()));
  checkLayout(deck.slides);
});

test("Pouze požadované části a sady referencí, ve zvoleném pořadí", () => {
  const config = { ...base, topicIds: ["personalistika", "mzdy", "mzdy", "gdpr", "unknown"],
    partIds: { mzdy: ["banky"], personalistika: ["ukazka-1"] },
    referenceIds: ["skolstvi", "komerce", "skolstvi", "unknown"] };
  const { slides } = buildDeck(content, config);
  assert.deepEqual(slides.map(s => s.partId || s.referenceId || s.type), ["cover", "skolstvi", "komerce", "ukazka-1", "banky"]);
  assert.ok(slides[3].example);
  assert.match(body(slides[4]), /Převodní příkazy/);
  assert.doesNotMatch(body(slides[4]), /legislativa/);
  assert.equal(buildDeck(content, { ...base, topicIds: ["planovani"] }).slides.length, 2);
});

test("Starší konfigurace se převede pouze jednou", () => {
  const cfg = normalizeCfg({ sector: "komerce", topicIds: ["planovani"] });
  assert.deepEqual(cfg.topicIds, ["planovani", "smeny"]);
  assert.deepEqual(cfg.referenceIds, ["komerce"]);
  assert.deepEqual(normalizeCfg(cfg), cfg);
  assert.deepEqual(normalizeCfg({ sector: "komerce", includeReferences: false }).referenceIds, []);
});

test("Platnost je vidět v náhledu, neplatná data zablokují export", async () => {
  const cfg = { ...base, topicIds: ["dochazka"], date: "2026-03-01", validUntil: "2026-03-31" };
  assert.match(body(buildDeck(content, cfg).slides[0]), /Platnost nabídky do 31. března 2026/);
  await assert.rejects(buildPptx(content, { ...cfg, validUntil: "2026-02-28" }), /Platnost/);
  await assert.rejects(buildPptx(content, { ...cfg, validUntil: "2026-02-31" }), /Platnost/);
});

test("Různě dlouhé texty včetně pododrážek, odstavců a dlouhého slova nezmizí při stránkování", () => {
  for (const id of ["dochazka", "nastup", "personalistika", "vystup", "portal"]) {
    for (const count of [0, 1, 3, 15, 55]) {
      const library = structuredClone(content);
      const topic = library.topics.find(t => t.id === id);
      topic.parts = [];
      topic.title = "Přehled čerpání dovolené a dalších plánovaných nepřítomností zaměstnanců";
      topic.subtitle = "Podtitul ".repeat(9);
      topic.description = "Popis činnosti. ".repeat(count);
      topic.bullets = Array.from({ length: count }, (_, i) => ({
        level: [0, 1, 2, -1][i % 4],
        text: i === 3 ? "Ž".repeat(1450) : `Položka ${i} ` + "příliš žluťoučký kůň ".repeat(i % 7),
      }));
      const { slides } = buildDeck(library, { ...base, topicIds: [id] });
      checkLayout(slides);
      const expected = [topic.subtitle, topic.description, ...topic.bullets.map(b => b.text)].join("");
      assert.equal(compact(slides.slice(1).map(body).join("")), compact(expected));
      assert.ok(slides.every(s => s.narration.trim()));
    }
  }
});

test("PPTX i náhled mají stejná data a stejné stránkování", async () => {
  const cfg = { ...base, topicIds: ["zmena-udaju", "vyberova-rizeni"], referenceIds: ["skolstvi"] };
  const { deck, buffer } = await buildPptx(content, cfg);
  assert.deepEqual(deck, buildDeck(content, cfg));
  assert.equal(buffer.subarray(0, 2).toString(), "PK");
});

test("Platnost je samostatně na titulce i v souhrnu. Staré označení se nepřebírá.", () => {
  const legacy = structuredClone(content);
  legacy.brand.confidentialityLabel = "Neveřejné";
  const { slides } = buildDeck(legacy, { topicIds: ["hodnoceni"], validUntil: "2030-01-31" });
  for (const type of ["cover", "summary"]) {
    assert.ok(slides.find(s => s.type === type).elements.some(e => e.lines?.[0] === "Platnost nabídky do 31. ledna 2030"));
  }
  assert.ok(!JSON.stringify(slides).includes("Neveřejné"));
  const cards = slides.find(s => s.type === "topic").elements.filter(e => e.radius);
  assert.deepEqual(cards.map(e => e.radius), [9, 9, 9, 9]);
});

test("Dlouhé jméno obchodníka i zákazníka a název nabídky ponechají místo platnosti", () => {
  const library = structuredClone(content);
  library.salespeople[0].name = "Obchodní konzultant pro personální a mzdovou agendu ".repeat(2);
  const deck = buildDeck(library, {
    ...base, customer: "Ukázková škola ".repeat(7), presentationTitle: "Mzdová agenda a personalistika ".repeat(3),
    date: "2026-12-22", validUntil: "2027-01-31",
  });
  assert.deepEqual(deckTextOverflowIssues(deck), []);
  checkLayout(deck.slides);
  assert.match(body(deck.slides[0]), /Platnost nabídky do 31. ledna 2027/);
});

test("Souhrn drží čtyři části Mezd pohromadě a platnost odděleně od obou skupin", () => {
  const cfg = { ...base, includeSummary: true, topicIds: ["mzdy", "smeny", "dochazka"],
    validUntil: "2030-01-31", excelUrl: "https://example.com/nabidka.xlsx" };
  const pages = buildDeck(content, cfg).slides.filter(s => s.type === "summary");
  assert.equal(pages.length, 1);
  checkLayout(pages);
  const boxes = pages[0].elements.filter(e => e.kind === "text" && e.role !== "heading");
  assert.deepEqual([...new Set(boxes.map(e => e.size))], [16]);
  const find = label => boxes.find(e => e.lines.includes(label));
  const pay = find("Mzdy");
  const extra = find("Doplňkové moduly k mzdám");
  assert.equal(pay.y, extra.y);
  assert.ok(pay.x < extra.x);
  for (const part of topicParts(content.topics.find(t => t.id === "mzdy"))) {
    const row = find(part.partLabel);
    assert.ok(row.x < extra.x && row.y > pay.y);
  }
  assert.ok(find("Docházka").x > extra.x);
  assert.ok(find("Platnost nabídky do 31. ledna 2030").y > find("Napojení na další systémy").y);
  assert.equal(find("Kalkulace nabídky v Excelu").link, cfg.excelUrl);
});

test("Souhrn respektuje pořadí a nepřijde o dlouhou poznámku", () => {
  const note = "Termíny dodávky dohodneme osobně. ".repeat(170);
  const pages = buildDeck(content, { ...base, includeSummary: true, topicIds: ["dochazka", "mzdy", "smeny"],
    note, validUntil: "2030-01-31" }).slides.filter(s => s.type === "summary");
  checkLayout(pages);
  assert.ok(pages.length > 1);
  const text = pages.map(body).join(" ");
  assert.ok(text.indexOf("Docházka") < text.indexOf("Výpočet mezd"));
  assert.equal(text.match(/Termíny/g).length, 170);
  for (const page of pages) assert.match(body(page), /Platnost nabídky do 31. ledna 2030/);
});

test("Pobočky a kapacity přebírají hodnotu z pátého snímku v1.4 i do komentáře", () => {
  const page = buildDeck(content, {}).slides.find(s => s.title === "Pobočky a kapacity");
  assert.match(body(page), /248 mil\. Kč/);
  assert.match(page.narration, /248 mil\. Kč/);
  assert.equal(content.company.reviewNote, undefined);
});

test("Snímky zachovávají paletu Seyfor v1.4 nezávisle na barvách rozhraní", () => {
  const { slides } = buildDeck(content, { topicIds: ["mzdy", "hodnoceni", "nastup", "vystup"] });
  for (const type of ["cover", "contact"]) {
    assert.equal(slides.find(s => s.type === type).background, "#884DFF");
  }
  for (const page of slides.filter(s => s.type === "topic")) {
    assert.equal(page.elements.find(e => e.role === "heading").color, "#89E103");
    assert.ok(page.elements.some(e => page.topic.id === "mzdy"
      ? e.src === "/seyfor/wheel.png" : e.kind === "rect" && e.color === "#884DFF"));
  }
  assert.ok(slides.find(s => s.type === "summary").elements.some(e => e.color === "#884DFF"));
});

test("Knihovna odmítne příliš dlouhou patičku a opakovanou chybu sloučí", () => {
  const tooLong = {
    ...content,
    brand: { ...content.brand, footer: "Příliš dlouhá patička, která se nevejde na dva řádky a musí být odmítnuta při uložení knihovny. ".repeat(2) },
  };
  const issues = libraryIssues(tooLong);
  assert.equal(issues.length, 1);
  assert.match(issues[0], /^Snímky \d+–\d+ – Patička smí mít nejvýše dva řádky\.$/);
});

test("Název exportovaného souboru je shodný na klientu i serveru", () => {
  assert.equal(exportFilename("Žluťoučký kůň s.r.o."), `VEMA-nabidka-${"zlutoucky-kun-s-r-o".slice(0, 60)}.pptx`);
  assert.equal(exportFilename(""), "VEMA-nabidka-nabidka.pptx");
});

test("Po odebrání sekce se vybere nejbližší předchozí zachovaný snímek", () => {
  const cfg = { topicIds: ["mzdy", "smeny", "dochazka"], referenceIds: ["skolstvi", "komerce"] };
  const old = buildDeck(content, cfg).slides;
  function expectSelection(change, selected, expected) {
    const next = buildDeck(content, { ...cfg, ...change }).slides;
    assert.equal(retainedSlideId(old, next, selected.id), expected.id);
  }
  const wages = old.filter(s => s.topic?.id === "mzdy");
  const shifts = old.filter(s => s.topic?.id === "smeny");
  const refs = old.filter(s => s.type === "references");
  const summary = old.find(s => s.type === "summary");
  const attendance = old.find(s => s.topic?.id === "dochazka");
  expectSelection({ topicIds: ["mzdy", "dochazka"] }, shifts.at(-1), wages.at(-1));
  expectSelection({ topicIds: ["mzdy", "dochazka"] }, attendance, attendance);
  expectSelection({ partIds: { mzdy: ["main", "vystupy", "vazby"] } }, wages[2], wages[1]);
  expectSelection({ referenceIds: ["skolstvi"] }, refs[1], refs[0]);
  expectSelection({ includeContact: false }, old.at(-1), summary);
  expectSelection({ includeSummary: false }, summary, attendance);
  expectSelection({ includeCompany: false }, old[3], old[0]);
});
