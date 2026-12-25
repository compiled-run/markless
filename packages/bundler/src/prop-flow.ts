// A warning that holds only while some props never change is safe only if no caller this build compiled can change them.
import { MarklessCompileError } from './dev-error/index.ts';
import { componentExportPath, derivesFromPageQuery, PROJECTION_LIVE_IN_BRANCH_CODE, propDecidedArm, propsDeciding, rowsDecidedBy, type KnownPropValue } from '@markless/compiler';
import type {
	CompileTsrxModuleResult,
	CompilerDiagnostic,
	ProjectionLiveness,
	PropDecidedBranch,
	SemanticBranchArm,
	SemanticBranchSite,
	SemanticComponentPropBinding,
	SemanticModuleImport,
	ServerKnownComputed,
} from '@markless/compiler';
import { PROTOCOL_PROP_GRAPH_NODE_PREFIX } from '@markless/serializer';
import {
	SERVER_READ_IN_BROWSER_BRANCH,
	gateVerdict,
	serverReadBranchMessage,
	type BranchGate,
	type GateVerdict,
	type BrowserInputs,
	type HandedProp,
	type ModuleServerReads,
	type GateFound,
	type OpenedGate,
} from './server-read-branches.ts';

type PassedProp =
	// `value` is set when the build knows what the caller passes;
	// `pageQuery` when it reads the query of a page that follows a query-only navigation in place.
	| { readonly kind: 'fixed'; readonly value?: { readonly value: unknown } }
	| { readonly kind: 'changing'; readonly source: string }
	| { readonly kind: 'forwarded'; readonly props: ReadonlyArray<string>; readonly source: string; readonly pageQuery?: true }
	| { readonly kind: 'unknown'; readonly source: string };

export type ModulePropFlow = {
	readonly components: ReadonlyArray<{ readonly name: string; readonly exportNames?: ReadonlyArray<string> }>;
	readonly decided: ReadonlyArray<{
		readonly code: string;
		readonly componentName: string;
		readonly props: ReadonlyArray<string>;
		readonly message: string;
		readonly docsUrl?: string;
		/** What to do about it, for a finding a changing prop only warns about; without it the build stops. */
		readonly warnsWith?: string;
		/** The @if ships no code to change what it shows, so a caller that changes the prop leaves the browser asking for code nobody wrote. */
		readonly shipsNoFlip?: true;
		/** The browser can render what the @if shows: `linked` when the module was compiled to, for a caller that changes the prop. */
		readonly browserRender?: PropDecidedBranch['browserRender'];
		readonly rootsWidgets?: PropDecidedBranch['rootsWidgets'];
		readonly seedsShared?: PropDecidedBranch['seedsShared'];
		/** Where the read is written, in the source this module compiled. */
		readonly position?: { readonly line: number; readonly column: number };
	}>;
	readonly edges: ReadonlyArray<{
		readonly id: string;
		readonly parentComponentName: string;
		readonly childComponentName: string;
		readonly importSource?: string;
		readonly importedName?: string;
		readonly importKind?: SemanticModuleImport['kind'];
		readonly props: Readonly<Record<string, PassedProp>>;
		readonly spread?: PassedProp;
		/** Some prop, or text-only children, names a graph value the child's own @if blocks read through the caller. */
		readonly handsFollowed?: true;
		readonly childCount?: number;
		readonly branchArms?: ReadonlyArray<SemanticBranchArm>;
		readonly liveChildren?: ProjectionLiveness & { readonly inBranch?: ProjectionLiveness };
	}>;
	// Components rendering `{children}` inside an arm that redraws from fixed HTML.
	readonly projectionArms?: ReadonlyArray<
		NonNullable<CompilerDiagnostic['projectionArm']> & Pick<CompilerDiagnostic, 'code' | 'docsUrl'>
	>;
	// Components whose own markup handles events or shows changing state, or renders one that does.
	readonly liveComponents?: ReadonlyArray<ProjectionLiveness & { readonly componentName: string }>;
	// The @if/@switch sites whose test reads only props, so each caller's props pick the arm.
	readonly branches?: ReadonlyArray<
		Pick<SemanticBranchSite, 'id' | 'kind' | 'armCount' | 'propTest' | 'armTests'> & {
			readonly componentName: string;
		}
	>;
	/** Which branches stand around the module's server reads and components; client builds with the Vite plugin only. */
	readonly serverReads?: ModuleServerReads;
};

/** A component a non-TSRX page renders with literal props, as an MDX page does. */
export type LiteralComponentInstance = {
	readonly childSource: string;
	readonly exportName?: string;
	readonly props: Readonly<Record<string, unknown>>;
};

