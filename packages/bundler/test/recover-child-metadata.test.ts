import { expect, test } from 'vitest';
import { recoverImportedChildMetadata } from '../src/hooks/resolve-load.ts';
import { createPluginState } from '../src/plugin-state.ts';
import type { MarklessTransformManifest } from '../src/types.ts';

const source = '/workspace/app/Child.tsui';
const captureMetadata: NonNullable<MarklessTransformManifest['captureMetadata']> = {
	passId: 'capture-analysis',
	extractedSymbols: [],
	boundResolverRows: [],
	diagnostics: [],
};
const childOf = (parent: string) => ({ parent, specifier: './Child.tsui', source });

function devServer(compile: (compiles: number) => Promise<void> | void) {
	const state = createPluginState();
	let compiles = 0;
	const recover = (parent: string) =>
		recoverImportedChildMetadata(
			{
				state,
				internalOptions: {
					dev: true,
					devServer: {
						transformRequest: async () => {
							compiles += 1;
							await compile(compiles);
							return null;
						},
					},
				},
			},
			childOf(parent),
			'client',
		);
	return { state, recover, compiles: () => compiles };
}

test('every parent waits for the one compile that brings a saved child back', async () => {
	let finish = () => {};
	const compiled = new Promise<void>((resolve) => (finish = resolve));
	const { state, recover, compiles } = devServer(async () => {
		await compiled;
		state.moduleMetadata.recordCaptureMetadata(source, { captureMetadata });
	});
	const first = recover('/workspace/app/A.tsui');
	const found = recover('/workspace/app/B.tsui').then(() =>
		state.moduleMetadata.captureMetadataForSource(source),
	);
	finish();
	expect(await found).toEqual(captureMetadata);
	await first;
	expect(compiles()).toBe(1);
});

test('a save during that compile makes it compile once more', async () => {
	const { state, recover, compiles } = devServer((count) => {
		state.moduleMetadata.recordCaptureMetadata(source, { captureMetadata });
		if (count === 1) state.moduleMetadata.deleteCaptureMetadata(source);
	});
	await recover('/workspace/app/A.tsui');
	expect(state.moduleMetadata.captureMetadataForSource(source)).toEqual(captureMetadata);
	expect(compiles()).toBe(2);
});

test('a compile that records nothing ends without another try', async () => {
	const { recover, compiles } = devServer(() => {});
	await recover('/workspace/app/A.tsui');
	expect(compiles()).toBe(1);
});

test('two files that wait for each other do not wait here', async () => {
	const parent = '/workspace/app/A.tsui';
	let finish = () => {};
	const compiled = new Promise<void>((resolve) => (finish = resolve));
	const { state, recover } = devServer(() => compiled);
	const first = recover('/workspace/app/B.tsui');
	const childWaits = state.moduleMetadata.whileWaiting('client', source, parent, () => compiled);
	await recover(parent);
	finish();
	await Promise.all([first, childWaits]);
});
