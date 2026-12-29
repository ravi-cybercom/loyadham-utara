// A list as a PDF file to send to someone. Each page is drawn by the browser and put in the file as
// a picture, because that is what sets Gujarati letters right without a large library.
import { today } from '../../shared/dates';
import { t } from '../i18n';
import type { Sheet } from './excel';

export interface PdfList {
  title: string; under: string; /** what the list holds, a line each */ lines: string[];
  sheet: Sheet; /** where something new starts, such as a family: its first cell is bold and a line is drawn above */ starts?: boolean[];
}

// A4 on its side, in points, and how many dots each point gets
const [WIDTH, HEIGHT, MARGIN, SHARP] = [842, 595, 30, 2.2];
const [SIZE, LINE, PAD, MAX_LINES] = [8.5, 11.5, 4, 4];

const show = (v: Sheet['rows'][number][number]) => (v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10).split('-').reverse().join('/') : String(v));

/** Breaks a text into lines that fit, inside a word only when the word alone is too long. */
function wrap(c: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (const word of part.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (c.measureText(next).width <= width) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const letter of word) {
        if (line && c.measureText(line + letter).width > width) { lines.push(line); line = ''; }
        line += letter;
      }
    }
    lines.push(line);
  }
  return lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES - 1), `${lines[MAX_LINES - 1]}…`] : lines;
}

const picture = (canvas: HTMLCanvasElement) => new Promise<Uint8Array>((done, fail) => {
  canvas.toBlob(async b => { if (b) done(new Uint8Array(await b.arrayBuffer())); else fail(new Error('The PDF couldn’t be made')); }, 'image/jpeg', 0.9);
});

/** The file itself: one picture on each page */
export function pdfFile(pages: Uint8Array[], width: number, height: number): Blob {
  const parts: BlobPart[] = [];
  const at: number[] = [];
  let size = 0;
  const add = (x: string | Uint8Array) => { const bytes = typeof x === 'string' ? new TextEncoder().encode(x) : x; parts.push(bytes as Uint8Array<ArrayBuffer>); size += bytes.length; };
  const object = (n: number, body: () => void) => { at[n] = size; add(`${n} 0 obj\n`); body(); add('\nendobj\n'); };
  add('%PDF-1.4\n');
  object(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  object(2, () => add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
  pages.forEach((jpeg, i) => {
    const [page, draw, image] = [3 + i * 3, 4 + i * 3, 5 + i * 3];
    const stream = `q ${WIDTH} 0 0 ${HEIGHT} 0 0 cm /I Do Q`;
    object(page, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Contents ${draw} 0 R /Resources << /XObject << /I ${image} 0 R >> >> >>`));
    object(draw, () => add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`));
    object(image, () => {
      add(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
      add(jpeg);
      add('\nendstream');
    });
  });
  const start = size;
  add(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function savePdf(file: string, { title, under, lines, sheet, starts }: PdfList) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(WIDTH * SHARP);
  canvas.height = Math.round(HEIGHT * SHARP);
  const c = canvas.getContext('2d')!;
  const family = getComputedStyle(document.body).fontFamily;
  const font = (size: number, weight = 400) => { c.font = `${weight} ${size}px ${family}`; };
  // Letters that no page has shown yet load only when they are asked for
  await Promise.all([400, 600, 700].map(w => document.fonts.load(`${w} 10px ${family}`, `Aa લોયાધામ ${title}`)));
  const clear = () => {
    c.setTransform(SHARP, 0, 0, SHARP, 0, 0);
    c.fillStyle = '#fff';
    c.fillRect(0, 0, WIDTH, HEIGHT);
    c.fillStyle = '#1d1d1f';
    c.textBaseline = 'top';
  };
  clear();

  const inner = WIDTH - 2 * MARGIN;
  const all = sheet.widths.reduce((a, b) => a + b, 0);
  const widths = sheet.widths.map(w => (w / all) * inner);
  const weight = (start: boolean | undefined, column: number) => (start && !column ? 700 : 400);
  const rows = sheet.rows.map((row, i) => {
    const cells = row.map((v, k) => { font(SIZE, weight(starts?.[i], k)); return wrap(c, show(v), widths[k] - 2 * PAD); });
    return { cells, start: starts?.[i] ?? false, height: Math.max(...cells.map(x => x.length)) * LINE + 2 * PAD };
  });
  const HEAD = LINE + 2 * PAD;
  const top = MARGIN + 24 + 14 + lines.length * 13 + 8;
  const bottom = HEIGHT - MARGIN - 14;

  // Which rows go on which page, so that each page can say how many there are
  const pages: (typeof rows)[] = [[]];
  let y = top + HEAD;
  for (const row of rows) {
    if (y + row.height > bottom && pages[pages.length - 1].length) { pages.push([]); y = MARGIN + HEAD; }
    pages[pages.length - 1].push(row);
    y += row.height;
  }

  const made = `${t('Made on')} ${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' })}`;
  const pictures: Uint8Array[] = [];
  for (const [i, page] of pages.entries()) {
    clear();
    y = MARGIN;
    if (!i) {
      font(18, 700);
      c.fillText(title, MARGIN, y);
      font(10);
      c.fillStyle = '#5c5c61';
      c.fillText(under, MARGIN, y + 24);
      c.fillStyle = '#1d1d1f';
      font(10, 600);
      lines.forEach((line, n) => c.fillText(line, MARGIN, y + 38 + n * 13, inner));
      y = top;
    }
    c.fillStyle = '#f1ece8';
    c.fillRect(MARGIN, y, inner, HEAD);
    c.fillStyle = '#1d1d1f';
    font(SIZE, 700);
    let x = MARGIN;
    sheet.headings.forEach((h, k) => { c.fillText(h, x + PAD, y + PAD + 1, widths[k] - 2 * PAD); x += widths[k]; });
    y += HEAD;
    for (const row of page) {
      c.fillStyle = row.start || !starts ? '#b9b9bf' : '#e6e6ea';
      c.fillRect(MARGIN, y, inner, 0.6);
      c.fillStyle = '#1d1d1f';
      x = MARGIN;
      row.cells.forEach((cell, k) => { font(SIZE, weight(row.start, k)); cell.forEach((line, n) => c.fillText(line, x + PAD, y + PAD + 1 + n * LINE)); x += widths[k]; });
      y += row.height;
    }
    c.fillStyle = '#5c5c61';
    font(8);
    c.fillText(made, MARGIN, HEIGHT - MARGIN - 4);
    c.textAlign = 'right';
    c.fillText(`${i + 1} / ${pages.length}`, WIDTH - MARGIN, HEIGHT - MARGIN - 4);
    c.textAlign = 'left';
    pictures.push(await picture(canvas));
  }

  const link = document.createElement('a');
  link.href = URL.createObjectURL(pdfFile(pictures, canvas.width, canvas.height));
  link.download = `${file.replace(/[\\/:*?"<>|]+/g, ' ').trim()}, ${today()}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
