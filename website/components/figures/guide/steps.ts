// Jobs of several small steps, for guide-map-steps.tsui and guide-setup.tsui: the new files first, then what to run. The guide's own script (scripts/guides) follows them from here.
import type { TERMINALS } from './terminals.ts';

type Step = { readonly name: string; readonly says: string } & (
	| { readonly lang: 'bash' | 'ts' | 'tsui'; readonly code: string; readonly terminal?: undefined }
	| { readonly terminal: keyof typeof TERMINALS; readonly code?: undefined }
);

export const STEPS = {
	'cloudflare-setup': {
		label: 'The two files to change',
		steps: [
			{
				name: 'vite.config.ts',
				says: 'First, say where your app is going.',
				lang: 'ts',
				code: `export default defineConfig({
	nitro: {
		preset: 'cloudflare-module',
		cloudflare: {
			wrangler: { name: 'my-app' },
		},
	},
	plugins: [markless(), router()],
	// ...
});
`,
			},
		],
	},
	'cloudflare-map': {
		label: 'Put the pizza on a map',
		steps: [
			{
				name: '.env',
				says: 'This new file keeps the key. Git leaves it out.',
				lang: 'bash',
				code: `GOOGLE_KEY=your-key
`,
			},
			{
				name: 'api/map.get.ts',
				says: 'This one asks Google for the map. Visitors never get it.',
				lang: 'ts',
				code: `import { env } from 'cloudflare:workers';

const maps =
	'https://maps.googleapis.com/maps/api';
const pizza = '1 Carmine St, NY';
const home = '1 5th Ave, NY';

export default function map() {
	const ask = new URLSearchParams({
		size: '600x400',
		markers: \`\${pizza}|\${home}\`,
		key: env.GOOGLE_KEY,
	});
	return fetch(\`\${maps}/staticmap?\${ask}\`);
}
`,
			},
			{
				name: 'pages/pizza.tsui',
				says: 'And this page shows the map.',
				lang: 'tsui',
				code: `export default function Pizza() @{
	<main>
		<h1>Where is my pizza?</h1>
		<img src="/api/map" alt="Map" />
	</main>
}
`,
			},
			{ name: 'Try it', says: 'Start your app, and open /pizza at the address it prints.', terminal: 'cloudflare-dev' },
			{ name: 'Go live', says: 'Send the page, then the key. Paste the key when it asks.', terminal: 'cloudflare-secret' },
		],
	},
} as const satisfies Record<string, { readonly label: string; readonly steps: readonly Step[] }>;
