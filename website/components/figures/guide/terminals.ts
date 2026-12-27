// What a guide's terminal shows: each command as typed, and the lines worth looking for in what comes back, in the host's own words. Commands are written for npm; managers.ts turns them into the others.
type Line = { readonly kind: 'type' | 'says' | 'link'; readonly text: string };
const terminal = (...lines: Line[]) => ({ lines });

export const TERMINALS = {
	'databases-deploy': terminal(
		{ kind: 'type', text: 'npm run deploy' },
		{ kind: 'says', text: 'Creating new D1 Database "my-app-db"...' },
		{ kind: 'says', text: '✨ DB provisioned 🎉' },
	),
	'cloudflare-dev': terminal({ kind: 'type', text: 'npm run dev' }),
	'cloudflare-secret': terminal(
		{ kind: 'type', text: 'npm run deploy' },
		{ kind: 'type', text: 'npx wrangler secret put GOOGLE_KEY --name my-app' },
		{ kind: 'says', text: '✨ Success! Uploaded secret GOOGLE_KEY' },
	),
	'databases-install': terminal({ kind: 'type', text: 'npm install postgres' }),
	'databases-start': terminal({ kind: 'type', text: 'DATABASE_URL=postgres://your-database npm run dev' }),
};
