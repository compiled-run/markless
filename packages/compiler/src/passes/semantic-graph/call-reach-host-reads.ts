import type { HostReadKind } from './call-reach-types.ts';

const ECMASCRIPT_GLOBALS = new Set([
	'globalThis',
	'Infinity',
	'NaN',
	'undefined',
	'isFinite',
	'isNaN',
	'parseFloat',
	'parseInt',
	'decodeURI',
	'decodeURIComponent',
	'encodeURI',
	'encodeURIComponent',
	'AggregateError',
	'Array',
	'ArrayBuffer',
	'BigInt',
	'BigInt64Array',
	'BigUint64Array',
	'Boolean',
	'DataView',
	'Date',
	'Error',
	'EvalError',
	'Float16Array',
	'Float32Array',
	'Float64Array',
	'Int8Array',
	'Int16Array',
	'Int32Array',
	'Iterator',
	'Map',
	'Number',
	'Object',
	'Promise',
	'RangeError',
	'ReferenceError',
	'RegExp',
	'Set',
	'SharedArrayBuffer',
	'String',
	'Symbol',
	'SyntaxError',
	'TypeError',
	'Uint8Array',
	'Uint8ClampedArray',
	'Uint16Array',
	'Uint32Array',
	'URIError',
	'WeakMap',
	'WeakSet',
	'Atomics',
	'JSON',
	'Math',
	'Proxy',
	'Reflect',
	'arguments',
]);

const ENGINE_MATH = new Set([
	'acos',
	'acosh',
	'asin',
	'asinh',
	'atan',
	'atanh',
	'atan2',
	'cbrt',
	'cos',
	'cosh',
	'exp',
	'expm1',
	'hypot',
	'log',
	'log1p',
	'log10',
	'log2',
	'pow',
	'sin',
	'sinh',
	'tan',
	'tanh',
]);

// Web platform globals that compute from their arguments alone.
const HOST_COMPUTE = new Set([
	'TextEncoder',
	'TextDecoder',
	'URL',
	'URLSearchParams',
	'atob',
	'btoa',
	'structuredClone',
	'queueMicrotask',
	'Blob',
	'Response',
	'DecompressionStream',
	'CompressionStream',
	'ReadableStream',
	'WritableStream',
	'TransformStream',
	'AbortController',
	'AbortSignal',
	'DOMException',
	'Event',
	'EventTarget',
]);

// A plain literal, so a bundle that never reads call reach drops this module.
const HOST_GLOBALS: Readonly<Record<string, HostReadKind>> = {
	performance: 'clock',
	setTimeout: 'timer',
	setInterval: 'timer',
	clearTimeout: 'timer',
	clearInterval: 'timer',
	requestAnimationFrame: 'timer',
	cancelAnimationFrame: 'timer',
	requestIdleCallback: 'timer',
	cancelIdleCallback: 'timer',
	crypto: 'random',
	fetch: 'network',
	XMLHttpRequest: 'network',
	WebSocket: 'network',
	Request: 'network',
	Headers: 'network',
	EventSource: 'network',
	FormData: 'network',
	WebTransport: 'network',
	WebGLRenderingContext: 'gpu',
	WebGL2RenderingContext: 'gpu',
	GPUBufferUsage: 'gpu',
	GPUTextureUsage: 'gpu',
	GPUShaderStage: 'gpu',
	GPUMapMode: 'gpu',
	GPUColorWrite: 'gpu',
	postMessage: 'worker',
	onmessage: 'worker',
	importScripts: 'worker',
	Worker: 'worker',
	SharedWorker: 'worker',
	MessageChannel: 'worker',
	BroadcastChannel: 'worker',
	WeakRef: 'memory',
	FinalizationRegistry: 'memory',
	Intl: 'locale',
	eval: 'code',
	Function: 'code',
	console: 'console',
	process: 'node',
	Buffer: 'node',
	global: 'node',
	__dirname: 'node',
	__filename: 'node',
	require: 'node',
	module: 'node',
	exports: 'node',
};

/**
 * What reading the global `name` (and its `property`, if any) reads of the host; null when it reads nothing.
 * `called`: the global itself is called, or constructed with no arguments (`Date()`, `new Date()`).
 */
export function hostReadKind(
	name: string,
	property: string | null,
	called: boolean,
): HostReadKind | null {
	if (name === 'Math') return property === 'random' ? 'random' : null;
	if (name === 'Date')
		return property === 'now' || (property === null && called) ? 'clock' : null;
	if (Object.hasOwn(HOST_GLOBALS, name)) return HOST_GLOBALS[name]!;
	if (ECMASCRIPT_GLOBALS.has(name) || HOST_COMPUTE.has(name)) return null;
	return 'page';
}

// Node built-in modules whose every export computes from its arguments in the process (crypto also reads entropy).
const IN_PROCESS_BUILTINS: Readonly<Record<string, HostReadKind | null>> = {
	crypto: 'random',
	buffer: null,
	string_decoder: null,
	querystring: null,
	url: null,
	path: null,
	'path/posix': null,
	'path/win32': null,
	'util/types': null,
};

/**
 * What importing the Node built-in module `specifier` reads of the host: null when it only computes, undefined when it
 * is not a built-in known to keep to the process (the file system, the network, workers, the process itself).
 */
export function builtinModuleReadKind(specifier: string): HostReadKind | null | undefined {
	const name = specifier.startsWith('node:') ? specifier.slice(5) : specifier;
	return Object.hasOwn(IN_PROCESS_BUILTINS, name) ? IN_PROCESS_BUILTINS[name] : undefined;
}

/** `Math.<method>` whose last bits ECMAScript leaves to each engine. */
export function isEngineMathMethod(method: string): boolean {
	return ENGINE_MATH.has(method);
}
