#!/usr/bin/env node
// Fails when the repository holds a .tsrx file, uses an @tsrx package or takes yuku from anywhere but @markless/yuku; scripts/ci/tsui-only.ts says what it reads.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { loadProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';
import { findOldNames, findYukuUses } from './tsui-only.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path) => readFileSync(resolve(repoRoot, path), 'utf8');

const tracked = execFileSync('git', ['ls-files', '-z'], {
	cwd: repoRoot,
	encoding: 'utf8',
	maxBuffer: 64 * 1024 * 1024,
})
	.split('\0')
	.filter(Boolean);
const manifests = tracked
	.filter((file) => file === 'package.json' || file.endsWith('/package.json'))
	.map((file) => ({ file, fields: JSON.parse(read(file)) }));
const { graph, fileCount } = await loadProjectGraph(repoRoot);
const found = findOldNames({
	tracked,
	manifests,
	installed: Object.keys(parse(read('pnpm-lock.yaml')).packages),
	graph,
});
for (const { file, detail } of found)
	console.error(
		`::error file=${file}::${file}: ${detail}. Markless files end in .tsui, and its parser and tools are the @markless packages: rename with 'node packages/cli/src/node.ts upgrade tsui .'.`,
	);
const yukuUses = findYukuUses({ manifests, graph });
for (const { file, detail } of yukuUses)
	console.error(
		`::error file=${file}::${file}: ${detail}. A second installed copy of yuku does not know the TSUI nodes: depend on @markless/yuku and import '@markless/yuku/yuku' or '@markless/yuku/yuku/utils'.`,
	);
console.log(
	`tsui only: ${tracked.length} files, ${manifests.length} manifests, ${fileCount} modules parsed, ${found.length} old name(s), ${yukuUses.length} direct use(s) of yuku`,
);
process.exitCode = found.length || yukuUses.length ? 1 : 0;
