import { marklessRowProjectionSegment, marklessSsrRowQualifiedView } from './row-qualified-view.ts';
import { marklessRowOwnerView } from './row-owner-view.ts';
import { marklessSsrComposeView } from './ssr.ts';

const compose: typeof marklessSsrComposeView = (structure, view, children, snapshots, idPrefix) =>
	marklessSsrComposeView(
		structure,
		marklessSsrRowQualifiedView(structure, view, idPrefix),
		children,
		snapshots,
		idPrefix,
	);

/** What a render-data definition carries for a component whose rows project elements, or hold a component that spreads its props. */
export const marklessRowHosts = { compose, segment: marklessRowProjectionSegment, ownerView: marklessRowOwnerView };
