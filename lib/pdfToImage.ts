import * as pdfjs from 'pdfjs-dist';

import { normalizeToRenderSquare } from './normalizeImage';

const MAX_RENDER_DIMENSION = 4096;
const BASE_RENDER_SCALE = 2;

let workerConfigured = false;

const ensurePdfWorker = () => {
  if (workerConfigured || typeof window === 'undefined') {
    return;
  }

  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).href;
  workerConfigured = true;
};

export type PdfToImageResult = {
  dataUrl: string;
  pageCount: number;
};

export const pdfToImageDataUrl = async (file: File): Promise<PdfToImageResult> => {
  ensurePdfWorker();

  let pdf: pdfjs.PDFDocumentProxy | null = null;

  try {
    const data = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data });
    pdf = await loadingTask.promise;

    const pageCount = pdf.numPages;
    if (pageCount < 1) {
      throw new Error('PDF has no pages');
    }

    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const longestSide = Math.max(baseViewport.width, baseViewport.height);
    const scale = Math.min(
      BASE_RENDER_SCALE,
      MAX_RENDER_DIMENSION / Math.max(longestSide, 1)
    );
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Failed to prepare PDF render canvas');
    }

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);

    const renderTask = page.render({
      canvas,
      canvasContext: context,
      viewport,
    });

    await renderTask.promise;

    const rawDataUrl = canvas.toDataURL('image/png');
    const dataUrl = await normalizeToRenderSquare(rawDataUrl);

    return { dataUrl, pageCount };
  } catch (error) {
    if (error instanceof pdfjs.InvalidPDFException) {
      throw new Error('Invalid or corrupted PDF file');
    }

    if (error instanceof Error) {
      throw error;
    }

    throw new Error('Failed to convert PDF to image');
  } finally {
    await pdf?.destroy();
  }
};
