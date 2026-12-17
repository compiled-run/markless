import { expect, test } from 'vitest';
import { entryFacts, type GraphView } from '../src/vite/data-facts.ts';

// The build lists a page or write only when every module its server code reaches is framework code, data that reports
// itself, or code that keeps to the process; it names in-process state with one name, as no fact yet tells stores apart.

type Module = {
	readonly code: string;
	readonly imports?: readonly string[];
	readonly reports?: true;
	readonly shipped?: string;
};

function view(modules: Record<string, Module>): GraphView {
	return {
		imports: (id) => modules[id]?.imports ?? (modules[id] ? [] : undefined),
		external: (id) => !(id in modules),
		transformed: (id) => modules[id]?.code,
		rendered: (id) => modules[id]?.shipped ?? modules[id]?.code,
		reports: (id) => modules[id]?.reports === true,
	};
}

const facts = (modules: Record<string, Module>, middleware: readonly string[] = []) =>
	entryFacts(
		{
			pages: new Map(
				Object.keys(modules)
					.filter((id) => id.startsWith('pages/'))
					.map((id) => [id, id]),
			),
			writes: new Map(
				Object.keys(modules)
					.filter((id) => id.startsWith('api/'))
					.map((id) => [id, id]),
			),
			middleware,
		},
		view(modules),
	);

test('a page whose data comes only from a reporting module is listed with no names, whatever that module imports', () => {
	expect(
		facts({
			'pages/job.tsrx': {
				code: 'import run from "sql/job.sql"; export default function Job() @{ <p>{run()}</p> }',
				imports: ['sql/job.sql'],
			},
			'sql/job.sql': { code: 'select 1', imports: ['node:sqlite'], reports: true },
			'api/pay.ts': {
				code: 'import run from "sql/pay.sql"; export default () => run();',
				imports: ['sql/pay.sql'],
			},
			'sql/pay.sql': { code: 'insert', reports: true },
		}),
	).toEqual({ pages: { 'pages/job.tsrx': [] }, writes: { 'api/pay.ts': [] } });
});

test('a page that reaches the network, the global object or a module the build left out is not listed', () => {
	expect(
		facts({
			'pages/a.tsrx': {
				code: 'export default function A() @{ <p /> }',
				imports: ['lib/net.ts'],
			},
			'lib/net.ts': { code: 'export const load = () => fetch("/x");' },
			'pages/b.tsrx': {
				code: 'export default function B() @{ <p /> }',
				imports: ['lib/shared.ts'],
			},
			'lib/shared.ts': {
				code: 'const s = (globalThis.s ??= new Map()); export const get = (k) => s.get(k);',
			},
			'pages/c.tsrx': {
				code: 'export default function C() @{ <p /> }',
				imports: ['some-driver'],
			},
		}).pages,
	).toEqual({});
});

test('code the server build drops is not judged: a browser-only request in a branch the server never runs', () => {
	expect(
		facts({
			'pages/a.tsrx': {
				code: 'export default function A() @{ <p /> }',
				imports: ['lib/load.ts'],
			},
			'lib/load.ts': {
				code: 'export async function load() { if (import.meta.env.SSR) return 1; return fetch("/api"); }',
				shipped: 'async function load() { return 1; }',
			},
		}).pages,
	).toEqual({ 'pages/a.tsrx': [] });
});

test('module state names the page and the write that reach it; a component keeps values per render only', () => {
	expect(
		facts({
			'pages/board.tsrx': {
				code: 'import { cards } from "server/boards.ts"; export default function Board({ params }) @{ const shown = computed(async () => cards(params.id)); <p>{shown}</p> }',
				imports: ['server/boards.ts'],
			},
			'server/boards.ts': {
				code: 'const boards = new Map(); export const cards = (id) => boards.get(id); export const add = (id, c) => boards.get(id).push(c);',
			},
			'pages/help.tsrx': {
				code: 'export default function Help() @{ let open = false; <button onClick={() => (open = !open)} /> }',
			},
			'api/card.ts': {
				code: 'import { add } from "server/boards.ts"; export default () => add("a", 1);',
				imports: ['server/boards.ts'],
			},
		}),
	).toEqual({
		pages: { 'pages/board.tsrx': ['state'], 'pages/help.tsrx': [] },
		writes: { 'api/card.ts': ['state'] },
	});
});

test('what middleware reaches counts for every page and write', () => {
	const modules = {
		'pages/a.tsrx': { code: 'export default function A() @{ <p /> }' },
		'api/w.ts': { code: 'export default () => 1;' },
		'middleware/limit.ts': {
			code: 'const hits = new Map(); export default (http) => { hits.set(1, 2); };',
		},
	};
	expect(facts(modules, ['middleware/limit.ts'])).toEqual({
		pages: { 'pages/a.tsrx': ['state'] },
		writes: { 'api/w.ts': ['state'] },
	});
	expect(
		facts(
			{
				...modules,
				'middleware/remote.ts': { code: 'export default () => fetch("/auth");' },
			},
			['middleware/remote.ts'],
		),
	).toEqual({
		pages: {},
		writes: {},
	});
});
