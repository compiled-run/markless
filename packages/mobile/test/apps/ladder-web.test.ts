import { existsSync, readFileSync } from 'node:fs';
import {
	copyFile,
	cp,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	stat,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chromium, type Browser, type Locator, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startEchoServer } from '../../src/harness/servers/echo-server.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../../../router/test/support/fixture-build.ts';
import type { ScrollVectors } from '../../src/page/scroll.ts';
import {
	allRungFolders,
	callsText,
	describeText,
	proofsDir,
	readRung,
	selector,
	sheetStyleRungFolders,
	styleRungFolders,
	SWIPES_UNTIL,
	type LadderRung,
	type LadderStep,
	type LadderText,
} from '../../proofs/ladder.ts';

// The web column of the ladder: each rung's App.tsrx built as the page of a real router app,
// served by its production server and driven through the steps its expected.json lists.
const packagesRoot = resolve(import.meta.dirname, '../../..');
const documentSource = `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
			<meta name="viewport" content="width=device-width, initial-scale=1" />
		</head>
		<body>{children}</body>
	</Html>
}
`;

let browser: Browser;
const cleanups: Array<() => Promise<void> | void> = [];

beforeAll(async () => {
	browser = await launchBrowser(chromium);
}, 60_000);

afterAll(() => browser.close(), 60_000);

/**
 * A one-screen rung that brings no route, start path, web-only steps, document, styles, served files or components of its own shares
 * one build with the others like it, each its own page at `/<folder>`: one app per rung would repeat the same build.
 */
const owns = (folder: string, name: string) => existsSync(join(proofsDir, folder, name));
const SHARED = (folder: string, rung: LadderRung): boolean =>
	!['pages', 'document.tsrx', 'styles', 'lib', 'public', 'vite.config.ts'].some((name) => owns(folder, name)) &&
	rung.route === undefined &&
	rung.start === undefined &&
	rung.web === undefined &&
	![...styleRungFolders(), ...sheetStyleRungFolders()].includes(folder);
const sharedCleanups: Array<() => Promise<void> | void> = [];
let shared: Promise<{ origin: string; root: string }> | undefined;
const serveShared = () =>
	(shared ??= (async () => {
		const folders = allRungFolders().filter((folder) => SHARED(folder, readRung(folder)));
		return serveRung('shared', undefined, sharedCleanups, async (root) => {
			await mkdir(join(root, 'pages'), { recursive: true });
			for (const folder of folders)
				await copyFile(join(proofsDir, folder, 'App.tsrx'), join(root, 'pages', `${folder}.tsrx`));
		});
	})());
afterAll(async () => {
	for (const cleanup of sharedCleanups.splice(0).reverse()) await cleanup();
}, 60_000);

async function serveRung(
	folder: string,
	rung: LadderRung | undefined,
	owned = cleanups,
	placePages?: (root: string) => Promise<void>,
): Promise<{ origin: string; root: string }> {
	const root = await mkdtemp(join(tmpdir(), `markless-ladder-${folder}-`));
	owned.push(() => rm(root, { recursive: true, force: true }));
	if (placePages) await placePages(root);
	// A navigation rung is an app of several routes: its pages/ folder is the app's.
	else if (existsSync(join(proofsDir, folder, 'pages'))) {
		await cp(join(proofsDir, folder, 'pages'), join(root, 'pages'), { recursive: true });
	} else {
		const page = join(root, 'pages', `${rung?.route ?? 'index'}.tsrx`);
		await mkdir(dirname(page), { recursive: true });
		await copyFile(join(proofsDir, folder, 'App.tsrx'), page);
	}
	// Components a rung imports live in proofs/lib, which a page reaches as `../lib/...` from pages/ here too.
	await cp(join(proofsDir, 'lib'), join(root, 'lib'), { recursive: true });
	// An app rung may bring its own components, stylesheets, served files, API routes and document (whose stylesheet imports reach every page).
	for (const own of ['lib', 'styles', 'public', 'api'])
		if (existsSync(join(proofsDir, folder, own)))
			await cp(join(proofsDir, folder, own), join(root, own), { recursive: true });
	if (existsSync(join(proofsDir, folder, 'document.tsrx')))
		await copyFile(join(proofsDir, folder, 'document.tsrx'), join(root, 'document.tsrx'));
	else await writeFile(join(root, 'document.tsrx'), documentSource);
	// An app rung with its own Vite config builds with its plugins, as its phone build reads its stylesheets.
	const configFile = existsSync(join(proofsDir, folder, 'vite.config.ts'))
		? join(root, 'vite.config.ts')
		: undefined;
	if (configFile) await copyFile(join(proofsDir, folder, 'vite.config.ts'), configFile);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router', 'device'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	// `base.camera` comes from the headless parts, which the camera rung imports.
	await symlink(
		join(packagesRoot, 'headless/components'),
		join(root, 'node_modules/@markless/ui'),
		'dir',
	);
	// The server an app rung's api/ routes run in, as the router's build imports it.
	await symlink(join(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	// The third-party package the script ladder imports (J2), as the mobile package depends on it.
	await symlink(
		join(packagesRoot, 'mobile/node_modules/scule'),
		join(root, 'node_modules/scule'),
		'dir',
	);
	// The rungs' own dependency fixtures (J70's), which sit under proofs/node_modules so a build reads them as dependency code.
	for (const pkg of await readdir(join(proofsDir, 'node_modules')))
		await symlink(join(proofsDir, 'node_modules', pkg), join(root, 'node_modules', pkg), 'dir');
	const nodeEnv = process.env.NODE_ENV;
	// Vitest's NODE_ENV=test leaves import.meta.env.DEV true in a build.
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, ui: true, ...(configFile && { configFile }) });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	owned.push(() => server.close());
	return { origin: server.origin, root };
}

