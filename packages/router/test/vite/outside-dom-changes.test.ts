import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import {
	chromium,
	expect,
	firefox,
	webkit,
	type Browser,
	type BrowserType,
} from '@playwright/test';
import { afterAll, beforeAll, describe, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';
import { generatedPage, seededRandom } from '../support/outside-dom-pages.ts';
import {
	applyOutsideChange,
	OUTSIDE_CHANGES,
	runOutsideChange,
	type OutsideChange,
	type OutsideMoment,
	type OutsideRun,
} from '../support/outside-dom.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// Extensions, page translation and third-party scripts change a page Markless sent. What they add never
// matters; what they take out or replace costs at most that part, and the page says so.

vi.setConfig({ testTimeout: 120_000 });

// CI installs no Firefox: it runs where the browser is.
const OTHER_ENGINES = [...(existsSync(firefox.executablePath()) ? [firefox] : []), webkit];
const packagesRoot = resolve(import.meta.dirname, '../../..');
const SEED = Number(process.env.MARKLESS_OUTSIDE_SEED ?? 20261222);
const GENERATED_PAGES = 10;
const RANDOM_RUNS = 90;
// A WebKit page holds about 300 MB on Linux.
const PAGES_AT_ONCE: Readonly<Record<string, number>> = { chromium: 3, firefox: 2, webkit: 1 };
const LOST = 'outside Markless';
// The parts these take out or replace may stop; every other change must cost nothing at all.
const COSTS_A_PART: ReadonlyArray<OutsideChange> = [
	'comments stripped',
	'static node removed',
	'dialog removed',
	'part removed',
	'part copied',
	'button copied',
	'text host removed',
	'list row removed',
];
const EVERY_ENGINE: ReadonlyArray<OutsideChange> = [
	'text split',
	'text wrapped',
	'input wrapped',
	'node at start of every block',
	'node inside every list',
	'comments stripped',
	'scripts removed',
	'dialog removed',
	'part copied',
	'text host removed',
];

let root = '';
let built: BuiltServer | undefined;
const browsers = new Map<string, Promise<Browser>>();
const unchanged = new Map<string, Promise<OutsideRun>>();

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-outside-dom-')));
	await cp(resolve(import.meta.dirname, '../fixtures/outside-dom-app'), root, {
		recursive: true,
	});
	const random = seededRandom(SEED);
	for (let page = 0; page < GENERATED_PAGES; page++)
		await writeFile(join(root, `pages/generated-${page}.tsrx`), generatedPage(random));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root });
	built = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await Promise.all([...browsers.values()].map(async (browser) => (await browser).close()));
	await built?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

type Case = {
	readonly type: BrowserType;
	readonly url: string;
	readonly moment: OutsideMoment;
	readonly change: OutsideChange;
	readonly seed?: number;
};

async function run({ type, url, moment, change, seed }: Case, expected?: OutsideRun) {
	const name = type.name();
	if (!browsers.has(name)) browsers.set(name, launchBrowser(type));
	const context = await (await browsers.get(name)!).newContext();
	try {
		return await runOutsideChange(
			await context.newPage(),
			url,
			{ change, moment, seed },
			expected?.rounds,
		);
	} finally {
		await context.close();
	}
}

/** What a case broke beyond what its change may cost; undefined when it kept the page. */
async function broken(input: Case): Promise<unknown> {
	const { type, url, moment, change, seed } = input;
	const key = `${type.name()} ${url} ${moment}`;
	if (!unchanged.has(key)) unchanged.set(key, run({ ...input, change: 'nothing' }));
	const expected = await unchanged.get(key)!;
	const { wrong, touched, errors, rounds } = await run(input, expected);
	const beyond = wrong.filter((part) => !touched.includes(part));
	const costs = COSTS_A_PART.includes(change);
	// A lost part is always told apart by its message; anything else in the console is a fault.
	const unclear = errors.filter((error) => !costs || !error.includes(LOST));
	// Taken out of a woken page, content Markless never writes again is missed by nobody until it is needed.
	const idle =
		(moment === 'during the wake' || moment === 'between two presses') &&
		(change === 'static node removed' || change === 'list row removed');
	const silent = !idle && wrong.length > 0 && !errors.some((error) => error.includes(LOST));
	if (!beyond.length && !unclear.length && !silent) return;
	const shown = beyond.map((part) =>
		rounds.map(
			(read, at) => `${part}: ${read[part]} (unchanged: ${expected.rounds[at]![part]})`,
		),
	);
	return { case: `${key} | ${change} | seed ${seed}`, shown, unclear, silent };
}

async function brokenOf(cases: ReadonlyArray<Case>): Promise<unknown[]> {
	const found: unknown[] = [];
	const left = [...cases];
	await Promise.all(
		Array.from({ length: PAGES_AT_ONCE[cases[0]!.type.name()]! }, async () => {
			for (let next = left.shift(); next; next = left.shift()) {
				const fault = await broken(next);
				if (fault) found.push(fault);
			}
		}),
	);
	return found;
}

const MOMENTS: ReadonlyArray<OutsideMoment> = [
	'before the wake',
	'during the wake',
	'between two presses',
	'before a page change',
];

describe.each(['/', '/loaded', '/slow', '/words'])('page %s', (path) => {
	test.each(MOMENTS)('chromium: each change %s costs at most its own part', async (moment) => {
		const url = built!.origin + path;
		expect(
			await brokenOf(
				OUTSIDE_CHANGES.map((change) => ({ type: chromium, url, moment, change })),
			),
		).toEqual([]);
	});

	test.each(OTHER_ENGINES.map((type) => [type.name(), type] as const))(
		'%s: the changes real pages see cost at most their own part',
		async (_name, type) => {
			const url = built!.origin + path;
			expect(
				await brokenOf(
					EVERY_ENGINE.map((change) => ({
						type,
						url,
						moment: 'before the wake',
						change,
					})),
				),
			).toEqual([]);
		},
	);
});

