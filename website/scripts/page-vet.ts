// Run: node --experimental-strip-types scripts/page-vet.ts <route> --out <dir> [--base url] [--examples-pass json] [--migrate dir] [--axe axe.min.js]
// Vets one rendered docs page: shots, figure and playground clips, a mouse and a keyboard pass on video, axe and Tab order, and the prose words.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Locator, type Page } from 'playwright-core';

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		out: { type: 'string' },
		base: { type: 'string', default: 'http://localhost:4800' },
		'examples-pass': { type: 'string' },
		migrate: { type: 'string' },
		axe: { type: 'string' },
	},
});
const route = positionals[0];
if (!route || !values.out) {
	console.error(
		'usage: page-vet.ts <route> --out <dir> [--base url] [--examples-pass json] [--migrate dir] [--axe axe.min.js]',
	);
	process.exit(2);
}
const axeSource = values.axe ? await readFile(resolve(values.axe), 'utf8') : undefined;
const out = resolve(values.out);
const base = values.base ?? 'http://localhost:4800';
const url = `${base}${route}`;

type Theme = 'light' | 'dark';
type Kind = 'press' | 'slider' | 'toggle' | 'select' | 'text';
type Control = { index: number; name: string; kind: Kind; disabled: boolean };
type Act = { control: string; kind: Kind; result: string; before: string; after: string };
type Block = {
	id: string;
	label: string;
	clips: Partial<Record<Theme, string>>;
	disabled: string[];
	byEye: boolean;
	rest: Partial<Record<Pass, string>>;
	acts: Partial<Record<Pass, Act[]>>;
};
type Pass = 'mouse' | 'keyboard';
type Section = { heading: string; words: number };
type Hit = { term: string; heading: string; text: string };
type Violation = { id: string; impact: string; help: string; count: number; targets: string[] };
type Stop = {
	tag: string;
	role: string;
	name: string;
	length: number;
	block: string;
	stuck?: boolean;
};

const CONTROLS =
	'button, input, select, textarea, [role="slider"], [role="button"], [tabindex="0"]';
const BLOCKS = { fig: 'figure.anatomy', demo: '.code-block [data-code-result]' } as const;
const TERMS: [string, RegExp][] = [
	['handler', /\bhandlers?\b/gi],
	['event prop', /\bevent props?\b/gi],
	['worked out', /\bwork(?:s|ed)? out\b/gi],
	['a computed (noun)', /\ba computed (?!values?\b)/gi],
	['hydration', /\bhydrat\w*/gi],
	['simply', /\bsimply\b/gi],
	['just', /\bjust\b/gi],
	['easy', /\beasy\b/gi],
	['em dash', /—/g],
];

const errors: { where: string; text: string }[] = [];
const blocks = new Map<string, Block>();
const axeRuns: Record<string, Violation[]> = {};
const shots = join(out, 'shots');
const videos = join(out, 'video');
const slug = (text: string) =>
	text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
		.slice(0, 24) || 'control';
const rel = (path: string) => relative(out, path);

async function open(
	browser: Browser,
	theme: Theme,
	width: number,
	extra: Parameters<Browser['newContext']>[0] = {},
) {
	const context = await browser.newContext({
		viewport: { width, height: width < 600 ? 844 : 900 },
		colorScheme: theme,
		...extra,
	});
	await context.addInitScript((theme) => localStorage.setItem('theme', theme), theme);
	const page = await context.newPage();
	const where = `${theme} ${width}${extra.reducedMotion ? ' reduced' : ''}`;
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push({ where, text: message.text() });
	});
	page.on('pageerror', (error) => errors.push({ where, text: `page error: ${error.message}` }));
	await load(page, theme, false);
	return { context, page };
}

let themeMisses: string[] = [];
async function load(page: Page, theme: Theme, again: boolean): Promise<void> {
	if (again) await page.reload({ waitUntil: 'networkidle' });
	else await page.goto(url, { waitUntil: 'networkidle' });
	const shown = await page.evaluate(() => document.documentElement.classList.value);
	if (!shown.split(' ').includes(theme)) themeMisses.push(`${theme}: ${shown}`);
	await page.evaluate((theme) => {
		document.documentElement.classList.remove('light', 'dark');
		document.documentElement.classList.add(theme);
	}, theme);
	await page.waitForTimeout(300);
}

