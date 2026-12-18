import {
	ASYNC_BOUNDARY_ARM,
	ASYNC_PROTOCOL_VERSION,
	createProtocolStatePayload,
	IN_PLACE_SUBMIT_POLICY,
	PROTOCOL_EVENT_HOST_ATTRIBUTE,
} from '@markless/serializer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { marklessSsrAttachSnapshots, marklessSsrRunAsyncComputed } from '../src/fns/ssr.ts';
import { IN_PLACE_CHECK } from '../src/inline/resumer.ts';
import { MARKLESS_PENDING_SETTLE_DEADLINE_MS } from '../src/pending-timing.ts';
import { renderToStream } from '../src/render-to-stream.ts';

// Under these fake timers a runner this much later than the first send's deadline misses it.
const pastFlush = MARKLESS_PENDING_SETTLE_DEADLINE_MS;

// A compiled-module-shaped artifact: renderSsr threads the render context
// into marklessSsrRunAsyncComputed exactly like emitted code does, renders
// the taken arm between the boundary's comment anchors, and reports the
// armized record set for the arm it actually served (alternate-shaped: a
// beacon relay, not a dashboard).
function relayArtifact(input: {
	readonly delayMs: number;
	readonly fail?: boolean;
	readonly prerenderWakeModuleUrl?: string;
	readonly inPlaceForm?: true;
}) {
	return {
		resumeModuleUrl: '/build/relay-resume.js',
		...(input.prerenderWakeModuleUrl
			? { prerenderWakeModuleUrl: input.prerenderWakeModuleUrl }
			: {}),
		async renderSsr(props?: unknown, renderContext?: unknown) {
			const snapshots: unknown[] = [];
			const snapshot = (await marklessSsrRunAsyncComputed(
				snapshots as never,
				'computed:report',
				async () => {
					await new Promise((resolve) => setTimeout(resolve, input.delayMs));
					if (input.fail) throw new TypeError('relay unreachable');
					return {
						headline:
							(props as { headline?: string } | undefined)?.headline ??
							'Relay report ready',
					};
				},
				renderContext,
				true,
			)) as { readonly status: string; readonly value?: { readonly headline: string } };
			const arm =
				snapshot.status === 'fulfilled'
					? `<article><h2>${snapshot.value!.headline}</h2><button>Ping relay</button></article>`
					: snapshot.status === 'rejected'
						? '<p>Relay offline</p>'
						: '<p>Scanning channels</p>';
			const armRecords =
				snapshot.status === 'fulfilled'
					? {
							locators: [
								{
									hostNodeId: 'h2',
									index: 0,
									tagName: 'article',
								},
								{
									hostNodeId: 'h3',
									index: 2,
									tagName: 'button',
								},
							],
							events: [
								input.inPlaceForm
									? {
											hostNodeId: 'h3',
											eventName: 'submit',
											symbolIds: [],
											syncPolicy: IN_PLACE_SUBMIT_POLICY,
											inPlaceSubmit: 'reset',
										}
									: {
											hostNodeId: 'h3',
											eventName: 'click',
											symbolIds: ['symbol:relay-tap'],
										},
							],
							behaviors: [],
							elementHandles: [],
						}
					: { locators: [], events: [], behaviors: [], elementHandles: [] };
			return {
				html: `<main><!--markless:async:boundary:0-->${arm}<!--/markless:async:boundary:0--></main>`,
				structure: { anchors: [{ kind: 'async', id: 'boundary:0', html: arm }] },
				state: marklessSsrAttachSnapshots(
					{
						version: ASYNC_PROTOCOL_VERSION,
						cells:
							snapshot.status === 'fulfilled'
								? [
										{
											graphNodeId: 'state:weight',
											name: 'weight',
											valueKind: 'scalar',
											directValue: 3,
										},
									]
								: [],
						computed: [
							{ graphNodeId: 'computed:report', name: 'report', async: true },
							...(snapshot.status === 'fulfilled'
								? [
										{
											graphNodeId: 'computed:weightedCount',
											name: 'weightedCount',
											async: false,
											deriveSymbolId: 'symbol:weighted-count',
											dependencies: [
												{ graphNodeId: 'state:weight', path: [] },
											],
										},
									]
								: []),
						],
					},
					snapshots as never,
				),
				view: {
					version: ASYNC_PROTOCOL_VERSION,
					locators: [
						{ hostNodeId: 'h0', strategy: 'dom-order', index: 0, tagName: 'main' },
					],
					events: [],
					domUpdates: [],
					behaviors: [],
					elementHandles: [],
					asyncBoundaries: [
						{
							id: 'boundary:0',
							runnerGraphNodeId: 'computed:report',
							initiallyServedArm:
								snapshot.status === 'fulfilled'
									? ASYNC_BOUNDARY_ARM.try
									: snapshot.status === 'rejected'
										? ASYNC_BOUNDARY_ARM.catch
										: ASYNC_BOUNDARY_ARM.pending,
							startAnchor: { strategy: 'dom-order-comment', index: 0 },
							endAnchor: { strategy: 'dom-order-comment', index: 1 },
							asyncReads: [
								{
									source: 'report',
									graphNodeId: 'computed:report',
									path: [],
									runnerSymbolId: 'symbol:relay-run',
								},
							],
							armRecords,
						},
					],
				},
			} as never;
		},
	};
}

