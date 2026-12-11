/**
 * Written into a page as text (no imports): once the page has loaded and is idle, preloads the files its controls will
 * read, in order, until the next one would pass the budget. Nothing on Save-Data, in a hidden tab, or on a link the
 * browser reports slower than 4G; without that report, `withoutConnectionInfo` decides.
 */
export function fetchFilesAtIdle(
	files: readonly (readonly [href: string, bytes: number])[],
	budget: number,
	withoutConnectionInfo: boolean,
) {
	const connection = (
		navigator as Navigator & { connection?: { effectiveType?: string; saveData?: boolean } }
	).connection;
	const allowed = () =>
		!connection?.saveData &&
		document.visibilityState !== 'hidden' &&
		(connection ? connection.effectiveType === '4g' : withoutConnectionInfo);
	const fetchWithinBudget = () => {
		if (!allowed()) return;
		let spent = 0;
		for (const [href, bytes] of files) {
			spent += bytes;
			if (spent > budget) return;
			const link = document.createElement('link');
			link.rel = 'preload';
			link.as = 'fetch';
			link.href = href;
			link.crossOrigin = 'anonymous';
			link.fetchPriority = 'low';
			document.head.append(link);
		}
	};
	const whenIdle = () =>
		'requestIdleCallback' in window
			? requestIdleCallback(fetchWithinBudget)
			: setTimeout(fetchWithinBudget, 1);
	if (document.readyState === 'complete') whenIdle();
	else addEventListener('load', whenIdle, { once: true });
}