test('an unchanged page fetches nothing at a press no handler answers', async () => {
	browsers.set('chromium', browsers.get('chromium') ?? launchBrowser(chromium));
	const context = await (await browsers.get('chromium')!).newContext();
	try {
		const page = await context.newPage();
		for (const path of ['/', '/loaded', '/words']) {
			await page.goto(built!.origin + path, { waitUntil: 'networkidle' });
			await page.locator('[data-part=first] [data-press]').click();
			await expect(page.locator('[data-part=first] p')).toHaveText('count is 1 so far');
			const fetched: string[] = [];
			const listen = (request: { url(): string }) => fetched.push(request.url());
			page.on('request', listen);
			await page.evaluate(() => {
				for (const element of document.body.querySelectorAll('[data-part] *'))
					for (const type of ['input', 'submit', 'pointerover', 'focusin'])
						element.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
				document.querySelector<HTMLElement>('[data-part=first] h2')!.click();
			});
			await page.waitForTimeout(300);
			page.off('request', listen);
			expect(fetched).toEqual([]);
		}
	} finally {
		await context.close();
	}
});

test('a part taken out before the first press is named once in the console', async () => {
	const lost = await run({
		type: chromium,
		url: `${built!.origin}/`,
		moment: 'before the wake',
		change: 'part removed',
	});
	expect(lost.errors).toEqual([
		'Code outside Markless took <section data-part="first"> out of the page before the page woke. What it showed and handled is gone; the rest of the page answers.',
	]);
});

test('a streamed answer keeps its values when the scripts go before it is shown', async () => {
	browsers.set('chromium', browsers.get('chromium') ?? launchBrowser(chromium));
	const context = await (await browsers.get('chromium')!).newContext();
	try {
		const page = await context.newPage();
		await page.addInitScript(() => {
			new MutationObserver((_, own) => {
				if (!document.querySelector('script[type="markless/state-patch"] + script')) return;
				own.disconnect();
				setTimeout(() => {
					document.documentElement.dataset.shown = String(
						!document.querySelector('[data-pending]'),
					);
					for (const script of document.querySelectorAll('script')) script.remove();
				});
			}).observe(document, { childList: true, subtree: true });
		});
		await page.goto(`${built!.origin}/slow`, { waitUntil: 'load' });
		await expect(page.locator('html')).toHaveAttribute('data-shown', 'false');
		await page.locator('[data-part=toggle] [data-press]').click();
		await expect(page.locator('[data-part=toggle] p')).toHaveText('opened toggle');
		await expect(page.locator('#dialog > p')).toHaveText('Slow');
	} finally {
		await context.close();
	}
});

test('changes made while the page still loads leave the rest of the page answering', async () => {
	const changes: ReadonlyArray<OutsideChange> = [
		'node at body start',
		'text wrapped',
		'input wrapped',
		'node beside input',
		'static node removed',
		'part removed',
		'part moved',
		'page wrapped',
	];
	expect(
		await brokenOf(
			['/', '/loaded', '/slow', '/words'].flatMap((path) =>
				changes.map((change) => ({
					type: chromium,
					url: built!.origin + path,
					moment: 'while the page loads' as const,
					change,
				})),
			),
		),
	).toEqual([]);
});

test(`random changes on generated pages cost at most their own part (seed ${SEED})`, async () => {
	const random = seededRandom(SEED ^ 0x5bd1e995);
	const cases = Array.from({ length: RANDOM_RUNS }, () => ({
		type: chromium,
		url: `${built!.origin}/generated-${random(GENERATED_PAGES)}`,
		moment: MOMENTS[random(MOMENTS.length)]!,
		change: OUTSIDE_CHANGES[random(OUTSIDE_CHANGES.length)]!,
		seed: random(1000),
	}));
	expect(await brokenOf(cases)).toEqual([]);
});

describe('the dev server', () => {
	let dev: FixtureDevServer | undefined;
	beforeAll(async () => {
		dev = await startFixtureDev(root);
	}, 120_000);
	afterAll(() => dev?.close());

	test('keeps the page the same way', async () => {
		const url = `${dev!.origin}/loaded`;
		expect(
			await brokenOf(
				EVERY_ENGINE.map((change) => ({
					type: chromium,
					url,
					moment: 'before the wake',
					change,
				})),
			),
		).toEqual([]);
	});

	test('a page change that overtakes the repair leaves the arriving page counting each press once', async () => {
		browsers.set('chromium', browsers.get('chromium') ?? launchBrowser(chromium));
		const context = await (await browsers.get('chromium')!).newContext();
		try {
			const page = await context.newPage();
			let held = 0;
			let release = () => {};
			const landed = new Promise<void>((resolve) => (release = resolve));
			await page.route(/served-census-repair/, async (route) => {
				held++;
				await landed;
				await route.continue();
			});
			await page.goto(`${dev!.origin}/loaded`, { waitUntil: 'load' });
			await page.evaluate(applyOutsideChange, { change: 'node beside input' });
			await page.evaluate(() => document.querySelector<HTMLElement>('[data-go]')!.click());
			await page.waitForURL(`${dev!.origin}/`);
			const count = page.locator('[data-part=first] p');
			await expect(count).toHaveText('count is 0 so far');
			expect(held).toBe(1);
			const answered = page.waitForResponse(/served-census-repair/);
			release();
			await answered;
			for (const presses of [1, 2]) {
				await page.locator('[data-part=first] [data-press]').click();
				await expect(count).toHaveText(`count is ${presses} so far`);
			}
		} finally {
			await context.close();
		}
	});
});
