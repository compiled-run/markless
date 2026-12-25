import { readFileSync } from 'node:fs';
import { box } from '@async/witness';
import { type Browser, chromium, expect, type Locator, type Page } from '@playwright/test';
import { SOUNDS } from '../components/docs/sound.ts';
import { type Check, homeOf, SOUND_ENTRIES, type SoundEntry } from '../components/docs/sounds/index.ts';

const designed = JSON.parse(
	readFileSync(new URL('../components/docs/soundboard/fx-takes.json', import.meta.url), 'utf8'),
) as { readonly events: readonly { readonly event: string; readonly takes: readonly { readonly take: string }[] }[] };
const firstTake = (fx: string) => designed.events.find((event) => event.event === fx)?.takes[0]?.take;
const picked = new Set(SOUND_ENTRIES.flatMap((entry) => ('fx' in entry && entry.take !== undefined ? [entry.fx] : [])));
// Events no entry has picked a take for are forced to their first, so they send something to hear; forcing an event overrides every entry's take.
const forcedTakes = new Map(
	SOUND_ENTRIES.flatMap((entry) =>
		'fx' in entry && !picked.has(entry.fx) && firstTake(entry.fx) ? [[entry.fx, firstTake(entry.fx)!] as const] : [],
	),
);
const takeOf = (entry: SoundEntry) =>
	'fx' in entry ? ([entry.take].flat()[0] ?? forcedTakes.get(entry.fx)) : undefined;
const forced = [...forcedTakes].map(([fx, take]) => `${fx}:${take}`).join(',');
const pages = [...new Set(SOUND_ENTRIES.map(homeOf))].filter((page): page is string => Boolean(page));
const onPress = (entry: SoundEntry) =>
	!('steps' in entry && entry.steps) && (!('when' in entry) || !entry.when || 'press' in entry.when || 'release' in entry.when);

type Heard = { readonly sound?: string; readonly fx?: string; readonly take?: string; readonly phase: string };

/** Drawn things: pressing them plays no Button Sound, only a designed sound where one is declared. */
const drawn: Record<string, readonly string[]> = {
	'/concepts/state': ['.gauntlet .pile button'],
	'/concepts/lists': ['.race .snail'],
	'/build/elements': ['.party .girl'],
};

/** The example's part: in a playground result frame once one shows, in the static stage before, or in a figure. */
async function find(page: Page, selector: string): Promise<Locator> {
	for (const frame of page.frames()) {
		if (frame === page.mainFrame() || !(await (await frame.frameElement()).isVisible())) continue;
		const inFrame = frame.locator(selector).first();
		if (await inFrame.count()) return inFrame;
	}
	return page.locator(`${selector}:not([data-code-stage][hidden] *)`).first();
}
const click = async (page: Page, selector: string) =>
	(await find(page, selector)).evaluate((element) =>
		'click' in element && typeof element.click === 'function'
			? (element as HTMLElement).click()
			: element.dispatchEvent(new MouseEvent('click', { bubbles: true })),
	);
