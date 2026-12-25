// Nitro looks for these from the app and installs a missing one mid-build, which CI refuses.
const BROUGHT_ALONG = ['unstorage', 'unenv', 'db0'];

/** Nitro's `deps.paths`: the packages Nitro loads on demand, as @markless/router installed them; an app's own path wins. */
export function nitroPackagePaths(own: Record<string, string> = {}): Record<string, string> {
	const paths = BROUGHT_ALONG.map((name) => [name, import.meta.resolve(name)] as const);
	return { ...Object.fromEntries(paths), ...own };
}
