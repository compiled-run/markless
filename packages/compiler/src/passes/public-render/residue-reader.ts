import type { Node } from '@markless/yuku/yuku';
import { PROTOCOL_PROPS_GRAPH_NODE_ID } from '@markless/serializer';
import { rowDrawnBranchIds } from '../row-chunk-plan.ts';
import { bodyScripts, bodyScriptSource } from '../semantic-graph/body-script.ts';
import { componentCatchErrorNames } from './boundary-runner.ts';
import { parseModule } from '../../js-ast.ts';
import { createResidueDependencyReader, residueReferences } from './residue-dependencies.ts';
import { COUNT_VALUE_PARAMETER } from '../semantic-graph/roster-count.ts';
import type { ElementOwnId, PublicRenderModuleInput, SemanticMarkupResidue } from '../../artifacts.ts';
import { getIdentifierName, type FunctionNode } from '../../ast/nodes.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import { codeBlockOf } from '../../ast/tsrx.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	splitStaticGraphPath,
} from '../../artifact-helpers/graph-paths.ts';
import { leadingName, mentionsName, mentionsOf } from '../../artifact-helpers/names.ts';
import { nodeSourceWithBuildResults } from '../semantic-graph/build-results.ts';
import {
	resolveSharedInstanceGraphPath,
	sharedInstanceVisibleFrom,
} from '../semantic-graph/collect-shared.ts';
import { moduleSemantics } from '../semantic-graph/shared-ast.ts';
import { propsRestSignature } from '../semantic-graph/spread-event-guard.ts';
import {
	componentEdgesFor,
	componentPropNames,
	emitValueImport,
	moduleScopeDeclarations,
	propsWithGivenCallbacks,
	publicRenderValueImports,
	sameModuleComponentMap,
} from './shared.ts';

type RenderChunks = PublicRenderModuleInput['renderData']['chunks'];

// The single description of which authored expressions a chunk set still owes
// the renderer. Both the server render module and the client render-data
// surface compile their reader from this one collection.
export function authoredResidueSources(chunks: RenderChunks): ReadonlyArray<string> {
	const sources = new Set<string>();
	for (const chunk of chunks) {
		for (const slot of chunk.slots) {
			for (const operand of [
				...('selectValue' in slot && slot.selectValue ? [slot.selectValue] : []),
				...(slot.kind === 'attribute' ? (slot.optionValue ?? []) : []),
			])
				if ('kind' in operand && operand.kind === 'authored-expression') sources.add(operand.source);
			if (slot.kind === 'attribute' && slot.optionValue) continue;
			if ('residue' in slot && slot.residue.kind === 'authored-expression')
				sources.add(slot.residue.source);
			if (slot.kind !== 'dynamic-host') continue;
			if (slot.tag.kind === 'authored-expression') sources.add(slot.tag.source);
			for (const attribute of slot.attributeSlots)
				if (attribute.residue.kind === 'authored-expression')
					sources.add(attribute.residue.source);
		}
	}
	return [...sources];
}

// One case per authored expression, keyed by the authored source text that the
// render data carries as the residue's identity.
/**
 * The case LABEL stays authored: it is the id `renderData` names the residue by,
 * and rewriting it would stop the switch matching. Only the returned expression
 * is stripped, and only when a caller asks (the SSR module, which is loaded as
 * JavaScript). The client reader ships through the bundler's own strip.
 */
export function authoredResidueReadCases(
	sources: ReadonlyArray<string>,
	strip?: (source: string) => string,
	deferred?: DeferredCountCases,
	scoped: (source: string, body: string) => string = (_source, body) => body,
): string[] {
	return sources.map((source) => {
		const thunk = deferred?.bySource.get(source);
		const body = scoped(source, strip ? strip(thunk ?? source) : (thunk ?? source));
		return thunk === undefined
			? `case ${JSON.stringify(source)}:return (${body});`
			: `case ${JSON.stringify(source)}:return ${deferred!.deferCall}((${COUNT_VALUE_PARAMETER})=>(${body}));`;
	});
}

export type DeferredCountCases = {
	/** Authored residue source to the same expression with its count reads lowered. */
	readonly bySource: ReadonlyMap<string, string>;
	/** How this regime reaches the render's defer registry. */
	readonly deferCall: string;
};

/**
 * The residue expressions this component spends a roster count in. A count is a
 * placeholder while the render is still emitting the members it counts, so the
 * slot hands the whole expression over as a thunk and the page resolves it.
 */
export function deferredRosterCountCases(
	input: PublicRenderModuleInput,
	componentName: string,
	deferCall: string,
): DeferredCountCases | undefined {
	const bySource = new Map<string, string>();
	for (const record of input.semanticGraph.elementRosterCounts ?? [])
		for (const entry of record.deferred ?? [])
			if ((entry.componentName ?? record.componentName) === componentName)
				bySource.set(entry.source, entry.thunkSource);
	return bySource.size > 0 ? { bySource, deferCall } : undefined;
}

/**
 * The authored expressions a component still owes the RENDERER's decisions,
 * rather than its markup: an arm test the compiler could not reduce to a single
 * graph read, and a child prop whose value is an expression. The server render
 * body evaluates both from component scope; the browser has no body, so its
 * reader answers them through the same compiled switch as markup residue.
 */
export function renderDecisionSources(
	input: PublicRenderModuleInput,
	componentName: string,
	inChunk?: (chunkId: string) => boolean,
	withInitializers = true,
): ReadonlyArray<string> {
	const chunks = input.renderData.chunks.filter(
		(chunk) => chunk.componentName === componentName && (!inChunk || inChunk(chunk.id)),
	);
	const branchIds = new Set(
		chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) => (slot.kind === 'branch' ? [slot.branchSiteId] : [])),
		),
	);
	const sources = new Set<string>();
	const repeatIds = new Set(
		chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) => (slot.kind === 'repeat' ? [slot.repeatId] : [])),
		),
	);
	for (const repeat of input.renderData.repeats)
		if (repeatIds.has(repeat.repeatId) && repeat.collectionSource)
			sources.add(repeat.collectionSource);
	if (withInitializers)
		for (const source of Object.values(componentInitializerResidues(input, componentName)))
			sources.add(source);
	// A row the browser draws whole asks for its test by source even where a flip reads the one node behind it.
	const drawnWithRow = rowDrawnBranchIds(input.renderData.chunks, input.protocolView);
	for (const branch of input.renderData.branches)
		if (
			branchIds.has(branch.branchSiteId) &&
			(branch.testReads.length !== 1 || drawnWithRow.has(branch.branchSiteId)) &&
			branch.testSource
		)
			sources.add(branch.armIndexSource ?? branch.testSource);
	const placedEdgeIds = inChunk
		? new Set(
				chunks.flatMap((chunk) =>
					chunk.slots.flatMap((slot) =>
						slot.kind === 'child-component' ? [slot.componentEdgeId] : [],
					),
				),
			)
		: undefined;
	for (const edge of componentEdgesFor(input, componentName))
		if (!placedEdgeIds || placedEdgeIds.has(edge.id))
			for (const prop of edge.props)
				if (prop.kind === 'opaque' && prop.source) sources.add(prop.source);
	return [...sources];
}

