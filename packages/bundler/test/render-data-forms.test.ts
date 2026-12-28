import { expect, test } from 'vitest';
import { handlersOfFirstUse, servedFormsWithFullBeside } from '../src/hooks/render-data-forms.ts';
import type { MarklessTransformManifest, MarklessVirtualModule } from '../src/types.ts';

const full = (name: string) => `virtual:markless:render-data:${name}.tsui`;
const served = (name: string) => `virtual:markless:render-data-served:${name}.tsui`;
const page = (name: string) =>
	[`/app/pages/${name}.tsui?markless-route`, `/app/pages/${name}.tsui?markless-resume`] as const;

/** `imports` names what each parsed module imports; `waiting` what each form not yet parsed will. */
function forms(
	imports: Record<string, readonly string[]>,
	waiting: Record<string, readonly string[]> = {},
	entries: readonly string[] = [],
	loadedAhead: readonly string[] = [],
) {
	const resolved = (id: string) => (id.startsWith('virtual:') ? `\0${id}` : id);
	const modules = new Map(
		Object.entries(imports).map(([id, imported]) => [resolved(id), imported.map(resolved)]),
	);
	const graph = {
		getModuleIds: () => modules.keys(),
		getModuleInfo: (id: string) =>
			modules.has(id)
				? {
						importedIds: modules.get(id),
						dynamicallyImportedIds: [],
						isEntry: entries.includes(id),
					}
				: null,
	} as unknown as Parameters<typeof servedFormsWithFullBeside>[0];
	const generated = new Map(
		Object.entries(waiting).map(([id, renderDataChildren]) => [
			id,
			{
				id,
				type: 'render-data-served',
				source: '',
				renderDataChildren,
			} as MarklessVirtualModule,
		]),
	);
	return Object.fromEntries(servedFormsWithFullBeside(graph, generated, new Set(loadedAhead)));
}

test('a page that loads both forms of a component keeps the full one', () => {
	const [route, resume] = page('home');
	expect(
		forms(
			{ [route]: [], [resume]: [served('list'), full('tip')] },
			{ [served('list')]: [served('tip')] },
		),
	).toEqual({
		[served('tip')]: full('tip'),
	});
});

test('one page that needs only the served form keeps it for every page', () => {
	const [home, homeResume] = page('home');
	const [plain, plainResume] = page('plain');
	expect(
		forms({
			[home]: [],
			[homeResume]: [served('tip'), full('tip')],
			[plain]: [],
			[plainResume]: [served('tip')],
		}),
	).toEqual({});
});

test('a form stays when one it brings is still needed by another page', () => {
	const [home, homeResume] = page('home');
	const [plain, plainResume] = page('plain');
	const imports = {
		[home]: [],
		[homeResume]: [served('list'), full('list')],
		[plain]: [],
		[plainResume]: [served('tip')],
	};
	const waiting = { [served('list')]: [served('tip')], [full('list')]: [full('tip')] };
	expect(forms(imports, waiting)).toEqual({});
	expect(forms({ ...imports, [plainResume]: [] }, waiting)).toEqual({
		[served('list')]: full('list'),
		[served('tip')]: full('tip'),
	});
});

test('the full form a move to the page loads does not count', () => {
	const [route, resume] = page('home');
	expect(
		forms({
			[route]: [full('tip')],
			[resume]: [served('tip'), route, 'virtual:markless:render-data-csr-entry:home.tsui'],
			'virtual:markless:render-data-csr-entry:home.tsui': [full('tip')],
		}),
	).toEqual({});
});

test('the full form only a handler imports counts when the page loads that handler ahead', () => {
	const [route, resume] = page('home');
	const handler = 'virtual:markless:symbol:tip.tsui:symbol%3A0';
	const imports = { [route]: [], [resume]: [served('tip'), handler], [handler]: [full('tip')] };
	expect(forms(imports)).toEqual({});
	expect(forms(imports, {}, [], [handler])).toEqual({ [served('tip')]: full('tip') });
});

test('a page loads ahead what the controls of a file name, but not the markup an @if shows later', () => {
	const ids = (names: readonly string[]) =>
		names.map((name) => `virtual:markless:symbol:%2Fapp%2Ftip.tsui:${encodeURIComponent(name)}`);
	const compile = (query: string, firstUse?: 'unknown' | readonly string[]) =>
		({
			source: `/app/tip.tsui${query}`,
			symbolGroups: { 'symbol:1': 'group:a' },
			runtimeDemandMap: {
				symbols: [
					{ symbolId: 'symbol:0', kind: 'event-handler' },
					{ symbolId: 'symbol:1', kind: 'async-settle' },
					{ symbolId: 'symbol:2', kind: 'branch-update' },
				],
				actions: firstUse
					? [{ firstUse: firstUse === 'unknown' ? firstUse : { symbolIds: firstUse } }]
					: [],
			},
		}) as unknown as MarklessTransformManifest;
	const ahead = (...compiles: MarklessTransformManifest[]) => [...handlersOfFirstUse(compiles)];
	expect(ahead(compile(''))).toEqual([]);
	expect(ahead(compile('', ['symbol:1', 'symbol:2']))).toEqual(ids(['symbol:1', 'group:a']));
	expect(ahead(compile('', 'unknown'))).toEqual(ids(['symbol:0', 'symbol:1', 'group:a', 'symbol:2']));
	// Another compile of the file that names less decides; one without a control says nothing.
	expect(ahead(compile('', 'unknown'), compile('?a', ['symbol:0']), compile('?b'))).toEqual(
		ids(['symbol:0']),
	);
});

test('the pages another page links are not part of it', () => {
	const [home, homeResume] = page('home');
	const [other, otherResume] = page('other');
	expect(
		forms({
			[home]: [],
			[homeResume]: [served('tip'), otherResume],
			[other]: [],
			[otherResume]: [full('tip')],
		}),
	).toEqual({});
});

test('an app without a router counts each entry as a page', () => {
	expect(forms({ '/app/main.ts': [served('tip'), full('tip')] }, {}, ['/app/main.ts'])).toEqual({
		[served('tip')]: full('tip'),
	});
	expect(
		forms(
			{ '/app/main.ts': [served('tip'), full('tip')], '/app/admin.ts': [served('tip')] },
			{},
			['/app/main.ts', '/app/admin.ts'],
		),
	).toEqual({});
});
