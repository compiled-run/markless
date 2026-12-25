import assert from 'node:assert/strict';
import { test } from 'node:test';
import { branchLabel, defaultBase, type NewPlace, NO_PLACE, placeElsewhere, previousWorktree, PROJECT_FOLDER, sendPlace, workspaceLabel } from '../lib/new-place.ts';

const NEW: NewPlace = { mode: 'worktree', branch: null, worktree: null, fromRemote: true };
const OLD: NewPlace = { mode: 'worktree', branch: 'fix', worktree: '/w/fix', fromRemote: false };

test('the place is named as T3 names it', () => {
	assert.deepEqual([PROJECT_FOLDER, NEW, OLD].map(workspaceLabel), ['Current checkout', 'New worktree', 'Current worktree']);
	assert.equal(branchLabel(NEW, 'main', false), 'From main (remote)');
	assert.equal(branchLabel(NEW, 'origin/main', true), 'From origin/main');
	assert.equal(branchLabel(NEW, 'main', null), 'From main');
	assert.equal(branchLabel(PROJECT_FOLDER, 'main', false), 'main');
	assert.equal(branchLabel(OLD, 'fix', false), 'fix');
	assert.equal(branchLabel(NEW, '', null), 'Select ref');
});

test('a new worktree starts from the default branch, else the current one, and only from one that is listed', () => {
	const ref = (name: string, isDefault: boolean, current: boolean) => ({ name, isDefault, current });
	assert.equal(defaultBase([ref('work', false, true), ref('main', true, false)]), 'main');
	assert.equal(defaultBase([ref('other', false, false), ref('work', false, true)]), 'work');
	assert.equal(defaultBase([]), '');
});

test('the previous worktree is the latest one another thread of the project works in', () => {
	const thread = (worktreePath: string | null, usedAt: number) => ({ branch: 'b', worktreePath, usedAt });
	const threads = [thread('/w/a', 1), thread('/w/b', 3), thread(null, 6)];
	assert.equal(previousWorktree(threads, null)?.worktree, '/w/b');
	assert.equal(previousWorktree(threads, '/w/b')?.worktree, '/w/a');
	assert.equal(previousWorktree([thread(null, 6)], null), null);
});

test('another project keeps the kind of place, not the branch or the folder', () => {
	assert.deepEqual(placeElsewhere({ ...NEW, branch: 'dev' }), NEW);
	assert.deepEqual(placeElsewhere(OLD), PROJECT_FOLDER);
});

test('sending asks for the place that is shown', () => {
	const view = { ...NO_PLACE, isKnown: true, hasModes: true };
	assert.deepEqual(sendPlace({ ...view, base: 'main' }), { branch: null, worktree: null, newWorktree: null });
	assert.deepEqual(sendPlace({ ...view, place: OLD, base: 'fix' }), { branch: 'fix', worktree: '/w/fix', newWorktree: null });
	assert.deepEqual(sendPlace({ ...view, place: NEW, base: 'main' }), { branch: 'main', worktree: null, newWorktree: { base: 'main', fromRemote: true } });
	assert.ok('refusal' in sendPlace({ ...view, place: NEW, base: '' }));
	assert.deepEqual(sendPlace({ ...view, hasModes: false, place: NEW }), { branch: null, worktree: null, newWorktree: null });
});
