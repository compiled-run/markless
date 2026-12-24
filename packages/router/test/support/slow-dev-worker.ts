import { isMainThread, workerData } from 'node:worker_threads';

// Preloaded into a dev server: Nitro's worker starts as late as it does on a busy machine.
if (!isMainThread && workerData?.name === 'nitro-vite')
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4_000);
