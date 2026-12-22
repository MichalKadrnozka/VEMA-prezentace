import { wrap } from "./text.js";

// Seyfor Vema v1.4 slide palette is independent of the application theme.
// All geometry, including font sizes, is in points on a 960 × 540 slide.
export const ink = "#023444", green = "#89E103", purple = "#884DFF", white = "#FFFFFF";
export const picture = (src, x, y, w, h, alt = "") => ({ kind: "image", src, x, y, w, h, alt });
export const rect = (color, x, y, w, h) => ({ kind: "rect", color, x, y, w, h });
export const logo = (dark = false) => picture(dark ? "/brand/vema-logo-white.png" : "/brand/vema-logo.png", 866, 501, 67, 20.65, "Vema");

export function textBox(lines, x, y, w, size, { color = ink, bold = true, center = false, link = "", role = "body" } = {}) {
  const leading = size * 1.2;
  return { kind: "text", lines, x, y, w, h: leading * lines.length, leading, size, color, bold, center, link, role };
}

export function heading(title, x, y, w, size = 27, options = {}) {
  let lines = wrap(title, size, w);
  while (lines.length > 2 && size > 19) lines = wrap(title, --size, w);
  return textBox(lines, x, y, w, size, { color: green, role: "heading", ...options });
}

function measureRows(items, w, size) {
  return items.filter(item => item.text?.trim()).map(item => {
    const level = [-1, 0, 1, 2].includes(item.level) ? item.level : 0;
    const indent = item.inset ?? (level < 0 ? 0 : 31 + 23 * level);
    const font = item.size || (level > 0 ? size - 2 : size);
    const bold = item.bold ?? level >= 0;
    const lines = wrap(item.text.trim(), font, w - indent, bold);
    return { ...item, level, indent, size: font, bold, lines, h: lines.length * font * 1.2 };
  });
}

const gap = row => row.gap ?? (row.detail ? 7 : row.level > 0 ? 3 : 10);

// Minimize the number of columns/pages, then balance their heights. Avoid
// orphaning a parent above a sublist or cutting a paragraph if it fits whole.
function paginate(rows, height) {
  const chunks = [];
  for (const row of rows) {
    const limit = Math.max(1, Math.floor(height / (1.2 * row.size)));
    const count = Math.ceil(row.lines.length / limit);
    for (let i = 0; i < count; i++) {
      const lines = row.lines.slice(Math.floor(i * row.lines.length / count), Math.floor((i + 1) * row.lines.length / count));
      chunks.push({ ...row, lines, h: lines.length * row.size * 1.2, continued: i > 0 });
    }
  }
  const best = [];
  best[chunks.length] = { count: 0, cost: 0 };
  for (let start = chunks.length - 1; start >= 0; start--) {
    let used = 0;
    for (let j = start; j < chunks.length; j++) {
      const row = chunks[j];
      used += row.h + (start === j ? 0 : gap(row));
      if (used > height + 0.001) break;
      const next = chunks[j + 1];
      const orphan = next && (next.level > row.level || row.keepNext);
      const tail = best[j + 1];
      const count = 1 + tail.count;
      const cost = tail.cost + (height - used) ** 2 + (orphan ? 4 : next?.level > 0 ? 0.8 : 0) * height ** 2;
      if (!best[start] || count < best[start].count || (count === best[start].count && cost < best[start].cost)) {
        best[start] = { count, cost, end: j + 1 };
      }
    }
  }
  const result = [];
  for (let i = 0; i < chunks.length; i = best[i].end) result.push(chunks.slice(i, best[i].end));
  return result;
}

function drawColumn(rows, x, y, w, height, maxGap) {
  const elements = [];
  let extra = height;
  let gaps = 0;
  rows.forEach((row, i) => {
    extra -= row.h + (i ? gap(row) : 0);
    if (i && !row.detail && row.level <= 0) gaps++;
  });
  const spacing = Math.min(maxGap, extra / Math.max(gaps, 1));
  for (const [i, row] of rows.entries()) {
    if (i) y += gap(row) + (!row.detail && row.level <= 0 ? spacing : 0);
    const left = x + row.indent;
    if (row.level >= 0 && !row.continued) {
      // The stepped chevron is built from five squares in the Seyfor master.
      const unit = row.size * (row.level ? 0.15 : 0.22);
      const count = row.level ? 3 : 5;
      for (let j = 0; j < count; j++) {
        const offset = Math.min(j, count - j - 1);
        elements.push(rect(green, left - (row.level ? 16 : 30) + offset * unit, y + row.size * 0.6 + (j - count / 2) * unit, unit, unit));
      }
    }
    elements.push(textBox(row.lines, left, y, w - row.indent, row.size, row));
    y += row.h;
  }
  return elements;
}

