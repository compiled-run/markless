import { readFileSync } from 'node:fs';
import { box } from '@async/witness';
import { type Browser, chromium, expect, type Locator, type Page } from '@playwright/test';
import { SOUNDS } from '../components/docs/sound.ts';
import { type Check, homeOf, SOUND_ENTRIES, type SoundEntry } from '../components/docs/sounds/index.ts';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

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
	'fx' in entry ? (entry.take === undefined ? forcedTakes.get(entry.fx) : String(entry.take)) : undefined;
const forced = [...forcedTakes].map(([fx, take]) => `${fx}:${take}`).join(',');
// A draft page (`/_…`) is never published, and the sound rounds that played its moments are not in the repo.
const pages = [...new Set(SOUND_ENTRIES.map(homeOf))].filter((page): page is string => Boolean(page) && !page!.startsWith('/_'));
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
/** The part once its document listens: an example's own frame starts listening once the frame is seen, and the part itself may do something the moment it is. */
async function listening(page: Page, selector: string): Promise<Locator> {
	const target = await find(page, selector);
	await target.evaluate(async ({ ownerDocument }) => {
		ownerDocument.defaultView?.frameElement?.scrollIntoView({ behavior: 'instant', block: 'center' });
		for (let tries = 0; tries < 50 && !('__soundPresses' in ownerDocument); tries++) await new Promise((done) => setTimeout(done, 100));
	});
	return target;
}
const click = async (page: Page, selector: string) =>
	(await listening(page,selector)).evaluate((element) => {
		// An example off the screen is silent.
		element.scrollIntoView({ behavior: 'instant', block: 'center' });
		if ('click' in element && typeof element.click === 'function') (element as HTMLElement).click();
		else element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
	});
