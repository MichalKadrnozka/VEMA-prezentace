import { bullets, flow, green, heading, ink, logo, paragraph, picture, purple, rect, textBox, white } from "./layout.js";
import { wrap } from "./text.js";

// Fixed navigation diagrams from Seyfor Vema v1.4. Only the active topic is highlighted.
const payroll = [
  ["naklady", "Plánování\nosobních\nnákladů"], ["smeny", "Plánování\nsměn"],
  ["planovani", "Plánování\nnepřítomnosti"], ["dokumenty", "Dokumenty\na potvrzení"],
  ["mobilni-vylistek", "Mobilní\nvýplatní lístek"], ["zmena-udaju", "Změna\nosobních\núdajů"],
  ["prohlaseni", "Prohlášení\npoplatníka\nDPFO"], ["insolvence", "Insolvenční\nrejstřík"],
  ["eneschopenka", "eNeschopenka"], ["stravne", "Stravné"],
  ["cesty", "Cestovní\npříkazy"], ["dochazka", "Docházka"],
];
const onboarding = [
  ["adaptace", "Adaptace zaměstnance"], ["nastup", "Nástup zaměstnance"],
  ["nastupni-list", "Nástupní/změnový list"], ["vyberova-rizeni", "Výběrová řízení"], ["systemizace", "Systemizace"],
];
const ongoing = [
  ["vzdelavani", "Vzdělávání zaměstnance"], ["hodnoceni", "Hodnocení zaměstnance"],
  ["odmeny", "Rozdělování odměn"], ["personalistika", "Personalistika"],
];

function label(title, cx, cy, w, size, color = white) {
  const lines = wrap(title, size, w);
  return textBox(lines, cx - w / 2, cy - size * 0.6 * lines.length, w, size, { center: true, color, role: "diagram" });
}

const focus = (x, y, size) => picture("/seyfor/image46.png", x, y, size, size);

function wheel(id) {
  const elements = [picture("/seyfor/wheel.png", 0, 0, 428.5, 540, "Mzdové agendy")];
  const cx = 213, cy = 285;
  payroll.forEach(([key, title], i) => {
    const angle = (i * 30 - 75) * Math.PI / 180;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const active = id === key;
    elements.push(label(title, cx + dx * 124, cy + dy * 124, 66, 8.6, active ? green : white));
    if (active) elements.push(focus(cx + dx * 186 - 17, cy + dy * 186 - 17, 34));
  });
  elements.push(label("Mzdy", cx, cy + 18, 110, 24, id === "mzdy" ? green : "#081D43"));
  if (id === "mzdy") elements.push(focus(256, 278, 26));
  return elements;
}

function processCard(key, name, active, x, y, w) {
  return [
    { ...rect(white, x, y, w, 49), radius: 9 },
    label(name, x + w / 2, y + 24, w - 12, 11.5, ink),
    ...(key === active ? [focus(x + w - 20, y + 32, 27)] : []),
  ];
}

function frame(id) {
  if (id === "mzdy" || payroll.some(([key]) => key === id)) {
    return { art: wheel(id), x: 493, y: 58, w: 429, imageX: 447, imageW: 495 };
  }
  if (onboarding.some(([key]) => key === id)) {
    const art = [rect(purple, 0, 0, 221, 540), label("PROCES NÁSTUPU\nZAMĚSTNANCE", 110, 47, 200, 12)];
    onboarding.forEach(([key, title], i) => art.push(...processCard(key, title, id, 34, 96 + 68 * i, 153)));
    return { art, x: 341, y: 58, w: 540, imageX: 249, imageW: 680 };
  }
  if (ongoing.some(([key]) => key === id)) {
    const art = [rect(purple, 0, 0, 960, 208), label("PROCESY PRŮBĚŽNÉ PERSONÁLNÍ PRÁCE", 480, 39, 650, 14)];
    ongoing.forEach(([key, title], i) => art.push(...processCard(key, title, id, i === 3 ? 226 : 226 + 172 * i, i === 3 ? 134 : 68, i === 3 ? 508 : 164)));
    return { art, x: 46, y: 237, w: 866, columns: 2, maxGap: 16, imageX: 50, imageW: 858 };
  }
  if (id === "vystup") {
    const art = [rect(purple, 739, 0, 221, 540), label("PROCES VÝSTUPU\nZAMĚSTNANCE", 849, 47, 195, 12),
      ...processCard(id, "Výstup zaměstnance", id, 773, 99, 153)];
    return { art, x: 99, y: 58, w: 572, imageX: 42, imageW: 654, darkLogo: true };
  }
  return { art: [], x: 62, y: 53, w: 836, columns: 2, center: true, imageX: 48, imageW: 864 };
}

// Original visible bounds, including the two screenshots cropped in PowerPoint.
const ratios = { 50: 1570/314, 51: 1375/633, 53: 1266/649, 54: 1991/1050, 56: 912/851,
  57: 1463/971, 58: 1145/671, 59: 1226/573, 60: 1224/514, 61: 16/9, 62: 1083/496,
  63: 1920/490, 64: 1920/886, 65: 1856/1096, 66: 1302/554, 67: 1301/451 };

function screenshots(images, layout, top, title) {
  const height = 487 - top;
  const total = images.reduce((sum, id) => sum + 1 / ratios[id], 0);
  const gap = 6;
  const w = Math.min(layout.imageW, (height - gap * (images.length - 1)) / total);
  let y = top + (height - w * total - gap * (images.length - 1)) / 2;
  return images.map(id => {
    const ext = [57, 59, 60, 66, 67].includes(id) ? "jpeg" : "png";
    const image = picture(`/seyfor/image${id}.${ext}`, layout.imageX + (layout.imageW - w) / 2, y, w, w / ratios[id], title);
    y += image.h + gap;
    return image;
  });
}

export function modulePages(topic, part) {
  const layout = frame(topic.id);
  const { x, y, w, center } = layout;
  const head = heading(topic.title, x, y, w, center ? 34 : 27, { center });
  const art = [...layout.art, head, logo(layout.darkLogo)];
  let intro;
  let top = head.y + head.h + (y > 200 ? 20 : 37);
  if (top > 395) return [{ issue: "Příliš dlouhý název modulu", elements: art }];
  const items = [];
  if (part.subtitle) items.push(paragraph(part.subtitle, { bold: true, size: 18 }));
  if (part.description) {
    const lines = wrap(part.description, 16, w, false);
    if (center && !part.subtitle && lines.length <= 3 && top + lines.length * 19.2 < 380) {
      intro = textBox(lines, x, top - 15, w, 16, { bold: false, center });
      top += intro.h + 24;
    } else items.push(paragraph(part.description));
  }
  items.push(...bullets(part.bullets));
  const pages = [];
  if (items.length || intro || !part.images?.length) {
    const groups = flow(items, { ...layout, y: top, size: center ? 18 : 16 });
    if (intro) groups[0].unshift(intro);
    for (const body of groups) pages.push({ elements: [...art, ...body] });
  }
  if (part.images?.length) {
    if (part.images.some(id => !Object.hasOwn(ratios, id))) {
      pages.push({ issue: "Neznámý obrázek ukázky", elements: art });
    } else {
      for (let i = 0; i < part.images.length; i += 2) {
        const images = screenshots(part.images.slice(i, i + 2), layout, head.y + head.h + (y > 200 ? 4 : 21), topic.title);
        pages.push({ elements: [...art, ...images], example: true });
      }
    }
  }
  return pages;
}
