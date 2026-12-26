// Compiles every <Code> block of the docs page off the main thread, one compile at a time.
import { createBlockCompiler, entryFile, type BlockCompiler } from './compile.ts';
import { createCompleter } from './completion-facts.ts';
import { offsetOf } from './edit-commands.ts';
import { inkSheet } from './ink-palette.ts';
import type {
	CodeDiagnostic,
	CodeFile,
	CodePieces,
	CompileOutcome,
	CompletionAnswer,
	CompletionRequest,
	InfoRequest,
	SymbolRequest,
	TypingEdit,
	WorkerReply,
	WorkerRequest,
} from './protocol.ts';
import { parserReady } from './parser-wasm.ts';
import { workerSourceHost } from './worker-sources.ts';

const scope = self as unknown as {
	postMessage(message: WorkerReply): void;
	addEventListener(
		type: 'message',
		listener: (event: MessageEvent<WorkerRequest | CompletionRequest | InfoRequest | SymbolRequest>) => void,
	): void;
};

// One compiler per block, so each edit rebuilds only what it changed.
const compilers = new Map<string, BlockCompiler>();
// Each block's newest edit, in the order the blocks last sent one.
const waiting = new Map<string, WorkerRequest>();
// Warm-ups, in boot order; they run only when no edit waits.
const warmUps = new Map<string, WorkerRequest>();
const completers = new Map<string, ReturnType<typeof createCompleter>>();
let draining = false;

function completerFor(key: string): ReturnType<typeof createCompleter> {
	let completer = completers.get(key);
	if (!completer) completers.set(key, (completer = createCompleter()));
	return completer;
}

function complete({ id, block, file, source, caret }: CompletionRequest): void {
	let completions: CompletionAnswer | TypingEdit | null = null;
	try {
		const completer = completerFor(block);
		completions = completer.afterTyping(file, source, caret) ?? completer.complete(file, source, caret);
	} catch {}
	scope.postMessage({ id, completions });
}

function info({ id, block, file, source, offset }: InfoRequest): void {
	let found = null;
	try {
		found = completerFor(block).infoAt(file, source, offset);
	} catch {}
	scope.postMessage({ id, info: found });
}

function symbol(request: SymbolRequest): void {
	const { id, block, file, offset, files } = request;
	const completer = completerFor(block);
	if (request.type === 'definition') {
		let place = null;
		try {
			place = completer.definition(file, offset, files);
		} catch {}
		return scope.postMessage({ id, place });
	}
	if (request.type === 'renameable') {
		let site;
		try {
			site = completer.renameable(file, offset, files);
		} catch {
			site = { refused: 'Nothing here can be renamed.' };
		}
		return scope.postMessage({ id, site });
	}
	let renamed;
	try {
		renamed = completer.rename(file, offset, request.name, files);
	} catch {
		renamed = { refused: 'Nothing was renamed.' };
	}
	scope.postMessage({ id, renamed });
}

/** Each diagnostic with the span it names, read from the analysis of the file it was compiled from. */
function withSpans(block: string, files: readonly CodeFile[], outcome: CompileOutcome): CompileOutcome {
	if (outcome.ok) return outcome;
	const completer = completerFor(block);
	const diagnostics = outcome.diagnostics.flatMap((problem): CodeDiagnostic[] => {
		const code = files.find((file) => file.name === problem.file)?.code;
		if (code === undefined) return [problem];
		// A build step that reports a file's syntax error without a place gives way to the parser's own errors in that file.
		if (problem.line < 1) {
			const syntax = completer.syntaxErrors(problem.file, code);
			if (syntax.length === 0) return [problem];
			return syntax.map(({ start, end, message }) => {
				const line = code.slice(0, start).split('\n').length;
				return { file: problem.file, line, column: start - code.lastIndexOf('\n', start - 1), message, start, end };
			});
		}
		let range: [number, number] | undefined;
		try {
			range = completer.problemSpan(problem.file, code, offsetOf(code, problem.line, problem.column));
		} catch {}
		return [range ? { ...problem, start: range[0], end: range[1] } : problem];
	});
	return { ok: false, diagnostics };
}

