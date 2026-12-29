import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { build as viteBuild, createLogger, type Plugin } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';
import {
	attached,
	build,
	builtOnce,
	notedPanel,
	page,
	panel,
	passedPanel,
	picks,
	repoRoot,
	shipsWhatItWasTold,
	cancelling,
	closedLists,
	lateRest,
	mixedRows,
	unbuildable,
	withoutRowSkip,
	writeApp,
} from './helpers/runtime-part-apps.ts';

// An app that needs no optional runtime part ships none, and one whose need shows too late builds its client again.
const plainApp = builtOnce(() => build(page('seat.row')));
const cuts: string[] = [];
// One folder for both builds: the names chunks export to each other come from file paths.
const plainAppWithoutRowSkip = builtOnce(async () =>
	build(page('seat.row'), { root: (await plainApp()).root, plugins: [withoutRowSkip(cuts)] }),
);
// A chunk a plugin adds once the runtime is already compiled: too late for the parts this build decided.
const lateChunk = (root: () => string): Plugin => {
	let added = false;
	return {
		name: 'late-chunk',
		buildStart: () => void (added = false),
		moduleParsed(module) {
			if (added || !module.id.endsWith('/resume-keyed-repeats.ts')) return;
			added = true;
			this.emitFile({ type: 'chunk', id: join(root(), 'src/late.ts') });
		},
	};
};
const lateChunkApp = builtOnce(async () => {
	const root = await writeApp(page('seat.row'));
	await writeFile(join(root, 'src/late.tsui'), unbuildable);
	await writeFile(join(root, 'src/late.ts'), `import { render } from '@markless/core';\nimport { App } from './late.tsui';\nrender(App, { target: document.body });\n`);
	const plugins = [lateChunk(() => root)];
	return { decided: await build([], { root, plugins }), told: await build([], { root, plugins, told: ['unbuiltRows'] }) };
});
const brokenScript = builtOnce(async () => {
	const root = await writeApp(unbuildable);
	await writeFile(join(root, 'src/picks.ts'), 'const = ;');
	await writeFile(join(root, 'src/main.ts'), `import './picks.ts';\n${await readFile(join(root, 'src/main.ts'), 'utf8')}`);
	return build([], { root }).then(() => 'built', (error: Error) => error.message);
});
const joined = page('`${seat.row}${seat.n}`');
const externalScript = builtOnce(async () => {
	const root = await writeApp(joined);
	await writeFile(join(root, 'src/main.ts'), `import 'https://example.test/x.js';\n${await readFile(join(root, 'src/main.ts'), 'utf8')}`);
	return { decided: await build([], { root }), told: await build([], { root, told: ['joinedRepeatKeys'] }) };
});
// Packages nobody finds in builds that succeed all the same, so taking the build for failed is wrong.
const PACKAGE = 'gone-package';
const missingPackages: Record<string, { readonly plugins?: Plugin[]; readonly after?: Plugin[] }> = {
	'a plugin tells the bundler to ignore': {
		plugins: [{ name: 'ignores', onLog: (_level, log) => (log.code === 'UNRESOLVED_IMPORT' ? false : undefined) }],
	},
	'a plugin after every other one answers': {
		after: [
			{
				name: 'answers-late',
				enforce: 'post',
				resolveId: { order: 'post', handler: (id) => (id === PACKAGE ? `\0${PACKAGE}` : null) },
				load: (id) => (id === `\0${PACKAGE}` ? 'export {};' : null),
			},
		],
	},
	'a function marks external': {
		plugins: [{ name: 'marks', config: () => ({ build: { rolldownOptions: { external: (id: string) => id === PACKAGE } } }) }],
	},
};
const succeedsWithout = builtOnce(async () => {
	const built = new Map<string, { decided: Awaited<ReturnType<typeof build>>; told: Awaited<ReturnType<typeof build>>; plain: number }>();
	for (const [name, extra] of Object.entries(missingPackages)) {
		const root = await writeApp(unbuildable, joined, attached);
		const plain = await writeApp(page('seat.row'));
		for (const app of [root, plain])
			await writeFile(join(app, 'src/main.ts'), `import '${PACKAGE}';\n${await readFile(join(app, 'src/main.ts'), 'utf8')}`);
		built.set(name, {
			decided: await build([], { root, ...extra, write: true }),
			told: await build([], { root, ...extra, told: ['unbuiltRows', 'joinedRepeatKeys', 'rowBehaviors'] }),
			plain: (await build([], { root: plain, ...extra })).builds,
		});
	}
	return built;
});
const warningsOfOneBuild = async (app: string) => {
	const warnings: string[] = [];
	const customLogger = createLogger('silent');
	customLogger.warn = (message) => void warnings.push(message);
	await viteBuild({
		configFile: false,
		root: await writeApp(app),
		customLogger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: { write: false },
	});
	return warnings.join('\n');
};
const unbuildableWarnings = builtOnce(() => warningsOfOneBuild(unbuildable));
// A flag any one of these apps needed would be 'true' for all of them.
const onceApps = builtOnce(() =>
	build([
		picks('<Note />'),
		notedPanel('Plain', 'open'),
		panel('Plain'),
		panel('Tally'),
		notedPanel('Tally', "'fixed'"),
		passedPanel('true'),
	]),
);
const followedPanelInOneBuild = builtOnce(() => build(notedPanel('Tally', 'open'), { oneBuild: true }));
const otherPanelsInOneBuild = builtOnce(() => build([notedPanel('Plain', 'open'), panel('Tally')], { oneBuild: true }));
const changedPropApp = builtOnce(() => build(passedPanel('open')));
const changedPropInOneBuild = builtOnce(() => build(passedPanel('open'), { oneBuild: true }));

