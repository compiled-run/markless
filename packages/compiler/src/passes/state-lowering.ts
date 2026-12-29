import type {
	LoweredRowItem,
	LoweredStateRead,
	LoweredStateWrite,
	PassedStateWrite,
	SemanticGraphAlias,
	SemanticGraphArtifact,
	SemanticGraphBinding,
	SemanticKeyedRepeat,
	SemanticLocalDeclaration,
	SemanticStateWrite,
	SemanticTemplateRead,
	SemanticWriteThrough,
	SourceSpan,
	StateLoweringArtifact,
	StateLoweringDiagnostic,
	StateLoweringInput,
} from '../artifacts.ts';
import {
	graphBindingMap,
	templateReadPath,
	resolveGraphPath,
	semanticAliasMap,
	splitStaticGraphPath,
	uniqueBy,
} from '../artifact-helpers/graph-paths.ts';
import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
} from '@markless/serializer';
import { leadingName, mentionsName, rootNamesIn } from '../artifact-helpers/names.ts';
import { sourceWithoutStringOrCommentText } from '../artifact-helpers/source-text.ts';
import { rowValueAdvice } from './row-value-advice.ts';
import { findLast, resolveSharedInstanceGraphPath } from './semantic-graph/collect-shared.ts';

export function lowerStateAccess(input: StateLoweringInput): StateLoweringArtifact {
	const reads: LoweredStateRead[] = [];
	const writes: LoweredStateWrite[] = [];
	const diagnostics: StateLoweringDiagnostic[] = [];
	const lookups: GraphLookups = new Map();

	for (const read of input.semanticGraph.templateReads) {
		if (read.computedGraphNodeId) {
			const computed = input.semanticGraph.graphBindings.find(
				(binding) => binding.id === read.computedGraphNodeId,
			);
			for (const dependency of computed?.dependencies ?? []) {
				reads.push({
					source: dependency.source,
					graphNodeId: dependency.graphNodeId,
					path: dependency.path,
				});
			}
			continue;
		}

		// The reading component scopes the instance resolver: two parts spelling
		// their instance locals alike are two reads of two different cells, and
		// module-wide resolution collapsed them onto the last-declared one.
		const lookup = scopedGraphLookup(input, lookups, null, read.componentName);
		const resolved = resolveStateGraphPath(
			input,
			templateReadPath(read),
			lookup,
			null,
			read.componentName,
		);
		if (!resolved) {
			if (
				isDynamicGraphPathSource(
					read.source,
					lookup.bindings,
					lookup.aliases,
					input.semanticGraph,
				)
			) {
				diagnostics.push(
					dynamicGraphPathReadDiagnostic(
						read.source,
						read.sourceSpan,
						input.semanticGraph.filename,
						rowLookupAdvice(read, input.semanticGraph),
					),
				);
				continue;
			}
			// A keyed row's slot is live when the row mints; the row-mint check reports the rows that do not.
			if (read.keyedRepeatId) continue;
			const diagnostic = staticTemplateReadDiagnostic(input.semanticGraph, read);
			if (diagnostic) diagnostics.push(diagnostic);
			continue;
		}

		reads.push({
			source: read.source,
			graphNodeId: resolved.binding.id,
			path: resolved.path,
		});
	}

	for (const read of input.semanticGraph.stateReads) {
		const sharedDefinitionId = read.sharedDefinitionId ?? null;
		const lookup = scopedGraphLookup(input, lookups, sharedDefinitionId, read.componentName);
		const resolved = resolveStateGraphPath(
			input,
			read.source,
			lookup,
			sharedDefinitionId,
			read.componentName,
		);
		if (!resolved) {
			if (
				isDynamicGraphPathSource(
					read.source,
					lookup.bindings,
					lookup.aliases,
					input.semanticGraph,
				)
			) {
				diagnostics.push(
					dynamicGraphPathReadDiagnostic(
						read.source,
						read.sourceSpan,
						input.semanticGraph.filename,
					),
				);
			}
			continue;
		}

		// A callback slot is a compile-time route, not graph data: it must not
		// become a read, or the handler would subscribe to a cell that has no value.
		if (readsDeclaredCallbackSlot(resolved, input.semanticGraph)) continue;

		const unknownMember = unknownSharedStateMember(resolved, input.semanticGraph);
		if (unknownMember) {
			diagnostics.push(
				unknownSharedMemberDiagnostic({
					source: read.source,
					sourceSpan: read.sourceSpan,
					member: unknownMember,
					definitionName: sharedDefinitionName(
						input.semanticGraph,
						resolved.binding.sharedDefinitionId,
					),
					filename: input.semanticGraph.filename,
				}),
			);
			continue;
		}

		if (read.followed) {
			reads.push({
				source: read.source,
				sourceSpan: read.sourceSpan,
				componentName: read.componentName,
				...read.followed,
			});
			continue;
		}

		reads.push({
			source: read.source,
			...(read.sourceSpan ? { sourceSpan: read.sourceSpan } : {}),
			...((read.bindingId ?? resolved.bindingId)
				? { bindingId: read.bindingId ?? resolved.bindingId }
				: {}),
			...((read.componentName ?? resolved.componentName)
				? { componentName: read.componentName ?? resolved.componentName }
				: {}),
			graphNodeId: resolved.binding.id,
			path: resolved.path,
		});
	}

	for (const write of input.semanticGraph.stateWrites) {
		const sharedDefinitionId = write.sharedDefinitionId ?? null;
		const lookup = scopedGraphLookup(input, lookups, sharedDefinitionId, write.componentName);

		if (write.optional === true) {
			diagnostics.push(optionalChainWriteDiagnostic(write, input.semanticGraph.filename));
			continue;
		}

		if (write.passedTo) {
			const passed = lowerPassedStateWrite(write, write.passedTo, input, lookup);
			if (passed?.kind === 'write') writes.push(passed.write);
			else if (passed) diagnostics.push(passed.diagnostic);
			continue;
		}

		if (write.through) {
			const through = lowerWriteThrough(
				write,
				write.through,
				input,
				lookup,
				sharedDefinitionId,
			);
			if (through.kind === 'write') writes.push(through.write);
			else if (through.kind === 'diagnostic')
				diagnostics.push(
					write.through.warns ? { ...through.diagnostic, severity: 'warning' } : through.diagnostic,
				);
			continue;
		}

		const rowWrite = write.rowRepeatId ? lowerRowItemWrite(write, input) : null;
		if (rowWrite) {
			if (rowWrite.kind === 'write') writes.push(rowWrite.write);
			else diagnostics.push(rowWrite.diagnostic);
			continue;
		}

		const resolved = resolveStateGraphPath(
			input,
			write.target,
			lookup,
			sharedDefinitionId,
			write.componentName,
		);
		if (!resolved) {
			// Object.assign onto a value that is not state is plain JavaScript.
			if (write.objectAssign) continue;
			const excludedAliasPath = findRestAliasExcludedPath(write.target, lookup.aliases);
			if (excludedAliasPath) {
				diagnostics.push(
					restAliasExcludedPathDiagnostic({
						source: write.target,
						sourceSpan: write.targetSpan,
						filename: input.semanticGraph.filename,
						excludedAliasPath,
					}),
				);
				continue;
			}

			if (
				isDynamicGraphPathSource(
					write.target,
					lookup.bindings,
					lookup.aliases,
					input.semanticGraph,
				)
			) {
				diagnostics.push(
					dynamicGraphPathWriteDiagnostic(write, input.semanticGraph.filename),
				);
				continue;
			}

			// Filling a callback slot records a route; there is nothing to lower.
			if (writesDeclaredCallbackSlot(write, input.semanticGraph)) continue;

			const unknownField = unknownSharedInstanceField(write, input.semanticGraph);
			if (unknownField) {
				diagnostics.push(
					unknownSharedSeedFieldDiagnostic(
						write,
						unknownField,
						input.semanticGraph.filename,
					),
				);
				continue;
			}

			const moduleTarget = moduleScopeWriteTarget(write, input.semanticGraph);
			if (moduleTarget) {
				diagnostics.push(
					moduleEscapeDiagnostic(write, moduleTarget, input.semanticGraph.filename),
				);
				continue;
			}

			const staleLocal = staleLocalWriteTarget(write, input.semanticGraph);
			if (staleLocal) {
				diagnostics.push(
					staleLocalWriteDiagnostic(write, staleLocal, input.semanticGraph.filename),
				);
				continue;
			}

			if (write.unshownBrowserObject || isAllowedPlainLocalWrite(write, input.semanticGraph)) continue;

			diagnostics.push(unresolvedWriteDiagnostic(write, input.semanticGraph.filename));
			continue;
		}

		if (writesServerOnlyProp(write, resolved, input.semanticGraph)) continue;

		if (isConstBindingReassignment(write, resolved.binding, resolved.path)) {
			diagnostics.push(constBindingReassignmentDiagnostic(write));
			continue;
		}

		const handleProperty = elementHandlePropertyWrite(write, resolved);
		if (handleProperty) {
			reads.push(handleProperty);
			continue;
		}

		if (!resolved.binding.writable) {
			diagnostics.push(readOnlyWriteDiagnostic(write, resolved.binding));
			continue;
		}

		if (
			write.writeScope === 'component' &&
			resolved.binding.sharedDefinitionId !== undefined &&
			resolved.binding.storage !== undefined
		) {
			diagnostics.push(
				sharedStorageSeedDiagnostic(write, resolved.binding.storage.key, input.semanticGraph.filename),
			);
			continue;
		}

		if (isUnloweredSharedSeed(write, resolved.binding, input)) {
			diagnostics.push(sharedSeedUnsupportedDiagnostic(write, input.semanticGraph.filename));
			continue;
		}

		const elementHandleValue = elementHandleWriteValue(write, lookup);
		if (elementHandleValue) {
			diagnostics.push(
				stateElementHandleWriteDiagnostic(
					write,
					elementHandleValue,
					input.semanticGraph.filename,
				),
			);
			continue;
		}

		if (isConstAliasReassignment(write, lookup.aliases)) {
			diagnostics.push(constBindingReassignmentDiagnostic(write));
			continue;
		}

		writes.push({
			source: write.authoredTarget ?? write.target,
			sourceSpan: write.targetSpan,
			graphNodeId: resolved.binding.id,
			path: resolved.path,
			operation: write.operation,
			assignmentOperator: write.assignmentOperator,
			valueSource: write.valueSource,
			...(write.plainValue && { plainValue: write.plainValue }),
			prefix: write.prefix,
			updateOperator: write.updateOperator,
			method: write.method,
			argumentSources: write.argumentSources,
			...(write.objectAssign ? { objectAssign: true as const } : {}),
		});
	}

	warnOfRefusedCastWrites(diagnostics, input.semanticGraph);
	diagnostics.push(...escapedDefaultedPropDiagnostics(input));

	return {
		passId: 'state-lowering',
		reads: uniqueBy(
			reads,
			(read) =>
				`${read.bindingId ?? ''}:${read.graphNodeId}:${read.path.join('.')}:${read.source}:${read.sourceSpan?.start ?? ''}:${read.sourceSpan?.end ?? ''}`,
		),
		writes,
		diagnostics,
	};
}

