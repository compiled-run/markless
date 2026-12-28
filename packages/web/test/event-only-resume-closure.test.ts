import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minifySync, transformSync } from 'rolldown/utils';
import { expect, test } from 'vitest';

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
// The largest closure sets it: resume-keyed-repeats.ts, 14,517 on 2026-12-28, plus 5. Until then the limit
// was 40,005 characters of source; what each earlier raise bought is in this file's git history.
// Raise it only for code a page needs, by what the test measured.
const minifiedLimit = 14_522;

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
	expect(closure.minifiedLength).toBeLessThanOrEqual(minifiedLimit);
});

test('payload resume keeps its static source import closure lean', () => {
	const closure = collectStaticImportClosure(payloadEntry);
	const relativeClosure = closure.files.map((file) => toRepoPath(file)).sort();

	expect(relativeClosure).not.toContain('packages/serializer/src/protocol/validation.ts');
	expect(relativeClosure).not.toContain('packages/serializer/src/value/value.ts');
	expect(closure.minifiedLength).toBeLessThanOrEqual(minifiedLimit);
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
		const closure = collectStaticImportClosure(entry);
		expect(closure.minifiedLength).toBeLessThanOrEqual(minifiedLimit);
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

function collectStaticImportClosure(startFile: string) {
	const seen = new Set<string>();
	const pending = [startFile];

	for (const file of pending) {
		if (seen.has(file)) continue;
		seen.add(file);

		const source = readFileSync(file, 'utf8');
		for (const specifier of staticRuntimeImportSpecifiers(source)) {
			const resolved = resolveImportSpecifier(file, specifier);
			if (resolved && !seen.has(resolved)) pending.push(resolved);
		}
	}

	let minifiedLength = 0;
	for (const file of seen) minifiedLength += minifiedSource(file).length;

	return { files: [...seen], minifiedLength };
}

const minifiedByFile = new Map<string, string>();

function minifiedSource(file: string): string {
	const known = minifiedByFile.get(file);
	if (known !== undefined) return known;
	const stripped = transformSync(file, readFileSync(file, 'utf8'));
	const minified = minifySync(file.replace(/\.ts$/, '.js'), stripped.code, {
		module: true,
		compress: true,
		mangle: { toplevel: true },
	});
	expect([...stripped.errors, ...minified.errors], file).toEqual([]);
	minifiedByFile.set(file, minified.code);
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

function resolveImportSpecifier(importer: string, specifier: string): string | undefined {
	if (specifier.startsWith('.')) {
		return resolveExistingSourceFile(resolve(dirname(importer), specifier));
	}

	if (specifier.startsWith('@markless/')) {
		return resolveWorkspaceExport(specifier);
	}

	return undefined;
}

function resolveWorkspaceExport(specifier: string): string | undefined {
	const [, packageName, ...subpathParts] = specifier.split('/');
	const packageRoot = join(repoRoot, 'packages', packageName!);
	const packageJson = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as {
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