function blockList(page: Page): Promise<{ id: string; locator: Locator }[]> {
	return Promise.all(
		(Object.keys(BLOCKS) as (keyof typeof BLOCKS)[]).map(async (kind) => {
			const all = page.locator(BLOCKS[kind]);
			return Array.from({ length: await all.count() }, (_, i) => ({
				id: `${kind}-${i}`,
				locator: all.nth(i),
			}));
		}),
	).then((lists) => lists.flat());
}

function entry(id: string, label = id): Block {
	let block = blocks.get(id);
	if (!block)
		blocks.set(
			id,
			(block = { id, label, clips: {}, disabled: [], byEye: false, rest: {}, acts: {} }),
		);
	return block;
}

async function wholePage(browser: Browser, theme: Theme, width: number) {
	const { context, page } = await open(browser, theme, width);
	// The site dims every block outside the screen (public/reading.js); a whole-page shot would show most of the page faded.
	const lit = await page.addStyleTag({
		content: '.prose > [data-reading] { opacity: 1 !important; }',
	});
	// Chrome repeats the top of the page past about 16,384 px in one capture, so a tall page is shot in parts.
	const tall = await page.evaluate(() => document.documentElement.scrollHeight);
	const PART = 8000;
	if (tall <= 16000)
		await page.screenshot({ path: join(shots, `page-${theme}-${width}.png`), fullPage: true });
	else
		for (let y = 0, i = 0; y < tall; y += PART, i++)
			await page.screenshot({
				path: join(shots, `page-${theme}-${width}-part${i}.png`),
				fullPage: true,
				clip: { x: 0, y, width, height: Math.min(PART, tall - y) },
			});
	await lit.evaluate((style) => (style as Element).remove());
	if (axeSource) axeRuns[`${theme} ${width}`] = await axe(page);
	let wide: string[] = [];
	if (width < 600) {
		wide = await page.evaluate(() => {
			const edge = document.documentElement.clientWidth + 1;
			if (document.documentElement.scrollWidth <= edge) return [];
			const over = [...document.querySelectorAll('body *')].filter(
				(el) => el.getBoundingClientRect().right > edge,
			);
			const name = (el: Element) =>
				`<${el.tagName.toLowerCase()}${el.classList.length ? `.${[...el.classList].join('.')}` : ''}>`;
			return over
				.filter((el) => !over.some((other) => other !== el && el.contains(other)))
				.slice(0, 10)
				.map(name);
		});
	} else {
		for (const { id, locator } of await blockList(page)) {
			const path = join(shots, `${id}-${theme}.png`);
			await locator.scrollIntoViewIfNeeded();
			await page.waitForTimeout(250);
			const box = await locator.boundingBox();
			const label = await locator.evaluate((el) => {
				const box = el.closest('.code-block') ?? el;
				const file = box
					.querySelector('[data-code-file$=".tsrx"]')
					?.getAttribute('data-code-file');
				return (
					file ??
					el.getAttribute('aria-label') ??
					el.querySelector('[aria-label]')?.getAttribute('aria-label') ??
					''
				);
			});
			const block = entry(id, label ? `${id} ${label}` : id);
			if (!box || box.width < 2 || box.height < 2) block.clips[theme] = 'empty';
			else {
				await locator.screenshot({ path });
				block.clips[theme] = rel(path);
			}
		}
	}
	await context.close();
	return wide;
}

async function axe(page: Page): Promise<Violation[]> {
	await page.addScriptTag({ content: axeSource });
	return page.evaluate(async () => {
		type Result = {
			violations: {
				id: string;
				impact: string | null;
				help: string;
				nodes: { target: unknown[] }[];
			}[];
		};
		const run = (window as unknown as { axe: { run: (c: Document, o: object) => Promise<Result> } })
			.axe.run;
		const { violations } = await run(document, { resultTypes: ['violations'] });
		return violations.map((v) => ({
			id: v.id,
			impact: v.impact ?? 'unknown',
			help: v.help,
			count: v.nodes.length,
			targets: v.nodes.slice(0, 5).map((n) => n.target.map(String).join(' ')),
		}));
	});
}