export function flow(items, { x, y, w, bottom = 485, columns = 1, size = 16, maxGap = 47 }) {
  const height = bottom - y;
  const colWidth = (w - (columns - 1) * 42) / columns;
  const rows = measureRows(items, colWidth, size);
  let groups = paginate(rows, height);
  if (!groups.length) return [[]];
  if (groups.length > columns && size >= 16) {
    const tighter = paginate(measureRows(items, colWidth, size - 1), height);
    if (tighter.length < groups.length) groups = tighter;
  }
  // Split an otherwise half-empty page at a natural boundary. Keep each
  // feature (year/name plus explanation) together in the same column.
  if (columns === 2 && groups.length % 2 === 1) {
    const last = groups.at(-1);
    const candidates = last.flatMap((row, i) =>
      i && row.level === 0 && !row.continued && !last[i - 1].keepNext ? [i] : []);
    if (candidates.length >= 3) {
      const middle = candidates[Math.floor(candidates.length / 2)];
      groups.splice(-1, 1, last.slice(0, middle), last.slice(middle));
    }
  }
  const pages = [];
  groups.forEach((group, i) => {
    if (i % columns === 0) pages.push([]);
    pages.at(-1).push(...drawColumn(group, x + (i % columns) * (colWidth + 42), y, colWidth, height, maxGap));
  });
  return pages;
}

export const paragraph = (text, options = {}) => ({ text, level: -1, ...options });
export const bullets = list => (list || []).map(item => typeof item === "string" ? { text: item } : item);

export function listPages(title, items, options = {}) {
  const head = heading(title, 62, 45, 836, 34, { color: ink, center: true });
  const y = head.y + head.h + 46;
  if (y > 385) return [{ issue: "Příliš dlouhý nadpis", elements: [head] }];
  return flow(items, { x: 74, y, w: 812, columns: items.length >= 6 ? 2 : 1, size: 18, maxGap: 38, ...options })
    .map(body => ({ elements: [head, ...body, logo()] }));
}

// A column starts with its own heading, even when one group needs several
// columns. Keep terms and the spreadsheet link outside the module list.
export function summaryPages(sections, validity, note, url) {
  const size = 16, left = 74, width = 812, top = 122;
  const terms = [];
  if (validity || url) {
    terms.push(rect("#CBD9E3", left, 449, width, 1));
    if (validity) terms.push(textBox([`Platnost nabídky do ${validity}`], left, 463, 475, size));
    if (url) terms.push(textBox(["Kalkulace nabídky v Excelu"], validity ? 631 : left, 463, 255, size, { link: url, color: purple }));
  }
  const end = terms.length ? 428 : 484;
  const header = heading("Souhrn nabídky", left, 43, width, 32, { color: ink, center: true });
  const colWidth = sections.length > 1 ? 384 : width;
  const columns = [];
  for (const section of sections) {
    const title = textBox(wrap(section.name, size, colWidth), 0, 0, colWidth, size, { color: purple });
    const offset = title.h + 14;
    if (offset > end - top - 40) return [{ elements: [header], issue: "Příliš dlouhý název skupiny" }];
    const rows = measureRows(section.items.map(text => ({ text, bold: false, inset: 30, gap: 3 })), colWidth, size);
    for (const group of paginate(rows, end - top - offset)) {
      columns.push([title, ...drawColumn(group, 0, offset, colWidth, end - top - offset, 13)]);
    }
  }
  const pages = [];
  const page = () => {
    const elements = [header, logo(), ...terms];
    pages.push({ elements });
    return elements;
  };
  let elements, nextY = top, right = false, columnTop = top;
  for (const [i, column] of columns.entries()) {
    const height = Math.max(...column.map(e => e.y + e.h));
    // Give the first two sections aligned columns. Stack short sections
    // below the previous one when a third group would otherwise spill.
    if (!i || columns.length === 2 || columnTop + height > end) {
      right = !!i && !right && colWidth < width;
      if (!right) { elements = page(); nextY = top; }
      columnTop = top;
    }
    for (const e of column) {
      elements.push({ ...e, x: left + (right ? width - colWidth : 0) + e.x, y: columnTop + e.y });
    }
    columnTop += height + 25;
    nextY = Math.max(nextY, columnTop);
  }
  if (note) {
    const lines = wrap(note, size, width, false);
    if (!elements || nextY + lines.length * size * 1.2 > end) {
      elements = page();
      nextY = top;
    }
    const limit = Math.floor((end - top) / (size * 1.2));
    for (let i = 0; i < lines.length; i += limit) {
      if (i) elements = page();
      elements.push(textBox(lines.slice(i, i + limit), left, nextY, width, size, { bold: false }));
    }
  }
  if (!pages.length && terms.length) page();
  return pages;
}
