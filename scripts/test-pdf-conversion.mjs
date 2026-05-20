/**
 * PDF conversion regression checks.
 *
 * Usage:
 *   node scripts/test-pdf-conversion.mjs
 *
 * With dev server running (full browser pipeline):
 *   FPLAN_DEV_URL=http://localhost:5173 node scripts/test-pdf-conversion.mjs
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const pdfPath = path.join(repoRoot, 'public/images/dcms-plan.pdf');

const TRIM_THRESHOLD = 251;

/** Mirrors lib/normalizeImage.ts findContentBounds for node-side unit checks. */
const findContentBounds = (data, width, height, threshold = TRIM_THRESHOLD) => {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];

      if (a < 16 || (r >= threshold && g >= threshold && b >= threshold)) {
        continue;
      }

      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  return { minX, minY, maxX, maxY };
};

const getPngDimensions = (buffer) => {
  const sig = buffer.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') {
    throw new Error('Not a PNG file');
  }
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
};

const dataUrlToBuffer = (dataUrl) => {
  const base64 = dataUrl.split(',')[1];
  if (!base64) {
    throw new Error('Invalid data URL');
  }
  return Buffer.from(base64, 'base64');
};

const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};

const testFindContentBounds = () => {
  const w = 100;
  const h = 80;
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  data[3] = 255;

  // Dark rectangle in the center
  for (let y = 30; y < 50; y += 1) {
    for (let x = 40; x < 60; x += 1) {
      const i = (y * w + x) * 4;
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }

  const bounds = findContentBounds(data, w, h);
  assert(bounds !== null, 'Expected content bounds on synthetic image');
  assert(bounds.minX === 40, `Expected minX 40, got ${bounds.minX}`);
  assert(bounds.maxX === 59, `Expected maxX 59, got ${bounds.maxX}`);
  console.log('✓ findContentBounds unit test');
};

const testPdfMetadata = async () => {
  const pdfBytes = readFileSync(pdfPath);
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(pdfBytes),
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
  }).promise;

  assert(pdf.numPages === 10, `Expected 10 pages, got ${pdf.numPages}`);

  const page = await pdf.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  assert(
    Math.round(vp.width) === 2592 && Math.round(vp.height) === 1728,
    `Unexpected page 1 size: ${vp.width}x${vp.height}`
  );

  await pdf.destroy();
  console.log('✓ dcms-plan.pdf metadata (10 pages, page 1 size)');
};

const testBrowserPipeline = async (devUrl) => {
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.log(
      '↷ Skipping browser pipeline test (install playwright for full integration)'
    );
    return;
  }

  const pdfBytes = readFileSync(pdfPath);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    await page.goto(devUrl, { waitUntil: 'networkidle', timeout: 30_000 });

    const result = await page.evaluate(async (bytes) => {
      const { pdfToImageDataUrl } = await import('/lib/pdfToImage.ts');
      const { imageHasContent } = await import('/lib/normalizeImage.ts');
      const file = new File([new Uint8Array(bytes)], 'dcms-plan.pdf', {
        type: 'application/pdf',
      });
      const converted = await pdfToImageDataUrl(file);
      const hasContent = await imageHasContent(converted.dataUrl);
      return {
        pageCount: converted.pageCount,
        dataUrl: converted.dataUrl,
        hasContent,
      };
    }, Array.from(pdfBytes));

    assert(result.pageCount === 10, `Expected 10 pages, got ${result.pageCount}`);
    assert(
      result.dataUrl.startsWith('data:image/png;base64,'),
      'Expected PNG data URL from PDF conversion'
    );

    const { width, height } = getPngDimensions(dataUrlToBuffer(result.dataUrl));
    assert(width === 1024 && height === 1024, `Expected 1024×1024, got ${width}×${height}`);
    assert(result.hasContent, 'Converted PDF image appears blank');

    console.log('✓ browser PDF → 1024 PNG pipeline');
  } finally {
    await browser.close();
  }
};

await testFindContentBounds();
await testPdfMetadata();

const devUrl = process.env.FPLAN_DEV_URL;
if (devUrl) {
  await testBrowserPipeline(devUrl);
} else {
  console.log(
    '↷ Set FPLAN_DEV_URL=http://localhost:5173 to run full browser pipeline test'
  );
}

console.log('PDF conversion tests passed');