// Fake timers fire one at a time, each only after every promise the previous one woke has settled,
// so the first-flush deadline and the runners' delays keep their scheduled order on a loaded machine.
let timerDriver: { running: boolean; done: Promise<void> } | undefined;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
	const driver = { running: true, done: Promise.resolve() };
	driver.done = (async () => {
		while (driver.running) {
			await new Promise((resolve) => setImmediate(resolve));
			if (driver.running) await vi.advanceTimersToNextTimerAsync();
		}
	})();
	timerDriver = driver;
});

afterEach(async () => {
	if (timerDriver) {
		timerDriver.running = false;
		await timerDriver.done;
	}
	vi.useRealTimers();
});

async function collect(appends: AsyncGenerator<string>): Promise<string[]> {
	const chunks: string[] = [];
	for await (const chunk of appends) chunks.push(chunk);
	return chunks;
}

test('prerender evaluation records a pending async snapshot without starting the runner', async () => {
	const snapshots: Array<{ readonly graphNodeId: string; readonly snapshot: unknown }> = [];
	let runs = 0;

	const snapshot = await marklessSsrRunAsyncComputed(
		snapshots as never,
		'computed:feed',
		async () => {
			runs += 1;
			return { channel: 'stable' };
		},
		{ prerender: true },
		true,
	);

	expect(runs).toBe(0);
	expect(snapshot).toMatchObject({ status: 'pending', version: 1, key: null });
	expect(snapshots).toEqual([
		{
			graphNodeId: 'computed:feed',
			snapshot: { status: 'pending', version: 1, key: null },
		},
	]);
});

test('prerender settle rendering reuses the resumed graph snapshot without rerunning', async () => {
	const snapshots: Array<{ readonly graphNodeId: string; readonly snapshot: unknown }> = [];
	const fulfilled = {
		status: 'fulfilled',
		version: 1,
		key: null,
		value: { channel: 'stable' },
	};
	let runs = 0;

	const snapshot = await marklessSsrRunAsyncComputed(
		snapshots as never,
		'computed:feed',
		async () => {
			runs += 1;
			return { channel: 'wrong' };
		},
		{
			prerenderSettle: {
				graph: { read: () => fulfilled },
			},
		},
		true,
	);

	expect(runs).toBe(0);
	expect(snapshot).toEqual(fulfilled);
	expect(snapshots).toEqual([{ graphNodeId: 'computed:feed', snapshot: fulfilled }]);
});

test('SSR records one snapshot for an async upstream shared by two boundaries', async () => {
	const snapshots: Array<{ readonly graphNodeId: string; readonly snapshot: unknown }> = [];
	const runs = new Map();
	const definitions = new Map([
		['computed:ore', { run: async () => ({ grade: 'blue' }), dependencies: [] }],
		[
			'computed:leftCard',
			{
				run: async ({ read }: any) => ({
					label: `left-${read('computed:ore', ['value', 'grade'])}`,
				}),
				dependencies: ['computed:ore'],
			},
		],
		[
			'computed:rightCard',
			{
				run: async ({ read }: any) => ({
					label: `right-${read('computed:ore', ['value', 'grade'])}`,
				}),
				dependencies: ['computed:ore'],
			},
		],
	]);

	await marklessSsrRunAsyncComputed(
		snapshots as never,
		'computed:leftCard',
		definitions.get('computed:leftCard')!.run,
		undefined,
		false,
		definitions,
		runs,
	);
	await marklessSsrRunAsyncComputed(
		snapshots as never,
		'computed:rightCard',
		definitions.get('computed:rightCard')!.run,
		undefined,
		false,
		definitions,
		runs,
	);

	expect(snapshots.filter((entry) => entry.graphNodeId === 'computed:ore')).toHaveLength(1);
});

