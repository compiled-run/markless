import { serialize } from 'node:v8';
import { parentPort } from 'node:worker_threads';
import type { CompileTsrxModuleInput } from '@markless/compiler';
import { compileStoreEntry, writeCompileStoreEntry } from './compile-store.ts';
import type { ChunkTaskName } from './build/chunk-tasks.ts';

type CompileJob = {
	readonly kind: 'compile';
	readonly id: number;
	readonly input: CompileTsrxModuleInput;
	/** The input compiles with the compiler's `DEVICE_TARGET_FACTS`, which the parent names rather than sends. */
	readonly deviceTargetFacts?: true;
	readonly key: string;
	readonly store?: { readonly directory: string; readonly fingerprint: string };
};

type ChunkJob = {
	readonly kind: 'chunk';
	readonly id: number;
	readonly task: ChunkTaskName;
	readonly fileName: string;
	readonly code: string;
	readonly context?: unknown;
};

let native: Promise<typeof import('@markless/compiler/native')> | undefined;

// A parent that finished its build may exit before this process boots or answers; nothing is left to tell.
const post = (message: unknown): void => {
	if (parentPort) parentPort.postMessage(message);
	else if (process.connected) process.send!(message, undefined, undefined, () => {});
};
const writes = new Set<Promise<void>>();

(parentPort ?? process).on('message', async (job: CompileJob | ChunkJob | { kind: 'exit' }) => {
	if (job.kind === 'exit') {
		await Promise.all(writes);
		process.exit(0);
	} else if (job.kind === 'chunk') await runChunkJob(job);
	else await runCompileJob(job);
});
if (!parentPort)
	process.once('disconnect', () => void Promise.all(writes).then(() => process.exit(0)));

// Compiles run in child processes and chunk reads on threads, so each loads only the code its jobs need.
const chunkCode = parentPort
	? Promise.all([import('./build/chunk-tasks.ts'), import('./build/chunk-ast.ts')])
	: undefined;
const compiler = parentPort ? undefined : import('@markless/compiler');
await (chunkCode ?? compiler);
post({ ready: true, ms: Date.now() - Number(process.argv[2]) });

async function runChunkJob({ id, task, fileName, code, context }: ChunkJob): Promise<void> {
	const [{ runChunkTaskInline }, { clearParsedChunkCode }] = await chunkCode!;
	const from = performance.now();
	try {
		const result = runChunkTaskInline(task, fileName, code, context as never);
		post({ id, result, ms: performance.now() - from });
	} catch (error) {
		post({
			id,
			error: error instanceof Error ? (error.stack ?? error.message) : String(error),
		});
	} finally {
		// A task's reads share one tree; kept past the task, every worker would hold a full parse cache of its own.
		clearParsedChunkCode();
	}
}

async function runCompileJob({
	id,
	input,
	deviceTargetFacts,
	key,
	store,
}: CompileJob): Promise<void> {
	if (deviceTargetFacts) native ??= import('@markless/compiler/native');
	const { clearCompileCache, compileTsrxModule } = await compiler!;
	const facts = native && deviceTargetFacts ? (await native).DEVICE_TARGET_FACTS : undefined;
	let bytes: Buffer;
	const from = performance.now();
	try {
		bytes = serialize(
			await compileTsrxModule(facts ? { ...input, deviceTargetFacts: facts } : input),
		);
	} catch {
		post({ id, failed: true });
		return;
	} finally {
		// The main thread memoizes; a worker holding every result it produced would only grow.
		clearCompileCache();
	}
	const storePath = store
		? compileStoreEntry(store.directory, store.fingerprint, input.source, key).path
		: undefined;
	post({ id, bytes, ms: performance.now() - from });
	if (storePath) {
		const write = writeCompileStoreEntry(storePath, bytes).then(() =>
			post({ id, written: true }),
		);
		writes.add(write);
		await write.finally(() => writes.delete(write));
	}
}
