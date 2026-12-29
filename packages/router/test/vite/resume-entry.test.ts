import { readFileSync } from 'node:fs';
import { transformSync } from 'rolldown/utils';
import { afterEach, describe, expect, test, vi } from 'vitest';

type Input = { root: ParentNode; value?: unknown; event?: unknown; eventRecord?: null };
type RouteModule = { resumeContainerEvent(input: Input): unknown };
type Loader = () => Promise<RouteModule>;

function entry(
	mdx: Record<string, Loader> | undefined,
	tsrx: Record<string, Loader> = {},
	load: (url: string) => Promise<unknown> = () => Promise.reject(new Error('no chunk')),
) {
	const source = readFileSync(
		new URL('../../src/vite/entries/resume-entry.ts', import.meta.url),
		'utf8',
	);
	const code = transformSync('resume-entry.ts', source)
		.code.replace(/^import .*$/m, '')
		.replaceAll('import(', 'load(')
		.replaceAll('import.meta.env.DEV', 'false')
		.replaceAll(/\bexport (async )?function/g, '$1function');
	return new Function(
		'mdxResumeModules',
		'tsrxResumeModules',
		'load',
		`${code}; return resumeContainerEvent;`,
	)(mdx, tsrx, load) as (input: Input) => Promise<void>;
}

function root(file: string, resume?: readonly string[]) {
	const route: { file: string; resume?: readonly string[] } = {
		file,
		...(resume ? { resume } : {}),
	};
	return {
		route,
		element: {
			querySelector: () => ({ textContent: JSON.stringify(route) }),
		} as unknown as ParentNode,
	};
}

test.each(['mdx', 'tsrx'])(
	'reuses the %s module for concurrent and repeat events',
	async (extension) => {
		let resolve!: (module: RouteModule) => void;
		const load = vi.fn(
			() =>
				new Promise<RouteModule>((ready) => {
					resolve = ready;
				}),
		);
		const modules = { [`/pages/example.${extension}`]: load };
		const resume = extension === 'mdx' ? entry(modules) : entry({}, modules);
		const first = root(`pages/example.${extension}`);
		const second = root(`/pages/example.${extension}`);
		const handler = vi.fn();
		expect(load).not.toHaveBeenCalled();
		const pending = [
			resume({ root: first.element, value: 1 }),
			resume({ root: second.element, value: 2 }),
		];
		expect(load).toHaveBeenCalledTimes(1);
		resolve({ resumeContainerEvent: handler });
		await Promise.all(pending);
		await resume({ root: first.element, value: 3 });
		expect(load).toHaveBeenCalledTimes(1);
		expect(handler.mock.calls.map(([input]) => input.value)).toEqual([1, 2, 3]);
		expect(handler.mock.calls.map(([input]) => input.root)).toEqual([
			first.element,
			second.element,
			first.element,
		]);
	},
);

test('retries a rejected route import and retains successful module loading after a handler error', async () => {
	const unavailable = new Error('route unavailable');
	const handlerError = new Error('handler failed');
	const handler = vi.fn().mockRejectedValueOnce(handlerError).mockResolvedValue(undefined);
	const load = vi
		.fn<Loader>()
		.mockRejectedValueOnce(unavailable)
		.mockResolvedValue({ resumeContainerEvent: handler });
	const resume = entry({ '/pages/retry.mdx': load });
	const input = { root: root('pages/retry.mdx').element };
	const failures = await Promise.allSettled([resume(input), resume(input)]);
	expect(failures).toEqual([
		{ status: 'rejected', reason: unavailable },
		{ status: 'rejected', reason: unavailable },
	]);
	expect(load).toHaveBeenCalledTimes(1);
	await expect(resume(input)).rejects.toBe(handlerError);
	await resume(input);
	expect(load).toHaveBeenCalledTimes(2);
	expect(handler).toHaveBeenCalledTimes(2);
});

