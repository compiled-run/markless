import { connect } from 'node:net';
import { reportClientBuildProgress } from '../../../src/vite/separate-client-build.ts';

reportClientBuildProgress(20);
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
if (process.argv[2] === 'blocked') {
	// Like a regular expression that backtracks for hours: a few reports, then a loop that never yields.
	await new Promise((resolve) => setTimeout(resolve, 100));
	let spins = 0;
	while (spins >= 0) spins += 1;
}
// Like a file watcher a plugin left open: it holds the process, and the awaited build never settles.
setInterval(() => {}, 2 ** 30);
await new Promise(() => {});