// The browser APIs `@markless/device` calls on the web, each recorded under the device call that made it.
function recordDeviceCalls() {
	const calls: string[] = [];
	(window as { __marklessDeviceCalls?: string[] }).__marklessDeviceCalls = calls;
	Object.defineProperty(Navigator.prototype, 'vibrate', {
		configurable: true,
		value: () => {
			calls.push('haptics.tap');
			return true;
		},
	});
}

// A visible text or an accessible name, the two ways a Maestro selector finds a view.
// A closed select shows its chosen option's label, as the phones draw it.
/** The field a person types into by its name: a text field, a number field (a spinbutton) or a search field (a searchbox). */
const typedField = (page: Page, name: string): Locator =>
	page
		.getByRole('textbox', { name, exact: true })
		.or(page.getByRole('spinbutton', { name, exact: true }))
		.or(page.getByRole('searchbox', { name, exact: true }));
// A text named by how it starts matches as a plain one does, each element's whole text or name beginning with it.
const named = (text: LadderText): string | RegExp =>
	typeof text === 'string' ? text : new RegExp(selector(text), 's');
const shown = (page: Page, given: LadderText): Locator => {
	const text = named(given);
	return page
		.getByText(text, { exact: true })
		.or(page.getByLabel(text, { exact: true }))
		// A control is found by its accessible name, as a phone's label for it reads: without the text of a hidden child.
		.or(page.getByRole('button', { name: text, exact: true }))
		.or(page.getByRole('link', { name: text, exact: true }))
		.or(page.getByRole('img', { name: text, exact: true }))
		// An image is found by its alt text, its accessible name, as a phone's screen reader names it.
		.or(page.getByAltText(text, { exact: true }))
		// A placeholder is on screen only while its field is empty, as a phone's hint is.
		.or(page.locator(':placeholder-shown').and(page.getByPlaceholder(text, { exact: true })))
		.or(page.getByRole('combobox').filter({ has: page.locator('option:checked').getByText(text, { exact: true }) }));
};

// The phone the style exports lay out for (Dragon's iOS viewport): a rung that scrolls scrolls here as on the phones.
const PHONE = { width: 402, height: 778 };

// On screen: drawn (not visibility: hidden) and some of it inside the viewport, not clipped away by a scrolling box, as an
// IntersectionObserver reports.
const onScreenCount = (page: Page, text: LadderText): Promise<number> =>
	shown(page, text).evaluateAll(async (elements) => {
		const seen = await Promise.all(
			elements.map(
				(element) =>
					new Promise<boolean>((resolve) => {
						if (!element.checkVisibility({ visibilityProperty: true })) return resolve(false);
						const observer = new IntersectionObserver(([entry]) => {
							observer.disconnect();
							resolve(
								entry!.intersectionRect.width * entry!.intersectionRect.height > 0,
							);
						});
						observer.observe(element);
					}),
			),
		);
		return seen.filter(Boolean).length;
	});

