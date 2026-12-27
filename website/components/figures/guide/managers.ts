// How each package manager runs the kinds of command a guide shows. Every row was run on a new app: npm 12, pnpm 12, Yarn 4, Bun 1.5, nub 0.11 and vlt 1.10.
export const MANAGERS = [
	{ id: 'npm', label: 'npm', run: 'npm run', tool: 'npx' },
	{ id: 'pnpm', label: 'pnpm', run: 'pnpm run', tool: 'pnpm dlx' },
	{ id: 'yarn', label: 'Yarn', run: 'yarn run', tool: 'yarn dlx' },
	{ id: 'bun', label: 'Bun', run: 'bun run', tool: 'bunx' },
	{ id: 'nub', label: 'nub', run: 'nub run', tool: 'nubx' },
	{ id: 'vlt', label: 'vlt', run: 'vlt run', tool: 'vlx' },
] as const;

export type Manager = (typeof MANAGERS)[number];

/** A command written for npm, as this manager runs it. */
export function commandFor({ id, run, tool }: Manager, command: string): string {
	if (command.includes('npm run ')) return command.replace('npm run', run);
	if (command.startsWith('npm install ')) return id === 'npm' ? command : command.replace('npm install', id === 'vlt' ? 'vlt install' : `${id} add`);
	if (!command.startsWith('npx ')) return command;
	// vlx keeps every flag for itself unless `--` comes first.
	return tool + (id === 'vlt' && command.includes(' -') ? ' --' : '') + command.slice('npx'.length);
}

/** The `deploy` script the Cloudflare guide adds to package.json. */
export const deployScript = (manager: Manager) => `vp build && ${commandFor(manager, 'npx wrangler deploy')}`;
