// Builds the Shared page's separate-apps demos: each app its own Markless build with its own package name, put on one host page the way spec 03 composes separately built apps.
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBuilder } from 'vite';
import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { importMapScript, marklessImportMapPath } from '../../packages/bundler/src/rolldown.ts';
import { startBuiltServer } from '../../scripts/test-utils/built-server.ts';
import { TWO_APPS_FOLD_HOST, TWO_APPS_HOST, TWO_APPS_PAD_HOST, TWO_APPS_SNAP_HOST } from '../components/demos/build/two-apps-host.ts';
import { INK_PALETTE } from '../components/docs/code/ink-paths.ts';
import { asset } from '../site-base.ts';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(site, '..');

type App = { readonly name: string; readonly label: string };
type Page = { readonly head: string; readonly container: string };

/** Two apps that share one package, the host page they land on, and where it is written. */
type Pair = {
	readonly id: string;
	readonly sources: string;
	readonly host: string;
	readonly shared: { readonly dir: string; readonly name: string };
	readonly apps: readonly [App, App];
	readonly title: string;
	readonly head: string;
	readonly style: string;
	readonly body: (pages: readonly Page[]) => string;
};

type ImportMap = { readonly imports: Record<string, string> };
type Built = { readonly publicDir: string; readonly importMap: ImportMap; readonly html: string };

async function link(from: string, to: string) {
	await mkdir(dirname(to), { recursive: true });
	await symlink(from, to, 'dir');
}

async function build(pair: Pair, scratch: string, name: string): Promise<Built> {
	const root = join(scratch, name);
	await cp(join(pair.sources, name), root, { recursive: true });
	for (const pkg of ['core', 'router']) await link(join(repo, 'packages', pkg), join(root, 'node_modules/@markless', pkg));
	await link(join(repo, 'packages/router/node_modules/nitro'), join(root, 'node_modules/nitro'));
	await link(join(scratch, pair.shared.dir), join(root, 'node_modules', pair.shared.name));
	const builder = await createBuilder({
		root,
		base: pair.host,
		logLevel: 'warn',
		configFile: false,
		plugins: [markless(), router()],
	} as Parameters<typeof createBuilder>[0]);
	await builder.buildApp();
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	try {
		const publicDir = join(root, '.output/public');
		const importMap = JSON.parse(await readFile(marklessImportMapPath(publicDir), 'utf8')) as ImportMap;
		const response = await fetch(`${server.origin}/`);
		if (!response.ok) throw new Error(`${name}: its page answered ${response.status}`);
		const html = await response.text();
		return { publicDir, importMap, html: html.replace(importMapScript(importMap), '') };
	} finally {
		await server.close();
	}
}

// What a host does with an app's page: keep its head, and move its body's attributes and content onto an element of its own.
function split(html: string) {
	const headAt = html.indexOf('<head>') + '<head>'.length;
	const bodyAt = html.indexOf('<body');
	const bodyOpenEnd = html.indexOf('>', bodyAt);
	return {
		head: html.slice(headAt, html.indexOf('</head>')),
		container: `<div${html.slice(bodyAt + '<body'.length, bodyOpenEnd)}>${html.slice(bodyOpenEnd + 1, html.lastIndexOf('</body>'))}</div>`,
	};
}

// The host wears the docs page's stylesheets, fonts and light or dark, as a playground's result frame does.
const LOOK = `(() => {
	let doc;
	try { doc = parent.document; } catch { return; }
	if (doc === document) return;
	for (const link of doc.querySelectorAll('link[rel="stylesheet"]')) {
		const own = document.createElement('link');
		own.rel = 'stylesheet';
		own.href = link.href;
		document.head.append(own);
	}
	for (const face of JSON.parse(doc.querySelector('script[data-fonts]')?.dataset.fonts ?? '[]'))
		document.fonts.add(new FontFace(face.family, face.source, face.descriptors));
	// The drawings always take the fixed palette of the page's theme: an image's own prefers-color-scheme is not the page's.
	const paint = () => {
		const dark = doc.documentElement.classList.contains('dark');
		document.documentElement.classList.toggle('dark', dark);
		document.documentElement.setAttribute('data-ink', dark ? 'dark' : 'light');
		const page = getComputedStyle(doc.documentElement);
		document.documentElement.style.setProperty('--paper', page.getPropertyValue('--paper'));
		document.documentElement.style.setProperty('--ink', page.getPropertyValue('--ink'));
	};
	paint();
	new MutationObserver(paint).observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
	addEventListener('DOMContentLoaded', () => {
		const host = document.body.firstElementChild;
		const fit = () => (frameElement.style.height = Math.ceil(host.getBoundingClientRect().height) + 'px');
		new ResizeObserver(fit).observe(host);
	});
})();`;

