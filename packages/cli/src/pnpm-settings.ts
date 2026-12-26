import type { ProgramRuntime } from './index.ts';

// pnpm 12.17 added `:peer` override selectors, pnpm 10 rejects them, and pnpm 12.28 warns on `peerDependencyRules`.
const PEER_SELECTOR_SINCE = [12, 17] as const;

function readsPeerSelectors(env: ProgramRuntime['env']): boolean {
	const match = /^pnpm\/(\d+)\.(\d+)\./.exec(env.npm_config_user_agent ?? '');
	if (!match) return true;
	const [major, minor] = [Number(match[1]), Number(match[2])];
	return (
		major > PEER_SELECTOR_SINCE[0] ||
		(major === PEER_SELECTOR_SINCE[0] && minor >= PEER_SELECTOR_SINCE[1])
	);
}

// pnpm refuses a package younger than a day, and a new app asks for the Markless versions released with this CLI.
const RELEASED_WITH_THE_CLI = `minimumReleaseAgeExclude:
  - '@markless/*'
  - create-markless
`;

/**
 * The new app's own `pnpm-workspace.yaml`, the only settings file pnpm 12 reads. It also makes
 * the app its own pnpm project, so an install never walks up into an enclosing workspace.
 * The `vite` package is Vite+'s core under that name, whose version satisfies no `vite` peer range.
 */
export function pnpmWorkspaceYaml(
	env: ProgramRuntime['env'],
	overrides: Readonly<Record<string, string>>,
): string {
	const entries = Object.entries(overrides).map(([name, spec]) => `  ${name}: ${spec}\n`);
	const block = `overrides:\n${entries.join('')}`;
	if (readsPeerSelectors(env)) return `${block}  'vite:peer': '*'\n${RELEASED_WITH_THE_CLI}`;
	return `${block}peerDependencyRules:\n  allowAny:\n    - vite\n${RELEASED_WITH_THE_CLI}`;
}
