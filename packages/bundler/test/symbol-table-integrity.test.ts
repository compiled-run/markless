import { describe, expect, test } from 'vitest';
import {
	rewriteGeneratedSymbolTableUrls,
	verifyGeneratedSymbolTableRoutes,
} from '../src/build/symbol-table.ts';
import type { MarklessTransformManifest } from '../src/types.ts';

describe('generated symbol-table identity integrity', () => {
	test.each(['local', 'renamed'])(
		'accepts a retained %s symbol namespace inside its direct route chunk',
		(name) => {
			const source = `/components/${name}.tsrx`;
			const resolver = `virtual:markless:resolver:${name}`;
			const symbol = {
				symbolId: 'symbol:0',
				virtualModuleId: `virtual:markless:symbol:${name}:0`,
				exportName: `run_${name}`,
				kind: 'event' as const,
			};
			const manifest = {
				source,
				payload: { virtualModuleId: 'payload' },
				resolver: { virtualModuleId: resolver },
				symbols: [symbol],
			};
			const bundle = {
				'pack.js': {
					...chunk({
						fileName: 'pack.js',
						moduleIds: [source, resolver, `\0${symbol.virtualModuleId}`],
					}),
					modules: {
						[`\0${symbol.virtualModuleId}`]: { renderedExports: [symbol.exportName] },
					},
				},
			};
			expect(verifyGeneratedSymbolTableRoutes(bundle, [manifest])).toEqual({
				verified: 1,
				errors: [],
			});
		},
	);

	test.each(['missing', 'wrong-export', 'wrong-module', 'external', 'table'])(
		'rejects %s evidence for a symbol absent from public exports',
		(mode) => {
			const source = '/components/local.tsrx';
			const resolver = 'virtual:markless:resolver:local';
			const symbol = {
				symbolId: 'symbol:0',
				virtualModuleId: 'virtual:markless:symbol:local:0',
				exportName: 'run_local',
				kind: 'event' as const,
			};
			const manifest = {
				source,
				payload: { virtualModuleId: 'payload' },
				resolver: { virtualModuleId: resolver },
				symbols: [symbol],
			};
			const target = {
				...chunk({
					fileName: 'pack.js',
					moduleIds: [
						symbol.virtualModuleId,
						...(mode === 'external' ? [] : [source, resolver]),
					],
				}),
				modules:
					mode === 'missing'
						? {}
						: {
								[mode === 'wrong-module'
									? 'another-module'
									: symbol.virtualModuleId]: {
									renderedExports: [
										mode === 'wrong-export'
											? 'another_export'
											: symbol.exportName,
									],
								},
							},
			};
			if (mode === 'table')
				target.code = `const table=${JSON.stringify([1, null, resolver, ['./pack.js'], [symbol.exportName], { [symbol.symbolId]: [0, 0] }])};`;
			const bundle =
				mode === 'external'
					? {
							'route.js': chunk({
								fileName: 'route.js',
								moduleIds: [source, resolver],
								dynamicImports: ['pack.js'],
							}),
							'pack.js': target,
						}
					: { 'pack.js': target };
			const result = verifyGeneratedSymbolTableRoutes(bundle, [manifest]);
			expect(result.verified).toBe(0);
			expect(result.errors).toHaveLength(1);
			expect(result.errors[0]).toMatchObject({
				symbolId: symbol.symbolId,
				claimedChunk: 'pack.js',
			});
		},
	);

	test.each([
		{ name: 'aliased', bundleExportsInternal: false },
		{ name: 'aliased beside a native member', bundleExportsInternal: true },
	])(
		'routes a bundled symbol the bundler moved into a shared chunk through its bundle facade ($name)',
		({ bundleExportsInternal }) => {
			const source = '/harbor/Dock.tsrx';
			const resolver = 'virtual:markless:resolver:dock';
			const moved = {
				symbolId: 'symbol:4',
				virtualModuleId: 'virtual:markless:symbol:dock:4',
				exportName: 'symbol_4_dock',
				kind: 'async-computed-runner' as const,
			};
			const kept = {
				symbolId: 'symbol:2',
				virtualModuleId: 'virtual:markless:symbol:dock:2',
				exportName: 'symbol_2_dock',
				kind: 'event' as const,
			};
			const manifest = {
				source,
				payload: { virtualModuleId: 'payload' },
				resolver: { virtualModuleId: resolver },
				symbols: [kept, moved],
			};
			const bundleId = '\0virtual:markless:symbol-bundle:dock:0';
			const bundle: Record<string, unknown> = {
				'route.js': {
					...chunk({ fileName: 'route.js', moduleIds: [source, resolver] }),
					code: `const table=${JSON.stringify([1, null, resolver, [kept.virtualModuleId, moved.virtualModuleId], [kept.exportName, moved.exportName], { [kept.symbolId]: [0, 0], [moved.symbolId]: [1, 1] }])};`,
				},
				'shared.js': {
					...chunk({
						fileName: 'shared.js',
						moduleIds: ['/harbor/feed.ts', `\0${moved.virtualModuleId}`],
						exports: ['n', 't'],
					}),
					modules: {
						'/harbor/feed.ts': { renderedExports: ['loadFeed'] },
						[`\0${moved.virtualModuleId}`]: { renderedExports: [moved.exportName] },
					},
				},
				'bundle.js': {
					...chunk({
						fileName: 'bundle.js',
						moduleIds: [bundleId, `\0${kept.virtualModuleId}`],
						exports: [
							kept.exportName,
							moved.exportName,
							...(bundleExportsInternal ? ['q'] : []),
						],
					}),
					facadeModuleId: bundleId,
					imports: ['shared.js'],
					modules: {
						[`\0${kept.virtualModuleId}`]: { renderedExports: [kept.exportName] },
					},
				},
			};

			const rewrite = rewriteGeneratedSymbolTableUrls(bundle);
			expect(rewrite.unresolved).toEqual([]);
			const route = (bundle['route.js'] as { code: string }).code;
			expect(route).not.toContain('./shared.js');
			expect(route).toContain('["./bundle.js"]');
			expect(verifyGeneratedSymbolTableRoutes(bundle, [manifest])).toEqual({
				verified: 2,
				errors: [],
			});
		},
	);

	test('still rejects an aliased symbol chunk no public exporter imports', () => {
		const resolver = 'virtual:markless:resolver:quay';
		const symbol = {
			symbolId: 'symbol:1',
			virtualModuleId: 'virtual:markless:symbol:quay:1',
			exportName: 'symbol_1_quay',
			kind: 'event' as const,
		};
		const manifest = {
			source: '/quay.tsrx',
			payload: { virtualModuleId: 'payload' },
			resolver: { virtualModuleId: resolver },
			symbols: [symbol],
		};
		const bundle: Record<string, unknown> = {
			'route.js': {
				...chunk({ fileName: 'route.js', moduleIds: ['/quay.tsrx', resolver] }),
				code: `const table=${JSON.stringify([1, null, resolver, [symbol.virtualModuleId], [symbol.exportName], { [symbol.symbolId]: [0, 0] }])};`,
			},
			'shared.js': {
				...chunk({
					fileName: 'shared.js',
					moduleIds: [symbol.virtualModuleId],
					exports: ['t'],
				}),
				modules: { [symbol.virtualModuleId]: { renderedExports: [symbol.exportName] } },
			},
		};
		rewriteGeneratedSymbolTableUrls(bundle);
		const result = verifyGeneratedSymbolTableRoutes(bundle, [manifest]);
		expect(result.verified).toBe(0);
		expect(result.errors[0]).toMatchObject({
			symbolId: symbol.symbolId,
			claimedChunk: 'shared.js',
		});
	});

	test('does not confuse resolver tables sharing one transport chunk', () => {
		const resolver = 'virtual:markless:resolver:current';
		const symbol = {
			symbolId: 'symbol:0',
			virtualModuleId: 'virtual:markless:symbol:current:0',
			exportName: 'run',
			kind: 'event' as const,
		};
		const manifest = {
			source: '/current.tsrx',
			payload: { virtualModuleId: 'payload' },
			resolver: { virtualModuleId: resolver },
			symbols: [symbol],
		};
		const table = (id: string, url: string) =>
			JSON.stringify([1, null, id, [url], ['run'], { 'symbol:0': [0, 0] }]);
		const bundle = {
			'pack.js': {
				...chunk({ fileName: 'pack.js', moduleIds: [resolver] }),
				code: `const other=${table('virtual:markless:resolver:other', './wrong.js')};const current=${table(resolver, './correct.js')};`,
			},
			'correct.js': chunk({
				fileName: 'correct.js',
				moduleIds: [symbol.virtualModuleId],
				exports: ['run'],
			}),
		};
		expect(verifyGeneratedSymbolTableRoutes(bundle, [manifest])).toEqual({
			verified: 1,
			errors: [],
		});
	});

	// The minifier prints 1000 as `1e3`, so a table past 1,000 rows carries exponent indexes.
	test('reads and compacts table rows whose indexes the minifier printed with an exponent', () => {
		const resolver = 'virtual:markless:resolver:wide';
		const count = 2_001;
		const symbols = Array.from({ length: count }, (_, index) => ({
			symbolId: `symbol:${index}`,
			virtualModuleId: `virtual:markless:symbol:wide:${index}`,
			exportName: `run_${index}`,
			kind: 'event' as const,
		}));
		const manifest = {
			source: '/wide.tsrx',
			payload: { virtualModuleId: 'payload' },
			resolver: { virtualModuleId: resolver },
			symbols,
		};
		const minified = (index: number) =>
			index % 1000 === 0 && index > 0 ? `${index / 1000}e3` : String(index);
		const rows = symbols
			.map((symbol, index) => `"${symbol.symbolId}":[${minified(index)},${minified(index)}]`)
			.join(',');
		const bundle: Record<string, unknown> = {
			'route.js': {
				...chunk({ fileName: 'route.js', moduleIds: ['/wide.tsrx', resolver] }),
				code: `const table=[1,null,${JSON.stringify(resolver)},${JSON.stringify(symbols.map((symbol) => symbol.virtualModuleId))},${JSON.stringify(symbols.map((symbol) => symbol.exportName))},{${rows}}];`,
			},
			'pack.js': {
				...chunk({
					fileName: 'pack.js',
					moduleIds: symbols.map((symbol) => symbol.virtualModuleId),
					exports: symbols.map((symbol) => symbol.exportName),
				}),
				modules: Object.fromEntries(
					symbols.map((symbol) => [
						symbol.virtualModuleId,
						{ renderedExports: [symbol.exportName] },
					]),
				),
			},
		};

		expect(rewriteGeneratedSymbolTableUrls(bundle).unresolved).toEqual([]);
		const route = (bundle['route.js'] as { code: string }).code;
		expect(route).toContain('"symbol:1000":[0,1e3]');
		expect(route).toContain('"symbol:2000":[0,2e3]');
		expect(verifyGeneratedSymbolTableRoutes(bundle, [manifest])).toEqual({
			verified: count,
			errors: [],
		});
	});

	test('rejects unemitted and queried-id-only symbol chunks', () => {
		const source = '/workspace/app/pages/index.tsrx';
		const missingId = 'virtual:markless:symbol:missing';
		const queriedOnlyId = 'virtual:markless:symbol:queried-only';
		const manifest: MarklessTransformManifest = {
			source,
			payload: { virtualModuleId: 'virtual:markless:payload:index' },
			resolver: { virtualModuleId: 'virtual:markless:resolver:index' },
			symbols: [
				{
					symbolId: 'symbol:missing',
					virtualModuleId: missingId,
					exportName: 'missingSymbol',
					kind: 'event',
				},
				{
					symbolId: 'symbol:queried-only',
					virtualModuleId: queriedOnlyId,
					exportName: 'queriedOnlySymbol',
					kind: 'event',
				},
			],
		};
		const bundle = {
			'index.js': chunk({
				fileName: 'index.js',
				moduleIds: [source],
				dynamicImports: ['queried-only.js'],
			}),
			'queried-only.js': chunk({
				fileName: 'queried-only.js',
				moduleIds: [`${queriedOnlyId}?markless-route`],
				exports: ['queriedOnlySymbol'],
			}),
		};

		expect(verifyGeneratedSymbolTableRoutes(bundle, [manifest])).toEqual({
			verified: 0,
			errors: [
				{
					symbolId: 'symbol:missing',
					claimedChunk: '<missing symbol chunk>',
					reason: `generated symbol module ${missingId} was not emitted`,
				},
				{
					symbolId: 'symbol:queried-only',
					claimedChunk: '<missing symbol chunk>',
					reason: `generated symbol module ${queriedOnlyId} was not emitted`,
				},
			],
		});
	});

	test('routes a packed source through the chunk holding it, not its re-export facade', () => {
		const source = '/lantern/Wick.tsrx?markless-symbols';
		const symbol = {
			symbolId: 'symbol:0',
			virtualModuleId: 'virtual:markless:symbol:wick:0',
			exportName: 'symbol_0_wick',
			kind: 'event' as const,
		};
		const manifest = {
			source,
			payload: { virtualModuleId: 'payload' },
			resolver: { virtualModuleId: 'virtual:markless:resolver:wick' },
			symbols: [symbol],
		};
		const bundle = {
			'facade.js': {
				...chunk({ fileName: 'facade.js', moduleIds: [], exports: ['loadSymbol'] }),
				facadeModuleId: source,
				imports: ['pack.js'],
			},
			'pack.js': {
				...chunk({
					fileName: 'pack.js',
					moduleIds: [source, `\0${symbol.virtualModuleId}`],
					exports: ['loadSymbol'],
				}),
				modules: {
					[`\0${symbol.virtualModuleId}`]: { renderedExports: [symbol.exportName] },
				},
			},
		};
		expect(verifyGeneratedSymbolTableRoutes(bundle, [manifest])).toEqual({
			verified: 1,
			errors: [],
		});
	});

	test.each([
		{ name: 'reads the namespace it picks', pick: true, rendered: true, verified: 1 },
		{ name: 'reads the chunk itself', pick: false, rendered: true, verified: 0 },
		{ name: 'lost the export to tree-shaking', pick: true, rendered: false, verified: 0 },
	])(
		'a direct loader of a symbol packed into another chunk: $name',
		({ pick, rendered, verified }) => {
			const source = '/pages/[...slug].mdx?markless-symbols';
			const symbol = {
				symbolId: 'symbol:0',
				virtualModuleId: 'virtual:markless:symbol:layout:0',
				exportName: 'symbol_0_layout',
				kind: 'dom-update' as const,
			};
			const manifest = {
				source,
				payload: { virtualModuleId: 'payload' },
				resolver: { virtualModuleId: 'virtual:markless:resolver:layout' },
				symbols: [symbol],
			};
			const load = pick
				? 'import("./route.js").then(e=>(e.Ha(),e.qI)).then(e=>read(e,"symbol_0_layout"))'
				: 'import("./route.js").then(e=>read(e,"symbol_0_layout"))';
			const bundle = {
				'loader.js': {
					...chunk({
						fileName: 'loader.js',
						moduleIds: [source],
						dynamicImports: ['route.js'],
					}),
					code: `function loadSymbol(t){return t==="symbol:0"?${load}:Promise.reject()}`,
				},
				'route.js': {
					...chunk({
						fileName: 'route.js',
						moduleIds: [
							'/pages/[...slug].mdx?markless-route',
							`\0${symbol.virtualModuleId}`,
						],
						exports: ['layout_exports', 'init_layout'],
					}),
					modules: {
						[`\0${symbol.virtualModuleId}`]: {
							renderedExports: rendered ? [symbol.exportName] : [],
						},
					},
				},
			};
			expect(verifyGeneratedSymbolTableRoutes(bundle, [manifest]).verified).toBe(verified);
		},
	);

	test.each([
		{ name: 'in the resolver chunk', claimed: 'pack.js', loader: true, verified: 1 },
		{ name: 'in a dynamically imported chunk', claimed: 'child.js', loader: true, verified: 1 },
		{ name: 'without a literal loader', claimed: 'pack.js', loader: false, verified: 0 },
	])(
		'a packed table row is satisfied by its literal load of an unexported symbol $name',
		({ claimed, loader, verified }) => {
			const resolver = 'virtual:markless:resolver:ember';
			const symbol = {
				symbolId: 'symbol:0',
				virtualModuleId: 'virtual:markless:symbol:ember:0',
				exportName: 'symbol_0_ember',
				kind: 'event' as const,
			};
			const manifest = {
				source: '/ember.tsrx',
				payload: { virtualModuleId: 'payload' },
				resolver: { virtualModuleId: resolver },
				symbols: [symbol],
			};
			const holder = {
				...chunk({ fileName: claimed, moduleIds: [`\0${symbol.virtualModuleId}`] }),
				modules: {
					[`\0${symbol.virtualModuleId}`]: { renderedExports: [symbol.exportName] },
				},
			};
			const table = `const table=${JSON.stringify([1, null, resolver, [`./${claimed}`], [symbol.exportName], { [symbol.symbolId]: [0, 0] }])};`;
			const loads = loader
				? `const loads={${JSON.stringify(symbol.symbolId)}:()=>import("./${claimed}")};`
				: '';
			const route = {
				...chunk({
					fileName: 'pack.js',
					moduleIds: [
						'/ember.tsrx',
						resolver,
						...(claimed === 'pack.js' ? holder.moduleIds : []),
					],
					dynamicImports: claimed === 'pack.js' ? [] : [claimed],
				}),
				modules: claimed === 'pack.js' ? holder.modules : {},
				code: `${table}${loads}`,
			};
			const bundle =
				claimed === 'pack.js'
					? { 'pack.js': route }
					: { 'pack.js': route, [claimed]: holder };
			expect(verifyGeneratedSymbolTableRoutes(bundle, [manifest]).verified).toBe(verified);
		},
	);

	describe('many resolvers packed into one chunk', () => {
		const COUNT = 30;
		type Parts = {
			readonly table: string;
			readonly loader: string;
			readonly holder: Record<string, unknown>;
		};
		type Change = (parts: Parts, name: string) => Partial<Parts>;
		// Every resolver repeats the same symbol ids, as resolvers of one build do; `at` breaks one of them.
		const packed = (at = -1, change: Change = () => ({})) => {
			const manifests: MarklessTransformManifest[] = [];
			const bundle: Record<string, Record<string, unknown>> = {};
			const code: string[] = [];
			for (let index = 0; index < COUNT; index++) {
				const name = `part${index}`;
				const fileName = `${name}.js`;
				const resolver = `virtual:markless:resolver:${name}`;
				const symbols = [0, 1].map((each) => ({
					symbolId: `symbol:${each}`,
					virtualModuleId: `virtual:markless:symbol:${name}:${each}`,
					exportName: `symbol_${each}_${name}`,
					kind: 'event' as const,
				}));
				const parts: Parts = {
					table: JSON.stringify([
						1,
						null,
						resolver,
						[],
						symbols.map((symbol) => symbol.exportName),
						{ 'symbol:0': [0, 0], 'symbol:1': [0, 1] },
					]),
					loader: `{"symbol:0":()=>import("./${fileName}"),"symbol:1":()=>import("./${fileName}")}`,
					holder: {
						...chunk({
							fileName,
							moduleIds: symbols.map((symbol) => `\0${symbol.virtualModuleId}`),
						}),
						modules: Object.fromEntries(
							symbols.map((symbol) => [
								`\0${symbol.virtualModuleId}`,
								{ renderedExports: [symbol.exportName] },
							]),
						),
					},
				};
				const { table, loader, holder } = {
					...parts,
					...(index === at ? change(parts, name) : {}),
				};
				code.push(`const table${index}=${table},loads${index}=${loader};`);
				bundle[fileName] = holder;
				manifests.push({
					source: `/${name}.tsrx`,
					payload: { virtualModuleId: 'payload' },
					resolver: { virtualModuleId: resolver },
					symbols,
				});
			}
			bundle['pack.js'] = {
				...chunk({
					fileName: 'pack.js',
					moduleIds: manifests.map((manifest) => manifest.resolver.virtualModuleId),
					dynamicImports: Object.keys(bundle),
				}),
				modules: {},
				code: code.join('\n'),
			};
			return { bundle, manifests };
		};

		test('verifies every symbol of every resolver', () => {
			const { bundle, manifests } = packed();
			expect(verifyGeneratedSymbolTableRoutes(bundle, manifests)).toEqual({
				verified: COUNT * 2,
				errors: [],
			});
		});

		test.each<[string, Change, number, RegExp]>([
			[
				'a table without a row',
				({ table }) => ({ table: table.replace(',"symbol:1":[0,1]', '') }),
				1,
				/has no row/,
			],
			[
				"a table whose row names another symbol's export",
				({ table }) => ({ table: table.replace('"symbol:1":[0,1]', '"symbol:1":[0,0]') }),
				1,
				/claims export/,
			],
			[
				'a loader of a chunk that was not emitted',
				({ loader }) => ({ loader: loader.replace('./', './gone-') }),
				1,
				/was not emitted/,
			],
			[
				"a loader of another part's chunk",
				({ loader }, name) => ({ loader: loader.replace(`${name}.js`, 'part0.js') }),
				1,
				/does not contain its generated symbol module/,
			],
			[
				'a chunk that renders none of its symbols',
				({ holder }) => ({ holder: { ...holder, modules: {} } }),
				2,
				/does not/,
			],
		])('refuses %s, wherever the resolver sits', (_fault, change, count, reason) => {
			for (const at of [1, COUNT / 2, COUNT - 1]) {
				const { bundle, manifests } = packed(at, change);
				const result = verifyGeneratedSymbolTableRoutes(bundle, manifests);
				expect(result.errors).toHaveLength(count);
				for (const error of result.errors) expect(error.reason).toMatch(reason);
				expect(result.verified).toBe(COUNT * 2 - count);
			}
		});

		test('checks a bundle again after its code changed', () => {
			const { bundle, manifests } = packed();
			expect(verifyGeneratedSymbolTableRoutes(bundle, manifests).errors).toEqual([]);
			const pack = bundle['pack.js']!;
			pack.code = (pack.code as string).replace(',"symbol:1":[0,1]', '');
			expect(verifyGeneratedSymbolTableRoutes(bundle, manifests).errors).toHaveLength(1);
		});

		test('reads where modules landed and what a chunk loads once, however many symbols ask', () => {
			const { bundle, manifests } = packed();
			let reads = 0;
			for (const output of Object.values(bundle))
				for (const field of ['moduleIds', 'dynamicImports', 'facadeModuleId']) {
					const value = output[field];
					Object.defineProperty(output, field, { get: () => (reads++, value) });
				}
			expect(verifyGeneratedSymbolTableRoutes(bundle, manifests).verified).toBe(COUNT * 2);
			// A few reads per chunk and per symbol; asking every chunk for every resolver is thousands.
			expect(reads).toBeLessThan(COUNT * 15);
		});
	});
});

function chunk(input: {
	readonly fileName: string;
	readonly moduleIds: readonly string[];
	readonly exports?: readonly string[];
	readonly dynamicImports?: readonly string[];
}) {
	return {
		type: 'chunk' as const,
		fileName: input.fileName,
		code: 'export {};',
		moduleIds: input.moduleIds,
		exports: input.exports ?? [],
		imports: [],
		dynamicImports: input.dynamicImports ?? [],
	};
}
