import { expect, test } from 'vitest';
import type {
	CaptureAnalysisArtifact,
	LinkedModuleChildResolution,
	ModuleGraphInterfaceArtifact,
	ModuleLinkArtifact,
} from '../src/artifacts.ts';
import { linkCompilerPasses } from '../src/pass-registry.ts';
import {
	type BarrelComponentLinkInput,
	linkBarrelComponents,
	linkImportedModules,
	linkedImportedClaimsMissing,
	linkedImportedSymbolInputs,
	linkedModuleChildDiagnostics,
	linkedModuleClaimPlan,
	linkedModuleImportRequests,
	linkedModuleLoadSource,
	linkedSymbolRouteRequests,
	moduleLinkResolutionKey,
	planLinkedModuleChildren,
} from '../src/passes/link/module-link.ts';

const captureMetadata = (passId = 'capture-analysis'): CaptureAnalysisArtifact =>
	({ passId, extractedSymbols: [], diagnostics: [] }) as unknown as CaptureAnalysisArtifact;

const symbolRouteSource = (source: string) => `${source}?markless-symbols`;

const readers = (metadata: Readonly<Record<string, CaptureAnalysisArtifact>>) => ({
	captureMetadataForSource: (source: string) => metadata[source],
	parentCaptureMetadataForSource: (parent: string) => metadata[parent],
});

const graph = (
	children: ReadonlyArray<LinkedModuleChildResolution>,
	metadata: Readonly<Record<string, CaptureAnalysisArtifact>>,
	moduleArtifacts: ReadonlyMap<string, ModuleLinkArtifact> = new Map(),
) =>
	linkImportedModules({
		children,
		moduleArtifacts,
		symbolRouteSource,
		...readers(metadata),
	});

test('module-link is registered as a link pass with its artifact boundary', () => {
	expect(linkCompilerPasses).toContainEqual({
		passId: 'module-link',
		description: expect.stringContaining('typed module graph'),
		consumes: ['moduleArtifacts', 'resolution'],
		produces: ['linkedModuleGraph'],
	});
});

test('the resolution table decides the source, never the request', () => {
	const requests = linkedSymbolRouteRequests('/app/pages/home.tsui', [
		{ prefix: 'a', importSource: './widget.tsui', componentEdgeId: 'component-edge:0' },
	]);
	const children = planLinkedModuleChildren(requests, {
		[moduleLinkResolutionKey('./widget.tsui', '/app/pages/home.tsui')]: {
			id: '/app/pages/widget.tsui',
			external: false,
			kind: 'resolved',
		},
	});
	expect(children).toEqual([
		{
			parent: '/app/pages/home.tsui',
			specifier: './widget.tsui',
			source: '/app/pages/widget.tsui',
			componentEdgeId: 'component-edge:0',
			externalized: false,
		},
	]);
});

test('only TSUI module imports become interface link requests', () => {
	expect(
		linkedModuleImportRequests('/app/pages/home.tsui', [
			{ source: './widget.tsui' },
			{ source: '@markless/core' },
			{ source: './helpers.ts' },
		]),
	).toEqual([{ parent: '/app/pages/home.tsui', specifier: './widget.tsui' }]);
});

test('an externalized child is an external delegate and is never a load request', () => {
	const children = planLinkedModuleChildren(
		[{ parent: '/app/pages/home.tsui', specifier: '@markless/router' }],
		{
			[moduleLinkResolutionKey('@markless/router', '/app/pages/home.tsui')]: {
				id: '@markless/router',
				external: true,
				kind: 'resolved',
			},
		},
	);
	const artifact = graph(children, { '/app/pages/home.tsui': captureMetadata() });

	expect(artifact.passId).toBe('module-link');
	expect(artifact.children).toEqual([
		expect.objectContaining({ kind: 'external-delegate', externalized: true }),
	]);
	// The whole point of the kind: the driver has nothing to load, so a bare
	// external id can never reach the bundler's `load`.
	expect(linkedModuleLoadSource(artifact.children[0]!, false)).toBeUndefined();
	expect(artifact.diagnostics).toEqual([]);
});

