import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minifySync, transformSync } from 'rolldown/utils';
import { expect, test } from 'vitest';
import {
	formatChange,
	mergeBaseRef,
	readAnchorsWithChanges,
	recordChange,
} from '../../../scripts/benchmarks/anchor-ledger.mjs';
import { BUDGETS } from '../../../scripts/benchmarks/perf-guards/config.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const entry = join(repoRoot, 'packages/web/src/event-only-resume.ts');
const resumeEntry = join(repoRoot, 'packages/web/src/resume.ts');
const resumeRuntimeEntry = join(repoRoot, 'packages/web/src/resume-runtime.ts');
const payloadEntry = join(repoRoot, 'packages/web/src/payload.ts');
const renderCsrEntry = join(repoRoot, 'packages/web/src/render-csr.ts');
const resumeOnDemandEntries = [
	join(repoRoot, 'packages/web/src/resume-async-boundaries.ts'),
	join(repoRoot, 'packages/web/src/resume-behaviors.ts'),
	join(repoRoot, 'packages/web/src/resume-branches.ts'),
	join(repoRoot, 'packages/web/src/resume-keyed-repeats.ts'),
	join(repoRoot, 'packages/web/src/fns/row-mint.ts'),
	join(repoRoot, 'packages/web/src/resume-sync-computed.ts'),
] as const;
// Counted after types are stripped and each file is minified, so comments, types, formatting and the
// length of local names are free, and every line of code counts, also one behind a build flag.
// The limit is the largest closure as recorded: resume-closure-anchors.json plus every change file in
// scripts/benchmarks/anchor-changes, and the growth a runtime module may have without a record.
const ACCEPT_COMMAND =
	'MARKLESS_ACCEPT_RESUME_CLOSURE=1 MARKLESS_ACCEPT_REASON="<one line>" pnpm exec vp test run --project node packages/web/test/event-only-resume-closure.test.ts';
const measuredEntries = [
	entry,
	payloadEntry,
	resumeEntry,
	resumeRuntimeEntry,
	...resumeOnDemandEntries,
] as const;
if (process.env.MARKLESS_ACCEPT_RESUME_CLOSURE === '1') recordClosureGrowth();
const recordedLength = (readAnchorsWithChanges('resume-closure') as ClosureAnchors).largestClosure;
const minifiedLimit = recordedLength + BUDGETS.runtimeModuleGrowthBytes;

const forbiddenClosureFiles = [
	'packages/web/src/resume.ts',
	'packages/web/src/render.ts',
	'packages/web/src/render-csr.ts',
	'packages/web/src/render-to-string.ts',
	'packages/web/src/payload.ts',
	'packages/web/src/repeat-runtime.ts',
	'packages/serializer/src/index.ts',
	'packages/serializer/src/payload-scripts.ts',
] as const;

const forbiddenResumeSerializerFiles = [
	'packages/serializer/src/index.ts',
	'packages/serializer/src/payload-scripts.ts',
	'packages/serializer/src/protocol/state.ts',
	'packages/serializer/src/value/value.ts',
] as const;

test('event-only resume keeps its static source import closure lean', () => {
	const closure = collectStaticImportClosure(entry);
	const relativeClosure = closure.files.map((file) => toRepoPath(file)).sort();

	for (const forbidden of forbiddenClosureFiles) {
		expect(relativeClosure).not.toContain(forbidden);
	}
	expectWithinRecordedLength(entry);
});

test('payload resume keeps its static source import closure lean', () => {
	const closure = collectStaticImportClosure(payloadEntry);
	const relativeClosure = closure.files.map((file) => toRepoPath(file)).sort();

	expect(relativeClosure).not.toContain('packages/serializer/src/protocol/validation.ts');
	expect(relativeClosure).not.toContain('packages/serializer/src/value/value.ts');
	expectWithinRecordedLength(payloadEntry);
});

