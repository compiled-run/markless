// The words in the drawing of Cloudflare's dashboard and where each one's middle left sits, in the drawing's units (guide-cloudflare-dashboard.ts); `phone` is its place without the menu. What the real one said is in scripts/guides/cloudflare-dashboard.txt.
interface Words {
	readonly says: string;
	readonly at?: readonly [x: number, y: number];
	readonly phone?: readonly [x: number, y: number];
	readonly look?: 'title' | 'bold' | 'quiet' | 'send';
}

export const DASHBOARD: readonly Words[] = [
	{ says: 'Quick search…', at: [13, 28.6], look: 'quiet' },
	{ says: 'Account home', at: [13, 38.2] },
	{ says: 'Recents', at: [13, 44.6] },
	{ says: 'Domains', at: [13, 51] },
	{ says: 'Observability', at: [13, 57.4] },
	{ says: 'Build', at: [7.4, 65.6], look: 'quiet' },
	{ says: 'Compute', at: [13, 73.6] },
	{ says: 'Workers & Pages', at: [13, 80.2], look: 'bold' },
	{ says: 'Observability', at: [13, 86.8] },
	{ says: 'Workers for Platforms', at: [13, 93.2] },
	{ says: 'Workers & Pages', at: [60, 31], phone: [6, 29], look: 'title' },
	{ says: 'Create application', at: [143, 30.6], look: 'send' },
	{ says: 'Search applications', at: [68.5, 44.8], phone: [14.5, 39.8], look: 'quiet' },
	{ says: 'my-app', at: [71.6, 60.1], phone: [18, 55.1], look: 'bold' },
	{ says: 'my-app.your-name.workers.dev', at: [71.6, 66.2], phone: [18, 61.2], look: 'quiet' },
	{ says: 'View deployments', at: [63, 73.5], phone: [9, 68.5], look: 'quiet' },
];
