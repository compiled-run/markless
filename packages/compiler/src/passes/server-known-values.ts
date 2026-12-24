import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
} from '@markless/serializer';
import type { SemanticGraphArtifact } from '../artifacts.ts';
import { createSymbolSourceSemanticsReader, type SymbolSourceSemanticsReader } from './capture-semantics.ts';
import { hostReadKind } from './semantic-graph/call-reach-host-reads.ts';
import { moduleSemantics, type ModuleSemantics } from './semantic-graph/shared-ast.ts';

/** A computed behind a value, kept so its own code can be read when a verdict needs it. */
export type ServerKnownComputed = {
	readonly name: string;
	readonly functionSource: string;
	/** Where in the source the names in `functionSource` resolve from; absent when they belong to another file. */
	readonly writtenAt?: number;
	/** The local names its graph inputs start from. */
	readonly inputNames: ReadonlyArray<string>;
	readonly async?: true;
};

/**
 * Where a value comes from, when nothing the browser owns is behind it: the component's own props it reads (its callers
 * decide those) and the computeds on the way. `changes` names the browser-owned value instead; `untraced` has no name to give.
 */
export type ServerKnownValue =
	| { readonly kind: 'known'; readonly props: ReadonlyArray<string>; readonly computed: ReadonlyArray<ServerKnownComputed> }
	| { readonly kind: 'changes'; readonly name: string }
	| { readonly kind: 'untraced' };

/** Traces a graph value to props, loaded values (only when `loaded`) and nothing else; a computed with no input counts. */
export function serverKnownValue(
	graph: Pick<SemanticGraphArtifact, 'graphBindings' | 'sharedInstances'>,
	graphNodeId: string,
	path: ReadonlyArray<string>,
	loaded: boolean,
): ServerKnownValue {
	const props = new Set<string>();
	const computed = new Map<string, ServerKnownComputed>();
	const refusal = (id: string, at: ReadonlyArray<string>): Exclude<ServerKnownValue, { kind: 'known' }> | undefined => {
		if (id === PROTOCOL_PROPS_GRAPH_NODE_ID || id.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)) {
			const prop = id === PROTOCOL_PROPS_GRAPH_NODE_ID ? at[0] : id.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length);
			if (prop === undefined) return { kind: 'untraced' };
			props.add(prop);
			return undefined;
		}
		if (computed.has(id)) return undefined;
		const binding = graph.graphBindings.find((candidate) => candidate.id === id);
		if (!binding) return { kind: 'untraced' };
		if (binding.kind !== 'computed' || binding.sharedDefinitionId !== undefined || binding.storage)
			return { kind: 'changes', name: bindingName(graph, binding) };
		if (!loaded && (binding.async || binding.asyncCapable)) return { kind: 'changes', name: binding.name };
		if (binding.functionSource === undefined) return { kind: 'untraced' };
		const inputs = (binding.dependencies ?? []).filter((dependency) => !dependency.armGuard);
		computed.set(id, {
			name: binding.name,
			functionSource: binding.functionSource,
			...(binding.writtenAt === undefined ? {} : { writtenAt: binding.writtenAt }),
			inputNames: [...new Set((binding.dependencies ?? []).map((dependency) => dependency.local.name))],
			...(binding.async ? { async: true as const } : {}),
		});
		for (const input of inputs) {
			const refused = refusal(input.graphNodeId, input.path);
			if (refused) return refused;
		}
		return undefined;
	};
	return refusal(graphNodeId, path) ?? { kind: 'known', props: [...props], computed: [...computed.values()] };
}

function bindingName(
	graph: Pick<SemanticGraphArtifact, 'sharedInstances'>,
	binding: SemanticGraphArtifact['graphBindings'][number],
): string {
	const shared = graph.sharedInstances.find((instance) => instance.definitionId === binding.sharedDefinitionId);
	return shared ? `${shared.definitionName}.${binding.name}` : binding.name;
}

/** The scope the code at an offset resolves its names from. */
export function scopeAt(module: ModuleSemantics, offset: number | undefined): ModuleSemantics['rootScope'] | null {
	const node = offset === undefined ? null : module.nodeAt(offset);
	return node && module.scopeOf(node);
}

/** The first name a computed's own code reads that its inputs, module code or the language do not account for. */
export function untracedRead(
	computed: ServerKnownComputed,
	module: ModuleSemantics,
	semantics: SymbolSourceSemanticsReader,
): string | undefined {
	const code = semantics.read(computed.functionSource);
	if (code.analysisFailed) return computed.name;
	const scope = scopeAt(module, computed.writtenAt);
	const moduleNames = new Set<Binding>();
	for (const name of code.freeNames) {
		if (computed.inputNames.includes(name)) continue;
		if (!scope) return name;
		const declared = scope.lookup(name);
		if (!declared) {
			if (readsHost(name, code.staticMemberKeys(name), computed.async === true)) return name;
		} else if (declared.scope !== module.rootScope) return name;
		else moduleNames.add(declared);
	}
	// The set grows while it is walked, so a name read by one helper of another is reached too.
	for (const binding of moduleNames) {
		if (binding.references.some((reference) => reference.isWrite)) return binding.name;
		if (binding.import) {
			// What a call with no input returns is neither a constant nor something the page loaded.
			if (!computed.async && computed.inputNames.length === 0) return binding.name;
			continue;
		}
		for (const reference of referencesDeclaring(module, binding)) {
			if (!reference.binding) {
				const member = memberRead(module, reference.node);
				if (readsHost(reference.name, member === null ? null : new Set([member]), computed.async === true))
					return reference.name;
			} else if (reference.binding.scope === module.rootScope) moduleNames.add(reference.binding);
		}
	}
	return undefined;
}

