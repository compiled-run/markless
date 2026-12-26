type TextUpdateContext = {
	readonly domUpdate?: {
		readonly hostNodeId: string;
		readonly target?: { readonly kind?: string; readonly textNode?: number };
	};
	readonly value?: unknown;
};

export function marklessUpdateText(
	context: TextUpdateContext,
	fallbackHostNodeId: string,
): {
	readonly type: 'setText';
	readonly locator: string;
	readonly value: unknown;
	readonly node?: (host: unknown) => unknown;
} {
	const locator = context.domUpdate?.hostNodeId ?? fallbackHostNodeId;
	if (!locator) {
		throw Object.assign(new Error('MARKLESS_TEXT_UPDATE_RECORD_MISSING'), {
			code: 'MARKLESS_TEXT_UPDATE_RECORD_MISSING',
			site: 'text-record',
		});
	}
	// Composition narrows a child's whole-element `{children}` text to its first (0) or last (-1) node.
	const at = context.domUpdate?.target?.textNode;
	return {
		type: 'setText',
		locator,
		value: context.value,
		node:
			at === undefined
				? undefined
				: (host) => {
						const parent = host as Element;
						const found = at ? parent.lastChild : parent.firstChild;
						return found?.nodeType === 3
							? found
							: parent.insertBefore(parent.ownerDocument.createTextNode(''), at ? null : found);
					},
	};
}
