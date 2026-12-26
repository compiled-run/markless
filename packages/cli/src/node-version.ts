/** The Node.js versions a new app's build tools accept: what vite-plus and Nitro both accept, pinned by a test. */
export const SUPPORTED_NODE = [
	{ major: 22, minor: 22 },
	{ major: 24, minor: 11 },
	{ major: 26, minor: 0, orNewer: true },
] as const;

export const SUPPORTED_NODE_RANGE = '^22.22.0 || ^24.11.0 || >=26.0.0';

/** Why this Node.js cannot run a new app, or null when it can. Bun reports a Node.js version but runs the app itself. */
export function unsupportedNode(versions: { node: string; bun?: string }): string | null {
	if (versions.bun) return null;
	const version = versions.node;
	const [major = 0, minor = 0] = version.replace(/^v/, '').split('.').map(Number);
	const fits = SUPPORTED_NODE.some((line) =>
		'orNewer' in line
			? major > line.major || (major === line.major && minor >= line.minor)
			: major === line.major && minor >= line.minor,
	);
	if (fits) return null;
	return `Markless needs Node.js 22.22+, 24.11+ or 26+, and this is ${version.replace(/^v?/, 'v')}. Install the latest LTS from https://nodejs.org, then run this again.`;
}
