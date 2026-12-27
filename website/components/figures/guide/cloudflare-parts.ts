// What Cloudflare has beyond the guide, a row for each place in the guide, and where to go when it ends: the job in plain words, the product's own name, and its docs. `art` is a drawing from scripts/example-art/guide-cloudflare.ts.
const DOCS = 'https://developers.cloudflare.com/';

export const CLOUDFLARE_PARTS = {
	care: [
		{ art: 'address', job: 'Use your own web address', name: 'Custom domains', href: DOCS + 'workers/configuration/routing/custom-domains/' },
		{ art: 'logs', job: 'See what went wrong', name: 'Workers Logs', href: DOCS + 'workers/observability/logs/workers-logs/' },
		{ art: 'turnstile', job: 'Keep bots out', name: 'Turnstile', href: DOCS + 'turnstile/' },
	],
	save: [
		{ art: 'd1', job: 'Keep messages and people', name: 'D1', href: '/router/databases' },
		{ art: 'r2', job: 'Keep photos people upload', name: 'R2', href: DOCS + 'r2/' },
	],
	background: [
		{ art: 'queues', job: 'Email all 30 friends', name: 'Queues', href: DOCS + 'queues/' },
		{ art: 'cron', job: 'Remind everyone the night before', name: 'Cron Triggers', href: DOCS + 'workers/configuration/cron-triggers/' },
		{ art: 'containers', job: 'Turn the photos into a video', name: 'Containers', href: DOCS + 'containers/' },
	],
	next: [
		{ art: 'pages', job: 'Turn files into pages', name: 'The next guide', href: '/router/pages' },
		{ art: 'free', job: 'See what you get for free', name: "Cloudflare's prices", href: DOCS + 'workers/platform/pricing/' },
	],
	code: [
		{ art: 'live', job: 'Keep everyone in sync, live', name: 'Durable Objects', href: DOCS + 'durable-objects/' },
		{ art: 'ai', job: 'Add AI to your app', name: 'Workers AI', href: DOCS + 'workers-ai/' },
		{ art: 'hyperdrive', job: 'Speed up a database you have', name: 'Hyperdrive', href: DOCS + 'hyperdrive/' },
	],
} as const;
