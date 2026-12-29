import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
} from '@markless/serializer';
import type {
	CaptureSlot,
	CaptureSlotRoute,
	ExtractedCaptureSymbol,
	PlannedSymbol,
	PublicRenderModuleInput,
	SemanticComponentPropDeclaration,
	SemanticKeyedRepeat,
	ServerOnlyProp,
	ServerOnlyPropsArtifact,
	ServerOnlyPropsDiagnostic,
} from '../artifacts.ts';
import type { SourceSpan } from '../diagnostics.ts';
import { createSymbolSourceSemanticsReader } from './capture-semantics.ts';
import { rowsDecidedBy } from '../artifact-helpers/prop-deciders.ts';
import { rowRenderChunkIds } from './row-chunk-plan.ts';
import { createResidueDependencyReader } from './public-render/residue-dependencies.ts';
import { componentAstsForResidueReaders, residueReadsAny } from './public-render/residue-reader.ts';
import { leadingName } from '../artifact-helpers/names.ts';
import { propReadBackBy, ssrPropCellSeedsForCell } from './public-render/prop-cell-seed.ts';

export const SERVER_ONLY_PROPS_PASS_ID = 'server-only-props' as const;
export const SERVER_ONLY_PROP_BROWSER_READ_CODE = 'MARKLESS_SERVER_ONLY_PROP_BROWSER_READ' as const;

type ServerOnlyComponent = {
	readonly declared: ServerOnlyProp;
	readonly componentId: string;
	readonly componentName: string;
	readonly range: { readonly start: number; readonly end: number } | undefined;
	readonly declarations: ReadonlyArray<SemanticComponentPropDeclaration>;
	readonly hostNodeIds: ReadonlySet<string>;
	// Component-local names whose value is the server-only prop or a path into it.
	readonly taintedNames: ReadonlySet<string>;
};

type BrowserRead = {
	readonly role: string;
	readonly source: string;
	readonly span?: SourceSpan;
	readonly symbolId?: string;
	/** The component the value is handed to, which reads it again in the browser; a spread names no prop. */
	readonly handedTo?: { readonly component: string; readonly file?: string; readonly edgeId: string; readonly prop?: string };
	/** The code in that component that reads it, when `span` is that code. */
	readonly readIn?: string;
	/** The component's own markup reads it; the text to copy with state(), when it needs nothing but the prop. */
	readonly ownMarkup?: { readonly copy?: string };
	/** An async computed asks an API route instead: a copy of the value would still leave its server code in the browser. */
	readonly asksServer?: true;
};

type SymbolRead = BrowserRead & {
	readonly inChild?: { readonly edgeIds: ReadonlySet<string>; readonly prop?: string };
	readonly inMarkup?: boolean;
};

const readsHanded = ({ inChild }: SymbolRead, { handedTo }: BrowserRead): boolean =>
	inChild !== undefined &&
	handedTo !== undefined &&
	inChild.edgeIds.has(handedTo.edgeId) &&
	(handedTo.prop === undefined || handedTo.prop === inChild.prop);

const AUTHORED_KINDS: ReadonlySet<string | undefined> = new Set([
	'event-handler',
	'behavior',
	'sync-computed-derive',
	'async-computed-runner',
]);

export function checkServerOnlyProps(input: PublicRenderModuleInput): ServerOnlyPropsArtifact {
	const declared = input.source.serverOnlyProps ?? [];
	const diagnostics = declared.flatMap((prop) => {
		const component = serverOnlyComponent(input, prop);
		if (!component) return [];
		const copyable = copyableIn(component);
		const symbols = symbolReads(input, component, copyable);
		const rows = rowReads(input, component);
		const seeds = payloadSeedReads(
			input,
			component,
			symbols.length > 0 || rows.length > 0,
			symbols.some((symbol) => symbol.ownMarkup),
			copyable,
		);
		const reads = [
			...symbols.filter((symbol) => !seeds.some((seed) => readsHanded(symbol, seed))),
			...seeds.map((seed): BrowserRead => {
				const code = symbols.find((symbol) => !symbol.inMarkup && symbol.span && readsHanded(symbol, seed));
				if (!code) return seed;
				const readIn = code.role.replace(' that re-runs in the browser', '');
				return { ...seed, span: code.span, symbolId: code.symbolId, readIn };
			}),
			...rows,
		];
		const seen = new Set<string>();
		return reads.flatMap((read) => {
			const { handedTo } = read;
			const key = read.ownMarkup
				? `${read.span?.start}:${read.source}`
				: handedTo
					? `${handedTo.component}:${handedTo.prop}:${read.source}`
					: (read.symbolId ?? `${read.role}:${read.source}`);
			if (seen.has(key)) return [];
			seen.add(key);
			return [browserReadDiagnostic(component, read)];
		});
	});
	return { passId: SERVER_ONLY_PROPS_PASS_ID, diagnostics };
}