// A drag from one screen point to another: a wheel turn of the same length at the start point, which scrolls the box under
// it (or the page, once that box is at its end), as a finger's drag does; resolved once the scroll has ended.
async function swipe(page: Page, from: readonly [number, number], to: readonly [number, number]) {
	const at = ([x, y]: readonly [number, number]) =>
		[(x / 100) * PHONE.width, (y / 100) * PHONE.height] as const;
	const [fx, fy] = at(from);
	const [tx, ty] = at(to);
	const ended = page.evaluate(
		() =>
			new Promise<void>((resolve) => {
				document.addEventListener('scrollend', () => resolve(), {
					capture: true,
					once: true,
				});
				// Nothing scrolls when every box under the point is at its end, and then no scrollend comes.
				setTimeout(resolve, 2_000);
			}),
	);
	await page.mouse.move(fx, fy);
	await page.mouse.wheel(fx - tx, fy - ty);
	await ended;
}

// A finger's drag as Chrome's touch input takes it: down on the middle of the element showing `on`, ten moves 16 ms apart
// across 40% of the screen's width (right) or 30% of its height (up), and up.
async function drag(page: Page, on: string, direction: 'right' | 'up') {
	const box = await shown(page, on).first().boundingBox();
	if (!box) throw new Error(`"${on}" is not on screen to drag`);
	const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	const by = direction === 'right' ? { x: PHONE.width * 0.4, y: 0 } : { x: 0, y: -PHONE.height * 0.3 };
	const cdp = await page.context().newCDPSession(page);
	const at = (n: number) => [{ x: start.x + (by.x * n) / 10, y: start.y + (by.y * n) / 10 }];
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
	for (let n = 1; n <= 10; n++) {
		await page.waitForTimeout(16);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(n) });
	}
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await cdp.detach();
}

/**
 * A finger held on `on` past a phone's long-press time, then lifted. Chromium raises `contextmenu` for a held touch only
 * through its touch emulator; CDP touch input ends in a click instead.
 */
async function longPress(page: Page, on: string) {
	const box = await shown(page, on).first().boundingBox();
	if (!box) throw new Error(`"${on}" is not on screen to press`);
	const cdp = await page.context().newCDPSession(page);
	const at = {
		x: box.x + box.width / 2,
		y: box.y + box.height / 2,
		button: 'left' as const,
		clickCount: 1,
	};
	await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
	await cdp.send('Emulation.setEmitTouchEventsForMouse', {
		enabled: true,
		configuration: 'mobile',
	});
	// The emulator answers a press only after its gesture ends, and a prevented contextmenu holds that answer back.
	for (const type of ['mousePressed', 'mouseReleased'] as const) {
		void cdp.send('Input.dispatchMouseEvent', { type, ...at }).catch(() => {});
		await page.waitForTimeout(type === 'mousePressed' ? 1000 : 100);
	}
	await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: false });
	await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
	await cdp.detach();
}

