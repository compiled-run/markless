// Imported only by the resume module of a page the build found reads its query only in computed values and markup.
import { PROTOCOL_PROPS_GRAPH_NODE_ID } from '../../../serializer/src/protocol-constants.ts';
import { getAlreadyResumedPayload } from '../payload-resume-registry.ts';
import type { ResumeDomElement } from '../resume-types.ts';

type ResumeContainerEvent = (input: { readonly root: object; readonly event: 0 }) => unknown;

/**
 * Writes the address a query-only navigation moved to into the page's `url`, so its computed values and markup
 * follow it; starts the page's runtime first when no gesture has.
 */
export async function marklessFollowPageUrl(
	root: Element,
	href: string,
	resumeContainerEvent: ResumeContainerEvent,
): Promise<void> {
	const page = root as unknown as ResumeDomElement;
	if (!getAlreadyResumedPayload(page)) {
		(root as { __marklessDelegatedDispatch?: boolean }).__marklessDelegatedDispatch = true;
		await resumeContainerEvent({ root, event: 0 });
	}
	const graph = getAlreadyResumedPayload(page)?.graph;
	if (!graph || !root.isConnected) return;
	const props = graph.read(PROTOCOL_PROPS_GRAPH_NODE_ID) as object | undefined;
	graph.write({
		graphNodeId: PROTOCOL_PROPS_GRAPH_NODE_ID,
		path: [],
		value: { ...props, url: new URL(href) },
	});
	// The first write loads the code its readers run, and the next press counts on it.
	await graph.flush();
}