test('reads the current route on navigation without retaining an old route handler', async () => {
	const firstHandler = vi.fn();
	const secondHandler = vi.fn();
	const firstLoad = vi.fn<Loader>().mockResolvedValue({ resumeContainerEvent: firstHandler });
	const secondLoad = vi.fn<Loader>().mockResolvedValue({ resumeContainerEvent: secondHandler });
	const resume = entry({ '/pages/first.mdx': firstLoad }, { '/pages/second.tsui': secondLoad });
	const current = root('pages/first.mdx');
	await resume({ root: current.element, value: 1 });
	current.route.file = 'pages/second.tsui';
	await resume({ root: current.element, value: 2 });
	current.route.file = 'pages/first.mdx';
	await resume({ root: current.element, value: 3 });
	expect(firstLoad).toHaveBeenCalledTimes(1);
	expect(secondLoad).toHaveBeenCalledTimes(1);
	expect(firstHandler.mock.calls.map(([input]) => input.value)).toEqual([1, 3]);
	expect(secondHandler.mock.calls.map(([input]) => input.value)).toEqual([2]);
});

afterEach(() => vi.unstubAllGlobals());

function stubPage() {
	const reload = vi.fn();
	vi.stubGlobal('location', { reload });
	vi.stubGlobal('sessionStorage', {});
	return reload;
}

/** A page whose browser recorded `files`, each with a status it tells or not, and a server that answers with `served`. */
function stubFiles(files: Record<string, number>, tellsStatus: boolean, served = files) {
	vi.stubGlobal('performance', {
		getEntriesByType: () =>
			Object.entries({ ...files, '/other/picture.png': 404 }).map(([path, status]) => ({
				name: `https://app.example${path}`,
				...(tellsStatus && { responseStatus: status }),
			})),
	});
	const ask = vi.fn(async (url: string, _init: unknown) => ({
		ok: (served[new URL(url).pathname] ?? 404) < 400,
	}));
	vi.stubGlobal('fetch', ask);
	return () => ask.mock.calls.map(([url]) => new URL(url).pathname).sort();
}

test('a click whose route chunk a deploy removed loads the page again once per failing chunk', async () => {
	const reload = stubPage();
	const gone = new TypeError('Failed to fetch dynamically imported module: /build/chunk-a.js');
	const load = vi.fn<Loader>().mockRejectedValue(gone);
	const resume = entry({ '/pages/gone.mdx': load });
	const page = root('pages/gone.mdx').element;

	// A wake or hover prime without a gesture never reloads.
	await expect(resume({ root: page, event: 0 })).rejects.toBe(gone);
	expect(reload).not.toHaveBeenCalled();
	await expect(resume({ root: page, event: { type: 'click' } })).resolves.toBeUndefined();
	expect(reload).toHaveBeenCalledTimes(1);
	// The same chunk failing again after that reload surfaces instead of looping.
	await expect(resume({ root: page, event: { type: 'click' } })).rejects.toBe(gone);
	expect(reload).toHaveBeenCalledTimes(1);

	const webkitGone = new TypeError('Importing a module script failed.');
	load.mockRejectedValue(webkitGone);
	stubFiles({ '/build/chunk-a.js': 404 }, false);
	await expect(resume({ root: page, event: { type: 'click' } })).resolves.toBeUndefined();
	expect(reload).toHaveBeenCalledTimes(2);
});

const NAMED = 'error loading dynamically imported module: https://app.example/build/chunk-a.js';
const NAMELESS = 'Importing a module script failed.';
const FILES = { '/build/chunk-a.js': 200, '/build/chunk-b.js': 200, '/build/chunk-c.js': 304 };

