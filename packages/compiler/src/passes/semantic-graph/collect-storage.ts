import type { CallExpression, Node } from '@markless/yuku/yuku';
import { unwrap } from '@markless/yuku/yuku/utils';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import type { SemanticGraphBinding } from '../../artifacts.ts';
import {
	sharedStorageScopeDiagnostic,
	storageExtraArgumentDiagnostic,
	storageFallbackNotTextDiagnostic,
	storageKeyDynamicDiagnostic,
	type StorageFallbackKind,
} from './diagnostics.ts';
import type { WalkState } from './types.ts';

// storage(fallback) derives the persistence key from the AUTHORED identifier
// (markless:<name>), never a minified runtime name; storage(key, fallback) uses
// the explicit key verbatim. A key is one value on the page, whichever module reads it.
export function derivedStorageKey(identifier: string): string {
	return `markless:${identifier}`;
}

export function collectStorageBinding(input: {
	readonly name: string;
	readonly id: Node | undefined;
	readonly init: CallExpression;
	readonly declarationKind: 'const' | 'let';
	readonly state: WalkState;
	readonly scope?: {
		readonly componentId?: string;
		readonly componentName?: string;
		readonly sharedDefinitionId?: string;
	};
}): void {
	const args = input.init.arguments;
	const { diagnostics } = input.state.graph;
	const { filename } = input.state;
	const explicit = args.length >= 2;
	const writtenKey = explicit ? stringLiteral(args[0]) : null;
	const written = explicit ? args[1] : args[0];
	const writtenFallback = stringLiteral(written);
	if (args.length > 2)
		diagnostics.push(storageExtraArgumentDiagnostic({ argument: args[2]!, filename }));
	else if (explicit && writtenKey === null)
		diagnostics.push(storageKeyDynamicDiagnostic(input.init, filename));
	else if (writtenFallback === null)
		diagnostics.push(
			storageFallbackNotTextDiagnostic({
				name: input.name,
				key: writtenKey ?? input.name,
				...writtenValue(written, input.state.source),
				call: input.init,
				filename,
			}),
		);

	// A refused call still declares a saved value, or code that uses the name would be told to make it state().
	const key = writtenKey ?? derivedStorageKey(input.name);
	const fallback = writtenFallback ?? '';

	const sharedDefinition = input.scope?.sharedDefinitionId
		? input.state.graph.sharedDefinitions.find(
				(definition) => definition.id === input.scope?.sharedDefinitionId,
			)
		: undefined;
	if (sharedDefinition?.scope === 'subtree' || sharedDefinition?.scope === 'container') {
		input.state.graph.diagnostics.push(
			sharedStorageScopeDiagnostic({
				definitionName: sharedDefinition.name,
				scope: sharedDefinition.scope,
				key,
				span: sourceSpan(input.init, input.state.filename),
			}),
		);
		return;
	}

	const binding: SemanticGraphBinding & { readonly initialValueKnown: true } = {
		id: storageGraphId(key),
		name: input.name,
		kind: 'state',
		...input.scope,
		declarationKind: input.declarationKind,
		writable: input.declarationKind === 'let',
		valueKind: 'scalar',
		initialValue: fallback,
		initialValueKnown: true,
		storage: { key },
		sourceSpan: input.id ? sourceSpan(input.id, input.state.filename) : undefined,
	};
	input.state.graph.graphBindings.push(binding);
}

export function storageGraphId(key: string): string {
	return `storage:${key}`;
}

/** What a starting value that is not text is, and how to write it as text. */
function writtenValue(
	node: Node | undefined,
	source: string,
): { readonly kind: StorageFallbackKind; readonly text: string } {
	const value = node && unwrap(node);
	const digits = value?.type === 'UnaryExpression' && value.operator === '-' ? value.argument : value;
	if (digits?.type === 'Literal' && typeof digits.value === 'number')
		return { kind: 'number', text: expressionSource(value!, source) };
	if (value?.type === 'Literal' && typeof value.value === 'boolean')
		return { kind: 'boolean', text: String(value.value) };
	if (value?.type === 'ArrayExpression') return { kind: 'list', text: '[]' };
	if (value?.type === 'ObjectExpression') return { kind: 'object', text: '{}' };
	return { kind: 'other', text: '' };
}

function stringLiteral(node: Node | undefined): string | null {
	return node?.type === 'Literal' && typeof node.value === 'string' ? node.value : null;
}
