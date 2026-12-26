// Run: node --experimental-strip-types scripts/examples-pass.ts [/page ...] [--json out.json]
// Checks every <Code> playground on each page against the example rule, against a running site.
import { writeFile } from 'node:fs/promises';
import { chromium, type Browser, type Locator, type Page } from 'playwright-core';

const base = process.env.EXAMPLES_PASS_BASE ?? 'http://localhost:4800';
const args = process.argv.slice(2);
const jsonAt = args.indexOf('--json');
const jsonPath = jsonAt >= 0 ? args[jsonAt + 1] : undefined;
const pages = args.filter((_, index) => jsonAt < 0 || (index !== jsonAt && index !== jsonAt + 1));
if (pages.length === 0) pages.push('/concepts/state');

type Theme = 'light' | 'dark';
type Check = { pass: boolean; detail: string };
type Step = { kind: string; value: string; ticked?: boolean };
type BlockResult = {
	block: string;
	visual: Record<Theme, Check>;
	steps: Record<Theme, Step[]>;
	budget: Check;
	scope: Check;
};

const settle = (page: Page, ms = 400) => page.waitForTimeout(ms);

/** Waits until the result has stopped changing for half a second, so a slow answer lands before the next press. */
async function quiet(page: Page, block: Locator): Promise<void> {
	const read = () => block.locator('[data-code-result]').evaluate((el) => el.innerHTML).catch(() => '');
	let last = await read();
	let still = 0;
	for (let waited = 0; waited < 4000 && still < 500; waited += 100) {
		await page.waitForTimeout(100);
		const now = await read();
		const busy = (await block.locator('[data-code-result] [aria-busy="true"]').count()) > 0;
		still = now === last && !busy ? still + 100 : 0;
		last = now;
	}
}

/** Records each result element's signature under `slot`; returns the root's kind so a swap to the frame is caught. */
function snapshot(block: Locator, slot: string): Promise<string> {
	return block.evaluate(
		(box, slot) => {
			const stage = box.querySelector('[data-code-stage]');
			const frame = box.querySelector<HTMLIFrameElement>('iframe.code-frame');
			const root = stage?.checkVisibility()
				? stage
				: (frame?.contentDocument?.querySelector('[data-code-frame]') ?? null);
			const signature = (el: Element) => {
				const style = getComputedStyle(el);
				const box = el.getBoundingClientRect();
				const sig: Record<string, string> = {
					width: String(Math.round(box.width)),
					height: String(Math.round(box.height)),
					cssWidth: style.width,
					cssHeight: style.height,
					backgroundColor: style.backgroundColor,
					color: style.color,
					rotate: style.rotate,
					transform: style.transform,
					animationPlayState: style.animationPlayState,
					opacity: style.opacity,
					borderStyle: style.borderStyle,
					borderColor: style.borderColor,
					beforeBackground: getComputedStyle(el, '::before').backgroundColor,
					afterBackground: getComputedStyle(el, '::after').backgroundColor,
				};
				for (const attr of el.attributes)
					if (/^(class|style|src|value|checked|open|hidden|aria-.*)$/.test(attr.name))
						sig[`@${attr.name}`] = attr.value;
				for (const prop of ['value', 'checked', 'open'])
					if (prop in el && el.tagName !== 'BUTTON')
						sig[`.${prop}`] = String((el as unknown as Record<string, unknown>)[prop]);
				return sig;
			};
			const store = ((window as unknown as { __examplesPass?: Map<string, unknown> }).__examplesPass ??=
				new Map());
			if (!root) {
				store.set(slot, null);
				return 'none';
			}
			const elements = new Map<Element, { sig: Record<string, string>; text: string }>();
			for (const el of root.querySelectorAll('*'))
				elements.set(el, { sig: signature(el), text: el.textContent ?? '' });
			store.set(slot, { root, elements });
			return root.hasAttribute('data-code-stage') ? 'stage' : 'frame';
		},
		slot,
	);
}

