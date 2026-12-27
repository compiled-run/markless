import { marklessMarkedText } from './marked-text.ts';

type ArmHost = {
	readonly childNodes: ArrayLike<{ readonly data?: string }>;
	readonly ownerDocument?: { createTextNode(data: string): unknown } | null;
};

/**
 * The text node a write owns straight inside a @try, @pending or @catch, behind
 * the comment that names it. While the block shows another part the comment is
 * not there, and this is a node off the page: the part is drawn with the newest
 * value when it comes.
 */
export function marklessTryText(host: unknown, mark: string): unknown {
	const { childNodes, ownerDocument } = host as ArmHost;
	return Array.from(childNodes).some(({ data }) => data === mark)
		? marklessMarkedText(host, mark)
		: ownerDocument!.createTextNode('');
}
