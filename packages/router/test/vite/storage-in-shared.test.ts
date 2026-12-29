import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A storage() declared once in an app-wide shared() and imported by components in other files:
// a write in one shows in the others, and after a reload every frame shows the saved value.
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let browser: Browser;
let app: BuiltServer;

const files: Record<string, string> = {
	'document.tsui': `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`,
	'lib/attic.tsui': `import { computed, shared, state, storage } from '@markless/core';

export const attic = shared(() => {
	const box = state({ presses: 0 });
	let lamp = storage('attic-lamp', 'off');
	const loud = computed(() => lamp.toUpperCase());
	return {
		...box,
		lamp,
		loud,
		flip() {
			lamp = lamp === 'on' ? 'off' : 'on';
		},
	};
});
`,
	'lib/Lamp.tsui': `import { attic } from './attic.tsui';

export default function Lamp() @{
	const room = attic();

	<p data-lamp class={room.lamp}>{room.lamp}</p>
}
`,
	'lib/Loud.tsui': `import { attic } from './attic.tsui';

export default function Loud() @{
	const room = attic();

	<strong data-loud>{room.loud}</strong>
}
`,
	'lib/Switch.tsui': `import { attic } from './attic.tsui';

export default function Switch() @{
	const room = attic();

	<div>
		<button type="button" data-flip onClick={() => room.flip()}>Flip</button>
		<button type="button" data-dim onClick={() => (room.lamp = 'dim')}>Dim</button>
	</div>
}
`,
	// The same key read the plain way, in a component that never calls attic().
	'lib/Plain.tsui': `import { storage } from '@markless/core';

export default function Plain() @{
	let lamp = storage('attic-lamp', 'off');

	<div>
		<em data-plain>{lamp}</em>
		<button type="button" data-plain-on onClick={() => (lamp = 'on')}>Plain on</button>
	</div>
}
`,
	'pages/index.tsui': `import Lamp from '../lib/Lamp.tsui';
import Loud from '../lib/Loud.tsui';
import Switch from '../lib/Switch.tsui';
import Plain from '../lib/Plain.tsui';

export default function Home() @{
	<main>
		<Lamp />
		<Loud />
		<Switch />
		<Plain />
	</main>
}
`,
	'lib/Again.tsui': `import { computed } from '@markless/core';
import { cart } from './Cart.tsui';

export default function Again() @{
	const last = computed(async () => {
		await new Promise((done) => setTimeout(done, 50));
		return 'mug';
	});
	<section>
		@try {
			<button type="button" data-late onClick={() => cart.add('mug')}>{last}</button>
		} @pending {
			<p>Loading</p>
		}
	</section>
}
`,
	'pages/opened.tsui': `import { state } from '@markless/core';
import Count from '../lib/Cart.tsui';
import Again from '../lib/Again.tsui';

export default function Opened() @{
	let open = state(false);
	<main>
		<Count />
		<button type="button" data-open onClick={() => (open = !open)}>Open</button>
		@if (open) {
			<Again />
		}
	</main>
}
`,
	'lib/Cart.tsui': `import { computed, shared, storage } from '@markless/core';

export const cart = shared(() => {
	let saved = storage('attic-cart', '[]');
	const lines = computed(() => JSON.parse(saved) as string[]);
	const count = computed(() => lines.length);
	return {
		count,
		add(id: string) {
			if (!lines.find((line) => line === id)) saved = JSON.stringify([...lines, id]);
		},
	};
});

export default function Count() @{
	<b data-count>{cart.count}</b>
}
`,
	'pages/order.tsui': `import { computed } from '@markless/core';
import Count, { cart } from '../lib/Cart.tsui';

export default function Order() @{
	const order = computed(async () => {
		await new Promise((done) => setTimeout(done, 200));
		return [{ id: 'mug' }, { id: 'pot' }];
	});
	<main>
		<Count />
		@try {
			<ul>@for (const line of order; key line.id) {
				<li><button type="button" data-again={line.id} onClick={() => cart.add(line.id)}>Buy again</button></li>
			}</ul>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-beside onClick={() => cart.add('cup')}>Buy a cup</button>
	</main>
}
`,
	'lib/Buttons.tsui': `import { cart } from './Cart.tsui';

export function Heading() @{
	<h2>Order again</h2>
}

export function BuyCup() @{
	<button type="button" data-cup onClick={() => cart.add('cup')}>Buy a cup</button>
}

function Plate() @{
	<button type="button" data-plate onClick={() => cart.add('plate')}>Buy a plate</button>
}

export function Lines() @{
	<i data-lines>{cart.count}</i>
}

export function PlateOffer() @{
	<p>Plates <Plate /></p>
}
`,
	'pages/buttons.tsui': `import Count from '../lib/Cart.tsui';
import { BuyCup, PlateOffer } from '../lib/Buttons.tsui';

export default function Buttons() @{
	<main>
		<Count />
		<BuyCup />
		<PlateOffer />
	</main>
}
`,
	'pages/lines.tsui': `import { BuyCup, Lines } from '../lib/Buttons.tsui';

export default function Page() @{
	<main>
		<Lines />
		<BuyCup />
	</main>
}
`,
	'lib/Gauge.tsui': `import { computed, shared, state } from '@markless/core';

export const gauge = shared(() => {
	const box = state({ level: 1 });
	const twice = computed(() => box.level * 2);
	return {
		...box,
		twice,
		up() {
			box.level = box.level + 1;
		},
		add() {
			box.level = box.level + twice;
		},
	};
});

export function Heading() @{
	<h2>Gauge</h2>
}

function Level({ from }: { readonly from: number }) @{
	const shown = gauge();
	shown.level = from;

	<p><b data-level>{shown.level}</b><button type="button" data-up onClick={() => shown.up()}>Up</button></p>
}

export function Panel() @{
	<div><Level from={5} /></div>
}
`,
	'lib/Up.tsui': `import { gauge } from './Gauge.tsui';

export default function Up() @{
	<button type="button" data-first onClick={() => gauge.up()}>Up</button>
}
`,
	'lib/Add.tsui': `import { gauge } from './Gauge.tsui';

export function Heading() @{
	<h2>Add</h2>
}

export function Add() @{
	<button type="button" data-twice onClick={() => gauge.add()}>Add twice</button>
}
`,
	'pages/gauge-twice.tsui': `import { Panel } from '../lib/Gauge.tsui';
import { Add } from '../lib/Add.tsui';

export default function Page() @{
	<main>
		<Add />
		<Panel />
	</main>
}
`,
	'pages/gauge.tsui': `import { Panel } from '../lib/Gauge.tsui';

export default function Page() @{
	<main><Panel /></main>
}
`,
	'pages/gauge-after.tsui': `import { Panel } from '../lib/Gauge.tsui';
import Up from '../lib/Up.tsui';

export default function Page() @{
	<main>
		<Up />
		<Panel />
	</main>
}
`,
	'lib/Tally.tsui': `import { computed, shared, state } from '@markless/core';

const tally = shared(() => {
	let marks = state('a');
	const items = computed(() => marks.split(','));
	const size = computed(() => items.length);
	return {
		size,
		add() {
			marks = marks + ',b';
		},
	};
});

export default function Size() @{
	<b data-size>{tally.size}</b>
}

function Add() @{
	<button type="button" data-mark onClick={() => { if (tally.size < 3) tally.add(); }}>Add</button>
}

export function Marks() @{
	<div><Add /></div>
}
`,
	'pages/tally.tsui': `import Size, { Marks } from '../lib/Tally.tsui';

export default function Page() @{
	<main>
		<Size />
		<Marks />
	</main>
}
`,
	'pages/pre.tsui': `import Lamp from '../lib/Lamp.tsui';
import Switch from '../lib/Switch.tsui';

export default function Pre() @{
	<main>
		<Lamp />
		<Switch />
	</main>
}
`,
};

