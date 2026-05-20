import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pdfPath = path.resolve(__dirname, 'public/images/dcms-plan.pdf');
const pdfBytes = readFileSync(pdfPath);

const browser = await chromium.launch();
const page = await browser.newPage();

await page.goto('http://localhost:5173/');

const result = await page.evaluate(async (bytes) => {
  const { pdfToImageDataUrl } = await import('/lib/pdfToImage.ts');
  const file = new File([new Uint8Array(bytes)], 'dcms-plan.pdf', {
    type: 'application/pdf',
  });
  return pdfToImageDataUrl(file);
}, Array.from(pdfBytes));

console.log('PDF conversion result:', {
  pageCount: result.pageCount,
  dataUrlPrefix: result.dataUrl.slice(0, 40),
  dataUrlLength: result.dataUrl.length,
});

if (!result.dataUrl.startsWith('data:image/png;base64,')) {
  throw new Error('Expected PNG data URL from PDF conversion');
}

if (result.pageCount < 1) {
  throw new Error('Expected at least one page in PDF');
}

await browser.close();
console.log('PDF conversion test passed');
