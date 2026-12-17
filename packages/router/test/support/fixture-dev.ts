import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { resolve } from 'pathe';

export const FIXTURE_DEV_READY = 'markless fixture dev server at';

export type FixtureDevServer = {
	readonly origin: string;
	/** Everything the dev server printed so far, for a failure message. */
	output(): string;
	/** Reports a file the test wrote to the dev server's watcher, as Vite's own watcher would. */
	changed(file: string): void;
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
	options: {
		readonly watch?: boolean;
		readonly env?: NodeJS.ProcessEnv;
		/** The app's Nitro config, as an app's Vite config would set it. */
		readonly nitro?: Record<string, unknown>;
		/** The router plugin's options. */
		readonly router?: Record<string, unknown>;
	} = {},
): Promise<FixtureDevServer> {
	const port = await freePort();
	const proc = spawn(
		process.execPath,
		[
			resolve(import.meta.dirname, 'fixture-dev-child.ts'),
			root,
			String(port),
			options.watch ? 'watch' : '',
			JSON.stringify(options.nitro ?? null),
			JSON.stringify(options.router ?? {}),
		],
		{ stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...options.env } },
	);
	const exited = new Promise<void>((done) => proc.once('exit', () => done()));
	let output = '';
	return new Promise((done, fail) => {
		let ready = false;
		const read = (chunk: Buffer) => {
			output += chunk;
			if (ready) return;
			const line = output.split('\n').find((text) => text.startsWith(FIXTURE_DEV_READY));
			if (!line) return;
			ready = true;
			done({
				origin: line.slice(FIXTURE_DEV_READY.length + 1).trim(),
				output: () => output,
				changed: (file) => void proc.stdin.write(`${file}\n`),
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