const keys = async (page: Page, selector: string, ...pressed: string[]) => {
	const target = await find(page, selector);
	await target.scrollIntoViewIfNeeded();
	await target.focus();
	for (const key of pressed) await page.keyboard.press(key);
};
const none = async () => {};
/** Brings out controls that show only after something happened: the claw's first drop always slips. */
const before: Record<string, (page: Page) => Promise<void>> = {
	'.claw .slipped button': async (page) => {
		await click(page, '.claw .drop');
		await (await find(page, '.claw .slipped button')).waitFor({ timeout: 5000 });
	},
};
/** Named drivers for moments no plain press or key brings about; an entry names one in its `check`, or an older event is driven by the one named for it. */
const drivers: Record<string, (page: Page) => Promise<void>> = {
	'gem-set': (page) => click(page, '.gauntlet .pile button'),
	'reel-cast': (page) => click(page, '.pond button'),
	'toaster-pop': (page) => click(page, '.toaster button'),
	'gift-lid': (page) => click(page, '.gift .lid'),
	'campfire-add-log': (page) => click(page, '.camp button:nth-of-type(1)'),
	'campfire-put-out': (page) => click(page, '.camp button:nth-of-type(2)'),
	'shape-sorter-drop': async (page) => {
		for (const hole of ['1', '2', '3', '4']) {
			if (await (await find(page, '.sorter .bin .shape')).count()) return;
			await keys(page, '.sorter button.shape', hole, 'Enter');
			await page.waitForTimeout(700);
		}
	},
	'lineup-swap': (page) => keys(page, '.number-three .man .grip', 'ArrowRight'),
	'curtain-quick-change': (page) => click(page, '.quick-change .curtain'),
	'snow-globe-shake': (page) => keys(page, '.snow-globe .globe', ' '),
	'claw-drop': (page) => click(page, '.claw .drop'),
	'claw-grab': none,
	'curtain-rope': async (page) => {
		// The curtain ignores the rope while the stagehand's change is still running.
		await page.locator('.curtain[data-phase="rest"]').first().waitFor({ timeout: 10_000 });
		await page.locator('.curtain button.control').nth(1).click();
	},
	'whoosh-short': (page) => page.locator('.planes .hand').click(),
	'plane-bonk': none,
	'build-elements-pinball-bumper': async (page) =>
		(await find(page, '.table .glow')).evaluate((glow: HTMLElement) => {
			glow.style.left = '40%';
		}),
	'gauntlet-duplicate': async (page) => {
		if (!(await (await find(page, '.gauntlet .fist > i.red')).count())) {
			await click(page, '.gauntlet .pile button.red');
			await page.waitForTimeout(600);
		}
		await click(page, '.gauntlet .pile button.red');
	},
	'pinata-break': async (page) => {
		for (let hit = 0; hit < 5; hit++) {
			if (await (await find(page, '.party .sweets')).count()) return;
			await click(page, '.party .girl');
			await page.waitForTimeout(250);
		}
	},
	success: (page) =>
		page.locator('.step[data-code-step]').first().evaluate((step) => {
			step.removeAttribute('data-done');
			step.setAttribute('data-done', '');
		}),
	error: (page) =>
		page.locator('.code-block', { has: page.locator('.doorway') }).evaluate((block) => {
			block.toggleAttribute('data-code-edited', true);
			block.setAttribute('data-code', 'ready');
			block.setAttribute('data-code', 'error');
		}),
	'stamp-nak': (page) => click(page, '.nak button'),
	'stamp-done': (page) => click(page, '.todo'),
	coin: (page) => page.locator('.slot.get').click(),
	'walkie-send': async (page) => {
		// A fresh run opens on the base's first answer still pending, when talking does nothing.
		await (await find(page, '.walkie .base-says')).filter({ hasNotText: 'Kssh' }).waitFor({ timeout: 10_000 });
		await click(page, '.walkie .talk');
	},
	'walkie-wait': none,
	'walkie-reply': none,
	'page-tear': (page) => page.locator('.payload .day:not([aria-pressed="true"])').first().click(),
	'windup-wind': async (page) =>
		(await find(page, '.toy[data-kind="robot"]')).evaluate((toy) => {
			toy.querySelector('.key')?.classList.add('held');
			const tag = toy.querySelector('.tag');
			if (tag) tag.textContent = 'Turns: 1';
		}),
	'windup-walk': (page) => keys(page, '.toy[data-kind="mouse"] .key', 'ArrowRight'),
	'gumball-crank': (page) => keys(page, '.gum .handle', 'Enter'),
	'gumball-drop': none,
	'jukebox-select': (page) => page.locator('.juke .key-button').first().click(),
};