test('SSR rejects a malformed async dependency cycle without hanging', async () => {
	const snapshots: Array<{ readonly graphNodeId: string; readonly snapshot: unknown }> = [];
	const definitions = new Map([
		['computed:first', { run: async () => 'first', dependencies: ['computed:second'] }],
		['computed:second', { run: async () => 'second', dependencies: ['computed:first'] }],
	]);
	const result = marklessSsrRunAsyncComputed(
		snapshots as never,
		'computed:first',
		definitions.get('computed:first')!.run,
		undefined,
		false,
		definitions,
		new Map(),
	);

	await expect(result).resolves.toMatchObject({ status: 'rejected' });
});

// Multi-boundary compiled-module-shaped artifact (alternate-shaped: orchard
// sensor rows, not a dashboard). Sensors declare their own latency, whether
// they authored a @pending arm (the streaming opt-in), and compiler-known
// read-set edges (state payload `dependencies`) onto other sensors.
type OrchardSensor = {
	readonly key: string;
	readonly delayMs: number;
	readonly label: string;
	readonly hasPendingArm?: boolean;
	readonly dependsOn?: ReadonlyArray<string>;
};

function orchardArtifact(
	sensors: ReadonlyArray<OrchardSensor>,
	options: { readonly settleWaveLagMs?: number; readonly shellBoundaryLagMs?: number } = {},
) {
	let renderPass = 0;
	return {
		async renderSsr(_props?: unknown, renderContext?: unknown) {
			renderPass += 1;
			const snapshots: unknown[] = [];
			const arms: string[] = [];
			const armBodies: string[] = [];
			const servedArms: number[] = [];
			for (const [index, sensor] of sensors.entries()) {
				const snapshot = (await marklessSsrRunAsyncComputed(
					snapshots as never,
					`computed:${sensor.key}`,
					async () => {
						await new Promise((resolve) => setTimeout(resolve, sensor.delayMs));
						return { label: sensor.label };
					},
					renderContext,
					sensor.hasPendingArm !== false,
				)) as { readonly status: string; readonly value?: { readonly label: string } };
				const arm =
					snapshot.status === 'fulfilled'
						? `<p data-sensor="${sensor.key}">${snapshot.value!.label}</p>`
						: snapshot.status === 'rejected'
							? `<p data-fault="${sensor.key}">sensor offline</p>`
							: `<p data-calibrating="${sensor.key}">calibrating</p>`;
				servedArms.push(
					snapshot.status === 'fulfilled'
						? ASYNC_BOUNDARY_ARM.try
						: snapshot.status === 'rejected'
							? ASYNC_BOUNDARY_ARM.catch
							: ASYNC_BOUNDARY_ARM.pending,
				);
				arms.push(
					`<!--markless:async:orchard:${index}-->${arm}<!--/markless:async:orchard:${index}-->`,
				);
				armBodies.push(arm);
				if (renderPass === 2 && index === 0 && options.shellBoundaryLagMs) {
					await new Promise((resolve) => setTimeout(resolve, options.shellBoundaryLagMs));
				}
			}
			// Simulates a slow settle-wave re-render pass (composition work after
			// the runs), so settles can race the pass — the request-versioning
			// window. Only settle waves lag (pass 3+): the discovery and shell
			// passes stay fast so the wave timing is deterministic.
			if (options.settleWaveLagMs && renderPass >= 3) {
				await new Promise((resolve) => setTimeout(resolve, options.settleWaveLagMs));
			}
			return {
				html: `<main>${arms.join('')}</main>`,
				structure: {
					anchors: armBodies.map((html, index) => ({
						kind: 'async',
						id: `orchard:${index}`,
						html,
					})),
				},
				state: marklessSsrAttachSnapshots(
					{
						version: ASYNC_PROTOCOL_VERSION,
						cells: [],
						computed: sensors
							.filter(
								(sensor, index) =>
									sensors.findIndex((other) => other.key === sensor.key) ===
									index,
							)
							.map((sensor) => ({
								graphNodeId: `computed:${sensor.key}`,
								name: sensor.key,
								async: true,
								...(sensor.dependsOn
									? {
											dependencies: sensor.dependsOn.map((dependency) => ({
												graphNodeId: `computed:${dependency}`,
												path: [],
											})),
										}
									: {}),
							})),
					} as never,
					snapshots as never,
				),
				view: {
					version: ASYNC_PROTOCOL_VERSION,
					locators: [
						{ hostNodeId: 'h0', strategy: 'dom-order', index: 0, tagName: 'main' },
					],
					events: [],
					domUpdates: [],
					behaviors: [],
					elementHandles: [],
					asyncBoundaries: sensors.map((sensor, index) => ({
						id: `orchard:${index}`,
						runnerGraphNodeId: `computed:${sensor.key}`,
						initiallyServedArm: servedArms[index],
						startAnchor: { strategy: 'dom-order-comment', index: index * 2 },
						endAnchor: { strategy: 'dom-order-comment', index: index * 2 + 1 },
						asyncReads: [
							{
								source: sensor.key,
								graphNodeId: `computed:${sensor.key}`,
								path: [],
								runnerSymbolId: `symbol:${sensor.key}-run`,
							},
						],
						armRecords: { locators: [], events: [], behaviors: [], elementHandles: [] },
					})),
				},
			} as never;
		},
	};
}