/** The browser's share of one component's authored expressions, chosen by `ClientResidueScope`. */
export type ClientResidueScope = {
	readonly inChunk: (chunkId: string) => boolean;
	readonly withInitializers: (componentName: string) => boolean;
};

/**
 * The authored expressions the browser may evaluate for one component: all of
 * them, or within a scope, only those written in chunks the browser can render.
 */
export function clientResidueSources(
	input: PublicRenderModuleInput,
	componentName: string,
	scope?: ClientResidueScope,
): ReadonlyArray<string> {
	const chunks = input.renderData.chunks.filter(
		(chunk) => chunk.componentName === componentName && (!scope || scope.inChunk(chunk.id)),
	);
	const wholeTexts = new Set(
		(input.protocolView.keyedRepeats ?? []).flatMap((repeat) =>
			(repeat.rowTemplate?.textSlots ?? []).flatMap((slot) =>
				'source' in slot ? [slot.source] : [],
			),
		),
	);
	return [
		...new Set([
			...authoredResidueSources(chunks),
			...chunks.flatMap((chunk) =>
				(input.semanticGraph.markup.rowTextRuns?.[chunk.id] ?? []).flatMap((run) =>
					wholeTexts.has(run.source) ? [run.source] : [],
				),
			),
			...renderDecisionSources(
				input,
				componentName,
				scope?.inChunk,
				scope?.withInitializers(componentName) ?? true,
			),
		]),
	];
}

/**
 * Child props that are constant data, by authored source, as the literal the
 * browser reader answers with. Evaluating the source there would import the
 * module that declares it; the literal is the same value.
 */
