#!/usr/bin/env node
// Holds packages/*/src to "No dependence on Node" and "Strict types" in .ruler/AGENTS.md: a changed file may not have more of what they forbid than it had at the base.

import { appendFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	createProjectGraph,
	loadProjectGraph,
} from '../../packages/analyzer/test-support/project-graph.ts';
import { baseOnMain, changedFiles, gitIn } from './source-rules-base.ts';
import {
	HOST_FILE,
	checkAgainstBase,
	coveredFiles,
	findRuleBreaks,
	isCovered,
	remainingOf,
} from './source-rules.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const USAGE = `usage: node scripts/ci/source-rules.mjs [--base <rev>] [--json]

  (no flag)     compare packages/*/src with the newest commit of main it is built on
  --base <rev>  compare with <rev> instead
  --json        print everything the rules forbid that is there today, with its line`;

const git = gitIn(repoRoot);

/** What each changed file had at the base, under the path it has now. */
async function remainingAt(base, changed) {
	const had = changed.filter(([before]) => before !== null);
	const covered = had.map(([before]) => before).filter(isCovered);
	const graph = await createProjectGraph({
		files: new Map(covered.map((path) => [path, git('show', `${base}:${path}`)])),
		tracked: new Set(covered),
		packages: [],
	});
	const remaining = remainingOf(findRuleBreaks(graph, HOST_FILE));
	return Object.fromEntries(had.map(([before, now]) => [now ?? before, remaining[before] ?? {}]));
}

async function main(args) {
	if (args.includes('--help')) {
		console.log(USAGE);
		return 0;
	}
	const { graph } = await loadProjectGraph(repoRoot);
	const findings = findRuleBreaks(graph, HOST_FILE);
	if (args.includes('--json')) {
		console.log(JSON.stringify(findings, null, '\t'));
		return 0;
	}
	const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : baseOnMain(git);
	const changed = changedFiles(git, base);
	const touched = new Set(changed.map(([, now]) => now));
	const problems = checkAgainstBase(
		findings.filter(({ file }) => touched.has(file)),
		await remainingAt(base, changed),
	);
	for (const { file, line, message } of problems)
		console.error(`::error file=${file}${line ? `,line=${line}` : ''}::${file} ${message}`);

	const count = (rule) => findings.filter((finding) => finding.rule === rule).length;
	const nodeFiles = new Set(
		findings.filter(({ rule }) => rule === 'node').map(({ file }) => file),
	).size;
	const left = `${nodeFiles} files that use Node, ${count('any')} \`any\`, ${count('asUnknownAs')} \`as unknown as\`, ${count('openShape')} open shapes`;
	console.log(`source rules: left in ${coveredFiles(graph).length} source files: ${left}`);
	if (process.env.GITHUB_STEP_SUMMARY)
		appendFileSync(
			process.env.GITHUB_STEP_SUMMARY,
			`### Node use and loose types left in \`packages/*/src\`\n\n${left}.\n`,
		);
	if (problems.length) console.error(`source rules: this change adds ${problems.length}`);
	return problems.length ? 1 : 0;
}

main(process.argv.slice(2)).then(
	(code) => process.exit(code),
	(error) => {
		console.error(error);
		process.exit(2);
	},
);