test('a boundary keeps the pending snapshot captured before a sibling materializes', async () => {
	const stream = await renderToStream(
		orchardArtifact(
			[
				{ key: 'upper', delayMs: pastFlush + 15, label: 'Upper terrace ready' },
				{ key: 'lower', delayMs: pastFlush + 50, label: 'Lower terrace ready' },
			],
			{ shellBoundaryLagMs: 10 },
		) as never,
		{},
	);

	expect(stream.shell).toContain('data-calibrating="upper"');
	expect(stream.pendingArmCount).toBe(2);
	const appended = (await collect(stream.appends())).join('');
	expect(appended).toContain('<template m:arm="orchard:0">');
	expect(appended).toContain('Upper terrace ready');
});

// C1 parallel runner starts (T113): every boundary runner starts at request
// start, so a slow early boundary cannot consume the shared first-flush
// deadline on behalf of a fast later one.
test('a slow early boundary does not make a later deadline-beating boundary stream', async () => {
	const stream = await renderToStream(
		orchardArtifact([
			{ key: 'frost', delayMs: pastFlush + 60, label: 'Frost risk low' },
			{ key: 'soil', delayMs: 5, label: 'Soil moisture 42%' },
		]) as never,
		{},
	);

	// The fast sensor beat the deadline because its runner started at request
	// start — it renders inline with zero streaming artifacts.
	expect(stream.pendingArmCount).toBe(1);
	expect(stream.shell).toContain('Soil moisture 42%');
	expect(stream.shell).not.toContain('data-calibrating="soil"');
	expect(stream.shell).toContain('data-calibrating="frost"');

	const chunks = await collect(stream.appends());
	const appended = chunks.join('');
	expect(appended).toContain('<template m:arm="orchard:0">');
	expect(appended).not.toContain('<template m:arm="orchard:1">');
});

// S1 request-versioning audit (T113): a settle that lands WHILE a re-render
// pass is in flight must not stream that pass's output for its boundary —
// the pass rendered the boundary's @pending arm and a pending snapshot. The
// settled truth for a wave is the wave's own render output (Ripple's
// versioned-request pattern: completions are checked against the version
// they rendered under), so the late settle streams in the next wave.
test('a settle racing the re-render pass streams its own settled wave, never the pending output', async () => {
	const stream = await renderToStream(
		orchardArtifact(
			[
				{ key: 'canopy', delayMs: pastFlush + 30, label: 'Canopy shade 60%' },
				{ key: 'irrigation', delayMs: pastFlush + 50, label: 'Irrigation line clear' },
			],
			{ settleWaveLagMs: 40 },
		) as never,
		{},
	);
	expect(stream.pendingArmCount).toBe(2);

	const chunks = await collect(stream.appends());
	const appended = chunks.join('');
	// Every streamed template carries settled content — never a pending arm
	// captured by a render pass the settle raced.
	expect(appended).toContain('Canopy shade 60%');
	expect(appended).toContain('Irrigation line clear');
	const templates = appended.match(/<template m:arm="[^"]*">.*?<\/template>/g) ?? [];
	expect(templates).toHaveLength(2);
	for (const template of templates) expect(template).not.toContain('data-calibrating');
	const patches =
		appended.match(/<script type="markless\/state-patch"[^>]*>.*?<\/script>/g) ?? [];
	expect(patches).toHaveLength(2);
	for (const patch of patches) expect(patch).toContain('"status":"fulfilled"');
});