export function modulePropFlow(
	compiled: CompileTsrxModuleResult,
	diagnostics: ReadonlyArray<CompilerDiagnostic>,
	source?: string,
	serverReads?: ModuleServerReads,
): ModulePropFlow {
	const graph = compiled.semanticGraph;
	const branches = new Map((compiled.symbolModules.propDecidedBranches ?? []).map((branch) => [branch.symbolId, branch]));
	const liveChildren = new Map(
		(compiled.projectionArms?.liveChildren ?? []).map(({ componentEdgeId, ...live }) => [
			componentEdgeId,
			live,
		]),
	);
	const projectionArms = diagnostics.flatMap((diagnostic) =>
		diagnostic.projectionArm && diagnostic.suppressed !== true
			? [{ code: diagnostic.code, docsUrl: diagnostic.docsUrl, ...diagnostic.projectionArm }]
			: [],
	);
	return {
		...(serverReads ? { serverReads } : {}),
		...(projectionArms.length ? { projectionArms } : {}),
		...(compiled.projectionArms?.components.length
			? { liveComponents: compiled.projectionArms.components }
			: {}),
		components: (graph.components ?? []).map(({ name, exportName, otherExportNames = [] }) => {
			const exportNames = [...(exportName ? [exportName] : []), ...otherExportNames];
			return { name, ...(exportNames.length ? { exportNames } : {}) };
		}),
		decided: diagnostics.flatMap((diagnostic) => {
			const branch = typeof diagnostic.symbolId === 'string' ? branches.get(diagnostic.symbolId) : undefined;
			return diagnostic.decidedByProps && !diagnostic.decidedByProps.readsGlobals && diagnostic.suppressed !== true
				? [
						{
							code: diagnostic.code,
							componentName: diagnostic.decidedByProps.componentName,
							props: diagnostic.decidedByProps.props,
							message: diagnostic.message,
							...(diagnostic.docsUrl ? { docsUrl: diagnostic.docsUrl } : {}),
							...(diagnostic.decidedByProps.warns
								? { warnsWith: diagnostic.suggestions?.[0]?.message ?? '' }
								: {}),
							...(branch ? { shipsNoFlip: true as const } : {}),
							...(branch?.browserRender ? { browserRender: branch.browserRender } : {}),
							...(branch?.rootsWidgets ? { rootsWidgets: true as const } : {}),
							...(branch?.seedsShared ? { seedsShared: true as const } : {}),
							...(source !== undefined && diagnostic.primarySpan
								? { position: sourcePosition(source, diagnostic.primarySpan.start) }
								: {}),
						},
					]
				: [];
		}),
		edges: (graph.componentEdges ?? []).map((edge) => {
			const spread = edge.props.find((prop) => prop.kind === 'spread');
			return {
				id: edge.id,
				parentComponentName: edge.parentComponentName,
				childComponentName: edge.childComponentName,
				...(edge.importSource ? { importSource: edge.importSource } : {}),
				...(edge.importedName ? { importedName: edge.importedName } : {}),
				...(edge.importKind ? { importKind: edge.importKind } : {}),
				props: Object.fromEntries(
					edge.props.flatMap((prop) =>
						prop.kind === 'spread' ? [] : [[prop.name, passedProp(prop, graph, edge.parentComponentName, edge.keyedRepeatScopeIds)]],
					),
				),
				...(spread ? { spread: passedProp(spread, graph, edge.parentComponentName, edge.keyedRepeatScopeIds) } : {}),
				...(edge.children.text || edge.props.some((prop) => prop.kind === 'graph-reference' || prop.kind === 'spread')
					? { handsFollowed: true as const }
					: {}),
				childCount: edge.children.childCount,
				...(edge.branchArms?.length ? { branchArms: edge.branchArms } : {}),
				...(liveChildren.has(edge.id) ? { liveChildren: liveChildren.get(edge.id) } : {}),
			};
		}),
		branches: (graph.branchSites ?? []).flatMap((site) =>
			site.propTest && site.componentName
				? [
						{
							id: site.id,
							componentName: site.componentName,
							kind: site.kind,
							armCount: site.armCount,
							propTest: site.propTest,
							...(site.armTests ? { armTests: site.armTests } : {}),
						},
					]
				: [],
		),
	};
}

function passedProp(
	prop: SemanticComponentPropBinding,
	graph: CompileTsrxModuleResult['semanticGraph'],
	caller: string,
	repeatIds: ReadonlyArray<string> = [],
): PassedProp {
	const row = rowValue(prop, graph, repeatIds);
	if (row !== undefined)
		return !row
			? { kind: 'changing', source: prop.source }
			: row.length === 0
				? { kind: 'fixed' }
				: { kind: 'forwarded', props: row, source: prop.source };
	switch (prop.kind) {
		case 'serializable':
			return 'value' in prop ? { kind: 'fixed', value: { value: prop.value } } : { kind: 'fixed' };
		case 'callback':
		case 'element-handle-id':
			return { kind: 'fixed' };
		case 'opaque':
			return prop.buildTimeValue
				? { kind: 'fixed', value: prop.buildTimeValue }
				: { kind: 'unknown', source: prop.source };
		case 'graph-reference':
		case 'spread': {
			if (prop.kind === 'graph-reference' && prop.graphBindingKind === 'element')
				return { kind: 'fixed' };
			if (prop.kind === 'spread' && prop.graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX))
				return { kind: 'forwarded', props: [], source: prop.source };
			const deciding = propsDeciding(prop.graphNodeId, prop.path, graph);
			if (!deciding) return { kind: 'changing', source: prop.source };
			return deciding.length === 0
				? { kind: 'fixed' }
				: {
						kind: 'forwarded',
						props: deciding,
						source: prop.source,
						...(derivesFromPageQuery(prop.graphNodeId, prop.path, caller, graph) ? { pageQuery: true as const } : {}),
					};
		}
		default:
			return { kind: 'unknown', source: (prop as { source?: string }).source ?? '' };
	}
}

// A value read off a @for row changes only when the list it comes from does; its key never does, since another key is another row.
function rowValue(
	prop: SemanticComponentPropBinding,
	graph: CompileTsrxModuleResult['semanticGraph'],
	repeatIds: ReadonlyArray<string>,
): ReadonlyArray<string> | null | undefined {
	if (prop.kind !== 'opaque' || prop.buildTimeValue || !prop.rowRead) return undefined;
	const { repeatId, path, index } = prop.rowRead;
	if (!repeatIds.includes(repeatId)) return undefined;
	const repeat = graph.keyedRepeats.find((candidate) => candidate.id === repeatId);
	if (!repeat) return undefined;
	if (
		!index &&
		!repeat.indexKey &&
		!repeat.keyParts &&
		path.length === repeat.keyPath.length &&
		path.every((segment, at) => segment === repeat.keyPath[at])
	)
		return [];
	return rowsDecidedBy(repeat, graph);
}

type FlowEdge = ModulePropFlow['edges'][number];

/** Which changes count: `flips` a page's query too, which only an @if that ships no flip breaks on. */
type Counting = { readonly flips?: boolean };

/** The changed props of one file's components, by component name. */
export type ChangingProps = Readonly<Record<string, ReadonlyArray<string>>>;

export type ProjectionRefusal = {
	readonly code: string;
	readonly docsUrl: string;
	/** The file whose component renders `{children}` inside the arm. */
	readonly armSource: string;
	readonly message: string;
	/** Every file the verdict reads; an edit to any of them can change it. */
	readonly sources: ReadonlySet<string>;
};

export type PropFlowRefusal = {
	readonly code: string;
	readonly docsUrl?: string;
	/** The file whose verdict a caller breaks. */
	readonly source: string;
	readonly position?: { readonly line: number; readonly column: number };
	readonly message: string;
	readonly shipsNoFlip?: true;
	/** Every file the verdict reads; an edit to any of them can change it. */
	readonly sources: ReadonlySet<string>;
};

/** A server read some caller of its component breaks, and why, in words. */
export type ChildReadRefusal = { readonly source: string; readonly graphNodeId: string; readonly reason: string };

