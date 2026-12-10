#!/usr/bin/env node
// Fails when a production package depends on, imports or names a library in scripts/ci/denied-libraries.json, unless scripts/ci/library-names-allowed.json keeps it with a reason.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';
import {
	checkLibraryReferences,
	findLibraryReferences,
	productionPackageDirs,
} from './library-neutral.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = (path) => JSON.parse(readFileSync(resolve(repoRoot, path), 'utf8'));

const USAGE = `usage: node scripts/ci/library-neutral.mjs [--json]

  (no flag)  check the production packages named in .ruler/AGENTS.md against scripts/ci/denied-libraries.json
  --json     print every finding, allowed or not`;

async function main(args) {
	if (args.includes('--help')) {
		console.log(USAGE);
		return 0;
	}
	const denied = readJson('scripts/ci/denied-libraries.json');
	const allowed = readJson('scripts/ci/library-names-allowed.json').allowed;
	const dirs = productionPackageDirs(readFileSync(resolve(repoRoot, '.ruler/AGENTS.md'), 'utf8'));
	const packages = dirs.map((dir) => ({ dir, manifest: readJson(`${dir}/package.json`) }));
	const { graph, fileCount } = await loadProjectGraph(repoRoot);
	const findings = findLibraryReferences(graph, packages, denied);
	if (args.includes('--json')) {
		console.log(JSON.stringify(findings, null, '\t'));
		return 0;
	}
	const { violations, stale, unexplained } = checkLibraryReferences(findings, allowed);
	for (const finding of violations)
		console.error(
			`::error file=${finding.file}::${finding.file}: ${finding.detail}, which is the library ${finding.library}. Production packages never know a library (see "No library-specific code in the framework" in .ruler/AGENTS.md): state the mechanism as a build fact any code can satisfy. If this is not about the library, add it to scripts/ci/library-names-allowed.json with the reason.`,
		);
	for (const entry of stale)
		console.error(
			`::error::scripts/ci/library-names-allowed.json keeps ${entry.kind} '${entry.value}' in ${entry.file}, which no longer appears there; remove the entry.`,
		);
	for (const entry of unexplained)
		console.error(
			`::error::scripts/ci/library-names-allowed.json keeps ${entry.kind} '${entry.value}' in ${entry.file} without a reason.`,
		);
	const summary = `${packages.length} production packages, ${fileCount} modules parsed, ${denied.libraries.length} denied libraries, ${findings.length - violations.length} allowed by name`;
	const problems = violations.length + stale.length + unexplained.length;
	if (!problems) {
		console.log(`library neutral: ${summary}; no production package knows a library`);
		return 0;
	}
	console.error(`library neutral: ${summary}; ${problems} problem(s)`);
	return 1;
}

main(process.argv.slice(2)).then(
	(code) => process.exit(code),
	(error) => {
		console.error(error);
		process.exit(2);
	},
);
