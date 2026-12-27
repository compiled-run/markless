import { chromium } from 'playwright-core';
const [url, theme, out, ...acts] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, colorScheme: theme as 'light' | 'dark' });
await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate((t) => { document.documentElement.classList.remove('light', 'dark'); document.documentElement.classList.add(t); }, theme);
const blocks = page.locator('.code-block');
const n = await blocks.count();
for (const act of acts) {
	const [i, label] = act.split(':');
	const b = blocks.nth(Number(i));
	await b.scrollIntoViewIfNeeded();
	await b.locator('[data-code-stage] button', { hasText: label }).first().click();
	await page.waitForTimeout(900);
}
for (let i = 0; i < n; i++) {
	const r = blocks.nth(i).locator('[data-code-result]');
	await r.scrollIntoViewIfNeeded();
	await page.waitForTimeout(150);
	await r.screenshot({ path: `${out}-${i}.png` });
}
await browser.close();