// A call changed state in place; an assumed change to a value nothing may write is the call's own business.
function lowerPassedStateWrite(
	write: SemanticStateWrite,
	passedTo: PassedStateWrite,
	input: StateLoweringInput,
	lookup: GraphLookup,
): RowItemWriteLowering | null {
	if (write.rowRepeatId) {
		const row = lowerRowItemWrite(write, input);
		if (row?.kind === 'write')
			return { kind: 'write', write: { ...row.write, source: passedTo.argument, passedTo, passedAt: write.passedAt } };
		return row && !passedTo.assumed ? row : null;
	}
	const resolved = resolveStateGraphPath(input, write.target, lookup, null, write.componentName);
	if (!resolved) return null;
	if (resolved.binding.kind !== 'state' || !resolved.binding.writable)
		return passedTo.assumed
			? null
			: { kind: 'diagnostic', diagnostic: readOnlyWriteDiagnostic(write, resolved.binding) };
	return {
		kind: 'write',
		write: {
			source: passedTo.argument,
			sourceSpan: write.targetSpan,
			graphNodeId: resolved.binding.id,
			path: resolved.path,
			operation: 'call',
			passedTo,
			passedAt: write.passedAt,
		},
	};
}

type WriteThroughLowering =
	| { readonly kind: 'write'; readonly write: LoweredStateWrite }
	| { readonly kind: 'diagnostic'; readonly diagnostic: StateLoweringDiagnostic }
	| { readonly kind: 'plain' };

// A local holding state writes the path its value lives at; one holding state no path names refuses.
function lowerWriteThrough(
	write: SemanticStateWrite,
	through: SemanticWriteThrough,
	input: StateLoweringInput,
	lookup: GraphLookup,
	sharedDefinitionId: string | null,
): WriteThroughLowering {
	if (through.kind === 'local') return { kind: 'plain' };
	if (through.kind === 'untracked') {
		if (isLocalReassignment(write)) return { kind: 'plain' };
		return {
			kind: 'diagnostic',
			diagnostic: untrackedLocalWriteDiagnostic(write, through, input.semanticGraph.filename),
		};
	}

	const base = through.kind === 'path' ? through.target : through.collection;
	const resolved = resolveStateGraphPath(
		input,
		base,
		lookup,
		sharedDefinitionId,
		write.componentName,
	);
	if (!resolved) {
		return {
			kind: 'diagnostic',
			diagnostic: unresolvedWriteDiagnostic(write, input.semanticGraph.filename),
		};
	}
	if (!resolved.binding.writable) {
		return { kind: 'diagnostic', diagnostic: readOnlyWriteDiagnostic(write, resolved.binding) };
	}
	// Reassigning the local itself changes no state.
	if (through.path.length === 0 && write.operation !== 'call') return { kind: 'plain' };

	return {
		kind: 'write',
		write: {
			source: write.authoredTarget ?? write.target,
			sourceSpan: write.targetSpan,
			graphNodeId: resolved.binding.id,
			path: through.kind === 'path' ? [...resolved.path, ...through.path] : resolved.path,
			operation: write.operation,
			assignmentOperator: write.assignmentOperator,
			valueSource: write.valueSource,
			...(write.plainValue && { plainValue: write.plainValue }),
			prefix: write.prefix,
			updateOperator: write.updateOperator,
			method: write.method,
			argumentSources: write.argumentSources,
			...(write.objectAssign ? { objectAssign: true as const } : {}),
			through: {
				local: through.local,
				element: through.kind === 'element',
				basePath: resolved.path,
				path: through.path,
				...(through.kind === 'element' && through.enclosing
					? { enclosing: through.enclosing }
					: {}),
			},
		},
	};
}

function isLocalReassignment(write: SemanticStateWrite): boolean {
	return write.operation !== 'call' && splitStaticGraphPath(write.target).length === 1;
}