test('render-csr keeps full resume apply helpers out of its static import closure', () => {
	const closure = collectStaticImportClosure(renderCsrEntry);
	const relativeClosure = closure.files.map((file) => toRepoPath(file)).sort();
	const source = closure.files.map((file) => readFileSync(file, 'utf8')).join('\n');

	expect(relativeClosure).not.toContain('packages/web/src/resume.ts');
	expect(relativeClosure).not.toContain('packages/web/src/dom-journal.ts');
	expect(source).not.toContain('findRepeatItemByKey');
});

test.each([
	['full browser resume', resumeEntry],
	['payload resume', payloadEntry],
	['render-csr', renderCsrEntry],
])('%s does not statically reach serializer encode modules', (_name, startFile) => {
	const closure = collectStaticImportClosure(startFile);
	const relativeClosure = closure.files.map((file) => toRepoPath(file)).sort();

	for (const forbidden of forbiddenResumeSerializerFiles) {
		expect(relativeClosure).not.toContain(forbidden);
	}
});

// The qualifier slot has its own module so neither side drags the other in: the
// locator registry must not pull the arm-record fold into browser resume, and the
// dispatch core (which reaches fns/instance-scope.ts) must not pull the locator
// registry into the always-loaded chunk.
test('the element-handle qualifier slot stands in its own module', () => {
	const closure = collectStaticImportClosure(resumeEntry);
	const relativeClosure = closure.files.map((file) => toRepoPath(file)).sort();

	expect(relativeClosure).toContain('packages/web/src/resume-handle-qualifier.ts');
	expect(relativeClosure).not.toContain('packages/web/src/resume-arm-records.ts');

	const qualifier = readFileSync(
		join(repoRoot, 'packages/web/src/resume-handle-qualifier.ts'),
		'utf8',
	);
	expect(staticRuntimeImportSpecifiers(qualifier)).toEqual([]);
});

test('resume core and on-demand runtime modules keep static source closures lean', () => {
	for (const entry of [resumeEntry, resumeRuntimeEntry, ...resumeOnDemandEntries]) {
		expectWithinRecordedLength(entry);
	}
});

test('every arm-record fold and prefix is compile-time exhaustive', () => {
	for (const file of [
		'resume-arm-records.ts',
		'resume-commit-arm.ts',
		// The composed prefix fold is pay-per-use: it lives in the instance-scope
		// module only composing pages load, not in the shared settle path.
		'fns/instance-scope.ts',
		'fns/ssr.ts',
	]) {
		const source = readFileSync(join(repoRoot, 'packages/web/src', file), 'utf8');
		expect(source).toMatch(/satisfies Record<keyof [^,>]+(?:\['armRecords'\])?, true>/);
	}
	expect(existsSync(join(repoRoot, 'packages/web/src/resume-csr-coordinate.ts'))).toBe(false);
});

type ClosureAnchors = { readonly largestClosure: number };
type ReadSource = (file: string) => string;

function expectWithinRecordedLength(startFile: string) {
	const { minifiedLength } = collectStaticImportClosure(startFile);
	expect(
		minifiedLength,
		`${toRepoPath(startFile)} pulls in ${minifiedLength} characters of minified code, ${minifiedLength - recordedLength} over the recorded ${recordedLength} (allowed without a record: ${BUDGETS.runtimeModuleGrowthBytes}). If a page needs this code, record it with ${ACCEPT_COMMAND}`,
	).toBeLessThanOrEqual(minifiedLimit);
}

/** Writes this branch's change file: the largest closure of this tree minus that of the commit it left main at. */
function recordClosureGrowth() {
	const base = mergeBaseRef();
	const readAtBase: ReadSource = (file) =>
		execFileSync('git', ['show', `${base}:${toRepoPath(file)}`], {
			cwd: repoRoot,
			encoding: 'utf8',
		});
	const anchoredTo = (read: ReadSource) => (anchors: object) => ({
		...anchors,
		largestClosure: Math.max(
			...measuredEntries.map((file) => collectStaticImportClosure(file, read).minifiedLength),
		),
	});
	const { file, changes } = recordChange(
		'resume-closure',
		{ head: anchoredTo(readFromDisk), base: anchoredTo(readAtBase), covers: () => true },
		{ reason: process.env.MARKLESS_ACCEPT_REASON ?? '' },
	);
	console.error(
		changes.length > 0
			? `[resume-closure] recorded in ${file}: ${changes.map((entry) => formatChange(entry)).join('; ')}`
			: '[resume-closure] same size as the merge-base; nothing recorded',
	);
}