async function tabOrder(browser: Browser): Promise<Stop[]> {
	const { context, page } = await open(browser, 'light', 1280);
	const stops: Stop[] = [];
	const seen: number[] = [];
	for (let i = 0; i < 200; i++) {
		await page.keyboard.press('Tab');
		const found = await page.evaluate(() => {
			const el = document.activeElement;
			if (!el || el === document.body) return null;
			const w = window as unknown as { vetIds?: WeakMap<Element, number>; vetNext?: number };
			const ids = (w.vetIds ??= new WeakMap());
			if (!ids.has(el)) ids.set(el, (w.vetNext = (w.vetNext ?? 0) + 1));
			const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ');
			const figure = el.closest('figure.anatomy');
			const code = el.closest('.code-block');
			const file = code?.querySelector('[data-code-file]')?.getAttribute('data-code-file');
			return {
				id: ids.get(el)!,
				tag: el.tagName.toLowerCase(),
				role: el.getAttribute('role') ?? '',
				name: name.slice(0, 70),
				length: name.length,
				block: figure
					? `fig-${[...document.querySelectorAll('figure.anatomy')].indexOf(figure)}`
					: code
						? `code ${file ?? ''}`.trim()
						: '',
			};
		});
		if (!found || found.id === seen[0]) break;
		const { id, ...stop } = found;
		if (id === seen.at(-1)) {
			stops.at(-1)!.stuck = true;
			break;
		}
		seen.push(id);
		stops.push(stop);
	}
	await context.close();
	return stops;
}

async function controlsOf(block: Locator): Promise<Control[]> {
	return block.locator(CONTROLS).evaluateAll((all) =>
		all.flatMap((el, index) => {
			if (!(el as HTMLElement).checkVisibility?.() || el.getBoundingClientRect().width === 0)
				return [];
			if (all.some((other) => other !== el && other.contains(el))) return [];
			const tag = el.tagName.toLowerCase();
			const type = el.getAttribute('type') ?? '';
			const kind =
				type === 'range' || el.getAttribute('role') === 'slider'
					? 'slider'
					: type === 'checkbox' || type === 'radio'
						? 'toggle'
						: tag === 'select'
							? 'select'
							: tag === 'textarea' || tag === 'input'
								? 'text'
								: 'press';
			const name = (
				el.getAttribute('aria-label') ??
				el.textContent ??
				el.getAttribute('name') ??
				tag
			)
				.trim()
				.replace(/\s+/g, ' ');
			const disabled =
				(el as HTMLButtonElement).disabled === true ||
				el.getAttribute('aria-disabled') === 'true';
			return [{ index, name: name.slice(0, 40) || tag, kind, disabled } as const];
		}),
	);
}

// The middle of a drawn control is often covered by another part of the drawing; grab a point the control itself owns.
async function drag(page: Page, target: Locator, dx: number, dy: number): Promise<void> {
	const point = await target.evaluate((el) => {
		const box = el.getBoundingClientRect();
		for (let fy = 0.5; fy > 0.05; fy -= 0.1)
			for (let fx = 0.5; fx < 1; fx += 0.1)
				for (const x of [box.left + box.width * fx, box.right - box.width * fx]) {
					const y = box.top + box.height * fy;
					const hit = document.elementFromPoint(x, y);
					if (hit && el.contains(hit)) return [x, y] as const;
				}
		return null;
	});
	if (!point) return;
	const [x, y] = point;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + dx, y + dy, { steps: 8 });
	await page.mouse.up();
}

async function act(page: Page, target: Locator, control: Control, pass: Pass): Promise<void> {
	if (pass === 'mouse') {
		if (control.kind === 'select') return void (await target.selectOption({ index: 1 }));
		if (control.kind === 'slider') return drag(page, target, 40, -40);
		await target.click({ timeout: 5000 });
		if (control.kind === 'text') await page.keyboard.type('Ada');
		return;
	}
	await target.focus();
	if (control.kind === 'text') await page.keyboard.type('Ada');
	else if (control.kind === 'toggle') await page.keyboard.press('Space');
	else if (control.kind === 'select') await page.keyboard.press('ArrowDown');
	else if (control.kind === 'slider')
		for (const key of ['ArrowUp', 'ArrowUp', 'ArrowRight']) await page.keyboard.press(key);
	else await page.keyboard.press('Enter');
}

