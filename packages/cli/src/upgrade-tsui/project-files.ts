import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'pathe';
import { OLD_ENDING } from './endings.ts';

const NOT_TEXT =
	/\.(?:avif|bin|br|bmp|cur|gif|gz|icns|ico|jpe?g|keystore|lockb|mov|mp3|mp4|node|ogg|otf|pdf|png|ttf|wasm|wav|webm|webp|woff2?|zip)$/i;
const LOCKFILE =
	/(?:^|\/)(?:bun\.lock|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock)$/;
// What Markless, Vite and Vitest write to: skipped without git, and in git unless the files are tracked.
const BUILD_FOLDERS = [
	'.cache',
	'.output',
	'.vercel',
	'.vite',
	'.wrangler',
	'coverage',
	'dist',
	'node_modules',
];

export type GitState = {
	/** The repository's folder for its own files, where an unfinished run is noted. */
	readonly directory: string;
	/** The project's place in the repository, `''` at its root and `app/` below it. */
	readonly prefix: string;
	readonly changes: readonly string[];
};

export type ProjectFiles = {
	readonly git: GitState | null;
	/** Every project file, text or not. */
	readonly paths: ReadonlySet<string>;
	readonly texts: ReadonlyMap<string, string>;
	readonly problems: readonly string[];
};

let variablesOfGit: Set<string> | undefined;

/** The environment without what ties git to another repository, which a git hook sets for everything it starts. */
export function environmentForGit(): NodeJS.ProcessEnv {
	variablesOfGit ??= new Set(
		spawnSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8' }).stdout?.split(
			'\n',
		),
	);
	const tied = variablesOfGit;
	return Object.fromEntries(Object.entries(process.env).filter(([name]) => !tied.has(name)));
}

export function runGit(cwd: string, args: readonly string[], input?: string): string {
	const result = spawnSync('git', [...args], {
		cwd,
		env: environmentForGit(),
		input,
		encoding: 'utf8',
		maxBuffer: 1 << 30,
	});
	if (result.error) throw new Error(`Cannot run git: ${result.error.message}`);
	if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr.trim()}`);
	return result.stdout;
}

const records = (output: string) => output.split('\0').filter(Boolean);

export function readGitState(root: string): GitState | null {
	const env = environmentForGit();
	const inside = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], {
		cwd: root,
		env,
		encoding: 'utf8',
	});
	if (inside.error)
		throw new Error('This command needs git to tell your files from build output.');
	if (inside.stdout.trim() !== 'true') return null;
	// A project folder the surrounding repository ignores is not part of that repository.
	const ignored = spawnSync('git', ['check-ignore', '-q', '.'], { cwd: root, env });
	if (ignored.status === 0) return null;
	const [directory = '', prefix = ''] = runGit(root, [
		'rev-parse',
		'--absolute-git-dir',
		'--show-prefix',
	]).split('\n');
	return { directory, prefix, changes: records(runGit(root, ['status', '--porcelain', '-z'])) };
}

function listFiles(root: string, git: GitState | null): string[] {
	const skipped = BUILD_FOLDERS.flatMap((folder) => ['--exclude', `${folder}/`]);
	if (git)
		return records(
			runGit(root, [
				'ls-files',
				'-z',
				'--cached',
				'--others',
				'--exclude-standard',
				'--deduplicate',
				...skipped,
			]),
		);
	// An empty repository outside the project makes git read the project's own ignore files.
	const empty = mkdtempSync(join(tmpdir(), 'markless-upgrade-'));
	try {
		runGit(empty, ['init', '-q']);
		return records(
			runGit(root, [
				`--git-dir=${join(empty, '.git')}`,
				`--work-tree=${root}`,
				'ls-files',
				'-z',
				'--others',
				'--exclude-standard',
				...skipped,
			]),
		);
	} finally {
		rmSync(empty, { recursive: true, force: true });
	}
}

export function readProject(directory: string, skip: readonly string[] = []): ProjectFiles {
	const root = realpathSync(directory);
	const skipped = skip.map((folder) => `${relative(root, resolve(root, folder))}/`);
	for (const folder of skipped)
		if (!existsSync(join(root, folder)))
			throw new Error(`There is no folder ${folder} to skip.`);
	const git = readGitState(root);
	const paths = new Set<string>();
	const texts = new Map<string, string>();
	const problems: string[] = [];
	const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
	for (const path of listFiles(root, git)) {
		if (path.split('/').includes('node_modules') || path.endsWith('/')) continue;
		if (skipped.some((folder) => path.startsWith(folder))) continue;
		const stat = lstatSync(join(root, path), { throwIfNoEntry: false });
		if (!stat) continue;
		if (stat.isSymbolicLink()) {
			if (path.endsWith(OLD_ENDING))
				problems.push(`${path} is a link. Replace it with the file it points to first.`);
			continue;
		}
		if (!stat.isFile()) continue;
		paths.add(path);
		if (NOT_TEXT.test(path) || LOCKFILE.test(path)) continue;
		const bytes = readFileSync(join(root, path));
		if (bytes.subarray(0, 8000).includes(0)) continue;
		try {
			texts.set(path, decoder.decode(bytes));
		} catch {
			if (path.endsWith(OLD_ENDING)) problems.push(`${path} is not UTF-8 text.`);
		}
	}
	return { git, paths, texts, problems };
}
