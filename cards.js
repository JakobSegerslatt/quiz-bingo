// PDF units are points, with the origin at the bottom left.
const PAGE = { w: 841.89, h: 595.28 }; // A4 landscape
const MARGIN = 24;
const HEADER = 80;
const GRID = { x: MARGIN, y: MARGIN, w: PAGE.w - 2 * MARGIN, h: PAGE.h - 2 * MARGIN - HEADER };
const CELL = { w: GRID.w / 5, h: GRID.h / 5 };
const ROUND = 0.5523; // Bezier handle length for a quarter circle

const css = getComputedStyle(document.documentElement);
const rgb = (name) => css.getPropertyValue(`--${name}`).trim().slice(1).match(/../g).map((c) => (parseInt(c, 16) / 255).toFixed(3)).join(' ');
const measure = document.createElement('canvas').getContext('2d');

function widthOf(text, size) {
  measure.font = '1000px Caprasimo';
  return (measure.measureText(text).width * size) / 1000;
}

function text(string, x, y, size) {
  return `BT /F ${size} Tf ${x} ${y} Td (${string}) Tj ET`;
}

function rounded({ x, y, w, h }, r) {
  const k = r * (1 - ROUND);
  const x2 = x + w;
  const y2 = y + h;
  return `${x + r} ${y} m ${x2 - r} ${y} l ${x2 - k} ${y} ${x2} ${y + k} ${x2} ${y + r} c `
    + `${x2} ${y2 - r} l ${x2} ${y2 - k} ${x2 - k} ${y2} ${x2 - r} ${y2} c `
    + `${x + r} ${y2} l ${x + k} ${y2} ${x} ${y2 - k} ${x} ${y2 - r} c `
    + `${x} ${y + r} l ${x} ${y + k} ${x + k} ${y} ${x + r} ${y} c h`;
}

function shuffled() {
  const numbers = Array.from({ length: 25 }, (_, i) => i + 1);
  for (let i = 24; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
  }
  return numbers;
}

function drawCard() {
  const { x, y, w, h } = GRID;
  const top = y + h;
  const out = ['14.5 w'];
  ['gold', 'tangerine', 'pink', 'violet'].forEach((name, i) => {
    const r = 43 + i * 14;
    out.push(`${rgb(name)} RG ${PAGE.w - r} ${PAGE.h} m ${PAGE.w - r} ${PAGE.h - r * ROUND} ${PAGE.w - r * ROUND} ${PAGE.h - r} ${PAGE.w} ${PAGE.h - r} c S`);
  });

  out.push(`${rgb('ink')} rg ${rgb('ink')} RG 1.5 w`);
  out.push(text('Quiz bingo', x, top + 26, 46), text('Name', 290, top + 26, 16));
  out.push(`${290 + widthOf('Name', 16) + 8} ${top + 24} m ${PAGE.w - 110} ${top + 24} l S`);

  shuffled().forEach((n, i) => {
    const right = x + ((i % 5) + 1) * CELL.w;
    const low = top - (Math.floor(i / 5) + 1) * CELL.h;
    out.push(text(n, right - 9 - widthOf(n, 18), low + 10, 18));
  });
  for (let i = 1; i < 5; i++) {
    out.push(`${x + i * CELL.w} ${y} m ${x + i * CELL.w} ${top} l ${x} ${y + i * CELL.h} m ${x + w} ${y + i * CELL.h} l S`);
  }
  out.push(`3 w ${rounded(GRID, 16)} S`);
  return out.join('\n');
}

/** Joins numbered PDF objects, each a list of strings and byte arrays, into a file. */
function toPdf(objects) {
  const parts = ['%PDF-1.4\n'];
  const offsets = [];
  let length = parts[0].length;
  const add = (part) => { parts.push(part); length += part.length; };
  objects.forEach((body, i) => {
    offsets.push(length);
    [`${i + 1} 0 obj\n`, ...body, '\nendobj\n'].forEach(add);
  });
  const xref = offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  parts.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${xref}`
    + `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

/** One 1 to 25 card per player, each on its own A4 page. */
export async function cardsPdf(players) {
  const response = await fetch('fonts/caprasimo-cards.ttf');
  if (!response.ok) throw new Error(`Font: ${response.status}`);
  const font = new Uint8Array(await response.arrayBuffer());
  await document.fonts.load('20px Caprasimo');

  const pages = Array.from({ length: players }, drawCard);
  const widths = Array.from({ length: 95 }, (_, i) => Math.round(widthOf(String.fromCharCode(32 + i), 1000)));
  const pageId = (i) => 6 + i * 2;

  return toPdf([
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    [`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Resources << /Font << /F 3 0 R >> >> >>`],
    [`<< /Type /Font /Subtype /TrueType /BaseFont /Caprasimo /Encoding /WinAnsiEncoding /FirstChar 32 /LastChar 126 /Widths [${widths.join(' ')}] /FontDescriptor 4 0 R >>`],
    ['<< /Type /FontDescriptor /FontName /Caprasimo /Flags 32 /FontBBox [-200 -300 1300 1000] /ItalicAngle 0 /Ascent 950 /Descent -260 /CapHeight 700 /StemV 180 /FontFile2 5 0 R >>'],
    [`<< /Length ${font.length} /Length1 ${font.length} >>\nstream\n`, font, '\nendstream'],
    ...pages.flatMap((content, i) => [
      [`<< /Type /Page /Parent 2 0 R /Contents ${pageId(i) + 1} 0 R >>`],
      [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`],
    ]),
  ]);
}
