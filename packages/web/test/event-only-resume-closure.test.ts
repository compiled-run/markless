import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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
// 4,800 gzip bytes * the observed ~6.02 raw:minified+gzip ratio leaves a
// 28,892 byte raw-source proxy budget for the full progressive runtime closure.
// Ratio re-observed 2026-08-02 after sanctioned prerender and one-core
// convergence work: the largest closure was 18,961 raw bytes and its esbuild
// bundle+minify output was 3,150 gzip bytes. The 4,800-byte gzip wall is unchanged.
// INTERIM 2026-08-21 (T067b), 28,892 -> 29,047: +155 raw bytes, the compile-time-
// impossible identity cost class. Per-iteration widget identity needs a keyed-row
// segment in the instance-path grammar, and the grammar lives in the serializer's
// protocol-constants, which the payload closure statically reaches. Measured by
// reverting the change: 28,892 raw with it out, 29,047 with it in (~26 gzip at the
// observed 6.02 ratio, so the 4,800 gzip wall still holds). Repayment owed by the
// bundler-diet goal.
// INTERIM 2026-08-22 (T074), 29,047 -> 29,097: +50 raw bytes for one optional
// TYPE member on the protocol's shared definition (`projectionIds`, the ids a
// part composition placed beside a widget root spells it under, which browser
// resume registers from the payload). It is a type-literal field: it erases at
// build, so the shipped closure gains nothing and this proxy is measuring source
// text alone. The field is documented at its writer in web's composition seam,
// which this closure does not reach. De-minimis auto-interim per proportionality
// order 2026-08-04.
// INTERIM 2026-08-22 (T075g), 29,097 -> 29,943: +876 raw chars of growth, less a
// -30 trim, for a +846 net. Attributed by revert-measurement, not assumption: the
// binding closure is `payload.ts`, and of its 8 files the only one T075g touched is
// the serializer's protocol.ts. Reverting protocol.ts to its pre-T075g content (the
// change adds no import line, so closure membership is unchanged) puts the closure
// back at exactly 29,097 -- the ratified anchor -- so the whole delta is that one
// file. What it added is `sharedSeeds`, one optional TYPE member on
// ProtocolStatePayload: the shared nodes a component seeds from its own props, plus
// the prop reads each seed follows so a composing parent's write re-runs it. Like
// the T074 field above it is type-literal and erases at build, so the shipped
// closure gains nothing and this proxy is measuring source text alone.
// Compile-time-impossible: a return-leg seed is decided when a parent composes a
// child, which is a runtime composition, so the payload has to carry the route.
// Repayment owed and NOT paid here: 12,015 of the closure's 29,943 chars are
// protocol.ts, and the only runtime value web pulls from it is
// PROTOCOL_EVENT_ACTION_KIND. Moving that one constant into protocol-constants.ts
// (already in the closure) drops protocol.ts from the closure entirely and buys
// back ~12,000 chars. That trim is serializer-side, outside this unit's contract.
// The -30 trim taken here is web-side: payload.ts named the same seven symbols
// twice, once to import and once to re-export, and the re-export now sources them
// directly. Measured 29,973 before the trim, 29,943 after.
// REPAYMENT 2026-08-22 (U106), 29,943 -> 20,996: the debt the T075g interim
// directly above owed is paid. PROTOCOL_EVENT_ACTION_KIND was the only runtime
// value this closure pulled out of the serializer's protocol.ts; its definition
// now lives in protocol-constants.ts, which the closure already reached.
// protocol.ts re-exports it, so every other consumer's path is unchanged, and
// protocol-client.ts's remaining protocol.ts bindings are types, which this
// walk erases. Cause of the drop: protocol.ts (11,959 chars) left the closure
// via that constant move, and async-boundary-arm.ts (271) left with it, taking
// the payload closure from 29,943 to 18,071. The new anchor is not payload.ts
// though: the largest closure this wall governs is now resume-runtime.ts at
// 20,996, a single-file closure this change does not touch. This is a measured
// value, not an estimate -- every governed entry was re-measured here.
// 20,996 -> 20,983 (re-anchor 2026-08-22, teardown-dispatch fix): the disposed
// flag went unconditional and hosts dispose with ignoreFutureEvents; comment
// trims inside resume-runtime.ts paid for the logic, net -13.
// 20,983 -> 33,510 (2026-08-27): the element-handle qualifier slot moved out of
// resume-locators.ts into resume-arm-records.ts, the only module the then-contract
// allowed that fns/instance-scope.ts already imported. resume.ts's closure gained
// the whole of resume-arm-records.ts for a ~330-char slot. The proxy over-priced
// the edge - the shipped chunk moved the other way, 6,202 -> 5,149 gzip on vite-csr
// - but the wall was still raised without real code behind it, and that was named
// as debt owed at the time.
// 33,510 -> 20,970 (2026-08-27, repaid): the slot now lives in its own module,
// resume-handle-qualifier.ts, which resume-locators.ts and fns/instance-scope.ts
// both import. resume-arm-records.ts leaves resume.ts's closure entirely and the
// 846-char module takes its place: resume.ts measures 20,728, and the largest
// closure this wall governs is once more resume-runtime.ts at 20,970 - a
// single-file closure nothing here touches. Every governed entry re-measured.
// The chunk anchors that justified the move are unchanged: the dispatch core still
// never reaches resume-locators, so the locator registry stays demand-loaded.
// 2026-09-22: importing the visible event name from serializer cost 153 chars; resume-runtime.ts's
// two missing-snapshot records now share one builder, so it measures 20,909 under the unchanged wall.
// 2026-09-24: handing event types registered after serve to the startup script, the only listener, measures 21,176.
// 2026-09-24: dynamic imports naming the -lazy re-export doors add 5 specifier chars (no shipped bytes): 21,181.
// 2026-10-07: position keys, fresh rows for returning keys, and rows that follow the @if arm they are written in:
// resume-keyed-repeats.ts 21,041 -> 22,411, resume-branches.ts 20,932 -> 21,508; minified+gzip 2,872 -> 3,102 and
// 3,093 -> 3,180 bytes, both under the 4,800 gzip wall; the arm-following code is a lazy module only those rows load.
// 2026-10-17: rows placed from the parent's end, so a list after another list or a branch follows its collection:
// resume-keyed-repeats.ts 22,392 -> 22,647 raw, minified+gzip 3,074 -> 3,111 bytes, under the 4,800 gzip wall.
// 2026-10-17: keyed rows already in order stay attached (a re-inserted focused row lost focus): resume-keyed-repeats.ts
// 22,411 -> 22,915 (105 of it the formatter wrapping long lines); minified+gzip 3,092 -> 3,153 bytes, under the 4,800 gzip wall.
// 2026-10-18: a repeat whose rows the browser can never change skips following its collection: 22,931.
// 2026-10-18: merge of reactivity + lists branches (both changes above together): 23,165.
// 2026-10-18: a repeat over a static prop loads its row code when idle, not in the gesture that resumed the page: resume-keyed-repeats.ts
// plus the 854-char instance-path grammar it now imports, 25,360 raw; minified+gzip 3,259 -> 3,524 bytes, under the 4,800 gzip wall.
// 2026-10-19: the same rule read page-wide (no changeable component row means no prop list can change) and only the prop prefix
// imported, after the JS framework benchmark flagged +0.70 kB raw: 24,471 raw; minified+gzip 3,259 -> 3,373 bytes against main before it.
// 2026-10-19: a page's top-level @for keeps its rows among the container's page nodes, between the page markers, and
// grows them before the page-end comment: resume-keyed-repeats.ts 24,471 -> 26,457 raw, most of it resume-anchor-census.ts
// counted whole while the bundle keeps only its pageNodes; minified+gzip 3,451 -> 3,536 bytes (rolldown, same method both
// sides), under the 4,800 gzip wall, and the shipped module is the one resume already loads.
// 2026-10-21: a runtime an onIdle or onVisible handler starts leaves its rows' code until the reader's first input (shadcn-admin
// /settings/account ran 1.5 MB at load without it): 26,457 -> 27,145 raw; minified+gzip 3,495 -> 3,595 bytes (rolldown, same
// method both sides), under the 4,800 gzip wall.
// 2026-10-23: arm and row records address an element by counting element children and @if/@try blocks, never text, through
// one resolver in resume-anchor-census.ts that replaces the per-module child-node walks: 27,145 -> 27,756 raw; minified+gzip
// 4,284 -> 4,373 bytes (rolldown, workspace packages external, same method both sides), under the 4,800 gzip wall.
// 2026-10-24: an @if in a keyed row flips per row (arm events wired once row code is in, served row values carry the
// arm they show) and a row handler is handed its row index: resume-keyed-repeats.ts closure 27,756 -> 29,986 raw;
// minified+gzip 4,373 -> 4,658 bytes (rolldown, workspace packages external, same method both sides), under the 4,800
// gzip wall; the arm code itself is fns/row-branch-mint, which only a page whose rows hold an @if loads.
// 2026-10-25: page comment indexes read the served page's comments once a streamed arm has landed: resume-keyed-repeats.ts
// closure 29,979 -> 30,156 raw, all of it pageCommentCensus in resume-anchor-census.ts, which that bundle never keeps;
// minified+gzip 4,653 -> 4,653 bytes (rolldown, workspace packages external, same method both sides).
// 2026-10-26: an idle-started runtime defers row code for @if rows with no arm events: 30,156 -> 30,164 raw;
// minified 12,365 -> 12,365, gzip 4,821 -> 4,827 bytes (rolldown, workspace packages external, same method both sides).
// 2026-10-27: rows counted from the parent's start are placed after the last row, ahead of an @if that follows: 30,164 -> 30,849 raw;
// minified 12,229 -> 12,433, gzip 4,782 -> 4,860 bytes (rolldown, workspace packages external, same method both sides).
// 2026-11-03: a row repeat in a @try arm hands its rows to the follow check, so rows an arm re-commit replaced stop being
// reordered by the repeat that painted them: 30,849 -> 30,862 raw (the check itself is in the lazy resume-repeat-branch-arm.ts).
// 2026-11-04: row code that arrives after a contenteditable deleted a row no longer re-inserts it when nothing wrote the
// list: 30,862 -> 31,139 raw, one guard in resume-keyed-repeats.ts; the fixture builds' rendered module stays inside its +128 B budget.
// 2026-11-05: a row value reading state that a gesture wrote before the row code arrived repaints instead of keeping the
// served value: 31,139 -> 33,152 raw, the wiring-time read of what the server painted in resume-keyed-repeats.ts.
// 2026-11-05: a row hands its nested repeats the elements its @if arms hold, so a list in an arm wires on every flip:
// 31,139 -> 31,214 raw, one call in resume-keyed-repeats.ts; the fixture builds re-anchor the rendered module.
// 2026-11-05: a row wrapping a component patches its wrapper's slots, and rows read the inputs a refreshing collection was
// fetched with: 31,214 -> 31,426 raw, in resume-keyed-repeats.ts; minified 10,208 -> 10,308, gzip 4,140 -> 4,173 bytes
// (rolldown, workspace packages external, same method both sides).
// 2026-11-05: merge of the two changes above with the row-value repaint: 33,152 -> 33,417 raw.
// 2026-11-05: the row slot read helpers return to resume-keyed-repeats.ts, which an arm settle with rows loads lazily to
// record the state its rows were painted from: 33,417 -> 33,433 raw.
// 2026-11-05: a row wired under a component built in the browser tags its own root with its locals at wire time, so a
// handler reads its prop/item/index without depending on the page's static keyed-repeat view: 33,433 -> 33,512 raw,
// one line in resume-keyed-repeats.ts.
// 2026-11-06: a keyed row that is not one element renders between row comments, and resume-keyed-repeats.ts finds,
// moves and removes it as that whole range: 33,512 -> 35,910 raw. The range code itself is the lazy
// fns/served-row-ranges.ts, loaded only by a page with such a list; minified 10,887 -> 11,524, gzip 4,381 -> 4,550 bytes
// (rolldown, workspace packages and lazy imports external, same method both sides).
// 2026-11-14: a removed row's components stop their async values: resume-keyed-repeats.ts hands the leaving keys to the
// async plane's slot, which only a page with async values fills: 35,910 -> 37,220 raw, nearly all of it
// reconcile-plane-slot.ts, which resume-runtime.ts already loads; minified 11,586 -> 11,720, gzip 4,578 -> 4,621 bytes
// with that slot inlined (rolldown, workspace packages and lazy imports external, same method both sides).
// 2026-11-15: a row whose values wait for the reader keeps a copy of the item it was painted from, so a write into that
// item in place before the reader arrives still repaints it: 37,220 -> 37,236 raw, one condition in resume-keyed-repeats.ts.
// 2026-11-17: a first click on a keyed row climbs from the target to its row instead of walking every row at each
// ancestor (1,000 rows, cell no handler owns: 1,000 rows walked -> 1): 37,236 -> 37,431 raw, in resume-keyed-repeats.ts.
// 2026-11-20: each wired list publishes the rows it has on screen and withdraws them when disposed, so a handle bound in
// rows beside other elements holds the rows only (it held every child of the parent): 37,431 -> 37,812 raw, in resume-keyed-repeats.ts.
// 2026-11-20: rows an arm painted are adopted under the collections a typed paint snapshot read before the commit's first
// await, so a value landing while the arm wires reconciles over them: 37,745 -> 37,983 raw, the snapshot type and lookup.
// 2026-11-21: a list nested in a row the runtime just built adopts no rows from that row (#977, an added outer row showed
// none of its inner rows): 37,983 -> 38,105 raw, a `built` flag passed from the row mint to the nested list in
// resume-keyed-repeats.ts and fns/nested-repeats.ts.
// 2026-12-09: attach on a keyed row on the resume renderer (#1499): 38,105 -> 39,366 raw source, all of it hooks behind
// __MARKLESS_ROW_BEHAVIORS__ in resume-keyed-repeats.ts, which a build with no attach in a @for row compiles out, so such a
// build ships the same bytes as before (fixture-builds and perf-guards measure the shipped side).
// 2026-12-15: a page the router swaps in keeps the row parts (a row's @if, a live @empty arm, leaving rows) that an earlier
// page registered, where the first page's loader used to win: 39,366 -> 39,553 raw, mostly the leaving part's type and its
// own call beside dropRow in resume-keyed-repeats.ts; the shipped module grew 53 B rendered (fixture-builds).
// 2026-12-21: a list whose rows the browser cannot build skips an item it has no row for and still removes and reorders
// the rest, where it used to stop updating: 39,553 -> 40,005 raw source, one branch behind __MARKLESS_UNBUILT_ROWS__ in
// resume-keyed-repeats.ts. A build with no such list compiles it out and ships the same bytes (joined-repeat-keys-build
// compares the two outputs; the three bundle-size apps are unchanged file by file).
// 2026-12-23: a node that code outside Markless added, moved or took out before the wake costs at most its own part, where
// one used to end the whole page: 40,005 -> 44,140 raw source, finding a block by its comment's name (resume-anchor-census.ts),
// checking a served list when it wires (resume-keyed-repeats.ts) and going on without a lost place. The repair is a file only
// a changed page downloads; untouched pages ship 0.7 KB more gzip of 58 KB (todomvc, chat) and 1 B more on js-framework.
const sourceByteLimit = 44140;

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
	'packages/serializer/src/protocol-state.ts',
	'packages/serializer/src/value.ts',
] as const;

test('event-only resume keeps its static source import closure lean', () => {
	const closure = collectStaticImportClosure(entry);
	const relativeClosure = closure.files.map((file) => toRepoPath(file)).sort();

	for (const forbidden of forbiddenClosureFiles) {
		expect(relativeClosure).not.toContain(forbidden);
	}
	expect(closure.sourceBytes).toBeLessThanOrEqual(sourceByteLimit);
});

test('payload resume keeps its static source import closure lean', () => {
	const closure = collectStaticImportClosure(payloadEntry);
	const relativeClosure = closure.files.map((file) => toRepoPath(file)).sort();

	expect(relativeClosure).not.toContain('packages/serializer/src/protocol-validation.ts');
	expect(relativeClosure).not.toContain('packages/serializer/src/value.ts');
	expect(closure.sourceBytes).toBeLessThanOrEqual(sourceByteLimit);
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
		expect(closure.sourceBytes).toBeLessThanOrEqual(sourceByteLimit);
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

	let sourceBytes = 0;
	for (const file of seen) {
		sourceBytes += readFileSync(file, 'utf8').length;
	}

	return { files: [...seen], sourceBytes };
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