// Firefox and WebKit word a file a deploy removed and one dropped because the visitor is leaving alike, and WebKit names no file.
describe.each([
	['Firefox', NAMED],
	['WebKit', NAMELESS],
])('in %s a click whose code fails', (_browser, message) => {
	const failed = new TypeError(message);
	const page = root('pages/left.tsui', ['/build/chunk-a.js', '$mlLeft']).element;
	const press = { root: page, event: { type: 'click' } };
	const handlerFails = async () => ({
		$mlLeft: () => ({ resumeContainerEvent: () => Promise.reject(failed) }),
	});

	test.each([
		['the page file', '/build/chunk-a.js', true],
		['the page file', '/build/chunk-a.js', false],
		['a file only a handler loads', '/build/chunk-c.js', true],
		['a file only a handler loads', '/build/chunk-c.js', false],
	])('loads the page again once when %s is gone (%s, the record tells the status: %s)', async (_which, file, told) => {
		const reload = stubPage();
		const asked = stubFiles({ ...FILES, [file]: 404 }, told);
		const resume = entry(undefined, undefined, handlerFails);
		await resume(press);
		expect(reload).toHaveBeenCalledTimes(1);
		expect(asked()).toEqual(told ? [file] : Object.keys(FILES));
		await expect(resume(press)).rejects.toBe(failed);
		expect(reload).toHaveBeenCalledTimes(1);
	});

	test.each([true, false])('keeps the page when the server still has every file (the record tells the status: %s)', async (told) => {
		const reload = stubPage();
		const asked = stubFiles(FILES, told);
		await expect(entry(undefined, undefined, handlerFails)(press)).rejects.toBe(failed);
		expect(reload).not.toHaveBeenCalled();
		expect(asked()).toEqual(told ? [] : Object.keys(FILES));
	});

	test('asks for a file the server failed to send', async () => {
		const reload = stubPage();
		const asked = stubFiles({ ...FILES, '/build/chunk-c.js': 503 }, true);
		await entry(undefined, undefined, handlerFails)(press);
		expect(asked()).toEqual(['/build/chunk-c.js']);
		expect(reload).toHaveBeenCalledTimes(1);
	});

	test('keeps the page when nothing can be asked for', async () => {
		const reload = stubPage();
		stubFiles(FILES, false);
		vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
		await expect(entry(undefined, undefined, handlerFails)(press)).rejects.toBe(failed);
		expect(reload).not.toHaveBeenCalled();
	});
});

// The page file is gone from the server, but the browser's record does not say so: it dropped the file before any answer because the visitor is leaving, or the record is full.
test.each([
	['Firefox records it with status 0', NAMED, { ...FILES, '/build/chunk-a.js': 0 }, true, []],
	['Firefox has no entry of it, its record being full', NAMED, { '/build/chunk-b.js': 200 }, true, []],
	['WebKit has no entry of it', NAMELESS, { '/build/chunk-b.js': 200 }, false, ['/build/chunk-b.js']],
])('a click whose failed file is not recorded as answered keeps the page: %s', async (_how, message, record, told, questions) => {
	const reload = stubPage();
	const asked = stubFiles(record, told, { ...FILES, '/build/chunk-a.js': 404 });
	const failed = new TypeError(message);
	const pressed = entry(undefined, undefined, () => Promise.reject(failed))({
		root: root('pages/left.tsui', ['/build/chunk-a.js', '$mlLeft']).element,
		event: { type: 'click' },
	});
	await expect(pressed).rejects.toBe(failed);
	expect(reload).not.toHaveBeenCalled();
	expect(asked()).toEqual(questions);
});

test('a press that leaves the page, or that no handler claimed, is not overtaken by the reload', async () => {
	const reload = stubPage();
	const gone = new TypeError('Failed to fetch dynamically imported module: /build/chunk-a.js');
	const resume = entry({ '/pages/gone.mdx': vi.fn<Loader>().mockRejectedValue(gone) });
	const page = root('pages/gone.mdx').element;
	const on = (at: object | null) => ({ closest: () => at && { hasAttribute: () => false, ...at } });
	const link = on({ localName: 'a', hasAttribute: () => true });
	const field = on({ localName: 'input', type: 'text' });
	const send = on({ localName: 'button', type: 'submit', form: {} });
	const button = on({ localName: 'button', type: 'button' });
	for (const input of [
		{ event: { type: 'click', target: link } },
		{ event: { type: 'click', target: send } },
		{ event: { type: 'submit', target: on(null) } },
		{ event: { type: 'submit', target: on(null), defaultPrevented: true, __mGo: 1 } },
		{ event: { type: 'input', target: field }, eventRecord: null },
		{ event: { type: 'click', target: on(null) }, eventRecord: null },
	])
		await expect(resume({ root: page, ...input })).rejects.toBe(gone);
	expect(reload).not.toHaveBeenCalled();
	await resume({ root: page, event: { type: 'click', target: button }, eventRecord: null });
	expect(reload).toHaveBeenCalledTimes(1);
	vi.stubGlobal('sessionStorage', {});
	await resume({ root: page, event: { type: 'click', target: link, defaultPrevented: true } });
	expect(reload).toHaveBeenCalledTimes(2);
});