async function interactions(browser: Browser, pass: Pass): Promise<void> {
	const reduced = pass === 'keyboard';
	const dir = join(videos, `raw-${pass}`);
	const { context, page } = await open(browser, 'light', 1280, {
		reducedMotion: reduced ? 'reduce' : 'no-preference',
		recordVideo: { dir, size: { width: 1280, height: 900 } },
	});
	const wait = reduced ? 150 : 900;
	const ids = (await blockList(page)).map((item) => item.id);
	for (const [at, id] of ids.entries()) {
		if (at > 0) await load(page, 'light', true);
		const locator = (await blockList(page))[at]!.locator;
		const block = entry(id);
		await locator.scrollIntoViewIfNeeded();
		const controls = await controlsOf(locator);
		block.disabled = controls.filter((c) => c.disabled).map((c) => c.name);
		const usable = controls.filter((c) => !c.disabled).slice(0, 12);
		block.byEye = usable.length === 0;
		await page.waitForTimeout(600);
		const first = await locator.screenshot();
		await page.waitForTimeout(400);
		block.rest[pass] = first.equals(await locator.screenshot()) ? 'still' : 'moves at rest';
		const acts: Act[] = [];
		for (const control of usable) {
			const name = `${id}-${pass}-${slug(control.name)}`;
			const before = join(shots, `${name}-before.png`);
			const after = join(shots, `${name}-after.png`);
			const then = await locator.screenshot({ path: before });
			let result = 'changed';
			try {
				const target = locator.locator(CONTROLS).nth(control.index);
				await act(page, target, control, pass);
				await page.waitForTimeout(wait);
				let now = await locator.screenshot({ path: after });
				if (now.equals(then) && control.kind === 'press') {
					if (pass === 'mouse') await drag(page, target, 60, 0);
					else
						for (const key of ['ArrowUp', 'ArrowRight']) await page.keyboard.press(key);
					await page.waitForTimeout(wait);
					now = await locator.screenshot({ path: after });
					if (!now.equals(then))
						result = pass === 'mouse' ? 'changed (drag)' : 'changed (arrow keys)';
				}
				if (now.equals(then)) result = 'no visible change';
			} catch (error) {
				result = `error: ${(error as Error).message.split('\n')[0]}`;
			}
			acts.push({
				control: control.name,
				kind: control.kind,
				result,
				before: rel(before),
				after: rel(after),
			});
		}
		block.acts[pass] = acts;
	}
	const video = page.video();
	await context.close();
	const file = join(videos, reduced ? 'keyboard-reduced.webm' : 'mouse.webm');
	if (video) await video.saveAs(file);
	await rm(dir, { recursive: true, force: true });
}

// Reads the rendered prose of main, leaving out code, playgrounds and figures; the term scan runs on that prose only.
async function words(
	browser: Browser,
): Promise<{ headings: string[]; sections: Section[]; hits: Hit[] }> {
	const { context, page } = await open(browser, 'light', 1280);
	const parts = await page.evaluate(() => {
		const main = document.querySelector('main')?.cloneNode(true) as HTMLElement | undefined;
		if (!main) return [];
		const leave =
			'pre, code, .code-block, figure, nav, aside, dialog, details.sidebar, script, style';
		for (const el of main.querySelectorAll(leave)) el.remove();
		// The menus and search sit in main before the title; prose starts at the h1.
		const found: { level: number; heading: string; text: string }[] = [];
		const walker = document.createTreeWalker(
			main,
			NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
		);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (node instanceof HTMLHeadingElement && ['H1', 'H2', 'H3'].includes(node.tagName))
				found.push({
					level: Number(node.tagName[1]),
					heading: node.textContent?.trim() ?? '',
					text: '',
				});
			else if (
				node instanceof Text &&
				found.length > 0 &&
				!node.parentElement?.closest('h1, h2, h3')
			)
				found[found.length - 1]!.text += ` ${node.data}`;
		}
		return found;
	});
	await context.close();
	const sections: Section[] = [];
	const hits: Hit[] = [];
	for (const part of parts) {
		const text = part.text.replace(/\s+/g, ' ').trim();
		if (part.level <= 2) sections.push({ heading: part.heading, words: 0 });
		sections[sections.length - 1]!.words += text ? text.split(' ').length : 0;
		for (const [term, pattern] of TERMS)
			for (const match of text.matchAll(pattern))
				hits.push({
					term,
					heading: part.heading,
					text: text.slice(Math.max(0, match.index - 40), match.index + 40),
				});
	}
	return {
		headings: parts.map((part) => `${'#'.repeat(part.level)} ${part.heading}`),
		sections,
		hits,
	};
}

