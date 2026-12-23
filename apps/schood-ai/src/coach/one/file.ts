// Reads a PDF or a text file on the learner's own device. Only the text leaves it.

export class NoText extends Error {}
const MAX_FILE = 40 * 1024 * 1024;

export async function readFile(file: File, max: number): Promise<{ text: string; cut: boolean }> {
  if (file.size > MAX_FILE) throw new Error('too_big');
  const text = (/\.pdf$/i.test(file.name) || file.type === 'application/pdf' ? await readPdf(file, max) : await file.text()).replaceAll('\u0000', '').trim();
  // A page or two of stray marks is a scan, not a text.
  if (text.replace(/\s+/g, '').length < 40) throw new NoText();
  return { text: text.slice(0, max), cut: text.length > max };
}

async function readPdf(file: File, max: number): Promise<string> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    let text = '';
    // One page past the limit is enough to know that the file is longer.
    for (let n = 1; n <= doc.numPages && text.length <= max; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      text += `${content.items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '')).join('').replace(/[ \t]+/g, ' ').trim()}\n\n`;
    }
    return text;
  } finally {
    // pdf.js 6: the loading task frees the document and its worker.
    await task.destroy();
  }
}