/** Compares two snapshots; a size change counts where the text did not change, or a whole line came or went. */
function compare(block: Locator, before: string, after: string, noise: string): Promise<string[]> {
	return block.evaluate(
		(_box, [before, after, noise]) => {
			type Snap = { root: Element; elements: Map<Element, { sig: Record<string, string>; text: string }> };
			const store = (window as unknown as { __examplesPass: Map<string, Snap | null> }).__examplesPass;
			const a = store.get(before);
			const b = store.get(after);
			const n = store.get(noise);
			if (!a || !b || a.root !== b.root) return [];
			const name = (el: Element) =>
				`<${el.tagName.toLowerCase()}${el.classList.length ? `.${[...el.classList].join('.')}` : ''}>`;
			const sizes = new Set(['width', 'height', 'cssWidth', 'cssHeight']);
			const changes: string[] = [];
			for (const [el, then] of a.elements) {
				const now = b.elements.get(el);
				if (!now) {
					if (then.text.trim() === '' && then.sig.width !== '0') changes.push(`${name(el)} removed`);
					continue;
				}
				const idle = n?.elements.get(el);
				for (const prop of new Set([...Object.keys(then.sig), ...Object.keys(now.sig)])) {
					const value = now.sig[prop];
					if (then.sig[prop] === value) continue;
					if (idle && idle.sig[prop] !== then.sig[prop]) continue;
					// Text that gains or loses a whole line is a list changing shape, not a number changing.
					const lines = prop === 'height' && Math.abs(Number(value) - Number(then.sig[prop])) >= 16;
					if (sizes.has(prop) && then.text !== now.text && !lines) continue;
					changes.push(`${name(el)} ${prop}: ${then.sig[prop] ?? '-'} -> ${value ?? '-'}`);
				}
			}
			for (const [el, now] of b.elements)
				if (!a.elements.has(el) && now.text.trim() === '' && now.sig.width !== '0')
					changes.push(`${name(el)} appeared`);
			const isSize = (change: string) => /^<[^>]*> (width|height|cssWidth|cssHeight):/.test(change);
			return [...changes.filter((change) => !isSize(change)), ...changes.filter(isSize)];
		},
		[before, after, noise] as const,
	);
}

async function pressAll(
	page: Page,
	block: Locator,
	after: () => Promise<void>,
	during: () => Promise<void> = async () => {},
): Promise<number> {
	const buttons = () => block.locator('[data-code-stage] button:visible');
	let pressed = 0;
	for (let index = 0; index < (await buttons().count()); index += 1) {
		await buttons().nth(index).click({ timeout: 5000 });
		pressed += 1;
		await page.waitForTimeout(150);
		await during();
		await quiet(page, block);
		await after();
	}
	await page.mouse.move(0, 0);
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
	await settle(page, 150);
	return pressed;
}

/** Marks a step ticked once the page has ticked it; the page's tick survives later presses here. */
const ticker = (block: Locator, steps: Step[]) => async () => {
	(await readSteps(block)).forEach((step, at) => {
		if (step.ticked) steps[at]!.ticked = true;
	});
};

const ready = (page: Page, block: Locator) =>
	block.and(page.locator('[data-code="ready"]')).waitFor({ timeout: 30000 }).catch(() => {});

/** From the starter, presses the buttons each `shows` step's label names, in the order named, up to four times. */
async function followSteps(page: Page, block: Locator, steps: Step[], tick: () => Promise<void>): Promise<void> {
	const buttons = block.locator('[data-code-stage] button:visible');
	const labels = await block.locator('[data-code-step] [data-step-label]').allTextContents();
	for (const [at, step] of steps.entries()) {
		if (step.kind !== 'shows') continue;
		const named = await buttons.evaluateAll((all, label) => {
			const hits = all
				.map((button, index) => {
					const name = (button.getAttribute('aria-label') ?? button.textContent ?? '').trim();
					return { index, name, at: name ? label.indexOf(name) : -1 };
				})
				.filter((hit) => hit.at >= 0);
			// "Add" inside "Add to cart" is not a second button.
			return hits
				.filter((hit) => !hits.some((other) => other.name.length > hit.name.length && other.at <= hit.at && hit.at < other.at + other.name.length))
				.sort((a, b) => a.at - b.at)
				.map((hit) => hit.index);
		}, labels[at] ?? '');
		for (let round = 0; round < 4 && named.length > 0 && !step.ticked; round += 1) {
			for (const index of named) {
				await buttons.nth(index).click({ timeout: 5000 });
				await settle(page);
				if (round === 0) await ready(page, block);
				await tick();
			}
		}
	}
}

async function readSteps(block: Locator): Promise<Step[]> {
	return block.locator('[data-code-step]').evaluateAll((rows) =>
		rows.map((row) => {
			const data = (row as HTMLElement).dataset;
			const kind = ['shows', 'source', 'rewrites', 'fails'].find(
				(key) => data[`step${key[0]!.toUpperCase()}${key.slice(1)}`] !== undefined,
			);
			return {
				kind: kind ?? 'none',
				value: kind ? data[`step${kind[0]!.toUpperCase()}${kind.slice(1)}`]! : '',
				ticked: row.hasAttribute('data-done'),
			};
		}),
	);
}

