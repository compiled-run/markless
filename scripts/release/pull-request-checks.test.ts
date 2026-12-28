// ci.yml runs the checks a release makes before it publishes on every change that can break them.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { parse } from 'yaml';

type Step = { readonly id?: string; readonly if?: string; readonly run?: string };

const steps = (workflow: string, job: string): readonly Step[] =>
	parse(readFileSync(new URL(`../../.github/workflows/${workflow}`, import.meta.url), 'utf8')).jobs[job].steps;
const decide = steps('ci.yml', 'agent-files').find(({ id }) => id === 'release-files')!;
const CHANGED = "steps.release-files.outputs.changed == 'true'";

let repo = '';
/** A commit hook exports GIT_DIR and GIT_INDEX_FILE, which would point these commands at the real repository. */
const withoutGit = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
const git = (...args: string[]) =>
	execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd: repo, encoding: 'utf8', env: withoutGit(), stdio: 'pipe' });

/** What the step answers for a commit that changes `path`, on top of a commit with the same files. */
function answer(path: string, base = 'HEAD^1'): string {
	writeFileSync(join(repo, path), `${Math.random()}`);
	git('commit', '-qam', path);
	const output = join(repo, '.git/output');
	writeFileSync(output, '');
	execFileSync('bash', ['-e', '-c', decide.run!], { cwd: repo, env: { ...withoutGit(), BASE: base, GITHUB_OUTPUT: output }, stdio: 'pipe' });
	return readFileSync(output, 'utf8').trim();
}

beforeAll(() => {
	repo = mkdtempSync(join(tmpdir(), 'markless-release-files-'));
	git('init', '-q');
	for (const path of ['package.json', 'packages/web/package.json', 'packages/web/src/index.ts', 'pnpm-workspace.yaml', 'scripts/release/cut.mjs']) {
		mkdirSync(dirname(join(repo, path)), { recursive: true });
		writeFileSync(join(repo, path), '');
	}
	git('add', '-A');
	git('commit', '-qm', 'start');
});

afterEach(() => vi.unstubAllEnvs());
afterAll(() => rmSync(repo, { recursive: true, force: true }));

test.each(['package.json', 'packages/web/package.json', 'pnpm-workspace.yaml', 'scripts/release/cut.mjs'])('a change to %s runs the release checks', (path) => {
	expect(answer(path)).toBe('changed=true');
});

test('a change to a source file does not', () => {
	expect(answer('packages/web/src/index.ts')).toBe('changed=false');
});

test('a base that cannot be read runs them', () => {
	expect(answer('packages/web/src/index.ts', 'f'.repeat(40))).toBe('changed=true');
});

test('inside a commit hook the commands stay in the scratch repository', () => {
	vi.stubEnv('GIT_DIR', join(repo, 'hook/.git'));
	vi.stubEnv('GIT_INDEX_FILE', join(repo, 'hook/.git/index'));
	expect(git('rev-parse', '--absolute-git-dir').trim()).toBe(join(realpathSync(repo), '.git'));
	expect(answer('packages/web/src/index.ts')).toBe('changed=false');
});

test('the release checks are the ones release.yml makes, after the same build', () => {
	const checks = steps('ci.yml', 'agent-files').filter((step) => step.if === CHANGED).map(({ run }) => run);
	expect(checks).toEqual(['pnpm build', 'node scripts/release/verify-publish-ready.mjs --all', 'node scripts/release/verify-packed-manifests.mjs']);
	const release = steps('release.yml', 'release').map(({ run }) => run);
	expect(release.filter((run) => checks.includes(run))).toEqual(checks);
});