type Binding = ModuleSemantics['bindings'][number];

// The names read by the module statements that declare one of its names.
function referencesDeclaring(module: ModuleSemantics, binding: Binding) {
	const statements = module.program.body.filter((statement) =>
		binding.declarations.some((name) => statement.start <= name.start && name.end <= statement.end),
	);
	return module.references.filter(
		({ node, inTypePosition }) =>
			!inTypePosition && statements.some((statement) => statement.start <= node.start && node.end <= statement.end),
	);
}

// The member read on a name: `random` of `Math.random()`.
function memberRead(module: ModuleSemantics, node: ModuleSemantics['references'][number]['node']): string | null {
	const parent = module.parentOf(node);
	if (parent?.type !== 'MemberExpression' || parent.object !== node) return null;
	if (!parent.computed) return parent.property.type === 'Identifier' ? parent.property.name : null;
	return parent.property.type === 'Literal' && typeof parent.property.value === 'string' ? parent.property.value : null;
}

// An async value may reach the network and the clock as any load does; page state in the browser is the browser's.
function readsHost(name: string, members: ReadonlySet<string> | null, async: boolean): boolean {
	if (name === 'globalThis') return true;
	const kinds = members?.size
		? [...members].map((member) => hostReadKind(name, member, false))
		: [hostReadKind(name, null, false)];
	return kinds.some((kind) => kind !== null && kind !== 'console' && (!async || kind === 'page' || kind === 'code'));
}

/** How a module uses the names it imports and exports: enough to find every place a component could be rendered from. */
export type ModuleNameUses = {
	readonly imports: ReadonlyArray<{
		readonly specifier: string;
		/** The imported name, `default`, or `*` for a namespace, dynamic or other whole-module import. */
		readonly name: string;
		/** Read anywhere but as a markup tag or in an export list. */
		readonly asValue: boolean;
		readonly asTag: boolean;
	}>;
	/** `name` is null for `export *`; `from` is set when the export names another module, `local` when it names a binding here. */
	readonly exports: ReadonlyArray<{
		readonly name: string | null;
		readonly from?: { readonly specifier: string; readonly name: string };
		readonly local?: string;
	}>;
	/** Module-scope names of this module read anywhere but as a markup tag or in an export list. */
	readonly valueNames: ReadonlyArray<string>;
};

export function moduleNameUses(source: string, filename: string): ModuleNameUses {
	const module = moduleSemantics(source, filename);
	const asTag = new Set<string>();
	const asValue = new Set<string>();
	for (const reference of module.references) {
		if (reference.inTypePosition || reference.binding?.scope !== module.rootScope) continue;
		const [, parent] = [...module.ancestors(reference.node)];
		const type = parent?.type as string | undefined;
		if (type === 'JSXOpeningElement' || type === 'JSXClosingElement') asTag.add(reference.name);
		else if (type !== 'ExportSpecifier' && type !== 'ExportDefaultDeclaration') asValue.add(reference.name);
	}
	const importOf = new Map(module.imports.flatMap((entry) => (entry.local ? [[entry.local.name, entry] as const] : [])));
	return {
		imports: module.imports.flatMap((entry) => {
			if (entry.typeOnly || entry.kind === 'sideEffect' || entry.kind === 'augmentation') return [];
			const local = entry.local?.name;
			const whole = entry.kind !== 'named' || local === undefined;
			return [
				{
					specifier: entry.specifier,
					name: whole ? '*' : (entry.name ?? '*'),
					asValue: whole || asValue.has(local),
					asTag: !whole && asTag.has(local),
				},
			];
		}),
		exports: module.exports.flatMap((entry) => {
			if (entry.typeOnly) return [];
			if (entry.specifier !== null)
				return [
					{
						name: entry.kind === 'star' ? null : entry.name,
						from: { specifier: entry.specifier, name: entry.kind === 'reExport' ? (entry.fromName ?? '*') : '*' },
					},
				];
			const local = entry.local?.name;
			const imported = local === undefined ? undefined : importOf.get(local);
			return [
				imported
					? {
							name: entry.name,
							from: { specifier: imported.specifier, name: imported.kind === 'named' ? (imported.name ?? '*') : '*' },
						}
					: { name: entry.name, ...(local === undefined ? {} : { local }) },
			];
		}),
		valueNames: [...asValue],
	};
}

/** The first untraced read among computeds of one module, for a caller that holds the module's source. */
export function untracedReadIn(
	computed: ReadonlyArray<ServerKnownComputed>,
	source: string,
	filename: string,
): string | undefined {
	if (computed.length === 0) return undefined;
	const module = moduleSemantics(source, filename);
	const semantics = createSymbolSourceSemanticsReader();
	for (const entry of computed) {
		const name = untracedRead(entry, module, semantics);
		if (name !== undefined) return name;
	}
	return undefined;
}