test('a form kept from the browser goes back to it unless it was already being sent', async () => {
	const reload = stubPage();
	const gone = new TypeError('Failed to fetch dynamically imported module: /build/chunk-a.js');
	const resume = entry({ '/pages/gone.mdx': vi.fn<Loader>().mockRejectedValue(gone) });
	const page = root('pages/gone.mdx').element;
	const native = vi.fn();
	const submit = (sent?: boolean) => ({ type: 'submit', defaultPrevented: true, __mKept: Promise.resolve({ native, sent }) });
	await resume({ root: page, event: submit() });
	expect(native).toHaveBeenCalledTimes(1);
	expect(reload).not.toHaveBeenCalled();
	await resume({ root: page, event: submit(true) });
	expect(native).toHaveBeenCalledTimes(1);
	expect(reload).toHaveBeenCalledTimes(1);
});

test('a handler error or a handler chunk failure is judged the same way as the route chunk', async () => {
	const reload = stubPage();
	const handlerError = new Error('handler failed');
	const gone = new TypeError('Failed to fetch dynamically imported module: /build/chunk-b.js');
	const handler = vi.fn().mockRejectedValueOnce(handlerError).mockRejectedValueOnce(gone);
	const resume = entry({ '/pages/ok.mdx': async () => ({ resumeContainerEvent: handler }) });
	const page = root('pages/ok.mdx').element;
	await expect(resume({ root: page, event: { type: 'click' } })).rejects.toBe(handlerError);
	expect(reload).not.toHaveBeenCalled();
	await resume({ root: page, event: { type: 'click' } });
	expect(reload).toHaveBeenCalledTimes(1);
});

test('a built page imports the resume module its route script names, once, and evaluates it through its loader', async () => {
	const handler = vi.fn();
	const evaluate = vi.fn(() => ({ resumeContainerEvent: handler }));
	const load = vi.fn(async (_url: string) => ({ $mlPage: evaluate }));
	const resume = entry(undefined, undefined, load);
	const page = root('pages/shelf/a.tsui', ['/build/chunk-a.js', '$mlPage']).element;
	await Promise.all([resume({ root: page, value: 1 }), resume({ root: page, value: 2 })]);
	await resume({ root: page, value: 3 });
	expect(load.mock.calls).toEqual([['/build/chunk-a.js']]);
	expect(evaluate).toHaveBeenCalledTimes(1);
	expect(handler.mock.calls.map(([input]) => input.value)).toEqual([1, 2, 3]);

	const own = vi.fn();
	load.mockResolvedValueOnce({ resumeContainerEvent: own } as never);
	await resume({ root: root('pages/notes.mdx', ['/build/chunk-b.js']).element, value: 4 });
	expect(own).toHaveBeenCalledTimes(1);

	const read = vi.fn();
	const init = vi.fn();
	load.mockResolvedValueOnce({ $init: init, $held: { resumeContainerEvent: read } } as never);
	await resume({
		root: root('pages/guide.mdx', ['/build/chunk-d.js', '$init', '$held']).element,
		value: 5,
	});
	expect(init).toHaveBeenCalledTimes(1);
	expect(read).toHaveBeenCalledTimes(1);
});

test('a click whose named resume chunk a deploy removed loads the page again once', async () => {
	const reload = stubPage();
	const gone = new TypeError('Failed to fetch dynamically imported module: /build/chunk-c.js');
	const resume = entry(undefined, undefined, () => Promise.reject(gone));
	const page = root('pages/gone.tsui', ['/build/chunk-c.js', '$mlGone']).element;
	await resume({ root: page, event: { type: 'click' } });
	expect(reload).toHaveBeenCalledTimes(1);
	await expect(resume({ root: page, event: { type: 'click' } })).rejects.toBe(gone);
	expect(reload).toHaveBeenCalledTimes(1);
});
