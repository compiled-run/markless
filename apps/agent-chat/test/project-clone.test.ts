import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ProjectCloneSnapshot } from '@t3tools/contracts';
import { initializeGT } from 'gt-i18n';
import { cloneViewOf, NO_CLONE } from '../lib/project-clone.ts';

void initializeGT({ defaultLocale: 'en', locales: ['en'] });

const clone = (over: Partial<ProjectCloneSnapshot>): ProjectCloneSnapshot => ({
	projectId: 'project' as ProjectCloneSnapshot['projectId'],
	remoteUrl: 'https://example.com/someone/thing.git',
	destinationPath: '/home/me/thing',
	repository: null,
	phase: 'running',
	stage: 'receiving',
	percent: 40,
	detail: '2.1 MiB/s',
	error: null,
	startedAt: '2026-12-24T00:00:00.000Z',
	endedAt: null,
	sequence: 1,
	...over,
});

test('a clone says its stage, how far it is and how fast', () => {
	assert.deepEqual(cloneViewOf(clone({})), { phase: 'running', title: 'Cloning thing', note: 'Receiving objects · 40% · 2.1 MiB/s' });
	assert.match(cloneViewOf(clone({ stalled: true })).note, /Stalled$/);
});

test('a stopped or failed clone says why it is not there; a finished one says nothing', () => {
	assert.equal(cloneViewOf(clone({ phase: 'cancelled' })).title, 'Cancelled cloning thing');
	assert.deepEqual(cloneViewOf(clone({ phase: 'failed', error: 'fatal: not found' })), { phase: 'failed', title: 'Failed to clone thing', note: 'fatal: not found' });
	assert.equal(cloneViewOf(clone({ phase: 'done' })), NO_CLONE);
	assert.equal(cloneViewOf(undefined), NO_CLONE);
});