async function act(page: Page, step: LadderStep) {
	const action = step.do;
	if (!action) return;
	if ('tap' in action || 'doubleTap' in action) {
		const tap = 'tap' in action ? action.tap : action.doubleTap;
		// A text that is also a control's accessible name (a label and the switch it names) taps the control, as on a phone;
		// a button named by its own text comes first, over a region its heading also names.
		const button = page.getByRole('button', { name: named(tap), exact: true });
		const labelled = page.getByLabel(named(tap), { exact: true });
		const target =
			(await button.count()) === 1
				? button
				: (await labelled.count()) === 1
					? labelled
					: shown(page, tap);
		await ('tap' in action ? target.click() : target.dblclick());
	} else if ('type' in action) {
		const field = typedField(page, action.type.field);
		if (!action.type.append) await field.fill('');
		await field.pressSequentially(action.type.text);
	} else if ('submit' in action)
		await typedField(page, action.submit).press('Enter');
	else if ('erase' in action) {
		const field = page.getByRole('textbox', { name: action.erase, exact: true });
		await field.press('End');
		await field.press('Backspace');
	}
	else if ('clear' in action) await pressCancelButton(page, action.clear);
	else if ('choose' in action)
		await page
			.getByRole('combobox', { name: action.choose.field, exact: true })
			.selectOption({ label: action.choose.option });
	else if ('relaunch' in action) await page.reload();
	else if ('back' in action) await page.goBack();
	else if ('escape' in action) await page.keyboard.press('Escape');
	else if ('tapAt' in action) {
		const size = page.viewportSize();
		if (size === null) throw new Error('the page has no viewport size');
		const x = (size.width * action.tapAt.point[0]) / 100;
		const y = (size.height * action.tapAt.point[1]) / 100;
		// The element `on` names (by accessible name or exact text) must hold Chrome's element at the point.
		const inside = await page.evaluate(
			([px, py, on]) => {
				const at = document.elementFromPoint(px as number, py as number);
				const named = [...document.querySelectorAll('*')].filter(
					(e) => e.getAttribute('aria-label') === on || e.textContent?.trim() === on,
				);
				return at !== null && named.some((e) => e.contains(at));
			},
			[x, y, action.tapAt.on] as const,
		);
		if (!inside)
			throw new Error(`Chrome's element at ${x}, ${y} is not inside the element showing "${action.tapAt.on}"`);
		await page.mouse.click(x, y);
	}
	else if ('pressBackdrop' in action) {
		// Unstyled, the backdrop has no area beside its surface to click, so the press is dispatched on the element itself.
		const backdrop = await page.locator('[overlay]:not([hidden])').last().elementHandle();
		for (const type of ['pointerdown', 'pointerup', 'click'])
			await backdrop!.dispatchEvent(type, { button: 0, isPrimary: true, pointerType: 'touch' });
	}
	else if ('drag' in action) await drag(page, action.drag.on, action.drag.direction);
	else if ('slide' in action) {
		const slider = page.getByRole('slider', { name: action.slide.field, exact: true });
		await slider.focus();
		await slider.press(action.slide.to === 'max' ? 'End' : 'Home');
	}
	else if ('longPress' in action) await longPress(page, action.longPress);
	else if ('appearance' in action) await page.emulateMedia({ colorScheme: action.appearance });
	else if ('orientation' in action) {
		const { width, height } = page.viewportSize()!;
		const [short, long] = width < height ? [width, height] : [height, width];
		await page.setViewportSize(
			action.orientation === 'portrait'
				? { width: short, height: long }
				: { width: long, height: short },
		);
	}
	else if ('swipe' in action && action.swipe !== 'up') {
		const { from, to, until } = action.swipe;
		for (let turn = 0; turn < (until ? SWIPES_UNTIL : 1); turn++) {
			if (until && (await onScreenCount(page, until)) > 0) break;
			await swipe(page, from, to);
		}
	} else if ('wait' in action) await page.clock.runFor(action.wait);
}

// A press on Chrome's own cancel button, inside the search field's user-agent shadow tree, which only DevTools reaches.
async function pressCancelButton(page: Page, name: string) {
	const field = typedField(page, name);
	await field.evaluate((element) => element.setAttribute('data-ladder-clear', ''));
	type DomNode = {
		nodeId: number;
		attributes?: string[];
		children?: DomNode[];
		shadowRoots?: DomNode[];
	};
	const cdp = await page.context().newCDPSession(page);
	try {
		const { root } = (await cdp.send('DOM.getDocument', { depth: -1, pierce: true })) as { root: DomNode };
		const all = (node: DomNode): DomNode[] => [
			node,
			...[...(node.children ?? []), ...(node.shadowRoots ?? [])].flatMap(all),
		];
		const attribute = (node: DomNode, name: string) => {
			const at = node.attributes?.indexOf(name) ?? -1;
			return at >= 0 && at % 2 === 0 ? node.attributes![at + 1] : undefined;
		};
		const input = all(root).find((node) => attribute(node, 'data-ladder-clear') !== undefined);
		const button = input
			&& all(input).find((node) => attribute(node, 'pseudo') === '-webkit-search-cancel-button');
		if (!button) throw new Error(`"${name}" has no cancel button`);
		const { model } = (await cdp.send('DOM.getBoxModel', { nodeId: button.nodeId })) as {
			model: { content: number[] };
		};
		const [x1, y1, , , x3, y3] = model.content;
		await page.mouse.click((x1! + x3!) / 2, (y1! + y3!) / 2);
	} finally {
		await cdp.detach();
		await field.evaluate((element) => element.removeAttribute('data-ladder-clear'));
	}
}

