import { threadId } from 'node:worker_threads';

// Runs in Nitro's dev worker, a thread of its own: `stop` ends the worker, as a crash would, not the dev server.
export default ({ url }: { url: URL }) => {
	if (url.searchParams.get('ask') === 'stop') setTimeout(() => process.exit(1), 0);
	return { thread: threadId };
};