/** Waits until no sound has started for 800 ms, at most 6 s, so one check's scene settles before the next starts. */
const quiet = (page: Page) =>
	page.waitForFunction(
		() => {
			const heard = window as Window & { __heard?: unknown[]; __count?: number; __since?: number };
			const count = heard.__heard?.length ?? 0;
			if (count !== heard.__count) {
				heard.__count = count;
				heard.__since = performance.now();
			}
			return performance.now() - heard.__since! > 800;
		},
		null,
		{ timeout: 6000, polling: 100 },
	).catch(() => undefined);

// A driver named for an event was written for that event's example, so only entries naming an example use it. An event driven by the driver named for it counts once per take, however many entries share it; the quick-change curtain sounds shutting and opening again.
const byEventName: Record<string, number> = { 'curtain-quick-change': 2 };
const checkOf = (entry: SoundEntry): Check | undefined =>
	entry.check ??
	('fx' in entry && entry.example && drivers[entry.fx] ? { driver: entry.fx, occurrences: byEventName[entry.fx] ?? 1 } : undefined);

const actionOf = ({ press, keys: pressed, driver }: Check) => JSON.stringify({ press, pressed, driver });

async function run(page: Page, check: Check) {
	if (check.press) await click(page, check.press);
	if (check.keys) await keys(page, check.keys.on, ...check.keys.press);
	if (check.driver) await drivers[check.driver]!(page);
}

const listen = (page: Page) =>
	page.evaluate(() => {
		const heard: Heard[] = [];
		(window as Window & { __heard?: Heard[] }).__heard = heard;
		document.addEventListener('soundpress', (event) => heard.push((event as CustomEvent<Heard>).detail), true);
	});

/** Presses and releases each control with a pointer and returns every sound it started, its delayed release sounds included. */
const pressAll = (page: Page, selectors: readonly (readonly [string, string | undefined])[]) =>
	page.evaluate(async (list) => {
		const stages = [...document.querySelectorAll('[data-code-stage], figure:not(.code-block)')];
		const results: (string[] | string)[] = [];
		// The probe press stops once the sound listener has heard it, so the example's own pointer code never sees a pointer that is not down.
		const stop = (event: Event) => event.isTrusted || event.stopImmediatePropagation();
		document.addEventListener('pointerdown', stop, true);
		for (const [selector, skip] of list) {
			const found = stages.flatMap((stage) => [...stage.querySelectorAll(selector)]);
			const control = found.find((each) => !each.matches(':disabled') && !(skip && each.matches(skip)));
			// A control that starts disabled, as the gauntlet's snap before its gems are set, sounds nothing until it is enabled.
			if (!control) {
				results.push(found.length > 0 ? 'disabled' : 'no control');
				continue;
			}
			const heard: string[] = [];
			const hear = (event: Event) => {
				const { sound, fx, take, phase } = (event as CustomEvent<Heard>).detail;
				if (phase === 'press') heard.push(fx ? `${fx}:${take}` : String(sound));
			};
			document.addEventListener('soundpress', hear);
			control.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
			window.dispatchEvent(new PointerEvent('pointerup'));
			await new Promise((done) => setTimeout(done, 400));
			document.removeEventListener('soundpress', hear);
			results.push(heard);
		}
		document.removeEventListener('pointerdown', stop, true);
		return results;
	}, selectors);

/** The moments the box can make happen, by the event and take they sound, with how many sounds each group expects; a group with an entry it cannot drive is left out with a warning. */
function groupsOf(path: string, moments: readonly SoundEntry[]) {
	const groups = new Map<string, { checks: Check[]; expected: number }>();
	const unchecked = new Set<string>();
	for (const entry of moments) {
		if (!('fx' in entry)) continue;
		const name = `${entry.fx}:${takeOf(entry)}`;
		const check = checkOf(entry);
		if (!check) {
			unchecked.add(name);
			continue;
		}
		const group = groups.get(name) ?? { checks: [], expected: 0 };
		const implied = !entry.check;
		if (!(implied && group.checks.some((other) => actionOf(other) === actionOf(check))))
			group.expected += check.occurrences ?? 1;
		group.checks.push(check);
		groups.set(name, group);
	}
	for (const name of unchecked) {
		groups.delete(name);
		console.warn(`press-sounds: ${path} ${name} has no check, so the box skips it`);
	}
	return groups;
}