// Every expectation of a step read at one moment, so a screen the action has not reached yet cannot pass.
async function mismatches(page: Page, step: LadderStep): Promise<string[]> {
	const failed: string[] = [];
	const onScreen = (text: string) => shown(page, text).filter({ visible: true });
	for (const text of step.visible)
		if ((await onScreenCount(page, text)) === 0)
			failed.push(`${describeText(text)} is not on screen`);
	for (const text of step.absent ?? [])
		if ((await onScreenCount(page, text)) > 0) failed.push(`${describeText(text)} is on screen`);
	for (const text of step.hidden ?? []) {
		if ((await shown(page, text).count()) === 0) failed.push(`"${text}" is not on the page`);
		else if ((await onScreenCount(page, text)) > 0) failed.push(`"${text}" is on screen`);
	}
	for (const text of step.offScreen ?? []) {
		if ((await shown(page, text).count()) === 0) failed.push(`"${text}" is not on the page`);
		else if ((await onScreenCount(page, text)) > 0) failed.push(`"${text}" is on screen`);
	}
	for (const text of step.disabled ?? [])
		if ((await onScreen(text).count()) === 0 || !(await onScreen(text).first().isDisabled()))
			failed.push(`"${text}" is not a disabled control on screen`);
	for (const [name, value] of Object.entries(step.fields ?? {})) {
		const held = await typedField(page, name).inputValue();
		if (held !== value) failed.push(`field "${name}" holds "${held}"`);
	}
	if (step.title !== undefined && (await page.title()) !== step.title)
		failed.push(`the title is "${await page.title()}"`);
	if (step.calls) {
		const made = await page.evaluate(
			() => (window as { __marklessDeviceCalls?: string[] }).__marklessDeviceCalls ?? [],
		);
		if (callsText(made) !== callsText(step.calls)) failed.push(`device ${callsText(made)}`);
	}
	if (step.invalid !== undefined) {
		const message = await page.evaluate(() => {
			const focused = document.activeElement;
			return focused instanceof HTMLInputElement && !focused.validity.valid
				? focused.validationMessage
				: null;
		});
		if (message !== step.invalid)
			failed.push(`the focused field's validation message is ${JSON.stringify(message)}`);
	}
	for (const order of [step.order, step.placed]) {
		if (!order) continue;
		const tops: number[] = [];
		for (const text of order) tops.push((await onScreen(text).first().boundingBox())?.y ?? NaN);
		if (tops.some((top, index) => !(index === 0 || top > tops[index - 1]!)))
			failed.push(`order ${order.join(', ')} is not top to bottom`);
	}
	return failed;
}

// Where a step says the web differs (`onWeb`), the web is held to what it does instead.
const onWeb = (step: LadderStep): LadderStep =>
	step.onWeb
		? {
				visible: step.onWeb.visible ?? [],
				...(step.onWeb.absent ? { absent: step.onWeb.absent } : {}),
				...(step.onWeb.order ? { order: step.onWeb.order } : {}),
				...(step.title === undefined ? {} : { title: step.title }),
			}
		: step;

/** The phones' CSS sizes and ratios (Dragon's proof devices), for the web screenshots a style rung's phone shots are read against. */
const PHONES = {
	ios: { viewport: { width: 402, height: 778 }, deviceScaleFactor: 3 },
	android: { viewport: { width: 411, height: 818 }, deviceScaleFactor: 2.625 },
} as const;

// Written only when asked (MARKLESS_LADDER_SCREENSHOTS=1), so a test run leaves the proofs folder as it was.
const screenshotsWanted = process.env.MARKLESS_LADDER_SCREENSHOTS === '1';

