import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { resolve } from 'pathe';
import type { Builder, BuilderAnswer, PoolRequest } from './fixture-build-pool.ts';

/** Starts a process that does one build after another. */
export function startBuilder({ env, cwd }: Pick<PoolRequest, 'env' | 'cwd'>): Builder {
	const child = spawn(process.execPath, [resolve(import.meta.dirname, 'fixture-builder-child.ts')], {
		cwd,
		env,
		stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
	});
	const gone = new Promise<void>((done) => child.once('close', () => done()));
	child.once('error', () => {});
	child.stdin.on('error', () => {});
	let printed = '';
	for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk: Buffer) => (printed += chunk));
	const answers = createInterface({ input: child.stdio[3] as Readable })[Symbol.asyncIterator]();
	return {
		async run(request) {
			printed = '';
			child.stdin.write(`${JSON.stringify(request)}\n`);
			const answer = await answers.next();
			if (!answer.done) return JSON.parse(answer.value) as BuilderAnswer;
			await gone;
			throw new Error(`(${child.exitCode ?? child.signalCode ?? 'did not start'}):\n${printed}`);
		},
		end(now) {
			if (now) child.kill('SIGKILL');
			else child.stdin.end();
			return gone;
		},
	};
}
