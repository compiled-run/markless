// Runs Dragon's style command on a component's style input and returns the export. Dragon is a checkout named by
// MARKLESS_DRAGON_DIR (else the runner's own at the pin), never a package dependency; dragon.json pins the commit it must contain.
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { arch, homedir, platform, release, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { cacheRoot, markCacheUsed } from '../harness/tools.ts';
import pin from '../../dragon.json' with { type: 'json' };

const execFileAsync = promisify(execFile);

/** The Dragon package script that turns `markless.native-style-input/0` into `dragon.native-style-export/1`. */
export const DRAGON_STYLE_SCRIPT = 'markless:style-export';

/** The Dragon package script that writes, for each pair of paths it is given, the plan text's build reading (a scanned plan). */
export const DRAGON_PLAN_SCAN_SCRIPT = 'markless:plan-scan';

/** Whether an export carries Dragon's layout plan: none, a phone's, or one for a Mac window (Dragon's `--plan-reach mac`). */
export type StylePlan = boolean | 'mac';

/** The Dragon repository and the master commit this Markless builds against; CI checks Dragon out at this commit. */
export const DRAGON_PIN: { readonly repository: string; readonly commit: string } = pin;

/** The runner's own Dragon checkout at `commit`, which no agent works in; `ensurePinnedDragon` makes it. */
export const pinnedDragonDir = (commit: string = DRAGON_PIN.commit): string =>
	join(cacheRoot(), 'dragon', commit);

export const dragonDir = (): string => process.env.MARKLESS_DRAGON_DIR ?? pinnedDragonDir();

/** The local Dragon clone the pinned checkouts are worktrees of: MARKLESS_DRAGON_REPO, or ~/dev/open-source/dragon. */
export const dragonSource = (): string =>
	process.env.MARKLESS_DRAGON_REPO ?? join(homedir(), 'dev', 'open-source', 'dragon');

/** The folder in the clone's git directory that a process holds while it runs `git worktree` there. */
export const WORKTREE_LOCK = 'markless-worktree.lock';
/** A lock held longer than this was left by a process that died holding it. */
export const WORKTREE_LOCK_STALE_MS = 10 * 60 * 1000;

// git worktree add, remove and repair read and write the clone's worktrees/ at once unsafely, and two phone jobs can make a checkout together.
async function underWorktreeLock<T>(gitDir: string, step: () => Promise<T>): Promise<T> {
	const lock = join(gitDir, WORKTREE_LOCK);
	const token = `${process.pid}-${randomUUID()}`;
	for (;;) {
		// Made just before each try, so a lock taken after a long wait starts its stale age now.
		const mine = mkdtempSync(`${lock}.`);
		writeFileSync(join(mine, 'token'), token);
		try {
			renameSync(mine, lock);
			break;
		} catch (error) {
			rmSync(mine, { recursive: true, force: true });
			const code = (error as NodeJS.ErrnoException).code;
			if (code !== 'ENOTEMPTY' && code !== 'EEXIST') throw error;
		}
		const held = lockToken(lock);
		let age = 0;
		try {
			age = Date.now() - statSync(lock).mtimeMs;
		} catch {}
		// Age, not the owner's pid, marks a lock its owner died holding: a pid can be reused, and a worktree step takes seconds.
		if (held !== undefined && age > WORKTREE_LOCK_STALE_MS) releaseLock(lock, held);
		else await new Promise((resolve) => setTimeout(resolve, 50));
	}
	try {
		return await step();
	} finally {
		releaseLock(lock, token);
	}
}

const lockToken = (dir: string): string | undefined => {
	try {
		return readFileSync(join(dir, 'token'), 'utf8');
	} catch {
		return undefined;
	}
};

// Moved aside before it is deleted, so a lock another process takes meanwhile is never emptied; one not holding `token` goes back.
function releaseLock(lock: string, token: string): void {
	const moved = `${lock}.released-${randomUUID()}`;
	try {
		renameSync(lock, moved);
	} catch {
		return;
	}
	if (lockToken(moved) === token) rmSync(moved, { recursive: true, force: true });
	else
		try {
			renameSync(moved, lock);
		} catch {
			rmSync(moved, { recursive: true, force: true });
		}
}

/**
 * Makes `pinnedDragonDir(commit)` a detached worktree of `source` at `commit` unless it already is one, fetching the commit
 * from the clone's origin when the clone lacks it. Two callers at once each build their own worktree and the first to move
 * it into place wins; the other removes its own.
 */
export async function ensurePinnedDragon(
	commit: string = DRAGON_PIN.commit,
	source: string = dragonSource(),
): Promise<string> {
	const dir = pinnedDragonDir(commit);
	if (existsSync(join(dir, '.git'))) return dir;
	if (!existsSync(join(source, '.git')))
		throw new Error(
			`no Dragon clone at ${source} to check ${DRAGON_PIN.repository}@${commit} out from; set MARKLESS_DRAGON_REPO to one, or MARKLESS_DRAGON_DIR to a checkout`,
		);
	// A GIT_DIR inherited from a hook would point every command at that hook's repository instead of the clone.
	const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
	const git = (args: string[]) => execFileAsync('git', ['-C', source, ...args], { encoding: 'utf8', env });
	const gitDir = resolve(source, (await git(['rev-parse', '--git-common-dir'])).stdout.trim());
	const worktree = (args: string[]) => underWorktreeLock(gitDir, () => git(['worktree', ...args]));
	try {
		await git(['cat-file', '-e', `${commit}^{commit}`]);
	} catch {
		await git(['fetch', '--quiet', 'origin', commit]);
	}
	mkdirSync(dirname(dir), { recursive: true });
	const building = mkdtempSync(join(dirname(dir), `${commit}.`));
	// A checkout that is never moved into place is removed, whichever step failed, so a failed attempt leaves nothing behind.
	const discard = async () => {
		await worktree(['remove', '--force', building]).catch(() => undefined);
		rmSync(building, { recursive: true, force: true });
	};
	try {
		await worktree(['add', '--quiet', '--detach', building, commit]);
		// Dragon's packages import one another by name, so the checkout is usable only once its workspace links are installed.
		await execFileAsync('pnpm', ['install', '--frozen-lockfile', '--prefer-offline', '--silent'], {
			cwd: building,
			env,
			encoding: 'utf8',
			maxBuffer: 64 * 1024 * 1024,
		});
		// A rename fails when another caller's checkout is already in place (git worktree move would nest inside it).
		renameSync(building, dir);
	} catch (error) {
		await discard();
		if (!existsSync(join(dir, '.git'))) throw error;
		return dir;
	}
	await worktree(['repair', dir]);
	return dir;
}

/** The Dragon checkout for this process: MARKLESS_DRAGON_DIR when set, else the runner's pinned one, made if missing. */
export async function prepareDragonDir(): Promise<string> {
	return process.env.MARKLESS_DRAGON_DIR ?? (await ensurePinnedDragon());
}

/** Throws unless the checkout at `dir` has the package script `script` and contains the pinned Dragon commit. */
function assertDragonScript(dir: string, script: string): void {
	const manifest = join(dir, 'package.json');
	const scripts = existsSync(manifest)
		? ((JSON.parse(readFileSync(manifest, 'utf8')) as { scripts?: Record<string, string> })
				.scripts ?? {})
		: {};
	if (!scripts[script])
		throw new Error(
			`${dir} has no \`${script}\` script; set MARKLESS_DRAGON_DIR to a Dragon checkout at ${DRAGON_PIN.repository}@${DRAGON_PIN.commit}`,
		);
	assertDragonPin(dir);
}

/** Throws unless the checkout at `dir` contains the pinned Dragon commit. */
export function assertDragonPin(dir: string = dragonDir()): void {
	try {
		execFileSync('git', ['-C', dir, 'merge-base', '--is-ancestor', DRAGON_PIN.commit, 'HEAD'], {
			stdio: 'ignore',
		});
	} catch {
		throw new Error(
			`${dir} does not contain ${DRAGON_PIN.repository}@${DRAGON_PIN.commit} (packages/mobile/dragon.json); check out that commit or a later one and set MARKLESS_DRAGON_DIR to it`,
		);
	}
}

/** Part of every style export cache key; bumped when what the key covers or the cached folder's layout changes. */
export const STYLE_EXPORT_CACHE_FORMAT = 'style-export-cache/3';

const repoRoot = resolve(import.meta.dirname, '../../../..');

/**
 * The path Dragon is given for an input: relative to the checkout's root when the input is inside it, so the export (which names
 * its input, and digests that name) is the same in every checkout; absolute otherwise.
 */
export function styleInputName(inputPath: string, root: string = repoRoot): string {
	const name = relative(root, resolve(inputPath));
	return name === '..' || name.startsWith(`..${sep}`) || isAbsolute(name) ? resolve(inputPath) : name;
}

/** The machine's fonts Dragon measures with, as the Dragon checkout itself finds them: the iOS simulator runtime and the Android image. */
export type DragonMachineFonts = { readonly ios: string; readonly android: string };

// Runs in the Dragon checkout, so the runtime and the image are the ones its own code picks.
const MACHINE_FONTS_PROGRAM = `
import { statSync } from 'node:fs';
const fact = async (read) => { try { return await read(); } catch (e) { return 'unavailable: ' + e.message; } };
const ios = await fact(async () => (await import('./packages/parity/src/system-fonts/coretext.ts')).iosRuntimeRoot().build);
const android = await fact(async () => {
	const path = (await import('./packages/parity/src/system-fonts/android.ts')).androidSystemImagePath();
	const st = statSync(path);
	return path + ' ' + st.size + ' ' + st.mtimeMs;
});
process.stdout.write(JSON.stringify({ ios, android }));
`;

const machineFontsOf = new Map<string, DragonMachineFonts>();

/** The fonts Dragon would measure with from the checkout at `dir`, read once per process. */
export function dragonMachineFonts(dir: string, env: NodeJS.ProcessEnv = process.env): DragonMachineFonts {
	const key = `${dir}\0${JSON.stringify(dragonSettings(env))}\0${env.ANDROID_HOME ?? ''}\0${env.ANDROID_SDK_ROOT ?? ''}`;
	let facts = machineFontsOf.get(key);
	if (facts === undefined) {
		facts = JSON.parse(
			execFileSync(
				process.execPath,
				['--conditions=dragon-internal', '--input-type=module', '-e', MACHINE_FONTS_PROGRAM],
				{ cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
			),
		) as DragonMachineFonts;
		machineFontsOf.set(key, facts);
	}
	return facts;
}

/** The DRAGON_* settings an export runs with; DRAGON_EXPORT_TRACE only writes stage lines to stderr. */
function dragonSettings(env: NodeJS.ProcessEnv): Array<[string, string]> {
	return Object.entries(env)
		.filter((entry): entry is [string, string] => entry[0].startsWith('DRAGON_') && entry[0] !== 'DRAGON_EXPORT_TRACE' && entry[1] !== undefined)
		.sort(([a], [b]) => (a < b ? -1 : 1));
}

type ExportedFonts = {
	readonly fonts?: ReadonlyArray<{
		readonly id: string;
		readonly file: string;
		readonly from: string;
	}>;
};
type InputFiles = {
	readonly fonts?: ReadonlyArray<{ readonly file: string }>;
	readonly images?: ReadonlyArray<{ readonly file: string }>;
};

/**
 * What Dragon's export of one input depends on: Dragon's commit, the flags and DRAGON_* settings, the machine's system fonts
 * (macOS by OS release, iOS by simulator runtime, Android by system image), the name Dragon is given for the input (the export
 * names it; styleInputName) and its bytes, and the bytes of every font and image file the input names. No key for a Dragon
 * checkout with uncommitted changes.
 */
export function styleExportKey(
	inputPath: string,
	dir: string,
	plan: StylePlan,
	env: NodeJS.ProcessEnv = process.env,
	machineFonts: (dir: string, env: NodeJS.ProcessEnv) => DragonMachineFonts = dragonMachineFonts,
	root: string = repoRoot,
): string | undefined {
	// A git hook's GIT_DIR and GIT_INDEX_FILE would point these at the hook's repository, not Dragon's.
	const gitEnv = Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith('GIT_')));
	const git = (args: string[]) =>
		execFileSync('git', ['-C', dir, ...args], {
			encoding: 'utf8',
			env: gitEnv,
			stdio: ['ignore', 'pipe', 'ignore'],
		}).trim();
	if (git(['status', '--porcelain']).length > 0) return undefined;
	const input = readFileSync(inputPath);
	const fonts = machineFonts(dir, env);
	const hash = createHash('sha256').update(
		`${STYLE_EXPORT_CACHE_FORMAT}\0${git(['rev-parse', 'HEAD'])}\0${plan}\0${JSON.stringify(dragonSettings(env))}\0${platform()} ${release()} ${arch()}\0${fonts.ios}\0${fonts.android}\0${styleInputName(inputPath, root)}\0`,
	);
	hash.update(input).update('\0');
	const named = JSON.parse(input.toString('utf8')) as InputFiles;
	for (const [kind, files] of [['font', named.fonts], ['image', named.images]] as const)
		for (const { file: name } of files ?? []) {
			const file = resolve(dirname(inputPath), name);
			hash.update(`${kind} ${name}\0`);
			hash.update(existsSync(file) ? readFileSync(file) : 'missing').update('\0');
		}
	return hash.digest('hex');
}

