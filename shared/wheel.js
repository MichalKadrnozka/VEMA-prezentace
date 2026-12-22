import { THEME } from "./theme.js";

const CX = 360;
const CY = 360;
const R_OUTER = 338;
const R_INNER = 176;

function polar(r, angleDeg) {
  const a = (angleDeg * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function segmentGeometry(index, count, gapDeg = 1.6) {
  const step = 360 / count;
  const start = -90 - step / 2 + index * step + gapDeg / 2;
  const end = start + step - gapDeg;
  const largeArc = end - start > 180 ? 1 : 0;
  const [x1, y1] = polar(R_OUTER, start);
  const [x2, y2] = polar(R_OUTER, end);
  const [x3, y3] = polar(R_INNER, end);
  const [x4, y4] = polar(R_INNER, start);
  const d = [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${R_OUTER} ${R_OUTER} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    `A ${R_INNER} ${R_INNER} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
    "Z",
  ].join(" ");

  const mid = (start + end) / 2;
  const labelRadius = (R_INNER + R_OUTER) / 2;
  const [lx, ly] = polar(labelRadius, mid);
  return { d, mid, start, end, labelX: lx, labelY: ly };
}

function estimateTextWidth(text, fontSize) {
  const narrow = new Set("ilíjI|!.,:;'");
  const wide = new Set("mwMW@%&");
  return [...text].reduce((width, char) => {
    if (/\s/.test(char)) return width + fontSize * 0.3;
    if (narrow.has(char)) return width + fontSize * 0.3;
    if (wide.has(char)) return width + fontSize * 0.82;
    if (/[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/.test(char)) return width + fontSize * 0.66;
    return width + fontSize * 0.54;
  }, 0);
}

function splitLabel(text, fontSize, maxWidth, { breakLongWords = true } = {}) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [""];

  const partitions = (remaining, linesLeft, output = []) => {
    if (linesLeft === 1) {
      const line = remaining.join(" ");
      return [[...output, line]];
    }
    const results = [];
    for (let count = 1; count <= remaining.length - (linesLeft - 1); count++) {
      results.push(...partitions(
        remaining.slice(count),
        linesLeft - 1,
        [...output, remaining.slice(0, count).join(" ")],
      ));
    }
    return results;
  };

  const maxLines = Math.min(4, words.length);
  for (let lineCount = 1; lineCount <= maxLines; lineCount++) {
    const options = partitions(words, lineCount);
    const fitting = options.filter((lines) => lines.every((line) => estimateTextWidth(line, fontSize) <= maxWidth));
    if (fitting.length) {
      fitting.sort((a, b) => {
        const widthsA = a.map((line) => estimateTextWidth(line, fontSize));
        const widthsB = b.map((line) => estimateTextWidth(line, fontSize));
        const balanceA = Math.max(...widthsA) - Math.min(...widthsA);
        const balanceB = Math.max(...widthsB) - Math.min(...widthsB);
        return balanceA - balanceB;
      });
      return fitting[0];
    }
  }

  if (!breakLongWords) return [];

  // Keep even unusually long, unbroken category names inside the wedge.
  const lines = [];
  let line = "";
  for (const word of words) {
    if (estimateTextWidth(word, fontSize) <= maxWidth) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && estimateTextWidth(candidate, fontSize) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
      continue;
    }
    if (line) lines.push(line);
    const chars = [...word];
    line = "";
    for (const char of chars) {
      if (line && estimateTextWidth(`${line}${char}`, fontSize) > maxWidth) {
        lines.push(line);
        line = char;
      } else {
        line += char;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

function safeLabelWidth({ mid, segmentStep, lineCount, fontSize, labelRadius }) {
  const radians = (mid * Math.PI) / 180;
  const radialInset = 18;
  const radialClearance = Math.min(labelRadius - R_INNER, R_OUTER - labelRadius) - radialInset;
  const halfSegment = (segmentStep - 1.6) / 2;
  const angularClearance = labelRadius * Math.sin(Math.max(0, halfSegment - 4) * Math.PI / 180);
  const blockHeight = fontSize * 1.1 * lineCount + fontSize * 0.65 + 16;
  const halfHeight = blockHeight / 2;
  const radialProjection = halfHeight * Math.abs(Math.sin(radians));
  const angularProjection = halfHeight * Math.abs(Math.cos(radians));
  const radialAxis = Math.abs(Math.cos(radians));
  const tangentAxis = Math.abs(Math.sin(radians));
  const radialHalfWidth = radialAxis > 0.001
    ? (radialClearance - radialProjection) / radialAxis
    : Infinity;
  const angularHalfWidth = tangentAxis > 0.001
    ? (angularClearance - angularProjection) / tangentAxis
    : Infinity;
  return Math.max(0, 2 * Math.min(radialHalfWidth, angularHalfWidth));
}

function fitCategoryLabel(label, { mid, segmentStep, baseFontSize, labelRadius }) {
  const words = String(label).trim().split(/\s+/).filter(Boolean);
  const maxLines = Math.max(1, Math.min(4, words.length));
  const minFontSize = baseFontSize * 0.3;

  for (let fontSize = baseFontSize; fontSize >= minFontSize; fontSize -= 0.25) {
    for (let lineCount = 1; lineCount <= maxLines; lineCount++) {
      const maxWidth = safeLabelWidth({
        mid,
        segmentStep,
        lineCount,
        fontSize,
        labelRadius,
      });
      const lines = splitLabel(label, fontSize, maxWidth, { breakLongWords: false });
      if (lines.length && lines.length <= lineCount && lines.every((line) => estimateTextWidth(line, fontSize) <= maxWidth)) {
        return { fontSize, lines };
      }
    }
  }

  const fontSize = minFontSize;
  const maxWidth = safeLabelWidth({
    mid,
    segmentStep,
    lineCount: maxLines,
    fontSize,
    labelRadius,
  });
  return { fontSize, lines: splitLabel(label, fontSize, maxWidth) };
}

export function categoryCounts(categories, topics, selectedIds = []) {
  const selected = new Set(selectedIds);
  return categories.map((category) => {
    const items = topics.filter((t) => t.categoryId === category.id);
    return {
      ...category,
      total: items.length,
      selected: items.filter((t) => selected.has(t.id)).length,
      itemIds: items.map((t) => t.id),
    };
  });
}

/**
 * Vykreslí kolo oblastí Vema. Segment = kategorie modulů, barva = kategorie.
 * Stejné SVG používá náhled, PPTX (přes rasterizaci) i video.
 *
 * @param {{
 *   categories?: any[],
 *   topics?: any[],
 *   selectedIds?: string[],
 *   currentCategoryId?: string|null,
 *   size?: number,
 *   fontScale?: number,
 *   interactive?: boolean,
 *   centerTitle?: string,
 *   ariaLabel?: string
 * }} [options]
 */
export function categoryWheelSVG(options = {}) {
  const {
    categories = [],
    topics = [],
    selectedIds = [],
    currentCategoryId = null,
    size = 720,
    fontScale = 1,
    interactive = false,
    centerTitle = "Vema",
    ariaLabel = "Kolo oblastí Vema",
  } = options;

  const stats = categoryCounts(categories, topics, selectedIds);
  const selectedModules = stats.reduce((sum, c) => sum + c.selected, 0);
  const totalModules = stats.reduce((sum, c) => sum + c.total, 0);
  const focusMode = Boolean(currentCategoryId);
  const count = Math.max(stats.length, 1);
  const segmentStep = 360 / count;
  const labelRadius = (R_INNER + R_OUTER) / 2;
  const labelLayouts = stats.map((cat, index) => {
    const geo = segmentGeometry(index, count);
    return fitCategoryLabel(cat.wheelLabel || cat.name, {
      mid: geo.mid,
      segmentStep,
      baseFontSize: 34 * fontScale,
      labelRadius,
    });
  });
  const wheelLabelCeiling = labelLayouts.reduce(
    (smallest, layout) => Math.min(smallest, layout.fontSize),
    34 * fontScale,
  ) * 1.25;

  const segs = stats
    .map((cat, index) => {
      const geo = segmentGeometry(index, count);
      const isCurrent = focusMode && cat.id === currentCategoryId;
      const isSelected = cat.selected > 0;
      const isFull = cat.total > 0 && cat.selected === cat.total;

      let fill = "#E7EEF7";
      let textColor = "#52657A";
      let countColor = "#899BAB";
      let weight = 600;
      if (isCurrent) {
        fill = cat.color;
        textColor = "#FFFFFF";
        countColor = "#EAF4FF";
        weight = 700;
      } else if (focusMode) {
        fill = isSelected ? "#DCE8F7" : "#EEF3F9";
        textColor = isSelected ? "#2C5A93" : "#8296A8";
        countColor = isSelected ? "#5C7FA6" : "#96A8B8";
        weight = isSelected ? 650 : 550;
      } else if (isSelected) {
        fill = cat.color;
        textColor = "#FFFFFF";
        countColor = "#EAF4FF";
        weight = 700;
      }

      const label = cat.wheelLabel || cat.name;
      const fittedLabel = labelLayouts[index];
      const labelFontSize = Math.min(fittedLabel.fontSize, wheelLabelCeiling);
      const countFontSize = Math.max(15 * fontScale, labelFontSize * 0.6);
      const annulusHeight = R_OUTER - R_INNER;
      const { lines } = fittedLabel;
      const maxTextHeight = annulusHeight * 0.86 - countFontSize - 14;
      const adjustedFontSize = Math.min(labelFontSize, maxTextHeight / (lines.length * 1.1));
      const adjustedLineHeight = adjustedFontSize * 1.1;
      const lineSpan = (lines.length - 1) * adjustedLineHeight;
      const startY = -(lineSpan / 2) - 7;

      const text = lines
        .map(
          (line, i) =>
            `<tspan x="0" dy="${i === 0 ? startY : adjustedLineHeight}">${esc(line)}</tspan>`,
        )
        .join("");

      const countLabel = `${cat.selected} / ${cat.total}`;
      const hit = interactive ? "wheel-hit" : "";

      return `
        <g class="wheel-seg ${hit}" ${interactive ? `data-category-id="${esc(cat.id)}" role="button" tabindex="0"` : ""} aria-label="${esc(cat.name)}">
          <path d="${geo.d}" fill="${fill}" stroke="#FFFFFF" stroke-width="2" />
          <text transform="translate(${geo.labelX.toFixed(2)} ${geo.labelY.toFixed(2)})"
                text-anchor="middle" dominant-baseline="middle"
                font-family="Arial, Liberation Sans, sans-serif" font-size="${adjustedFontSize}"
                font-weight="${weight}" fill="${textColor}"
                style="pointer-events:none;user-select:none">${text}</text>
          <text x="${geo.labelX.toFixed(2)}" y="${(geo.labelY + lineSpan / 2 + adjustedLineHeight / 2 + countFontSize / 2 + 4).toFixed(2)}"
                text-anchor="middle" font-family="Arial, Liberation Sans, sans-serif"
                font-size="${countFontSize}" font-weight="600" fill="${countColor}"
                style="pointer-events:none;user-select:none">${esc(countLabel)}</text>
        </g>`;
    })
    .join("");

  const subtitle = `${selectedModules} z ${totalModules} modulů`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 720" width="${size}" height="${size}" role="img" aria-label="${esc(ariaLabel)}" class="vema-wheel">
    <style>
      .vema-wheel .wheel-hit { cursor: pointer; }
      .vema-wheel .wheel-hit:hover path { filter: brightness(1.05); }
      .vema-wheel .wheel-hit:focus { outline: none; }
      .vema-wheel .wheel-hit:focus path { stroke: ${THEME.accent}; stroke-width: 5; }
    </style>
    <circle cx="${CX}" cy="${CY}" r="${R_OUTER + 4}" fill="#FFFFFF" opacity="0.55" />
    <g>${segs}</g>
    <circle cx="${CX}" cy="${CY}" r="${R_INNER - 4}" fill="#FFFFFF" stroke="#E3EBF4" stroke-width="1.5" />
    <text x="${CX}" y="${CY - 12}" text-anchor="middle" font-family="Arial, Liberation Sans, sans-serif" font-size="${40 * fontScale}" font-weight="700" fill="${THEME.navy}">${esc(centerTitle)}</text>
    <text x="${CX}" y="${CY + 32}" text-anchor="middle" font-family="Arial, Liberation Sans, sans-serif" font-size="${22 * fontScale}" fill="${THEME.muted}">${esc(subtitle)}</text>
  </svg>`;
}