/** A component whose callers decide a server read, and the computeds of one module that carry a value to it. */
export type ChildReadProof = {
	readonly components: ReadonlyArray<{ readonly source: string; readonly componentName: string }>;
	readonly computed: ReadonlyArray<{ readonly source: string; readonly where: string; readonly passes: string; readonly entries: ReadonlyArray<ServerKnownComputed> }>;
};

export type ServerReadRefusal = PropFlowRefusal & { readonly docsUrl: string };

type ChildReadProofParts = {
	readonly components: Map<string, ChildReadProof['components'][number]>;
	readonly computed: ChildReadProof['computed'][number][];
};

type Recorded = {
	readonly flow: ModulePropFlow;
	// A component edge's id to the file its child component lives in.
	readonly childSources: ReadonlyMap<string, string>;
};

type RootShowing = {
	readonly source: string;
	readonly componentName: string;
	readonly page: boolean;
	readonly shown: boolean;
	readonly found: ReadonlyArray<GateFound>;
};

function mergedRoots(all: ReadonlyArray<ReadonlyMap<string, RootShowing>>): Map<string, RootShowing> {
	const merged = new Map<string, RootShowing>();
	for (const [key, root] of all.flatMap((roots) => [...roots])) {
		const known = merged.get(key);
		merged.set(key, known ? { ...known, shown: known.shown || root.shown, found: [...known.found, ...root.found] } : root);
	}
	return merged;
}

const distinctGates = (found: ReadonlyArray<GateFound>) => [
	...new Map(found.map((each) => [JSON.stringify([each.gateSource, each.gate.position, each.gate.construct, each.renders]), each])).values(),
];

export class PropFlowRegistry {
	readonly #modules = new Map<string, Recorded>();
	// The client compile's facts, kept apart because in dev the server compiles the same module without them.
	readonly #clientReads = new Map<string, ModuleServerReads>();

	record(source: string, flow: ModulePropFlow, childSources: ReadonlyMap<string, string>): void {
		this.#modules.set(source, { flow, childSources });
		if (flow.serverReads) this.#clientReads.set(source, flow.serverReads);
	}