beforeAll(async () => {
	browser = await launchBrowser(chromium);
	root = await mkdtemp(join(tmpdir(), 'markless-storage-in-shared-'));
	const all: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
		...files,
	};
	for (const [path, source] of Object.entries(all)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		join(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, nitro: { routeRules: { '/pre': { prerender: true } } } });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close();
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

// Runs before any page script: the lamp text in every frame, sampled right before it is painted.
const sampler = `(() => {
	const frames = (window.__lampFrames = []);
	const tick = () => {
		const lamp = document.querySelector('[data-lamp]');
		if (lamp) frames.push(lamp.textContent + '/' + lamp.className);
		requestAnimationFrame(tick);
	};
	requestAnimationFrame(tick);
})()`;
const frames = (page: Page) =>
	page.evaluate(() => (window as unknown as { __lampFrames: string[] }).__lampFrames.splice(0));
const text = (page: Page, selector: string) => page.locator(selector).textContent();

async function withPage(run: (page: Page, context: BrowserContext) => Promise<void>) {
	const context = await browser.newContext({ baseURL: app.origin });
	await context.addInitScript(sampler);
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await run(page, context);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

async function load(page: Page, path: string, reload = false) {
	const response = reload ? await page.reload() : await page.goto(path);
	expect(response?.status()).toBe(200);
	await page.waitForLoadState('networkidle');
}

test('a write through the shared value shows in every file that reads it, and in a plain storage() of the same key', async () => {
	await withPage(async (page) => {
		await load(page, '/');
		expect(await text(page, '[data-lamp]')).toBe('off');

		await page.locator('[data-flip]').click();
		await expect.poll(() => text(page, '[data-lamp]')).toBe('on');
		await expect.poll(() => page.locator('[data-lamp]').getAttribute('class')).toBe('on');
		await expect.poll(() => text(page, '[data-loud]')).toBe('ON');
		await expect.poll(() => text(page, '[data-plain]')).toBe('on');

		await page.locator('[data-dim]').click();
		await expect.poll(() => text(page, '[data-lamp]')).toBe('dim');
		await expect.poll(() => text(page, '[data-plain]')).toBe('dim');
	});
});

test('a plain storage() write of the same key shows through the shared value', async () => {
	await withPage(async (page) => {
		await load(page, '/');
		await page.locator('[data-plain-on]').click();
		await expect.poll(() => text(page, '[data-lamp]')).toBe('on');
		await expect.poll(() => text(page, '[data-loud]')).toBe('ON');
	});
});

test('after a reload every frame shows the saved value, and the reloaded page keeps writing it', async () => {
	await withPage(async (page) => {
		await load(page, '/');
		await page.locator('[data-flip]').click();
		await expect.poll(() => text(page, '[data-lamp]')).toBe('on');

		await load(page, '/', true);
		const shown = await frames(page);
		expect(shown.length).toBeGreaterThan(0);
		expect(shown.filter((frame) => frame !== 'on/on')).toEqual([]);
		expect(await text(page, '[data-loud]')).toBe('ON');
		expect(await text(page, '[data-plain]')).toBe('on');

		await page.locator('[data-flip]').click();
		await expect.poll(() => text(page, '[data-lamp]')).toBe('off');
		await load(page, '/', true);
		expect((await frames(page)).filter((frame) => frame !== 'off/off')).toEqual([]);
	});
});

test('a page built ahead of time shows the value saved in this browser from its first frame', async () => {
	await withPage(async (page, context) => {
		await load(page, '/pre');
		await page.evaluate(() => localStorage.setItem('attic-lamp', 'dim'));
		await context.clearCookies();

		await load(page, '/pre', true);
		const shown = await frames(page);
		expect(shown.length).toBeGreaterThan(0);
		expect(shown.filter((frame) => frame !== 'dim/dim')).toEqual([]);

		await page.locator('[data-flip]').click();
		await expect.poll(() => text(page, '[data-lamp]')).toBe('on');
	});
});

test('in a part opened later, a handler reads a shared computed from its first press', async () => {
	await withPage(async (page) => {
		await load(page, '/opened');
		await page.locator('[data-open]').click();
		await page.locator('[data-late]').click();
		await expect.poll(() => text(page, '[data-count]')).toBe('1');
	});
});

test('on a page whose @try part arrived later, a handler reads a shared computed from its first press', async () => {
	expect(await (await fetch(app.origin + '/order')).text()).toContain('markless/state-patch');
	for (const first of ['[data-again=mug]', '[data-beside]'])
		await withPage(async (page) => {
			await load(page, '/order');
			await page.locator(first).click();
			await expect.poll(() => text(page, '[data-count]')).toBe('1');
			await page.locator('[data-again=pot]').click();
			await expect.poll(() => text(page, '[data-count]')).toBe('2');
			await load(page, '/order', true);
			expect(await text(page, '[data-count]')).toBe('2');
		});
});

test('a button that is not the first component of its file reads a shared computed from its first press', async () => {
	for (const [first, second] of [
		['[data-cup]', '[data-plate]'],
		['[data-plate]', '[data-cup]'],
	] as const)
		await withPage(async (page) => {
			await load(page, '/buttons');
			await page.locator(first).click();
			await expect.poll(() => text(page, '[data-count]')).toBe('1');
			await page.locator(second).click();
			await expect.poll(() => text(page, '[data-count]')).toBe('2');
		});
});

test('a value shown by a component that is not the first of its file follows a press', async () => {
	await withPage(async (page) => {
		await load(page, '/lines');
		expect(await text(page, '[data-lines]')).toBe('0');
		await page.locator('[data-cup]').click();
		await expect.poll(() => text(page, '[data-lines]')).toBe('1');
	});
});

test('a shared value a component sets stays the page value when a component before or around it uses it too', async () => {
	for (const [path, press] of [
		['/gauge', '[data-up]'],
		['/gauge-after', '[data-first]'],
	] as const)
		await withPage(async (page) => {
			await load(page, path);
			expect(await text(page, '[data-level]')).toBe('5');
			await page.locator(press).click();
			await expect.poll(() => text(page, '[data-level]')).toBe('6');
		});
});

test('a handler of a later component of a file reads a shared computed worked out from another one', async () => {
	await withPage(async (page) => {
		await load(page, '/tally');
		for (const size of ['2', '3', '3']) {
			await page.locator('[data-mark]').click();
			await expect.poll(() => text(page, '[data-size]')).toBe(size);
		}
	});
});

test('a handler reads a shared computed worked out from the value another component set, from its first press', async () => {
	await withPage(async (page) => {
		await load(page, '/gauge-twice');
		for (const level of ['15', '45']) {
			await page.locator('[data-twice]').click();
			await expect.poll(() => text(page, '[data-level]')).toBe(level);
		}
	});
});
