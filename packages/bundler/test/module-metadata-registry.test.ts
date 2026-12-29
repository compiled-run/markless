import { describe, expect, test } from 'vitest';
import {
	awaitChildClaimPublications,
	forceImportedModules,
	sourceSymbolManifest,
} from '../src/link-driver.ts';
import { ModuleMetadataRegistry } from '../src/module-metadata-registry.ts';
import type { MarklessTransformManifest } from '../src/types.ts';

describe('module metadata identity registry', () => {
	test('shares source capture metadata across route, resume, and render-data claims', () => {
		const source = '/workspace/app/components/UpdateSummary.tsui';
		const registry = new ModuleMetadataRegistry();
		const captureMetadata = {
			passId: 'capture-analysis',
			extractedSymbols: [],
			boundResolverRows: [],
			diagnostics: [],
		} as NonNullable<MarklessTransformManifest['captureMetadata']>;
		const emittedModules = [
			`${source}?markless-route`,
			`${source}?markless-resume`,
			`${source}?markless-render-data`,
		];

		registry.recordCaptureMetadata(source, { captureMetadata });
		for (const emittedModule of emittedModules) {
			registry.recordSymbolClaims(emittedModule, manifest(emittedModule));
		}

		expect(
			new Set(emittedModules.map(() => registry.captureMetadataForSource(source))),
		).toEqual(new Set([captureMetadata]));
		expect(
			emittedModules.map(
				(emittedModule) => registry.symbolClaimMap().get(emittedModule)?.source,
			),
		).toEqual(emittedModules);
		expect([...registry.symbolClaimManifests()].map((item) => item.source)).toEqual(
			emittedModules,
		);
	});

	test('retains symbol claims only for exact emitted module owners', () => {
		const registry = new ModuleMetadataRegistry();
		const emitted = '/workspace/app/pages/index.tsui?markless-prerender-wake';
		const strippedResolver =
			'virtual:markless:resolver:%2Fworkspace%2Fapp%2Fpages%2Findex.tsui';
		registry.recordSymbolClaims(emitted, manifest(emitted));
		registry.recordSymbolClaims(strippedResolver, manifest(strippedResolver));

		expect([...registry.emittedSymbolClaimMap([emitted]).keys()]).toEqual([emitted]);
	});

	test('combines compatible source claims from emitted siblings without losing a linked boundary symbol', () => {
		const source = '/workspace/app/components/WeatherPanel.tsui';
		const resolver = `virtual:markless:resolver:${encodeURIComponent(source)}`;
		const registry = new ModuleMetadataRegistry();
		const event = symbol(source, 'symbol:event', 'event-handler');
		const boundaryUpdate = symbol(source, 'symbol:settle', 'async-boundary-update');

		registry.recordSymbolClaims(source, manifest(source, resolver, [event]));
		registry.recordSymbolClaims(
			`${source}?markless-symbols`,
			manifest(`${source}?markless-symbols`, resolver, [event, boundaryUpdate]),
		);

		expect(sourceSymbolManifest(registry, source, 'client')?.symbols).toEqual([
			event,
			boundaryUpdate,
		]);
	});

	test('client claim sealing waits for every emitted sibling final publication', async () => {
		const source = '/workspace/app/components/UpdateSummary.tsui';
		const resume = `${source}?markless-resume`;
		const wake = `${source}?markless-prerender-wake`;
		const symbols = `${source}?markless-symbols`;
		const resolver = `virtual:markless:resolver:${encodeURIComponent(source)}`;
		const registry = new ModuleMetadataRegistry();
		const imported = symbol(source, 'symbol:1', 'async-boundary-update');

		for (const emitted of [wake, resume, symbols]) {
			registry.beginSourceSymbolClaims('client', source, emitted);
		}
		registry.expectSourceSymbolClaims('client', source, [source, wake, resume, symbols]);
		registry.recordSymbolClaims(wake, manifest(wake, resolver, []));
		registry.finishSourceSymbolClaims('client', source, wake);
		const sealing = registry.sealSourceSymbolClaims('client', source);
		let sealed = false;
		void sealing.then(() => {
			sealed = true;
		});
		await Promise.resolve();
		expect(sealed).toBe(false);

		registry.recordSymbolClaims(resume, manifest(resume, resolver, [imported]));
		registry.finishSourceSymbolClaims('client', source, resume);
		registry.recordSymbolClaims(symbols, manifest(symbols, resolver, [imported]));
		registry.finishSourceSymbolClaims('client', source, symbols);
		registry.beginSourceSymbolClaims('client', source, source);
		await Promise.resolve();
		expect(sealed).toBe(false);
		registry.recordSymbolClaims(source, manifest(source, resolver, [imported]));
		registry.finishSourceSymbolClaims('client', source, source);
		await sealing;

		expect(sourceSymbolManifest(registry, source, 'client')?.symbols).toContainEqual(imported);
	});

	test('a reader waits for the variant in flight in its own environment', async () => {
		const source = '/workspace/app/components/Checkbox.tsui';
		const symbols = `${source}?markless-symbols`;
		const resolver = `virtual:markless:resolver:${encodeURIComponent(source)}`;
		const registry = new ModuleMetadataRegistry();
		const imported = symbol(source, 'symbol:1', 'event-handler');

		// The client publishes the plain module, then starts the symbols sibling.
		registry.beginSourceSymbolClaims('client', source, source);
		registry.recordSymbolClaims(source, manifest(source, resolver, []));
		registry.finishSourceSymbolClaims('client', source, source);
		registry.expectSourceSymbolClaims('client', source, [symbols]);
		registry.beginSourceSymbolClaims('client', source, symbols);

		const waiting = registry.awaitSourceClaimsPublished('client', source);
		let resolved = false;
		void waiting.then(() => {
			resolved = true;
		});
		await Promise.resolve();
		expect(resolved).toBe(false);

		registry.recordSymbolClaims(symbols, manifest(symbols, resolver, [imported]));
		registry.finishSourceSymbolClaims('client', source, symbols);
		await waiting;

		expect(sourceSymbolManifest(registry, source, 'client')?.symbols).toContainEqual(imported);
	});

	test('a child whose sibling starts while the reader waits on another child is waited on again', async () => {
		const parent = '/workspace/app/routes/index.tsui';
		const first = '/workspace/app/components/Tabs.tsui';
		const second = '/workspace/app/components/Tooltip.tsui';
		const firstSymbols = `${first}?markless-symbols`;
		const resolver = `virtual:markless:resolver:${encodeURIComponent(first)}`;
		const registry = new ModuleMetadataRegistry();
		const imported = symbol(first, 'symbol:1', 'event-handler');
		const child = (source: string) => ({
			parent,
			specifier: source,
			source,
			externalized: false,
		});
		registry.beginSourceSymbolClaims('client', first, first);
		registry.beginSourceSymbolClaims('client', second, second);

		let settled = false;
		const waiting = awaitChildClaimPublications(
			registry,
			[child(first), child(second)],
			'client',
		).then(() => {
			settled = true;
		});
		registry.recordSymbolClaims(first, manifest(first, resolver, []));
		registry.finishSourceSymbolClaims('client', first, first);
		await new Promise((resolve) => setTimeout(resolve, 0));
		// The reader now waits on the second child; the first child's symbols sibling starts meanwhile.
		registry.beginSourceSymbolClaims('client', first, firstSymbols);
		registry.finishSourceSymbolClaims('client', second, second);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(settled).toBe(false);

		registry.recordSymbolClaims(firstSymbols, manifest(firstSymbols, resolver, [imported]));
		registry.finishSourceSymbolClaims('client', first, firstSymbols);
		await waiting;
		expect(sourceSymbolManifest(registry, first, 'client')?.symbols).toContainEqual(imported);
	});

	test('the publication ledger is per environment', async () => {
		const source = '/workspace/app/components/Checkbox.tsui';
		const registry = new ModuleMetadataRegistry();
		registry.beginSourceSymbolClaims('client', source, source);
		registry.finishSourceSymbolClaims('client', source, source);

		// A client publication says nothing about the server compile of the same source.
		expect(registry.sourceClaimsPublished('client', source)).toBe(true);
		expect(registry.sourceClaimsPublished('server', source)).toBe(false);

		registry.beginSourceSymbolClaims('server', source, source);
		let resolved = false;
		const waiting = registry.awaitSourceClaimsPublished('server', source).then(() => {
			resolved = true;
		});
		await Promise.resolve();
		expect(resolved).toBe(false);
		expect(() => sourceSymbolManifest(registry, source, 'server')).toThrow(
			'MARKLESS_SOURCE_SYMBOL_CLAIMS_UNSEALED',
		);
		expect(() => sourceSymbolManifest(registry, source, 'client')).not.toThrow();

		registry.finishSourceSymbolClaims('server', source, source);
		await waiting;
		expect(resolved).toBe(true);

		registry.invalidateSourceSymbolClaims(source, source);
		expect(registry.sourceClaimsPublished('client', source)).toBe(false);
		expect(registry.sourceClaimsPublished('server', source)).toBe(false);
	});

	test('a source blocked on its reader is reported instead of deadlocking', async () => {
		const parent = '/workspace/app/components/Tree.tsui';
		const child = '/workspace/app/components/Branch.tsui';
		const registry = new ModuleMetadataRegistry();
		registry.beginSourceSymbolClaims('server', parent, parent);
		registry.beginSourceSymbolClaims('server', child, child);

		// The parent is loading the child; the child then reads the parent back.
		let release!: () => void;
		const loading = registry.whileWaiting(
			'server',
			parent,
			child,
			() => new Promise<void>((resolve) => (release = resolve)),
		);
		await expect(registry.awaitSourceClaimsPublished('server', parent, child)).resolves.toBe(
			false,
		);
		await expect(registry.awaitSourceClaimsPublished('server', parent, parent)).resolves.toBe(
			false,
		);
		release();
		await loading;

		// Once the load edge is gone, the same read waits for the parent like any other.
		let resolved = false;
		const waiting = registry
			.awaitSourceClaimsPublished('server', parent, child)
			.then((awaited) => {
				resolved = awaited;
			});
		await Promise.resolve();
		expect(resolved).toBe(false);
		registry.finishSourceSymbolClaims('server', parent, parent);
		await waiting;
		expect(resolved).toBe(true);
	});

	test('a republication of an already published variant does not fail a concurrent read', () => {
		const source = '/workspace/app/components/Checkbox.tsui';
		const symbols = `${source}?markless-symbols`;
		const resolver = `virtual:markless:resolver:${encodeURIComponent(source)}`;
		const registry = new ModuleMetadataRegistry();
		const imported = symbol(source, 'symbol:1', 'event-handler');

		for (const emitted of [source, symbols]) {
			registry.beginSourceSymbolClaims('client', source, emitted);
			registry.recordSymbolClaims(
				emitted,
				manifest(emitted, resolver, emitted === symbols ? [imported] : []),
			);
			registry.finishSourceSymbolClaims('client', source, emitted);
		}
		// A second importer forces the symbols sibling again while this read runs.
		registry.expectSourceSymbolClaims('client', source, [symbols]);
		registry.beginSourceSymbolClaims('client', source, symbols);

		expect(sourceSymbolManifest(registry, source, 'client')?.symbols).toContainEqual(imported);
	});

	test('a variant compiling for the first time still fails closed', () => {
		const source = '/workspace/app/components/Checkbox.tsui';
		const symbols = `${source}?markless-symbols`;
		const resolver = `virtual:markless:resolver:${encodeURIComponent(source)}`;
		const registry = new ModuleMetadataRegistry();

		registry.beginSourceSymbolClaims('client', source, source);
		registry.recordSymbolClaims(source, manifest(source, resolver, []));
		registry.finishSourceSymbolClaims('client', source, source);
		registry.beginSourceSymbolClaims('client', source, symbols);

		expect(() => sourceSymbolManifest(registry, source, 'client')).toThrow(
			'MARKLESS_SOURCE_SYMBOL_CLAIMS_UNSEALED',
		);
	});

	test('one importer expectation list does not gate another reader', () => {
		const source = '/workspace/app/components/Checkbox.tsui';
		const symbols = `${source}?markless-symbols`;
		const resolver = `virtual:markless:resolver:${encodeURIComponent(source)}`;
		const registry = new ModuleMetadataRegistry();
		const imported = symbol(source, 'symbol:1', 'event-handler');

		registry.beginSourceSymbolClaims('client', source, source);
		registry.recordSymbolClaims(source, manifest(source, resolver, [imported]));
		registry.finishSourceSymbolClaims('client', source, source);
		// A client importer names the routes it is about to force; that is its own
		// seal's wait list, and a reader in another environment must not inherit it.
		registry.expectSourceSymbolClaims('client', source, [symbols]);

		expect(sourceSymbolManifest(registry, source, 'client')?.symbols).toContainEqual(imported);
	});

	test('an invalidated variant recompiling is a first publication again', () => {
		const source = '/workspace/app/components/Checkbox.tsui';
		const resolver = `virtual:markless:resolver:${encodeURIComponent(source)}`;
		const registry = new ModuleMetadataRegistry();

		registry.beginSourceSymbolClaims('client', source, source);
		registry.recordSymbolClaims(source, manifest(source, resolver, []));
		registry.finishSourceSymbolClaims('client', source, source);
		// The edit drops the claims, so remembering the publication would wave a
		// reader past a variant whose claims are no longer in the registry.
		registry.invalidateSourceSymbolClaims(source, source);
		expect(() => sourceSymbolManifest(registry, source, 'client')).not.toThrow();

		registry.beginSourceSymbolClaims('client', source, source);
		expect(() => sourceSymbolManifest(registry, source, 'client')).toThrow(
			'MARKLESS_SOURCE_SYMBOL_CLAIMS_UNSEALED',
		);
	});

	test('a transform that fails releases its publication and the read stays fail-closed', async () => {
		const source = '/workspace/app/components/Checkbox.tsui';
		const symbols = `${source}?markless-symbols`;
		const registry = new ModuleMetadataRegistry();

		registry.expectSourceSymbolClaims('client', source, [symbols]);
		registry.beginSourceSymbolClaims('client', source, symbols);
		const waiting = registry.awaitSourceClaimsPublished('client', source);
		registry.releaseSourceSymbolClaims('client', source, symbols);
		await waiting;

		expect(() => sourceSymbolManifest(registry, source, 'client')).toThrow(
			'MARKLESS_SOURCE_SYMBOL_CLAIMS_UNSEALED',
		);
	});

	test('a claim read of a source whose compile threw rethrows that compile error, not the barrier error', () => {
		const source = '/workspace/app/components/Grid.tsui';
		const symbols = `${source}?markless-symbols`;
		const registry = new ModuleMetadataRegistry();
		const failure = new Error('MARKLESS_SYNC_POLICY_SECOND_CANCEL: two preventDefault calls');

		registry.beginSourceSymbolClaims('client', source, symbols);
		registry.releaseSourceSymbolClaims('client', source, symbols, failure);

		expect(() => sourceSymbolManifest(registry, source, 'client')).toThrow(failure);
	});

	test('a failed variant an importer still expects rejects its seal with the compile error', async () => {
		const source = '/workspace/app/components/Shell.tsui';
		const symbols = `${source}?markless-symbols`;
		const registry = new ModuleMetadataRegistry();
		const failure = new Error('MARKLESS_CAPTURE_OPAQUE_PROP: child failed');

		registry.beginSourceSymbolClaims('client', source, symbols);
		registry.releaseSourceSymbolClaims('client', source, symbols, failure);
		// The loader serves the cached failure without re-running the transform,
		// so nothing will ever begin or finish this variant again.
		registry.expectSourceSymbolClaims('client', source, [symbols]);

		await expect(registry.sealSourceSymbolClaims('client', source)).rejects.toBe(failure);
		await expect(registry.awaitSourceClaimsPublished('client', source)).resolves.toBe(true);
	});

	test('a seal already waiting on a variant rejects when that variant fails', async () => {
		const source = '/workspace/app/components/Shell.tsui';
		const symbols = `${source}?markless-symbols`;
		const registry = new ModuleMetadataRegistry();
		const failure = new Error('child failed');

		registry.expectSourceSymbolClaims('client', source, [symbols]);
		registry.beginSourceSymbolClaims('client', source, symbols);
		const sealing = registry.sealSourceSymbolClaims('client', source);
		const awaiting = registry.awaitSourceClaimsPublished('client', source);
		registry.releaseSourceSymbolClaims('client', source, symbols, failure);

		await expect(sealing).rejects.toBe(failure);
		// The shared barrier only stops waiting; the claim read stays the fail-closed judge.
		await expect(awaiting).resolves.toBe(true);
	});

	test('a variant that recompiles and publishes after a failure clears it', async () => {
		const source = '/workspace/app/components/Shell.tsui';
		const symbols = `${source}?markless-symbols`;
		const resolver = `virtual:markless:resolver:${encodeURIComponent(source)}`;
		const registry = new ModuleMetadataRegistry();

		registry.expectSourceSymbolClaims('client', source, [symbols]);
		registry.beginSourceSymbolClaims('client', source, symbols);
		registry.releaseSourceSymbolClaims('client', source, symbols, new Error('child failed'));
		registry.beginSourceSymbolClaims('client', source, symbols);
		registry.recordSymbolClaims(symbols, manifest(source, resolver, []));
		registry.finishSourceSymbolClaims('client', source, symbols);

		await expect(registry.sealSourceSymbolClaims('client', source)).resolves.toBeUndefined();
		await expect(registry.awaitSourceClaimsPublished('client', source)).resolves.toBe(true);
	});

	test('refuses incompatible claims for the same source symbol', () => {
		const source = '/workspace/app/components/WeatherPanel.tsui';
		const resolver = `virtual:markless:resolver:${encodeURIComponent(source)}`;
		const registry = new ModuleMetadataRegistry();
		registry.recordSymbolClaims(
			source,
			manifest(source, resolver, [symbol(source, 'symbol:event', 'event-handler')]),
		);
		registry.recordSymbolClaims(
			`${source}?markless-symbols`,
			manifest(`${source}?markless-symbols`, resolver, [
				{ ...symbol(source, 'symbol:event', 'event-handler'), exportName: 'conflict' },
			]),
		);

		expect(() => sourceSymbolManifest(registry, source, 'client')).toThrow(
			'MARKLESS_SOURCE_SYMBOL_CLAIMS_DIVERGED',
		);
	});

	test('reads one resolver’s claims in the order the whole map lists them, through moves and deletes', () => {
		const registry = new ModuleMetadataRegistry();
		const shared = 'virtual:markless:resolver:shared';
		const other = 'virtual:markless:resolver:other';
		registry.recordSymbolClaims('/app/a.tsui', manifest('/app/a.tsui', shared));
		registry.recordSymbolClaims('/app/b.tsui', manifest('/app/b.tsui', other));
		registry.recordSymbolClaims('/app/c.tsui', manifest('/app/c.tsui', shared));
		registry.recordSymbolClaims('/app/b.tsui', manifest('/app/b.tsui', shared));
		registry.recordSymbolClaims('/app/d.tsui', manifest('/app/d.tsui', other));
		registry.deleteSymbolClaims('/app/a.tsui');
		registry.recordSymbolClaims('/app/a.tsui', manifest('/app/a.tsui', shared));
		const whole = (resolverId: string) =>
			[...registry.symbolClaimMap()].filter(
				([, item]) => item.resolver.virtualModuleId === resolverId,
			);

		for (const resolverId of [shared, other])
			expect([...registry.symbolClaimMapForResolvers([resolverId])]).toEqual(
				whole(resolverId),
			);
		expect([...registry.symbolClaimMapForResolvers([shared])].map(([owner]) => owner)).toEqual([
			'/app/b.tsui',
			'/app/c.tsui',
			'/app/a.tsui',
		]);
	});

	test('a sibling variant’s first pass never replaces capture metadata a final compile recorded', () => {
		// Linking can mint symbols, so a first pass numbers them differently from the final compile whose claims importers read.
		const source = '/workspace/app/components/Card.tsui';
		const capture = (symbolId: string) =>
			({
				captureMetadata: {
					passId: 'capture-analysis',
					extractedSymbols: [{ symbolId }],
					boundResolverRows: [],
					diagnostics: [],
				},
			}) as unknown as Pick<MarklessTransformManifest, 'captureMetadata'>;
		const registry = new ModuleMetadataRegistry();
		const firstSymbol = () =>
			registry.captureMetadataForSource(source)?.extractedSymbols[0]?.symbolId;

		registry.recordCaptureMetadata(source, capture('symbol:first'), { provisional: true });
		expect(firstSymbol()).toBe('symbol:first');
		registry.recordCaptureMetadata(source, capture('symbol:final'));
		registry.recordCaptureMetadata(source, capture('symbol:sibling-first'), { provisional: true });
		expect(firstSymbol()).toBe('symbol:final');
		registry.recordCaptureMetadata(source, capture('symbol:sibling-final'));
		expect(firstSymbol()).toBe('symbol:sibling-final');
	});

	test('a client build forces a child no variant has compiled through its symbols module, never its plain module', async () => {
		// A plain client module loaded only here brought its own import() targets into rolldown's module order on cold builds alone.
		const parent = '/workspace/app/pages/docs.tsui?markless-route';
		const child = '/workspace/app/components/Badge.tsui';
		const force = async (environment: 'client' | 'server') => {
			const loaded: string[] = [];
			await forceImportedModules(
				{ load: ({ id }) => void loaded.push(id) },
				[{ parent, specifier: './Badge.tsui', source: child, externalized: false }],
				new Map(),
				new ModuleMetadataRegistry(),
				{ dev: false },
				environment,
			);
			return loaded;
		};

		expect(await force('client')).toEqual([`${child}?markless-symbols`]);
		expect(await force('server')).toEqual([child]);
	});

	describe('a page that waits for a child another page asks the dev server for', () => {
		const child = '/workspace/app/components/Counter.tsui';
		const variant = `${child}?markless-symbols`;
		const compile = (registry: ModuleMetadataRegistry) => {
			registry.beginSourceSymbolClaims('client', child, variant);
			registry.finishSourceSymbolClaims('client', child, variant);
		};
		// The other page's wait, and what the dev server answers the request with.
		const ask = async (answer: (registry: ModuleMetadataRegistry) => void) => {
			const registry = new ModuleMetadataRegistry();
			registry.recordCaptureMetadata(child, {
				captureMetadata: {
					passId: 'capture-analysis',
					extractedSymbols: [{ symbolId: 'symbol:press' }],
					boundResolverRows: [],
					diagnostics: [],
				},
			} as unknown as Pick<MarklessTransformManifest, 'captureMetadata'>);
			let other: Promise<unknown> = Promise.resolve('never asked');
			const requested: string[] = [];
			const asked = forceImportedModules(
				{ getModuleInfo: () => null },
				[{ parent: '/workspace/app/pages/a.tsui', specifier: './Counter.tsui', source: child, externalized: false }],
				new Map(),
				registry,
				{
					dev: true,
					devServer: {
						invalidateModule: (id) => void requested.push(`invalidate ${id}`),
						transformRequest: async (id) => {
							if (id !== variant) return;
							if (!requested.length)
								other = registry.sealSourceSymbolClaims('client', child).then(
									() => 'compiled',
									(error: unknown) => String(error),
								);
							requested.push(`request ${id}`);
							answer(registry);
						},
					},
				},
				'client',
			).then(
				() => 'compiled',
				(error: unknown) => String(error),
			);
			const waiting = new Promise((resolve) => setTimeout(resolve, 500, 'still waiting'));
			return {
				asked: await Promise.race([asked, waiting]),
				other: await Promise.race([other, waiting]),
				requested,
			};
		};

		test('gets the error of a server that closes and refuses the request', async () => {
			const refused = 'Error: The server is being restarted or closed.';
			expect(
				await ask(() => {
					throw new Error('The server is being restarted or closed.');
				}),
			).toEqual({ asked: refused, other: refused, requested: [`request ${variant}`] });
		});

		test('gets the new compile when the server answers with the one before a save', async () => {
			let answers = 0;
			expect(
				await ask((registry) => {
					answers += 1;
					if (answers > 1) compile(registry);
				}),
			).toEqual({
				asked: 'compiled',
				other: 'compiled',
				requested: [`request ${variant}`, `invalidate ${variant}`, `request ${variant}`],
			});
		});
	});

	test('reading one source’s claims does not scan every owner in the build', () => {
		// Each transform reads its own source's claims; scanning every owner per read took 7.5 s here and 5 s of a 122-page build.
		const registry = new ModuleMetadataRegistry();
		const sources = Array.from({ length: 5_000 }, (_, index) => `/app/page-${index}.tsui`);
		for (const source of sources) registry.recordSymbolClaims(source, manifest(source));
		const started = performance.now();
		for (const source of sources) sourceSymbolManifest(registry, source, 'client');
		expect(performance.now() - started).toBeLessThan(2_500);
		expect(sourceSymbolManifest(registry, sources[7]!, 'client')?.source).toBe(sources[7]);
	});
});

function manifest(
	source: string,
	resolverId = `virtual:markless:resolver:${encodeURIComponent(source)}`,
	symbols = [symbol(source, 'symbol:weighted-count', 'computed-derive')],
): MarklessTransformManifest {
	return {
		source,
		payload: { virtualModuleId: `virtual:markless:payload:${encodeURIComponent(source)}` },
		resolver: { virtualModuleId: resolverId },
		symbols,
	};
}

function symbol(
	source: string,
	symbolId: string,
	kind: MarklessTransformManifest['symbols'][number]['kind'],
): MarklessTransformManifest['symbols'][number] {
	return {
		symbolId,
		virtualModuleId: `virtual:markless:symbol:${encodeURIComponent(source)}:${encodeURIComponent(symbolId)}`,
		exportName: symbolId.replace(':', '_'),
		kind,
	};
}
