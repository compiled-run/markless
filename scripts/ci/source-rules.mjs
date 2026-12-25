#!/usr/bin/env node
// Holds packages/*/src to "No dependence on Node" and "Strict types" in .ruler/AGENTS.md. What is left is listed in scripts/ci/source-rules-remaining.json, which only gets shorter.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';
import {
	checkAgainstList,
	checkOnlyShorter,
	coveredFiles,
	findRuleBreaks,
	remainingOf,
	shortened,
} from './source-rules.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const LIST = 'scripts/ci/source-rules-remaining.json';
const COMMENT =
	"What packages/*/src still has that .ruler/AGENTS.md forbids: per file, the Node modules and globals it uses, and how many 'any', 'as unknown as' and open shapes ('[key: string]: unknown' or 'Record<string, unknown>'). Only gets shorter: 'node scripts/ci/source-rules.mjs --write' takes out what got better and never adds. hostFile is the one file that may use the host's own features to make a build faster.";

const USAGE = `usage: node scripts/ci/source-rules.mjs [--base <rev>] [--write] [--json]

  (no flag)     check packages/*/src against ${LIST}
  --base <rev>  also fail when the list allows more than it did at <rev>
  --write       take out of the list everything that got better; writes a first list when there is none
  --json        print every finding, listed or not`;

/** One file a line, so two pull requests that clean different files seldom conflict. */
const printList = ({ hostFile, files }) =>
	[
		'{',
		`\t"$comment": ${JSON.stringify(COMMENT)},`,
		`\t"hostFile": ${JSON.stringify(hostFile)},`,
		'\t"files": {',
		Object.entries(files)
			.map(([path, entry]) => `\t\t${JSON.stringify(path)}: ${JSON.stringify(entry)}`)
			.join(',\n'),
		'\t}',
		'}',
		'',
	].join('\n');

function listAt(rev) {
	const names = execFileSync('git', ['ls-tree', '--name-only', rev, '--', LIST], {
		cwd: repoRoot,
		encoding: 'utf8',
	});
	if (!names.trim()) return null;
	const source = execFileSync('git', ['show', `${rev}:${LIST}`], {
		cwd: repoRoot,
		encoding: 'utf8',
		maxBuffer: 1 << 26,
	});
	return JSON.parse(source);
}

async function main(args) {
	if (args.includes('--help')) {
		console.log(USAGE);
		return 0;
	}
	const listPath = resolve(repoRoot, LIST);
	const list = existsSync(listPath) ? JSON.parse(readFileSync(listPath, 'utf8')) : null;
	const { graph } = await loadProjectGraph(repoRoot);
	const findings = findRuleBreaks(graph, list?.hostFile ?? null);
	if (args.includes('--json')) {
		console.log(JSON.stringify(findings, null, '\t'));
		return 0;
	}
	if (args.includes('--write')) {
		const next = list
			? shortened(list, findings)
			: { hostFile: null, files: remainingOf(findings) };
		writeFileSync(listPath, printList(next));
	}
	const current = args.includes('--write') ? JSON.parse(readFileSync(listPath, 'utf8')) : list;
	if (!current) throw new Error(`${LIST} is missing`);

	const problems = checkAgainstList(findings, current);
	if (current.hostFile !== null && !graph.analyzer.files.has(current.hostFile))
		problems.push({
			file: LIST,
			message: `names the host file ${current.hostFile}, which does not exist.`,
		});
	const base = args.includes('--base') ? listAt(args[args.indexOf('--base') + 1]) : null;
	if (base)
		problems.push(...checkOnlyShorter(current, base, (path) => graph.analyzer.files.has(path)));
	for (const { file, line, message } of problems)
		console.error(`::error file=${file}${line ? `,line=${line}` : ''}::${file} ${message}`);

	const entries = Object.values(current.files);
	const total = (rule) => entries.reduce((sum, entry) => sum + (entry[rule] ?? 0), 0);
	const summary = `${coveredFiles(graph).length} source files; still listed: ${entries.filter((entry) => entry.node).length} files that use Node, ${total('any')} 'any', ${total('asUnknownAs')} 'as unknown as', ${total('openShape')} open shapes`;
	if (!problems.length) {
		console.log(`source rules: ${summary}; nothing new`);
		return 0;
	}
	console.error(`source rules: ${summary}; ${problems.length} problem(s)`);
	return 1;
}

main(process.argv.slice(2)).then(
	(code) => process.exit(code),
	(error) => {
		console.error(error);
		process.exit(2);
	},
);