test.each([
	['needs no runtime part', 'none', plainApp, []],
	['only has components that share state with what is written into them', 'the part for those alone', onceApps, ['widgets']],
] as const)('an app that %s builds once and ships %s', async (_needs, _ships, app, told) => {
	const { root, shipped, builds } = await app();
	expect(builds).toBe(1);
	expect(shipped).toEqual((await build([], { root, told })).shipped);
}, 60_000);

test('a chunk a plugin adds after the parts are decided builds the client again, with the part it needs', async () => {
	const pair = await lateChunkApp();
	expect(pair.decided.builds).toBe(2);
	shipsWhatItWasTold(pair);
});

test('a script with a syntax error fails the build with that error instead of waiting for the script', async () => {
	expect(await brokenScript()).toContain('picks.ts');
});

test('an import the build leaves external does not keep the runtime waiting', async () => {
	const pair = await externalScript();
	expect(pair.decided.builds).toBe(1);
	shipsWhatItWasTold(pair);
});

test.each([
	['a plugin tells the bundler to ignore', 2],
	['a plugin after every other one answers', 2],
	['a function marks external', 1],
])('an app with a package %s ships every part it needs', async (name, builds) => {
	const app = (await succeedsWithout()).get(name)!;
	shipsWhatItWasTold(app);
	expect(app.decided.builds).toBe(builds);
	expect(app.decided.unaccounted).toEqual([]);
	// An app that needs no part is built again too: what it shipped was decided from half of it.
	expect(app.plain).toBe(builds);
});

test('an app whose lists can all build their rows ships the same bytes as a runtime without the row skip', async () => {
	const { shipped } = await plainApp();
	const without = await plainAppWithoutRowSkip();
	expect(cuts).not.toEqual([]);
	expect(shipped.size).toBeGreaterThan(0);
	expect(shipped).toEqual(without.shipped);
});

test('a build that cannot run its client again warns about such a list and still finishes', async () => {
	expect(await unbuildableWarnings()).toContain('MARKLESS_ROW_SKIP_REBUILD_UNAVAILABLE');
});

test('a build that cannot run its client again warns about a handler in an @if that cancels its event, and about no other app', async () => {
	expect(await warningsOfOneBuild(cancelling)).toContain('MARKLESS_BLOCK_CANCELS_REBUILD_UNAVAILABLE');
	expect(await unbuildableWarnings()).not.toContain('MARKLESS_BLOCK_CANCELS_REBUILD_UNAVAILABLE');
});

test('a single client build refuses an @if holding a component with shared() state in a component handed a value it follows, and takes any other', async () => {
	await expect(followedPanelInOneBuild()).rejects.toThrow('MARKLESS_ARM_WIDGETS_REBUILD_UNAVAILABLE');
	expect((await otherPanelsInOneBuild()).builds).toBe(1);
});

test('a build that cannot run its client again warns about a list row whose component holds a list in an @if, and about no other app', async () => {
	expect(await warningsOfOneBuild(closedLists)).toContain('MARKLESS_CLOSED_ROW_LISTS_REBUILD_UNAVAILABLE');
	expect(await unbuildableWarnings()).not.toContain('MARKLESS_CLOSED_ROW_LISTS_REBUILD_UNAVAILABLE');
});

test('a build that cannot run its client again warns about a component that shares state with what is written into it, and about no other app', async () => {
	expect(await warningsOfOneBuild(picks('<p>shown</p>'))).toContain('MARKLESS_WIDGETS_REBUILD_UNAVAILABLE');
	expect(await unbuildableWarnings()).not.toContain('MARKLESS_WIDGETS_REBUILD_UNAVAILABLE');
});

test('a build that cannot run its client again warns about a rest of props handed on to a part drawn later, and about no other app', async () => {
	expect(await warningsOfOneBuild(lateRest)).toContain('MARKLESS_LATE_SPREADS_REBUILD_UNAVAILABLE');
	expect(await unbuildableWarnings()).not.toContain('MARKLESS_LATE_SPREADS_REBUILD_UNAVAILABLE');
});

test('a build that cannot run its client again warns about indeterminate in a list row, and about no other app', async () => {
	expect(await warningsOfOneBuild(mixedRows)).toContain('MARKLESS_ELEMENT_PROPERTIES_REBUILD_UNAVAILABLE');
	expect(await unbuildableWarnings()).not.toContain('MARKLESS_ELEMENT_PROPERTIES_REBUILD_UNAVAILABLE');
});

test('an @if a prop decides builds the client once although a caller changes the prop, and a build without the builder refuses it', async () => {
	expect((await changedPropApp()).builds).toBe(1);
	await expect(changedPropInOneBuild()).rejects.toThrow('MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED');
});