	/** Replaces the verdicts that read the children's interfaces with the linked compile's reading of the same module. */
	recordLinked(source: string, flow: ModulePropFlow): void {
		const recorded = this.#modules.get(source);
		if (!recorded) return;
		if (flow.serverReads) this.#clientReads.set(source, flow.serverReads);
		const live = new Map(flow.edges.map((edge) => [edge.id, edge.liveChildren]));
		const { projectionArms: _arms, liveComponents: _live, serverReads: _reads, ...rest } = recorded.flow;
		this.#modules.set(source, {
			...recorded,
			flow: {
				...rest,
				decided: flow.decided,
				...(flow.projectionArms ? { projectionArms: flow.projectionArms } : {}),
				...(flow.liveComponents ? { liveComponents: flow.liveComponents } : {}),
				...(flow.serverReads ? { serverReads: flow.serverReads } : {}),
				edges: recorded.flow.edges.map(({ liveChildren: _children, ...edge }) => {
					const liveChildren = live.get(edge.id);
					return liveChildren ? { ...edge, liveChildren } : edge;
				}),
			},
		});
	}

	/** Records the components a page outside TSRX renders, each with props fixed at build time. */
	recordLiteralInstances(source: string, instances: ReadonlyArray<LiteralComponentInstance>): void {
		const edges = instances.map((instance, index) => ({
			id: `literal-instance:${index}`,
			parentComponentName: '',
			childComponentName: '',
			importSource: instance.childSource,
			importedName: instance.exportName ?? 'default',
			props: Object.fromEntries(
				Object.entries(instance.props).map(([name, value]) => [
					name,
					{ kind: 'fixed', value: { value } } as const,
				]),
			),
			childCount: 0,
		}));
		this.record(
			source,
			{ components: [], decided: [], edges },
			new Map(edges.map((edge, index) => [edge.id, instances[index]!.childSource])),
		);
	}

	/**
	 * Per component file among `files`: the child files it imports only for arms that no caller among `files` renders.
	 * An arm counts as rendered unless every caller's props are known and pick another one. A component keeps every
	 * arm when it is in `roots`, has no recorded caller, or is imported from a file this registry has no record of.
	 */
	unreachableChildren(
		files: ReadonlySet<string>,
		roots: ReadonlySet<string>,
		importers: ReadonlyMap<string, ReadonlySet<string>>,
	): Map<string, Set<string>> {
		const unreachable = new Map<string, Set<string>>();
		for (const source of files) {
			const recorded = this.#modules.get(source);
			if (!recorded?.flow.branches?.length || roots.has(source)) continue;
			if ([...(importers.get(source) ?? [])].some((importer) => !this.#modules.has(importer)))
				continue;
			const live = new Map<string, Set<number>>();
			for (const branch of recorded.flow.branches) {
				const callers = this.#callers(source, branch.componentName, files);
				if (!callers.length) continue;
				const arms = new Set<number>();
				let decided = true;
				for (const caller of callers) {
					const arm = propDecidedArm(branch, (path) => passedValue(caller, path));
					if (arm === undefined) {
						decided = false;
						break;
					}
					if (arm !== null) arms.add(arm);
				}
				if (decided) live.set(branch.id, arms);
			}
			if (!live.size) continue;
			const dead = new Set<string>();
			const kept = new Set<string>();
			for (const edge of recorded.flow.edges) {
				const child = recorded.childSources.get(edge.id);
				if (!child || child === source) continue;
				const ruledOut = (edge.branchArms ?? []).some(
					({ branchSiteId, arm }) => live.get(branchSiteId)?.has(arm) === false,
				);
				(ruledOut ? dead : kept).add(child);
			}
			for (const child of kept) dead.delete(child);
			if (dead.size) unreachable.set(source, dead);
		}
		return unreachable;
	}

	#callers(
		source: string,
		componentName: string,
		files: ReadonlySet<string>,
	): Array<ModulePropFlow['edges'][number]> {
		const callers: Array<ModulePropFlow['edges'][number]> = [];
		for (const callerSource of files) {
			const caller = this.#modules.get(callerSource);
			if (!caller) continue;
			for (const edge of caller.flow.edges)
				if (this.#targets(callerSource, edge, caller.childSources, source, componentName))
					callers.push(edge);
		}
		return callers;
	}

	clear(): void {
		this.#modules.clear();
		this.#clientReads.clear();
	}

	/** One message per prop-decided @if some caller can change, or whose caller the build cannot see. */
	refusals(linksNext = false): ReadonlyArray<string> {
		return [...this.decidedRefusals(linksNext), ...this.projectionRefusals(), ...this.serverReadRefusals()].map(
			(refusal) => refusal.message,
		);
	}

	/** The server reads that hold only while every caller of their component passes values the server knows. */
	childReads(): ReadonlyArray<{ readonly source: string; readonly graphNodeId: string }> {
		return [...this.#clientReads].flatMap(([source, { reads }]) =>
			reads.flatMap((read) => (read.needs ? [{ source, graphNodeId: read.graphNodeId }] : [])),
		);
	}

	/**
	 * What the recorded callers say about one such read: the caller that passes something else, in words, or what is
	 * left to check when they all pass. `whole` adds what only a finished build knows: that some caller exists at all.
	 */
	childRead(source: string, graphNodeId: string, whole: boolean): string | ChildReadProof {
		const read = this.#clientReads
			.get(source)
			?.reads.find((candidate) => candidate.graphNodeId === graphNodeId);
		const proof: ChildReadProofParts = { components: new Map(), computed: [] };
		for (const prop of read?.needs?.props ?? []) {
			const reason = this.#handsUnknown(source, read!.needs!.componentName, prop, whole, new Set(), proof);
			if (reason) return reason;
		}
		return { components: [...proof.components.values()], computed: proof.computed };
	}

	#handsUnknown(
		source: string,
		componentName: string,
		prop: string,
		whole: boolean,
		seen: Set<string>,
		proof: ChildReadProofParts,
	): string | undefined {
		const key = `${source}\0${componentName}\0${prop}`;
		if (seen.has(key)) return undefined;
		seen.add(key);
		proof.components.set(`${source}\0${componentName}`, { source, componentName });
		const page = this.#clientReads.get(source)?.page;
		const isPage = page?.componentName === componentName;
		if (isPage && !page.addressProps.includes(prop))
			return `the router gives <${componentName}> in ${source} its prop \`${prop}\`, which is not the page address`;
		const callers = this.#callerSites(source, componentName);
		if (whole && !isPage && callers.length === 0)
			return `the build sees no component that renders <${componentName}> in ${source}`;
		for (const caller of callers) {
			const where = `<${caller.edge.parentComponentName}> in ${caller.source}`;
			for (const value of this.#handed(caller, prop)) {
				if (value.kind !== 'known')
					return value.kind === 'changes'
						? `${where} passes it \`${value.source}\`, which the browser can change`
						: `${where} passes it \`${value.source}\`, which the build cannot trace to a constant, the page address or loaded data`;
				if (value.computed?.length)
					proof.computed.push({ source: caller.source, where, passes: prop, entries: value.computed });
				for (const name of value.props ?? []) {
					const deeper = this.#handsUnknown(
						caller.source,
						caller.edge.parentComponentName,
						name === '*' ? prop : name,
						whole,
						seen,
						proof,
					);
					if (deeper) return `${where} hands it its own prop \`${name === '*' ? prop : name}\`; ${deeper}`;
				}
			}
		}
		return undefined;
	}

	// Everything one call site may give the child as this prop: the prop itself, and a spread that can hold it too.
	#handed(caller: { readonly source: string; readonly edge: FlowEdge }, prop: string): ReadonlyArray<HandedProp> {
		const { edge } = caller;
		const recorded = this.#clientReads.get(caller.source);
		// A Markdown page records only literal props; in dev, a page compiled for the server alone runs nothing in the browser.
		if (!recorded)
			return Object.values(edge.props).every((passed) => passed.kind === 'fixed' && passed.value) && !edge.spread
				? []
				: [{ kind: 'untraced', source: prop }];
		if (prop === 'children' && edge.childCount !== 0) return [{ kind: 'untraced', source: 'children' }];
		const handed = recorded.handed[edge.id] ?? {};
		return [handed[prop], handed['*']].filter((value) => value !== undefined);
	}

	/** Whether every edge of `source` that names this import renders a component of `child`. */
	rendersOnly(source: string, specifier: string, importedName: string, child: string): boolean {
		const recorded = this.#modules.get(source);
		const edges = (recorded?.flow.edges ?? []).filter(
			(edge) => edge.importSource === specifier && (edge.importedName ?? 'default') === importedName,
		);
		return edges.length > 0 && edges.every((edge) => recorded!.childSources.get(edge.id) === child && this.#resolve(source, edge));
	}

	recorded(source: string): boolean {
		return this.#modules.has(source);
	}

	isPage(source: string, componentName: string): boolean {
		return this.#clientReads.get(source)?.page?.componentName === componentName;
	}

	/** Server reads the browser can only show by opening a branch no load of the page shows, each with every file its verdict reads. */
	serverReadRefusals(): ReadonlyArray<ServerReadRefusal> {
		const refusals: ServerReadRefusal[] = [];
		for (const [source, { flow }] of this.#modules)
			for (const read of flow.serverReads?.reads ?? []) {
				const sources = new Set([source]);
				const own = read.shownIn.map((gates) => this.#gates(source, read.componentName, gates, sources));
				const inside = own.some((shown) => shown.verdict === 'starts-open')
					? []
					: own.flatMap((shown) =>
							shown.opened.map((opened): GateFound => ({ ...opened, gateSource: source, gateComponent: read.componentName })),
						);
				const found = [...inside, ...this.#rendersBehindBranches(source, read.componentName, new Set(), sources)];
				if (found.length === 0) continue;
				const places = distinctGates(found);
				const [{ gate, gateSource }] = places as [GateFound];
				refusals.push({
					code: SERVER_READ_IN_BROWSER_BRANCH,
					docsUrl: `https://markless.dev/errors/${SERVER_READ_IN_BROWSER_BRANCH}`,
					source: gateSource,
					...(gate.position ? { position: gate.position } : {}),
					message: serverReadBranchMessage({ source, componentName: read.componentName, name: read.name, places }),
					sources,
				});
			}
		return [...refusals, ...this.#sharedReadRefusals()];
	}

	// Every use of a shared() value on a page holds the same one, so it loads when any of them shows it with the page.
	#sharedReadRefusals(): ServerReadRefusal[] {
		type Use = { readonly source: string; readonly read: ModuleServerReads['sharedReads'][number] };
		const values = new Map<string, Use[]>();
		for (const [source, { flow }] of this.#modules)
			for (const read of flow.serverReads?.sharedReads ?? [])
				values.set(read.graphNodeId, [...(values.get(read.graphNodeId) ?? []), { source, read }]);
		return [...values.values()].flatMap((uses) => {
			const sources = new Set(uses.map(({ source }) => source));
			const roots = mergedRoots(
				uses.flatMap(({ source, read }) =>
					read.shownIn.map((gates) => this.#rootsShowing(source, read.componentName, gates, sources)),
				),
			);
			// What is not a page, as a layout, may be on screen with any page.
			if ([...roots.values()].some((root) => root.shown && !root.page)) return [];
			const anyShown = [...roots.values()].some((root) => root.shown);
			const places = distinctGates(
				[...roots.values()].flatMap((root) =>
					root.shown || (!root.page && anyShown) || this.#rendersUnrecorded(root.source, root.componentName) ? [] : root.found,
				),
			);
			if (places.length === 0) return [];
			const [{ gate, gateSource }] = places as [GateFound];
			const [{ source, read }] = uses as [Use];
			return [
				{
					code: SERVER_READ_IN_BROWSER_BRANCH,
					docsUrl: `https://markless.dev/errors/${SERVER_READ_IN_BROWSER_BRANCH}`,
					source: gateSource,
					...(gate.position ? { position: gate.position } : {}),
					message: serverReadBranchMessage({
						source,
						componentName: read.componentName,
						definitionName: read.definitionName,
						name: read.name,
						places,
					}),
					sources,
				},
			];
		});
	}

	// For each page or other top component above a place behind `gates`: whether it loads with the place shown, and the branches only the browser opens.
	#rootsShowing(
		source: string,
		componentName: string,
		gates: ReadonlyArray<BranchGate>,
		sources: Set<string>,
		renders?: string,
		above: ReadonlySet<string> = new Set(),
	): Map<string, RootShowing> {
		const key = `${source}\0${componentName}`;
		if (above.has(key)) return new Map();
		sources.add(source);
		const here = this.#gates(source, componentName, gates, sources);
		const found = here.opened.map((opened): GateFound => ({ ...opened, gateSource: source, gateComponent: componentName, ...(renders && { renders }) }));
		const callers = this.#callerSites(source, componentName);
		const page = this.isPage(source, componentName);
		const roots = callers.map((caller) =>
			this.#rootsShowing(
				caller.source,
				caller.edge.parentComponentName,
				this.#modules.get(caller.source)?.flow.serverReads?.edgeGates[caller.edge.id] ?? [],
				sources,
				componentName,
				new Set([...above, key]),
			),
		);
		// Nothing outside the file can render a component it does not export.
		const exported = this.#modules.get(source)?.flow.components.some(({ name, exportNames }) => name === componentName && exportNames);
		if (page || (callers.length === 0 && exported)) roots.push(new Map([[key, { source, componentName, page, shown: true, found: [] }]]));
		return new Map(
			[...mergedRoots(roots)].map(([id, root]) => [
				id,
				{ ...root, shown: root.shown && here.verdict === 'starts-open', found: [...found, ...root.found] },
			]),
		);
	}

	// Whether a component below this one is in a file not compiled yet, as in dev, so what it shows is not known.
	#rendersUnrecorded(source: string, componentName: string, seen = new Set<string>()): boolean {
		const key = `${source}\0${componentName}`;
		if (seen.has(key)) return false;
		seen.add(key);
		const recorded = this.#modules.get(source);
		return (recorded?.flow.edges ?? []).some((edge) => {
			if (edge.parentComponentName !== componentName) return false;
			const child = recorded!.childSources.get(edge.id);
			if (child && !this.#modules.has(child)) return true;
			const target = this.#resolve(source, edge);
			return !!target && this.#rendersUnrecorded(target.source, target.componentName, seen);
		});
	}

	// Every branch above a component, up to the page, that only the browser opens.
	#rendersBehindBranches(source: string, componentName: string, seen: Set<string>, sources: Set<string>): GateFound[] {
		const key = `${source}\0${componentName}`;
		if (seen.has(key)) return [];
		seen.add(key);
		return this.#callerSites(source, componentName).flatMap((caller) => {
			const parent = caller.edge.parentComponentName;
			sources.add(caller.source);
			const gates = this.#modules.get(caller.source)?.flow.serverReads?.edgeGates[caller.edge.id] ?? [];
			return [
				...this.#gates(caller.source, parent, gates, sources).opened.map((opened) => ({
					...opened,
					gateSource: caller.source,
					gateComponent: parent,
					renders: componentName,
				})),
				...this.#rendersBehindBranches(caller.source, parent, seen, sources),
			];
		});
	}

	// How a load of the page treats a place behind these gates, for every caller of the component that holds them.
	#gates(
		source: string,
		componentName: string,
		gates: ReadonlyArray<BranchGate>,
		sources: Set<string>,
	): { readonly verdict: GateVerdict; readonly opened: ReadonlyArray<OpenedGate> } {
		let verdict: GateVerdict = 'starts-open';
		const opened: OpenedGate[] = [];
		for (const gate of gates) {
			const callers = gate.props.length > 0 ? this.#callerSites(source, componentName) : [];
			for (const caller of callers.length > 0 ? callers : [undefined]) {
				const changes =
					this.#ownChanges(gate) ??
					(caller && this.#propsBrowserChanges(caller.source, caller.edge, gate.props, new Set(), sources));
				const shown = gateVerdict(gate, changes !== undefined, (path) =>
					caller ? this.#startOf(caller, path) : { known: false },
				);
				if (shown === 'browser-opens' && changes !== undefined) {
					opened.push({ gate, changes });
					break;
				}
				if (shown === 'server-decides') verdict = shown;
			}
		}
		return { verdict: opened.length > 0 ? 'browser-opens' : verdict, opened };
	}

	#ownChanges(inputs: BrowserInputs): string | undefined {
		const name =
			inputs.states[0] ??
			inputs.shared.find(({ definitionId }) =>
				[...this.#modules.values()].some(({ flow }) => flow.serverReads?.sharedWrites.includes(definitionId)),
			)?.name;
		return name === undefined ? undefined : `the browser changes \`${name}\``;
	}

	#propsBrowserChanges(
		callerSource: string,
		edge: FlowEdge,
		props: ReadonlyArray<string>,
		seen: Set<string>,
		sources: Set<string>,
	): string | undefined {
		const passed = this.#modules.get(callerSource)?.flow.serverReads?.passed[edge.id];
		for (const prop of props) {
			const inputs = prop === '*' ? Object.values(passed ?? {}) : [passed?.[prop] ?? passed?.['*']];
			for (const input of inputs) {
				if (!input) continue;
				const own = this.#ownChanges(input);
				if (own) {
					sources.add(callerSource);
					return `${own} in <${edge.parentComponentName}>`;
				}
				const forwarded = input.props.map((name) => (name === '*' ? prop : name));
				const key = `${callerSource}\0${edge.id}\0${forwarded.join()}`;
				if (forwarded.length === 0 || seen.has(key)) continue;
				seen.add(key);
				for (const above of this.#callerSites(callerSource, edge.parentComponentName)) {
					const reason = this.#propsBrowserChanges(above.source, above.edge, forwarded, seen, sources);
					if (reason) return reason;
				}
			}
		}
		return undefined;
	}

	// What one caller passes at a prop path in every load of the page.
	#startOf(
		caller: { readonly source: string; readonly edge: FlowEdge },
		path: ReadonlyArray<string>,
	): KnownPropValue {
		const passed = this.#modules.get(caller.source)?.flow.serverReads?.passed[caller.edge.id];
		const changing = passed?.[path[0] ?? '*'] ?? passed?.['*'];
		if (!changing) return passedValue(caller.edge, path);
		return changing.start && path.length === 1 ? { known: true, value: changing.start.value } : { known: false };
	}

	/**
	 * Prop-decided verdicts some caller breaks, each with every file its verdict reads. `linksNext` says a compile that
	 * renders the `changingProps` arms in the browser follows, so only what that render cannot answer is refused.
	 */
	decidedRefusals(linksNext = false): ReadonlyArray<PropFlowRefusal> {
		return this.#brokenVerdicts(linksNext, false);
	}

	/** One message per prop-decided finding that ships anyway although some caller changes the prop. */
	warnings(): ReadonlyArray<string> {
		return this.#brokenVerdicts(false, true).map((finding) => finding.message);
	}

	#brokenVerdicts(linksNext: boolean, warns: boolean): ReadonlyArray<PropFlowRefusal> {
		const refusals: PropFlowRefusal[] = [];
		for (const [source, { flow }] of this.#modules)
			for (const decided of flow.decided) {
				if ((decided.warnsWith !== undefined) !== warns) continue;
				if (decided.browserRender === 'linked' || (linksNext && decided.browserRender === 'available')) continue;
				for (const prop of decided.props) {
					const sources = new Set([source]);
					const reason = this.#changes(source, decided.componentName, prop, new Set(), sources, {
						flips: decided.shipsNoFlip,
					});
					if (reason)
						refusals.push({
							code: decided.code,
							...(decided.docsUrl ? { docsUrl: decided.docsUrl } : {}),
							source,
							...(decided.position ? { position: decided.position } : {}),
							message: refusalMessage(decided, source, prop, reason),
							...(decided.shipsNoFlip ? { shipsNoFlip: true as const } : {}),
							sources,
						});
				}
			}
		return refusals;
	}

	/** Per file, the props of its components some caller changes that decide an @if the browser can render but this build did not link. */
	changingProps(): ReadonlyMap<string, ChangingProps> {
		const changing = new Map<string, ChangingProps>();
		for (const [source, { flow }] of this.#modules) {
			const byComponent: Record<string, string[]> = {};
			for (const { browserRender, componentName, props } of flow.decided)
				for (const prop of browserRender === 'available' ? props : [])
					if (!byComponent[componentName]?.includes(prop) && this.#changes(source, componentName, prop, new Set(), undefined, { flips: true }))
						(byComponent[componentName] ??= []).push(prop);
			if (Object.keys(byComponent).length) changing.set(source, byComponent);
		}
		return changing;
	}

	/** Whether what this module compiles to still depends on what its callers pass. */
	callersDecide(source: string): boolean {
		return (
			this.#modules.get(source)?.flow.decided.some(({ browserRender }) => browserRender === 'available') === true ||
			this.#clientReads.get(source)?.reads.some((read) => read.needs) === true
		);
	}

	/** Drops the server reads of a module about to compile again, which may record none. */
	forgetServerReads(source: string): void {
		this.#clientReads.delete(source);
	}

	/** The @if blocks that `changingProps` would link. */
	changingPropsBranches(): ReadonlyArray<ModulePropFlow['decided'][number]> {
		const changing = this.changingProps();
		return [...this.#modules].flatMap(([source, { flow }]) =>
			flow.decided.filter(({ componentName, props }) =>
				props.some((prop) => changing.get(source)?.[componentName]?.includes(prop) === true),
			),
		);
	}

	/** Whether some caller hands this component a value it follows; a component never recorded, or a caller's child that cannot be named, counts. */
	handsFollowedProps(source: string, componentName: string): boolean {
		if (!this.#declares(source, componentName)) return true;
		return [...this.#modules].some(([callerSource, { flow, childSources }]) =>
			flow.edges.some((edge) => {
				if (!edge.handsFollowed) return false;
				const target = this.#resolve(callerSource, edge);
				if (target && this.#declares(target.source, target.componentName))
					return target.source === source && target.componentName === componentName;
				const child = edge.importSource ? childSources.get(edge.id) : undefined;
				return child === undefined || child === source;
			}),
		);
	}

	/** Whether every recorded caller gives this component a value for `props` that no browser write reaches; false for a component nothing recorded renders. */
	neverChanges(source: string, componentName: string, props: ReadonlyArray<string>, seen = new Set<string>()): boolean {
		const unseen = props.filter((prop) => !seen.has(`${source}\0${componentName}\0${prop}`));
		if (unseen.length === 0) return true;
		for (const prop of unseen) seen.add(`${source}\0${componentName}\0${prop}`);
		const callers = this.#callerSites(source, componentName);
		if (callers.length === 0) return this.isPage(source, componentName);
		return callers.every((caller) =>
			unseen.every((prop) => {
				const passed = caller.edge.props[prop] ?? caller.edge.spread;
				if (!passed || passed.kind === 'fixed') return true;
				return (
					passed.kind === 'forwarded' &&
					!passed.pageQuery &&
					this.neverChanges(
						caller.source,
						caller.edge.parentComponentName,
						passed.props.length > 0 ? passed.props : [prop],
						seen,
					)
				);
			}),
		);
	}

	#declares(source: string, componentName: string): boolean {
		return this.#modules.get(source)?.flow.components.some(({ name }) => name === componentName) === true;
	}

	/** Live children projected into an arm that redraws, each with every file its verdict reads. */
	projectionRefusals(): ReadonlyArray<ProjectionRefusal> {
		const refusals: ProjectionRefusal[] = [];
		for (const [source, { flow }] of this.#modules)
			for (const arm of flow.projectionArms ?? [])
				for (const caller of this.#callerSites(source, arm.componentName)) {
					const sources = new Set([source, caller.source]);
					// An arm a prop picks changes only where this caller can change that prop.
					const changes = arm.props
						?.map((prop) => [prop, this.#passedChanges(caller.source, caller.edge, prop, new Set(), sources)] as const)
						.find(([, reason]) => reason);
					if (arm.props && !changes) continue;
					const live = this.#liveChildren(
						caller.source,
						caller.edge,
						new Set(),
						sources,
						arm.code === PROJECTION_LIVE_IN_BRANCH_CODE,
					);
					if (live)
						refusals.push({
							code: arm.code,
							docsUrl: arm.docsUrl,
							armSource: source,
							message: projectionRefusalMessage(arm, source, caller, live, changes),
							sources,
						});
				}
		return refusals;
	}

	// What makes the children this edge projects stop working in a redrawn arm, in words; undefined when nothing does.
	#liveChildren(
		source: string,
		edge: FlowEdge,
		seen: Set<string>,
		sources: Set<string>,
		inBranch = false,
	): string | undefined {
		const key = `${source}\0${edge.id}`;
		const live = inBranch ? (edge.liveChildren?.inBranch ?? edge.liveChildren) : edge.liveChildren;
		if (!live || seen.has(key)) return undefined;
		seen.add(key);
		if (live.reason) return live.reason;
		for (const prop of live.props ?? []) {
			const reason = this.#changes(source, edge.parentComponentName, prop, new Set(), sources);
			if (reason) return `they read the prop \`${prop}\` of <${edge.parentComponentName}>, and ${reason}`;
		}
		if (live.forwardsChildren)
			for (const caller of this.#callerSites(source, edge.parentComponentName)) {
				const reason = this.#liveChildren(caller.source, caller.edge, seen, sources);
				if (reason) {
					sources.add(caller.source);
					return `they pass on the children <${caller.edge.parentComponentName}> gives <${edge.parentComponentName}>, and ${reason}`;
				}
			}
		for (const nestedId of live.componentEdgeIds ?? []) {
			const nested = this.#modules.get(source)?.flow.edges.find((candidate) => candidate.id === nestedId);
			const target = nested && this.#resolve(source, nested);
			const reason = target && this.#componentLive(target.source, target.componentName, new Set(), sources);
			if (reason) return `<${target.componentName}> inside them: ${reason}`;
		}
		return undefined;
	}

	#componentLive(source: string, componentName: string, seen: Set<string>, sources: Set<string>): string | undefined {
		const key = `${source}\0${componentName}`;
		if (seen.has(key)) return undefined;
		seen.add(key);
		const live = this.#modules
			.get(source)
			?.flow.liveComponents?.find((candidate) => candidate.componentName === componentName);
		if (!live) return undefined;
		if (live.reason) {
			sources.add(source);
			return live.reason;
		}
		for (const nestedId of live.componentEdgeIds ?? []) {
			const nested = this.#modules.get(source)?.flow.edges.find((candidate) => candidate.id === nestedId);
			const target = nested && this.#resolve(source, nested);
			const reason = target && this.#componentLive(target.source, target.componentName, seen, sources);
			if (reason) {
				sources.add(source);
				return `<${target.componentName}> inside it: ${reason}`;
			}
		}
		return undefined;
	}

	// The file and component an edge renders, when the build compiled it.
	#resolve(source: string, edge: FlowEdge): { readonly source: string; readonly componentName: string } | undefined {
		if (!edge.importSource) return { source, componentName: edge.childComponentName };
		const recorded = this.#modules.get(source);
		const child = recorded?.childSources.get(edge.id);
		const target = child ? this.#modules.get(child) : undefined;
		const component = target && importedComponent(edge, target.flow);
		return child && component ? { source: child, componentName: component.name } : undefined;
	}

	#callerSites(source: string, componentName: string): Array<{ readonly source: string; readonly edge: FlowEdge }> {
		const sites: Array<{ readonly source: string; readonly edge: FlowEdge }> = [];
		for (const [callerSource, { flow, childSources }] of this.#modules)
			for (const edge of flow.edges)
				if (this.#targets(callerSource, edge, childSources, source, componentName))
					sites.push({ source: callerSource, edge });
		return sites;
	}

	#changes(
		source: string,
		componentName: string,
		prop: string,
		seen: Set<string>,
		sources?: Set<string>,
		counting: Counting = {},
	): string | undefined {
		const key = `${source}\0${componentName}\0${prop}`;
		if (seen.has(key)) return undefined;
		seen.add(key);
		for (const [callerSource, { flow, childSources }] of this.#modules)
			for (const edge of flow.edges) {
				if (!this.#targets(callerSource, edge, childSources, source, componentName)) continue;
				const reason = this.#passedChanges(callerSource, edge, prop, seen, sources, counting);
				if (reason) return reason;
			}
		return undefined;
	}

	#passedChanges(
		callerSource: string,
		edge: FlowEdge,
		prop: string,
		seen: Set<string>,
		sources?: Set<string>,
		counting: Counting = {},
	): string | undefined {
		const passed = edge.props[prop] ?? edge.spread;
		if (!passed || passed.kind === 'fixed') return undefined;
		const where = `<${edge.parentComponentName}> in ${callerSource}`;
		const reason = (): string | undefined => {
			if (passed.kind === 'changing') return `${where} passes it \`${passed.source}\`, which changes.`;
			if (passed.kind === 'unknown')
				return `${where} passes it \`${passed.source}\`, which the build cannot prove never changes.`;
			if (passed.pageQuery && counting.flips)
				return `${where} passes it \`${passed.source}\`, which changes when a navigation changes only the page's query.`;
			for (const forwarded of passed.props.length > 0 ? passed.props : [prop]) {
				const deeper = this.#changes(callerSource, edge.parentComponentName, forwarded, seen, sources, counting);
				if (deeper) return `${where} hands it its own prop \`${forwarded}\`; ${deeper}`;
			}
			return undefined;
		};
		const found = reason();
		if (found) sources?.add(callerSource);
		return found;
	}

	#targets(
		callerSource: string,
		edge: ModulePropFlow['edges'][number],
		childSources: ReadonlyMap<string, string>,
		source: string,
		componentName: string,
	): boolean {
		if (!edge.importSource)
			return callerSource === source && edge.childComponentName === componentName;
		if (childSources.get(edge.id) !== source) return false;
		const target = this.#modules.get(source);
		return !!target && importedComponent(edge, target.flow)?.name === componentName;
	}
}

