import { connect } from 'node:net';
import { reportClientBuildProgress } from '../../../src/vite/separate-client-build.ts';

// Idle is under 1% of the interval, and a report itself costs about 0.3 ms: reporting every 20 ms, an idle child looks busy.
reportClientBuildProgress(process.argv[2] === 'stall' ? 250 : 20);
if (process.argv[2] === 'busy') {
	const until = performance.now() + 1_000;
	while (performance.now() < until) {
		const slice = performance.now() + 10;
		while (performance.now() < slice);
		await new Promise((resolve) => setImmediate(resolve));
	}
	process.exit(0);
}
if (process.argv[2] === 'io') {
	// Like a plugin awaiting a slow server: no CPU and no worker job, but a socket it is still reading.
	const socket = connect(Number(process.argv[3]));
	setTimeout(() => process.exit(0), 1_000).unref();
	await new Promise(() => socket.resume());
}
if (process.argv[2] === 'long-step') {
	// Like a plugin that plans a large site's chunks: one step works far longer than the stall window, then the build ends.
	const until = performance.now() + 2_000;
	while (performance.now() < until);
	process.exit(0);
}
if (process.argv[2] === 'blocked') {
	// Like a wait on a lock nobody frees: the event loop never turns and nothing works.
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
}
// Like a file watcher a plugin left open: it holds the process, and the awaited build never settles.
setInterval(() => {}, 2 ** 30);
await new Promise(() => {});
