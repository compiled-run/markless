// Captures each showcase card's screenshot from the app's preview deployment, at 1280 by 800, saved as an 800 by 500 WebP.
// Run: node --experimental-strip-types scripts/showcase-shots.ts [slug=url ...]
// A slug=url argument captures an app that has no preview link yet from the deployment named.
import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { showcaseApps } from '../components/docs/showcase/apps.data.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const named = new Map(process.argv.slice(2).map((arg) => arg.split(/=(.*)/s).slice(0, 2) as [string, string]));

const browser = await chromium.launch({ headless: true });
try {
	const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
	for (const app of showcaseApps) {
		const url = named.get(app.slug) ?? app.links.preview;
		if (!url) {
			console.log(`showcase-shots: ${app.slug} has no preview link; pass ${app.slug}=<url> to capture it`);
			continue;
		}
		const response = await page.goto(url, { waitUntil: 'networkidle' });
		if (!response?.ok()) throw new Error(`showcase-shots: ${url} answered ${response?.status()}`);
		await page.evaluate(() => document.fonts.ready);
		const png = (await page.screenshot({ type: 'png' })).toString('base64');
		const webp = await page.evaluate(async (data) => {
			const image = new Image();
			image.src = `data:image/png;base64,${data}`;
			await image.decode();
			const canvas = document.createElement('canvas');
			canvas.width = 800;
			canvas.height = 500;
			canvas.getContext('2d')!.drawImage(image, 0, 0, 800, 500);
			return canvas.toDataURL('image/webp', 0.8).split(',')[1]!;
		}, png);
		const out = resolve(root, 'public', app.shot.slice(1));
		await writeFile(out, Buffer.from(webp, 'base64'));
		console.log(`showcase-shots: ${app.slug} from ${url} -> ${out}`);
	}
} finally {
	await browser.close();
}