test('hold-the-stream boundaries resolve their runners in parallel, not sequentially', async () => {
	const startedAt = Date.now();
	const stream = await renderToStream(
		orchardArtifact([
			{ key: 'north', delayMs: 80, label: 'North rows green', hasPendingArm: false },
			{ key: 'south', delayMs: 80, label: 'South rows green', hasPendingArm: false },
		]) as never,
		{},
	);
	const elapsed = Date.now() - startedAt;

	expect(stream.pendingArmCount).toBe(0);
	expect(stream.shell).toContain('North rows green');
	expect(stream.shell).toContain('South rows green');
	// Sequential starts would need >= 160ms; parallel starts finish in ~80ms.
	expect(elapsed).toBeLessThan(150);
});

test('renderToStream flushes the pending shell and appends the settled arm out of order', async () => {
	const stream = await renderToStream(relayArtifact({ delayMs: pastFlush + 40 }) as never, {});

	// Shell: pending arm in place, pending snapshot in the payload, resumer on.
	expect(stream.pendingArmCount).toBe(1);
	expect(stream.shell).toContain('<p>Scanning channels</p>');
	expect(stream.shell).not.toContain('Relay report ready');
	expect(stream.shell).toContain('"status":"pending"');
	expect(stream.shell).toContain('data-async-resumer');
	expect(stream.shell).not.toContain('__marklessDelegatedEventTypes');

	const chunks = await collect(stream.appends());
	expect(chunks).toHaveLength(1);
	const chunk = chunks[0]!;
	// Inert template + records + incremental snapshot + executor invocation.
	expect(chunk).toContain('globalThis.__mArm');
	expect(chunk).toContain('if (r.__marklessDispatch) return r.__marklessDispatch');
	expect(chunk).not.toContain('if (installed.has(t)) continue');
	expect(chunk).toContain('<template m:arm="boundary:0">');
	expect(chunk).toContain('<h2>Relay report ready</h2>');
	expect(chunk).toContain('<script type="markless/arm" data-boundary="boundary:0">');
	expect(chunk).toContain('"eventName":"click"');
	expect(chunk).toContain(
		'<script type="markless/state-patch" data-graph-node="computed:report">',
	);
	expect(chunk).toContain('"status":"fulfilled"');
	expect(chunk).toContain('"graphNodeId":"state:weight"');
	expect(chunk).toContain('"graphNodeId":"computed:weightedCount"');
	expect(chunk).toContain('"deriveSymbolId":"symbol:weighted-count"');
	// Snapshot values are envelope-encoded like every served payload field.
	expect(chunk).toContain('"records"');
	expect(chunk).toContain('__mArm("boundary:0")');
	// The executor learns the resume module for post-commit wake triggers.
	expect(chunk).toContain('/build/relay-resume.js');
});

test('an arm holding a form sent in place carries the in-place check its submit runs; another arm does not', async () => {
	const check = `self.${IN_PLACE_CHECK}||=`;
	const form = await renderToStream(relayArtifact({ delayMs: pastFlush + 40, inPlaceForm: true }) as never, {});
	expect(form.shell).not.toContain(check);
	const [chunk] = await collect(form.appends());
	expect(chunk).toContain(check);
	expect(chunk!.indexOf(check)).toBeLessThan(chunk!.indexOf('__mArm("boundary:0")'));
	const plain = await renderToStream(relayArtifact({ delayMs: pastFlush + 40 }) as never, {});
	expect((await collect(plain.appends())).join('')).not.toContain(check);
});

test('wake-channel streaming emits a zero-payload baseline shell without changing installment bytes', async () => {
	const legacy = await renderToStream(relayArtifact({ delayMs: pastFlush + 40 }) as never, {});
	const wake = await renderToStream(
		relayArtifact({
			delayMs: pastFlush + 40,
			prerenderWakeModuleUrl: '/build/prerender-wake-relay.js',
		}) as never,
		{},
	);

	expect(wake.pendingArmCount).toBe(1);
	expect(wake.shell).toContain('<p>Scanning channels</p>');
	expect(wake.shell.match(/<script type="markless\/(?:state|view)">/g) ?? []).toHaveLength(0);
	expect(wake.shell).toContain('data-markless-resume-module="/build/prerender-wake-relay.js"');

	const [legacyInstallments, wakeInstallments] = await Promise.all([
		collect(legacy.appends()),
		collect(wake.appends()),
	]);
	expect(wakeInstallments).toEqual(legacyInstallments);
});