test('a .ts child that is a compiled TSUI module links as compiled-tsrx', () => {
	// The filename says plain TypeScript; the artifact says otherwise, and the
	// artifact decides.
	const children = planLinkedModuleChildren(
		[{ parent: '/app/pages/home.tsui', specifier: 'package/widget' }],
		{
			[moduleLinkResolutionKey('package/widget', '/app/pages/home.tsui')]: {
				id: '/app/node_modules/package/dist/widget.ts',
				external: false,
				kind: 'resolved',
			},
		},
	);
	const artifact = graph(children, {
		'/app/pages/home.tsui': captureMetadata(),
		'/app/node_modules/package/dist/widget.ts': captureMetadata(),
	});

	expect(artifact.children[0]?.kind).toBe('compiled-tsrx');
	expect(artifact.diagnostics).toEqual([]);
});

test('a .ts child with no compiled artifact stays a plain TypeScript helper', () => {
	const children = planLinkedModuleChildren(
		[{ parent: '/app/pages/home.tsui', specifier: '@markless/router' }],
		{
			[moduleLinkResolutionKey('@markless/router', '/app/pages/home.tsui')]: {
				id: '/app/packages/router/src/html.ts',
				external: false,
				kind: 'resolved',
			},
		},
	);
	const artifact = graph(children, { '/app/pages/home.tsui': captureMetadata() });

	expect(artifact.children[0]?.kind).toBe('plain-ts');
	expect(artifact.diagnostics).toEqual([]);
});

test('a child with missing capture metadata yields a diagnostic, not a bare throw', () => {
	const children = planLinkedModuleChildren(
		[{ parent: '/workspace/app/pages/App.tsui', specifier: 'stale-child' }],
		{
			[moduleLinkResolutionKey('stale-child', '/workspace/app/pages/App.tsui')]: {
				id: '/workspace/node_modules/stale-child/dist/index.js',
				external: false,
				kind: 'resolved',
			},
		},
	);
	const artifact = graph(children, { '/workspace/app/pages/App.tsui': captureMetadata() });

	expect(artifact.children[0]?.kind).toBe('unresolved');
	expect(artifact.diagnostics).toHaveLength(1);
	expect(artifact.diagnostics[0]).toMatchObject({
		code: 'MARKLESS_CAPTURE_METADATA_MISSING',
		severity: 'error',
		passId: 'module-link',
	});
	expect(artifact.diagnostics[0]?.message).toContain(
		'MARKLESS_CAPTURE_METADATA_MISSING: Parent module "/workspace/app/pages/App.tsui" composes imported child "stale-child", but its compiled artifact has no current capture metadata.',
	);
});

test('a child compiled by another compiler revision is not current metadata', () => {
	const children: LinkedModuleChildResolution[] = [
		{
			parent: '/app/pages/home.tsui',
			specifier: './widget.tsui',
			source: '/app/pages/widget.tsui',
			externalized: false,
		},
	];
	const stale = linkedModuleChildDiagnostics(
		children,
		readers({
			'/app/pages/home.tsui': captureMetadata(),
			'/app/pages/widget.tsui': captureMetadata('capture-analysis@older'),
		}),
	);
	expect(stale).toHaveLength(1);
});

test('the linked interface map keys the imported interfaces by specifier', () => {
	const widget = {
		passId: 'module-graph-interface',
		filename: '/app/pages/widget.tsui',
		exports: [],
		render: { version: 1, components: [] },
	} as unknown as ModuleLinkArtifact['moduleGraphInterface'];
	const children: LinkedModuleChildResolution[] = [
		{
			parent: '/app/pages/home.tsui',
			specifier: './widget.tsui',
			source: '/app/pages/widget.tsui',
			externalized: false,
		},
	];
	const artifact = graph(
		children,
		{
			'/app/pages/home.tsui': captureMetadata(),
			'/app/pages/widget.tsui': captureMetadata(),
		},
		new Map([
			[
				'/app/pages/widget.tsui',
				{
					moduleGraphInterface: widget,
					interfaceHash: 'mgi1-test',
					moduleImports: [],
				} as unknown as ModuleLinkArtifact,
			],
		]),
	);

	expect(artifact.interfaces).toEqual({ './widget.tsui': widget });
	expect(artifact.routeArtifacts).toEqual({
		'/app/pages/widget.tsui': '/app/pages/widget.tsui?markless-symbols',
	});
});

