import { marklessMarkedText } from './marked-text.ts';
import { marklessTextNode } from './text-node.ts';

type ChildTextUpdateContext = {
	readonly domUpdate?: {
		readonly hostNodeId: string;
		readonly target?: {
			readonly kind?: string;
			readonly prefix?: string;
			readonly suffix?: string;
			readonly textNode?: number;
			readonly mark?: string;
		};
	};
	readonly value?: unknown;
};

/** The write of a `{children}` text: the page that wrote the content says which text node it is, so the record decides and not this code. */
export function marklessUpdateChildText(
	context: ChildTextUpdateContext,
	fallbackHostNodeId: string,
): {
	readonly type: 'setText';
	readonly locator: string;
	readonly value: unknown;
	readonly node?: (host: unknown) => unknown;
} {
	const { hostNodeId, target } = context.domUpdate ?? { hostNodeId: fallbackHostNodeId };
	const { prefix, suffix, textNode, mark } = target ?? {};
	return {
		type: 'setText',
		locator: hostNodeId,
		value: prefix || suffix ? `${prefix ?? ''}${context.value ?? ''}${suffix ?? ''}` : context.value,
		...(mark !== undefined
			? { node: (host: unknown) => marklessMarkedText(host, mark) }
			: textNode !== undefined
				? { node: (host: unknown) => marklessTextNode(host, textNode) }
				: {}),
	};
}
