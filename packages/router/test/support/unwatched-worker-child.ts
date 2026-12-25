// Serves a built Worker on local workerd without watching its files: `wrangler dev` cannot turn that off, and macOS reports the build's own writes late, which restarts the Worker under open requests.
import { unstable_startWorker } from 'wrangler';

const worker = await unstable_startWorker({
	config: process.argv[2]!,
	dev: { watch: false, inspector: false, server: { hostname: '127.0.0.1', port: 0 } },
});
console.log(`Ready on ${(await worker.url).origin}`);