test('the claim plan names the symbol route only for a client child with symbols', () => {
	const child: LinkedModuleChildResolution = {
		parent: '/app/pages/home.tsui',
		specifier: './widget.tsui',
		source: '/app/pages/widget.tsui',
		externalized: false,
	};
	const plan = (
		clientEnvironment: boolean,
		metadata: CaptureAnalysisArtifact | undefined,
		completeWakeVariants = false,
	) =>
		linkedModuleClaimPlan({
			child,
			captureMetadata: metadata,
			clientEnvironment,
			completeWakeVariants,
			symbolRouteSource,
			resumeSource: (source) => `${source}?markless-resume`,
			wakeSource: (source) => `${source}?markless-prerender-wake`,
		});

	expect(plan(false, undefined)).toEqual({ claimSources: [], expectClaims: false, seal: false });
	expect(plan(true, captureMetadata())).toEqual({
		claimSources: [],
		expectClaims: false,
		seal: true,
	});
	const withSymbols = {
		passId: 'capture-analysis',
		extractedSymbols: [{ symbolId: 's0' }],
		diagnostics: [],
	} as unknown as CaptureAnalysisArtifact;
	expect(plan(true, withSymbols).claimSources).toEqual([
		'/app/pages/widget.tsui?markless-symbols',
	]);
	expect(plan(true, withSymbols, true).claimSources).toEqual([
		'/app/pages/widget.tsui',
		'/app/pages/widget.tsui?markless-resume',
		'/app/pages/widget.tsui?markless-prerender-wake',
		'/app/pages/widget.tsui?markless-symbols',
	]);
});

test('a child with no component edge never blocks the imported-claims seal', () => {
	const propBound = {
		passId: 'capture-analysis',
		extractedSymbols: [{ symbolId: 's0', captureSlots: [{ propName: 'onSelect' }] }],
		diagnostics: [],
	} as unknown as CaptureAnalysisArtifact;
	const claims = {
		symbols: [
			{
				symbolId: 's0',
				exportName: 's0_export',
				kind: 'event-handler',
				virtualModuleId: 'virtual:markless:symbol:s0',
			},
		],
	};
	const child = (componentEdgeId?: string): LinkedModuleChildResolution => ({
		parent: '/app/pages/index.tsui',
		specifier: './widget.tsui',
		source: '/app/pages/widget.tsui',
		externalized: false,
		...(componentEdgeId === undefined ? {} : { componentEdgeId }),
	});
	const symbolInputs = (children: ReadonlyArray<LinkedModuleChildResolution>) =>
		linkedImportedSymbolInputs({
			children,
			captureMetadataForSource: () => propBound,
			symbolClaimsForSource: () => claims,
			claimsPublished: () => true,
		}).symbols;
	const missing = (
		children: ReadonlyArray<LinkedModuleChildResolution>,
		symbols: ReturnType<typeof symbolInputs>,
	) =>
		linkedImportedClaimsMissing({
			children,
			symbols,
			captureMetadataForSource: () => propBound,
		});

	// The premise: an edgeless child is never a row, so waiting on its row waits forever.
	expect(symbolInputs([child()])).toEqual([]);
	expect(missing([child()], symbolInputs([child()]))).toBe(false);

	// A child that does carry an edge still waits until its row arrives.
	expect(symbolInputs([child('edge-1')])).toHaveLength(1);
	expect(missing([child('edge-1')], [])).toBe(true);
	expect(missing([child('edge-1')], symbolInputs([child('edge-1')]))).toBe(false);
});

test('a composed child whose claims are missing is a diagnostic, not an empty row set', () => {
	const propBound = {
		passId: 'capture-analysis',
		extractedSymbols: [{ symbolId: 's0', captureSlots: [{ propName: 'onSelect' }] }],
		diagnostics: [],
	} as unknown as CaptureAnalysisArtifact;
	const unbound = {
		passId: 'capture-analysis',
		extractedSymbols: [{ symbolId: 's0', captureSlots: [] }],
		diagnostics: [],
	} as unknown as CaptureAnalysisArtifact;
	const child = (source: string, extra: Partial<LinkedModuleChildResolution> = {}) =>
		({
			parent: '/app/pages/index.tsui',
			specifier: source.replace('/app/pages/', './'),
			source,
			externalized: false,
			componentEdgeId: 'component-edge:0',
			...extra,
		}) satisfies LinkedModuleChildResolution;
	const link = (
		children: ReadonlyArray<LinkedModuleChildResolution>,
		metadata: CaptureAnalysisArtifact | undefined,
		unawaitedSources?: ReadonlySet<string>,
		published = false,
	) =>
		linkedImportedSymbolInputs({
			children,
			captureMetadataForSource: () => metadata,
			symbolClaimsForSource: () => undefined,
			claimsPublished: () => published,
			...(unawaitedSources ? { unawaitedSources } : {}),
		});

	const unpublished = link([child('/app/pages/card.tsui')], propBound);
	expect(unpublished.symbols).toEqual([]);
	expect(
		unpublished.diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.severity]),
	).toEqual([['MARKLESS_IMPORTED_SYMBOL_CLAIMS_MISSING', 'error']]);

	// Nothing to bind, a publication with no claimed symbols, an external delegate,
	// and a cycle the linker named are not defects here.
	expect(link([child('/app/pages/card.tsui')], unbound).diagnostics).toEqual([]);
	expect(link([child('/app/pages/card.tsui')], propBound, undefined, true).diagnostics).toEqual(
		[],
	);
	expect(link([child('@scope/widgets', { externalized: true })], propBound).diagnostics).toEqual(
		[],
	);
	expect(
		link([child('/app/pages/card.tsui')], propBound, new Set(['/app/pages/card.tsui']))
			.diagnostics,
	).toEqual([]);
});

