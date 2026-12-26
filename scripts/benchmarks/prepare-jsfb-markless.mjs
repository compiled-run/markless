#!/usr/bin/env node
import { readdirSync } from 'node:fs';
import { cp, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURE = 'demos/js-framework-benchmark/frameworks/keyed/markless';

const appFiles = (root) =>
	readdirSync(join(root, FIXTURE), { recursive: true })
		.filter((file) => !/^(?:node_modules|dist)(?:[\\/]|$)/.test(file))
		.toSorted()
		.join('\n');

/**
 * The checkout whose app `builder` builds: this one's, so both sides of a comparison build equal files, unless
 * the app's files have other names in `builder`; a compiler reads the file names its own commit used.
 */
export function appRootFor(builder, current = ROOT_DIR) {
	return appFiles(builder) === appFiles(current) ? current : resolve(builder);
}

function parseArgs(argv) {
	const args = {};
	for (let index = 2; index < argv.length; index++) {
		const value = argv[index];
		if (value === '--') continue;
		if (value === '--jsfb-root') args.jsfbRoot = argv[++index];
		else if (value === '--built-by') args.builtBy = argv[++index];
		else if (value === '--help' || value === '-h') args.help = true;
		else throw new Error(`Unknown argument: ${value}`);
	}
	return args;
}

function printUsage() {
	console.log(`Usage:
  node scripts/benchmarks/prepare-jsfb-markless.mjs --jsfb-root <path> [--built-by <markless checkout>]

Copies the repo-owned Markless keyed benchmark fixture into a JS Framework
Benchmark checkout at frameworks/keyed/markless. --built-by names the checkout
that will build it, when that is not this one.
`);
}

async function assertDirectory(path, label) {
	try {
		const info = await stat(path);
		if (!info.isDirectory()) throw new Error();
	} catch {
		throw new Error(`${label} does not exist or is not a directory: ${path}`);
	}
}

async function main() {
	const args = parseArgs(process.argv);
	if (args.help) {
		printUsage();
		return;
	}

	const jsfbRoot = resolve(
		args.jsfbRoot ?? process.env.JSFB_ROOT ?? join(ROOT_DIR, '../js-framework-benchmark'),
	);
	await assertDirectory(jsfbRoot, 'JS Framework Benchmark root');
	const appRoot = appRootFor(args.builtBy ?? ROOT_DIR);
	const fixture = join(appRoot, FIXTURE);
	await assertDirectory(fixture, 'Markless benchmark fixture');

	const targetDir = join(jsfbRoot, 'frameworks/keyed/markless');
	await rm(targetDir, { recursive: true, force: true });
	await cp(fixture, targetDir, { recursive: true });

	console.log(`Copied the Markless JSFB fixture of ${appRoot} to ${targetDir}`);
	console.log(
		`Use MARKLESS_REPO_ROOT=${resolve(args.builtBy ?? ROOT_DIR)} when building the benchmark app.`,
	);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	main().catch((error) => {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	});
}
