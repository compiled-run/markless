import { expect, test } from 'vitest';
import { divide, expectedTimes } from './unit-shards.ts';

const heavy = new Set(['page-a', 'page-b', 'page-new']);
const recorded = { 'page-a': 9000, 'page-b': 5000, 'light-a': 2000 };
const expected = expectedTimes(recorded, heavy);
const files = ['page-a', 'page-b', 'page-new', 'light-a', 'light-b', 'light-new'];

test('a file without a recorded time counts as an average build or browser file, or as a short one', () => {
	expect(expected('page-a')).toBe(9000);
	expect(expected('page-new')).toBe(7000);
	expect(expected('light-new')).toBe(300);
});

test('every file runs in exactly one job, and every job divides them alike', () => {
	const jobs = divide(files, 3, expected);
	expect(jobs.flat().toSorted()).toEqual(files.toSorted());
	expect(divide(files.toReversed(), 3, expected)).toEqual(jobs);
});

test('the long files are spread over the jobs', () => {
	const jobs = divide(files, 3, expected);
	expect(jobs.map((job) => job.filter((file) => heavy.has(file)))).toEqual([
		['page-a'],
		['page-new'],
		['page-b'],
	]);
});

test('files without any known time are divided evenly by number', () => {
	const jobs = divide(['a', 'b', 'c', 'd', 'e', 'f'], 3, expectedTimes({}, new Set()));
	expect(jobs.map((job) => job.length)).toEqual([2, 2, 2]);
});