// The component of `target` an edge's import names: by any name it is exported under, else by its own.
function importedComponent(
	edge: ModulePropFlow['edges'][number],
	target: ModulePropFlow,
): ModulePropFlow['components'][number] | undefined {
	const { importKind, importedName } = edge;
	const path = importKind
		? componentExportPath(edge.childComponentName, { importKind, importedName })
		: [importedName ?? 'default'];
	const exported = path.length === 1 ? path[0]! : undefined;
	// A linked namespace edge already names the component it resolved to.
	const name = exported ?? edge.childComponentName;
	return (
		target.components.find(
			({ exportNames }) => exported !== undefined && exportNames?.includes(exported),
		) ?? target.components.find((component) => name !== 'default' && component.name === name)
	);
}

// What one caller passes at a prop path; a spread or a prop without a build-time value is unknown.
function passedValue(edge: ModulePropFlow['edges'][number], path: ReadonlyArray<string>): KnownPropValue {
	const [name, ...rest] = path;
	if (name === undefined || edge.spread) return { known: false };
	// Projected children replace a `children` attribute when the child renders.
	if (name === 'children' && edge.childCount !== 0) return { known: false };
	const passed = edge.props[name];
	let value: unknown;
	if (passed) {
		if (passed.kind !== 'fixed' || !passed.value) return { known: false };
		value = passed.value.value;
	}
	for (const key of rest) {
		if (value === null || value === undefined) return { known: true, value: undefined };
		if (typeof value !== 'object') return { known: false };
		value = (value as Record<string, unknown>)[key];
	}
	return { known: true, value };
}