function serverOnlyComponent(
	input: PublicRenderModuleInput,
	declared: ServerOnlyProp,
): ServerOnlyComponent | undefined {
	const semantic = input.semanticGraph.components.find(
		(component) => component.exportName === declared.exportName,
	);
	if (!semantic) return undefined;
	const declarations = input.semanticGraph.componentPropBindings.filter(
		(declaration) => declaration.componentName === semantic.name,
	);
	const componentId = declarations[0]?.componentId ?? '';
	const range = componentSourceRange(componentId);
	const wholeProps = new Set(
		declarations.flatMap((declaration) =>
			declaration.propPath.length === 0 ? [declaration.localName] : [],
		),
	);
	const tainted = new Set(
		declarations.flatMap((declaration) =>
			declaration.propPath[0] === declared.propName ? [declaration.localName] : [],
		),
	);
	const aliases = input.semanticGraph.aliases.filter((alias) =>
		alias.componentName !== undefined
			? alias.componentName === semantic.name
			: Boolean(alias.sourceSpan && range && spanWithin(alias.sourceSpan, range)),
	);
	for (let grew = true; grew;) {
		grew = false;
		for (const alias of aliases) {
			if (tainted.has(alias.name)) continue;
			const [root, member] = alias.target.split(/[.[]/);
			if (
				(root !== undefined && tainted.has(root)) ||
				(root !== undefined && wholeProps.has(root) && member === declared.propName)
			) {
				tainted.add(alias.name);
				grew = true;
			}
		}
	}
	return {
		declared,
		componentId,
		componentName: semantic.name,
		range,
		declarations,
		hostNodeIds: new Set(
			input.renderData.chunks.flatMap((chunk) =>
				chunk.componentName === semantic.name
					? chunk.hosts.map((host) => host.hostNodeId)
					: [],
			),
		),
		taintedNames: tainted,
	};
}

/** The text of a read when state() can take it as it is: it needs nothing but the prop. */
type Copyable = (source: string) => string | undefined;

function copyableIn(component: ServerOnlyComponent): Copyable {
	const semantics = createSymbolSourceSemanticsReader();
	return (source) => {
		const names = [...semantics.read(source).freeNames];
		return names.length > 0 && names.every((name) => component.taintedNames.has(name)) ? source : undefined;
	};
}

function symbolReads(
	input: PublicRenderModuleInput,
	component: ServerOnlyComponent,
	copyable: Copyable,
): SymbolRead[] {
	const plans = new Map(input.symbolResolver.symbols.map((symbol) => [symbol.id, symbol]));
	const semantics = createSymbolSourceSemanticsReader();
	const branchSites = new Map(input.semanticGraph.branchSites.map((site) => [site.id, site]));
	return input.captureAnalysis.extractedSymbols.flatMap((symbol) => {
		const plan = plans.get(symbol.symbolId);
		const markup = markupRead(input, component, plan);
		const read = (span?: SourceSpan, slot?: CaptureSlot): SymbolRead[] => {
			if (markup && (slot?.owner.componentName ?? component.componentName) === component.componentName)
				return [{ ...markup, symbolId: symbol.symbolId, ownMarkup: { copy: copyable(markup.source) } }];
			const childSite = plan?.kind === 'branch-update' && branchSites.get(plan.branchSiteId);
			return [{
				...(symbol.kind === 'async-computed-runner' && !slotInChild(slot, component) ? { asksServer: true as const } : {}),
				...(slotInChild(slot, component) ? { inChild: { edgeIds: edgesOf(slot), prop: slot.propName }, inMarkup: !AUTHORED_KINDS.has(symbol.kind) } : {}),
				role: childSite ? `the ${branchWord(childSite)} of <${childSite.componentName}>` : symbolRole(symbol.kind),
				source: childSite ? childSite.testSource : symbol.source,
				span: childSite ? childSite.keywordSpan : (span ?? planSpan(plan)),
				symbolId: symbol.symbolId,
			}];
		};
		const slots = symbol.captureSlots.filter((candidate) => slotReadsProp(candidate, component));
		if (slots.length > 0) return slots.flatMap((slot) => read(slot.sourceSpan, slot));
		if (!ownedBy(symbol, plan, component) || !symbol.source) return [];
		const { freeNames, staticMemberKeys } = semantics.read(symbol.source);
		const readsDirectly = [...freeNames].some((name) => component.taintedNames.has(name));
		const readsThroughProps = component.declarations.some(
			(declaration) =>
				declaration.propPath.length === 0 &&
				freeNames.has(declaration.localName) &&
				staticMemberKeys(declaration.localName)?.has(component.declared.propName),
		);
		return readsDirectly || readsThroughProps ? read() : [];
	});
}

const branchWord = ({ kind }: { readonly kind: 'if' | 'switch' }) => (kind === 'if' ? '@if' : '@switch');

const listRead = (repeat: SemanticKeyedRepeat): Pick<BrowserRead, 'role' | 'source' | 'span'> => ({
	role: 'an @for of its markup',
	source: repeat.writtenCollectionSource ?? repeat.collectionSource,
	span: repeat.collectionSpan,
});

const ownLists = (input: PublicRenderModuleInput, component: ServerOnlyComponent) =>
	input.semanticGraph.keyedRepeats.filter((repeat) =>
		component.hostNodeIds.has(repeat.rowHostNodeId ?? repeat.parentHostNodeId),
	);

/** Where the component's own markup makes this read, in the words of the file: a condition, a list, or a text or attribute. */
function markupRead(
	input: PublicRenderModuleInput,
	component: ServerOnlyComponent,
	plan: PlannedSymbol | undefined,
): Pick<BrowserRead, 'role' | 'source' | 'span'> | undefined {
	if (
		plan?.kind !== 'branch-update' &&
		plan?.kind !== 'dom-update' &&
		plan?.kind !== 'sync-computed-derive'
	)
		return undefined;
	const { branchSites, templateReads } = input.semanticGraph;
	const isOwn = ({ componentName }: { readonly componentName?: string }) =>
		componentName === component.componentName;
	const site = branchSites.filter(isOwn).find((candidate) => {
		if (plan.kind === 'branch-update') return candidate.id === plan.branchSiteId;
		if (plan.kind === 'sync-computed-derive')
			return candidate.testComputedGraphNodeId === plan.graphNodeId;
		// Arms that differ only in their text are one text with two values.
		return (
			'trueValue' in plan.target &&
			plan.target.trueValue !== undefined &&
			candidate.testSource === plan.source
		);
	});
	if (site)
		return {
			role: `the ${branchWord(site)} of its markup`,
			source: site.testSource,
			span: site.keywordSpan,
		};
	if (plan.kind === 'branch-update') return undefined;
	const list =
		plan.kind === 'sync-computed-derive' &&
		ownLists(input, component).find((repeat) => repeat.collectionGraphNodeId === plan.graphNodeId);
	if (list) return listRead(list);
	const written = templateReads.filter(isOwn).find((read) =>
		plan.kind === 'dom-update'
			? read.hostNodeId === plan.hostNodeId && read.source === plan.source
			: read.computedGraphNodeId === plan.graphNodeId,
	);
	return written && { role: 'its markup', source: written.source, span: written.sourceSpan };
}

const slotInChild = (slot: CaptureSlot | undefined, component: ServerOnlyComponent): slot is CaptureSlot =>
	slot !== undefined && slot.owner.componentName !== component.componentName;

const edgesOf = (slot: CaptureSlot): ReadonlySet<string> =>
	new Set(slot.routes.flatMap((route) => ('componentEdgeId' in route ? (route.componentEdgeId ?? []) : [])));

function slotReadsProp(slot: CaptureSlot, component: ServerOnlyComponent): boolean {
	const { propName } = component.declared;
	if (slot.owner.componentName === component.componentName && slot.propName === propName)
		return true;
	return slot.routes.some((route) => routeReadsProp(route, component));
}

function routeReadsProp(route: CaptureSlotRoute, component: ServerOnlyComponent): boolean {
	const { propName } = component.declared;
	if (route.kind === 'graph-reference')
		return (
			(route.graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID && route.path[0] === propName) ||
			route.graphNodeId === `${PROTOCOL_PROP_GRAPH_NODE_PREFIX}${propName}`
		);
	if (route.kind === 'passthrough-route')
		return (
			route.propName === propName &&
			component.declarations.some((declaration) => declaration.bindingId === route.bindingId)
		);
	return false;
}

function payloadSeedReads(
	input: PublicRenderModuleInput,
	component: ServerOnlyComponent,
	readByCode: boolean,
	readByMarkup: boolean,
	copyable: Copyable,
): BrowserRead[] {
	const { propName } = component.declared;
	// A handler's own read is refused where it is written, so only markup reads count here.
	const seeds = ssrPropCellSeedsForCell(
		input,
		PROTOCOL_PROPS_GRAPH_NODE_ID,
		component.componentName,
		false,
	);
	const carried = seeds.some((seed) =>
		seed.graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID
			? [
					...(seed.keys ?? []),
					...(seed.scalarKeys ?? []),
					...(seed.deriveKeys ?? []),
					...(seed.rowKeys ?? []),
					...(seed.staticRowKeys ?? []),
				].includes(propName) || seed.restWithout?.includes(propName) === false
			: seed.graphNodeId === `${PROTOCOL_PROP_GRAPH_NODE_PREFIX}${propName}`,
	);
	if (!carried) return [];
	const { ownMarkup, children } = propReadBackBy(input, component.componentName, propName);
	const handed = children.map(
		({ edge, prop }): BrowserRead => ({
			role: `<${edge.childComponentName}>`,
			source: 'source' in prop && prop.source ? prop.source : propName,
			span: ('sourceSpan' in prop && prop.sourceSpan) || edge.sourceSpan,
			handedTo: {
				component: edge.childComponentName,
				...(edge.importSource ? { file: edge.importSource } : {}),
				edgeId: edge.id,
				...(prop.kind !== 'spread' ? { prop: prop.name } : prop.path.length === 0 ? { prop: propName } : {}),
			},
		}),
	);
	const lists = ownLists(input, component)
		.filter(
			({ collectionGraphNodeId, collectionPath }) =>
				collectionGraphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID && collectionPath[0] === propName,
		)
		.map((repeat): BrowserRead => {
			const read = listRead(repeat);
			return { ...read, ownMarkup: { copy: copyable(read.source) } };
		});
	if (lists.length > 0) return [...handed, ...lists];
	if (readByMarkup || (!ownMarkup && (handed.length > 0 || readByCode))) return handed;
	const declaration = component.declarations.find(
		(candidate) => candidate.propPath[0] === propName || candidate.propPath.length === 0,
	);
	return [
		...handed,
		{
			role: 'markup the browser re-renders (an @if, @for or @try arm)',
			source: propName,
			span: declaration?.sourceSpan,
		},
	];
}

// What a list the page can change evaluates for every row it builds: branch tests and the props of row components.
function rowReads(input: PublicRenderModuleInput, component: ServerOnlyComponent): BrowserRead[] {
	const { componentName } = component;
	const chunks = new Map(input.renderData.chunks.map((chunk) => [chunk.id, chunk]));
	const inRows = new Set<string>();
	const visit = (chunkId: string): void => {
		const chunk = chunks.get(chunkId);
		if (!chunk || chunk.componentName !== componentName || inRows.has(chunkId)) return;
		inRows.add(chunkId);
		for (const slot of chunk.slots) {
			if (slot.kind === 'branch') slot.armTemplateIds.forEach(visit);
			if (slot.kind === 'child-component' && slot.projectionChunkId)
				visit(slot.projectionChunkId);
		}
	};
	const changing = new Set(
		input.semanticGraph.keyedRepeats.flatMap((repeat) =>
			rowsDecidedBy(repeat, input.semanticGraph) === null ? [repeat.id] : [],
		),
	);
	for (const repeat of input.renderData.repeats)
		if (changing.has(repeat.repeatId)) rowRenderChunkIds(repeat.rowChunkId).forEach(visit);
	if (inRows.size === 0) return [];
	const ast = componentAstsForResidueReaders(input.source.source, input.source.filename).get(
		componentName,
	);
	const readDependencies = createResidueDependencyReader();
	const reads = (source: string) =>
		residueReadsAny(input, componentName, ast, source, component.taintedNames, readDependencies);
	const slots = [...inRows].flatMap((chunkId) => chunks.get(chunkId)!.slots);
	return slots.flatMap((slot): BrowserRead[] => {
		if (slot.kind === 'branch') {
			const site = input.semanticGraph.branchSites.find(({ id }) => id === slot.branchSiteId);
			return site && reads(site.armIndexSource ?? site.testSource)
				? [
						{
							role: `the ${branchWord(site)} of a row the browser builds`,
							source: site.testSource,
							span: site.keywordSpan,
						},
					]
				: [];
		}
		if (slot.kind !== 'child-component') return [];
		const edge = input.semanticGraph.componentEdges.find(({ id }) => id === slot.componentEdgeId);
		return (edge?.props ?? []).flatMap((prop) =>
			prop.kind === 'opaque' && prop.source && reads(prop.source)
				? [
						{
							role: `a prop of a component in a row the browser builds`,
							source: prop.source,
							span: edge!.sourceSpan,
						},
					]
				: [],
		);
	});
}

function ownedBy(
	symbol: ExtractedCaptureSymbol,
	plan: PlannedSymbol | undefined,
	component: ServerOnlyComponent,
): boolean {
	if (symbol.owner?.componentName !== undefined)
		return symbol.owner.componentName === component.componentName;
	if (plan && 'hostNodeId' in plan) return component.hostNodeIds.has(plan.hostNodeId);
	const span = planSpan(plan);
	return Boolean(span && component.range && spanWithin(span, component.range));
}

function planSpan(plan: PlannedSymbol | undefined): SourceSpan | undefined {
	return plan && 'sourceSpan' in plan ? (plan.sourceSpan as SourceSpan | undefined) : undefined;
}

function symbolRole(kind: string | undefined): string {
	if (kind === 'event-handler') return 'an event handler';
	if (kind === 'behavior') return 'an attach behavior';
	if (kind === 'sync-computed-derive') return 'a computed that re-runs in the browser';
	if (kind === 'async-computed-runner') return 'an async computed that re-runs in the browser';
	if (kind === 'dom-update') return 'a DOM update';
	return 'code that runs in the browser';
}

function browserReadDiagnostic(
	component: ServerOnlyComponent,
	read: BrowserRead,
): ServerOnlyPropsDiagnostic {
	const { propName, description } = component.declared;
	const { handedTo } = read;
	const copied =
		read.source !== propName && leadingName(read.source) === propName ? read.source : `${propName}.someField`;
	return {
		code: SERVER_ONLY_PROP_BROWSER_READ_CODE,
		severity: 'error',
		phase: 'serialization',
		passId: SERVER_ONLY_PROPS_PASS_ID,
		artifactKeys: ['source', 'semanticGraph', 'captureAnalysis'],
		title: 'A server-only prop is read by browser code',
		message: handedTo
			? `<${handedTo.component}>${handedTo.file ? ` in ${handedTo.file}` : ''} reads ${handedTo.prop ? `its prop "${handedTo.prop}"` : 'a prop'} again in the browser, in ${read.readIn ?? 'an @if, @for, @try or computed()'}, and "${component.componentName}" gives it \`${handedTo.prop ? read.source : `{...${read.source}}`}\` from the server-only prop "${propName}" (${description}).`
			: `"${component.componentName}" reads its server-only prop "${propName}" (${description}) in ${read.role}: \`${read.source}\`. ${read.ownMarkup ? 'What markup reads from a prop is sent with the page, so that the browser can update it.' : 'That code runs in the browser after resume.'}`,
		why: `"${propName}" exists only while "${component.componentName}" renders on the server. Everything browser code reads is serialized into the page's HTML, so this read would send ${description} to the browser, where anyone viewing the page can read it.`,
		...(read.span ? { primarySpan: read.span } : {}),
		...(read.symbolId ? { symbolId: read.symbolId } : {}),
		componentName: component.componentName,
		propName,
		source: read.source,
		suggestions: [
			{
				message: handedTo && !handedTo.prop
					? `Give <${handedTo.component}> each value it needs by name, as a copy: \`let value = state(${read.source}.someField)\`, then \`value={value}\` instead of the spread. Only the copy is sent to the browser.`
					: read.asksServer
					? `Load this through a file in \`api/\`. A route there gets the same visitor's request on the server, \`locals\` included. Then ask it here: \`computed(async () => (await fetch('/api/…')).json())\`.`
					: handedTo
						? `Copy the one value in "${component.componentName}", for example \`let ${handedTo.prop} = state(${copied})\`, and give <${handedTo.component}> that copy. Only the copy is sent to the browser.`
						: read.ownMarkup
							? `Copy the one value in the component body: \`let value = state(${read.ownMarkup.copy ?? `${propName}.someField`})\`, and read \`value\` in the markup. Only the copy is sent to the browser.`
							: `Read "${propName}" in the component body, which runs only on the server, and hand the browser just the plain value it needs, for example \`let value = state(${propName}.someField)\`. The state() copy is serialized, and nothing else of "${propName}" is.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SERVER_ONLY_PROP_BROWSER_READ_CODE}`,
	};
}

function componentSourceRange(componentId: string) {
	const match = /^component:(\d+):(\d+)$/.exec(componentId);
	return match ? { start: Number(match[1]), end: Number(match[2]) } : undefined;
}

function spanWithin(span: SourceSpan, range: { readonly start: number; readonly end: number }) {
	return range.start <= span.start && range.end >= span.end;
}
