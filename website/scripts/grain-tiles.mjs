// Rasterizes the page grain (body::before/::after in styles/global.css) as WebKit draws it today, per theme
// and noise density (300 cells across the tile on a 2x desktop, 600 on a phone or 1x screen), into 600 px
// tiles: each layer as is (fiber-*, speck-*), and both baked into one normal-blend tile over bare paper (veil-*).
// The site serves the 600 layers; the rest are for the trials in trials/switches.css.
// Run from website/: node scripts/grain-tiles.mjs   (needs cwebp on PATH)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright-core';

const site = fileURLToPath(new URL('..', import.meta.url));
const css = readFileSync(`${site}styles/global.css`, 'utf8');
const served = `${site}public/grain`;
const trials = `${site}trials/grain`;
for (const folder of [served, trials]) mkdirSync(folder, { recursive: true });

const SOLO = `html, body { background: transparent !important; }
	body::before, body::after { mix-blend-mode: normal !important; opacity: 1 !important; }
	html[data-solo='fiber'] body::after, html[data-solo='speck'] body::before { display: none; }`;

const bake = ({ size, paper, layers, rendered }) => {
	const load = async (src) => {
		const img = new Image();
		img.src = src;
		await img.decode();
		const c = document.createElement('canvas');
		c.width = c.height = size;
		const g = c.getContext('2d');
		g.drawImage(img, 0, 0);
		return g.getImageData(0, 0, size, size).data;
	};
	const blendFns = {
		overlay: (b, s) => (b <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)),
		'hard-light': (b, s) => (s <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)),
	};
	return (async () => {
		const P = paper.map((v) => v / 255);
		const noise = [];
		for (const layer of layers) {
			if (layer.blend !== 'normal' && !blendFns[layer.blend])
				throw new Error(`no bake for blend ${layer.blend}`);
			noise.push({ ...layer, data: await load(layer.shot) });
		}
		const shot = await load(rendered);
		const veil = new ImageData(size, size);
		const v = veil.data;
		let err = 0;
		let sumBaked = 0;
		let sumRendered = 0;
		for (let i = 0; i < v.length; i += 4) {
			// Each layer becomes the normal-blend colour and alpha that gives the same pixel over bare paper.
			let acc = [0, 0, 0];
			let accA = 0;
			let back = P.slice();
			for (const { data, blend, opacity } of noise) {
				const srcA = (data[i + 3] / 255) * opacity;
				const s = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
				let col = s;
				let a = srcA;
				if (blend !== 'normal') {
					const target = back.map((b, c) => b + srcA * (blendFns[blend](b, s[c]) - b));
					a = Math.min(
						1,
						Math.max(
							...target.map((t, c) =>
								t > back[c]
									? (t - back[c]) / (1 - back[c] || 1)
									: (back[c] - t) / (back[c] || 1),
							),
						),
					);
					col =
						a > 0
							? target.map((t, c) =>
									Math.min(1, Math.max(0, back[c] + (t - back[c]) / a)),
								)
							: [0, 0, 0];
				}
				back = back.map((b, c) => b + a * (col[c] - b));
				const outA = a + accA * (1 - a);
				acc =
					outA > 0
						? acc.map((x, c) => (col[c] * a + x * accA * (1 - a)) / outA)
						: [0, 0, 0];
				accA = outA;
			}
			for (let c = 0; c < 3; c++) {
				v[i + c] = Math.round(acc[c] * 255);
				const baked = 255 * (P[c] + accA * (acc[c] - P[c]));
				err += Math.abs(baked - shot[i + c]);
				sumBaked += baked;
				sumRendered += shot[i + c];
			}
			v[i + 3] = Math.round(accA * 255);
		}
		const c = document.createElement('canvas');
		c.width = c.height = size;
		c.getContext('2d').putImageData(veil, 0, 0);
		const n = (v.length / 4) * 3;
		return {
			png: c.toDataURL('image/png'),
			meanAbsErr: +(err / n).toFixed(2),
			meanBaked: +(sumBaked / n).toFixed(2),
			meanRendered: +(sumRendered / n).toFixed(2),
		};
	})();
};

// Every tile is 600 texels, drawn one per device pixel; WebKit upscales a coarser raster without smoothing.
const upscale = async (src) => {
	const img = new Image();
	img.src = src;
	await img.decode();
	const full = document.createElement('canvas');
	full.width = full.height = 600;
	const g = full.getContext('2d');
	g.imageSmoothingEnabled = false;
	g.drawImage(img, 0, 0, 600, 600);
	return full.toDataURL('image/png').split(',')[1];
};

const writeWebp = (name, base64) => {
	const out = name.startsWith('veil-') || name.endsWith('-300') ? trials : served;
	const png = `${out}/${name}.png`;
	writeFileSync(png, Buffer.from(base64, 'base64'));
	execFileSync('cwebp', [
		'-quiet',
		'-lossless',
		'-exact',
		'-z',
		'9',
		png,
		'-o',
		`${out}/${name}.webp`,
	]);
	rmSync(png);
	return `${out}/${name}.webp`;
};

const browser = await webkit.launch();
try {
	for (const size of [300, 600]) {
		const page = await browser.newPage({
			viewport: { width: size, height: size },
			deviceScaleFactor: 1,
		});
		await page.setContent(
			`<!doctype html><html style="--grain-tile: ${size}px"><head><style>${css}</style><style media="not all" id="solo">${SOLO}</style></head><body></body></html>`,
		);
		const dataUrl = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
		for (const theme of ['light', 'dark']) {
			await page.evaluate(
				(t) => document.documentElement.classList.toggle('dark', t === 'dark'),
				theme,
			);
			const rendered = dataUrl(await page.screenshot());
			const facts = await page.evaluate(() => {
				const root = getComputedStyle(document.documentElement);
				const c = document.createElement('canvas').getContext('2d');
				c.fillStyle = getComputedStyle(document.body).backgroundColor;
				c.fillRect(0, 0, 1, 1);
				return {
					paper: Array.from(c.getImageData(0, 0, 1, 1).data.slice(0, 3)),
					layers: ['fiber', 'speck'].map((kind) => ({
						kind,
						blend: root.getPropertyValue(`--grain-${kind}-blend`).trim(),
						opacity: Number(root.getPropertyValue(`--grain-${kind}-opacity`)),
					})),
				};
			});
			for (const layer of facts.layers) {
				await page.evaluate((k) => {
					document.documentElement.dataset.solo = k;
					document.getElementById('solo').media = 'all';
				}, layer.kind);
				layer.shot = dataUrl(await page.screenshot({ omitBackground: true }));
			}
			await page.evaluate(() => {
				delete document.documentElement.dataset.solo;
				document.getElementById('solo').media = 'not all';
			});
			const result = await page.evaluate(bake, { size, rendered, ...facts });
			const file = writeWebp(
				`veil-${theme}-${size}`,
				await page.evaluate(upscale, result.png),
			);
			for (const layer of facts.layers)
				writeWebp(
					`${layer.kind}-${theme}-${size}`,
					await page.evaluate(upscale, layer.shot),
				);
			console.log(theme, size, {
				paper: facts.paper,
				meanAbsErr: result.meanAbsErr,
				meanBaked: result.meanBaked,
				meanRendered: result.meanRendered,
				file,
			});
		}
		await page.close();
	}
} finally {
	await browser.close();
}