// The migrator's journeys on the controls page-vet found in figures and playgrounds: what each use changed and announced.
async function journeyLines(at: string): Promise<string[]> {
	type Seen = { added?: string[]; removed?: string[]; announcements?: string[]; errors?: string[] };
	type Journey = {
		name: string;
		steps: { target?: { name?: string } }[];
		expected?: Seen[];
	};
	const own = [
		...new Set([...blocks.values()].flatMap((b) => (b.acts.mouse ?? []).map((a) => a.control))),
	].filter(Boolean);
	const ours = (name = '') => own.some((n) => name === n || (n.length > 2 && name.startsWith(n)));
	const dir = join(at, 'journeys');
	if (!existsSync(dir)) return ['No `journeys/` folder.'];
	const lines: string[] = [];
	for (const file of await readdir(dir)) {
		const { journeys } = JSON.parse(await readFile(join(dir, file), 'utf8')) as {
			journeys: Journey[];
		};
		for (const j of journeys) {
			if (!ours(j.steps.at(-1)?.target?.name)) continue;
			const seen = j.expected?.at(-1) ?? {};
			const keep = (list: string[] = []) =>
				list
					.filter((s) => !s.includes('/url:') && !s.includes('data-markless-log'))
					.slice(0, 3)
					.map((s) => s.slice(0, 90))
					.join(' | ');
			const parts = [
				['+', keep(seen.added)],
				['-', keep(seen.removed)],
				['announced', keep(seen.announcements)],
				['errors', keep(seen.errors)],
			].filter(([, text]) => text);
			lines.push(
				`- ${j.name.slice(0, 110)}: ${parts.map(([k, t]) => `${k} ${t}`).join('; ') || 'no change in the page'}`,
			);
		}
	}
	const report = join(at, 'report.json');
	if (existsSync(report)) {
		type Failure = { check: string; actual: string };
		const { routes } = JSON.parse(await readFile(report, 'utf8')) as {
			routes: { failures: Failure[] }[];
		};
		for (const f of routes.flatMap((r) => r.failures))
			if (f.check.startsWith('not exercised') && ours(f.check.split('"')[1])) lines.push(`- ${f.check.slice(0, 110)}: ${f.actual.slice(0, 110)}`);
	}
	return [`Journeys on this page's figure and playground controls (${lines.length}):`, '', ...lines];
}

async function migrateSection(): Promise<string[]> {
	const dir = values.migrate;
	if (!dir)
		return ['Not given. Run the migrator as `vet.md` describes and pass `--migrate <dir>`.'];
	const at = resolve(dir);
	if (existsSync(join(at, 'report.html'))) {
		const folders = (await readdir(at, { withFileTypes: true }))
			.filter((d) => d.isDirectory())
			.map((d) => `\`${d.name}/\``);
		return [
			`[report.html](${rel(join(at, 'report.html'))}), folders: ${folders.join(', ') || 'none'}`,
			'',
			...(await journeyLines(at)),
		];
	}
	const note = join(at, 'did-not-run.txt');
	const text = existsSync(note)
		? await readFile(note, 'utf8')
		: 'No report.html and no did-not-run.txt in the folder.';
	return [
		'**Migrator: did not run.** The video and shots below are the fallback interaction recording; accessibility not checked.',
		'',
		'```',
		text.trim(),
		'```',
	];
}

