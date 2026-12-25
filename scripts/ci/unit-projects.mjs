// The Vitest projects CI's unit job runs, for the scripts that need their test files.
import { relative } from 'node:path';

export const UNIT_PROJECTS = ['node', 'compiler'];
/** Its test files share worker processes, so none of them may replace a module. */
export const SHARED_WORKER_PROJECT = 'compiler';

/** Each unit project's test files, repo-relative, with the globs that pick them. */
export async function unitProjects(repoRoot) {
	const { createVitest } = await import('vitest/node');
	const vitest = await createVitest(
		'test',
		{ project: [...UNIT_PROJECTS], watch: false, run: true },
		{},
		{ stdout: process.stderr, stderr: process.stderr },
	);
	try {
		return await Promise.all(
			UNIT_PROJECTS.map(async (name) => {
				const project = vitest.projects.find((candidate) => candidate.name === name);
				if (!project) throw new Error(`Vitest has no "${name}" project`);
				const { testFiles } = await project.globTestFiles();
				return {
					name,
					files: testFiles.map((file) => relative(repoRoot, file)).sort(),
					include: [...project.config.include],
					exclude: [...project.config.exclude],
				};
			}),
		);
	} finally {
		await vitest.close();
	}
}
