// The words on the two drawn screens (guide-github.ts) and where each one's middle left sits, in the drawings' units. What Cloudflare calls them is in scripts/guides/cloudflare-builds.txt.
interface Words {
	readonly says: string;
	readonly at: readonly [x: number, y: number];
	readonly look?: 'title' | 'bold' | 'quiet' | 'type';
	/** Said as the reader's own package manager says it. */
	readonly run?: true;
}

export const GITHUB: Readonly<Record<'settings' | 'connect', readonly Words[]>> = {
	settings: [
		{ says: 'my-app', at: [6, 20], look: 'title' },
		{ says: 'Deployments', at: [7, 30], look: 'quiet' },
		{ says: 'Settings', at: [37.6, 30], look: 'bold' },
		{ says: 'Builds', at: [6, 46.4], look: 'bold' },
		{ says: 'Git repository', at: [10, 60.4] },
		{ says: 'Connect', at: [70, 60.4], look: 'bold' },
	],
	connect: [
		{ says: 'Git repository', at: [6, 18.2] },
		{ says: 'your-name/my-app', at: [9, 26.4], look: 'type' },
		{ says: 'Build command', at: [6, 36.2] },
		{ says: 'npm run build', at: [9, 45.4], look: 'type', run: true },
		{ says: 'Deploy command', at: [6, 56.2] },
		{ says: 'npx wrangler deploy', at: [9, 64.4], look: 'type' },
	],
};
