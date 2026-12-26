// Control discovery and first-use visits: every distinct visible control on a route, each used once on a
// fresh page, with the JS requests that bringing it on screen starts, the ones made after the input, and optional V8
// coverage for the whole visit.
import { startCoverage } from './coverage.mjs';
import { pageAgent } from './page-agent.mjs';

export const VIEWPORT = { width: 1440, height: 1000 };
export const CONTROL_SELECTOR =
	'button, summary, select, textarea, input:not([type=hidden]), [role=button], [role=tab], [role=checkbox], [role=switch], [role=menuitem], [role=option]';
const TEXT_INPUT_TYPES = new Set([
	'',
	'text',
	'search',
	'email',
	'number',
	'tel',
	'url',
	'password',
]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const isJsUrl = (url) => /\.m?js(?:[?#]|$)/.test(url);

/**
 * Visible, enabled controls in document order, one per distinct key (data-testid, else role/tag plus
 * accessible label), so 200 identical row checkboxes count once. `ordinal` indexes
 * document.querySelectorAll(CONTROL_SELECTOR).
 */
export async function distinctControls(page) {
	return page.evaluate(
		({ selector, textTypes }) => {
			const seen = new Set();
			const out = [];
			const all = [...document.querySelectorAll(selector)];
			all.forEach((el, ordinal) => {
				if (el.closest('a[href]')) return;
				if (el.disabled || el.getAttribute('aria-disabled') === 'true') return;
				const box = el.getBoundingClientRect();
				if (box.width === 0 || box.height === 0) return;
				if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
					return;
				const label = (
					el.getAttribute('aria-label') ||
					el.textContent ||
					el.getAttribute('name') ||
					''
				)
					.trim()
					.replace(/\s+/g, ' ')
					.slice(0, 40);
				const testid = el.getAttribute('data-testid');
				const role = el.getAttribute('role') || el.tagName.toLowerCase();
				const key = testid ?? `${role}:${label}`;
				if (seen.has(key)) return;
				seen.add(key);
				const type = (el.getAttribute('type') ?? '').toLowerCase();
				const typed =
					el.tagName === 'TEXTAREA' ||
					(el.tagName === 'INPUT' && textTypes.includes(type));
				const kind = el.tagName === 'SELECT' ? 'select' : typed ? 'type' : 'click';
				out.push({ key, label, ordinal, kind });
			});
			return out;
		},
		{ selector: CONTROL_SELECTOR, textTypes: [...TEXT_INPUT_TYPES] },
	);
}

// Linux headless Chromium keeps its pointer at (0,0) and hovers whatever lays out there, racing the page's own listeners.
function dropHover() {
	for (const type of [
		'pointerover',
		'pointerenter',
		'pointermove',
		'pointerout',
		'pointerleave',
		'mouseover',
		'mouseenter',
		'mousemove',
		'mouseout',
		'mouseleave',
	])
		addEventListener(type, (event) => event.stopImmediatePropagation(), { capture: true });
}

// Counts the idle periods the page asks for, and keeps the browser's own function for the runner's, which must not count.
function countIdleAsks() {
	const request = globalThis.requestIdleCallback.bind(globalThis);
	const idle = (globalThis.__marklessIdle = { asked: 0, request });
	globalThis.requestIdleCallback = (callback, options) => {
		idle.asked++;
		return request(callback, options);
	};
}

// Playwright runs every evaluate as a user gesture. The router would take one made while it starts for a visitor's press and hold back its fetching ahead, so only real input activates the page.
function onlyInputActivates() {
	let input = false;
	for (const type of ['keydown', 'mousedown', 'pointerdown', 'pointerup', 'touchend'])
		addEventListener(type, (event) => (input ||= event.isTrusted), { capture: true, passive: true });
	for (const name of ['isActive', 'hasBeenActive']) {
		const { get } = Object.getOwnPropertyDescriptor(UserActivation.prototype, name);
		Object.defineProperty(UserActivation.prototype, name, {
			configurable: true,
			enumerable: true,
			get() {
				return input && get.call(this);
			},
		});
	}
}

// Runs before the page's own load listeners: the head modulepreloads with no resource entry yet when load fires.
function countLatePreloads() {
	addEventListener(
		'load',
		() => {
			globalThis.__marklessLatePreloads = [
				...document.head.querySelectorAll('link[rel="modulepreload"]'),
			].filter((link) => !performance.getEntriesByName(link.href, 'resource').length).length;
		},
		{ once: true },
	);
}

/**
 * Opens a fresh page with the benchmark page agent, JS request tracking, and optional coverage.
 * `phase` splits requests into load / scroll / input windows. `untouched` is for a visit that sends no input: no page
 * listener sees a pointer or mouse hover or move event the browser makes up, and `latePreloads()` reads how many
 * head modulepreloads had not arrived when the load event fired. `cpuSlowdown` throttles the page's CPU by that factor.
 */
export async function openPage(browser, { coverage = false, untouched = false, cpuSlowdown = 1 } = {}) {
	const context = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block' });
	await context.addInitScript(pageAgent);
	await context.addInitScript(countIdleAsks);
	await context.addInitScript(onlyInputActivates);
	if (untouched) {
		await context.addInitScript(dropHover);
		await context.addInitScript(countLatePreloads);
	}
	const page = await context.newPage();
	const cov = coverage ? await startCoverage(context, page) : null;
	if (cpuSlowdown > 1)
		await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', {
			rate: cpuSlowdown,
		});
	const state = {
		phase: 'load',
		js: { load: [], scroll: [], input: [] },
		fetched: { load: [], scroll: [], input: [] },
		errors: [],
		documents: 0,
	};
	const phaseOf = new WeakMap();
	const purposes = { load: [], scroll: [], input: [] };
	// Playwright's `networkidle` load state fires once per document, so waiting on it again after load returns at once.
	const network = { open: new Set(), started: 0, last: Date.now() };
	const done = (request) => {
		network.open.delete(request);
		network.last = Date.now();
	};
	const quiet = async (ms = 500, cap = 10000) => {
		const until = Date.now() + cap;
		while (Date.now() < until && (network.open.size > 0 || Date.now() - network.last < ms))
			await sleep(50);
	};
	page.on('requestfinished', done);
	page.on('requestfailed', done);
	page.on('pageerror', (e) => state.errors.push(String(e?.message ?? e).slice(0, 300)));
	page.on('request', (request) => {
		network.open.add(request);
		network.started++;
		network.last = Date.now();
		if (request.isNavigationRequest() && request.frame() === page.mainFrame())
			state.documents++;
		if (!isJsUrl(request.url())) return;
		state.js[state.phase].push(request.url());
		phaseOf.set(request, state.phase);
		const purpose = request.headerValue('sec-purpose').then((purpose) => [request.url(), purpose]);
		// Only a caller asking for this phase's requests awaits it; a page closed first must not leave it unhandled.
		purpose.catch(() => {});
		purposes[state.phase].push(purpose);
	});
	// `fetched` keeps the requests that went to the network; one the HTTP cache answered transfers no bytes and costs no round trip.
	page.on('requestfinished', async (request) => {
		const phase = phaseOf.get(request);
		if (!phase) return;
		const sizes = await request.sizes().catch(() => null);
		if (!sizes || sizes.responseHeadersSize + sizes.responseBodySize > 0)
			state.fetched[phase].push(request.url());
	});
	page.on('requestfailed', (request) => {
		const phase = phaseOf.get(request);
		if (phase) state.fetched[phase].push(request.url());
	});
	return {
		page,
		state,
		coverage: cov,
		async goto(url) {
			await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
			await page.waitForFunction(() => document.readyState === 'complete');
			state.documents = 0;
		},
		// Idle-time work (link and block prefetches) can chain idle periods, some without a request; settled is a round of at least 300 ms that starts no request and asks for no further idle period.
		async idle(rounds = 20) {
			const asked = () => page.evaluate(() => globalThis.__marklessIdle.asked).catch(() => 0);
			for (let round = 0; round < rounds; round++) {
				const before = network.started;
				const askedBefore = await asked();
				await page
					.evaluate(
						() =>
							new Promise((resolve) =>
								globalThis.__marklessIdle.request(
									() =>
										globalThis.scheduler?.postTask
											? globalThis.scheduler.postTask(resolve, { priority: 'background' })
											: resolve(),
									{ timeout: 5000 },
								),
							),
					)
					.catch(() => {});
				await sleep(300);
				await quiet();
				if (network.started === before && (await asked()) === askedBefore) return;
			}
		},
		async settle(ms = 300) {
			await quiet();
			await sleep(ms);
			await quiet();
		},
		latePreloads() {
			return page.evaluate(() => globalThis.__marklessLatePreloads);
		},
		// Every JS URL of a phase the page itself requested, cache hits included: a `<link rel="prefetch">` request carries `Sec-Purpose: prefetch`.
		async ownRequests(phase) {
			const requested = await Promise.all(purposes[phase]);
			return new Set(requested.filter(([, purpose]) => purpose !== 'prefetch').map(([url]) => url));
		},
		async close() {
			await cov?.stop();
			await context.close().catch(() => {});
		},
	};
}

/** One untimed step in the runner's case shape (click / focus / press / insertText / selectAll / waitFor). */
export async function runStep(page, step, timeout = 10000) {
	if (step.click) {
		const target = page.locator(step.click.selector).nth(step.click.nth ?? 0);
		for (let i = 0; i < (step.times ?? 1); i++) await target.click({ timeout });
	} else if (step.focus) {
		await page
			.locator(step.focus.selector)
			.nth(step.focus.nth ?? 0)
			.focus({ timeout });
	} else if (step.selectAll) await page.keyboard.press('ControlOrMeta+A');
	else if (step.press) await page.keyboard.press(step.press);
	else if (step.insertText !== undefined) await page.keyboard.insertText(step.insertText);
	else if (step.waitFor) await waitForExpect(page, step.waitFor, timeout);
	else throw new Error(`unsupported step ${JSON.stringify(step)}`);
}

export async function waitForExpect(page, predicates, timeout = 10000) {
	await page.waitForFunction((p) => window.__bench?.check(p) ?? false, predicates, {
		timeout,
		polling: 'raf',
	});
}

/** Where a press on the element lands: the middle of what the window shows of it, and what lies on top there. */
function pressPlace(element) {
	const box = [...element.getClientRects()].find(({ width, height }) => width * height > 0.99) ?? element.getBoundingClientRect();
	const middle = (from, to, end) => (Math.max(from, 0) + Math.min(to, end)) / 2;
	const x = middle(box.left, box.right, innerWidth);
	const y = middle(box.top, box.bottom, innerHeight);
	const hit = document.elementFromPoint(x, y);
	return { x, y, onTop: element.contains(hit) || hit?.closest('label')?.control === element ? null : (hit?.outerHTML.slice(0, 80) ?? 'nothing') };
}

/**
 * Scrolls until a press can reach the control, and sends it nothing: Playwright's click would scroll again when its
 * first try misses, and its trial click still reaches a listener the page put on the window first.
 */
async function reachControl(page, control, timeout = 5000) {
	const el = page.locator(CONTROL_SELECTOR).nth(control.ordinal);
	await el.scrollIntoViewIfNeeded({ timeout }).catch(() => {});
	for (const block of ['end', 'center', 'start']) {
		if ((await el.evaluate(pressPlace, undefined, { timeout })).onTop === null) return;
		await el.evaluate(async (element, block) => {
			element.scrollIntoView({ block, behavior: 'instant' });
			await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
		}, block);
	}
}

/**
 * Uses one control the way a reader first would: click it, type one character into text fields, and
 * pick another option in a select (whose native popup takes no page clicks).
 */
export async function useControl(page, control, timeout = 5000) {
	const el = page.locator(CONTROL_SELECTOR).nth(control.ordinal);
	if (control.kind === 'select') {
		const values = await el.evaluate((select) => [...select.options].map((o) => o.value));
		const current = await el.inputValue();
		await el.selectOption(values.find((value) => value !== current) ?? current, { timeout });
		return;
	}
	// By mouse, not by locator: this press must not scroll the page.
	const { x, y, onTop } = await el.evaluate(pressPlace, undefined, { timeout });
	if (onTop !== null) throw new Error(`a press lands on ${onTop} instead`);
	await page.mouse.click(x, y);
	if (control.kind === 'type') await page.keyboard.type('a');
}

/**
 * Every distinct control on `url`, each first-used on its own fresh page, once it is on screen and what coming on
 * screen started has finished. Returns per-control JS requests that scrolling to it started, those made after the input, page errors, whether the input loaded a new document, and (with coverage) the
 * whole visit's coverage.
 */
export async function firstUseSweep(
	browser,
	url,
	{ coverage = false, settleMs = 400, concurrency = 4 } = {},
) {
	const probe = await openPage(browser);
	let controls;
	let loadJs;
	try {
		await probe.goto(url);
		controls = await distinctControls(probe.page);
		loadJs = [...probe.state.js.load];
	} finally {
		await probe.close();
	}
	const results = Array.from({ length: controls.length });
	let next = 0;
	const worker = async () => {
		while (next < controls.length) {
			const index = next++;
			results[index] = await firstUse(browser, url, controls[index], { coverage, settleMs });
		}
	};
	await Promise.all(Array.from({ length: Math.min(concurrency, controls.length) }, worker));
	return { url, loadJs, controls: results };
}

async function firstUse(browser, url, control, { coverage, settleMs }) {
	const visit = await openPage(browser, { coverage });
	try {
		await visit.goto(url);
		const current = (await distinctControls(visit.page)).find((c) => c.key === control.key);
		if (!current)
			return { ...control, missing: true, scrollJs: [], inputJs: [], errors: [...visit.state.errors] };
		await visit.idle();
		visit.state.phase = 'scroll';
		await reachControl(visit.page, current).catch(() => {});
		await visit.idle();
		// What came on screen may have added controls above this one.
		const shown = (await distinctControls(visit.page)).find((c) => c.key === control.key) ?? current;
		visit.state.phase = 'input';
		let inputError = null;
		await useControl(visit.page, shown).catch(
			(e) => (inputError = String(e.message).split('\n')[0].slice(0, 200)),
		);
		await visit.settle(settleMs);
		return {
			...control,
			scrollJs: [...visit.state.fetched.scroll],
			inputJs: [...visit.state.fetched.input],
			navigated: visit.state.documents > 0,
			inputError,
			errors: [...visit.state.errors],
			coverage: coverage ? await visit.coverage.take() : undefined,
		};
	} finally {
		await visit.close();
	}
}
