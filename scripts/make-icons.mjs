// Draws the icons: a prompt, > in the keyword blue and _ in the yellow, on the dark theme's panel colour (public/favicon.svg and the PNGs beside it).
// The shapes are lines, not text, so no font is needed. Run `node scripts/make-icons.mjs` after changing the colours or the shape.
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BLUE = '#6aaae0';
const YELLOW = '#E3BE3A';
const PANEL = '#1e1e1e';

const mark = (width) => `<polyline points='24,30 47,50 24,70' fill='none' stroke='${BLUE}' stroke-width='${width}' stroke-linecap='round' stroke-linejoin='round'/><line x1='55' y1='72' x2='79' y2='72' stroke='${YELLOW}' stroke-width='${width}' stroke-linecap='round'/>`;
const svg = (round) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='${round ? 20 : 0}' fill='${PANEL}'/>${mark(10)}</svg>`;

writeFileSync('public/favicon.svg', svg(true) + '\n');

const browser = await chromium.launch();
const page = await browser.newPage();
const png = async (file, size, round) => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:transparent">${svg(round).replace('<svg ', `<svg width='${size}' height='${size}' `)}</body>`);
  await page.screenshot({ path: `public/${file}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
};
await png('favicon-16x16.png', 16, true);
await png('favicon-32x32.png', 32, true);
await png('apple-touch-icon.png', 180, false); // (the phone rounds it itself)
await png('android-chrome-192x192.png', 192, false);
await png('android-chrome-512x512.png', 512, false);
await browser.close();