// The barrel walk is a pass step: it resolves nothing and reads no file. Every
// specifier it reaches comes back as a pending request the driver fills, so the
// walk below runs the same fixpoint the driver runs.
const barrelInterface = (
	filename: string,
	reexports: ReadonlyArray<{ exportName: string; source: string; importedName: string }>,
): ModuleGraphInterfaceArtifact => ({
	passId: 'module-graph-interface',
	filename,
	exports: [],
	reexports,
	render: { version: 1, components: [] },
});

const componentInterface = (
	filename: string,
	componentName: string,
	exportName: string,
): ModuleGraphInterfaceArtifact => ({
	passId: 'module-graph-interface',
	filename,
	exports: [],
	render: {
		version: 1,
		components: [{ componentName, exportName, rootChunkId: 'chunk:0', childChunks: [] }],
	},
});

// Stands in for the bundler's resolver: joins the specifier onto the importer's
// directory, and answers nothing for a file the fixture does not declare.
const declaredFiles = new Set<string>();
const joinResolve = (specifier: string, importer: string): string | null => {
	const base = importer.slice(0, importer.lastIndexOf('/'));
	const joined = `${base}/${specifier.replace(/^\.\//, '')}`;
	return declaredFiles.has(joined) ? joined : null;
};

function walkBarrels(input: {
	readonly parent: string;
	readonly moduleImports: BarrelComponentLinkInput['moduleImports'];
	readonly resolve: (specifier: string, importer: string) => string | null;
	readonly interfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	/** The driver already resolved these `.tsui` imports and asks for their re-exports. */
	readonly followTsrxImports?: boolean;
}) {
	declaredFiles.clear();
	for (const filename of Object.keys(input.interfaces)) declaredFiles.add(filename);
	const resolution: Record<string, string | null> = {};
	if (input.followTsrxImports)
		for (const { source } of input.moduleImports)
			if (source.endsWith('.tsui'))
				resolution[moduleLinkResolutionKey(source, input.parent)] = input.resolve(source, input.parent);
	const read = new Map<string, ModuleGraphInterfaceArtifact | null>();
	const call = () =>
		linkBarrelComponents({
			parent: input.parent,
			moduleImports: input.moduleImports,
			resolution,
			moduleInterface: (filename) => read.get(filename),
			rebase: (target) => `./${target.slice('/app/'.length)}`,
			followTsrxImports: input.followTsrxImports,
		});
	let artifact = call();
	for (let round = 0; artifact.pendingResolutions.length + artifact.pendingInterfaces.length;) {
		expect(round).toBeLessThan(8);
		round += 1;
		for (const request of artifact.pendingResolutions) {
			resolution[moduleLinkResolutionKey(request.specifier, request.parent)] = input.resolve(
				request.specifier,
				request.parent,
			);
		}
		for (const filename of artifact.pendingInterfaces) {
			read.set(filename, input.interfaces[filename] ?? null);
		}
		artifact = call();
	}
	return artifact;
}