test('renderToStream emits the same leading storage seed contract as renderToString', async () => {
	const stream = await renderToStream({
		storageSeeds: [
			{
				slotKey: 'src/StreamSettings.tsrx#contrast',
				driverKey: 'contrast',
				fallback: 'standard',
			},
		],
		renderSsr: () => ({
			html: '<main>Stream settings</main>',
			state: createProtocolStatePayload({
				cells: [],
				storage: [
					{
						graphNodeId: 'storage:src/StreamSettings.tsrx#contrast',
						key: 'contrast',
					},
				],
			}),
		}),
	} as never);

	expect(stream.shell).toMatch(/^<script>/);
	expect(stream.shell).toContain('Symbol.for("tsrx.storage/1")');
	expect(stream.shell.indexOf('</script>')).toBeLessThan(
		stream.shell.indexOf('<div data-async-container'),
	);
});

test('renderToStream renders inline when the runner beats the first-flush deadline', async () => {
	const stream = await renderToStream(relayArtifact({ delayMs: 0 }) as never, {});

	expect(stream.pendingArmCount).toBe(0);
	expect(stream.shell).toContain('Relay report ready');
	expect(stream.shell).not.toContain('Scanning channels');
	// Zero streaming artifacts: the data beat the deadline.
	expect(stream.shell).not.toContain('m:arm');
	expect(stream.shell).not.toContain('state-patch');
	expect(stream.shell).not.toContain('__mArm');
	expect(await collect(stream.appends())).toHaveLength(0);
});

test('a value a database round trip answers in 120 ms renders inline: the first flush waits as long as a navigation would', async () => {
	const stream = await renderToStream(relayArtifact({ delayMs: 120 }) as never, {});

	expect(stream.pendingArmCount).toBe(0);
	expect(stream.shell).toContain('Relay report ready');
	expect(stream.shell).not.toContain('Scanning channels');
	expect(stream.shell).not.toContain('m:arm');
});

test('a value slower than the navigation deadline still streams behind its @pending arm', async () => {
	const stream = await renderToStream(relayArtifact({ delayMs: pastFlush + 400 }) as never, {});

	expect(stream.pendingArmCount).toBe(1);
	expect(stream.shell).toContain('Scanning channels');
	expect(stream.shell).not.toContain('Relay report ready');
});

// T116 best-effort 4: the render-context threading exists exactly so that
// two overlapping streamed responses cannot bleed values, boundary chunks, or
// snapshot patches into each other — even when they share graph node ids.
test('two interleaved streaming renders with different props/latencies stay isolated', async () => {
	const [slowStream, fastStream] = await Promise.all([
		renderToStream(relayArtifact({ delayMs: pastFlush + 60 }) as never, {
			props: { headline: 'Alpha uplink ready' },
		}),
		renderToStream(relayArtifact({ delayMs: pastFlush + 15 }) as never, {
			props: { headline: 'Beta uplink ready' },
		}),
	]);
	// Both missed the first-flush deadline: pending shells, streaming route.
	expect(slowStream.pendingArmCount).toBe(1);
	expect(fastStream.pendingArmCount).toBe(1);
	expect(slowStream.shell).not.toContain('uplink ready');
	expect(fastStream.shell).not.toContain('uplink ready');

	const settleOrder: string[] = [];
	const [slowChunks, fastChunks] = await Promise.all([
		collect(slowStream.appends()).then((chunks) => {
			settleOrder.push('slow');
			return chunks;
		}),
		collect(fastStream.appends()).then((chunks) => {
			settleOrder.push('fast');
			return chunks;
		}),
	]);
	// The faster render finished first: the two streams genuinely overlapped.
	expect(settleOrder).toEqual(['fast', 'slow']);

	// Each response carries exactly its own settled arm and snapshot patch,
	// despite both renders using the same boundary and graph node ids.
	expect(slowChunks).toHaveLength(1);
	expect(fastChunks).toHaveLength(1);
	expect(slowChunks[0]).toContain('Alpha uplink ready');
	expect(slowChunks[0]).not.toContain('Beta');
	expect(fastChunks[0]).toContain('Beta uplink ready');
	expect(fastChunks[0]).not.toContain('Alpha');
	for (const chunk of [slowChunks[0]!, fastChunks[0]!]) {
		expect(chunk).toContain('<template m:arm="boundary:0">');
		expect(chunk).toContain('data-graph-node="computed:report"');
		expect(chunk).toContain('"status":"fulfilled"');
	}
});

