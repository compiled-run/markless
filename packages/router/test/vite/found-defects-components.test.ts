import { readdir, readFile } from 'node:fs/promises';
import { join } from 'pathe';
import { expect, test, vi } from 'vitest';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import { MARKLESS_BUILD_PREFIX, MARKLESS_BYTE_ATTRIBUTION } from '../../../bundler/src/build/chunking.ts';
import { behaviourInChildRows } from './found-defects/components/behaviour-in-child-rows.ts';
import { choicesAndNumbers } from './found-defects/components/choices-and-numbers.ts';
import { exportedNames } from './found-defects/components/exported-names.ts';
import { guardedByProp } from './found-defects/components/guarded-by-prop.ts';
import { ordinaryCode } from './found-defects/components/ordinary-code.ts';
import { rowsAndProps } from './found-defects/components/rows-and-props.ts';
import { stateThroughSameFileOwner } from './found-defects/components/state-through-same-file-owner.ts';
import { widgetInArm } from './found-defects/components/widget-in-arm.ts';
import { serveFoundDefects } from './found-defects/serve-app.ts';

// Found defects in lists, props and @markless/ui widgets; app-found-defects.test.ts says where a new case goes.

vi.setConfig({ testTimeout: 60_000 });

const app = serveFoundDefects('markless-found-defects-components-', [
	widgetInArm,
	choicesAndNumbers,
	exportedNames,
	guardedByProp,
	ordinaryCode,
	rowsAndProps,
	behaviourInChildRows,
	stateThroughSameFileOwner,
]);

test('a build whose client runs a second pass with the fresh seed read ships only the scripts that pass lists', async () => {
	const publicDir = join(app.root(), '.output/public');
	const attribution = JSON.parse(
		await readFile(marklessBuildManifestPath(publicDir, MARKLESS_BYTE_ATTRIBUTION), 'utf8'),
	) as { readonly chunks: Readonly<Record<string, unknown>> };
	// The router's link bridge files come from the server build, once; every other script is a client build chunk.
	const scripts = (await readdir(publicDir, { recursive: true }))
		.filter((file) => file.startsWith(MARKLESS_BUILD_PREFIX) && /\.js(?:\.gz|\.br)?$/.test(file))
		.map((file) => file.slice(MARKLESS_BUILD_PREFIX.length).replace(/\.(?:gz|br)$/, ''));
	expect(scripts.length).toBeGreaterThan(0);
	expect(scripts.filter((file) => !(file in attribution.chunks))).toEqual([]);
});