const SHOP_STYLE = `
html, body { margin: 0; background: var(--paper, #f3ead9); color: var(--ink, #2b2a26); }
/* The page's grain already lies over the frame; the frame's own copy would double it. */
html body::before, html body::after { content: none !important; }
body { font-family: 'Shantell Sans', system-ui, sans-serif; }
.host { display: flex; flex-wrap: wrap; gap: 1.2rem; align-items: flex-start; justify-content: space-between; padding: 1rem; }
.app { position: relative; padding: 1.5rem 0.9rem 0.9rem; border: 2px dashed color-mix(in oklch, var(--ink, #2b2a26) 45%, transparent); border-radius: 0.8rem; }
.app > .tag { position: absolute; top: -0.75rem; left: 0.7rem; padding: 0 0.4rem; background: var(--paper, #f3ead9); color: var(--ink, #2b2a26); font-size: 0.8rem; }
`;

// The phone drawing is 680 x 492, cut at the hinge (x 338) into a left half 338 wide and a right half 342 wide; each screen half is 317 x 446 from y 25, with a corner radius of 35.
// The docs page sets --turn (the left half's swing about the hinge, 0 open to 180deg shut), --shift (keeps the phone centred) and data-fold (open, part, shut) on the root.
// Each half is 5.2 mm thick (3.059% of the phone's width), drawn as 8 slices; turned copies of a spine slice round the hinge.
const FOLD_STYLE = `
html, body { margin: 0; background: transparent; color: var(--ink, #2b2a26); }
/* The page's grain already lies over the frame; the frame's own copy would double it. */
html body::before, html body::after { content: none !important; }
body { font-family: 'Shantell Sans', system-ui, sans-serif; }
.host { display: grid; grid-template-columns: minmax(0, 34rem); justify-content: center; padding: 0 0.25rem; }
.stage { container-type: inline-size; padding-block: 5.5cqw; }
.lens { position: relative; aspect-ratio: 680 / 492; }
.lens > * { position: absolute; top: 0; height: 100%; }
:is(.half, .layer)[data-side='left'], .cover { left: 0; width: 49.706%; transform-origin: 100% 50%; }
:is(.half, .layer)[data-side='right'] { left: 49.706%; width: 50.294%; }
.layer[data-side='left'] { z-index: calc(100 - var(--k)); }
.half[data-side='left'] { z-index: 150; }
.cover { z-index: 200; }
.spine { left: calc(49.706% - 3.059cqw); width: 3.059cqw; transform-origin: 100% 50%; z-index: 50; }
.half > img { position: absolute; inset: 0; width: 100%; height: 100%; }
:root:is([data-fold='part'], [data-fold='shut']) .lens { perspective: 400cqw; }
:root:is([data-fold='part'], [data-fold='shut']) .half[data-side='right'] { transform: translateX(var(--shift)); }
:root:is([data-fold='part'], [data-fold='shut']) .layer[data-side='right'] { transform: translateX(var(--shift)) translateZ(calc(var(--k) * -0.3824cqw)); }
:root:is([data-fold='part'], [data-fold='shut']) .half[data-side='left'] { transform: translateX(var(--shift)) rotateY(var(--turn)); }
:root:is([data-fold='part'], [data-fold='shut']) .layer[data-side='left'] { transform: translateX(var(--shift)) rotateY(var(--turn)) translateZ(calc(var(--k) * -0.3824cqw)); }
:root:is([data-fold='part'], [data-fold='shut']) .spine { transform: translateX(var(--shift)) rotateY(calc(var(--turn) * var(--j) / 6)) translateZ(-3.059cqw); }
:root:is([data-fold='part'], [data-fold='shut']) .cover { transform: translateX(var(--shift)) rotateY(var(--turn)) translateZ(-3.059cqw) translateX(-100%) rotateY(180deg); }
:root[data-past] .layer[data-side='left'] { z-index: calc(100 + var(--k)); }
:root[data-fold='open'] .spine, :root:not([data-fold]) .spine, :root[data-past] .half[data-side='left'], :root:not([data-past]) .cover, :root[data-fold='shut'] .screen { visibility: hidden; }
:is(.screen, .window) { position: absolute; top: 5.0813%; height: 90.650%; }
.half[data-side='left'] :is(.screen, .window) { left: 6.213%; width: 93.787%; }
.half[data-side='right'] :is(.screen, .window) { left: 0; width: 92.690%; }
.screen { container-type: size; overflow: hidden; }
.half[data-side='left'] .screen { border-radius: 11.04% 0 0 11.04% / 7.848% 0 0 7.848%; }
.half[data-side='right'] .screen { border-radius: 0 11.04% 11.04% 0 / 0 7.848% 7.848% 0; }
.screen > div { width: 100%; height: 100%; }
.window { pointer-events: none; }
.window > img { position: absolute; inset: 0; width: 100%; height: 100%; }
.window > span { position: absolute; top: 2.466%; left: 7%; padding: 0 0.9cqw; transform: translateY(-50%); background: var(--paper, #f3ead9); color: color-mix(in oklch, var(--ink, #2b2a26) 82%, transparent); font-size: 2.35cqw; line-height: 1.25; white-space: nowrap; }
.half[data-side='right'] .window > span { left: 9%; }
`;