export function constantPropLiterals(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyMap<string, string> {
	const literals = new Map<string, string>();
	for (const edge of componentEdgesFor(input, componentName))
		for (const prop of edge.props)
			if (prop.kind === 'opaque' && prop.buildTimeValue && prop.source)
				literals.set(prop.source, JSON.stringify(prop.buildTimeValue.value) ?? 'undefined');
	return literals;
}

/**
 * The seed-map key a widget root's instance token travels under. It is not a
 * graph node id: it names WHICH rendered widget the parts seeded from this map
 * belong to, which is what a shared() handle's minted id has to carry.
 */
export const MARKLESS_WIDGET_INSTANCE_KEY = 'markless:widget-instance';

/**
 * The seed-map key under which a widget's seed phase files "some part of this
 * instance binds that element() handle", one entry per handle. The phase runs
 * before any part renders, so an IDREF position written on the FIRST part can
 * still be told whether the element it names is going to exist.
 *
 * The answer is positive by construction: an entry is filed only because a
 * placed part declared the binding. A handle that is never bound anywhere is a
 * build error long before this map exists, so a missing entry means exactly one
 * thing - this widget renders no element for that handle - and the IDREF
 * attribute is omitted rather than left naming nothing.
 */
export const MARKLESS_ELEMENT_BOUND_KEY_PREFIX = 'markless:element-bound|';

/**
 * The full roster key: the prefix, the widget-instance token the minting side
 * uses, then the handle.
 *
 * The token is what makes the entry per instance. An enclosing widget's seed
 * walk descends THROUGH a nested family's root and files that family's handles
 * onto its own map, which every nested instance then inherits; keyed by the
 * enclosing instance's token, such an entry answers only for the widget that
 * filed it, and a nested instance that bound nothing still reads "unbound".
 */
export function elementBoundKeySource(tokenSource: string, handleSource: string): string {
	return `${JSON.stringify(MARKLESS_ELEMENT_BOUND_KEY_PREFIX)}+${tokenSource}+'|'+${handleSource}`;
}

/** Every element() handle one chunk set spells as a minted `mx-` id. */
export function elementHandleIdSources(chunks: RenderChunks): ReadonlyArray<string> {
	const handles = new Set<string>();
	const add = (residue: SemanticMarkupResidue) => {
		if (residue.kind === 'element-handle-id') handles.add(residue.handleGraphNodeId);
		if (residue.kind === 'element-handle-id-list')
			for (const handle of residue.handleGraphNodeIds) handles.add(handle);
	};
	for (const chunk of chunks) {
		for (const slot of chunk.slots) {
			if ('residue' in slot) add(slot.residue);
			if (slot.kind !== 'dynamic-host') continue;
			for (const attribute of slot.attributeSlots) add(attribute.residue);
		}
	}
	return [...handles];
}

/** The arm index one branch takes, from an expression that reads its test. */
export function branchArmIndexSource(
	branch: PublicRenderModuleInput['renderData']['branches'][number],
	testSource: string | undefined,
): string {
	return branch.armTests
		? `(()=>{const marklessArmValue=(${testSource});const marklessArmTests=${JSON.stringify(branch.armTests)};const marklessArmMatch=marklessArmTests.findIndex((marklessTest)=>marklessTest!==null&&Object.is(marklessTest,marklessArmValue));return marklessArmMatch===-1?marklessArmTests.indexOf(null):marklessArmMatch;})()`
		: `((${testSource})?0:1)`;
}

export type ArmBoundIdrefHandle = {
	readonly handleGraphNodeId: string;
	readonly branchSiteId: string;
	readonly armIndex: number;
};

/**
 * A handle bound inside a flippable arm that an IDREF outside the arms names.
 *
 * The seed-time roster cannot promise an element for one of these — it is filed
 * before the render decides which arm it takes — so the roster answers "no" and
 * the IDREF is omitted. That is right for the arm the render did NOT take and
 * wrong for the one it did: a served-open disclosure must name its panel in the
 * markup, before any script runs. The arm this render took is the only honest
 * answer, and the module that owns the IDREF owns the branch that decides it.
 */
export function armBoundIdrefHandles(
	chunks: RenderChunks,
	branches: PublicRenderModuleInput['renderData']['branches'],
): ReadonlyArray<ArmBoundIdrefHandle> {
	const named = new Set<string>();
	for (const chunk of chunks)
		for (const slot of chunk.slots)
			if (
				slot.kind === 'attribute' &&
				slot.residue.kind === 'element-handle-id' &&
				slot.residue.idref === true &&
				slot.alwaysPresent !== true
			)
				named.add(slot.residue.handleGraphNodeId);
	if (named.size === 0) return [];
	const entries: ArmBoundIdrefHandle[] = [];
	for (const branch of branches)
		for (const [armIndex, chunkId] of branch.armChunkIds.entries())
			for (const slot of chunks.find((candidate) => candidate.id === chunkId)?.slots ?? []) {
				if (slot.kind !== 'attribute' || slot.residue.kind !== 'element-handle-id')
					continue;
				const handleGraphNodeId = slot.residue.handleGraphNodeId;
				if (slot.residue.idref === true || !named.has(handleGraphNodeId)) continue;
				if (entries.some((entry) => entry.handleGraphNodeId === handleGraphNodeId))
					continue;
				entries.push({ handleGraphNodeId, branchSiteId: branch.branchSiteId, armIndex });
			}
	return entries;
}

/** Reading "is this handle's arm the one this render took", or undefined for any other handle. */
export function armBoundHandleReadSource(
	entries: ReadonlyArray<ArmBoundIdrefHandle & { readonly armSource: string }>,
): ((handleExpression: string) => string) | undefined {
	if (entries.length === 0) return undefined;
	return (handle) =>
		`(${entries
			.map(
				(entry) =>
					`${handle}===${JSON.stringify(entry.handleGraphNodeId)}?(${entry.armSource})===${String(entry.armIndex)}:`,
			)
			.join('')}undefined)`;
}

/**
 * The one spelling of a minted element() id, compiled into the server module's
 * reader and the client one from this single description: the element that
 * carries the id and every IDREF that names it read the same residue, so the
 * two sides of the relationship cannot be spelled differently.
 *
 * A component-local handle is one element per rendered component, so the
 * render's own id prefix names it. A shared() factory handle is one element per
 * rendered WIDGET, so it takes the token the widget root registered before the
 * parts placed inside it rendered. A missing token means the part rendered
 * outside any widget root: it throws instead of minting an id that a second
 * widget on the page would also mint.
 */
export function elementHandleIdReadCase(input: {
	readonly idPrefixSource: string;
	/** The render root's page-unique scope: separately rendered roots on one page share component paths. */
	readonly idScopeSource: string;
	readonly widgetInstanceRead: ((handleExpression: string) => string) | null;
	/** Set where every handle this reader is asked for is a shared() one. */
	readonly sharedOnly?: boolean;
	/** Reads one seed-map key; supplied wherever a shared() IDREF can be omitted. */
	readonly boundRead?: (keyExpression: string) => string;
	/** Answers for a handle an arm binds, ahead of the roster; undefined for any other. */
	readonly armBoundRead?: (handleExpression: string) => string;
	/** The id the author gave the handle's element in these same chunks; empty for any other. */
	readonly ownIdRead?: (handleExpression: string) => string;
	/** Emitted only for a chunk set that writes an IDREF list somewhere. */
	readonly lists?: boolean;
}): string {
	const h = 'marklessHandle';
	const shared = input.widgetInstanceRead !== null;
	const token = shared
		? input.sharedOnly
			? input.widgetInstanceRead!(h)
			: `${h}.startsWith('shared:')?${input.widgetInstanceRead!(h)}:${input.idPrefixSource}`
		: input.idPrefixSource;
	const minted = `'mx-'+(${input.idScopeSource}+${
		shared ? `(marklessToken??${missingWidgetInstance(h)})` : token
	}+${h}).replace(/\\W+/g,'-')`;
	// The roster says `true`, or the id the author gave the element; no entry means no element.
	const filed =
		shared && input.boundRead
			? input.boundRead(elementBoundKeySource('marklessToken', h))
			: undefined;
	const bound =
		filed &&
		`${input.sharedOnly ? '' : `!${h}.startsWith('shared:')||`}${input.armBoundRead ? `(${input.armBoundRead(h)}??${filed})` : filed}`;
	// Only an IDREF position can be omitted. The element that CARRIES the id mints
	// unconditionally: it renders only when its own part renders, and an omission
	// there would write `id="undefined"` instead of nothing.
	if (!shared && !input.lists)
		return `if(marklessResidue.kind==='element-handle-id'){return ${
			input.ownIdRead ? `${input.ownIdRead('marklessResidue.handleGraphNodeId')}||` : ''
		}${minted.replaceAll(h, 'marklessResidue.handleGraphNodeId')};}`;
	const id = `const marklessElementId=(${h},marklessIdref)=>{${shared ? `const marklessToken=${token};` : ''}${
		bound ? `const marklessBound=${bound};if(marklessIdref&&!marklessBound)return;` : ''
	}return ${input.ownIdRead ? `${input.ownIdRead(h)}||` : ''}${
		bound ? `(marklessBound?.at?marklessBound:${minted})` : minted
	};};`;
	const single = `if(marklessResidue.kind==='element-handle-id')return marklessElementId(marklessResidue.handleGraphNodeId,marklessResidue.idref);`;
	if (!input.lists) return id + single;
	// A list is a referencing side by construction, so every entry is omitted on
	// the same terms; an attribute naming nothing at all is absent rather than
	// empty, which is what the single form already does.
	return `${id}${single}if(marklessResidue.kind==='element-handle-id-list')return marklessResidue.handleGraphNodeIds.map(h=>marklessElementId(h,true)).filter(Boolean).join(' ')||undefined;`;
}

/** The author's id of each element one chunk set gives a handle's id. */
export function elementOwnIds(chunks: RenderChunks): ReadonlyMap<string, ElementOwnId> {
	const ids = new Map<string, ElementOwnId>();
	const add = (residue: SemanticMarkupResidue) => {
		if (residue.kind === 'element-handle-id' && residue.ownId && !ids.has(residue.handleGraphNodeId))
			ids.set(residue.handleGraphNodeId, residue.ownId);
	};
	for (const chunk of chunks)
		for (const slot of chunk.slots) {
			if ('residue' in slot) add(slot.residue);
			if (slot.kind === 'dynamic-host')
				for (const attribute of slot.attributeSlots) add(attribute.residue);
		}
	return ids;
}

/**
 * Reading the author's id of a component's own handle, or nothing for any other.
 * A shared() handle's own id comes from the roster on both sides: a part whose
 * id the roster never heard of must not carry one its label does not name.
 */
export function ownIdReadSource(
	ids: ReadonlyMap<string, ElementOwnId>,
	/** Every handle the reader is asked for. */
	handles: ReadonlyArray<string>,
	read: (graphNodeId: string, path: ReadonlyArray<string>) => string,
): { readonly ownIdRead?: (handleExpression: string) => string } {
	const local = [...ids].filter(([handleId]) => !handleId.startsWith('shared:'));
	if (local.length === 0) return {};
	const source = (id: ElementOwnId) =>
		'value' in id ? JSON.stringify(id.value) : read(id.graphNodeId, id.path);
	if (handles.length === 1) return { ownIdRead: () => source(local[0]![1]) };
	return {
		ownIdRead: (handle) =>
			`(${local
				.map(
					([handleId, id]) =>
						`${handle}===${JSON.stringify(handleId)}?${source(id)}:`,
				)
				.join('')}'')`,
	};
}

/** Whether a chunk set writes any IDREF list, so its reader needs the branch. */
export function hasElementHandleIdList(chunks: RenderChunks): boolean {
	const isList = (residue: SemanticMarkupResidue) => residue.kind === 'element-handle-id-list';
	return chunks.some((chunk) =>
		chunk.slots.some(
			(slot) =>
				('residue' in slot && isList(slot.residue)) ||
				(slot.kind === 'dynamic-host' &&
					slot.attributeSlots.some((attribute) => isList(attribute.residue))),
		),
	);
}

/**
 * Which rendered widget a MINTING handle belongs to, asked of its own family.
 *
 * One element routinely carries handles declared by two different widget
 * families now, so a single "the widget instance I am inside" token cannot
 * answer for both. A handle's graph node id is `<definitionId>/element:<name>`,
 * so the family is read off the handle itself and the per-definition token is
 * asked for first; the plain token answers a page that files only one.
 */
export function widgetInstanceReadSource(
	get: (keyExpression: string) => string,
): (handleExpression: string) => string {
	const plain = JSON.stringify(MARKLESS_WIDGET_INSTANCE_KEY);
	// The LAST slash: a definition id carries its module's path, so cutting at the
	// first one names a directory, and every family under it collapses to one key.
	return (handle) =>
		`(${get(`${plain}+'|'+${handle}.slice(0,${handle}.lastIndexOf('/'))`)}??${get(plain)})`;
}

// A part rendered outside every widget root has no token; refusing loudly is
// the only alternative to minting a name a second widget would mint too.
const missingWidgetInstance = (handle: string) =>
	`(()=>{throw new Error('MARKLESS_ELEMENT_HANDLE_WIDGET_INSTANCE_MISSING: '+${handle})})()`;

/** Whether any of these handles is declared by a shared() factory. */
export function hasSharedElementHandle(handles: ReadonlyArray<string>): boolean {
	return handles.some((handle) => handle.startsWith('shared:'));
}

type SharedInstanceMember = {
	readonly name: string;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
};

type SharedInstanceRebuild = {
	readonly localName: string;
	readonly members: ReadonlyArray<SharedInstanceMember>;
};

/**
 * A component's shared-instance local (`const checkbox = checkboxState()`) is
 * not a graph binding: it names a factory whose returned properties each stand
 * for one graph node. A composite residue over that local (`checkbox.checked
 * === true`) can only run once the local is rebuilt from those nodes, so every
 * reader takes the members from this one description.
 *
 * Only the cells the text names: a member is read out of the state map by its
 * own node, never through a sibling member, so the reachable set is the reads
 * themselves.
 */
function sharedInstanceReads(
	semanticGraph: PublicRenderModuleInput['semanticGraph'],
	componentName: string | undefined,
	text: string,
	bound: ReadonlySet<string>,
): ReadonlyArray<SharedInstanceRebuild> {
	const rebuilds: SharedInstanceRebuild[] = [];
	const declared = new Set<string>();
	for (const instance of semanticGraph.sharedInstances ?? []) {
		if (declared.has(instance.localName) || bound.has(instance.localName)) continue;
		// Only the locals this component's body actually declares: a sibling
		// component's same-named instance would rebuild the wrong widget's members
		// under that name, and the emitted scope would read them.
		if (!sharedInstanceVisibleFrom(instance, componentName)) continue;
		if (!mentionsName(text, instance.localName)) continue;

		const definition = semanticGraph.sharedDefinitions.find(
			(candidate) => candidate.id === instance.definitionId,
		);
		const reads = instanceMemberReads(text, instance.localName);
		const members = (definition?.returnProperties ?? []).flatMap((property) =>
			property.kind === 'graph' && (reads === null || reads.has(property.name))
				? [{ name: property.name, graphNodeId: property.graphNodeId, path: property.path }]
				: [],
		);
		if (members.length === 0) continue;

		declared.add(instance.localName);
		rebuilds.push({ localName: instance.localName, members });
	}
	return rebuilds;
}

export function sharedInstancePreludeLines(
	semanticGraph: PublicRenderModuleInput['semanticGraph'],
	componentName: string | undefined,
	text: string,
	bound: ReadonlySet<string>,
	readSource: (graphNodeId: string, path: ReadonlyArray<string>) => string,
): string[] {
	return [
		...sharedInstanceReads(semanticGraph, componentName, text, bound).map(
			(rebuild) =>
				`const ${rebuild.localName} = {${rebuild.members
					.map(
						(member) =>
							`${JSON.stringify(member.name)}: ${readSource(member.graphNodeId, member.path)}`,
					)
					.join(', ')}};`,
		),
		...sharedPathNames(semanticGraph, componentName, text, bound).map(
			(read) => `const ${read.name} = ${readSource(read.graphNodeId, read.path)};`,
		),
	];
}

/** The shared names `text` reads, declared for a render body: an instance reads its members when asked, so it shows a value set after it. */
export function sharedInstanceBodyLines(
	semanticGraph: PublicRenderModuleInput['semanticGraph'],
	componentName: string,
	text: string,
	readSource: (graphNodeId: string, path: ReadonlyArray<string>) => string,
): ReadonlyArray<{ readonly name: string; readonly line: string; readonly graphNodeId?: string }> {
	const none: ReadonlySet<string> = new Set();
	return [
		...sharedInstanceReads(semanticGraph, componentName, text, none).map(({ localName, members }) => ({
			name: localName,
			line: `const ${localName} = {${members
				.map(
					({ name, graphNodeId, path }) =>
						`get ${JSON.stringify(name)}() { return ${readSource(graphNodeId, path)}; }`,
				)
				.join(', ')}};`,
		})),
		...sharedPathNames(semanticGraph, componentName, text, none).map(({ name, graphNodeId, path }) => ({
			name,
			graphNodeId,
			line: `const ${name} = ${readSource(graphNodeId, path)};`,
		})),
	];
}

/** The body names this text reads that stand for a path in a shared instance (`const won = trophies.won`). */
function sharedPathNames(
	semanticGraph: PublicRenderModuleInput['semanticGraph'],
	componentName: string | undefined,
	text: string,
	bound: ReadonlySet<string>,
): ReadonlyArray<SharedInstanceMember> {
	return semanticGraph.aliases.flatMap((alias) => {
		if (
			!alias.componentName ||
			alias.componentName !== componentName ||
			alias.sharedDefinitionId !== undefined ||
			bound.has(alias.name) ||
			!mentionsName(text, alias.name)
		)
			return [];
		const read = resolveSharedInstanceGraphPath(alias.target, semanticGraph, componentName);
		return read ? [{ name: alias.name, graphNodeId: read.binding.id, path: read.path }] : [];
	});
}

/**
 * The graph nodes this text reads through a shared instance local. A composite
 * residue names no node the render data can see, so without these the server
 * derived nothing for it and the rebuilt local read undefined.
 */
export function sharedInstanceReadGraphNodeIds(
	semanticGraph: PublicRenderModuleInput['semanticGraph'],
	componentName: string | undefined,
	text: string,
): ReadonlyArray<string> {
	return [
		...sharedInstanceReads(semanticGraph, componentName, text, new Set()).flatMap(
			(rebuild) => rebuild.members,
		),
		...sharedPathNames(semanticGraph, componentName, text, new Set()),
	].map((member) => member.graphNodeId);
}

/**
 * The value a row name binds to in a reader whose context is `context`.
 *
 * A row's context is its own row; a row nested in another's carries the
 * enclosing row as `repeatOuter`, so a name declared by an enclosing `@for` is
 * looked up by the repeat that declared it, innermost first. A name no nested
 * row can read keeps the plain innermost read.
 */
export function repeatLocalSource(
	repeats: KeyedRepeats,
	binding: Pick<RowNameBinding, 'name' | 'field' | 'path' | 'paths'>,
	context: string,
): string {
	const declaring = repeats.filter((repeat) =>
		declaresRowName(repeat, binding.name, binding.field),
	);
	const encloses = declaring.some((repeat) =>
		repeats.some((candidate) => candidate.enclosingRepeatId === repeat.id),
	);
	if (!encloses) return rowValueRead(binding, context);
	const ids = JSON.stringify(declaring.map((repeat) => repeat.id));
	return `((r)=>{for(;r;r=r.repeatOuter)if(r.repeatId===undefined||${ids}.includes(r.repeatId))return ${rowValueRead(binding, 'r')};return ${rowValueRead(binding, context)};})(${context})`;
}

// A name two loops destructure to different places reads the place its own row's loop gave it.
function rowValueRead(
	binding: Pick<RowNameBinding, 'field' | 'path' | 'paths'>,
	row: string,
): string {
	const read = `${row}.${binding.field}${itemPathAccess(binding.path ?? [])}`;
	if (!binding.paths) return read;
	return `(${binding.paths.reduceRight(
		(rest, { repeatId, path }) =>
			`${row}.repeatId===${JSON.stringify(repeatId)}?${row}.${binding.field}${itemPathAccess(path)}:${rest}`,
		read,
	)})`;
}

function declaresRowName(
	repeat: KeyedRepeats[number],
	name: string,
	field: RowNameBinding['field'],
): boolean {
	if (field === 'repeatIndex') return repeat.indexName === name;
	return (
		repeat.itemName === name || (repeat.itemAliases ?? []).some((alias) => alias.name === name)
	);
}

// A destructured loop name reads its value off the row item at the path it binds.
function itemPathAccess(path: ReadonlyArray<string>): string {
	return path.map((key) => `?.[${JSON.stringify(key)}]`).join('');
}

type KeyedRepeats = PublicRenderModuleInput['semanticGraph']['keyedRepeats'];

/** One name a component's own `@for` loops bind. */
export type RowNameBinding = {
	readonly name: string;
	readonly field: 'repeatItem' | 'repeatIndex';
	/** Set for a name a destructured loop binds: where on the row item its value sits. */
	readonly path?: ReadonlyArray<string>;
	/** Set when loops bind the name at different places on their items: each loop's place. */
	readonly paths?: ReadonlyArray<{
		readonly repeatId: string;
		readonly path: ReadonlyArray<string>;
	}>;
	/** The component also binds this name outside its loops; a read outside every declaring row means that binding. */
	readonly shadowsOuter: boolean;
};

/** The `@for` loops written in one component's own markup: the only loops whose bindings its expressions can see. */
export function componentKeyedRepeats(
	input: PublicRenderModuleInput,
	componentName: string,
): KeyedRepeats {
	const ids = new Set(
		input.renderData.chunks.flatMap((chunk) =>
			chunk.componentName === componentName
				? chunk.slots.flatMap((slot) => (slot.kind === 'repeat' ? [slot.repeatId] : []))
				: [],
		),
	);
	return input.semanticGraph.keyedRepeats.filter((repeat) => ids.has(repeat.id));
}

export function componentRowNames(
	input: PublicRenderModuleInput,
	componentName: string,
	repeats: KeyedRepeats = componentKeyedRepeats(input, componentName),
): ReadonlyArray<RowNameBinding> {
	const fields = new Map<string, RowNameBinding['field']>();
	const places = new Map<string, Array<{ repeatId: string; path: ReadonlyArray<string> }>>();
	const place = (name: string, repeatId: string, path: ReadonlyArray<string>) => {
		fields.set(name, 'repeatItem');
		places.set(name, [...(places.get(name) ?? []), { repeatId, path }]);
	};
	for (const repeat of repeats) {
		place(repeat.itemName, repeat.id, []);
		for (const alias of repeat.itemAliases ?? []) place(alias.name, repeat.id, alias.path);
	}
	for (const repeat of repeats)
		if (repeat.indexName && !fields.has(repeat.indexName))
			fields.set(repeat.indexName, 'repeatIndex');
	if (fields.size === 0) return [];
	const outer = componentBodyLookup(input, componentName);
	return [...fields].map(([name, field]) => {
		const at = places.get(name) ?? [];
		const [first] = at;
		const shared = at.every(({ path }) => path.join('.') === first?.path.join('.'));
		return {
			name,
			field,
			shadowsOuter: outer(name),
			...(first?.path.length ? { path: first.path } : {}),
			...(shared ? {} : { paths: at }),
		};
	});
}

// Whether a name resolves to a binding from the component body's own scope, which every loop scope nests inside.
function componentBodyLookup(
	input: PublicRenderModuleInput,
	componentName: string,
): (name: string) => boolean {
	const component = componentAstsForResidueReaders(input.source.source, input.source.filename).get(
		componentName,
	);
	const semantics = moduleSemantics(input.source.source, input.source.filename);
	const functionScope = semantics.scopes.find(
		(scope) => scope.kind === 'function' && scope.node.start === component?.start,
	);
	if (!functionScope) return () => false;
	const bodyStart = component?.body?.start;
	const from =
		semantics.scopes.find(
			(scope) => scope.parent?.id === functionScope.id && scope.node.start === bodyStart,
		) ?? functionScope;
	return (name) => from.lookup(name) !== null;
}

/**
 * The value of a row name that also has an outer binding: the row's inside a row
 * of a loop that declares it, which the context's row chain says, and
 * `outerSource` everywhere else. The walk variable is a compiler name, so an
 * authored name in `outerSource` cannot be shadowed by it.
 */
export function shadowedRowNameSource(
	repeats: KeyedRepeats,
	binding: RowNameBinding,
	context: string,
	outerSource: string,
): string {
	const ids = JSON.stringify(
		repeats
			.filter((repeat) => declaresRowName(repeat, binding.name, binding.field))
			.map((repeat) => repeat.id),
	);
	return `((marklessRow)=>{for(;marklessRow;marklessRow=marklessRow.repeatOuter)if(marklessRow.repeatId===undefined?marklessRow.repeatItem!==undefined:${ids}.includes(marklessRow.repeatId))return ${rowValueRead(binding, 'marklessRow')};return ${outerSource};})(${context})`;
}

const CONTEXT = 'marklessResidueContext';

// A props local that is, or holds, a callback prop this component tests; none for any other.
function testedProps(
	input: PublicRenderModuleInput,
	componentName: string,
	componentAst: FunctionNode | undefined,
	localName: string,
): string | undefined {
	const tests = input.semanticGraph.callbackTests?.[componentName];
	const props = propsWithGivenCallbacks('marklessProps', tests);
	if (!props) return undefined;
	const read = (value: string) =>
		`((marklessProps)=>(${value}))(${CONTEXT}.read(${JSON.stringify(PROTOCOL_PROPS_GRAPH_NODE_ID)}))`;
	if (componentAst?.params[0]?.type === 'Identifier') return read(props);
	const path = resolveGraphPath(
		localName,
		graphBindingMap(input.semanticGraph, null, componentName),
		semanticAliasMap(input.semanticGraph, null, componentName),
	)?.path;
	return path?.length === 1 && tests!.includes(path[0]!) ? read(`(${props})[${JSON.stringify(path[0])}]`) : undefined;
}

const initializerResidueCache = new WeakMap<
	PublicRenderModuleInput,
	Map<string, Record<string, string>>
>();

export function componentInitializerResidues(
	input: PublicRenderModuleInput,
	componentName: string,
): Record<string, string> {
	let cache = initializerResidueCache.get(input);
	if (!cache) initializerResidueCache.set(input, (cache = new Map()));
	const held = cache.get(componentName);
	if (held) return held;
	const ast = componentAstsForResidueReaders(input.source.source, input.source.filename).get(
		componentName,
	);
	const readDependencies = createResidueDependencyReader();
	const residues = Object.fromEntries(
		input.symbolResolver.symbols.flatMap((symbol) => {
			if (symbol.kind !== 'state-initializer') return [];
			const binding = input.semanticGraph.graphBindings.find(
				(binding) =>
					binding.id === symbol.graphNodeId &&
					binding.name === symbol.name &&
					binding.initializerSource === symbol.source &&
					binding.componentName === componentName,
			);
			if (!binding) return [];
			return componentResidueLocals(
				input,
				componentName,
				ast,
				[symbol.source],
				readDependencies,
			).declarations.length
				? [[symbol.id, symbol.source]]
				: [];
		}),
	);
	cache.set(componentName, residues);
	return residues;
}

type ResidueScript = { readonly names: ReadonlyArray<string>; readonly source: string };

const bodyScriptCache = new WeakMap<
	PublicRenderModuleInput,
	Map<string, ReadonlyArray<ResidueScript>>
>();

function componentBodyScripts(
	input: PublicRenderModuleInput,
	componentName: string,
	body: ReadonlyArray<Node>,
	isPlain: (name: string) => boolean,
): ReadonlyArray<ResidueScript> {
	let cache = bodyScriptCache.get(input);
	if (!cache) bodyScriptCache.set(input, (cache = new Map()));
	let scripts = cache.get(componentName);
	if (scripts) return scripts;
	const linked = new Set(
		input.semanticGraph.aliases.flatMap((alias) =>
			alias.componentName === componentName ? [alias.name] : [],
		),
	);
	const semantics = moduleSemantics(input.source.source, input.source.filename);
	scripts = bodyScripts(body, semantics).flatMap((script) => {
		const names = script.declares.map(({ name }) => name);
		if (!names.every((name) => isPlain(name) && !linked.has(name))) return [];
		const source = bodyScriptSource(script, (statement) =>
			nodeSourceWithBuildResults(
				statement,
				input.source.source,
				input.semanticGraph.buildResultCalls,
			),
		);
		return [{ names, source }];
	});
	cache.set(componentName, scripts);
	return scripts;
}

/** The same values, each after the ones it reads: a value can read a script and a script can read a value. */
function readersLast<Value extends { readonly name: string; readonly source: string }>(
	values: ReadonlyArray<Value>,
	readDependencies: ReturnType<typeof createResidueDependencyReader>,
): Value[] {
	const placed = new Set<Value>();
	const sorted: Value[] = [];
	const place = (value: Value) => {
		if (placed.has(value)) return;
		placed.add(value);
		const dependencies = readDependencies(value.source, 'expression');
		for (const other of values) if (residueReferences(dependencies, other.name)) place(other);
		sorted.push(value);
	};
	values.forEach(place);
	return sorted;
}

function componentResidueLocals(
	input: PublicRenderModuleInput,
	componentName: string,
	componentAst: FunctionNode | undefined,
	sources: ReadonlyArray<string>,
	readDependencies: ReturnType<typeof createResidueDependencyReader>,
) {
	const dependencies = sources.map((source) => readDependencies(source, 'expression'));
	const reads = (name: string) => dependencies.some((entry) => residueReferences(entry, name));
	const graphNames = new Set(
		input.semanticGraph.graphBindings
			.filter((binding) => binding.componentName === componentName || !binding.componentName)
			.map((binding) => binding.name),
	);
	const sharedNames = new Set(
		input.semanticGraph.sharedInstances
			?.filter((instance) => sharedInstanceVisibleFrom(instance, componentName))
			.map((instance) => instance.localName),
	);
	const body = (componentAst && codeBlockOf(componentAst)?.body) ?? [];
	const semantics = moduleSemantics(input.source.source, input.source.filename);
	const isReassigned = (pattern: Node) =>
		patternIdentifiers(pattern).some((local) =>
			semantics.bindings
				.find(({ declarations }) => declarations.some((id) => id.start === local.start))
				?.references.some((reference) => reference.isWrite),
		);
	const scripts = componentBodyScripts(input, componentName, body, (name) => !graphNames.has(name) && !sharedNames.has(name));
	const scripted = new Set(scripts.flatMap(({ names }) => names));
	const fromScripts = scripts.flatMap(({ names, source }, index) => [
		{ name: `marklessScript${index}`, source },
		...names.map((name) => ({ name, source: `marklessScript${index}.${name}` })),
	]);
	const authored = (node: Node) =>
		nodeSourceWithBuildResults(node, input.source.source, input.semanticGraph.buildResultCalls);
	// Declared first: a `var` can be read above its own line.
	const valueless = new Set<string>();
	const declared = body.flatMap(
		(statement) => {
			if (statement.type === 'FunctionDeclaration') {
				const name = getIdentifierName(statement.id);
				return name && !graphNames.has(name) && !sharedNames.has(name)
					? [
							{
								name,
								source: `(${nodeSourceWithBuildResults(statement, input.source.source, input.semanticGraph.buildResultCalls)})`,
							},
						]
					: [];
			}
			if (statement.type !== 'VariableDeclaration') return [];
			return statement.declarations.flatMap(({ id, init }) => {
				const isChanged = statement.kind !== 'const' && isReassigned(id);
				// Its statements cannot run here: the first value stands in, and the build has warned of it.
				if ((isChanged || !init) && id.type === 'Identifier') {
					if (scripted.has(id.name) || graphNames.has(id.name) || sharedNames.has(id.name)) return [];
					if (init) return [{ name: id.name, source: authored(init) }];
					valueless.add(id.name);
					return [];
				}
				if (!init || isChanged) return [];
				const name = getIdentifierName(id);
				if (name)
					return !graphNames.has(name) && !sharedNames.has(name)
						? [{ name, source: authored(init) }]
						: [];
				const names = patternIdentifiers(id).map((local) => local.name);
				const shared = names.flatMap((local) => {
					const alias = input.semanticGraph.aliases.find(
						(candidate) =>
							candidate.name === local &&
							candidate.componentName === componentName &&
							sharedNames.has(splitStaticGraphPath(candidate.target)[0] ?? ''),
					);
					return alias ? [{ name: alias.name, source: alias.target }] : [];
				});
				if (shared.length > 0) return shared;
				// One value holds every name of the pattern, so its initializer runs once.
				const parts = `marklessParts${id.start}`;
				return [
					{ name: parts, source: `((${authored(id)})=>({${names.join(',')}}))(${authored(init)})` },
					...names
						.filter((local) => !graphNames.has(local))
						.map((local) => ({ name: local, source: `${parts}.${local}` })),
				];
			});
		},
	);
	const candidates = [
		...[...valueless]
			.filter((name) => !declared.some((local) => local.name === name))
			.map((name) => ({ name, source: 'undefined' })),
		...declared.filter(({ name }) => !scripted.has(name)),
		...fromScripts,
	];
	const needed = new Set<string>();
	let changed = true;
	while (changed) {
		changed = false;
		for (const declaration of candidates) {
			if (needed.has(declaration.name) || !reads(declaration.name)) continue;
			needed.add(declaration.name);
			dependencies.push(readDependencies(declaration.source, 'expression'));
			changed = true;
		}
	}
	const inOrder = candidates.filter((declaration) => needed.has(declaration.name));
	const declarations = fromScripts.some(({ name }) => needed.has(name))
		? readersLast(inOrder, readDependencies)
		: inOrder;
	return {
		declarations,
		reads,
		text: [...sources, ...declarations.map((declaration) => declaration.source)].join('\n'),
		boundNames: new Set([
			...graphNames,
			...sharedNames,
			...componentPropNames(componentAst),
			...candidates.map((declaration) => declaration.name),
		]),
	};
}

// Expressions the browser never shows that read a server-only prop, directly or through a body `const`: it has no such prop.
function unshownServerOnlyResidues(
	input: PublicRenderModuleInput,
	componentName: string,
	componentAst: FunctionNode | undefined,
	sources: ReadonlyArray<string>,
	shown: ClientResidueScope,
	readDependencies: ReturnType<typeof createResidueDependencyReader>,
): ReadonlySet<string> {
	const propNames = new Set(
		(input.semanticGraph.serverOnlyProps ?? []).flatMap((prop) =>
			prop.componentName === componentName ? [prop.propName] : [],
		),
	);
	if (propNames.size === 0) return new Set();
	const names = new Set(
		input.semanticGraph.componentPropBindings.flatMap((declaration) =>
			declaration.componentName === componentName &&
			declaration.propPath.length === 1 &&
			propNames.has(declaration.propPath[0]!)
				? [declaration.localName]
				: [],
		),
	);
	if (names.size === 0) return new Set();
	const kept = new Set(clientResidueSources(input, componentName, shown));
	return new Set(
		sources.filter(
			(source) =>
				!kept.has(source) &&
				residueReadsAny(input, componentName, componentAst, source, names, readDependencies),
		),
	);
}

/** Whether one of a component's authored expressions reads any of `names`, itself or through a body `const`. */
export function residueReadsAny(
	input: PublicRenderModuleInput,
	componentName: string,
	componentAst: FunctionNode | undefined,
	source: string,
	names: ReadonlySet<string>,
	readDependencies: ReturnType<typeof createResidueDependencyReader>,
): boolean {
	const readsName = (text: string) => {
		const dependencies = readDependencies(text, 'expression');
		return !dependencies.analysisFailed && [...names].some((name) => dependencies.names.has(name));
	};
	return (
		readsName(source) ||
		componentResidueLocals(
			input,
			componentName,
			componentAst,
			[source],
			readDependencies,
		).declarations.some((local) => readsName(local.source))
	);
}

// The client reader is the same compiled switch the server module emits; only
// its prelude differs, because the browser has no render body to stand in for
// component scope and must bind each referenced name from the evaluated graph.
export function emitClientResidueReader(
	input: PublicRenderModuleInput,
	componentName: string,
	rootComponentName: string | undefined,
	componentAst: FunctionNode | undefined,
	scope?: ClientResidueScope,
	// What the browser shows; the rest it draws only around a @try it settles, and drops.
	shown?: ClientResidueScope,
): string | null {
	const componentChunks = input.renderData.chunks.filter(
		(chunk) => chunk.componentName === componentName,
	);
	const sources = clientResidueSources(input, componentName, scope);
	const handles = elementHandleIdSources(componentChunks);
	if (sources.length === 0 && handles.length === 0) return null;
	const literals = constantPropLiterals(input, componentName);
	const readDependencies = createResidueDependencyReader();
	const serverOnly = shown
		? unshownServerOnlyResidues(
				input,
				componentName,
				componentAst,
				sources.filter((source) => !literals.has(source)),
				shown,
				readDependencies,
			)
		: new Set<string>();
	const evaluatedSources = sources.filter(
		(source) => !literals.has(source) && !serverOnly.has(source),
	);
	const {
		declarations: locals,
		text,
		reads,
	} = componentResidueLocals(
		input,
		componentName,
		componentAst,
		evaluatedSources,
		readDependencies,
	);
	const bound = new Set<string>();
	const lines: string[] = [];
	const repeats = componentKeyedRepeats(input, componentName);
	const rowNames = componentRowNames(input, componentName, repeats);
	for (const binding of rowNames) {
		if (binding.shadowsOuter || !reads(binding.name)) continue;
		bound.add(binding.name);
		lines.push(`const ${binding.name}=${repeatLocalSource(repeats, binding, CONTEXT)};`);
	}
	const shadowing = rowNames.filter((binding) => binding.shadowsOuter);
	// A name a loop shares with an outer binding is a parameter around each reading expression, so the argument still sees the outer one.
	const rowScoped = (source: string, body: string) => {
		const dependencies = readDependencies(source, 'expression');
		const read = shadowing.filter((binding) => residueReferences(dependencies, binding.name));
		if (read.length === 0) return body;
		return `((${read.map((binding) => binding.name).join(',')})=>(${body}))(${read
			.map((binding) => shadowedRowNameSource(repeats, binding, CONTEXT, binding.name))
			.join(',')})`;
	};
	for (const errorName of componentCatchErrorNames(input.semanticGraph, componentName)) {
		if (!reads(errorName) || bound.has(errorName)) continue;
		bound.add(errorName);
		lines.push(`const ${errorName}=${CONTEXT}.asyncError;`);
	}
	for (const binding of input.semanticGraph.graphBindings) {
		const owned =
			binding.componentName === componentName ||
			(!binding.componentName && componentName === rootComponentName);
		if (!owned || bound.has(binding.name) || !reads(binding.name)) continue;
		bound.add(binding.name);
		const given = binding.kind === 'prop' ? testedProps(input, componentName, componentAst, binding.name) : undefined;
		lines.push(`const ${binding.name}=${given ?? `${CONTEXT}.read(${JSON.stringify(binding.id)})`};`);
	}
	const rest = componentAst?.params[0]?.type === 'ObjectPattern' ? propsRestSignature(componentAst) : undefined;
	for (const propName of componentPropNames(componentAst)) {
		if (bound.has(propName) || !reads(propName)) continue;
		bound.add(propName);
		if (propName === rest?.restName) {
			const taken = [...rest.destructuredNames].map((name, at) => `${JSON.stringify(name)}:_${String(at)},`);
			lines.push(`const ${propName}=(({${taken.join('')}...rest})=>rest)(${CONTEXT}.read("prop:props")??{});`);
			continue;
		}
		const given = testedProps(input, componentName, componentAst, propName);
		lines.push(`const ${propName}=${given ?? `${CONTEXT}.read(${JSON.stringify(`prop:${propName}`)})`};`);
	}
	lines.push(
		...sharedInstancePreludeLines(
			input.semanticGraph,
			componentName,
			text,
			new Set([...bound, ...locals.map((local) => local.name)]),
			(graphNodeId, path) =>
				`${CONTEXT}.read(${JSON.stringify(graphNodeId)}, ${JSON.stringify(path)})`,
		),
	);
	if (locals.length > 0) {
		lines.push(`let marklessLocalValues=marklessLocalCache.get(${CONTEXT}.read);`);
		lines.push(
			`if(!marklessLocalValues){marklessLocalValues=new Map();marklessLocalCache.set(${CONTEXT}.read,marklessLocalValues);}`,
		);
	}
	// The browser has no render body, so only a test the graph answers on its own
	// can decide an arm here; any other keeps the roster's answer.
	const armBoundRead = armBoundHandleReadSource(
		armBoundIdrefHandles(componentChunks, input.renderData.branches).flatMap((entry) => {
			const branch = input.renderData.branches.find(
				(candidate) => candidate.branchSiteId === entry.branchSiteId,
			);
			const testRead = branch?.testReads.length === 1 ? branch.testReads[0] : undefined;
			return branch && testRead
				? [
						{
							...entry,
							armSource: branchArmIndexSource(
								branch,
								`${CONTEXT}.read(${JSON.stringify(testRead.graphNodeId)},${JSON.stringify(testRead.path)})`,
							),
						},
					]
				: [];
		}),
	);
	const mintCase =
		handles.length > 0
			? elementHandleIdReadCase({
					idPrefixSource: `(${CONTEXT}.idPrefix??'')`,
					idScopeSource: `(${CONTEXT}.elementIdScope??'')`,
					widgetInstanceRead: hasSharedElementHandle(handles)
						? widgetInstanceReadSource((key) => `${CONTEXT}.read(${key})`)
						: null,
					sharedOnly: handles.every((handle) => handle.startsWith('shared:')),
					boundRead: (key) => `${CONTEXT}.read(${key})`,
					...ownIdReadSource(
						elementOwnIds(componentChunks),
						handles,
						(graphNodeId, path) =>
							`${CONTEXT}.read(${JSON.stringify(graphNodeId)},${JSON.stringify(path)})`,
					),
					...(armBoundRead ? { armBoundRead } : {}),
					...(hasElementHandleIdList(componentChunks) ? { lists: true } : {}),
				})
			: '';
	return [
		...(locals.length ? ['(()=>{const marklessLocalCache=new WeakMap();return '] : []),
		`(marklessResidue,${CONTEXT})=>{`,
		mintCase,
		lines.join(''),
		`switch(marklessResidue.source){`,
		authoredResidueReadCases(
			evaluatedSources,
			undefined,
			// A render with no defer registry has already resolved its counts, so the
			// thunk is due now; a placeholder reaching that reader is a bug, not a value.
			deferredRosterCountCases(
				input,
				componentName,
				`(${CONTEXT}.deferCount??((marklessThunk)=>marklessThunk((marklessHeld)=>{if(typeof marklessHeld!=='number')throw new Error('MARKLESS_ROSTER_COUNT_UNRESOLVED');return marklessHeld;})))`,
			),
			rowScoped,
		)
			.map((entry, index) => {
				const needed = componentResidueLocals(
					input,
					componentName,
					componentAst,
					[evaluatedSources[index]!],
					readDependencies,
				).declarations;
				if (!needed.length) return entry;
				const declarations = needed
					.map(
						(local) =>
							`const ${local.name}=marklessLocalValues.has(${JSON.stringify(local.name)})?marklessLocalValues.get(${JSON.stringify(local.name)}):marklessLocalValues.set(${JSON.stringify(local.name)},(${local.source})).get(${JSON.stringify(local.name)});`,
					)
					.join('');
				return entry.replace(':return ', `:{${declarations}return `) + '}';
			})
			.join(''),
		[...serverOnly].map((source) => `case ${JSON.stringify(source)}:return undefined;`).join(''),
		sources
			.flatMap((source) => {
				const literal = literals.get(source);
				return literal === undefined
					? []
					: [`case ${JSON.stringify(source)}:return (${literal});`];
			})
			.join(''),
		`default:throw new Error('MARKLESS_PRERENDER_RESIDUE_MISSING: '+marklessResidue.source);}}`,
		...(locals.length ? [';})()'] : []),
	].join('');
}

// Module-scope names an authored expression may call (imported helpers, module
// constants). Only the reachable set ships, so a module whose residues touch
// nothing at module scope adds no bytes to the client render-data module.
export function emitClientResidueReaderPrelude(
	input: PublicRenderModuleInput,
	componentNames: ReadonlyArray<string>,
	scope?: ClientResidueScope,
): {
	readonly imports: ReadonlyArray<{ readonly source: string; readonly line: string }>;
	readonly declarations: ReadonlyArray<string>;
} {
	const componentAsts = componentAstsForResidueReaders(
		input.source.source,
		input.source.filename,
	);
	const readDependencies = createResidueDependencyReader();
	const componentReads = componentNames.map((componentName) => {
		const literals = constantPropLiterals(input, componentName);
		const sources = clientResidueSources(input, componentName, scope).filter(
			(source) => !literals.has(source),
		);
		const locals = componentResidueLocals(
			input,
			componentName,
			componentAsts.get(componentName),
			sources,
			readDependencies,
		);
		return (name: string) => !locals.boundNames.has(name) && locals.reads(name);
	});
	const declarations = moduleScopeDeclarations(input.source.source, input.source.filename);
	const moduleImports = publicRenderValueImports(
		input.semanticGraph.moduleImports,
		input.semanticGraph.componentEdges,
	).filter((moduleImport) => moduleImport.source !== '@markless/core');
	const kept: string[] = [];
	const keptImports: Array<{ readonly source: string; readonly line: string }> = [];
	const dependencies: ReturnType<typeof readDependencies>[] = [];
	const reads = (name: string) =>
		componentReads.some((read) => read(name)) ||
		dependencies.some((entry) => residueReferences(entry, name));
	let changed = true;
	while (changed) {
		changed = false;
		for (const declaration of declarations) {
			if (kept.includes(declaration.source)) continue;
			if (!declaration.names.some((name) => reads(name))) continue;
			kept.push(declaration.source);
			dependencies.push(readDependencies(declaration.source, 'declaration'));
			changed = true;
		}
		for (const moduleImport of moduleImports) {
			const line = emitValueImport(moduleImport);
			if (keptImports.some((entry) => entry.line === line) || !reads(moduleImport.localName))
				continue;
			keptImports.push({ source: moduleImport.source, line });
			changed = true;
		}
	}
	// Kept in source order: a declaration found through a later one still has to run before it.
	return {
		imports: keptImports,
		declarations: declarations.flatMap((declaration) =>
			kept.includes(declaration.source) ? [declaration.source] : [],
		),
	};
}

export function componentAstsForResidueReaders(source: string, filename: string) {
	return sameModuleComponentMap(parseModule(source, filename));
}

/**
 * Which members of `localName` this text reads, or null when it cannot be said.
 *
 * Every mention has to be a plain `.member` read for the answer to be complete.
 * A spread, a bare mention passed on, or an indexed read can reach any member,
 * so those give up and the whole instance is rebuilt.
 */
function instanceMemberReads(text: string, localName: string): ReadonlySet<string> | null {
	const members = new Set<string>();
	for (const at of mentionsOf(text, localName)) {
		const after = /^\s*\??\.(.*)/s.exec(text.slice(at + localName.length));
		const member = after && leadingName(after[1]!);
		if (!member) return null;
		members.add(member);
	}
	return members;
}
