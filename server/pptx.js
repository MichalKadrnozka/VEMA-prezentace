import path from "node:path";
import pptxgen from "pptxgenjs";
import { buildDeck, deckTextOverflowIssues } from "../shared/model.js";
import { ROOT } from "./store.js";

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

function draw(slide, element) {
  const { x, y, w, h, color } = element;
  const box = { x: x / 72, y: y / 72, w: w / 72, h: h / 72 };
  if (element.kind === "image") {
    if (!/^\/(brand|references|seyfor)\/[\w.-]+\.(png|jpe?g)$/i.test(element.src)) {
      throw new Error("Obrázek musí být lokální PNG nebo JPEG v adresáři šablony nebo referencí.");
    }
    slide.addImage({ ...box, path: path.join(ROOT, "public", element.src), altText: element.alt });
  } else if (element.kind === "rect") {
    slide.addShape(element.radius ? "roundRect" : "rect", { ...box, rectRadius: (element.radius || 0) / 72, fill: { color: color.slice(1) }, line: { transparency: 100 } });
  } else {
    slide.addText(element.lines.join("\n"), {
      ...box, fontFace: "Arial", fontSize: element.size, bold: element.bold, lang: "cs-CZ",
      color: color.slice(1), align: element.center ? "center" : "left", valign: "middle",
      margin: 0, wrap: false, lineSpacing: element.leading, paraSpaceBefore: 0, paraSpaceAfter: 0,
      ...(element.link ? { hyperlink: { url: element.link }, underline: true } : {}),
    });
  }
}

export async function buildPptx(content, cfg) {
  const deck = buildDeck(content, cfg);
  const issues = deckTextOverflowIssues(deck);
  if (issues.length) throw Object.assign(new Error(issues.join("\n")), { statusCode: 422 });
  const pptx = new pptxgen();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Vema";
  pptx.company = "Seyfor";
  pptx.title = `Nabídka Vema – ${deck.cfg.customer || "zákazník"}`;
  for (const page of deck.slides) {
    const slide = pptx.addSlide();
    if (page.background) slide.background = { color: page.background.slice(1) };
    for (const element of page.elements) draw(slide, element);
    slide.addNotes(page.narration);
  }
  const buffer = await pptx.write({ outputType: "nodebuffer", compression: true });
  return { buffer, deck, filename: `VEMA-nabidka-${slugify(deck.cfg.customer)}.pptx` };
}