// G1/C3 reveal choreography (T113): the compiler-known read-set edges in the
// state payload become boundary-to-boundary reveal dependencies. Streamed
// commit invocations carry the streamed boundaries the committing boundary
// depends on, so the client executor reveals dependency-ordered trains
// instead of blind arrival order.
test('streamed commit invocations carry compiler-known dependency edges onto streamed boundaries', async () => {
	const stream = await renderToStream(
		orchardArtifact([
			{ key: 'weather', delayMs: pastFlush + 25, label: 'Weather feed live' },
			{ key: 'advice', delayMs: pastFlush + 25, label: 'Prune after the frost', dependsOn: ['weather'] },
		]) as never,
		{},
	);
	expect(stream.pendingArmCount).toBe(2);

	const appended = (await collect(stream.appends())).join('');
	// The dependency-free boundary commits with no reveal dependencies; the
	// dependent one names the streamed boundary its read set points at.
	expect(appended).toContain('__mArm("orchard:0")');
	expect(appended).toContain('__mArm("orchard:1",["orchard:0"])');
});

test('two boundaries reading one streamed async value both stream their settled arm', async () => {
	const stream = await renderToStream(
		orchardArtifact([
			{ key: 'harvest', delayMs: pastFlush + 30, label: 'Harvest logged' },
			{ key: 'harvest', delayMs: pastFlush + 30, label: 'Harvest logged' },
		]) as never,
		{},
	);
	expect(stream.pendingArmCount).toBe(2);

	const appended = (await collect(stream.appends())).join('');
	expect(appended).toContain(
		'<template m:arm="orchard:0"><p data-sensor="harvest">Harvest logged</p></template>',
	);
	expect(appended).toContain(
		'<template m:arm="orchard:1"><p data-sensor="harvest">Harvest logged</p></template>',
	);
	expect(appended).toContain('__mArm("orchard:0")');
	expect(appended).toContain('__mArm("orchard:1")');
});

test('dependency edges onto inline-settled boundaries are not reveal dependencies', async () => {
	const stream = await renderToStream(
		orchardArtifact([
			{ key: 'weather', delayMs: 0, label: 'Weather feed live' },
			{ key: 'advice', delayMs: pastFlush + 30, label: 'Prune after the frost', dependsOn: ['weather'] },
		]) as never,
		{},
	);
	// The dependency settled inline with the shell — it is already visible,
	// so the streamed boundary must not wait for a commit that never comes.
	expect(stream.pendingArmCount).toBe(1);
	expect(stream.shell).toContain('Weather feed live');

	const appended = (await collect(stream.appends())).join('');
	expect(appended).toContain('__mArm("orchard:1")');
	expect(appended).not.toContain('__mArm("orchard:1",');
});

test('renderToStream streams the settled @catch arm with the durable error shape', async () => {
	const stream = await renderToStream(relayArtifact({ delayMs: pastFlush + 40, fail: true }) as never, {});

	expect(stream.shell).toContain('Scanning channels');
	const chunks = await collect(stream.appends());
	expect(chunks).toHaveLength(1);
	expect(chunks[0]).toContain('<template m:arm="boundary:0"><p>Relay offline</p></template>');
	expect(chunks[0]).toContain('"status":"rejected"');
	expect(chunks[0]).toContain('relay unreachable');
	expect(chunks[0]).not.toContain('"stack"');
});