const SIDES = ['left', 'right'] as const;
const SLICES = 8;

// "The camera: one Markless app" names its window "Camera · one Markless app".
const windowName = (label: string) => label.replace(/^The /, '').replace(/^./, (first) => first.toUpperCase()).replace(': ', ' · ');

// The folding phone for any pair: each app in its own window on its half of the inner screen, the halves solid slabs round a spine, the left half carrying the cover screen.
const foldBody = (apps: readonly [App, App]) => (pages: readonly Page[]) => {
	const ink = (name: string) => `/examples/ink/shared-fold-${name}.svg`;
	const slices = (side: (typeof SIDES)[number]) =>
		Array.from({ length: SLICES }, (_, at) => SLICES - at).map(
			(k) => `<img class="layer" data-side="${side}" style="--k:${k}" src="${ink(`layer-${k === SLICES ? 'back' : k === SLICES / 2 ? 'shine' : 'fill'}-${side}`)}" alt="">`,
		);
	const half = (at: 0 | 1) =>
		[
			`<div class="half" data-side="${SIDES[at]}"><img src="${ink(`inner-${SIDES[at]}`)}" alt="">`,
			`<section class="screen" data-side="${SIDES[at]}" data-app="${apps[at].name}">${pages[at]!.container}</section>`,
			`<div class="window"><img src="${ink(`window-${SIDES[at]}`)}" alt=""><span>${windowName(apps[at].label)}</span></div></div>`,
		].join('');
	// Each face is its own layer, painted back to front, since WebKit drops faces nested in a turned preserve-3d parent.
	return [
		'<div class="host"><div class="stage"><div class="lens">',
		...slices('right'),
		half(1),
		...Array.from({ length: 7 }, (_, j) => `<img class="spine" style="--j:${j}" src="${ink('spine')}" alt="">`),
		...slices('left'),
		half(0),
		`<img class="cover" src="${ink('cover')}" alt="">`,
		'</div></div></div>',
	].join('');
};

const PAD_APPS: readonly [App, App] = [
	{ name: 'controller', label: 'The gamepad: one Markless app' },
	{ name: 'spring', label: 'The game: another Markless app' },
];

const SNAP_APPS: readonly [App, App] = [
	{ name: 'camera', label: 'The camera: one Markless app' },
	{ name: 'album', label: 'The album: another Markless app' },
];

