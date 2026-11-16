// Convierte el HTML del documento en PDF (A4, con numeración de páginas) usando Chromium.
import { chromium } from '../../Sprache/node_modules/@playwright/test/index.mjs';

const [, , input, output] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`file://${input}`, { waitUntil: 'load' });
await page.evaluate(() => Promise.all([...document.images].map((image) => (image.complete ? null : new Promise((resolve) => { image.onload = image.onerror = resolve; })))));
await page.pdf({
  path: output,
  format: 'A4',
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<span></span>',
  footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#6b7280;font-family:Arial,sans-serif;">Sprache · Proyecto final · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  margin: { top: '17mm', bottom: '19mm', left: '15mm', right: '15mm' },
});
await browser.close();
