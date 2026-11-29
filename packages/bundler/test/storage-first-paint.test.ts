import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import type { ViteDevServer } from 'vite';
import { transformTsrxModule } from '../src/transform.ts';

// A page rendered ahead of time carries a head script that writes each saved storage() value into
// the spots that show it; the build works out every spot from the compiler's lookups and the page's
// records. A page with no such spot, or one rendered per visit, is served exactly as before.

const page = (declarations: string, markup: string) => `
import { computed, state, storage } from '@markless/core';

export default function Page() @{
	let mode = storage('mode', 'day');
	let taps = state(0);
	${declarations}
	<main>
		<button type="button" data-toggle onClick={() => (mode = mode === 'day' ? 'night' : 'day')}>Switch</button>
		<button type="button" onClick={() => (taps += 1)}>{taps}</button>
		${markup}
	</main>
}
`;

const sources: Record<string, string> = {
	'/text.tsrx': page('', "<p>{mode === 'night' ? 'Night' : 'Day'}</p>"),
	'/value.tsrx': page('', '<p class={mode} title={mode}>{mode}</p>'),
	'/attributes.tsrx': page(
		'',
		"<button type=\"button\" disabled={mode === 'night'} aria-pressed={mode === 'night'} style={{ color: mode }}>Go</button>",
	),
	'/computed.tsrx': page(
		"const icon = computed(() => ({ night: 'moon', day: 'sun' })[mode] ?? 'none');",
		'<i>{icon}</i>',
	),
	'/branch.tsrx': page('', "@if (mode === 'night') { <b>Moon</b> } @else { <u>Sun</u> }"),
	'/list.tsrx': page(
		"const parts = computed(() => (mode === 'night' ? ['moon', 'stars'] : ['sun']));",
		'<ul>@for (const part of parts; key part) { <li>{part}</li> }</ul>',
	),
	'/reshaped.tsrx': page('const loud = computed(() => mode.toUpperCase());', '<p>{loud}</p>'),
	'/unread.tsrx': page('', '<p>Nothing shows the value</p>'),
	'/hostless.tsrx': page('let open = state(true);', '@if (open) { <>{mode}</> }'),
	'/two-keys.tsrx': page("let name = storage('name', 'Guest');", "@if (mode === 'night') { <b>{name}</b> }"),
	'/plain.tsrx': `
import { state } from '@markless/core';

export default function Plain() @{
	let taps = state(0);
	<main><button type="button" onClick={() => (taps += 1)}>{taps}</button></main>
}
`,
};

let server: ViteDevServer;
beforeAll(async () => {
	const { createServer } = await import('vite');
	const { markless } = await import('../src/vite/index.ts');
	server = await createServer({
		root: new URL('..', import.meta.url).pathname,
		configFile: false,
		logLevel: 'error',
		appType: 'custom',
		server: { middlewareMode: true },
		plugins: [
			{
				name: 'storage-first-paint-fixture',
				resolveId: (candidate) => (sources[candidate] ? '\0' + candidate : null),
				load: (candidate) => sources[candidate.slice(1)] ?? null,
			},
			markless() as never,
		],
	});
}, 30_000);

afterAll(async () => {
	await server?.close();
});

async function render(id: string, prerendered: boolean) {
	const { renderToString } = await import('@markless/web');
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
	try {
		const html = await renderToString((await server.ssrLoadModule(id)).default, {
			executionLog: 'never',
			resumeModuleUrl: '/resume.js',
			...(prerendered && { storagePaint: { page: id.replace('.tsrx', '') } }),
		});
		return { html, warnings: warn.mock.calls.map(([message]) => String(message)) };
	} finally {
		warn.mockRestore();
	}
}

// The data the head script is called with: keys, spots, the arms another value shows, attribute names.
function plan(html: string): unknown[] | undefined {
	const call = '("tsrx.storage/1",[[["';
	const at = html.indexOf(call);
	if (at < 0) return undefined;
	const start = at + call.length - 4;
	return JSON.parse(html.slice(start, html.indexOf(')</script>', start)));
}

const storageWake = '("tsrx.storage/1",[["mode","day","mode"]]';
// A filled-in page corrects saved values only when a navigation brings it in unfilled: the wake reads the head script's flag.
const painted = ',"__mPainted");';

test('each kind of spot becomes data the head script fills in, and the page wakes only when it was not filled in', async () => {
	const text = await render('/text.tsrx', true);
	expect(plan(text.html)?.slice(0, 3)).toEqual([
		[['mode', 'day', 'storage:mode']],
		[[0, 0, null, { t: { night: 'Night' }, o: 'Day' }]],
		0,
	]);
	expect(text.html).toContain('<p m:s="0">Day</p>');
	expect(text.html).toContain(painted);
	expect(text.warnings).toEqual([]);

	expect(plan((await render('/value.tsrx', true)).html)?.[1]).toEqual([
		[0, 1, 'class', 0],
		[0, 1, 'title', 0],
		[0, 0, null, 0],
	]);
	expect(plan((await render('/attributes.tsrx', true)).html)?.[1]).toEqual([
		[0, 1, 'disabled', { t: { night: '' }, o: null }],
		[0, 1, 'aria-pressed', { t: { night: 'true' }, o: 'false' }],
		[0, 1, 'style', { f: ['color:', ';', ''] }],
	]);
	expect(plan((await render('/computed.tsrx', true)).html)?.[1]).toEqual([
		[0, 0, null, { t: { night: 'moon', day: 'sun' }, o: 'none' }],
	]);
});

