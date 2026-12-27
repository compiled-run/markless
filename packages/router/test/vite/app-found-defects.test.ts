// An app here may hold 40 pages, about 60 cases; writeSharedApp refuses more, because its build's memory grows with each page.
// A new case goes in the app of its subject, as a file in that app's folder and an entry in its list:
//   found-defects-components.test.ts           found-defects/components/          lists, props and @markless/ui widgets
//   found-defects-loading.test.ts              found-defects/loading/             data that streams in, pages fetched ahead
//   handler-saves-and-prop-branches.test.ts    found-defects/saves-and-branches/  saves, and an @if a prop decides
//   this file                                  found-defects/                     everything else
import { rm } from 'node:fs/promises';
import { join } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { type FixtureBuildError } from '../support/fixture-build.ts';
import { behaviourInModuleConst } from './found-defects/behaviour-in-module-const.ts';
import { defaultPropAfterPress } from './found-defects/default-prop-after-press.ts';
import { behaviourInputs } from './found-defects/behaviour-inputs.ts';
import { exportedNames } from './found-defects/exported-names.ts';
import { handedOnProp } from './found-defects/handed-on-prop.ts';
import { layoutChildren } from './found-defects/layout-children.ts';
import { modalInIfArm } from './found-defects/modal-in-if-arm.ts';
import { ordinaryCode } from './found-defects/ordinary-code.ts';
import { wrappedDialogEscape } from './found-defects/wrapped-dialog-escape.ts';
import { port } from './found-defects/port.ts';
import { sameNameBehaviourInput } from './found-defects/same-name-behaviour-input.ts';
import { saveReload } from './found-defects/save-reload.ts';
import type { FoundDefects } from './found-defects/shared-app.ts';
import { twoListsOneWrite } from './found-defects/two-lists-one-write.ts';
import { buildProduction, runtimeSwitches, visitPage, writeApp, writeSharedApp } from './found-defects/write-shared-app.ts';

// Defects an app author worked around, each reduced to a neutral page on a production build. A `test.fails` pins one that
// still reproduces; its fix turns the test red until `.fails` is removed. One build serves the pages of the sets below,
// because a build costs more than the tests of most sets.

vi.setConfig({ testTimeout: 60_000 });

const alsoFound: readonly FoundDefects[] = [
	behaviourInputs,
	defaultPropAfterPress,
	behaviourInModuleConst,
	exportedNames,
	handedOnProp,
	layoutChildren,
	modalInIfArm,
	ordinaryCode,
	wrappedDialogEscape,
	port,
	sameNameBehaviourInput,
	saveReload,
	twoListsOneWrite,
];

let root: string;
let browser: Browser;
let app: BuiltServer;

const asyncSeededPage = (seed: string, derived = '') => `import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';

export default function Seeded({ url }: PageProps) @{
	const rows = computed(async () => {
		const response = await fetch(\`\${url.origin}/api/rows\`);
		return (await response.json()) as string[];
	});
	${derived}
	let shown = state(${seed});

	<main>
		<button type="button" onClick={() => (shown = [] as never)}>Clear</button>
		@try {
			<p>{String(shown)}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`;

beforeAll(async () => {
	root = await writeSharedApp('markless-app-found-defects-', alsoFound);
	await buildProduction(root);
	browser = await launchBrowser(chromium);
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close('SIGKILL');
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

const visit = (path: string, run: (page: Page) => Promise<void>) => visitPage(browser, app.origin, path, run);

// The modals' own state must work without it, so nothing here may switch it on.
test('no page here needs the runtime that gives each component an @if opens its own shared() state', async () => {
	expect((await runtimeSwitches(root)).__MARKLESS_ARM_WIDGETS__).toBe('false');
});

for (const found of alsoFound) found.tests({ origin: () => app.origin, browser: () => browser, visit });

// The specs do not say what such a state holds before the value arrives, so the build refuses it by name.
test.each([
	['an async computed', '[...rows]', ''],
	['a sync computed over an async computed', 'count', 'const count = computed(() => rows.length);'],
])(
	'a state() starting from %s fails the build by name, not with an internal error or a failing page',
	async (_shape, seed, derived) => {
		const seeded = await writeApp({ 'pages/seeded.tsui': asyncSeededPage(seed, derived) });
		try {
			const inOneProcess = process.env.MARKLESS_CLIENT_BUILD_PROCESS;
			// One process puts the compiler's error in the thrown message.
			process.env.MARKLESS_CLIENT_BUILD_PROCESS = '0';
			const failed = await buildProduction(seeded)
				.then(
					() => undefined,
					(error: FixtureBuildError) => error,
				)
				.finally(() => {
					if (inOneProcess === undefined) delete process.env.MARKLESS_CLIENT_BUILD_PROCESS;
					else process.env.MARKLESS_CLIENT_BUILD_PROCESS = inOneProcess;
				});
			const printed = [failed?.message, ...(failed?.errors ?? []).map((error) => error.message)].join('\n');
			expect(printed).toContain('MARKLESS_STATE_INITIAL_ASYNC_VALUE');
			expect(printed).toContain('state "shown"');
			expect(printed).not.toContain('MARKLESS_SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE');
		} finally {
			await rm(seeded, { recursive: true, force: true });
		}
	},
	240_000,
);