async function examplesSection(): Promise<string[]> {
	const path = values['examples-pass'];
	if (!path) return ['Not given.'];
	type Row = {
		block: string;
		pass: boolean;
		visual?: Record<string, { detail: string }>;
		stepsCheck?: { detail: string };
	};
	const data = JSON.parse(await readFile(resolve(path), 'utf8')) as Record<string, Row[]>;
	return Object.values(data).flatMap((rows) =>
		rows.map(
			(row) =>
				`- ${row.pass ? 'PASS' : 'FAIL'} ${row.block}: ${row.visual?.light?.detail ?? ''}; steps ${row.stepsCheck?.detail ?? ''}`,
		),
	);
}

for (const dir of [shots, videos]) {
	await rm(dir, { recursive: true, force: true });
	await mkdir(dir, { recursive: true });
}
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const wide: string[] = [];
let prose: Awaited<ReturnType<typeof words>> = { headings: [], sections: [], hits: [] };
let tabs: Stop[] = [];
try {
	for (const theme of ['light', 'dark'] as const)
		for (const width of [1280, 390]) wide.push(...(await wholePage(browser, theme, width)));
	tabs = await tabOrder(browser);
	await interactions(browser, 'mouse');
	await interactions(browser, 'keyboard');
	prose = await words(browser);
} finally {
	await browser.close();
}
themeMisses = [...new Set(themeMisses)];
const all = [...blocks.values()];
const acts = (block: Block, pass: Pass) =>
	(block.acts[pass] ?? [])
		.map((a) => `${a.result} ([before](${a.before}), [after](${a.after}))`)
		.join('<br>') || '-';
const table = (kind: string) => [
	'| Block | Clips | Controls | Mouse | Keyboard, reduced motion |',
	'|---|---|---|---|---|',
	...all
		.filter((block) => block.id.startsWith(kind))
		.map((block) => {
			const clips = (['light', 'dark'] as const)
				.map((t) =>
					block.clips[t] && block.clips[t] !== 'empty'
						? `[${t}](${block.clips[t]})`
						: `${t}: empty`,
				)
				.join(' ');
			const names = (block.acts.mouse ?? []).map((a) => `${a.control} (${a.kind})`);
			const controls =
				[...names, ...block.disabled.map((d) => `${d} (disabled)`)].join('<br>') ||
				(block.byEye ? 'drag or press by eye' : '-');
			return `| ${block.label} | ${clips} | ${controls} | rest: ${block.rest.mouse ?? '-'}<br>${acts(block, 'mouse')} | rest: ${block.rest.keyboard ?? '-'}<br>${acts(block, 'keyboard')} |`;
		}),
];
const unchanged = all
	.flatMap((b) => [...(b.acts.mouse ?? []), ...(b.acts.keyboard ?? [])])
	.filter((a) => !a.result.startsWith('changed')).length;