test('an @if over the value ships the other arm and the records of the page that shows it', async () => {
	const { html, warnings } = await render('/branch.tsrx', true);
	const [, spots, structure] = plan(html) as [unknown, unknown[], [number, string[], unknown[]]];
	expect(warnings).toEqual([]);
	expect(spots).toEqual([]);
	expect(structure[0]).toBe(0);
	expect(structure[1]).toEqual(['night']);
	const [night, other] = structure[2] as [
		[Array<[string, string, string]>, Array<[string, string]>, string],
		unknown,
	];
	expect(night[0]).toEqual([['markless:branch:branch-site:0', '/markless:branch:branch-site:0', '<b>Moon</b>']]);
	expect(night[1].map(([type]) => type)).toEqual(['markless/state', 'markless/view']);
	expect(JSON.parse(night[1][1]![1]).branches[0].takenArm).toBe(0);
	expect(JSON.parse(night[1][0]![1]).cells[0].value.root).toBe('night');
	expect(night[2]).toMatch(/^\d/);
	expect(other).toBe(0);
	expect(html).toContain('<!--markless:branch:branch-site:0--><u>Sun</u>');
	expect(html).toContain(painted);
});

test('a spot the build cannot prepare keeps the wake and warns with what to write instead', async () => {
	for (const [id, reason] of [
		['/list.tsrx', 'builds a list'],
		['/reshaped.tsrx', 'works the saved value into something new'],
	] as const) {
		const { html, warnings } = await render(id, true);
		expect(plan(html)).toBeUndefined();
		expect(html).toContain(storageWake);
		expect(html).not.toContain(painted);
		expect(html).toEqual((await render(id, false)).html);
		expect(warnings).toEqual([
			expect.stringMatching(
				new RegExp(`^MARKLESS_STORAGE_FIRST_PAINT_UNPREPARED: on the prerendered page ${id.slice(0, -5)}, .*${reason}.* from storage\\('mode'\\)`),
			),
		]);
	}
	expect((await render('/reshaped.tsrx', true)).warnings[0]).toContain('`() => mode.toUpperCase()`');
});

test('a page rendered per visit, and a page that shows no saved value, are served as before', async () => {
	for (const id of ['/text.tsrx', '/branch.tsrx', '/value.tsrx']) {
		const { html } = await render(id, false);
		expect(plan(html)).toBeUndefined();
		expect(html).not.toContain('m:s=');
		expect(html).toContain(storageWake);
		expect(html).not.toContain(painted);
		expect(html).not.toContain('storageLookup');
	}
	const plain = await render('/plain.tsrx', true);
	expect(plain.html).toEqual((await render('/plain.tsrx', false)).html);
	expect(plain.html).not.toContain('m-paint');
	// Nothing on the page shows the value, so there is nothing for a wake to correct.
	const unread = await render('/unread.tsrx', true);
	expect(plan(unread.html)).toBeUndefined();
	expect(unread.html).not.toContain(storageWake);
});

test('only a server module carries the lookups; the browser build names none of this', async () => {
	const transformed = async (environment: 'client' | 'server') =>
		(await transformTsrxModule({ filename: '/workspace/app/src/Text.tsrx', source: sources['/text.tsrx']!, environment }))
			.virtualModules.map((module) => module.source)
			.join('\n') ?? '';
	expect(await transformed('server')).toContain('storageLookup');
	expect(await transformed('client')).not.toContain('storageLookup');
	expect(await transformed('client')).not.toContain('m-paint');
});

test('text an arm shows with no element of its own keeps the wake, with a warning', async () => {
	const { html, warnings } = await render('/hostless.tsrx', true);
	expect(plan(html)).toBeUndefined();
	expect(html).toContain(storageWake);
	expect(warnings).toEqual([expect.stringContaining("shows an `@if` or `@switch` arm the build cannot prepare")]);
});

test('an arm swapped in for one saved value still fills in the spots of another', async () => {
	const { html } = await render('/two-keys.tsrx', true);
	const [, spots, structure] = plan(html) as [unknown, unknown[], [number, string[], unknown[]]];
	const [night] = structure[2] as [[Array<[string, string, string]>]];
	expect(night[0][0]![2]).toMatch(/^<b m:s="\d+">Guest<\/b>$/);
	expect(spots).toContainEqual([1, 0, null, 0]);
});
