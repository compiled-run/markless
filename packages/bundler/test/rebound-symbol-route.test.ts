import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { beforeAll, expect, test } from 'vitest';
import { emitSymbolRouteTable } from '../src/rebound-symbol-route.ts';
import { markless } from '../src/vite/index.ts';
import { marklessWhenLoaded } from '../../web/src/fns/resident-load.ts';

// The page composes RelayRow twice; each RelayRow hands its Row an arrow that calls
// RelayRow's own `onPicked` prop. Row invokes that arrow by instance path, so the
// page's route must answer it with the bound row carrying that edge's captures.
const fixtureRoot = fileURLToPath(new URL('./fixtures/rebound-route', import.meta.url));
// Page places Board, Board places Editor, all in one module; Editor's bound row is spelled from the module root.
const nestedFixtureRoot = fileURLToPath(new URL('./fixtures/rebound-route-nested', import.meta.url));
// Page places Panel three times, Panel places Picker: each copy's Picker callback has its own bound row.
const copiesFixtureRoot = fileURLToPath(new URL('./fixtures/rebound-route-copies', import.meta.url));

const ROUTE_FUNCTION =
	/const marklessSsrLoadSymbolRouteImports = [\s\S]*?function marklessSsrLoadSymbolRoute\(symbolId, consumed = ""\) \{[\s\S]*?\n\}/;
