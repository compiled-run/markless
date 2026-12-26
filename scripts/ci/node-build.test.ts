import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { parse } from 'yaml';
import { nodeBuildProblem, runningNode, workflowNodeMajors } from './node-build.mjs';

const official = {
	version: 'v24.22.3',
	execPath: '/fnm/bin/node',
	zlib: '1.3.2.1-motley-285e94b',
	sharedZlib: false,
	sharedBrotli: false,
};

test('reads the Node majors from the workflow setup-node steps', () => {
	const doc = parse(readFileSync(resolve(import.meta.dirname, '../../.github/workflows/ci.yml'), 'utf8'));
	const majors = workflowNodeMajors(doc);
	expect(majors.length).toBeGreaterThan(0);
	expect(
		workflowNodeMajors({
			jobs: {
				a: { steps: [{ uses: 'actions/setup-node@v4', with: { 'node-version': '22.x' } }] },
				b: { steps: [{ uses: 'actions/checkout@v4' }, { run: 'node -v' }] },
			},
		}),
	).toEqual([22]);
});

test('accepts an official build of the major CI runs', () => {
	expect(nodeBuildProblem(official, [24])).toBeNull();
});

test('refuses a build against the system zlib even at the same version, naming the zlib and the fix', () => {
	const problem = nodeBuildProblem(
		{ ...official, execPath: '/opt/homebrew/bin/node', zlib: '1.2.12', sharedZlib: true, sharedBrotli: true },
		[24],
	);
	expect(problem).toContain('/opt/homebrew/bin/node');
	expect(problem).toContain('zlib (1.2.12) and brotli');
	expect(problem).toContain('an official Node 24 build');
});

test('refuses a major CI does not run', () => {
	expect(nodeBuildProblem({ ...official, version: 'v22.11.0' }, [24])).toContain(
		'it is Node v22.11.0, and CI runs Node 24',
	);
});

test('reads the running binary', () => {
	const node = runningNode();
	expect(node.version).toBe(process.version);
	expect(typeof node.sharedZlib).toBe('boolean');
});