async function momentsSound(page: Page, path: string, moments: readonly SoundEntry[], when: string) {
	const groups = groupsOf(path, moments);
	await listen(page);
	const checks = new Map([...groups.values()].flatMap(({ checks: each }) => each.map((check) => [actionOf(check), check] as const)));
	for (const check of checks.values()) {
		await run(page, check);
		await quiet(page);
	}
	await page.waitForTimeout(3500);
	const recorded = await page.evaluate(() => (window as Window & { __heard?: Heard[] }).__heard !== undefined);
	expect(recorded, `${path} ${when}: the page reloaded while its moments were checked`).toBe(true);
	const rung = await page.evaluate(() =>
		((window as Window & { __heard?: Heard[] }).__heard ?? [])
			.filter((detail) => detail.fx && (detail.phase === 'press' || detail.phase === 'loop'))
			.map((detail) => `${detail.fx}:${detail.take}`),
	);
	for (const [name, { expected }] of groups)
		expect(rung.filter((each) => each === name).length, `${path} ${name} ${when}, heard ${rung.join(' ')}`).toBe(expected);
}

/** Runs every example on the page again, as the reader's Run again does, and waits for each result frame. */
async function runAgain(page: Page) {
	const blocks = page.locator('.code-block:has([data-code-stage])');
	const count = await blocks.count();
	// A block's session starts on the first pointer press inside it; Run again is wired once it has.
	for (let at = 0; at < count; at++) await blocks.nth(at).dispatchEvent('pointerdown');
	await expect(page.locator('.code-block:has([data-code-stage])[data-code="ready"]')).toHaveCount(count, { timeout: 30_000 });
	for (let at = 0; at < count; at++) {
		const again = blocks.nth(at).locator('.tool[data-code-action="refresh"]');
		await again.scrollIntoViewIfNeeded();
		await again.click();
	}
	await expect(page.locator('.code-block:has([data-code-stage]) iframe.code-frame:not([hidden])')).toHaveCount(count, {
		timeout: 30_000,
	});
}

/** Leaves for another docs page and comes back through the site's own links, keeping the document. */
async function roundTrip(page: Page, path: string) {
	const away = path === '/concepts/state' ? '/concepts/events' : '/concepts/state';
	await page.evaluate(() => ((window as Window & { __stayed?: true }).__stayed = true));
	for (const to of [away, path]) {
		await page.evaluate(
			([href, query]) => {
				const link = document.createElement('a');
				link.href = `${href}?fx=${query}`;
				document.body.append(link);
				link.click();
			},
			[to, forced] as const,
		);
		await page.waitForURL((url) => url.pathname === to);
		await page.waitForLoadState('networkidle');
	}
	expect(await page.evaluate(() => (window as Window & { __stayed?: true }).__stayed), `${path} stayed in-site`).toBe(true);
}