const cacheDir = (key: string) => join(cacheRoot(), 'style-exports', key);

/**
 * The export for one style input file from the Dragon checkout, or from the cache when the same inputs were exported before;
 * throws with Dragon's reasons when it refuses. Dragon writes the fonts it decodes beside the input, and a cached export puts
 * them back there. `plan`: each target also carries Dragon's layout plan, so a phone (or with 'mac', a Mac window) lays the page
 * out at its own size.
 */
export async function dragonStyleExport(
	inputPath: string,
	dir: string = dragonDir(),
	plan: StylePlan = false,
): Promise<Uint8Array> {
	assertDragonScript(dir, DRAGON_STYLE_SCRIPT);
	const key = styleExportKey(inputPath, dir, plan);
	const inputDir = dirname(resolve(inputPath));
	if (key && existsSync(join(cacheDir(key), 'export.json'))) {
		const cached = cacheDir(key);
		markCacheUsed(cached);
		if (existsSync(join(cached, 'decoded')))
			cpSync(join(cached, 'decoded'), inputDir, { recursive: true });
		return readFileSync(join(cached, 'export.json'));
	}
	const scratch = mkdtempSync(join(tmpdir(), 'markless-style-'));
	try {
		const out = join(scratch, 'native-style.json');
		try {
			await execFileAsync(
				'pnpm',
				[
					'--silent',
					'--dir',
					resolve(dir),
					'run',
					DRAGON_STYLE_SCRIPT,
					'--',
					styleInputName(inputPath),
					out,
					...(plan ? ['--plan'] : []),
					...(plan === 'mac' ? ['--plan-reach', 'mac'] : []),
				],
				// Dragon resolves a relative input against INIT_CWD, which pnpm keeps when a caller set it.
				{ cwd: repoRoot, env: { ...process.env, INIT_CWD: repoRoot }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
			);
		} catch (error) {
			const failed = error as { stdout?: string; stderr?: string };
			throw new Error(
				`Dragon refused the styles:\n${[failed.stdout, failed.stderr].filter(Boolean).join('\n').trim()}`,
			);
		}
		const bytes = readFileSync(out);
		// Exports beside one another decode the same font to the same file, so a file is kept only when its bytes are its id.
		const decoded = ((JSON.parse(bytes.toString('utf8')) as ExportedFonts).fonts ?? [])
			.filter((font) => font.from === 'input')
			.map((font) => ({ font, bytes: readFileSync(join(inputDir, font.file)) }));
		const whole = decoded.every(
			({ font, bytes: file }) =>
				font.id === `sha256:${createHash('sha256').update(file).digest('hex')}`,
		);
		if (key && whole) {
			const staging = join(scratch, 'cache');
			mkdirSync(join(staging, 'decoded'), { recursive: true });
			for (const { font, bytes: file } of decoded) {
				const to = join(staging, 'decoded', font.file);
				mkdirSync(dirname(to), { recursive: true });
				writeFileSync(to, file);
			}
			writeFileSync(join(staging, 'export.json'), bytes);
			mkdirSync(dirname(cacheDir(key)), { recursive: true });
			try {
				renameSync(staging, cacheDir(key));
			} catch (error) {
				// Another build stored the same export first.
				if (!existsSync(join(cacheDir(key), 'export.json'))) throw error;
			}
		}
		return bytes;
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

/**
 * The scan files of `scans`, each Dragon's build reading of its plan file's text in `files`, written in one Dragon run; throws
 * with Dragon's reasons when it refuses a plan, as a phone would.
 */
export async function dragonPlanScans(
	files: ReadonlyArray<readonly [string, Uint8Array]>,
	scans: ReadonlyArray<{ readonly plan: string; readonly scan: string }>,
	dir: string = dragonDir(),
): Promise<Array<[string, Uint8Array]>> {
	if (scans.length === 0) return [];
	assertDragonScript(dir, DRAGON_PLAN_SCAN_SCRIPT);
	const texts = new Map(files);
	const scratch = mkdtempSync(join(tmpdir(), 'markless-plan-scan-'));
	try {
		const paths = scans.map(({ plan }, k) => {
			const text = join(scratch, `${k}.plan.json`);
			const bytes = texts.get(plan);
			if (bytes === undefined) throw new Error(`no plan file ${plan} among the app style's files`);
			writeFileSync(text, bytes);
			return [text, join(scratch, `${k}.plan.scan`)] as const;
		});
		try {
			await execFileAsync(
				'pnpm',
				['--silent', '--dir', resolve(dir), 'run', DRAGON_PLAN_SCAN_SCRIPT, ...paths.flat()],
				{ encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
			);
		} catch (error) {
			const failed = error as { stdout?: string; stderr?: string };
			throw new Error(
				`Dragon refused a plan:\n${[failed.stdout, failed.stderr].filter(Boolean).join('\n').trim()}`,
			);
		}
		return scans.map(({ scan }, k) => [scan, readFileSync(paths[k]![1])]);
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}
