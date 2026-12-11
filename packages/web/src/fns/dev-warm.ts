// Dev only: a page preloads what its first event can load while it sits idle; nothing it preloads runs.

/** Answers with the served URL of every module a page's first event can load, its resume module included. */
export const MARKLESS_DEV_WARM_PATH = '/__markless/warm';

/** `entry` is the resume module the page's inline resumer imports on its first event. */
export async function marklessPreloadResumeModule(entry: string): Promise<void> {
	const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '');
	const query = new URLSearchParams({ entry, page: location.href });
	const response = await fetch(`${base}${MARKLESS_DEV_WARM_PATH}?${query}`);
	if (!response.ok) return;
	const preloaded = new Set(
		[...document.querySelectorAll<HTMLLinkElement>('link[rel=modulepreload]')].map(
			(link) => link.href,
		),
	);
	for (const href of (await response.json()) as string[]) {
		const link = document.createElement('link');
		link.rel = 'modulepreload';
		link.href = href;
		if (!preloaded.has(link.href)) document.head.append(link);
	}
}