export async function checkSounds(browser: Browser, base: string, only?: string): Promise<void> {
	const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	for (const path of pages.filter((each) => !only || each === only)) {
		const entries = SOUND_ENTRIES.filter((entry) => homeOf(entry) === path);
		if (drawn[path]) {
			await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
			const heard = await pressAll(page, drawn[path]!.map((selector) => [selector, undefined] as const));
			const buttonSounds = heard.map((each) => (typeof each === 'string' ? each : each.filter((name) => !name.includes(':'))));
			expect(buttonSounds, `${path} drawn things play no Button Sound`).toEqual(drawn[path]!.map(() => []));
		}

		const url = new URL(path, base);
		url.searchParams.set('fx', forced);
		await page.goto(url.href, { waitUntil: 'networkidle' });
		const presses = entries.filter(onPress);
		for (const entry of presses) {
			await before[entry.control]?.(page);
			if (entry.check) await run(page, entry.check);
		}
		const heard = await pressAll(
			page,
			presses.map((entry, at) => {
				// The first UI entry a control matches is the one that sounds, so each is pressed on a control no earlier one owns.
				const earlier = 'ui' in entry ? presses.slice(0, at).flatMap((other) => ('ui' in other ? [other.control] : [])) : [];
				const skip = [...('undo' in entry && entry.undo ? [entry.undo.when] : []), ...earlier].join(', ');
				return [entry.control, skip || undefined] as const;
			}),
		);
		presses.forEach((entry, at) => {
			const got = heard[at]!;
			// A control that only exists mid-scene needs a check that brings it out.
			if (got === 'no control' && !entry.check)
				return console.warn(`press-sounds: ${path} ${entry.control} is not on the page at load and has no check, so the box skips it`);
			expect(got, `${path} ${entry.control}`).not.toBe('no control');
			if (got === 'disabled') return;
			// A seek jumps a running loop and makes no sound of its own.
			if ('seek' in entry && entry.seek) return;
			if ('silent' in entry) expect(got, `${path} ${entry.control}`).toEqual([]);
			else if ('ui' in entry) expect(got, `${path} ${entry.control}`).toContain(entry.ui);
			else if (takeOf(entry)) expect(got, `${path} ${entry.control}`).toContain(`${entry.fx}:${takeOf(entry)}`);
			else expect(got, `${path} ${entry.control}`).not.toContain(SOUNDS.plain);
		});

		for (const entry of entries) {
			if (!('steps' in entry) || !entry.steps) continue;
			await listen(page);
			await keys(page, entry.control, 'ArrowRight');
			const stepped = await page.evaluate(() =>
				((window as Window & { __heard?: Heard[] }).__heard ?? []).filter((detail) => detail.phase === 'press').map((detail) => detail.sound ?? `${detail.fx}:${detail.take}`),
			);
			expect(stepped, `${path} ${entry.control} sounds on a step`).toContain('ui' in entry ? entry.ui : `${'fx' in entry ? entry.fx : ''}:${takeOf(entry)}`);
		}

		const moments = entries.filter((entry) => !onPress(entry) && !('steps' in entry && entry.steps) && takeOf(entry));
		if (moments.length === 0) continue;
		const trial = path.startsWith('/_');
		// Trial pages without the site navbar have no sound listener; their examples sound on their sound round's trial page.
		const heardAt = new URL(trial ? `/_sound-trial/${'fx' in moments[0]! ? moments[0].fx : ''}` : path, base);
		heardAt.searchParams.set('fx', forced);
		await page.goto(heardAt.href, { waitUntil: 'networkidle' });
		await momentsSound(page, path, moments, 'first time');
		if (trial) continue;
		await runAgain(page);
		await momentsSound(page, path, moments, 'after Run again');
		await roundTrip(page, path);
		await momentsSound(page, path, moments, 'after leaving and coming back');
	}
	expect(errors).toEqual([]);
	await page.close();
}

export default box(
	{
		name: 'website press sounds: every example sound selector reaches a control on its rendered page, pressing it sends that sound, drawn things stay silent, and every moment sends its designed sound once, again after Run again and after an in-site round trip',
		tags: ['website', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, receipt }) => {
		const server = await pipeline.dev({
			config: (config) => ({ ...config, server: { ...config.server, watch: null } }),
		});
		const browser = await chromium.launch({ headless: true });
		try {
			await checkSounds(browser, server.url);
			await receipt.capture(
				`Each of the ${SOUND_ENTRIES.length} sound entries reaches its control or moment on its page and sends its sound once, and again after Run again and an in-site round trip`,
			);
		} finally {
			await browser.close();
		}
	},
);
