import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { VcsRef, VcsStatusResult } from '@t3tools/contracts';
import { isClosedFor, withClosed } from '../lib/details-card.ts';
import { branchRows, branchTarget, changesTotals, defaultBranchQuestion, elapsed, gitMenu, gitNotice, NO_WRITING, quickAction } from '../lib/git-rules.ts';
import { isRepositoryPath } from '../lib/publish-path.ts';

// The cases of T3 Code's GitActionsControl.logic.test.ts and BranchToolbar.logic.test.ts (MIT) come first in each group.
function status(over: Partial<VcsStatusResult> = {}): VcsStatusResult {
	return {
		isRepo: true,
		hasPrimaryRemote: true,
		isDefaultRef: false,
		refName: 'feature/test',
		hasWorkingTreeChanges: false,
		workingTree: { files: [], insertions: 0, deletions: 0 },
		hasUpstream: true,
		aheadCount: 0,
		behindCount: 0,
		pr: null,
		...over,
	};
}
const openRequest = { number: 13, title: 'Open PR', url: 'https://example.com/pr/13', baseRef: 'main', headRef: 'feature/test', state: 'open' } as const;
const reason = (of: VcsStatusResult, id: string) => gitMenu(of, false).find((item) => item.id === id)?.reason;

describe('the quick action', () => {
	const cases: readonly [string, Partial<VcsStatusResult>, object][] = [
		['clean and ahead with an open request pushes', { aheadCount: 3, pr: openRequest }, { kind: 'run', action: 'push', label: 'Push' }],
		['pushed but ahead of the default branch opens a request', { aheadOfDefaultCount: 1 }, { kind: 'run', action: 'create_pr', label: 'Create PR' }],
		['changes on the default branch commit and push', { isDefaultRef: true, refName: 'main', hasWorkingTreeChanges: true }, { kind: 'run', action: 'commit_push', label: 'Commit & push' }],
		['changes behind upstream only commit', { hasWorkingTreeChanges: true, behindCount: 2 }, { kind: 'run', action: 'commit', label: 'Commit' }],
		['changes behind upstream only commit, open request or not', { hasWorkingTreeChanges: true, behindCount: 2, pr: openRequest }, { kind: 'run', action: 'commit', label: 'Commit' }],
		['new commits without an upstream push and open a request', { hasUpstream: false, aheadCount: 2 }, { kind: 'run', action: 'create_pr', label: 'Push & create PR' }],
		['without a remote it publishes', { hasUpstream: false, aheadCount: 2, hasPrimaryRemote: false }, { kind: 'publish', label: 'Publish repository' }],
		['changes without a remote only commit', { hasUpstream: false, hasPrimaryRemote: false, hasWorkingTreeChanges: true }, { kind: 'run', action: 'commit' }],
		['changes on a branch go all the way to a request', { hasWorkingTreeChanges: true }, { kind: 'run', action: 'commit_push_pr', label: 'Commit, push & PR' }],
		['behind upstream it pulls', { behindCount: 2 }, { kind: 'pull', label: 'Pull' }],
		['diverged it only explains', { aheadCount: 1, behindCount: 1 }, { kind: 'hint', label: 'Sync ref', hint: 'Branch has diverged from upstream. Rebase/merge first.' }],
		['without a branch it only explains', { refName: null, hasWorkingTreeChanges: true }, { kind: 'hint', label: 'Commit' }],
		['with nothing to do it says so', {}, { kind: 'hint', label: 'Commit', hint: 'Branch is up to date. No action needed.' }],
	];
	for (const [name, over, expected] of cases) {
		test(name, () => assert.partialDeepStrictEqual(quickAction(status(over), false), expected));
	}
	test('while something runs, or before the status is known, it does nothing', () => {
		assert.equal(quickAction(status({ aheadCount: 1 }), true).kind, 'hint');
		assert.equal(quickAction(null, false).kind, 'hint');
	});
});

describe('the menu', () => {
	test('a pushed branch ahead of the default one can get a request, also with local changes', () => {
		const pushed = status({ aheadOfDefaultCount: 1 });
		assert.equal(reason(pushed, 'request'), '');
		assert.equal(reason({ ...pushed, hasWorkingTreeChanges: true }, 'request'), '');
		assert.equal(reason({ ...pushed, hasWorkingTreeChanges: true }, 'push'), 'No local commits to push.');
	});
	test('nothing is pushed while behind upstream', () => {
		assert.equal(reason(status({ hasWorkingTreeChanges: true, behindCount: 2, aheadCount: 1 }), 'push'), 'Branch is behind upstream. Pull/rebase before pushing.');
	});
	test('an open request leaves out making another; no remote offers publishing', () => {
		assert.deepEqual(gitMenu(status({ pr: openRequest }), false).map((item) => item.id), ['commit', 'push']);
		assert.deepEqual(gitMenu(status({ hasPrimaryRemote: false }), false).map((item) => item.id), ['commit', 'publish']);
	});
	test('a connection that may not write can pick nothing', () => {
		assert.ok(gitMenu(status({ hasWorkingTreeChanges: true, aheadCount: 1 }), false, false).every((item) => item.reason === NO_WRITING));
	});
	test('it says what stops it', () => {
		assert.match(gitNotice(status({ refName: null }), ''), /^Detached HEAD/);
		assert.equal(gitNotice(status({ behindCount: 1 }), ''), 'Behind upstream. Pull/rebase first.');
		assert.equal(gitNotice(status(), ''), '');
	});
});

