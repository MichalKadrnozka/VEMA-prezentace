// Arial advance widths in thousandths of an em. The browser and Node must break at the same words.
const regular = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const regularExtra = {"á": 556, "č": 500, "ď": 615, "é": 556, "ě": 556, "í": 278, "ň": 556, "ó": 556, "ř": 333, "š": 500, "ť": 375, "ú": 556, "ů": 556, "ý": 500, "ž": 500, "Á": 667, "Č": 722, "Ď": 722, "É": 667, "Ě": 667, "Í": 278, "Ň": 722, "Ó": 778, "Ř": 722, "Š": 667, "Ť": 611, "Ú": 722, "Ů": 722, "Ý": 667, "Ž": 611, "ľ": 292, "Ľ": 556, "ä": 556, "ö": 556, "ü": 556, "–": 556, "—": 1000, "„": 333, "“": 333, "”": 333, "’": 222, "…": 1000, "€": 556};
const bold = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const boldExtra = {"á": 556, "č": 556, "ď": 719, "é": 556, "ě": 556, "í": 278, "ň": 611, "ó": 611, "ř": 389, "š": 556, "ť": 479, "ú": 611, "ů": 611, "ý": 556, "ž": 500, "Á": 722, "Č": 722, "Ď": 722, "É": 667, "Ě": 667, "Í": 278, "Ň": 722, "Ó": 778, "Ř": 722, "Š": 667, "Ť": 611, "Ú": 722, "Ů": 722, "Ý": 667, "Ž": 611, "ľ": 385, "Ľ": 611, "ä": 556, "ö": 611, "ü": 611, "–": 556, "—": 1000, "„": 500, "“": 500, "”": 500, "’": 278, "…": 1000, "€": 556};

export function width(text, size, strong = true) {
  const latin = strong ? bold : regular;
  const extra = strong ? boldExtra : regularExtra;
  let total = 0;
  for (const ch of text) total += latin[ch.codePointAt(0) - 32] ?? extra[ch] ?? 1000;
  return total * size / 1000;
}

export function wrap(text, size, maxWidth, strong = true) {
  const lines = [];
  const limit = maxWidth * 0.965;
  const space = width(" ", size, strong);
  for (const paragraph of text.normalize().split(/\r?\n/)) {
    let line = "", used = 0;
    for (const word of paragraph.trim().split(/\s+/)) {
      const advance = width(word, size, strong);
      if (line && used + space + advance > limit) {
        lines.push(line);
        line = "";
        used = 0;
      }
      if (advance > limit) {
        for (const ch of word) {
          const delta = width(ch, size, strong);
          if (used + delta > limit) {
            lines.push(line);
            line = "";
            used = 0;
          }
          line += ch;
          used += delta;
        }
      } else {
        used += (line ? space : 0) + advance;
        line += (line ? " " : "") + word;
      }
    }
    lines.push(line);
  }
  return lines;
}
