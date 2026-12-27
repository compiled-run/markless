import { join } from 'pathe';
import { parse as parseYaml } from 'yaml';
import type { ProgramFileSystem, ProgramRuntime } from './index.ts';
import type { EnclosingWorkspace } from './workspace.ts';

const RELEASED_WITH_THE_CLI = ['@markless/*', 'create-markless'] as const;

/** The indent the app's own `vp fmt` writes, for the files it checks. */
export const FORMATTED_INDENT = '    ';

interface ReleaseAgeLists {
	readonly minimumReleaseAgeExclude?: unknown;
	readonly npmPreapprovedPackages?: unknown;
}

interface ReleaseAgeSetting {
	readonly manager: string;
	readonly file: string;
	readonly key: keyof ReleaseAgeLists;
}

const PNPM: ReleaseAgeSetting = {
	manager: 'pnpm',
	file: 'pnpm-workspace.yaml',
	key: 'minimumReleaseAgeExclude',
};
const YARN: ReleaseAgeSetting = {
	manager: 'Yarn',
	file: '.yarnrc.yml',
	key: 'npmPreapprovedPackages',
};

function exemption({ key }: ReleaseAgeSetting, indent = '  '): string {
	return `${key}:\n${RELEASED_WITH_THE_CLI.map((name) => `${indent}- '${name}'\n`).join('')}`;
}

function commentedExemption(setting: ReleaseAgeSetting, indent?: string): string {
	return `# ${setting.manager} holds back packages released less than a day ago. Markless's own are let through, everything else still waits.\n${exemption(setting, indent)}`;
}

/** pnpm refuses a package younger than a day, and a new app asks for the Markless versions released with this CLI. */
export function pnpmReleaseAgeExemption(indent?: string): string {
	return commentedExemption(PNPM, indent);
}

export const YARN_SETTINGS_FILE = {
	path: YARN.file,
	contents: commentedExemption(YARN, FORMATTED_INDENT),
};

/** Yarn 4.10 added the setting, and an older Yarn stops on a key it does not know. */
export function yarnReadsReleaseAge(env: ProgramRuntime['env']): boolean {
	const match = /^yarn\/(\d+)\.(\d+)\./.exec(env.npm_config_user_agent ?? '');
	if (!match) return false;
	const [major, minor] = [Number(match[1]), Number(match[2])];
	return major > 4 || (major === 4 && minor >= 10);
}

function settingFor(
	enclosing: EnclosingWorkspace,
	env: ProgramRuntime['env'],
): ReleaseAgeSetting | undefined {
	if (enclosing.flavor === 'pnpm') return PNPM;
	return enclosing.flavor === 'yarn-berry' && yarnReadsReleaseAge(env) ? YARN : undefined;
}

/** The lines a workspace's own settings lack for its package manager to accept the app on a release day. */
export async function releaseAgeNote(
	enclosing: EnclosingWorkspace,
	runtime: ProgramRuntime,
): Promise<string | undefined> {
	const setting = settingFor(enclosing, runtime.env);
	if (!setting) return undefined;
	const file = join(enclosing.root, setting.file);
	const exempt = await exemptPackages(runtime.fs, file, setting.key);
	if (RELEASED_WITH_THE_CLI.every((name) => exempt.includes(name))) return undefined;
	return (
		`${setting.manager} can refuse Markless packages released less than a day ago. ` +
		`To let only those through, add these lines to ${file}:\n\n${exemption(setting)}\n` +
		`If it already has ${setting.key}, add the two names to that list.\n`
	);
}

async function exemptPackages(
	fs: ProgramFileSystem,
	file: string,
	key: keyof ReleaseAgeLists,
): Promise<readonly unknown[]> {
	try {
		const settings = parseYaml(await fs.readFile(file)) as ReleaseAgeLists | null;
		const listed = settings?.[key];
		return Array.isArray(listed) ? listed : [];
	} catch {
		return [];
	}
}