const REBOUND_IMPORT =
	/import \{ marklessReboundSymbol as marklessSsrLoadSymbolRouteRebound \} from "[^"]*rebound-symbol[^"]*";/;

async function pageCode(root = fixtureRoot): Promise<string> {
	const server = await createServer({
		root,
		configFile: false,
		logLevel: 'error',
		appType: 'custom',
		server: { middlewareMode: true, hmr: false, preTransformRequests: false, watch: null },
		plugins: [markless() as never],
	});
	try {
		const result = await server.transformRequest('/page.tsui');
		if (!result) throw new Error('page.tsui did not transform');
		return result.code;
	} finally {
		await server.close();
	}
}

function runRoute(source: string) {
	const calls: string[] = [];
	const route = new Function(
		'__mxImport',
		'marklessLoadLocalSymbol',
		'marklessSsrLoadSymbolRouteRebound',
		'marklessSsrLoadSymbolRouteWhenLoaded',
		`${source.replace(/\bimport\(/g, '__mxImport(')}\nreturn marklessSsrLoadSymbolRoute;`,
	)(
		async (specifier: string) => ({
			loadSymbol: (symbolId: string) => {
				calls.push(`import ${specifier} -> ${symbolId}`);
				return `child ${symbolId}`;
			},
		}),
		(symbolId: string) => {
			calls.push(`local ${symbolId}`);
			return `local ${symbolId}`;
		},
		(loaded: unknown, prefix: string, loadUnbound: () => unknown) => ({
			loaded,
			prefix,
			loadUnbound,
		}),
		marklessWhenLoaded,
	) as (symbolId: string) => unknown;
	return { route, calls };
}

// The first page loads the compiler, which takes seconds on a busy machine.
beforeAll(async () => {
	await pageCode();
}, 30_000);

test('a child symbol its edge binds is answered by that edge bound row, under the edge prefix', async () => {
	const code = await pageCode();
	expect(code).toMatch(REBOUND_IMPORT);
	const routeSource = ROUTE_FUNCTION.exec(code)?.[0];
	if (!routeSource) throw new Error('page.tsui emitted no symbol route function');
	const { route, calls } = runRoute(routeSource);

	const second = route('c1:symbol:0') as {
		loaded: unknown;
		prefix: string;
		loadUnbound: () => unknown;
	};
	expect(second.prefix).toBe('c1:');
	expect(second.loaded).toBe('local bound:symbol%3A0:1');
	const first = route('c0:symbol:0') as { loaded: unknown };
	expect(first.loaded).toBe('local bound:symbol%3A0:0');

	// The unbound child symbol stays reachable for a caller the bound row cannot place.
	await second.loadUnbound();
	expect(calls.at(-1)).toBe('import /relay-row.tsui?import&markless-symbols -> symbol:0');

	// An id the edge does not bind still goes to the child module as spelled.
	await route('c1:bound:symbol%3A0:0');
	expect(calls.at(-1)).toBe(
		'import /relay-row.tsui?import&markless-symbols -> bound:symbol%3A0:0',
	);
});

test('a same-module child two levels down is rebound under every prefix the table consumed', async () => {
	const code = await pageCode(nestedFixtureRoot);
	const routeSource = ROUTE_FUNCTION.exec(code)?.[0];
	if (!routeSource) throw new Error('page.tsui emitted no symbol route function');
	const { route } = runRoute(routeSource);

	const routed = (await route('c0:c1:symbol:1')) as { loaded: unknown; prefix: string };
	expect(routed.prefix).toBe('c0:c1:');
	expect(routed.loaded).toMatch(/^local bound:symbol%3A1:0\/1\[/);
});

test('each copy of a same-module owner reaches the bound row of its own instance path', async () => {
	const code = await pageCode(copiesFixtureRoot);
	const routeSource = ROUTE_FUNCTION.exec(code)?.[0];
	if (!routeSource) throw new Error('page.tsui emitted no symbol route function');
	const { route } = runRoute(routeSource);

	for (const copy of [0, 1, 2]) {
		const routed = (await route(`c${copy}:c3:symbol:1`)) as { loaded: unknown; prefix: string };
		expect(routed.prefix).toBe(`c${copy}:c3:`);
		expect(routed.loaded).toMatch(new RegExp(`^local bound:symbol%3A1:${copy}/3\\[`));
	}
});

test("a child's answer goes through the table's forwarded rows, and a bound row names the id it stands for", async () => {
	const source = emitSymbolRouteTable({
		routes: [
			{
				prefix: 'c1:',
				importSource: '/own.tsui',
				boundSymbols: { 'symbol:0': 'bound:symbol%3A0:1' },
			},
			{
				prefix: 'c0:',
				importSource: '/list.tsui',
				forwardedSymbols: { 'bound:symbol%3A0:0': 'bound:(bound:symbol%3A0:0):0' },
			},
		],
		functionName: 'route',
		fallbackName: 'local',
		reboundName: 'rebound',
	})
		.split('\n')
		.filter((line) => !line.startsWith('import '))
		.join('\n');
	const route = new Function(
		'__mxImport',
		'local',
		'rebound',
		'reboundForwarded',
		'routeWhenLoaded',
		`${source.replace(/\bimport\(/g, '__mxImport(')}\nreturn route;`,
	)(
		async (specifier: string) => ({
			loadSymbol: (symbolId: string) => `${specifier} ${symbolId}`,
		}),
		(symbolId: string) => `local ${symbolId}`,
		(...args: unknown[]) => ({ rebound: args.filter((arg) => typeof arg === 'string') }),
		async (loaded: unknown, forwarded: unknown, prefix: string, _local: unknown, asked: string) => ({
			asked,
			forwarded,
			prefix,
			child: await loaded,
		}),
		marklessWhenLoaded,
	) as (symbolId: string) => unknown;

	expect(await route('c0:c0:symbol:0')).toEqual({
		asked: 'c0:symbol:0',
		forwarded: '0',
		prefix: 'c0:',
		child: '/list.tsui c0:symbol:0',
	});
	expect(await route('c1:symbol:0')).toEqual({
		rebound: ['local bound:symbol%3A0:1', 'c1:', 'bound:symbol%3A0:1'],
	});
	expect(await route('c1:symbol:4')).toBe('/own.tsui symbol:4');
});

test('a symbol that needs it is told the path its component stands at in its own file', () => {
	const source = emitSymbolRouteTable({
		routes: [
			{ prefix: 'c0:' },
			{ prefix: 'c1:', importSource: './self.tsui', selfRecursive: true },
			{ prefix: 'c2:', importSource: './other.tsui' },
		],
		functionName: 'route',
		fallbackName: 'local',
		reboundName: 'rebound',
		ownerFilePathSymbols: ['symbol:1'],
	})
		.replace(/^import .*$/gm, '')
		.replace(/\bimport\(/g, 'load(');
	const asked: unknown[][] = [];
	const route = new Function(
		'load',
		'local',
		'routeOwnerFilePath',
		'routeWhenLoaded',
		`${source}\nreturn route;`,
	)(
		(file: string) => ({ loadSymbol: (...args: unknown[]) => void asked.push([file, ...args]) }),
		(symbolId: string) => symbolId,
		(symbolId: string, path: string) => `${symbolId} at ${path || 'its root'}`,
		(mod: unknown, use: (mod: unknown) => unknown) => use(mod),
	) as (symbolId: string, consumed?: string, above?: string) => unknown;

	expect(route('symbol:1')).toBe('symbol:1 at its root');
	expect(route('c0:symbol:1')).toBe('symbol:1 at c0:');
	expect(route('c0:symbol:2')).toBe('symbol:2');
	expect(route('c0:symbol:1', '', 'c1:')).toBe('symbol:1 at c1:c0:');
	route('c0:c1:symbol:1');
	route('c0:c2:symbol:1');
	expect(asked).toEqual([
		['./self.tsui', 'symbol:1', '', 'c0:c1:'],
		['./other.tsui', 'symbol:1', '', ''],
	]);
});
