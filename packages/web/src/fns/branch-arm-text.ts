import type { DomJournalResult } from '@markless/runtime';
import type { ProtocolBranchContentRead } from '@markless/serializer/protocol';

type Node = { readonly nodeType: number; readonly nextSibling: Node | null; readonly parentNode: { insertBefore(node: Node, before: Node | null): Node } | null; readonly ownerDocument: { createTextNode(text: string): Node } };

/** Rewrites the one text node an arm-scoped read owns, `text.node` nodes past the arm's start comment, so the arm keeps every element. */
export function branchArmTextJournal(
	branchId: string,
	text: NonNullable<ProtocolBranchContentRead['text']>,
	value: unknown,
): DomJournalResult {
	const shown =
		text.prefix === undefined && text.suffix === undefined
			? value
			: `${text.prefix ?? ''}${value == null ? '' : String(value)}${text.suffix ?? ''}`;
	return [
		{
			type: 'setText',
			locator: `branch:${branchId}:start`,
			value: shown,
			node(start: unknown) {
				let node = (start as Node).nextSibling;
				for (let at = 0; node && at < text.node; at++) node = node.nextSibling;
				// Text rendered empty has no node of its own yet.
				return node?.nodeType === 3
					? node
					: (start as Node).parentNode!.insertBefore((start as Node).ownerDocument.createTextNode(''), node);
			},
		},
	] as DomJournalResult;
}