// Composed child-owned boundaries: a page composing a child that owns its
// own @try streams the child boundary under its INSTANCE-PREFIXED id
// (c0:boundary:0 — the composed boundary identity), with the armized record
// set already in the composed id space. The shape below is what the SSR
// compose step emits for a page-owned boundary beside a composed child.
function composedGroveArtifact() {
	return {
		async renderSsr(_props?: unknown, renderContext?: unknown) {
			const snapshots: unknown[] = [];
			const arm = async (graphNodeId: string, delayMs: number, label: string) => {
				const snapshot = (await marklessSsrRunAsyncComputed(
					snapshots as never,
					graphNodeId,
					async () => {
						await new Promise((resolve) => setTimeout(resolve, delayMs));
						return { label };
					},
					renderContext,
					true,
				)) as { readonly status: string; readonly value?: { readonly label: string } };
				return snapshot.status === 'fulfilled'
					? `<p data-settled>${snapshot.value!.label}</p>`
					: '<p data-waiting>waiting</p>';
			};
			const pageArm = await arm('computed:forecast', 5, 'Clear skies');
			const childArm = await arm('computed:crop', 40, 'Rhubarb ready');
			return {
				html:
					'<main><header data-chrome>Grove</header>' +
					`<!--markless:async:boundary:0-->${pageArm}<!--/markless:async:boundary:0-->` +
					`<!--markless:async:c0:boundary:0-->${childArm}<!--/markless:async:c0:boundary:0--></main>`,
				structure: {
					anchors: [
						{ kind: 'async', id: 'boundary:0', html: pageArm },
						{ kind: 'async', id: 'c0:boundary:0', html: childArm },
					],
				},
				state: marklessSsrAttachSnapshots(
					{
						version: ASYNC_PROTOCOL_VERSION,
						cells: [],
						computed: [
							{ graphNodeId: 'computed:forecast', name: 'forecast', async: true },
							{ graphNodeId: 'computed:crop', name: 'crop', async: true },
						],
					} as never,
					snapshots as never,
				),
				view: {
					version: ASYNC_PROTOCOL_VERSION,
					locators: [
						{ hostNodeId: 'h0', strategy: 'dom-order', index: 0, tagName: 'main' },
						{ hostNodeId: 'h1', strategy: 'dom-order', index: 1, tagName: 'header' },
					],
					events: [],
					domUpdates: [],
					behaviors: [],
					elementHandles: [],
					asyncBoundaries: [
						{
							id: 'boundary:0',
							runnerGraphNodeId: 'computed:forecast',
							initiallyServedArm: ASYNC_BOUNDARY_ARM.try,
							startAnchor: { strategy: 'dom-order-comment', index: 0 },
							endAnchor: { strategy: 'dom-order-comment', index: 1 },
							asyncReads: [
								{
									source: 'forecast',
									graphNodeId: 'computed:forecast',
									path: [],
									runnerSymbolId: 'symbol:forecast-run',
								},
							],
							armRecords: {
								locators: [],
								events: [],
								behaviors: [],
								elementHandles: [],
							},
						},
						{
							id: 'c0:boundary:0',
							runnerGraphNodeId: 'computed:crop',
							initiallyServedArm: ASYNC_BOUNDARY_ARM.pending,
							updateSymbolId: 'c0:symbol:crop-update',
							startAnchor: { strategy: 'dom-order-comment', index: 2 },
							endAnchor: { strategy: 'dom-order-comment', index: 3 },
							asyncReads: [
								{
									source: 'crop',
									graphNodeId: 'computed:crop',
									path: [],
									runnerSymbolId: 'c0:symbol:crop-run',
								},
							],
							// The child's armized set arrives prefixed from compose.
							armRecords: {
								locators: [
									{
										hostNodeId: 'c0:h2',
										index: 0,
										tagName: 'p',
									},
								],
								events: [
									{
										hostNodeId: 'c0:h2',
										eventName: 'click',
										symbolIds: ['c0:symbol:pick'],
									},
								],
								behaviors: [],
								elementHandles: [],
							},
						},
					],
				},
			} as never;
		},
	};
}

test('a composed child-owned boundary streams under its instance-prefixed id with the prefixed armized set', async () => {
	const stream = await renderToStream(composedGroveArtifact() as never, {});

	// Static chrome and both pending arms are in the FIRST flush; the fast
	// page boundary beat the deadline and settled inline.
	expect(stream.shell).toContain('data-chrome');
	expect(stream.shell).toContain('Clear skies');
	expect(stream.shell).toContain('markless:async:c0:boundary:0');
	expect(stream.shell).not.toContain('m:arm');

	// The child boundary streams keyed by the COMPOSED id everywhere: the
	// inert template, the arm-record script, and the reveal-train call; the
	// host's mark indexes that arm's own events.
	const appended = (await collect(stream.appends())).join('');
	expect(appended).toContain(
		`<template m:arm="c0:boundary:0"><p ${PROTOCOL_EVENT_HOST_ATTRIBUTE}="click:0" data-settled>Rhubarb ready</p></template>`,
	);
	expect(appended).toContain('<script type="markless/arm" data-boundary="c0:boundary:0">');
	expect(appended).toContain('__mArm("c0:boundary:0")');
	// The streamed record set keeps the composed id space (prefixed host and
	// symbol ids) so adopt-time registration matches the payload records.
	expect(appended).toContain('"hostNodeId":"c0:h2"');
	expect(appended).toContain('"c0:symbol:pick"');
});