async function budget(block: Locator): Promise<Check> {
	const files = await block.locator('[data-code-file]').evaluateAll((panes) =>
		panes.map((pane) => ({
			name: (pane as HTMLElement).dataset.codeFile ?? '',
			code: pane.querySelector('textarea')?.value ?? '',
		})),
	);
	const notes: string[] = [];
	let pass = true;
	const entry = files.find((file) => file.name.endsWith('.tsui'));
	if (entry) {
		const lines = entry.code.split('\n').filter((line) => line.trim() !== '').length;
		if (lines > 30) pass = false;
		notes.push(`${entry.name} ${lines} lines of code${lines > 30 ? ' (over 30)' : lines > 22 ? ' (over target 22)' : ''}`);
	}
	for (const file of files) {
		const wide = file.code
			.split('\n')
			.map((line, index) => ({ line: index + 1, width: line.replaceAll('\t', '  ').length }))
			.filter((line) => line.width > 50);
		if (wide.length > 0) {
			pass = false;
			notes.push(`${file.name} wide lines ${wide.map((line) => `${line.line}:${line.width}`).join(',')}`);
		}
	}
	return { pass, detail: notes.join('; ') };
}

// Selector text comes from the CSSOM, which has no structured selector API; it is split only at top-level commas.
function scope(block: Locator): Promise<Check> {
	return block.evaluate((box) => {
		const stage = box.querySelector('[data-code-stage]');
		if (stage?.hasAttribute('data-shared-style')) return { pass: true, detail: 'shared sheet' };
		const sheets = [...box.querySelectorAll<HTMLLinkElement>('[data-code-result] link[rel="stylesheet"]')]
			.map((link) => link.sheet)
			.filter((sheet): sheet is CSSStyleSheet => sheet !== null);
		if (sheets.length === 0) return { pass: true, detail: 'no sheet' };
		const selectors: string[] = [];
		const classes = new Set<string>();
		const walk = (rules: CSSRuleList, nested: boolean) => {
			for (const rule of rules) {
				if (rule instanceof CSSKeyframesRule) continue;
				if (rule instanceof CSSStyleRule) {
					for (const match of rule.selectorText.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) classes.add(match[1]!);
					if (!nested) {
						let depth = 0;
						let start = 0;
						const text = rule.selectorText;
						for (let at = 0; at <= text.length; at += 1) {
							const char = text[at];
							if (char === '(') depth += 1;
							else if (char === ')') depth -= 1;
							else if ((char === ',' && depth === 0) || at === text.length) {
								selectors.push(text.slice(start, at).trim());
								start = at + 1;
							}
						}
					}
					walk(rule.cssRules, true);
				} else if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules, nested);
			}
		};
		for (const sheet of sheets) walk(sheet.cssRules, false);
		const roots = new Set(selectors.map((selector) => /^\.(-?[_a-zA-Z][\w-]*)(?![\w-])/.exec(selector)?.[1]));
		const problems: string[] = [];
		const unrooted = selectors.filter((selector) => !/^\.-?[_a-zA-Z][\w-]*(?![\w-])/.test(selector));
		if (unrooted.length > 0) problems.push(`no root class: ${unrooted.join(' | ')}`);
		roots.delete(undefined);
		if (roots.size > 1) problems.push(`several roots: ${[...roots].join(', ')}`);
		for (const name of classes) {
			const outside = [...document.querySelectorAll(`.${CSS.escape(name)}`)].find(
				(el) => !el.closest('.code-block'),
			);
			if (outside) problems.push(`.${name} also matches <${outside.tagName.toLowerCase()}> outside the examples`);
		}
		return problems.length > 0
			? { pass: false, detail: problems.join('; ') }
			: { pass: true, detail: `root .${[...roots][0]}, ${selectors.length} selectors` };
	});
}

