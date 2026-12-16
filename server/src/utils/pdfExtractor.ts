import { AppError } from '../middleware/errorHandler.js';

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_EXTRACTED_CHARS = 30000;
const MAX_PAGES = 40;

export interface ExtractedPdfResult {
  text: string;
  pageCount: number;
  truncated: boolean;
}

export function validatePdfBuffer(buffer: Buffer, mimetype?: string): void {
  if (!buffer || buffer.length === 0) {
    throw new AppError('File PDF kosong.', 400, 'EMPTY_PDF');
  }
  if (buffer.length > MAX_PDF_BYTES) {
    throw new AppError('Ukuran file PDF maksimal 10 MB.', 413, 'FILE_TOO_LARGE');
  }
  if (mimetype && mimetype !== 'application/pdf' && mimetype !== 'application/x-pdf') {
    throw new AppError('Hanya file bertipe PDF (.pdf) yang diperbolehkan.', 400, 'INVALID_FILE_TYPE');
  }
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw new AppError(
      'File yang diunggah bukan dokumen PDF yang valid.',
      400,
      'INVALID_PDF_HEADER'
    );
  }
}

export async function extractTextFromPdfBuffer(
  buffer: Buffer,
  mimetype?: string
): Promise<ExtractedPdfResult> {
  validatePdfBuffer(buffer, mimetype);

  // Import PDF.js legacy ESM build for Node.js
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');

  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data: uint8,
    useWorkerFetch: false,
    isEvalSupported: false,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const pagesToRead = Math.min(totalPages, MAX_PAGES);

  let collected = '';
  let truncated = totalPages > MAX_PAGES;

  for (let pageNum = 1; pageNum <= pagesToRead; pageNum += 1) {
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (pageText) {
      collected += (collected ? '\n\n' : '') + `[Halaman ${pageNum}]\n${pageText}`;
    }

    if (collected.length >= MAX_EXTRACTED_CHARS) {
      collected = collected.slice(0, MAX_EXTRACTED_CHARS);
      truncated = true;
      break;
    }
  }

  await pdfDoc.destroy();

  const cleanText = collected.trim();
  if (cleanText.length < 30) {
    throw new AppError(
      'Teks tidak dapat diekstrak dari PDF (kemungkinan PDF berupa hasil scan gambar). Silakan salin teks materinya secara langsung.',
      400,
      'PDF_NO_TEXT'
    );
  }

  return {
    text: cleanText,
    pageCount: totalPages,
    truncated,
  };
}
