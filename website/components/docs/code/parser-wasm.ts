// The playground workers' one TSRX parser binary, a file of its own that the worker compiles as it downloads.
// No top-level await: a worker drops every message that arrives before its listener exists, so handlers wait on `parserReady`.
import parserUrl from 'virtual:code-parser-url';

export type ParserLoad = {
	/** Settles once: fulfilled when the binary is compiled, rejected when it could not be downloaded or compiled. */
	readonly ready: Promise<void>;
	/** The compiled binary; throws before `ready` has fulfilled. */
	readonly module: () => WebAssembly.Module;
};

/** Starts compiling the binary at `url`; an empty `url` means the parser ships inside the worker and is ready at once. */
export function loadParser(url: string): ParserLoad {
	let compiled: WebAssembly.Module | undefined;
	const ready =
		url === ''
			? Promise.resolve()
			: WebAssembly.compileStreaming(fetch(url)).then((module) => {
					compiled = module;
				});
	// A worker that never receives a request must not report the failed download as unhandled.
	ready.catch(() => {});
	return {
		ready,
		module() {
			if (!compiled) throw new Error('The TSRX parser was used before it finished loading.');
			return compiled;
		},
	};
}

const parser = loadParser(parserUrl);

export const parserReady: Promise<void> = parser.ready;
export const parserModule: () => WebAssembly.Module = parser.module;