test('linkBarrelComponents follows an export * as chain to the .tsui components behind it', () => {
	const artifact = walkBarrels({
		parent: '/app/App.tsui',
		moduleImports: [{ source: './ui.ts' }, { source: 'rolldown' }, { source: './Other.tsui' }],
		resolve: joinResolve,
		interfaces: {
			'/app/ui.ts': barrelInterface('/app/ui.ts', [
				{ exportName: 'checkbox', source: './checkbox/index.ts', importedName: '*' },
			]),
			'/app/checkbox/index.ts': barrelInterface('/app/checkbox/index.ts', [
				{
					exportName: 'root',
					source: './checkbox-root.tsui',
					importedName: 'CheckboxRoot',
				},
				{
					exportName: 'trigger',
					source: './checkbox-trigger.tsui',
					importedName: 'CheckboxTrigger',
				},
			]),
			'/app/checkbox/checkbox-root.tsui': componentInterface(
				'/app/checkbox/checkbox-root.tsui',
				'CheckboxRoot',
				'CheckboxRoot',
			),
			'/app/checkbox/checkbox-trigger.tsui': componentInterface(
				'/app/checkbox/checkbox-trigger.tsui',
				'CheckboxTrigger',
				'CheckboxTrigger',
			),
		},
	});

	expect(artifact.diagnostics).toEqual([]);
	expect(artifact.children).toEqual([
		{
			parent: '/app/App.tsui',
			specifier: './checkbox/checkbox-root.tsui',
			source: '/app/checkbox/checkbox-root.tsui',
			externalized: false,
		},
		{
			parent: '/app/App.tsui',
			specifier: './checkbox/checkbox-trigger.tsui',
			source: '/app/checkbox/checkbox-trigger.tsui',
			externalized: false,
		},
	]);
	// The rebased `.tsui` specifiers carry the real interfaces; the barrel
	// specifier carries only the synthetic `linkedComponents` entry.
	expect(Object.keys(artifact.interfaces).sort()).toEqual([
		'./checkbox/checkbox-root.tsui',
		'./checkbox/checkbox-trigger.tsui',
		'./ui.ts',
	]);
	expect(artifact.interfaces['./ui.ts']?.linkedComponents).toEqual([
		{
			exportPath: ['checkbox', 'root'],
			source: './checkbox/checkbox-root.tsui',
			importKind: 'named',
			importedName: 'CheckboxRoot',
			componentName: 'CheckboxRoot',
		},
		{
			exportPath: ['checkbox', 'trigger'],
			source: './checkbox/checkbox-trigger.tsui',
			importKind: 'named',
			importedName: 'CheckboxTrigger',
			componentName: 'CheckboxTrigger',
		},
	]);
});

const twoComponents = (filename: string): ModuleGraphInterfaceArtifact => ({
	passId: 'module-graph-interface',
	filename,
	exports: [],
	render: {
		version: 1,
		components: [
			{ componentName: 'Tabs', exportName: 'Tabs', rootChunkId: 'chunk:0', childChunks: [] },
			{ componentName: 'TabPanel', exportName: 'default', rootChunkId: 'chunk:1', childChunks: [] },
		],
	},
});

test('linkBarrelComponents flattens an export * chain into the barrel the app imports', () => {
	const artifact = walkBarrels({
		parent: '/app/App.tsui',
		moduleImports: [{ source: './index.ts' }],
		resolve: joinResolve,
		interfaces: {
			'/app/index.ts': barrelInterface('/app/index.ts', [
				{ exportName: '*', source: './widgets/index.ts', importedName: '*' },
			]),
			'/app/widgets/index.ts': barrelInterface('/app/widgets/index.ts', [
				{ exportName: '*', source: './tabs.tsui', importedName: '*' },
				{ exportName: 'Pane', source: './tabs.tsui', importedName: 'default' },
			]),
			'/app/widgets/tabs.tsui': twoComponents('/app/widgets/tabs.tsui'),
		},
	});

	expect(artifact.diagnostics).toEqual([]);
	expect(artifact.children.map((child) => child.source)).toEqual(['/app/widgets/tabs.tsui']);
	// `export *` never carries `default`; the named re-export of it still does.
	expect(artifact.interfaces['./index.ts']?.linkedComponents).toEqual([
		{
			exportPath: ['Tabs'],
			source: './widgets/tabs.tsui',
			importKind: 'named',
			importedName: 'Tabs',
			componentName: 'Tabs',
		},
		{
			exportPath: ['Pane'],
			source: './widgets/tabs.tsui',
			importKind: 'default',
			componentName: 'TabPanel',
		},
	]);
});

