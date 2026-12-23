import { marklessRowHosts } from './row-composition.ts';
import { marklessSsrFollowRowValues as follow } from './row-value-arms.ts';
import type { marklessSsrComposeView } from './ssr.ts';

const compose: typeof marklessSsrComposeView = (structure, view, children, ...rest) =>
	follow(marklessRowHosts.compose(structure, view, children, ...rest), children);

/** What a render-data definition carries for a component whose rows project elements and pass their values to a child. */
export const marklessRowValueHosts = { ...marklessRowHosts, compose, follow };
