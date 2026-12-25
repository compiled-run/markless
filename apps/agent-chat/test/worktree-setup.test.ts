import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ThreadId, type WorktreeSetupSnapshot, type WorktreeSetupStage } from '@t3tools/contracts';
import { setupPlace, setupView } from '../lib/worktree-setup.ts';
import { initializeGT } from 'gt-i18n';

void initializeGT({ defaultLocale: 'en', locales: ['en'] });

const AT = '2026-01-01T00:00:00.000Z';
const stage = (id: WorktreeSetupStage['id'], status: WorktreeSetupStage['status'], more: Partial<WorktreeSetupStage> = {}): WorktreeSetupStage => ({ id, status, startedAt: status === 'pending' ? null : AT, endedAt: null, percent: null, detail: null, tail: [], ...more });
const snapshot = (more: Partial<WorktreeSetupSnapshot>): WorktreeSetupSnapshot => ({ threadId: ThreadId.make('t'), phase: 'running', startedAt: AT, endedAt: null, branch: 'work', baseRef: 'main', worktreePath: null, setupScript: null, stages: [], error: null, sequence: 1, ...more });

test('a running step says how far it is and since when, on this clock', () => {
	const view = setupView(snapshot({ stages: [stage('fetch', 'done', { endedAt: '2026-01-01T00:00:02.500Z' }), stage('checkout', 'running', { percent: 40 }), stage('submodules', 'skipped'), stage('agent', 'pending')] }), false, 1000, '/p');
	assert.equal(view.title, 'Setting up worktree…');
	assert.deepEqual(view.stages.map(({ label, note, took, since }) => [label, note, took, since]), [
		['Fetch base branch', '', '2.5s', 0],
		['Check out files', '40%', '', Date.parse(AT) - 1000],
		['Init submodules', 'skipped', '', 0],
		['Start agent', '', '', 0],
	]);
	assert.deepEqual(view.facts, [{ name: 'Branch', value: 'work' }, { name: 'Base', value: 'main' }]);
	assert.equal(view.mayCancel, true);
});

test('a script that failed shows its last lines, and the worktree is still ready', () => {
	const setupScript = { name: 'Install', command: 'pnpm install', terminalId: 'setup' };
	const view = setupView(snapshot({ phase: 'done', endedAt: AT, setupScript, stages: [stage('setup-script', 'failed', { tail: ['a', 'b', 'c', 'd', 'e'] })] }), true, 0, '/p');
	assert.equal(view.title, 'Worktree ready, setup script failed');
	assert.equal(view.stages[0]!.label, 'Install');
	assert.deepEqual(view.stages[0]!.output.map((line) => line.text), ['b', 'c', 'd', 'e']);
	assert.equal(view.terminalId, 'setup');
	assert.equal(view.mayCancel, false);
});

test('the setup stands where the work will, and behind the agent under the message', () => {
	const rows = (...kinds: string[]) => kinds.map((kind) => ({ kind }));
	const running = snapshot({ stages: [stage('agent', 'pending')] });
	const begun = snapshot({ phase: 'done', endedAt: '2026-01-01T00:01:00.000Z', stages: [stage('agent', 'done')] });
	assert.deepEqual(setupPlace(running, false, rows('user', 'working', 'line'), [AT]), { isBehind: false, isWork: true, at: 2, needsWorking: false });
	assert.deepEqual(setupPlace(running, false, rows('user'), [AT]), { isBehind: false, isWork: true, at: 1, needsWorking: true });
	assert.deepEqual(setupPlace(begun, true, rows('user', 'working', 'assistant'), [AT]), { isBehind: true, isWork: false, at: 1, needsWorking: false });
	// It settled during the second turn, so it stands at the end of that one.
	assert.equal(setupPlace(begun, true, rows('user', 'assistant', 'user', 'assistant'), [AT, '2026-01-01T00:00:30.000Z']).at, 4);
});