async function runTheme(browser: Browser, path: string, theme: Theme, results: BlockResult[]): Promise<void> {
	// A fresh context starts with empty localStorage, so no saved edit is restored.
	const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: theme });
	await context.addInitScript((theme) => localStorage.setItem('theme', theme), theme);
	const page = await context.newPage();
	try {
		await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
		const shown = await page.evaluate(() => document.documentElement.classList.value);
		if (!shown.split(' ').includes(theme)) throw new Error(`page did not take the ${theme} theme: ${shown}`);
		const blocks = page.locator('.code-block');
		const count = await blocks.count();
		for (let index = 0; index < count; index += 1) {
			const block = blocks.nth(index);
			const entry =
				(await block.locator('[data-code-file$=".tsui"]').first().getAttribute('data-code-file')) ?? '?';
			const result = (results[index] ??= {
				block: `${index + 1} ${entry}`,
				visual: {} as Record<Theme, Check>,
				steps: {} as Record<Theme, Step[]>,
				budget: { pass: true, detail: '' },
				scope: { pass: true, detail: '' },
			});
			try {
				await block.scrollIntoViewIfNeeded();
				await settle(page);
				if (theme === 'light') {
					result.budget = await budget(block);
					result.scope = await scope(block);
				}
				await snapshot(block, 'idle');
				await settle(page);
				const before = await snapshot(block, 'before');
				const steps = await readSteps(block);
				const tick = ticker(block, steps);
				// What a result shows while it waits (a fade, a spinner) counts as showing the concept.
				const waiting: string[] = [];
				const pressed = await pressAll(page, block, tick, async () => {
					if ((await snapshot(block, 'during')) === before)
						waiting.push(...(await compare(block, 'before', 'during', 'idle')));
				});
				const after = await snapshot(block, 'after');
				if (before === 'none') result.visual[theme] = { pass: false, detail: 'no result found' };
				else if (after !== before) result.visual[theme] = { pass: false, detail: `result moved from ${before} to ${after}` };
				else if (pressed === 0) result.visual[theme] = { pass: false, detail: 'no button in the result' };
				else {
					const changes = [...(await compare(block, 'before', 'after', 'idle')), ...waiting];
					result.visual[theme] =
						changes.length > 0
							? { pass: true, detail: changes[0]! + (changes.length > 1 ? ` (+${changes.length - 1})` : '') }
							: { pass: false, detail: 'prints text only' };
				}
				if (steps.some((step) => step.kind === 'shows' && !step.ticked)) {
					await ready(page, block);
					for (let round = 0; round < 3 && steps.some((s) => s.kind === 'shows' && !s.ticked); round += 1)
						await pressAll(page, block, tick);
				}
				result.steps[theme] = steps;
			} catch (error) {
				result.visual[theme] = { pass: false, detail: `error: ${(error as Error).message.split('\n')[0]}` };
				result.steps[theme] ??= [];
			}
		}
		const unticked = results.flatMap((result, index) =>
			(result.steps[theme] ?? []).some((step) => step.kind === 'shows' && !step.ticked) ? [index] : [],
		);
		if (unticked.length > 0) {
			await page.reload({ waitUntil: 'networkidle' });
			for (const index of unticked) {
				const block = blocks.nth(index);
				const steps = results[index]!.steps[theme]!;
				await block.scrollIntoViewIfNeeded();
				await followSteps(page, block, steps, ticker(block, steps)).catch(() => {});
			}
		}
	} finally {
		await context.close();
	}
}

const stepsCheck = (result: BlockResult): Check => {
	const steps = result.steps.light ?? [];
	const untickedIn = (theme: Theme) =>
		(result.steps[theme] ?? []).flatMap((step, at) => (step.kind === 'shows' && !step.ticked ? [at + 1] : []));
	const missed = [...new Set([...untickedIn('light'), ...untickedIn('dark')])];
	const detail = steps
		.map((step, at) =>
			step.kind === 'shows'
				? `${at + 1} shows '${step.value}' ${missed.includes(at + 1) ? 'NOT ticked' : 'ticked'}`
				: `${at + 1} ${step.kind} manual`,
		)
		.join('; ');
	return { pass: missed.length === 0, detail: detail || 'no steps' };
};

const mark = (check: Check | undefined) => (check ? `${check.pass ? 'PASS' : 'FAIL'} ${check.detail}` : 'FAIL not run');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const report: Record<string, (BlockResult & { stepsCheck: Check; pass: boolean })[]> = {};
let failed = false;
try {
	for (const path of pages) {
		const results: BlockResult[] = [];
		for (const theme of ['light', 'dark'] as const) await runTheme(browser, path, theme, results);
		report[path] = results.map((result) => {
			const steps = stepsCheck(result);
			const pass =
				result.visual.light?.pass === true &&
				result.visual.dark?.pass === true &&
				steps.pass &&
				result.budget.pass &&
				result.scope.pass;
			failed ||= !pass;
			return { ...result, stepsCheck: steps, pass };
		});
		const rows = report[path]!;
		console.log(`\n${path}: ${rows.filter((row) => row.pass).length} pass / ${rows.filter((row) => !row.pass).length} fail`);
		for (const row of rows) {
			console.log(`  ${row.pass ? 'PASS' : 'FAIL'} ${row.block}`);
			console.log(`    visual light  ${mark(row.visual.light)}`);
			console.log(`    visual dark   ${mark(row.visual.dark)}`);
			console.log(`    steps         ${mark(row.stepsCheck)}`);
			console.log(`    budget        ${mark(row.budget)}`);
			console.log(`    scope         ${mark(row.scope)}`);
		}
	}
} finally {
	await browser.close();
}
if (jsonPath) await writeFile(jsonPath, `${JSON.stringify(report, null, '\t')}\n`);
process.exit(failed ? 1 : 0);