/** Drags the camper on the left by a share of the scene's width and lets go after `rest` ms. */
const dragCamper = async (page: Page, by: { readonly x: number; readonly y: number }, rest: number) => {
	const scene = await listening(page,'.night-isle');
	await scene.evaluate((element) => {
		element.scrollIntoView({ behavior: 'instant', block: 'center' });
		element.ownerDocument.defaultView?.frameElement?.scrollIntoView({ behavior: 'instant', block: 'center' });
	});
	const camper = scene.locator('.islander[data-mode="rest"] .body[aria-label="Pip"]');
	await camper.waitFor({ timeout: 10_000 });
	// In a result frame the scene puts everyone back in place some time after it is on screen, and a throw it interrupts is lost. A hop that has come and gone means that is over.
	if (await scene.evaluate((element) => element.ownerDocument.defaultView?.frameElement != null)) {
		const hopping = scene.locator('.islander[data-mode="hop"] .body[aria-label="Pip"]');
		// He may be put back before the hop is ever drawn; then he is asked again.
		await expect(async () => {
			await scene.locator('.body[aria-label="Pip"]').press('Enter');
			await hopping.waitFor({ timeout: 1000 });
		}).toPass({ timeout: 10_000 });
		await camper.waitFor({ timeout: 10_000 });
	}
	const width = (await scene.boundingBox())!.width;
	const at = (await camper.boundingBox())!;
	const from = { x: at.x + at.width / 2, y: at.y + at.height / 2 };
	// Each event carries its own time, so a flick stays a flick on a machine too slow to deliver it as one.
	const input = await page.context().newCDPSession(page);
	const began = Date.now();
	const send = (type: 'mouseMoved' | 'mousePressed' | 'mouseReleased', share: number, after: number) =>
		input.send('Input.dispatchMouseEvent', {
			type,
			x: from.x + by.x * width * share,
			y: from.y + by.y * width * share,
			button: 'left',
			buttons: type === 'mouseReleased' ? 0 : 1,
			clickCount: type === 'mouseMoved' ? 0 : 1,
			timestamp: (began + after) / 1000,
		});
	await page.mouse.move(from.x, from.y);
	await send('mousePressed', 0, 0);
	for (let step = 1; step <= 6; step++) await send('mouseMoved', step / 6, step * 10);
	await page.waitForTimeout(rest);
	await send('mouseReleased', 1, 70 + rest);
	await input.detach();
};
const keys = async (page: Page, selector: string, ...pressed: string[]) => {
	const target = await listening(page,selector);
	// In one step: a list may replace the control while the box waits for it to hold still.
	await target.evaluate((element) => {
		element.scrollIntoView({ behavior: 'instant', block: 'center' });
		(element as HTMLElement | SVGElement).focus({ preventScroll: true });
	});
	for (const key of pressed) await page.keyboard.press(key);
};
const setWireframe = async (page: Page, on: boolean) => {
	const box = '.debug-scene .panel input[type="checkbox"]';
	if ((await (await find(page, box)).isChecked()) === on) {
		await click(page, box);
		await page.waitForTimeout(400);
	}
	await click(page, box);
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
	// The square hole takes every shape, so one press is one drop, however long the first press loads its code.
	'shape-sorter-drop': async (page) => {
		if (await (await find(page, '.sorter .bin .shape')).count()) return;
		await keys(page, '.sorter button.shape', '1', 'Enter');
		await expect.poll(async () => (await find(page, '.sorter .bin .shape')).count()).toBeGreaterThan(0);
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
			glow.scrollIntoView({ behavior: 'instant', block: 'center' });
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
		page.locator('.code-block', { hasText: 'class="mat"' }).evaluate((block) => {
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
	// The caddie takes no other club while a shot is under way.
	...Object.fromEntries(
		['driver', 'iron', 'putter', 'chicken'].map((club) => [
			`caddie-${club}`,
			async (page: Page) => {
				await page.locator(".links-caddie-clean-1 .course[data-phase='']").waitFor({ timeout: 15_000 });
				await click(page, `.links-caddie-clean-1 .club[data-id="${club}"]`);
			},
		]),
	),
	'starhop-tap': async (page) => (await listening(page,'.starhop .ship')).click(),
	'starhop-rings': async (page) => {
		const at = async () => (await find(page, '.starhop')).getAttribute('data-at');
		for (let from = await at(), hop = 0; hop < 4; hop++, from = await at()) {
			await drivers['starhop-tap']!(page);
			await expect.poll(at).not.toBe(from);
			if ((await at()) === 'hoop') return;
			await page.waitForTimeout(700);
		}
	},
	// A quick flick to the left lands in the sea; held still at the top, he falls onto the sand.
	'camp-throw': (page) => dragCamper(page, { x: -0.1, y: -0.25 }, 0),
	'camp-drop': (page) => dragCamper(page, { x: 0.15, y: -0.62 }, 300),
	'camp-dawn': async (page) => {
		await (await find(page, '.night-isle[data-night="true"]')).waitFor({ timeout: 5000 });
		await keys(page, '.night-isle .sun', 'Enter');
	},
	// A shared() value outlives a page change, so the switch may still be on.
	'wireframe-on': (page) => setWireframe(page, true),
	'wireframe-off': (page) => setWireframe(page, false),
	// The rival throws at random; paper beats this rock, so the visitor gets no pass.
	'dojo-lose': async (page) =>
		(await find(page, '.gate-dojo .card[data-hand="rock"]')).evaluate((card: HTMLElement) => {
			card.scrollIntoView({ behavior: 'instant', block: 'center' });
			(card.ownerDocument.defaultView as Window & typeof globalThis).Math.random = () => 0.5;
			card.click();
		}),
	// He walks nowhere while a round is still playing.
	'dojo-tea': async (page) => {
		await expect.poll(async () => (await find(page, '.gate-dojo')).getAttribute('data-phase'), { timeout: 15_000 }).toMatch(/^(done)?$/);
		await click(page, '.gate-dojo .hall[data-id="tea"]');
	},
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

/** Opens a page as a reader does: the pointer comes over it before anything is pressed, and that starts the sound listener. */
async function open(page: Page, url: string) {
	await page.goto(url, { waitUntil: 'networkidle' });
	await page.evaluate(() => void window.dispatchEvent(new PointerEvent('pointerover')));
}

const listen = (page: Page) =>
	page.evaluate(() => {
		const heard: Heard[] = [];
		(window as Window & { __heard?: Heard[] }).__heard = heard;
		document.addEventListener('soundpress', (event) => heard.push((event as CustomEvent<Heard>).detail), true);
	});

type Beating = Window & { __beats?: Record<string, number> };
/** Counts, from now on, the beats the animations of elements matching `control` run. */
const countBeats = (page: Page, control: string) =>
	page.evaluate((selector) => {
		const beats: Record<string, number> = ((window as Beating).__beats ??= {});
		const counted = selector in beats;
		beats[selector] = 0;
		if (counted) return;
		const frames = [...document.querySelectorAll<HTMLIFrameElement>('iframe.code-frame')].flatMap((frame) => frame.contentDocument ?? []);
		for (const each of [document, ...frames])
			each.addEventListener('animationiteration', (event) => (event.target as Element).matches(selector) && beats[selector]!++, true);
	}, control);
const beatsOf = (page: Page, control: string) => page.evaluate((selector) => (window as Beating).__beats![selector]!, control);

const heardSoFar = (page: Page) => page.evaluate(() => (window as Window & { __heard?: Heard[] }).__heard?.length ?? 0);

/** Presses and releases each control with a pointer and returns every sound it started. `late` names the sounds that come some time after a press on a control, so none is missed or heard as the next press's. */
const pressAll = (
	page: Page,
	selectors: readonly (readonly [string, string | undefined])[],
	late: readonly { readonly control: string; readonly name: string }[] = [],
) =>
	page.evaluate(async ([list, late]) => {
		const frames = [...document.querySelectorAll<HTMLIFrameElement>('iframe.code-frame:not([hidden])')].flatMap((frame) => frame.contentDocument ?? []);
		const stages = [...document.querySelectorAll('[data-code-stage], figure:not(.code-block)'), ...frames];
		const results: (string[] | string)[] = [];
		// A figure's own frame starts listening once the figure is seen, and must do so before `stop` below.
		for (const frame of frames) {
			frame.defaultView?.frameElement?.scrollIntoView({ behavior: 'instant', block: 'center' });
			for (let tries = 0; tries < 50 && !('__soundPresses' in frame); tries++) await new Promise((done) => setTimeout(done, 100));
		}
		// The probe press stops once the sound listener has heard it, so the example's own pointer code never sees a pointer that is not down.
		const stop = (event: Event) => event.isTrusted || event.stopImmediatePropagation();
		for (const each of [document, ...frames]) each.addEventListener('pointerdown', stop, true);
		for (const [selector, skip] of list) {
			const matches = () => stages.flatMap((stage) => [...stage.querySelectorAll(selector)]);
			// A check may have set a scene moving that hides the control until it rests.
			for (let tries = 0; tries < 30 && matches().length === 0; tries++) await new Promise((done) => setTimeout(done, 100));
			const found = matches();
			const control = found.find((each) => !each.matches(':disabled') && !(skip && each.matches(skip)));
			// A control that starts disabled, as the gauntlet's snap before its gems are set, sounds nothing until it is enabled.
			if (!control) {
				results.push(found.length > 0 ? 'disabled' : 'no control');
				continue;
			}
			if (control.matches('input[type="text"], textarea')) {
				results.push('takes typing');
				continue;
			}
			const heard: string[] = [];
			const hear = (event: Event) => {
				const { sound, fx, take, phase } = (event as CustomEvent<Heard>).detail;
				if (phase === 'press') heard.push(fx ? `${fx}:${take}` : String(sound));
			};
			document.addEventListener('soundpress', hear);
			const owed = late.filter((each) => control.matches(each.control));
			const view = control.ownerDocument.defaultView as Window & typeof globalThis;
			control.dispatchEvent(new view.PointerEvent('pointerdown', { bubbles: true, button: 0 }));
			view.dispatchEvent(new view.PointerEvent('pointerup'));
			await new Promise((done) => setTimeout(done, 400));
			for (let tries = 0; tries < 50 && !owed.every(({ name }) => heard.includes(name)); tries++) await new Promise((done) => setTimeout(done, 100));
			document.removeEventListener('soundpress', hear);
			results.push(heard);
		}
		for (const each of [document, ...frames]) each.removeEventListener('pointerdown', stop, true);
		return results;
	}, [selectors, late] as const);

/** The moments the box can make happen, by the event and take they sound, with how many sounds each group expects; a group with an entry it cannot drive is left out with a warning. */
function groupsOf(path: string, moments: readonly SoundEntry[]) {
	type Expected = { readonly check: Check; expected: number; readonly beats?: string };
	const groups = new Map<string, Map<string, Expected>>();
	const unchecked = new Set<string>();
	for (const entry of moments) {
		if (!('fx' in entry)) continue;
		const name = `${entry.fx}:${takeOf(entry)}`;
		const check = checkOf(entry);
		if (!check) {
			unchecked.add(name);
			continue;
		}
		const group = groups.get(name) ?? new Map<string, Expected>();
		const same = group.get(actionOf(check));
		const beats = check.occurrences === 'beats' ? entry.control : undefined;
		const expected = check.occurrences === 'beats' ? 1 : (check.occurrences ?? 1);
		if (!same) group.set(actionOf(check), { check, expected, beats });
		else if (entry.check) same.expected += expected;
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
	await wake(page, when);
	await listen(page);
	const rung = async () => {
		const heard = await page.evaluate(() =>
			(window as Window & { __heard?: Heard[] }).__heard
				?.filter((detail) => detail.fx && (detail.phase === 'press' || detail.phase === 'loop'))
				.map((detail) => `${detail.fx}:${detail.take}`),
		);
		expect(heard, `${path} ${when}: the page reloaded while its moments were checked`).toBeDefined();
		return heard!;
	};
	const checks = new Map([...groups.values()].flatMap((group) => [...group].map(([action, { check }]) => [action, check] as const)));
	const passive = (check: Check) => !!check.driver && drivers[check.driver] === none;
	const wrong: string[] = [];
	const compare = (name: string, expected: number, heard: readonly string[], during: string) => {
		const times = heard.filter((each) => each === name).length;
		if (times !== expected) wrong.push(`${name} ${times} times instead of ${expected} during ${during}, heard ${heard.join(' ') || 'nothing'}`);
	};
	for (const [action, check] of checks) {
		if (passive(check)) continue;
		const wanted = [...groups].flatMap(([name, group]) => (group.has(action) ? [[name, group.get(action)!.expected, group.get(action)!.beats] as const] : []));
		for (const [, , beats] of wanted) if (beats) await countBeats(page, beats);
		const before = (await rung()).length;
		await run(page, check);
		// A cold example loads its code at the first press; scrolling on before it is heard would silence it.
		for (let tries = 0; tries < 80; tries++) {
			const heard = (await rung()).slice(before);
			if (wanted.every(([name, expected]) => heard.filter((each) => each === name).length >= expected)) break;
			await page.waitForTimeout(100);
		}
		await quiet(page);
		const heard = (await rung()).slice(before);
		for (const [name, expected, beats] of wanted) compare(name, beats ? Math.max(expected, await beatsOf(page, beats)) : expected, heard, action);
	}
	const overall = [...groups].filter(([, group]) => [...group.values()].some(({ check }) => passive(check)));
	if (overall.length > 0) await page.waitForTimeout(3500);
	const all = await rung();
	for (const [name, group] of overall) compare(name, [...group.values()].reduce((sum, { expected }) => sum + expected, 0), all, 'the whole page');
	expect(wrong, `${path} ${when}`).toEqual([]);
}

/** Opens a page's inert starters the way pointing at them does; only their result frames take presses, and follow their links. */
async function wake(page: Page, when: string) {
	const inert = '.code-block:has([data-code-stage][inert])';
	await page.evaluate((selector) => {
		for (const block of document.querySelectorAll(selector)) block.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
	}, inert);
	await expect(page.locator(inert), `examples that open when pointed at, ${when}`).toHaveCount(0, { timeout: 30_000 });
}

/** Runs every example on the page again, as the reader's Run again does, and waits for each result frame. */
async function runAgain(page: Page) {
	// The starter leaves once a block's frame takes over, so the blocks are marked while one of the two is there.
	const count = await page.evaluate(() => {
		const examples = document.querySelectorAll('.code-block:has([data-code-stage], iframe.code-frame)');
		for (const example of examples) example.setAttribute('data-box-example', '');
		return examples.length;
	});
	const blocks = page.locator('[data-box-example]');
	// A block's session starts once focus or a press is inside it; Run again is wired once it has.
	for (let at = 0; at < count; at++) await blocks.nth(at).dispatchEvent('focusin');
	await expect(page.locator('[data-box-example][data-code="ready"]')).toHaveCount(count, { timeout: 30_000 });
	// The last result stays, and takes presses, until the new one replaces it.
	const earlier = (mark: boolean) =>
		page.evaluate((mark) => {
			const results = [...document.querySelectorAll<HTMLIFrameElement>('[data-box-example] iframe.code-frame')].flatMap((frame) => [
				...(frame.contentDocument?.querySelectorAll('[data-code-mount] > *') ?? []),
			]);
			if (mark) for (const result of results) result.setAttribute('data-box-earlier', '');
			return results.filter((result) => result.hasAttribute('data-box-earlier')).length;
		}, mark);
	await earlier(true);
	for (let at = 0; at < count; at++) await blocks.nth(at).locator('.tool[data-code-action="refresh"]').click();
	await expect.poll(() => earlier(false), { message: 'results still there after Run again', timeout: 30_000 }).toBe(0);
	await expect(page.locator('[data-box-example] iframe.code-frame:not([hidden])')).toHaveCount(count, { timeout: 30_000 });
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

/** Each section of the site with a box of its own; `others` is every published page outside them, so no page is left out. */
const SECTIONS = ['/concepts/', '/build/', '/router/', '/how-it-works/'] as const;
type Section = (typeof SECTIONS)[number] | 'others';
const sectionOf = (path: string): Section => SECTIONS.find((section) => path.startsWith(section)) ?? 'others';

export async function checkSounds(browser: Browser, base: string, visited: readonly string[]): Promise<void> {
	// A page's first compile writes its code-block modules, and a new module file reloads open pages.
	for (const path of visited) expect((await fetch(new URL(path, base))).status, `${path} renders before the browser opens`).toBe(200);
	const entriesOf = (path: string) => SOUND_ENTRIES.filter((entry) => homeOf(entry) === path);
	const momentsOf = (path: string) =>
		entriesOf(path).filter((entry) => !onPress(entry) && !('steps' in entry && entry.steps) && takeOf(entry));
	const soundingUrl = (path: string) => {
		const url = new URL(path, base);
		url.searchParams.set('fx', forced);
		return url.href;
	};
	const presses = async (page: Page, path: string) => {
		const entries = entriesOf(path);
		if (drawn[path]) {
			await open(page, new URL(path, base).href);
			const heard = await pressAll(page, drawn[path]!.map((selector) => [selector, undefined] as const));
			const buttonSounds = heard.map((each) => (typeof each === 'string' ? each : each.filter((name) => !name.includes(':'))));
			expect(buttonSounds, `${path} drawn things play no Button Sound`).toEqual(drawn[path]!.map(() => []));
		}

		await open(page, soundingUrl(path));
		await wake(page, 'on arrival');
		const pressed = entries.filter(onPress);
		for (const entry of pressed) {
			await before[entry.control]?.(page);
			if (entry.check) await run(page, entry.check);
		}
		const heard = await pressAll(
			page,
			pressed.map((entry, at) => {
				// The first UI entry a control matches is the one that sounds, so each is pressed on a control no earlier one owns.
				const earlier = 'ui' in entry ? pressed.slice(0, at).flatMap((other) => ('ui' in other ? [other.control] : [])) : [];
				const skip = [...('undo' in entry && entry.undo ? [entry.undo.when] : []), ...earlier].join(', ');
				return [entry.control, skip || undefined] as const;
			}),
			pressed.flatMap((entry) => ('fx' in entry && entry.when?.after && takeOf(entry) ? [{ control: entry.control, name: `${entry.fx}:${takeOf(entry)}` }] : [])),
		);
		for (const [at, entry] of pressed.entries()) {
			if (heard[at] !== 'takes typing' || !('ui' in entry) || !entry.keys) continue;
			await listen(page);
			await keys(page, entry.control, entry.keys[0]!);
			await expect.poll(() => heardSoFar(page), { message: `${path} ${entry.control} sounds on a key` }).toBeGreaterThan(0);
			heard[at] = await page.evaluate(() => (window as Window & { __heard?: Heard[] }).__heard!.map((detail) => String(detail.sound)));
		}
		pressed.forEach((entry, at) => {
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
	};
	const firstVisit = async (page: Page, path: string) => {
		const moments = momentsOf(path);
		await open(page, soundingUrl(path));
		await momentsSound(page, path, moments, 'first time');
		const drawnBeside = await page.evaluate(
			(roots) => roots.map((root) => [...(root ? document.querySelectorAll(root) : [])].some((element) => !element.closest('.code-block'))),
			moments.map((entry) => entry.control.split(/[\s:[]/)[0]!),
		);
		// Run again starts an example over; a figure beside it stays as the reader left it.
		const examples = moments.filter((_, at) => !drawnBeside[at]);
		if (examples.length > 0) {
			await runAgain(page);
			await momentsSound(page, path, examples, 'after Run again');
		}
	};
	const secondVisit = async (page: Page, path: string) => {
		await open(page, soundingUrl(path));
		// The reader leaves with every example opened and run.
		await runAgain(page);
		await roundTrip(page, path);
		await momentsSound(page, path, momentsOf(path), 'after leaving and coming back');
	};
	const failures: string[] = [];
	const waiting = visited.flatMap((path) =>
		(momentsOf(path).length > 0 ? [firstVisit, secondVisit, presses] : [presses]).map((check) => ({ path, check })),
	);
	const lane = async () => {
		for (let next = waiting.shift(); next; next = waiting.shift()) {
			const { path, check } = next;
			// The order slip tears, and sounds, only once its command is on the clipboard.
			const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
			page.on('pageerror', (error) => failures.push(`${path} threw ${error}`));
			await check(page, path).catch((error: Error) => failures.push(`${path} ${error.message}`));
			await page.close();
		}
	};
	await Promise.all([lane(), lane(), lane()]);
	expect(failures).toEqual([]);
}

/** The box for one section: a box has four minutes, less than every page together takes. */
export const pressSounds = (section: Section) =>
	box(
		{
			name: `website press sounds, ${section}: every example sound selector reaches a control on its rendered page, pressing it sends that sound, drawn things stay silent, and every moment sends its designed sound once, again after Run again and after an in-site round trip`,
			tags: ['website', 'browser', 'sounds'],
			modes: ['dev'],
		},
		async ({ pipeline, receipt }) => {
			const server = await pipeline.dev({ config: unwatched });
			const browser = await chromium.launch({ headless: true });
			const visited = pages.filter((path) => sectionOf(path) === section);
			expect(visited.length, `pages with sounds in ${section}`).toBeGreaterThan(0);
			try {
				await checkSounds(browser, server.url, visited);
				await receipt.capture(
					`The sounds of ${visited.join(', ')} each reach their control or moment and play once, and again after Run again and an in-site round trip`,
				);
			} finally {
				await browser.close();
			}
		},
	);
