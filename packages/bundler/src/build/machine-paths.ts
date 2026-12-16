import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, normalize } from 'pathe';

const rootsByBuildRoot = new Map<string, string[]>();

// The checkout's absolute paths: the build root and the workspace it sits in, as spelled and as resolved.
export function machinePathRoots(root: string): string[] {
	const cached = rootsByBuildRoot.get(root);
	if (cached) return cached;
	const roots = new Set<string>();
	for (const start of [normalize(root), realpathOrSelf(root)]) {
		roots.add(start);
		for (
			let directory = start;
			dirname(directory) !== directory;
			directory = dirname(directory)
		) {
			if (
				existsSync(join(directory, 'pnpm-workspace.yaml')) ||
				existsSync(join(directory, '.git'))
			) {
				roots.add(directory);
				break;
			}
		}
	}
	const found = [...roots].filter((path) => path !== '/');
	rootsByBuildRoot.set(root, found);
	return found;
}

/** `text` with every checkout path removed, as spelled raw, URI-encoded, or as a bundler-minted identifier. */
export function withoutMachinePaths(text: string, root: string | undefined): string {
	if (!root) return text;
	const asIdentifier = (value: string) => value.replace(/[^\w$]/g, '_');
	let stripped = text;
	// Paths under a root first, then a root spelled bare, as a query value like `?markless-router-root=<root>&` carries it.
	for (const suffix of ['/', '']) {
		for (const path of machinePathRoots(root)) {
			const encoded = encodeURIComponent(`${path}${suffix}`);
			for (const spelling of [
				`${path}${suffix}`,
				encoded,
				encoded.replaceAll('%', '_'),
				asIdentifier(encoded),
				asIdentifier(`${path}${suffix}`),
			])
				stripped = stripped.split(spelling).join('');
		}
	}
	return stripped;
}

/** Emitted files whose contents spell a machine path, raw, URI-encoded, or inside a bundler-minted identifier. */
export function machinePathLeaks(
	bundle: Readonly<Record<string, unknown>>,
	roots: readonly string[],
): string[] {
	const asIdentifier = (value: string) => value.replace(/[^\w$]/g, '_');
	const needles = roots.flatMap((path) => {
		const encoded = encodeURIComponent(`${path}/`);
		// A bare root ends a query value, as `?markless-router-root=<root>&` does in a source map's sources.
		const bareQueryValue = `${encodeURIComponent(path)}&`;
		return [`${path}/`, encoded, bareQueryValue, asIdentifier(encoded), asIdentifier(`${path}/`)];
	});
	const leaks: string[] = [];
	for (const [fileName, output] of Object.entries(bundle)) {
		const item = output as {
			type?: string;
			code?: string;
			source?: string | Uint8Array;
			map?: { toString(): string } | null;
		};
		const map = item.type === 'chunk' ? item.map?.toString() : undefined;
		if (map && needles.some((needle) => map.includes(needle))) leaks.push(`${fileName}.map`);
		const contents =
			item.type === 'chunk'
				? item.code
				: typeof item.source === 'string'
					? item.source
					: item.source instanceof Uint8Array
						? new TextDecoder().decode(item.source)
						: undefined;
		if (contents && needles.some((needle) => contents.includes(needle))) leaks.push(fileName);
	}
	return leaks.sort();
}

function realpathOrSelf(path: string): string {
	try {
		return normalize(realpathSync(path));
	} catch {
		return normalize(path);
	}
}