function readFromDisk(file: string): string {
	return readFileSync(file, 'utf8');
}

function collectStaticImportClosure(startFile: string, read: ReadSource = readFromDisk) {
	const seen = new Set<string>();
	const pending = [startFile];

	for (const file of pending) {
		if (seen.has(file)) continue;
		seen.add(file);

		for (const specifier of staticRuntimeImportSpecifiers(read(file))) {
			const resolved = resolveImportSpecifier(file, specifier, read);
			if (resolved && !seen.has(resolved)) pending.push(resolved);
		}
	}

	let minifiedLength = 0;
	for (const file of seen) minifiedLength += minifiedSource(file, read(file)).length;

	return { files: [...seen], minifiedLength };
}

function minifiedSource(file: string, source: string): string {
	const stripped = transformSync(file, source);
	const minified = minifySync(file.replace(/\.ts$/, '.js'), stripped.code, {
		module: true,
		compress: true,
		mangle: { toplevel: true },
	});
	expect([...stripped.errors, ...minified.errors], file).toEqual([]);
	return minified.code;
}

function staticRuntimeImportSpecifiers(source: string): string[] {
	const specifiers: string[] = [];
	const pattern =
		/\b(?:import|export)\s+(?:[\s\S]*?)\s+from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]/gm;
	for (const match of source.matchAll(pattern)) {
		const statement = match[0];
		if (!hasRuntimeImport(statement)) continue;
		specifiers.push(match[1] ?? match[2]!);
	}

	return specifiers;
}

function hasRuntimeImport(statement: string): boolean {
	const normalized = statement.replace(/\s+/g, ' ').trim();
	if (/^(import|export) type\b/.test(normalized)) return false;
	if (/^import ['"]/.test(normalized)) return true;
	if (normalized.startsWith('import * as ')) return true;
	if (/^import [^{]/.test(normalized)) return true;

	const bindings = /^(?:import|export) \{(?<bindings>.*)\} from /.exec(normalized)?.groups
		?.bindings;
	if (bindings === undefined) return true;

	return bindings
		.split(',')
		.map((binding) => binding.trim())
		.some((binding) => binding !== '' && !binding.startsWith('type '));
}

function resolveImportSpecifier(
	importer: string,
	specifier: string,
	read: ReadSource,
): string | undefined {
	if (specifier.startsWith('.')) {
		return resolveExistingSourceFile(resolve(dirname(importer), specifier));
	}

	if (specifier.startsWith('@markless/')) {
		return resolveWorkspaceExport(specifier, read);
	}

	return undefined;
}

function resolveWorkspaceExport(specifier: string, read: ReadSource): string | undefined {
	const [, packageName, ...subpathParts] = specifier.split('/');
	const packageRoot = join(repoRoot, 'packages', packageName!);
	const packageJson = JSON.parse(read(join(packageRoot, 'package.json'))) as {
		readonly exports?: Record<string, string>;
	};
	const subpath = subpathParts.length === 0 ? '.' : `./${subpathParts.join('/')}`;
	const exportTarget = packageJson.exports?.[subpath];
	if (!exportTarget) return undefined;

	return resolveExistingSourceFile(join(packageRoot, exportTarget));
}

function resolveExistingSourceFile(file: string): string {
	const absolute = isAbsolute(file) ? file : resolve(file);
	if (absolute.endsWith('.ts')) return normalize(absolute);
	return normalize(`${absolute}.ts`);
}
function toRepoPath(file: string): string {
	return relative(repoRoot, file).split('/').join('/');
}