const PAIRS: readonly Pair[] = [
	{
		id: 'shop',
		sources: join(site, 'scripts/two-apps'),
		host: TWO_APPS_HOST,
		shared: { dir: 'basket', name: '@inkwell/basket' },
		apps: [
			{ name: 'shop', label: 'The shop: one build' },
			{ name: 'chat', label: 'The chat widget: another build' },
		],
		title: 'A shop and a chat widget, built separately',
		head: '',
		style: SHOP_STYLE,
		body: (pages) =>
			['<div class="host">', ...pages.map((page, at) => `<section class="app" data-app="${PAIRS[0]!.apps[at]!.name}"><span class="tag">${PAIRS[0]!.apps[at]!.label}</span>${page.container}</section>`), '</div>'].join(''),
	},
	{
		id: 'fold',
		sources: join(site, 'scripts/two-apps-fold'),
		host: TWO_APPS_FOLD_HOST,
		shared: { dir: 'pepper', name: '@fold/pepper' },
		apps: [
			{ name: 'mill', label: 'The pepper mill: one Markless app' },
			{ name: 'elephant', label: 'The elephant: another Markless app' },
		],
		title: 'A pepper mill and an elephant, built separately, on a folding phone',
		head: `<link rel="stylesheet" href="${asset(INK_PALETTE)}">`,
		style: FOLD_STYLE,
		body: (pages) => foldBody(PAIRS[1]!.apps)(pages),
	},
	{
		id: 'pad',
		sources: join(site, 'scripts/two-apps-pad'),
		host: TWO_APPS_PAD_HOST,
		shared: { dir: 'presses', name: '@hop/presses' },
		apps: PAD_APPS,
		title: 'A gamepad and a game, built separately, on a folding phone',
		head: `<link rel="stylesheet" href="${asset(INK_PALETTE)}">`,
		style: FOLD_STYLE,
		body: foldBody(PAD_APPS),
	},
	{
		id: 'snap',
		sources: join(site, 'scripts/two-apps-snap'),
		host: TWO_APPS_SNAP_HOST,
		shared: { dir: 'roll', name: '@snap/roll' },
		apps: SNAP_APPS,
		title: 'A camera and a photo album, built separately, on a folding phone',
		head: `<link rel="stylesheet" href="${asset(INK_PALETTE)}">`,
		style: FOLD_STYLE,
		body: foldBody(SNAP_APPS),
	},
];

async function buildPair(pair: Pair) {
	const scratch = await mkdtemp(join(tmpdir(), `markless-two-apps-${pair.id}-`));
	const out = join(site, 'public', pair.host);
	try {
		await cp(join(pair.sources, pair.shared.dir), join(scratch, pair.shared.dir), { recursive: true });
		await link(join(repo, 'packages/core'), join(scratch, pair.shared.dir, 'node_modules/@markless/core'));
		const built: Built[] = [];
		for (const app of pair.apps) built.push(await build(pair, scratch, app.name));
		await rm(out, { recursive: true, force: true });
		await mkdir(out, { recursive: true });
		// Built file names are content hashes, so both apps' files sit side by side; the site compresses its own files.
		const plain = (path: string) => !path.endsWith('.br') && !path.endsWith('.gz');
		for (const app of built) await cp(app.publicDir, out, { recursive: true, force: false, filter: plain });
		const importMap: ImportMap = { imports: Object.assign({}, ...built.map((app) => app.importMap.imports)) };
		const pages = built.map((app) => split(app.html));
		const html = [
			'<!doctype html><html lang="en"><head><meta charset="utf-8">',
			'<meta name="viewport" content="width=device-width, initial-scale=1">',
			`<title>${pair.title}</title>`,
			`<script>${LOOK}</script>`,
			importMapScript(importMap),
			pair.head,
			...pages.map((page) => page.head),
			`<style>${pair.style}</style>`,
			'</head><body>',
			pair.body(pages),
			'</body></html>',
			'',
		].join('');
		await writeFile(join(out, 'index.html'), html);
		console.log(`two-apps: wrote ${out}`);
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
}

async function main() {
	const only = process.argv[2];
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		for (const pair of PAIRS) if (!only || pair.id === only) await buildPair(pair);
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
}

await main();