test('the default branch is asked about in the words of the action', () => {
	const dirty = status({ isDefaultRef: true, refName: 'main', hasWorkingTreeChanges: true });
	const question = defaultBranchQuestion('commit_push', 'main', true, dirty);
	assert.equal(question.title, 'Commit & push to default ref?');
	assert.equal(question.continueLabel, 'Commit & push to main');
	assert.equal(question.refusal, '');
	assert.match(defaultBranchQuestion('push', 'main', false, dirty).refusal, /doesn't commit your changes/);
	assert.match(defaultBranchQuestion('push', 'main', false, status()).refusal, /There are no changes to commit/);
	assert.equal(defaultBranchQuestion('create_pr', 'main', false, dirty).title, 'Push & create PR from default ref?');
});

test('the change count compares with what the panel compares with', () => {
	const omitted = status({ workingTree: { files: [], filesOmitted: true, fileCount: 3, insertions: 7, deletions: 2 } });
	assert.deepEqual(changesTotals(omitted, null), { additions: 7, deletions: 2, note: 'Uncommitted' });
	assert.deepEqual(changesTotals(null, null), { additions: 0, deletions: 0, note: '' });
});

describe('branches', () => {
	const ref = (name: string, over: Partial<VcsRef> = {}): VcsRef => ({ name, current: false, isDefault: false, worktreePath: null, ...over });
	const names = (typed: string, refs = [ref('main', { current: true }), ref('feature/one')]) => branchRows(refs, typed, '/repo', () => false).map((row) => `${row.kind} ${row.name}`);

	test('a run of spaces becomes one dash in a new name', () => assert.deepEqual(names('new   branch'), ['create new-branch']));
	test('a Greek name matches however it was lowercased', () => {
		for (const typed of ['feature/ΟΣ'.toLowerCase(), 'feature/οσ']) assert.ok(names(typed, [ref('feature/ΟΣΑ')]).includes('branch feature/ΟΣΑ'));
	});
	test('a name that exists is not offered again', () => assert.deepEqual(names('main'), ['branch main']));

	const move = (over: Partial<VcsRef>, folder: string, root: string, worktree: string | null) => branchTarget(ref('x', over), folder, root, worktree);
	test("a branch checked out in another worktree moves the thread there", () => {
		assert.deepEqual(move({ isDefault: true, worktreePath: '/repo' }, '/repo/nested/packages/app', '/repo/nested', null), { checkoutFolder: '/repo', nextWorktree: '/repo', isHeldElsewhere: true });
		assert.deepEqual(move({ worktreePath: '/repo/.t3/b' }, '/repo', '', '/repo/.t3/a'), { checkoutFolder: '/repo/.t3/b', nextWorktree: '/repo/.t3/b', isHeldElsewhere: true });
	});
	test("a branch in the project's own checkout moves the thread back", () => {
		for (const [folder, worktree, root] of [['/repo', '/repo/.t3/a', '/repo'], ['/repo/packages/app', '/repo/.t3/a', '/repo'], ['/repo/packages/app', null, '/repo'], ['/repo/packages/app', '/repo/.t3/a', ''], ['/repo/packages/app', null, '']] as const)
			assert.deepEqual(move({ isDefault: true, worktreePath: '/repo' }, folder, root, worktree), { checkoutFolder: '/repo', nextWorktree: null, isHeldElsewhere: worktree !== null });
	});
	test('any other branch is checked out in the worktree at hand', () => {
		assert.deepEqual(move({}, '/repo', '', '/repo/.t3/a'), { checkoutFolder: '/repo/.t3/a', nextWorktree: '/repo/.t3/a', isHeldElsewhere: false });
	});
});

test('closed cards are remembered per thread', () => {
	const closed = withClosed(withClosed('', 'a b', true), 'c', true);
	assert.ok(isClosedFor(closed, 'a b') && isClosedFor(closed, 'c'));
	assert.ok(!isClosedFor(withClosed(closed, 'c', false), 'c'));
});

test('small things', () => {
	assert.deepEqual([elapsed(0, 59_999), elapsed(0, 61_000), elapsed(5000, 0)], ['59s', '1m 1s', '0s']);
	assert.deepEqual(['me/app', 'me/', '/app', 'app'].map(isRepositoryPath), [true, false, false, false]);
});