test('linkBarrelComponents keeps only the selected export behind an export *', () => {
	const artifact = walkBarrels({
		parent: '/app/App.tsui',
		moduleImports: [{ source: './index.ts', kind: 'named', importedName: 'Tabs' }],
		resolve: joinResolve,
		interfaces: {
			'/app/index.ts': barrelInterface('/app/index.ts', [
				{ exportName: '*', source: './tabs.tsui', importedName: '*' },
				{ exportName: '*', source: './other.tsui', importedName: '*' },
			]),
			'/app/tabs.tsui': twoComponents('/app/tabs.tsui'),
			'/app/other.tsui': componentInterface('/app/other.tsui', 'Other', 'Other'),
		},
	});

	expect(artifact.children.map((child) => child.source)).toEqual(['/app/tabs.tsui']);
	expect(
		artifact.interfaces['./index.ts']?.linkedComponents?.map((linked) => linked.exportPath),
	).toEqual([['Tabs']]);
});

test('linkBarrelComponents reports a re-export that resolves to no module', () => {
	const artifact = walkBarrels({
		parent: '/app/App.tsui',
		moduleImports: [{ source: './broken.ts' }],
		resolve: joinResolve,
		interfaces: {
			'/app/broken.ts': barrelInterface('/app/broken.ts', [
				{ exportName: 'part', source: './missing-part.tsui', importedName: 'Part' },
			]),
		},
	});

	expect(artifact.children).toEqual([]);
	expect(artifact.diagnostics).toHaveLength(1);
	expect(artifact.diagnostics[0]?.code).toBe('MARKLESS_COMPONENT_BARREL_UNRESOLVED');
	expect(artifact.diagnostics[0]?.passId).toBe('module-link');
	expect(artifact.diagnostics[0]?.message).toMatch(/missing-part\.tsui/);
});

test.each(['disclosure', 'navigation'])(
	'named %s imports do not resolve unrelated barrel exports',
	(name) => {
		const requested: string[] = [];
		const artifact = walkBarrels({
			parent: '/app/Consumer.tsui',
			moduleImports: [{ source: './library.ts', kind: 'named', importedName: name }],
			resolve: (source, parent) => {
				requested.push(source);
				return joinResolve(source, parent);
			},
			interfaces: {
				'/app/library.ts': barrelInterface('/app/library.ts', [
					{ exportName: 'unused', source: './unrelated.ts', importedName: '*' },
					{ exportName: name, source: './parts.ts', importedName: '*' },
				]),
				'/app/parts.ts': barrelInterface('/app/parts.ts', [
					{ exportName: 'root', source: './Panel.tsui', importedName: 'Panel' },
				]),
				'/app/Panel.tsui': componentInterface('/app/Panel.tsui', 'Panel', 'Panel'),
			},
		});
		expect(requested).not.toContain('./unrelated.ts');
		expect(artifact.diagnostics).toEqual([]);
		expect(artifact.children.map((child) => child.source)).toEqual(['/app/Panel.tsui']);
		expect(artifact.interfaces['./library.ts']?.linkedComponents?.[0]?.exportPath).toEqual([
			name,
			'root',
		]);
	},
);

test.each([
	{ kind: 'default' as const, expected: ['Main'] },
	{ kind: 'namespace' as const, expected: ['Main', 'Extra'] },
	{ kind: 'named' as const, importedName: 'extra', expected: ['Extra'] },
	{ kind: 'named' as const, importedName: 'extra', typeOnly: true, expected: [] },
])('barrel imports preserve $kind selection and type-only erasure', ({ expected, ...binding }) => {
	const artifact = walkBarrels({
		parent: '/app/Consumer.tsui',
		moduleImports: [{ source: './library.ts', ...binding }],
		resolve: joinResolve,
		interfaces: {
			'/app/library.ts': barrelInterface('/app/library.ts', [
				{ exportName: 'default', source: './Main.tsui', importedName: 'Main' },
				{ exportName: 'extra', source: './Extra.tsui', importedName: 'Extra' },
			]),
			'/app/Main.tsui': componentInterface('/app/Main.tsui', 'Main', 'Main'),
			'/app/Extra.tsui': componentInterface('/app/Extra.tsui', 'Extra', 'Extra'),
		},
	});
	expect(artifact.diagnostics).toEqual([]);
	expect(artifact.children.map((child) => child.source)).toEqual(
		expected.map((name) => `/app/${name}.tsui`),
	);
});