const report = {
	route,
	base,
	at: new Date().toISOString(),
	themeMisses,
	errors,
	sideways: wide,
	blocks: all,
	headings: prose.headings,
	sections: prose.sections,
	hits: prose.hits,
	axe: axeRuns,
	tabs,
};
const axeCount = Object.values(axeRuns).reduce((n, list) => n + list.length, 0);
const longNames = tabs.filter((s) => s.length > 120).length;
const axeLines = axeSource
	? Object.entries(axeRuns).flatMap(([where, list]) =>
			list.length
				? list.map(
						(v) =>
							`- ${where}: **${v.id}** (${v.impact}, ${v.count}): ${v.help}. ${v.targets.map((t) => `\`${t}\``).join(', ')}`,
					)
				: [`- ${where}: no violations.`],
		)
	: ['Not run. Pass `--axe <axe.min.js>` as `vet.md` describes.'];
await writeFile(join(out, 'report.json'), `${JSON.stringify(report, null, '\t')}\n`);
const md = [
	`# Vet: ${route}`,
	'',
	`Base ${base}, ${report.at}. Shots in \`shots/\`, video in \`video/\` (\`mouse.webm\`, \`keyboard-reduced.webm\`).`,
	'',
	'| Check | Result | Count |',
	'|---|---|---|',
	`| Console and page errors | ${errors.length ? 'FAIL' : 'pass'} | ${errors.length} |`,
	`| Sideways scroll at 390 px | ${wide.length ? 'FAIL' : 'pass'} | ${wide.length} |`,
	`| Page took the theme on load | ${themeMisses.length ? 'check' : 'pass'} | ${themeMisses.length} |`,
	`| Figures / playgrounds | - | ${all.filter((b) => b.id.startsWith('fig')).length} / ${all.filter((b) => b.id.startsWith('demo')).length} |`,
	`| Controls with no visible change or an error | ${unchanged ? 'look' : 'pass'} | ${unchanged} |`,
	`| House-term hits in prose | ${prose.hits.length ? 'look' : 'pass'} | ${prose.hits.length} |`,
	`| axe violations (rules, all four loads) | ${axeSource ? (axeCount ? 'look' : 'pass') : 'not run'} | ${axeCount} |`,
	`| Tab stops / with a name over 120 characters | ${longNames ? 'look' : 'pass'} | ${tabs.length} / ${longNames} |`,
	`| Focus stuck (Tab does not move on) | ${tabs.some((s) => s.stuck) ? 'FAIL' : 'pass'} | ${tabs.filter((s) => s.stuck).length} |`,
	'',
	'## Console errors',
	'',
	...(errors.length ? errors.map((e) => `- ${e.where}: \`${e.text.slice(0, 300)}\``) : ['None.']),
	...(themeMisses.length ? ['', `Theme not taken on load: ${themeMisses.join('; ')}`] : []),
	'',
	'## Sideways scroll at 390 px',
	'',
	wide.length ? `Elements wider than the screen: ${wide.join(', ')}` : 'None.',
	'',
	'## Figures',
	'',
	...table('fig'),
	'',
	'## Playgrounds',
	'',
	...table('demo'),
	'',
	'## Playground check (examples-pass)',
	'',
	...(await examplesSection()),
	'',
	'## Migrator',
	'',
	...(await migrateSection()),
	'',
	'## Accessibility (axe)',
	'',
	...axeLines,
	'',
	'## Tab order (light, 1280)',
	'',
	...tabs.map(
		(s, i) =>
			`${i + 1}. ${s.tag}${s.role ? ` role=${s.role}` : ''}${s.block ? ` in ${s.block}` : ''}: "${s.name}"${s.length > 120 ? ` (name is ${s.length} characters)` : ''}${s.stuck ? ' **FOCUS STUCK: Tab does not leave this element**' : ''}`,
	),
	'',
	'## Words',
	'',
	...(prose.hits.length
		? prose.hits.map((h) => `- **${h.term}** under "${h.heading}": …${h.text}…`)
		: ['No house-term hits.']),
	'',
	'## Headings',
	'',
	...prose.headings.map((h) => `- ${h}`),
	'',
	'## Section lengths (prose words)',
	'',
	...prose.sections.map((s) => `- ${s.heading}: ${s.words}`),
	'',
	'## Eye check',
	'',
	...[
		'Each change shows the concept, not only a number.',
		'Light and dark both look intended.',
		'Text reads at 390 px and in a 213 px pane.',
		'Poses are front-on; art is ink-drawn, not CSS.',
		'Buttons are plain outlines, and disabled is obvious.',
		'No decorative hover and no motion that plays by itself.',
		'Figure text cannot be selected.',
		'The motion matches the operation.',
		'Every drawn detail makes sense.',
		'Steps are honest: none ticks before the reader acts.',
		'Prose is one or two sentences per section, with the house terms.',
	].map((line) => `- [ ] ${line}`),
	'',
];
await writeFile(join(out, 'report.md'), md.join('\n'));
console.log(
	`page-vet ${route}: ${errors.length} errors, ${wide.length} wide, ${tabs.filter((s) => s.stuck).length} stuck, ${axeCount} axe, ${unchanged} unchanged, ${prose.hits.length} word hits -> ${join(out, 'report.md')}`,
);
process.exit(errors.length || wide.length || tabs.some((s) => s.stuck) ? 1 : 0);