function sourcePosition(source: string, offset: number): { readonly line: number; readonly column: number } {
	const before = source.slice(0, offset);
	return { line: before.split('\n').length, column: offset - before.lastIndexOf('\n') };
}

function refusalMessage(
	decided: ModulePropFlow['decided'][number],
	source: string,
	prop: string,
	reason: string,
): string {
	const where = decided.position ? `${source}:${decided.position.line}:${decided.position.column}` : source;
	const at = `${where}: <${decided.componentName}>: ${decided.message}`;
	if (decided.warnsWith !== undefined)
		return `${decided.code}: ${at} The prop \`${prop}\` changes: ${reason} ${decided.warnsWith}${decided.docsUrl ? `\n${decided.docsUrl}` : ''}`;
	switch (decided.code) {
		case 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED':
			return `MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED: ${at} Its test reads the prop \`${prop}\`, and ${reason} Keep that state in <${decided.componentName}>, which holds the @if, instead of passing it as \`${prop}\`: the browser can then render the content each time it shows. Or pass \`${prop}\` a value that does not change. As a last resort, render the content outside the @if and hide it with the \`hidden\` attribute; hidden content stays in the page.`;
		case 'MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED':
			return `MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED: ${at} The list comes from the prop \`${prop}\`, and ${reason} Pass \`${prop}\` a value that does not change, or keep the row to markup the browser can build.`;
		case 'MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED':
			return `MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED: ${at} The rows come from the prop \`${prop}\`, and ${reason} Pass \`${prop}\` a value that does not change, or keep the row to markup the browser can build.`;
		case 'MARKLESS_TEMPLATE_EXPRESSION_STATIC':
			return `MARKLESS_TEMPLATE_EXPRESSION_STATIC: ${at} It holds only while the prop \`${prop}\` never changes, and ${reason} Pass \`${prop}\` a value that does not change, or read a plain value from the prop.`;
		default:
			return `${decided.code}: ${at} It holds only while the prop \`${prop}\` never changes, and ${reason} Pass \`${prop}\` a value that does not change.`;
	}
}

