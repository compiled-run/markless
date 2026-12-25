import type { OverlayHiddenBoundRoot } from '../overlay-handoff.ts';

const MARKED = '[overlay]';

type OverlayModule = Pick<typeof import('./overlay.ts'), 'installOverlayBehavior'>;

/** Starts the overlay behaviour for a root: at once when it holds a marked element, else when the browser first adds one. */
export function marklessInstallOverlay(
	root: Element,
	load: () => Promise<OverlayModule>,
): Promise<(() => void) | undefined> | (() => void) | undefined {
	const install = () => load().then((overlay) => overlay.installOverlayBehavior(root));
	if (root.querySelector(MARKED)) return install();
	if (typeof MutationObserver === 'undefined') return undefined;
	let installed: Promise<(() => void) | undefined> | undefined;
	const arrivals = new MutationObserver((records) => {
		const marked = records
			.flatMap((record) => Array.from(record.addedNodes))
			.flatMap((node) =>
				node instanceof HTMLElement
					? [...(node.matches(MARKED) ? [node] : []), ...node.querySelectorAll<HTMLElement>(MARKED)]
					: [],
			);
		if (marked.length === 0) return;
		arrivals.disconnect();
		// One that arrives hidden may be shown before the behaviour has loaded, which then takes it as open.
		(root as OverlayHiddenBoundRoot).__marklessOverlayHiddenBound = marked.filter((element) => element.hidden);
		installed = install();
	});
	arrivals.observe(root, { childList: true, subtree: true });
	return () => {
		arrivals.disconnect();
		void installed?.then((teardown) => teardown?.());
	};
}
