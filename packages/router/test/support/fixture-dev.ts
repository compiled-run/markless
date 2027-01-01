import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { resolve } from 'pathe';
import { SMALL_YOUNG_HEAP } from './fixture-build.ts';

export const FIXTURE_DEV_READY = 'markless fixture dev server at';
export const FIXTURE_DEV_REMOVED = 'markless fixture dev server saw the removal of';

export type FixtureDevServer = {
	readonly origin: string;
	/** Everything the dev server printed so far, for a failure message. */
	output(): string;
	/** Reports a file the test wrote to the dev server's watcher, as Vite's own watcher would. */
	changed(file: string): void;
	/** The same for a file the test created. */
	added(file: string): void;
	/** The same for a file the test deleted; resolves once every listener has been told. */
	removed(file: string): Promise<void>;
	close(): Promise<void>;
};

// Nitro's dev server reads port 0 as unset and takes its default, so the child is handed a port the OS just gave out.
const freePort = () =>
	new Promise<number>((done, fail) => {
		const probe = createServer();
		probe.once('error', fail);
		probe.listen(0, '127.0.0.1', () => {
			const { port } = probe.address() as { port: number };
			probe.close(() => done(port));
		});
	});

/** Starts a Vite dev server for a router fixture in a child process and resolves once it says where it listens. */
export async function startFixtureDev(
	root: string,
	options: { readonly env?: NodeJS.ProcessEnv; readonly tsconfigPaths?: boolean; /** A module whose exports each make a Vite plugin of the app. */ readonly plugin?: string } = {},
): Promise<FixtureDevServer> {
	const port = await freePort();
	const proc = spawn(
		process.execPath,
		[
			SMALL_YOUNG_HEAP,
			resolve(import.meta.dirname, 'fixture-dev-child.ts'),
			root,
			String(port),
			options.tsconfigPaths ? 'tsconfig-paths' : '',
			options.plugin ?? '',
		],
		{ stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...options.env } },
	);
	const exited = new Promise<void>((done) => proc.once('exit', () => done()));
	let output = '';
	const removals = new Map<string, () => void>();
	return new Promise((done, fail) => {
		let ready = false;
		const read = (chunk: Buffer) => {
			output += chunk;
			for (const [line, seen] of removals) {
				if (!output.includes(line)) continue;
				removals.delete(line);
				seen();
			}
			if (ready) return;
			const line = output.split('\n').find((text) => text.startsWith(FIXTURE_DEV_READY));
			if (!line) return;
			ready = true;
			done({
				origin: line.slice(FIXTURE_DEV_READY.length + 1).trim(),
				output: () => output,
				changed: (file) => void proc.stdin.write(`change ${file}\n`),
				added: (file) => void proc.stdin.write(`add ${file}\n`),
				removed: (file) =>
					new Promise((seen) => {
						removals.set(`${FIXTURE_DEV_REMOVED} ${file}\n`, seen);
						proc.stdin.write(`unlink ${file}\n`);
					}),
				close: async () => {
					proc.stdin.end();
					await exited;
				},
			});
		};
		proc.stdout.on('data', read);
		proc.stderr.on('data', (chunk: Buffer) => (output += chunk));
		proc.once('error', fail);
		proc.once('exit', (code, signal) =>
			fail(
				new Error(`fixture dev server for ${root} exited (${code ?? signal}):\n${output}`),
			),
		);
	});
}
