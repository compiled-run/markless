import type { ProtocolViewPayload } from '@markless/serializer';
import type { DomJournalEntry } from '@markless/runtime';
import { marklessMarkedText } from './fns/marked-text.ts';
import { marklessSiblingText } from './fns/sibling-text.ts';
import { marklessTextNode } from './fns/text-node.ts';

export type DomUpdateEntryInput = {
	readonly locator: string;
	readonly target: NonNullable<ProtocolViewPayload['domUpdates'][number]['target']>;
	readonly value: unknown;
};

export function createDomUpdateEntry(input: DomUpdateEntryInput): DomJournalEntry {
	if (input.target.kind === 'text') {
		const at = input.target.textNode;
		const { sibling: side, mark } = input.target;
		return {
			type: 'setText',
			locator: input.locator,
			value: textTargetValue(input.target, input.value),
			...(at !== undefined
				? { node: (host: unknown) => marklessTextNode(host, at) }
				: side !== undefined
					? { node: (host: unknown) => marklessSiblingText(host, side) }
					: mark !== undefined
						? { node: (host: unknown) => marklessMarkedText(host, mark) }
						: {}),
		};
	}

	if (input.target.kind === 'property') {
		return {
			type: 'setProp',
			locator: input.locator,
			name: input.target.name,
			value: input.value,
		};
	}

	if (input.target.kind === 'class') {
		return {
			type: 'setAttr',
			locator: input.locator,
			name: 'class',
			value: classTargetValue(input.target, input.value),
		};
	}

	if (input.target.kind === 'style') {
		return {
			type: 'setAttr',
			locator: input.locator,
			name: 'style',
			value: input.value,
		};
	}

	return {
		type: 'setAttr',
		locator: input.locator,
		name: input.target.name,
		value: input.value,
	};
}

function textTargetValue(
	target: Extract<DomUpdateEntryInput['target'], { readonly kind: 'text' }>,
	value: unknown,
): unknown {
	const mapped = conditionalTargetValue(target, value);
	if (target.prefix === undefined && target.suffix === undefined) return mapped;

	return `${target.prefix ?? ''}${mapped == null ? '' : String(mapped)}${target.suffix ?? ''}`;
}

// A class write replaces the whole attribute, so the style scopes have to be
// composed back in - a part's own ahead of the value, the module's behind it -
// or the first update strips every scoped rule off the element.
function classTargetValue(
	target: Extract<DomUpdateEntryInput['target'], { readonly kind: 'class' }>,
	value: unknown,
): unknown {
	const mapped = conditionalTargetValue(target, value);
	if (target.constantClass === undefined && target.leadingClass === undefined) return mapped;
	return [target.leadingClass, mapped, target.constantClass].filter(Boolean).join(' ');
}

function conditionalTargetValue(
	target: Extract<DomUpdateEntryInput['target'], { readonly kind: 'text' | 'class' }>,
	value: unknown,
): unknown {
	if (target.trueValue !== undefined && target.falseValue !== undefined) {
		return value ? target.trueValue : target.falseValue;
	}
	return value;
}