function untrackedLocalWriteDiagnostic(
	write: SemanticStateWrite,
	through: Extract<SemanticWriteThrough, { readonly kind: 'untracked' }>,
	filename: string,
): StateLoweringDiagnostic {
	const local = through.local;
	const held: Record<typeof through.reason, string> = {
		'map-entry': `"${local}" holds a value read out of the Map or Set "${through.source}", and Markless tracks a Map's or Set's contents only through its own methods`,
		copy: `"${local}" is a new array or object, but what it holds from "${through.source}" are the state objects themselves, so the write changes state no graph path names`,
		'dynamic-key': `"${local}" holds state read under a key known only when the code runs (\`${through.source}\`), so no graph path names where the write lands`,
		flattened: `"${local}" comes out of a flat() copy of "${through.source}", and a flat() copy no longer says which inner array each state object came from`,
		'nested-element': `"${local}" holds an element of an element (\`${through.source}\`) reached through a value with no loop or const name of its own, so Markless cannot find the enclosing element again when the write runs`,
		'nested-unknown': `"${local}" holds an element of \`${through.source}\`, and neither the state's starting value nor its type says \`${through.source}\` is an array, so Markless cannot tell where the element sits`,
		'object-member': `"${local}" holds a value listed by Object.values() or Object.entries() of "${through.source}", and the list no longer says under which key each value sits`,
		'enclosing-rebound': `"${local}" holds an element of \`${through.source}\`, and the write finds that array again through "${through.enclosingLocal}", but "${through.enclosingLocal}" is assigned again or names a different variable where the write runs`,
		reassigned: `"${local}" holds state but is assigned again later, so the write cannot tell which value it changes`,
		conditional: `"${local}" holds state chosen by a condition (\`${through.source}\`), so the write cannot tell which state it changes`,
		'row-item': `"${local}" holds the row item "${through.source}" of a keyed @for under another name, and a write through a row item lowers only under the row's own name`,
		destructured: `"${local}" was destructured out of the state "${through.source}" inside a loop or callback, and Markless follows a write only through the element itself`,
	};
	const suggestion: Record<typeof through.reason, string> = {
		'map-entry': `Replace the entry instead: \`${through.source}.set(key, { ...${local}, field: value })\`.`,
		copy: `Write through the state array itself, for example \`const row = ${through.source}.find((item) => item.id === id); if (row) row.field = value;\`.`,
		'dynamic-key':
			'Find the element with find() instead, for example `const row = rows.find((item) => item.id === id); if (row) row.field = value;`, or replace the array: `rows = rows.map((item, i) => (i === index ? { ...item, field: value } : item))`.',
		flattened: `Loop over each inner array instead: \`for (const row of ${through.source}) for (const ${local} of row) ${local}.field = value;\`.`,
		'nested-element':
			'Name each enclosing element with its own const or loop variable, for example `for (const row of rows) for (const item of row.items) item.field = value;`.',
		'nested-unknown': `Write the state's starting value out in the component, or give state() a type argument that says \`${through.source}\` is an array, for example \`state<Row[]>(...)\` with \`type Row = { items: Item[] }\`.`,
		'object-member': `Write under a key the code names, for example \`${through.source}.first.field = value\`, or keep the values in an array and loop over that.`,
		'enclosing-rebound': `Declare "${through.enclosingLocal}" with const and give any other variable inside the loop a different name, so "${through.enclosingLocal}" still holds its element when \`${write.target}\` is written.`,
		reassigned: `Declare "${local}" with const, or write through the state path directly.`,
		conditional: 'Write through each state path in its own branch.',
		'row-item': `Write through the row item itself: \`${through.source}.field = value\`.`,
		destructured: `Name the element and write through it, for example \`for (const item of ${through.source}) item.field = value;\`.`,
	};
	return {
		code: 'MARKLESS_STATE_LOCAL_WRITE_UNTRACKED',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Write through a local changes state Markless cannot track',
		message: `Cannot write to "${write.target}" because ${held[through.reason]}.`,
		why: 'Markless has no runtime proxies: a change reaches the page only when the compiler can name the state path it writes. This write would change the state object in place and the page would keep showing the old value.',
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [{ message: suggestion[through.reason] }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_LOCAL_WRITE_UNTRACKED',
	};
}

type RowItemWriteLowering =
	| { readonly kind: 'write'; readonly write: LoweredStateWrite }
	| { readonly kind: 'diagnostic'; readonly diagnostic: StateLoweringDiagnostic };

/**
 * A write through a keyed `@for` row item: `row.done = true` writes the element
 * of the repeated collection that row renders. The graph path stops at the
 * collection; which element is decided at dispatch from the row item itself.
 * `null` leaves the write to the general rules.
 */
function lowerRowItemWrite(
	write: SemanticStateWrite,
	input: StateLoweringInput,
): RowItemWriteLowering | null {
	const repeat = input.semanticGraph.keyedRepeats.find(
		(candidate) => candidate.id === write.rowRepeatId,
	);
	if (!repeat) return null;
	const collection = rowCollectionOf(repeat, input.semanticGraph);
	if (!collection) return null;
	const binding = input.semanticGraph.graphBindings.find(
		(candidate) => candidate.id === collection.graphNodeId,
	);
	if (!binding) return null;

	const segments = write.rowItemPath
		? [repeat.itemName, ...write.rowItemPath]
		: splitStaticGraphPath(write.target);
	if (segments[0] !== repeat.itemName) {
		return {
			kind: 'diagnostic',
			diagnostic: dynamicGraphPathWriteDiagnostic(write, input.semanticGraph.filename),
		};
	}
	const itemPath = segments.slice(1);
	if (itemPath.length === 0 && write.operation !== 'call') return null;

	if (binding.kind === 'computed') {
		return {
			kind: 'diagnostic',
			diagnostic: computedRowWriteDiagnostic(
				write,
				repeat.itemName,
				binding,
				input.semanticGraph,
			),
		};
	}
	if (!binding.writable) {
		return { kind: 'diagnostic', diagnostic: readOnlyWriteDiagnostic(write, binding) };
	}

	return {
		kind: 'write',
		write: {
			source: write.authoredTarget ?? write.target,
			sourceSpan: write.targetSpan,
			graphNodeId: binding.id,
			path: collection.path,
			operation: write.operation,
			assignmentOperator: write.assignmentOperator,
			valueSource: write.valueSource,
			...(write.plainValue && { plainValue: write.plainValue }),
			prefix: write.prefix,
			updateOperator: write.updateOperator,
			method: write.method,
			argumentSources: write.argumentSources,
			...(write.objectAssign ? { objectAssign: true as const } : {}),
			row: {
				itemName: repeat.itemName,
				keyPath: repeat.indexKey ? null : repeat.keyPath,
				...(repeat.keyParts ? { keyParts: repeat.keyParts } : {}),
				itemPath,
				...(collection.enclosing ? { enclosing: collection.enclosing } : {}),
			},
		},
	};
}

type RowCollection = {
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
	readonly enclosing?: LoweredRowItem;
};

// A nested repeat over `group.items` reaches the graph through each enclosing row's item.
function rowCollectionOf(
	repeat: SemanticKeyedRepeat,
	graph: SemanticGraphArtifact,
): RowCollection | null {
	if (repeat.collectionGraphNodeId)
		return { graphNodeId: repeat.collectionGraphNodeId, path: repeat.collectionPath };
	const enclosing = repeat.enclosingItemPath
		? graph.keyedRepeats.find((candidate) => candidate.id === repeat.enclosingRepeatId)
		: undefined;
	if (!enclosing) return null;
	const outer = rowCollectionOf(enclosing, graph);
	if (!outer) return null;
	return {
		graphNodeId: outer.graphNodeId,
		path: outer.path,
		enclosing: {
			itemName: enclosing.itemName,
			keyPath: enclosing.indexKey ? null : enclosing.keyPath,
			...(enclosing.keyParts ? { keyParts: enclosing.keyParts } : {}),
			itemPath: repeat.enclosingItemPath ?? [],
			...(outer.enclosing ? { enclosing: outer.enclosing } : {}),
		},
	};
}

function computedRowWriteDiagnostic(
	write: SemanticStateWrite,
	itemName: string,
	computed: SemanticGraphBinding,
	graph: SemanticGraphArtifact,
): StateLoweringDiagnostic {
	const sources = uniqueBy(
		(computed.dependencies ?? []).flatMap((dependency) => {
			const source = graph.graphBindings.find(
				(candidate) => candidate.id === dependency.graphNodeId,
			);
			return source && source.kind !== 'computed' && source.writable ? [source.name] : [];
		}),
		(name) => name,
	);
	const list = sources[0] ?? 'items';
	const sourceHint =
		sources.length > 0
			? `the state it derives from (${sources.map((name) => `"${name}"`).join(', ')})`
			: 'the state it derives from';
	return {
		code: 'MARKLESS_COMPUTED_ROW_WRITE',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Rows of a computed() list are read-only',
		message: `Cannot write to "${write.target}" because "${itemName}" is a row of "${computed.name}", which is a computed() value, and computed() values are read-only.`,
		why: 'A computed() value is derived from other state every time that state changes, so a change written into one of its rows would have no owner: the next recompute would replace it, and the serialized graph could not say where it belongs after resume.',
		primarySpan: write.targetSpan ?? fallbackSpan(graph.filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message: `Write the change to ${sourceHint} instead, for example by mapping it to a new array: \`${list} = ${list}.map((item) => (item.id === ${itemName}.id ? { ...item, field: value } : item))\`. "${computed.name}" recomputes and the row updates.`,
			},
			{
				message: `Or loop over the state array itself (\`@for (const ${itemName} of ${list}; key ...)\`) so the row item is writable directly.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPUTED_ROW_WRITE',
	};
}

type GraphLookup = {
	readonly bindings: ReadonlyMap<string, SemanticGraphBinding>;
	readonly aliases: ReadonlyMap<string, SemanticGraphAlias>;
};

type ResolvedStateGraphPath = {
	readonly binding: SemanticGraphBinding;
	readonly path: ReadonlyArray<string>;
	readonly bindingId?: string;
	readonly componentName?: string;
};

// The semantic graph is finished before this pass runs, so one pass run builds each scope's lookup once.
type GraphLookups = Map<string | null, Map<string | undefined, GraphLookup>>;

function scopedGraphLookup(
	input: StateLoweringInput,
	lookups: GraphLookups,
	sharedDefinitionId: string | null,
	componentName?: string,
): GraphLookup {
	let byComponent = lookups.get(sharedDefinitionId);
	if (!byComponent) lookups.set(sharedDefinitionId, (byComponent = new Map()));
	let lookup = byComponent.get(componentName);
	if (!lookup) {
		lookup = {
			bindings: graphBindingMap(input.semanticGraph, sharedDefinitionId, componentName),
			aliases: semanticAliasMap(input.semanticGraph, sharedDefinitionId, componentName),
		};
		byComponent.set(componentName, lookup);
	}
	return lookup;
}

function resolveStateGraphPath(
	input: StateLoweringInput,
	source: string,
	lookup: GraphLookup,
	sharedDefinitionId: string | null,
	componentName?: string,
): ResolvedStateGraphPath | null {
	const direct = resolveGraphPath(source, lookup.bindings, lookup.aliases);
	if (direct) return direct;

	return resolveSharedInstanceGraphPath(
		source,
		input.semanticGraph,
		componentName,
		sharedDefinitionId,
	);
}

export function staticTemplateReadDiagnostic(
	semanticGraph: StateLoweringInput['semanticGraph'],
	read: StateLoweringInput['semanticGraph']['templateReads'][number],
): StateLoweringDiagnostic | null {
	if (read.computedGraphNodeId) return null;
	if (callsPropInRender(semanticGraph, read.sourceSpan)) return null;
	if (standsInRefusedMarkup(semanticGraph, read.sourceSpan)) return null;
	const lookup = {
		bindings: graphBindingMap(semanticGraph, null, read.componentName),
		aliases: semanticAliasMap(semanticGraph, null, read.componentName),
	};
	if (resolveGraphPath(templateReadPath(read), lookup.bindings, lookup.aliases))
		return null;
	const readSource = read.readNames?.find(
		(name) => lookup.bindings.has(name) || lookup.aliases.has(name),
	);
	if (!readSource) return null;
	const diagnostic = templateExpressionStaticDiagnostic({
		source: read.source,
		readSource,
		sourceSpan: read.sourceSpan,
		filename: semanticGraph.filename,
		target: read.target,
	});
	const decided = read.componentName
		? propsOnlyReads(read, lookup, semanticGraph.moduleImports)
		: null;
	return decided
		? { ...diagnostic, decidedByProps: { componentName: read.componentName!, ...decided } }
		: diagnostic;
}

// Braces that hold a condition or a list around markup are refused whole.
function standsInRefusedMarkup(
	semanticGraph: StateLoweringInput['semanticGraph'],
	span: SourceSpan | undefined,
): boolean {
	return (
		!!span &&
		semanticGraph.diagnostics.some(
			({ code, primarySpan }) =>
				code === 'MARKLESS_CONTROL_FLOW_SPELLING' &&
				!!primarySpan &&
				primarySpan.start <= span.start &&
				primarySpan.end >= span.end,
		)
	);
}

// The read holds a prop call the semantic graph already refused, so its staleness is beside the point.
function callsPropInRender(
	semanticGraph: StateLoweringInput['semanticGraph'],
	span: SourceSpan | undefined,
): boolean {
	return (
		!!span &&
		semanticGraph.diagnostics.some(
			(diagnostic) =>
				diagnostic.code === 'MARKLESS_COMPONENT_PROP_CALLED_IN_RENDER' &&
				!!diagnostic.primarySpan &&
				diagnostic.primarySpan.start >= span.start &&
				diagnostic.primarySpan.end <= span.end,
		)
	);
}

// Every name the expression reads is a prop, an import or a global: anything else, a body local included, keeps the warning unsettled.
function propsOnlyReads(
	read: StateLoweringInput['semanticGraph']['templateReads'][number],
	lookup: GraphLookup,
	imports: StateLoweringInput['semanticGraph']['moduleImports'],
): { readonly props: ReadonlyArray<string>; readonly readsGlobals?: true } | null {
	const props = new Set<string>();
	let readsGlobals = false;
	for (const name of read.readNames ?? []) {
		if (read.globalReadNames?.includes(name)) {
			readsGlobals = true;
			continue;
		}
		const resolved = resolveGraphPath(name, lookup.bindings, lookup.aliases);
		if (!resolved && imports.some((imported) => imported.localName === name && !imported.typeOnly))
			continue;
		if (resolved?.binding.kind !== 'prop') return null;
		const prop =
			resolved.binding.id === PROTOCOL_PROPS_GRAPH_NODE_ID
				? resolved.path[0]
				: resolved.binding.id.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length);
		if (prop === undefined) return null;
		props.add(prop);
	}
	if (props.size === 0) return null;
	return { props: [...props], ...(readsGlobals ? { readsGlobals: true as const } : {}) };
}

function templateExpressionStaticDiagnostic({
	source,
	readSource,
	sourceSpan,
	filename,
	target,
}: {
	readonly source: string;
	readonly readSource: string;
	readonly sourceSpan?: SourceSpan;
	readonly filename: string;
	readonly target?: SemanticGraphArtifact['templateReads'][number]['target'];
}): StateLoweringDiagnostic {
	const place =
		target?.kind === 'class'
			? 'This class attribute'
			: target?.kind === 'attribute'
				? `This ${target.name} attribute`
				: target?.kind === 'property'
					? `This ${target.name} property`
					: 'This text';
	return {
		code: 'MARKLESS_TEMPLATE_EXPRESSION_STATIC',
		severity: 'warning',
		phase: 'state-lowering',
		title: 'This expression reads state but never updates',
		message: `${place} reads \`${readSource}\`, but only plain reads like \`{${readSource}}\` update the page today. The expression renders its initial value and never changes when \`${readSource}\` changes.`,
		why: 'Each template read compiles to a graph subscription with a DOM-update record; composite expressions are not lowered yet, so no subscription exists to wake this text.',
		primarySpan: sourceSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: readSource,
		source,
		suggestions: [
			{
				message:
					"Hoist the logic into a derived value: `const label = computed(() => a ? 'x' : 'y');` with `<p>{label}</p>`.",
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_TEMPLATE_EXPRESSION_STATIC',
	};
}

function elementHandleWriteValue(
	write: SemanticStateWrite,
	lookup: GraphLookup,
): SemanticGraphBinding | null {
	if (!write.valueSource) return null;
	const resolved = resolveGraphPath(write.valueSource, lookup.bindings, lookup.aliases);
	return resolved?.binding.kind === 'element' && resolved.path.length === 0
		? resolved.binding
		: null;
}

function stateElementHandleWriteDiagnostic(
	write: SemanticStateWrite,
	handle: SemanticGraphBinding,
	filename: string,
): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_STATE_ELEMENT_HANDLE_UNSERIALIZABLE',
		severity: 'error',
		phase: 'state-lowering',
		title: 'element() handles cannot be stored in state',
		message: `Cannot write element handle "${handle.name}" into state path "${write.target}" because element handles are DOM locators, not serializable graph data.`,
		why: 'state() writes are serialized into markless/state and replayed without running component bodies. An element() handle resolves through DOM locator metadata and must stay outside serialized graph state.',
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.valueSource ?? write.target,
		suggestions: [
			{
				message:
					'Keep element handles in element() bindings and bind them with el={handle}. Store serializable ids, flags, or data in state() instead.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_ELEMENT_HANDLE_UNSERIALIZABLE',
	};
}

// A write through a cast that cannot be lowered warns; the same write spelled without the cast is refused.
function warnOfRefusedCastWrites(diagnostics: StateLoweringDiagnostic[], graph: SemanticGraphArtifact): void {
	const casts = new Map(
		graph.stateWrites.flatMap((write) =>
			write.authoredTarget && write.targetSpan && !write.through ? [[write.targetSpan, write] as const] : [],
		),
	);
	diagnostics.forEach((diagnostic, index) => {
		const write = diagnostic.severity === 'error' && diagnostic.primarySpan && casts.get(diagnostic.primarySpan);
		if (!write) return;
		const authored = { ...write, target: write.authoredTarget! };
		// What the spelling itself already refuses stays refused.
		if (moduleScopeWriteTarget(authored, graph) || staleLocalWriteTarget(authored, graph)) return;
		diagnostics[index] = unresolvedWriteDiagnostic(authored, graph.filename);
	});
}

function unresolvedWriteDiagnostic(
	write: SemanticStateWrite,
	filename: string,
): StateLoweringDiagnostic {
	const memberExpression = isMemberExpressionWriteTarget(write.target);
	return {
		code: 'MARKLESS_STATE_UNRESOLVED_WRITE',
		severity: memberExpression ? 'warning' : 'error',
		phase: 'state-lowering',
		title: memberExpression
			? 'Host-object write is not tracked as state'
			: 'Cannot resolve graph write target',
		message: memberExpression
			? `The write to "${write.target}" runs imperatively, but Markless does not track it as graph state.`
			: `Cannot write to "${write.target}" because the compiler cannot resolve that target.`,
		why: memberExpression
			? 'Member-expression writes can update host objects at runtime, but they do not produce resumable state graph updates.'
			: 'This write is not a known state() graph path, graph alias, declared plain local, or classified module-scope binding.',
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message: memberExpression
					? 'Keep the write as it is when the browser holds the value, as with document.cookie or a dataset. If the page shows the value, write it to state() as well.'
					: 'Declare the local before writing it, or move UI-changing values into state() so Markless can serialize and resume the update.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_UNRESOLVED_WRITE',
	};
}

function isMemberExpressionWriteTarget(target: string): boolean {
	// The semantic artifact preserves the authored assignment target. Keep this
	// syntax classification in state-lowering, where unresolved-write severity is owned.
	const source = target.trim();
	if (source.startsWith('{') || source.startsWith('[')) return false;
	return source.includes('.') || /[$\p{ID_Continue})]\s*\[/u.test(source);
}

function staleLocalWriteDiagnostic(
	write: SemanticStateWrite,
	local: SemanticLocalDeclaration,
	filename: string,
): StateLoweringDiagnostic {
	const name = local.name;
	return {
		code: 'MARKLESS_STATE_STALE_LOCAL_WRITE',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Handler write would leave the template stale',
		message: `Cannot write to "${write.target}" from a handler because the template reads the component local "${name}" only during initial render.`,
		why: 'Component bodies run for initial render only. Template reads re-render after events only when they subscribe through state(), so this handler write would leave the UI stale after resume.',
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message: `Declare it as \`let ${name} = state(...)\`. Assigning to \`${name}\` then changes the page.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_STALE_LOCAL_WRITE',
	};
}

function moduleEscapeDiagnostic(
	write: SemanticStateWrite,
	target: ModuleWriteTarget,
	filename: string,
): StateLoweringDiagnostic {
	const aliasText = target.aliasName
		? ` because it aliases module-scope "${target.moduleName}", which would be shared across requests`
		: ' because it lives at module scope and would be shared across requests';
	return {
		code: 'MARKLESS_STATE_MODULE_ESCAPE',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Module-scope storage cannot be written from render or handlers',
		message: `Cannot write to "${write.target}"${aliasText}.`,
		why: 'Module-scope storage outlives a single server render. A handler could read or overwrite data from another user because the value is not part of this document payload.',
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message:
					'Keep per-document values inside state(), or use shared() for named request/container/page dataflow instead of module variables.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_MODULE_ESCAPE',
	};
}

function rowLookupAdvice(read: SemanticTemplateRead, graph: SemanticGraphArtifact): string | undefined {
	if (!read.keyedRepeatId) return undefined;
	const repeat = graph.keyedRepeats.find(({ id }) => id === read.keyedRepeatId);
	return repeat && rowValueAdvice(repeat, graph, { source: read.authoredSource ?? read.source, name: 'shown' });
}

function dynamicGraphPathReadDiagnostic(
	source: string,
	sourceSpan: SourceSpan | undefined,
	filename: string,
	rowAdvice?: string,
	advice = rowAdvice ?? 'Use a statically named property path, a literal array index, or model the dynamic lookup as a computed() with explicit compiler support.',
): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_STATE_DYNAMIC_PATH_READ',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Cannot read from a dynamic graph path',
		message: rowAdvice
			? `This row shows \`${source}\`, which looks up state with a name that differs in every row. The browser cannot update that value for one row.`
			: `Cannot read "${source}" because graph read paths must be statically resolvable.`,
		why: rowAdvice
			? 'Each piece of the page is tied to the exact state it shows, or to its row in the list. Which part of the state this value reads is known only when the row is drawn, so it is tied to neither.'
			: 'The resumable state graph records path-level subscriptions in the payload. A dynamic property expression cannot be represented as a stable graph subscription by the current compiler pass.',
		primarySpan: sourceSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: source,
		source,
		suggestions: [{ message: advice }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_DYNAMIC_PATH_READ',
	};
}

// A component body seeds its widget's shared instance by assignment, and the
// seed is only representable when its value comes from this component's props
// or from constants. Anything else has no render-time source to read.
function isUnloweredSharedSeed(
	write: SemanticStateWrite,
	binding: SemanticGraphBinding,
	input: StateLoweringInput,
): boolean {
	if (write.writeScope !== 'component') return false;
	if (binding.sharedDefinitionId === undefined) return false;
	if (write.operation !== 'assign' || write.assignmentOperator !== undefined) return true;

	const allowed = new Set<string>(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);
	for (const propBinding of input.semanticGraph.componentPropBindings) {
		if (propBinding.componentName === write.componentName) allowed.add(propBinding.localName);
	}
	for (const graphBinding of input.semanticGraph.graphBindings) {
		if (graphBinding.kind === 'prop' && graphBinding.componentName === write.componentName)
			allowed.add(graphBinding.name);
	}

	// Only code names things: a string's characters are text, so they are blanked
	// before the scan. `${}` survives blanking because it is code.
	const scanned = sourceWithoutStringOrCommentText(write.valueSource ?? '');
	return rootNamesIn(scanned).some((name) => !allowed.has(name));
}

// A nested, object or function prop default exists only where the body materializes the local, so any other read fails closed.
function escapedDefaultedPropDiagnostics(input: StateLoweringInput): StateLoweringDiagnostic[] {
	return input.semanticGraph.componentPropBindings.flatMap((binding) => {
		if (binding.defaultSource === undefined || binding.defaultedGraphNodeId !== undefined)
			return [];

		const seedValueSpans = input.semanticGraph.stateWrites.flatMap((write) =>
			write.writeScope === 'component' &&
			write.componentName === binding.componentName &&
			write.operation === 'assign' &&
			write.valueSpan
				? [write.valueSpan]
				: [],
		);
		const componentRange = /^component:(\d+):(\d+)$/.exec(binding.componentId) ?? undefined;
		const escaped = [
			...input.semanticGraph.stateReads.filter(
				(read) =>
					read.bindingId === binding.bindingId &&
					!seedValueSpans.some(
						(span) =>
							read.sourceSpan !== undefined &&
							span.start <= read.sourceSpan.start &&
							span.end >= read.sourceSpan.end,
					),
			),
			...input.semanticGraph.templateReads.filter(
				(read) =>
					componentRange !== undefined &&
					read.sourceSpan !== undefined &&
					Number(componentRange[1]) <= read.sourceSpan.start &&
					Number(componentRange[2]) >= read.sourceSpan.end &&
					mentionsName(read.source, binding.localName),
			),
		];
		const first = escaped[0];
		return first
			? [
					escapedDefaultedPropDiagnostic(
						binding.localName,
						first.source,
						first.sourceSpan,
						input.semanticGraph.filename,
					),
				]
			: [];
	});
}

function escapedDefaultedPropDiagnostic(
	localName: string,
	source: string,
	sourceSpan: SourceSpan | undefined,
	filename: string,
): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED',
		severity: 'error',
		phase: 'state-lowering',
		title: 'This prop default is only supported where the body assigns it',
		message: `Cannot read "${source}" because "${localName}" has a destructuring default the build applies only in the component body (a default inside a nested pattern, or an object, array or function default), and this position reads the prop the consumer passed instead of the default.`,
		why: 'A default on a top-level prop such as `{ size = 3 }` works everywhere. A default inside a nested pattern (`{ options: { size = 3 } }`), or an object, array or function default (`{ items = [] }`, `{ onPick = () => {} }`), is applied only where the component body reads the local while the page renders; a template position, an event handler and a computed read the raw prop and would silently see undefined where a default was authored.',
		primarySpan: sourceSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: localName,
		source,
		suggestions: [
			{
				message:
					'Assign the defaulted local to state in the component body and read that state here, or drop the default and write the fallback at the read site.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED',
	};
}

function sharedStorageSeedDiagnostic(
	write: SemanticStateWrite,
	key: string,
	filename: string,
): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_SHARED_STORAGE_SEED',
		severity: 'error',
		phase: 'state-lowering',
		title: 'A component body cannot seed a saved value',
		message: `Cannot seed "${write.target}" in a component body because it is the storage("${key}") value of a shared() instance.`,
		why: 'A component body assignment to a shared() field sets that field on every render. A storage() field holds the value the visitor saved, so a seed would replace the saved value each time the page is shown.',
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message: `Write "${write.target}" from an event handler, or change the fallback in storage("${key}", ...) to set the value a first visit starts with.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_STORAGE_SEED',
	};
}

function sharedSeedUnsupportedDiagnostic(
	write: SemanticStateWrite,
	filename: string,
): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_SHARED_SEED_UNSUPPORTED',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Cannot seed shared state from this expression',
		message: `Cannot seed "${write.target}" from "${write.valueSource ?? write.target}" because a component body seeds a shared instance only from its own props or from constants.`,
		why: "A component body runs once during initial render. The compiler turns a shared-state assignment there into a per-instance initial value, which it can only build from values the render already has: this component's props and constants.",
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message:
					'Assign a prop or a constant, or move the write into an event handler where the shared instance is already live.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_SEED_UNSUPPORTED',
	};
}

function dynamicGraphPathWriteDiagnostic(
	write: SemanticStateWrite,
	filename: string,
): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_STATE_DYNAMIC_PATH_WRITE',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Cannot write to a dynamic graph path',
		message: `Cannot write to "${write.target}" because graph write paths must be statically resolvable.`,
		why: 'The resumable state graph records path-level writes in the payload and runtime journal. A dynamic property expression cannot be represented as a stable graph path by the current compiler pass.',
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message:
					'Use a statically named property path, a literal array index, or a collection method with compiler coverage for this state update.',
			},
			{
				message:
					"Inside a keyed @for row, write through the row item (`item.field = value`) or through the list at the row's own index binding, unchanged (`list[i].field = value` in `@for (const item of list; index i; key ...)`).",
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_DYNAMIC_PATH_WRITE',
	};
}

function optionalChainWriteDiagnostic(
	write: SemanticStateWrite,
	filename: string,
): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_STATE_OPTIONAL_CHAIN_WRITE',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Cannot write graph state through optional chaining',
		message: `Cannot write to "${write.target}" through optional chaining because graph writes must have definite targets.`,
		why: 'Optional chaining can skip the method call and its arguments at runtime. The current graph write artifact cannot preserve that short-circuit behavior safely across resume.',
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message:
					'Guard explicitly before mutating graph state, or initialize the state path so the collection method call always has a definite target.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_OPTIONAL_CHAIN_WRITE',
	};
}

type ExcludedAliasPath = {
	readonly aliasName: string;
	readonly excludedPath: ReadonlyArray<string>;
};

function restAliasExcludedPathDiagnostic({
	source,
	sourceSpan,
	filename,
	excludedAliasPath,
}: {
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
	readonly filename: string;
	readonly excludedAliasPath: ExcludedAliasPath;
}): StateLoweringDiagnostic {
	const excludedPathSource = excludedAliasPath.excludedPath.join('.');

	return {
		code: 'MARKLESS_STATE_REST_ALIAS_EXCLUDED_PATH',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Cannot write through an object-rest excluded path',
		message: `Cannot write to "${source}" because "${excludedPathSource}" was excluded when "${excludedAliasPath.aliasName}" was created.`,
		why: 'Object rest destructuring creates an alias for the remaining graph paths only. Paths explicitly destructured out of the source object are not owned by the rest alias.',
		primarySpan: sourceSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: source,
		source,
		suggestions: [
			{
				message:
					'Write through the original graph path, or use the explicit destructured alias for the excluded property.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_REST_ALIAS_EXCLUDED_PATH',
	};
}

/**
 * `box.scrollTop = top` in a handler sets a property of the element the handle
 * names, which is DOM work rather than a graph write. It lowers to a read of the
 * handle, and the handler module assigns through `getElementHandle(...)`.
 */
function elementHandlePropertyWrite(
	write: SemanticStateWrite,
	resolved: ResolvedStateGraphPath,
): LoweredStateRead | null {
	if (resolved.binding.kind !== 'element' || resolved.path.length === 0) return null;
	if (write.writeScope !== 'handler' || !write.targetSpan) return null;
	if (write.operation !== 'assign' && write.operation !== 'update') return null;
	const tail = `.${resolved.path.join('.')}`;
	const authored = write.authoredTarget ?? write.target;
	if (!authored.endsWith(tail)) return null;
	const source = authored.slice(0, -tail.length);
	return {
		source,
		sourceSpan: { ...write.targetSpan, end: write.targetSpan.start + source.length },
		...(resolved.bindingId ? { bindingId: resolved.bindingId } : {}),
		...((write.componentName ?? resolved.componentName)
			? { componentName: write.componentName ?? resolved.componentName }
			: {}),
		graphNodeId: resolved.binding.id,
		path: [],
	};
}

function readOnlyWriteDiagnostic(
	write: SemanticStateWrite,
	binding: SemanticGraphBinding,
): StateLoweringDiagnostic {
	const details = readOnlyWriteDetails(binding);

	return {
		code: 'MARKLESS_STATE_READ_ONLY_WRITE',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Cannot write to a read-only graph binding',
		message: `Cannot write to "${write.target}" because ${details.bindingLabel} are read-only.`,
		why: details.why,
		primarySpan: write.targetSpan,
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [{ message: details.suggestion }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_READ_ONLY_WRITE',
	};
}

function readOnlyWriteDetails(binding: SemanticGraphBinding): {
	readonly bindingLabel: string;
	readonly why: string;
	readonly suggestion: string;
} {
	if (binding.kind === 'computed') {
		return {
			bindingLabel: 'computed() values',
			why: 'computed() creates derived graph state. Mutating it would make the serialized graph ambiguous after resume.',
			suggestion:
				'Write to the source state that the computed value derives from, or make a separate state() value for mutable data.',
		};
	}

	if (binding.kind === 'prop') {
		return {
			bindingLabel: 'prop bindings',
			why: 'Props are owned by the parent graph projection. Mutating a child prop binding would create resume state that has no stable owner.',
			suggestion:
				'Write to state owned by the parent graph, or pass an event handler/shared graph method that performs the update at the owner.',
		};
	}

	return {
		bindingLabel: `${binding.kind} bindings`,
		why: 'This graph binding is read-only in the current compiler pass, so mutating it would create resume state the runtime cannot own safely.',
		suggestion: 'Write to a state() binding or a writable path inside object state instead.',
	};
}

function isConstBindingReassignment(
	write: SemanticStateWrite,
	binding: SemanticGraphBinding,
	path: ReadonlyArray<string>,
): boolean {
	if (binding.kind !== 'state' || binding.declarationKind !== 'const') return false;
	if (path.length > 0) return false;

	return write.operation === 'assign' || write.operation === 'update';
}

function isConstAliasReassignment(
	write: SemanticStateWrite,
	aliases: ReadonlyMap<string, SemanticGraphAlias>,
): boolean {
	if (write.operation !== 'assign' && write.operation !== 'update') return false;

	const segments = splitStaticGraphPath(write.target);
	if (segments.length !== 1) return false;

	return aliases.get(segments[0])?.declarationKind === 'const';
}

function isDynamicGraphPathSource(
	source: string,
	bindings: ReadonlyMap<string, SemanticGraphBinding>,
	aliases: ReadonlyMap<string, SemanticGraphAlias>,
	graph?: SemanticGraphArtifact,
): boolean {
	if (!hasDynamicBracketSegment(source)) return false;

	const root = graphPathRoot(source);
	if (!root) return false;

	if (resolveGraphPath(root, bindings, aliases) !== null) return true;

	return graph?.sharedInstances.some((instance) => instance.localName === root) ?? false;
}

type ModuleWriteTarget = { readonly moduleName: string; readonly aliasName?: string };

function moduleScopeWriteTarget(
	write: SemanticStateWrite,
	graph: SemanticGraphArtifact,
): ModuleWriteTarget | null {
	const root = graphPathRoot(write.target);
	if (!root || write.writeScope === 'module') return null;

	const declaration = findLocalDeclaration(root, graph.localDeclarations);
	if (!declaration) return null;
	const moduleName =
		declaration.scope === 'module'
			? (declaration.aliasOf ?? declaration.name)
			: moduleAliasDeclarationName(declaration, graph.localDeclarations);
	if (!moduleName) return null;

	return moduleName === root ? { moduleName } : { moduleName, aliasName: root };
}

function moduleAliasDeclarationName(
	declaration: SemanticLocalDeclaration,
	declarations: ReadonlyArray<SemanticLocalDeclaration>,
): string | null {
	if (!declaration.aliasOf) return null;
	const target = findLocalDeclaration(declaration.aliasOf, declarations);
	return target?.scope === 'module' ? (target.aliasOf ?? target.name) : null;
}

function staleLocalWriteTarget(
	write: SemanticStateWrite,
	graph: SemanticGraphArtifact,
): SemanticLocalDeclaration | null {
	if (write.writeScope !== 'handler') return null;
	const root = graphPathRoot(write.target);
	if (!root) return null;
	const declaration = findLocalDeclaration(root, graph.localDeclarations);
	return declaration?.scope === 'component' &&
		declaration.componentName === write.componentName &&
		graph.templateReads.some((read) => graphPathRoot(read.source) === root)
		? declaration
		: null;
}

function isAllowedPlainLocalWrite(
	write: SemanticStateWrite,
	graph: SemanticGraphArtifact,
): boolean {
	const root = graphPathRoot(write.target);
	if (!root) return false;
	const declaration = findLocalDeclaration(root, graph.localDeclarations);
	if (!declaration || declaration.aliasOf) return false;
	if (declaration.scope === 'module') return false;
	return write.writeScope === 'component'
		? declaration.scope === 'component' && declaration.componentName === write.componentName
		: declaration.scope === 'function';
}

function findLocalDeclaration(
	name: string,
	declarations: ReadonlyArray<SemanticLocalDeclaration>,
): SemanticLocalDeclaration | undefined {
	for (let index = declarations.length - 1; index >= 0; index--) {
		const declaration = declarations[index];
		if (declaration?.name === name) return declaration;
	}
	return undefined;
}

function findRestAliasExcludedPath(
	source: string,
	aliases: ReadonlyMap<string, SemanticGraphAlias>,
): ExcludedAliasPath | null {
	const segments = splitStaticGraphPath(source);
	if (segments.length < 2) return null;

	const aliasName = segments[0];
	const alias = aliases.get(aliasName);
	if (!alias?.excludedPaths) return null;

	const requestedPath = segments.slice(1);
	const excludedPath = alias.excludedPaths.find((path) => pathStartsWith(requestedPath, path));
	if (!excludedPath) return null;

	return {
		aliasName,
		excludedPath,
	};
}

function pathStartsWith(path: ReadonlyArray<string>, prefix: ReadonlyArray<string>): boolean {
	if (prefix.length > path.length) return false;

	return prefix.every((segment, index) => segment === path[index]);
}

function graphPathRoot(source: string): string | null {
	return leadingName(source) ?? null;
}

function hasDynamicBracketSegment(source: string): boolean {
	let index = 0;

	while (index < source.length) {
		const open = source.indexOf('[', index);
		if (open === -1) return false;

		const close = source.indexOf(']', open + 1);
		if (close === -1) return true;

		const segment = source.slice(open + 1, close).trim();
		if (!isStaticBracketSegment(segment)) return true;

		index = close + 1;
	}

	return false;
}

function isStaticBracketSegment(segment: string): boolean {
	if (/^\d+$/.test(segment)) return true;
	if (segment.length < 2) return false;

	const quote = segment[0];
	return (quote === '"' || quote === "'") && segment[segment.length - 1] === quote;
}

function constBindingReassignmentDiagnostic(write: SemanticStateWrite): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_STATE_CONST_REASSIGNMENT',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Cannot reassign a const graph binding',
		message: `Cannot update "${write.target}" because it was declared with const. JavaScript const binding semantics are preserved for state().`,
		why: 'state() removes marker syntax, but it does not change JavaScript binding rules. A const binding cannot be reassigned during resume or initial render.',
		primarySpan: write.targetSpan,
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message:
					'Use let for scalar state you reassign, or mutate a property path on object state such as menu.open.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_CONST_REASSIGNMENT',
	};
}

// `s.onChange = onChange` where the definition declares no such graph field:
// nothing to seed, and the emitted server body keeps no local for the instance.
function unknownSharedInstanceField(
	write: SemanticStateWrite,
	graph: SemanticGraphArtifact,
): { readonly field: string; readonly definitionName: string } | null {
	if (write.sharedDefinitionId !== undefined) return null;

	const segments = splitStaticGraphPath(write.target);
	const localName = segments[0];
	const field = segments[1];
	if (segments.length < 2 || !localName || !field) return null;

	const instance = findLast(
		graph.sharedInstances,
		(item) =>
			item.localName === localName &&
			(write.componentName === undefined ||
				item.componentName === undefined ||
				item.componentName === write.componentName),
	);
	if (!instance) return null;

	return { field, definitionName: instance.definitionName };
}

function unknownSharedSeedFieldDiagnostic(
	write: SemanticStateWrite,
	unknown: { readonly field: string; readonly definitionName: string },
	filename: string,
): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_SHARED_SEED_UNKNOWN_FIELD',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Shared instance has no such field to seed',
		message: `Cannot write to "${write.target}" because "${unknown.definitionName}()" declares no graph field named "${unknown.field}". Instance callback fields such as "${unknown.field}" are not supported yet (tracked).`,
		why: 'A component body seed is lowered into an initial value for a graph node the shared definition declared. With no matching node there is nothing to seed, and the authored assignment cannot run on the server because the emitted body keeps no local for the shared instance.',
		primarySpan: write.targetSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: write.target,
		source: write.target,
		suggestions: [
			{
				message: `Return "${unknown.field}" from the ${unknown.definitionName}() factory as state() or computed() graph data, or pass the callback to the component as a prop and call it from an event handler.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_SEED_UNKNOWN_FIELD',
	};
}

function isDeclaredCallbackSlot(
	graph: SemanticGraphArtifact,
	definitionId: string,
	name: string,
): boolean {
	return (
		graph.sharedDefinitions
			.find((definition) => definition.id === definitionId)
			?.returnProperties?.some(
				(property) => property.kind === 'callback-slot' && property.name === name,
			) === true
	);
}

// `checkbox.onChange = onChange` fills a callback slot: a compile-time route,
// not a seed, so there is no graph field to miss.
function writesDeclaredCallbackSlot(
	write: SemanticStateWrite,
	graph: SemanticGraphArtifact,
): boolean {
	const [localName, field, ...rest] = write.target.split('.');
	if (!localName || !field || rest.length > 0) return false;

	const instance = findLast(
		graph.sharedInstances,
		(item) =>
			item.localName === localName &&
			(write.componentName === undefined ||
				item.componentName === undefined ||
				item.componentName === write.componentName),
	);

	return instance ? isDeclaredCallbackSlot(graph, instance.definitionId, field) : false;
}

function readsDeclaredCallbackSlot(
	resolved: ResolvedStateGraphPath,
	graph: SemanticGraphArtifact,
): boolean {
	const member = resolved.path[0];
	const definitionId = resolved.binding.sharedDefinitionId;
	if (member === undefined || resolved.path.length !== 1 || definitionId === undefined)
		return false;

	return isDeclaredCallbackSlot(graph, definitionId, member);
}

// A path that resolves onto the definition's own state node but names a key the
// node never declared: undefined on every render, so the caller silently no-ops.
function unknownSharedStateMember(
	resolved: ResolvedStateGraphPath,
	graph: SemanticGraphArtifact,
): string | null {
	const member = resolved.path[0];
	if (member === undefined) return null;

	const binding = resolved.binding;
	if (binding.kind !== 'state' || binding.sharedDefinitionId === undefined) return null;
	// A callback slot is declared on the returned object, not in the state node.
	if (isDeclaredCallbackSlot(graph, binding.sharedDefinitionId, member)) return null;
	if (binding.initialValueKnown !== true) return null;

	const initial = binding.initialValue;
	if (typeof initial !== 'object' || initial === null || Array.isArray(initial)) return null;

	return Object.hasOwn(initial, member) ? null : member;
}

function sharedDefinitionName(graph: SemanticGraphArtifact, definitionId?: string): string {
	return (
		graph.sharedDefinitions.find((definition) => definition.id === definitionId)?.name ??
		definitionId ??
		'the shared definition'
	);
}

function unknownSharedMemberDiagnostic({
	source,
	sourceSpan,
	member,
	definitionName,
	filename,
}: {
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
	readonly member: string;
	readonly definitionName: string;
	readonly filename: string;
}): StateLoweringDiagnostic {
	return {
		code: 'MARKLESS_SHARED_MEMBER_UNKNOWN',
		severity: 'error',
		phase: 'state-lowering',
		title: 'Shared state has no such member',
		message: `Cannot read "${source}" because the ${definitionName}() shared state declares no member named "${member}".`,
		why: 'A member read is lowered into a path subscription on a declared graph node. A path the node never declares reads undefined on every render and after resume, so the code that depends on it silently does nothing.',
		primarySpan: sourceSpan ?? fallbackSpan(filename),
		passId: 'state-lowering',
		artifactKeys: ['semanticGraph', 'stateLowering'],
		statePath: source,
		source,
		suggestions: [
			{
				message: `Declare "${member}" in the state() initial value of ${definitionName}(), or read a member the definition already declares.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_MEMBER_UNKNOWN',
	};
}

function fallbackSpan(filename: string): SourceSpan {
	return {
		filename,
		start: 0,
		end: 0,
	};
}

// A server-only prop is a host object the page mutates while it renders (a response status), never graph state.
function writesServerOnlyProp(
	write: SemanticStateWrite,
	resolved: { readonly binding: SemanticGraphBinding; readonly path: ReadonlyArray<string> },
	semanticGraph: SemanticGraphArtifact,
): boolean {
	return (semanticGraph.serverOnlyProps ?? []).some(
		({ componentName, propName }) =>
			write.componentName === componentName &&
			((resolved.binding.id === PROTOCOL_PROPS_GRAPH_NODE_ID &&
				resolved.path[0] === propName) ||
				resolved.binding.id === `${PROTOCOL_PROP_GRAPH_NODE_PREFIX}${propName}`),
	);
}
