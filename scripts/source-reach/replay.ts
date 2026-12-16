// Replays the newly-shipped notice over history: builds one app's source at each commit and its parent with this checkout's framework, then compares the two records.
// Usage: node scripts/source-reach/replay.ts --app <dir> --record <file under the app> --out <dir> [--overlay <dir>] <commit>...
// Run it from the repository root of a scratch worktree: it empties <dir> (all but node_modules) and extracts each commit's copy there.
import { execFileSync, spawnSync } from 'node:child_process';
import {
	copyFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { newlyShipped, type SourceReach } from '../../packages/bundler/src/build/source-reach.ts';

const args = process.argv.slice(2);
const option = (name: string) => {
	const index = args.indexOf(name);
	if (index === -1) throw new Error(`missing ${name}`);
	const [value] = args.splice(index, 2).slice(1);
	return value!;
};
const app = option('--app');
const recordPath = join(app, option('--record'));
const out = option('--out');
// Files the history no longer holds, such as licensed fonts, copied in where a commit lacks them.
const overlay = args.includes('--overlay') ? option('--overlay') : undefined;
const commits = args;
mkdirSync(out, { recursive: true });

const git = (...gitArgs: string[]) =>
	execFileSync('git', gitArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const treeOf = (commit: string) => {
	try {
		return git('rev-parse', `${commit}:${app}`);
	} catch {
		return undefined;
	}
};

const built = new Map<string, SourceReach | 'failed'>();
function recordFor(commit: string): SourceReach | 'failed' | undefined {
	const tree = treeOf(commit);
	if (!tree) return undefined;
	const known = built.get(tree);
	if (known) return known;
	// Files an earlier commit had and this one does not would otherwise stay behind and break the build.
	for (const entry of readdirSync(app))
		if (entry !== 'node_modules') rmSync(join(app, entry), { recursive: true, force: true });
	execFileSync('sh', ['-c', `git archive ${commit} ${app} | tar -x`]);
	if (overlay) cpSync(overlay, app, { recursive: true, force: false });
	const started = performance.now();
	const result = spawnSync('pnpm', ['exec', 'vp', 'build'], { cwd: app, encoding: 'utf8' });
	const seconds = (performance.now() - started) / 1000;
	const saved = join(out, `${tree}.json`);
	if (result.status === 0 && existsSync(recordPath)) {
		copyFileSync(recordPath, saved);
		built.set(tree, JSON.parse(readFileSync(saved, 'utf8')) as SourceReach);
	} else {
		writeFileSync(join(out, `${tree}.log`), `${result.stdout}\n${result.stderr}`);
		built.set(tree, 'failed');
	}
	console.error(
		`${commit.slice(0, 9)} tree ${tree.slice(0, 9)} ${built.get(tree) === 'failed' ? 'FAILED' : 'built'} in ${seconds.toFixed(1)} s`,
	);
	return built.get(tree);
}

const rows = commits.map((commit) => {
	const subject = git('log', '-1', '--format=%s', commit);
	const head = recordFor(commit);
	const base = recordFor(`${commit}^`);
	if (head === undefined) return { commit, subject, status: 'no app' };
	if (head === 'failed' || base === 'failed') return { commit, subject, status: 'build failed' };
	if (base === undefined) return { commit, subject, status: 'app created', notices: [] };
	return { commit, subject, status: 'compared', notices: newlyShipped(base, head) };
});
writeFileSync(join(out, 'replay.json'), JSON.stringify(rows, null, '\t'));
