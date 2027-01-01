// Every route's resume module: a build entry no page loads, so each module gets its chunk; dev resumes through it. An .md page holds nothing to resume.
export const mdxResumeModules = import.meta.glob('/pages/**/*.mdx', {
	query: '?markless-resume',
});
export const tsrxResumeModules = import.meta.glob('/pages/**/*.tsui', {
	query: '?markless-resume',
});
