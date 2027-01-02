import type { AddressInfo } from 'node:net';
import { resolve } from 'pathe';
import { createServer, type Plugin, type PluginOption } from 'vite';
import { markless } from '@markless/bundler/vite';
import { router } from '../../src/vite/index.ts';
import { FIXTURE_DEV_READY, FIXTURE_DEV_REMOVED } from './fixture-dev.ts';

const root = process.argv[2]!;
const port = Number(process.argv[3]);
const appPlugins: PluginOption[] = process.argv[5]
	? Object.values((await import(process.argv[5])) as Record<string, () => Plugin>).map((make) => make())
	: [];
const server = await createServer({
	root,
	configFile: false,
	logLevel: 'warn',
	resolve: { alias: { '@': root }, tsconfigPaths: process.argv[4] === 'tsconfig-paths' },
	plugins: [markless(), router(), appPlugins],
	// The fixture is copied outside the workspace; Nitro's dev entry and the packages stay inside it.
	server: {
		host: '127.0.0.1',
		// Another process may take it before this one listens; Vite then moves on to the next.
		port,
		// A busy Mac reports changes many seconds late, so the test names each file it changed instead.
		watch: null,
		fs: { allow: [root, resolve(import.meta.dirname, '../../../..')] },
	},
});
server.watcher.on('unlink', (file) => process.stdout.write(`${FIXTURE_DEV_REMOVED} ${file}\n`));
await server.listen();
process.stdout.write(`${FIXTURE_DEV_READY} http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}\n`);
const close = () => void server.close().then(() => process.exit(0));
process.once('SIGTERM', close);
process.stdin.once('end', close);
// Each stdin line is a watcher event and the file the test changed, added or deleted, so an edit does not depend on the OS watcher delivering it.
let pending = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => {
	pending += chunk;
	for (let end = pending.indexOf('\n'); end >= 0; end = pending.indexOf('\n')) {
		const [, event, file] = /^(\w+) (.*)$/.exec(pending.slice(0, end))!;
		server.watcher.emit(event!, file!);
		server.watcher.emit('all', event!, file!);
		pending = pending.slice(end + 1);
	}
});
