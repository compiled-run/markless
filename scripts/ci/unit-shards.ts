// Divides the unit test files over CI's unit jobs by how long they take; Vitest's own division gives each job as many files, not as much work.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import { UNIT_PROJECTS } from './unit-projects.mjs';

const read = (name: string) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));

// A file too short to be recorded: starting its process is most of its cost.
const SHORT_FILE_MS = 300;

/** Milliseconds a file may take: its recorded time, else the recorded mean if it builds an app or opens a browser. */
export function expectedTimes(
	recorded: Readonly<Record<string, number>>,
	heavy: ReadonlySet<string>,
): (file: string) => number {
	const times = Object.entries(recorded).flatMap(([file, ms]) => (heavy.has(file) ? [ms] : []));
	const heavyMean = times.reduce((sum, ms) => sum + ms, 0) / Math.max(1, times.length);
	return (file) =>
		recorded[file] ?? (heavy.has(file) ? Math.max(heavyMean, SHORT_FILE_MS) : SHORT_FILE_MS);
}

/** Longest file first, each to the job with the least work so far. */
export function divide(
	files: readonly string[],
	count: number,
	expected: (file: string) => number,
): string[][] {
	const jobs = Array.from({ length: count }, () => ({ work: 0, files: [] as string[] }));
	const order = files
		.map((file) => ({
			file,
			ms: expected(file),
			tie: createHash('sha1').update(file).digest('hex'),
		}))
		.sort((a, b) => b.ms - a.ms || (a.tie < b.tie ? -1 : 1));
	for (const { file, ms } of order) {
		const least = jobs.reduce((best, job) => (job.work < best.work ? job : best));
		least.work += ms;
		least.files.push(file);
	}
	return jobs.map((job) => job.files);
}

export class UnitSequencer extends BaseSequencer {
	override async shard(specs: TestSpecification[]): Promise<TestSpecification[]> {
		if (!specs.every((spec) => UNIT_PROJECTS.includes(spec.project.name)))
			return super.shard(specs);
		const { root, shard } = this.ctx.config;
		const { tests, declared } = read('./heavy-tests.json');
		const heavy = new Set<string>([...tests, ...declared.map((entry: { test: string }) => entry.test)]);
		const expected = expectedTimes(read('./unit-times.json').files, heavy);
		const byFile = new Map(specs.map((spec) => [relative(root, spec.moduleId), spec]));
		return divide([...byFile.keys()], shard!.count, expected)[shard!.index - 1]!.map(
			(file) => byFile.get(file)!,
		);
	}
}
