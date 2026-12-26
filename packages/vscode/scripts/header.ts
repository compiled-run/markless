// Draws the picture at the top of the README: node scripts/header.ts <Inter as woff2>
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const font = readFileSync(process.argv[2]!).toString('base64');
const browser = await chromium.launch(
	process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const page = await browser.newPage({ viewport: { width: 1200, height: 320 } });
await page.setContent(`<style>
	@font-face { font-family: Inter; font-weight: 100 900; src: url(data:font/woff2;base64,${font}); }
	* { margin: 0; }
	body { height: 320px; display: grid; place-content: center; justify-items: center; gap: 20px; background: #6f5fb8; color: #fff; font-family: Inter; }
	h1 { font-size: 120px; line-height: 1; letter-spacing: -0.02em; }
	p { font-size: 32px; font-weight: 500; }
</style><h1>TSUI</h1><p>TypeScript with user interface elements</p>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'images/header-violet.png' });
await browser.close();
