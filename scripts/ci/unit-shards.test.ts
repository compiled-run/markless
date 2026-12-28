import { expect, test } from 'vitest';
import { divide } from './unit-shards.ts';

const recorded = { 'page-a': 9000, 'page-b': 5000, 'page-c': 7000, 'light-a': 2000, 'light-b': 1500 };
const files = [...Object.keys(recorded), 'page-new', 'light-c', 'light-d'];
const jobOf = (jobs: string[][]) =>
	new Map(jobs.flatMap((job, index) => job.map((file) => [file, index] as const)));

test('every file runs in exactly one job, and every job divides them alike', () => {
	const jobs = divide(files, 3, recorded);
	expect(jobs.flat().toSorted()).toEqual(files.toSorted());
	expect(jobOf(divide(files.toReversed(), 3, recorded))).toEqual(jobOf(jobs));
});

test('the recorded files are spread over the jobs by their time', () => {
	const jobs = divide(Object.keys(recorded), 3, recorded);
	expect(jobs.map((job) => job.toSorted())).toEqual([
		['page-a'],
		['light-b', 'page-c'],
		['light-a', 'page-b'],
	]);
});

test('adding, renaming or deleting a file moves no other file to another job', () => {
	const before = jobOf(divide(files, 3, recorded));
	const added = Array.from({ length: 40 }, (_, index) => `added-${index}`);
	const changes = {
		added: [...added, ...files],
		renamed: files.map((file) => (file === 'page-b' ? 'page-renamed' : file)),
		deleted: files.filter((file) => file !== 'page-a'),
	};
	for (const [change, now] of Object.entries(changes)) {
		const after = jobOf(divide(now, 3, recorded));
		for (const file of files.filter((each) => after.has(each)))
			expect(after.get(file), `${file}, one file ${change}`).toBe(before.get(file));
	}
});

test('files without a recorded time are divided about evenly by number', () => {
	const many = Array.from({ length: 1200 }, (_, index) => `packages/web/test/file-${index}.test.ts`);
	for (const job of divide(many, 4, {})) expect(Math.abs(job.length - 300)).toBeLessThan(45);
});
