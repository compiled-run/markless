// Divides the unit test files over CI's unit jobs by how long they take; Vitest's own division gives each job as many files, not as much work.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import { UNIT_PROJECTS } from './unit-projects.mjs';

const hash = (file: string) => createHash('sha1').update(file).digest('hex');

/** The recorded files longest first, each to the job with the least work so far. */
function recordedJobs(recorded: Readonly<Record<string, number>>, count: number): Map<string, number> {
	const work = Array.from({ length: count }, () => 0);
	const jobs = new Map<string, number>();
	const order = Object.entries(recorded)
		.map(([file, ms]) => ({ file, ms, tie: hash(file) }))
		.sort((a, b) => b.ms - a.ms || (a.tie < b.tie ? -1 : 1));
	for (const { file, ms } of order) {
		const least = work.indexOf(Math.min(...work));
		work[least]! += ms;
		jobs.set(file, least);
	}
	return jobs;
}

/**
 * Each file's job depends only on its own name and the recorded times, so adding, renaming or deleting a test file
 * moves no other. A file's time depends on which files share its job, and the CPU budget compares runs by those times.
 */
export function divide(
	files: readonly string[],
	count: number,
	recorded: Readonly<Record<string, number>>,
): string[][] {
	const known = recordedJobs(recorded, count);
	const jobs = Array.from({ length: count }, () => [] as string[]);
	for (const file of files)
		jobs[known.get(file) ?? Number.parseInt(hash(file).slice(0, 8), 16) % count]!.push(file);
	return jobs;
}

export class UnitSequencer extends BaseSequencer {
	override async shard(specs: TestSpecification[]): Promise<TestSpecification[]> {
		if (!specs.every((spec) => UNIT_PROJECTS.includes(spec.project.name)))
			return super.shard(specs);
		const { root, shard } = this.ctx.config;
		const times = JSON.parse(readFileSync(new URL('./unit-times.json', import.meta.url), 'utf8'));
		const byFile = new Map(specs.map((spec) => [relative(root, spec.moduleId), spec]));
		return divide([...byFile.keys()], shard!.count, times.files)[shard!.index - 1]!.map(
			(file) => byFile.get(file)!,
		);
	}
}