function projectionRefusalMessage(
	arm: NonNullable<ModulePropFlow['projectionArms']>[number],
	source: string,
	caller: { readonly source: string; readonly edge: FlowEdge },
	live: string,
	changes: readonly [string, string | undefined] | undefined,
): string {
	const why = changes
		? ` Its test reads the prop \`${changes[0]}\`, and ${changes[1]}`
		: '';
	return `${arm.code}: <${caller.edge.parentComponentName}> in ${caller.source} passes <${arm.componentName}> children that respond to events or show changing state (${live}), and <${arm.componentName}> in ${source} renders its children inside ${arm.construct}.${why} When that arm changes, the browser redraws it from fixed HTML, and the children stop responding. Move the state into <${arm.componentName}>, or render {children} outside the ${arm.construct.split(' ')[0]} and hide it with an attribute. If the arm never changes after the page loads, write \`// markless-allow ${arm.code}: reason\` above it.`;
}

/** Throws, as a dev overlay error, the build refusals whose verdict reads `source` and that would otherwise fail in the browser. */
export function throwDevPropFlowRefusals(registry: PropFlowRegistry, source: string): void {
	const diagnostics = [
		...registry.decidedRefusals().flatMap((refusal) =>
			refusal.shipsNoFlip && refusal.sources.has(source)
				? [
						{
							code: refusal.code,
							message: refusal.message,
							filename: refusal.source,
							...(refusal.position ? refusal.position : {}),
							...(refusal.docsUrl ? { docsUrl: refusal.docsUrl } : {}),
						},
					]
				: [],
		),
		...registry.serverReadRefusals().flatMap((refusal) =>
			refusal.sources.has(source)
				? [
						{
							code: refusal.code,
							message: refusal.message,
							filename: refusal.source,
							...refusal.position,
							docsUrl: refusal.docsUrl,
						},
					]
				: [],
		),
		...registry.projectionRefusals().flatMap((refusal) =>
			refusal.sources.has(source)
				? [{ code: refusal.code, message: refusal.message, filename: refusal.armSource, docsUrl: refusal.docsUrl }]
				: [],
		),
	];
	if (diagnostics.length === 0) return;
	throw new MarklessCompileError({
		version: 1,
		// Not a file id: no single file's own compile clears it, so the overlay's per-file recheck must not own it.
		id: `markless-prop-flow:${source}`,
		kind: 'compile',
		diagnostics,
		details: diagnostics.map((diagnostic) => diagnostic.message).join('\n\n'),
	});
}
