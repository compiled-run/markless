import type { ProgramRuntime } from './index.ts';
import { FORMATTED_INDENT, pnpmReleaseAgeExemption } from './release-age.ts';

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

/**
 * The new app's own `pnpm-workspace.yaml`, the only settings file pnpm 12 reads. It also makes
 * the app its own pnpm project, so an install never walks up into an enclosing workspace.
 * The `vite` package is Vite+'s core under that name, whose version is Vite+'s own, so no `vite` peer range is checked against it.
 */
export function pnpmWorkspaceYaml(
	env: ProgramRuntime['env'],
	overrides: Readonly<Record<string, string>>,
): string {
	const block = overridesYaml(overrides);
	if (readsPeerSelectors(env)) return `${block}  'vite:peer': '*'\n${pnpmReleaseAgeExemption()}`;
	return `${block}peerDependencyRules:\n  allowAny:\n    - vite\n${pnpmReleaseAgeExemption()}`;
}

function overridesYaml(overrides: Readonly<Record<string, string>>, indent = '  '): string {
	const entries = Object.entries(overrides).map(([name, spec]) => `${indent}${name}: ${spec}\n`);
	return `overrides:\n${entries.join('')}`;
}

/** Vite+ takes an app with a `pnpm-workspace.yaml` for a pnpm app, so an npm app only says what to put in one. */
export function switchToPnpmReadme(overrides: Readonly<Record<string, string>>): string {
	return `
## Use pnpm instead of npm

pnpm doesn't read the \`overrides\` in \`package.json\`. Before the first \`pnpm install\`, create \`pnpm-workspace.yaml\` with these lines, or \`lint\` skips every \`.tsui\` file:

\`\`\`yaml
${overridesYaml(overrides, FORMATTED_INDENT)}${pnpmReleaseAgeExemption(FORMATTED_INDENT)}\`\`\`
`;
}
