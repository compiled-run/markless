/**
 * Whether the server no longer has one of the build's files this page fetched, by the browser's record of the folder
 * of `file`. A script that answered 404 is in the record when its import() rejects. One the browser dropped because
 * the visitor is leaving has status 0 there (Firefox) or no entry (WebKit), and is not gone. A file is asked for only
 * where the record gives no status (WebKit) or an error that can pass; no answer counts as "still there".
 *
 * `named`: the failure named `file` itself, which is then asked for even without an entry.
 *
 * It reads only its arguments and the page and names only itself, so an inline script can embed its source.
 */
export async function buildFileGone(file: string, named: boolean): Promise<boolean> {
	const url = new URL(file, document.baseURI).href;
	const folder = url.slice(0, url.lastIndexOf('/') + 1);
	const files = new Map<string, number | undefined>(named ? [[url, undefined]] : []);
	for (const entry of performance.getEntriesByType('resource') as PerformanceResourceTiming[])
		if (entry.name.startsWith(folder)) files.set(entry.name, entry.responseStatus);
	const statuses = [...files.values()];
	if (statuses.includes(404) || statuses.includes(410)) return true;
	const there = await Promise.all(
		[...files].map(
			([name, status = 400]) =>
				status < 400 ||
				fetch(name, { method: 'HEAD', cache: 'no-store' }).then(
					(answer) => answer.ok,
					() => true,
				),
		),
	);
	return there.includes(false);
}