async function piecesFor(compiler: BlockCompiler, files: readonly CodeFile[]): Promise<CodePieces | undefined> {
	const compiled = await compiler.entryCompile(files);
	if (!compiled) return undefined;
	const { piecesOf } = await import('./pieces.ts');
	return piecesOf(compiled.result, compiled.manifest, entryFile(files)!.name);
}

function skip(request: WorkerRequest | undefined): void {
	if (request) scope.postMessage({ id: request.id, outcome: { ok: false, diagnostics: [] } });
}

async function compile({ id, block, files: written, pieces, warnings, routed }: WorkerRequest): Promise<void> {
	let compiler = compilers.get(block);
	if (!compiler)
		compilers.set(
			block,
			(compiler = createBlockCompiler(workerSourceHost(block), `code-${block}`)),
		);
	try {
		// Loaded only by a block with pages/ files.
		const lowered = routed ? (await import('./route-anchors.ts')).lowerRouteAnchors(written) : { files: written };
		if ('problems' in lowered) return scope.postMessage({ id, outcome: { ok: false, diagnostics: lowered.problems } });
		const { files } = lowered;
		const outcome = withSpans(block, written, await compiler.compile(files));
		const inkStyle = outcome.ok
			? files.filter((file) => file.name.endsWith('.css')).map((file) => inkSheet(file.code)).join('')
			: '';
		const found = outcome.ok && pieces ? await piecesFor(compiler, files) : undefined;
		const raised = outcome.ok && warnings ? compiler.warnings(files) : undefined;
		scope.postMessage({ id, outcome: outcome.ok && (inkStyle || found || raised) ? { ...outcome, ...(inkStyle && { inkStyle }), ...(found && { pieces: found }), ...(raised && { warnings: raised }) } : outcome });
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		scope.postMessage({
			id,
			outcome: { ok: false, diagnostics: [{ file: '', line: 0, column: 0, message }] },
		});
	}
}

function next(): WorkerRequest | undefined {
	const edit = [...waiting.values()].at(-1);
	if (edit) {
		waiting.delete(edit.block);
		return edit;
	}
	const warmUp = warmUps.values().next().value;
	if (warmUp) warmUps.delete(warmUp.block);
	return warmUp;
}

async function drain(): Promise<void> {
	if (draining) return;
	draining = true;
	try {
		for (let request = next(); request; request = next()) await compile(request);
	} finally {
		draining = false;
	}
}

type Request = WorkerRequest | CompletionRequest | InfoRequest | SymbolRequest;

// A parser that never loaded leaves every request with an answer instead of a block stuck loading.
function refuse(request: Request, error: unknown): void {
	const message = `The compiler could not load: ${error instanceof Error ? error.message : String(error)}`;
	const { id } = request;
	if (request.type === 'complete') return scope.postMessage({ id, completions: null });
	if (request.type === 'info') return scope.postMessage({ id, info: null });
	if (request.type === 'definition') return scope.postMessage({ id, place: null });
	if (request.type === 'renameable') return scope.postMessage({ id, site: { refused: message } });
	if (request.type === 'rename') return scope.postMessage({ id, renamed: { refused: message } });
	scope.postMessage({ id, outcome: { ok: false, diagnostics: [{ file: '', line: 0, column: 0, message }] } });
}

// Each message waits for the parser, in the order the messages came.
scope.addEventListener('message', (event) => {
	const request = event.data;
	parserReady.then(() => handle(request), (error: unknown) => refuse(request, error));
});

function handle(request: Request): void {
	if (request.type === 'complete') return complete(request);
	if (request.type === 'info') return info(request);
	if (request.type === 'definition' || request.type === 'rename' || request.type === 'renameable') return symbol(request);
	if (request.warmUp && waiting.has(request.block)) return skip(request);
	completerFor(request.block).observe(request.files);
	if (request.warmUp) {
		skip(warmUps.get(request.block));
		warmUps.set(request.block, request);
	} else {
		skip(waiting.get(request.block));
		skip(warmUps.get(request.block));
		waiting.delete(request.block);
		warmUps.delete(request.block);
		waiting.set(request.block, request);
	}
	void drain();
}