test('separate named imports retain both component branches from one barrel', () => {
	const artifact = walkBarrels({
		parent: '/app/Consumer.tsui',
		moduleImports: [
			{ source: './library.ts', kind: 'named', importedName: 'second' },
			{ source: './library.ts', kind: 'named', importedName: 'first' },
		],
		resolve: joinResolve,
		interfaces: {
			'/app/library.ts': barrelInterface('/app/library.ts', [
				{ exportName: 'first', source: './First.tsui', importedName: 'First' },
				{ exportName: 'second', source: './Second.tsui', importedName: 'Second' },
			]),
			'/app/First.tsui': componentInterface('/app/First.tsui', 'First', 'First'),
			'/app/Second.tsui': componentInterface('/app/Second.tsui', 'Second', 'Second'),
		},
	});
	expect(artifact.diagnostics).toEqual([]);
	expect(
		artifact.interfaces['./library.ts']?.linkedComponents?.map((part) => part.exportPath),
	).toEqual([['second'], ['first']]);
});

test('a .tsui module that re-exports a component links it like a .ts barrel', () => {
	const artifact = walkBarrels({
		followTsrxImports: true,
		parent: '/app/Consumer.tsui',
		moduleImports: [
			{ source: './parts.tsui', kind: 'named', importedName: 'Code' },
			{ source: './parts.tsui', kind: 'named', importedName: 'Badge' },
			{ source: './parts.tsui', kind: 'named', importedName: 'Own' },
		],
		resolve: joinResolve,
		interfaces: {
			'/app/parts.tsui': {
				...componentInterface('/app/parts.tsui', 'Own', 'Own'),
				reexports: [
					{ exportName: 'Code', source: './code/code.tsui', importedName: 'default' },
					{ exportName: 'Badge', source: './badge.tsui', importedName: 'Badge' },
				],
			},
			'/app/code/code.tsui': componentInterface(
				'/app/code/code.tsui',
				'CodeBlock',
				'default',
			),
			'/app/badge.tsui': componentInterface('/app/badge.tsui', 'Badge', 'Badge'),
		},
	});
	expect(artifact.diagnostics).toEqual([]);
	expect(artifact.children.map((child) => child.source)).toEqual([
		'/app/code/code.tsui',
		'/app/badge.tsui',
	]);
	const parts = artifact.interfaces['./parts.tsui'];
	expect(parts?.render.components.map((component) => component.componentName)).toEqual(['Own']);
	expect(parts?.linkedComponents).toEqual([
		{
			exportPath: ['Code'],
			source: './code/code.tsui',
			importKind: 'default',
			componentName: 'CodeBlock',
		},
		{
			exportPath: ['Badge'],
			source: './badge.tsui',
			importKind: 'named',
			importedName: 'Badge',
			componentName: 'Badge',
		},
	]);
});

test('a .ts barrel reaches a component through a .tsui module that re-exports it', () => {
	const artifact = walkBarrels({
		parent: '/app/Consumer.tsui',
		moduleImports: [{ source: './index.ts', kind: 'named', importedName: 'Panel' }],
		resolve: joinResolve,
		interfaces: {
			'/app/index.ts': barrelInterface('/app/index.ts', [
				{ exportName: 'Panel', source: './parts.tsui', importedName: 'Box' },
			]),
			'/app/parts.tsui': barrelInterface('/app/parts.tsui', [
				{ exportName: 'Box', source: './box.tsui', importedName: 'default' },
			]),
			'/app/box.tsui': componentInterface('/app/box.tsui', 'Box', 'default'),
		},
	});
	expect(artifact.diagnostics).toEqual([]);
	expect(artifact.interfaces['./index.ts']?.linkedComponents).toEqual([
		{
			exportPath: ['Panel'],
			source: './box.tsui',
			importKind: 'default',
			componentName: 'Box',
		},
	]);
});

test('a .tsui import the driver has not resolved is not followed', () => {
	const requested: string[] = [];
	const artifact = walkBarrels({
		parent: '/app/Consumer.tsui',
		moduleImports: [{ source: './parts.tsui', kind: 'named', importedName: 'Badge' }],
		resolve: (source, parent) => {
			requested.push(source);
			return joinResolve(source, parent);
		},
		interfaces: {
			'/app/parts.tsui': barrelInterface('/app/parts.tsui', [
				{ exportName: 'Badge', source: './badge.tsui', importedName: 'Badge' },
			]),
			'/app/badge.tsui': componentInterface('/app/badge.tsui', 'Badge', 'Badge'),
		},
	});
	expect(requested).toEqual([]);
	expect(artifact.interfaces).toEqual({});
});