describe.each(allRungFolders())('%s', (folder) => {
	const rung = readRung(folder);
	let origin = '';

	let built = '';
	const sharing = SHARED(folder, rung);
	const start = sharing ? `/${folder}` : (rung.start ?? '/');
	beforeAll(async () => {
		({ origin, root: built } = sharing ? await serveShared() : await serveRung(folder, rung));
		if (rung.server === 'echo') {
			const echo = await startEchoServer();
			cleanups.push(() => echo.close());
		}
	}, 240_000);

	const absent = rung.web?.absentFromOutput;
	if (absent)
		test(`${rung.name}: the web build's output has no trace of what is absent on the web`, async () => {
			const found: string[] = [];
			for (const file of await readdir(join(built, '.output'), { recursive: true })) {
				const path = join(built, '.output', file);
				if (!(await stat(path)).isFile()) continue;
				const text = await readFile(path, 'utf8');
				for (const needle of absent)
					if (text.includes(needle)) found.push(`${needle} in ${file}`);
			}
			expect(found).toEqual([]);
		});

	afterAll(async () => {
		for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
	}, 60_000);

	const styled = [...styleRungFolders(), ...sheetStyleRungFolders()].includes(folder);
	test.each(styled ? (['ios', 'android'] as const) : ([undefined] as const))(
		`${rung.name}: the web build shows every step's expected texts%s`,
		{ timeout: 60_000 },
		async (phone) => {
			const context = await browser.newContext(
				phone ? { ...PHONES[phone], colorScheme: 'light' } : { viewport: PHONE },
			);
			const shots = phone ? join(proofsDir, folder, 'screenshots', `web-${phone}`) : null;
			if (shots && screenshotsWanted) await mkdir(shots, { recursive: true });
			await context.addInitScript(recordDeviceCalls);
			const page = await context.newPage();
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(error.message));
			page.on('console', (message) => {
				if (message.type() === 'error') errors.push(message.text());
			});
			const picked = rung.pick?.map((file) => ({
				name: file.name,
				mimeType: file.type,
				buffer: Buffer.from(file.text),
			}));
			if (picked) page.on('filechooser', (chooser) => void chooser.setFiles(picked));
			if (rung.steps.some((step) => step.do && 'wait' in step.do)) await page.clock.install();
			await page.goto(`${origin}${start}`);
			if (rung.steps.some((step) => step.do && 'wait' in step.do))
				await page.clock.pauseAt(Date.now() + 60_000);
			for (const [index, authored] of (rung.web?.steps ?? rung.steps).entries()) {
				const step = {
					...authored,
					visible: [...authored.visible, ...(authored.visibleOn?.web ?? [])],
				};
				await act(page, step);
				if (step.onWeb?.leaves) {
					await expect
						.poll(() => new URL(page.url()).origin, { message: `step ${index} leaves` })
						.not.toBe(origin);
					break;
				}
				await expect
					.poll(() => mismatches(page, onWeb(step)), {
						timeout: 10_000,
						message: `step ${index}`,
					})
					.toEqual([]);
				if (shots && screenshotsWanted) {
					const action = step.do ? Object.keys(step.do)[0]! : 'launch';
					await page.screenshot({
						path: join(shots, `${String(index).padStart(2, '0')}-${action}-after.png`),
					});
				}
			}
			expect(errors).toEqual(rung.web?.consoleErrors ?? []);
			await context.close();
		},
	);
});

// The scroll vectors both hosts reproduce must be what Chrome does: each case is built as a page in Chrome, its offsets set,
// then scrollIntoView() or focus() run and every scroller's offsets read back.
describe('scroll-into-view vectors', () => {
	const vectors = JSON.parse(
		readFileSync(
			join(import.meta.dirname, '../../conformance/scroll/scroll-into-view.json'),
			'utf8',
		),
	) as ScrollVectors;
	test.each(vectors.cases.map((c) => [c.name, c] as const))(
		'%s',
		{ timeout: 30_000 },
		async (_, c) => {
			const outer = c.chain.at(-1)!;
			const context = await browser.newContext({
				viewport: { width: outer.port.width, height: outer.port.height },
			});
			const page = await context.newPage();
			const size = (b: (typeof c.chain)[number]) =>
				`width:${b.port.width + b.range.maxX}px;height:${b.port.height + b.range.maxY}px`;
			const at = (r: { x: number; y: number; width: number; height: number }) =>
				`position:absolute;left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px`;
			let html = `<div id="target" tabindex="-1" style="${at(c.target)}"></div>`;
			for (const [index, box] of c.chain.entries()) {
				const content = `<div style="position:relative;${size(box)}">${html}</div>`;
				html =
					index === c.chain.length - 1
						? content
						: `<div id="box${index}" style="${at(box.port)};overflow:auto;scrollbar-width:none">${content}</div>`;
			}
			await page.setContent(
				`<!doctype html><html style="scrollbar-width:none"><body style="margin:0">${html}</body></html>`,
			);
			const offsets = await page.evaluate(
				({ chain, align }) => {
					const scrollers = chain.map((_, index) =>
						index === chain.length - 1
							? document.scrollingElement!
							: document.getElementById(`box${index}`)!,
					);
					scrollers.forEach((s, index) =>
						s.scrollTo(chain[index]!.offset.x, chain[index]!.offset.y),
					);
					const target = document.getElementById('target')!;
					if (align.block === 'if-needed') target.focus();
					else target.scrollIntoView(align as ScrollIntoViewOptions);
					return scrollers.map((s) => ({ x: s.scrollLeft, y: s.scrollTop }));
				},
				{ chain: c.chain, align: c.align },
			);
			expect(offsets).toEqual(c.offsets);
			await context.close();
		},
	);
});
