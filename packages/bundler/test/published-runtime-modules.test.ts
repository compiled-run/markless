import { expect, test, vi } from 'vitest';
import { runtimeModuleIdsOf } from '../src/build/bundle-graph.ts';
import { undemandedRuntimeModules } from '../src/build/undemanded-runtime.ts';

vi.mock('@markless/web/packed-modules', () => ({
	PACKED_MODULES: {
		'resume-async-wiring-DjJYTFUz.js': ['resume-async-wiring'],
		'resume-branches-N4j0n1DO.js': ['resume-branches'],
		'shared-Ab12Cd34.js': ['resume-behaviors', 'resume-events'],
		'resume.js': ['payload-full'],
	},
}));

const installed = '/app/node_modules/@markless/web/dist';

test('a published file answers to the modules it was packed from', () => {
	expect(runtimeModuleIdsOf(`${installed}/resume.js`)).toEqual(['web/payload-full']);
	expect(runtimeModuleIdsOf(`${installed}/shared-Ab12Cd34.js`)).toEqual([
		'web/resume-behaviors',
		'web/resume-events',
	]);
	expect(runtimeModuleIdsOf('/app/node_modules/@markless/core/dist/web/resume.js')).toEqual([
		'core/web/resume',
	]);
	expect(runtimeModuleIdsOf('/repo/packages/web/src/fns/overlay.ts')).toEqual([
		'web/fns/overlay',
	]);
	expect(runtimeModuleIdsOf(`${installed}/unlisted.js`)).toEqual([]);
	expect(runtimeModuleIdsOf('/app/src/resume-branches.ts')).toEqual([]);
});

test('an installed app leaves out the runtime none of its records demand', () => {
	const undemanded = undemandedRuntimeModules({
		demandMaps: [
			{
				version: 1,
				recordKinds: [{ kind: 'event', replaced: false }],
				symbols: [],
				payloadRecords: [
					{
						recordId: 'event:h1:click',
						kind: 'event',
						hostNodeId: 'h1',
						eventName: 'click',
						symbolIds: [],
						runtimeModuleIds: ['web/resume-events'],
					},
				],
				actions: [],
				unknownRecordModuleIds: [
					'web/resume-async-wiring',
					'web/resume-branches',
					'web/resume-behaviors',
					'web/resume-events',
				],
			},
		],
		moduleIds: [
			'resume-async-wiring-DjJYTFUz',
			'resume-branches-N4j0n1DO',
			'shared-Ab12Cd34',
			'unlisted',
		].map((name) => `${installed}/${name}.js`),
	});
	// The shared file holds a demanded module, so it stays.
	expect(undemanded).toEqual(
		new Set([
			`${installed}/resume-async-wiring-DjJYTFUz.js`,
			`${installed}/resume-branches-N4j0n1DO.js`,
		]),
	);
});
